import "server-only";
import { randomUUID } from "node:crypto";
import { zipSync, strToU8 } from "fflate";
import type { ArtworkDoc } from "@/lib/artwork/types";
import { STAGES, type PrintSpec, type Stage } from "@/lib/types";
import type { SessionUser } from "../auth";
import { asService, asUser } from "../db";
import { AppError, badRequest, conflict, notFound } from "../http/errors";
import { storage } from "../storage";
import { applyRow, toCsv, type CsvRecord } from "./csv";
import { audit, notify } from "./notifications";
import { itemContext, moveStage } from "./proofs";
import {
  printWidthPx,
  renderPdf,
  renderPng,
  sha256,
  sourceForVersion,
  uploadsById,
  verifyPdf,
  verifyPng,
} from "./render";

/** A finished print file. */
export interface ProductionFile {
  id: string;
  order_item_id: string;
  kind: "pdf" | "png" | "zip" | "csv_row";
  file_name: string;
  size_bytes: number;
  sha256: string;
  spec: Record<string, unknown>;
  created_at: string;
  version: number;
}

/** OrderID_ProductType_Date_Output, e.g. ORD-1001_Labels_2026-12-30_Print.pdf */
export function outputName(orderNo: string, token: string, date: Date, output: string, ext: string) {
  /** Keeps only characters that are safe in file names. */
  const clean = (s: string) =>
    s
      .normalize("NFKD")
      .replace(/[^\w.-]+/g, "-")
      .replace(/^-+|-+$/g, "");
  return `${clean(orderNo)}_${clean(token)}_${date.toISOString().slice(0, 10)}_${clean(output)}.${ext}`;
}

/** Loads an item, and stops unless its current proof is approved. */
async function approved(itemId: string) {
  return asService(async (q) => {
    const ctx = await itemContext(q, itemId);
    const [v] = await q<{ id: string; version: number; status: string; design_version_id: string }>(
      "select id, version, status, design_version_id from proof_versions where proof_id = $1 and version = $2",
      [ctx.proof_id, ctx.current_version],
    );
    if (v?.status !== "approved")
      throw conflict(
        "Production files unlock once the customer approves the current proof",
        "PROOF_NOT_APPROVED",
      );
    if (ctx.status === "cancelled") throw conflict("This order is cancelled");
    const [{ n }] = await q<{ n: number }>("select count(*)::int as n from order_items where order_id = $1", [
      ctx.order_id,
    ]);
    return {
      ctx,
      proof: v,
      dir: `${ctx.order_no}/item-${ctx.line_no}/v${v.version}`,
      prefix: n > 1 ? `Item${ctx.line_no}-` : "",
    };
  });
}
/** Stores a print file and its details. */
async function record(
  f: {
    itemId: string;
    proofId: string;
    csvRecordId?: string;
    kind: string;
    name: string;
    path: string;
    data: Uint8Array;
    spec: Record<string, unknown>;
  },
  mime: string,
) {
  await storage().put("production", f.path, f.data, mime);
  try {
    await asService((q) =>
      q(
        "insert into production_files (order_item_id, proof_version_id, csv_record_id, kind, file_name, path, size_bytes, sha256, spec) values ($1,$2,$3,$4,$5,$6,$7,$8,$9::text::jsonb)",
        [
          f.itemId,
          f.proofId,
          f.csvRecordId ?? null,
          f.kind,
          f.name,
          f.path,
          f.data.byteLength,
          sha256(f.data),
          JSON.stringify(f.spec),
        ],
      ),
    );
  } catch (e) {
    await storage()
      .remove("production", f.path)
      .catch(() => {});
    throw e;
  }
}

/** Generates the print PDF and PNG for an approved item. Each file is re-opened and checked before it is recorded. */
export async function generateFiles(admin: SessionUser, itemId: string): Promise<{ files: number }> {
  const { ctx, proof, dir, prefix } = await approved(itemId);
  if (ctx.csv_import_id) throw badRequest("This is a CSV job. Generate its rows instead");
  const src = await sourceForVersion(proof.design_version_id);
  const spec = ctx.print_spec;
  const at = new Date();
  const run = randomUUID().slice(0, 8);
  const out: { kind: "pdf" | "png"; data: Uint8Array; mime: string; info: Record<string, unknown> }[] = [];
  if (spec.output_formats.includes("pdf")) {
    const name = outputName(ctx.order_no, spec.file_token, at, `${prefix}Print`, "pdf");
    const { data } = await renderPdf(src, spec, {
      title: name,
      slug: slug(ctx.order_no, ctx.product_name, spec, proof.version),
    });
    await verifyPdf(data, spec);
    out.push({
      kind: "pdf",
      data,
      mime: "application/pdf",
      info: { trim_mm: [spec.width, spec.height], bleed_mm: spec.bleed, colour: "RGB", verified: true },
    });
  }
  if (spec.output_formats.includes("png")) {
    const px = printWidthPx(spec);
    const data = await renderPng(src, spec, { widthPx: px, density: spec.dpi });
    const size = await verifyPng(data, px, spec.dpi);
    out.push({
      kind: "png",
      data,
      mime: "image/png",
      info: {
        px: [size.width, size.height],
        dpi: spec.dpi,
        bleed_mm: spec.bleed,
        colour: "RGB",
        verified: true,
      },
    });
  }
  if (!out.length) throw badRequest("This product has no output formats configured");
  await clearFiles(itemId);
  for (const f of out) {
    const name = outputName(ctx.order_no, spec.file_token, at, `${prefix}Print`, f.kind);
    await record(
      {
        itemId,
        proofId: proof.id,
        kind: f.kind,
        name,
        path: `${dir}/${run}/${name}`,
        data: f.data,
        spec: f.info,
      },
      f.mime,
    );
  }
  await audit(admin, "production.generated", "order_item", itemId, {
    order: ctx.order_no,
    files: out.length,
  });
  return { files: out.length };
}
/** Job line printed beside the crop marks. */
const slug = (no: string, product: string, s: PrintSpec, v: number) =>
  `${no}  ${product}  ${s.width} x ${s.height} mm  bleed ${s.bleed} mm  proof v${v}`;
/** Deletes an item's earlier print files. */
async function clearFiles(itemId: string, kind?: string) {
  const old = await asService((q) =>
    q<{ path: string }>(
      "delete from production_files where order_item_id = $1 and ($2::text is null or kind = $2) returning path",
      [itemId, kind ?? null],
    ),
  );
  await Promise.all(
    old.map((o) =>
      storage()
        .remove("production", o.path)
        .catch(() => {}),
    ),
  );
}

/** How far a CSV job has got. */
export interface CsvProgress {
  status: string;
  total: number;
  generated: number;
  failed: number;
  invalid: number;
  remaining: number;
  packaged: boolean;
}
/**
 * Generates one file per row, for up to `budgetMs`, then reports progress. The admin screen
 * keeps calling until nothing remains, so a 1,000-row job never depends on one long request.
 * Each row stands alone: a failure is written on that row and the rest carry on.
 */
export async function processCsv(
  admin: SessionUser,
  itemId: string,
  opts: { retryFailed?: boolean; budgetMs?: number } = {},
): Promise<CsvProgress> {
  const { ctx, proof, dir, prefix } = await approved(itemId);
  const id = ctx.csv_import_id;
  if (!id) throw badRequest("This item has no CSV list");
  const lease = await asService((q) =>
    q(
      "update csv_imports set status = 'processing', lease_until = now() + interval '60 seconds' where id = $1 and (lease_until is null or lease_until < now()) returning id",
      [id],
    ),
  );
  if (!lease.length) throw conflict("This list is already being processed in another window", "BUSY");
  try {
    const [imp] = await asService((q) =>
      q<{ mapping: Record<string, string>; first: string }>(
        "select mapping, '' as first from csv_imports where id = $1",
        [id],
      ),
    );
    // Rows made for an earlier proof version are stale: start those again.
    const stale = await asService((q) =>
      q<{ path: string; csv_record_id: string }>(
        "delete from production_files where order_item_id = $1 and proof_version_id <> $2 returning path, csv_record_id",
        [itemId, proof.id],
      ),
    );
    if (stale.length) {
      await asService((q) =>
        q(
          "update csv_records set status = 'valid' where import_id = $1 and status in ('generated','failed')",
          [id],
        ),
      );
      await Promise.all(
        stale.map((s) =>
          storage()
            .remove("production", s.path)
            .catch(() => {}),
        ),
      );
    }
    if (opts.retryFailed)
      await asService((q) =>
        q(
          "update csv_records set status = 'valid', errors = '[]'::jsonb where import_id = $1 and status = 'failed'",
          [id],
        ),
      );

    const src = await sourceForVersion(proof.design_version_id);
    if (src.kind !== "doc") throw badRequest("CSV jobs need a design with placeholders");
    const images = await uploadsById(src.doc.elements.flatMap((e) => (e.type === "image" ? [e.fileId] : [])));
    const end = Date.now() + (opts.budgetMs ?? 8000);
    const at = new Date();
    const key = imp.mapping.number ?? imp.mapping.name ?? Object.values(imp.mapping)[0];
    while (Date.now() < end) {
      const rows = await asService((q) =>
        q<CsvRecord>(
          "select id, row_no, data, status, errors, warnings from csv_records where import_id = $1 and status = 'valid' order by row_no limit 10",
          [id],
        ),
      );
      if (!rows.length) break;
      for (const r of rows) {
        if (Date.now() >= end) break;
        try {
          const doc: ArtworkDoc = applyRow(src.doc, imp.mapping, r.data);
          const name = outputName(
            ctx.order_no,
            ctx.print_spec.file_token,
            at,
            `${prefix}Row${String(r.row_no).padStart(4, "0")}-${(r.data[key] ?? "").slice(0, 40)}`,
            "pdf",
          );
          const { data } = await renderPdf({ kind: "doc", doc, images }, ctx.print_spec, {
            title: name,
            slug: `${slug(ctx.order_no, ctx.product_name, ctx.print_spec, proof.version)}  row ${r.row_no}`,
          });
          await verifyPdf(data, ctx.print_spec);
          await record(
            {
              itemId,
              proofId: proof.id,
              csvRecordId: r.id,
              kind: "csv_row",
              name,
              path: `${dir}/rows/${r.id}-${randomUUID().slice(0, 6)}/${name}`,
              data,
              spec: { row: r.row_no, verified: true },
            },
            "application/pdf",
          );
          await asService((q) => q("update csv_records set status = 'generated' where id = $1", [r.id]));
        } catch (e) {
          if (!(e instanceof AppError)) console.error(`[csv] row ${r.row_no}`, e);
          await asService((q) =>
            q("update csv_records set status = 'failed', errors = $2::text::jsonb where id = $1", [
              r.id,
              JSON.stringify([e instanceof AppError ? e.message : "This row could not be rendered"]),
            ]),
          );
        }
      }
      await asService((q) =>
        q("update csv_imports set lease_until = now() + interval '60 seconds' where id = $1", [id]),
      );
    }
    let p = await csvProgress(itemId, id);
    if (p.remaining === 0) {
      if (p.generated > 0) await packageRows(itemId, proof.id, ctx, dir, prefix, at, id);
      const status =
        p.generated === 0 ? "failed" : p.failed || p.invalid ? "completed_with_errors" : "completed";
      await asService((q) => q("update csv_imports set status = $2 where id = $1", [id, status]));
      await audit(admin, "production.csv_completed", "order_item", itemId, { order: ctx.order_no, ...p });
      p = await csvProgress(itemId, id);
    }
    return p;
  } finally {
    await asService((q) => q("update csv_imports set lease_until = null where id = $1", [id]));
  }
}
/** Counts rows by state. */
export async function csvProgress(itemId: string, importId: string): Promise<CsvProgress> {
  const [r] = await asService((q) =>
    q<CsvProgress>(
      `select c.status, count(r.*)::int as total, (count(*) filter (where r.status = 'generated'))::int as generated, (count(*) filter (where r.status = 'failed'))::int as failed,
       (count(*) filter (where r.status = 'invalid'))::int as invalid, (count(*) filter (where r.status = 'valid'))::int as remaining,
       exists (select 1 from production_files f where f.order_item_id = $2 and f.kind = 'zip') as packaged
     from csv_imports c join csv_records r on r.import_id = c.id where c.id = $1 group by c.id`,
      [importId, itemId],
    ),
  );
  return r;
}
/** Bundles all row files and a manifest into a zip. */
async function packageRows(
  itemId: string,
  proofId: string,
  ctx: { order_no: string; print_spec: PrintSpec },
  dir: string,
  prefix: string,
  at: Date,
  importId: string,
) {
  const files = await asService((q) =>
    q<{ path: string; file_name: string; sha256: string; row_no: number }>(
      "select f.path, f.file_name, f.sha256, r.row_no from production_files f join csv_records r on r.id = f.csv_record_id where f.order_item_id = $1 and f.kind = 'csv_row' order by r.row_no",
      [itemId],
    ),
  );
  const skipped = await asService((q) =>
    q<{ row_no: number; errors: string[] }>(
      "select row_no, errors from csv_records where import_id = $1 and status in ('invalid','failed') order by row_no",
      [importId],
    ),
  );
  const entries: Record<string, Uint8Array> = {};
  for (const f of files) {
    const d = await storage().get("production", f.path);
    if (sha256(d) !== f.sha256)
      throw new AppError(502, "STORAGE_ERROR", `${f.file_name} failed its checksum. Generate the rows again`);
    entries[f.file_name] = new Uint8Array(d);
  }
  entries["manifest.csv"] = strToU8(
    toCsv([
      ["Row", "File", "SHA-256", "Result"],
      ...files.map((f) => [f.row_no, f.file_name, f.sha256, "Generated"]),
      ...skipped.map((s) => [s.row_no, "", "", `Skipped: ${s.errors.join("; ")}`]),
    ]),
  );
  const zip = zipSync(entries, { level: 0 });
  const name = outputName(ctx.order_no, ctx.print_spec.file_token, at, `${prefix}Rows`, "zip");
  await clearFiles(itemId, "zip");
  await record(
    {
      itemId,
      proofId,
      kind: "zip",
      name,
      path: `${dir}/${randomUUID().slice(0, 8)}/${name}`,
      data: zip,
      spec: { rows: files.length, skipped: skipped.length, verified: true },
    },
    "application/zip",
  );
}

/** Print files of an order. */
export const listFiles = (u: SessionUser, orderId: string) =>
  asUser(u.id, (q) =>
    q<ProductionFile>(
      `select f.id, f.order_item_id, f.kind, f.file_name, f.size_bytes::int as size_bytes, f.sha256, f.spec, f.created_at, v.version from production_files f join proof_versions v on v.id = f.proof_version_id
   join order_items i on i.id = f.order_item_id left join csv_records r on r.id = f.csv_record_id where i.order_id = $1 order by i.line_no, f.kind = 'csv_row', f.kind, r.row_no limit 3000`,
      [orderId],
    ),
  );
/** A print file with its order. */
export interface RecentFile extends ProductionFile {
  order_id: string;
  order_no: string;
  product_name: string;
}
/** The latest print files across all orders. */
export const recentFiles = (u: SessionUser) =>
  asUser(u.id, (q) =>
    q<RecentFile>(
      `select f.id, f.order_item_id, f.kind, f.file_name, f.size_bytes::int as size_bytes, f.sha256, f.spec, f.created_at, v.version, o.id as order_id, o.order_no, i.product_name from production_files f join proof_versions v on v.id = f.proof_version_id
   join order_items i on i.id = f.order_item_id join orders o on o.id = i.order_id where f.kind <> 'csv_row' order by f.created_at desc limit 100`,
    ),
  );
/** Finds a print file and records who downloaded it. */
export async function downloadFile(admin: SessionUser, id: string) {
  const [f] = await asUser(admin.id, (q) =>
    q<{ path: string; file_name: string; kind: string }>(
      "select path, file_name, kind from production_files where id = $1",
      [id],
    ),
  );
  if (!f) throw notFound("File");
  await audit(admin, "production.downloaded", "production_file", id, { file: f.file_name });
  return {
    url: await storage().signedDownload("production", f.path, f.file_name),
    read: () => storage().get("production", f.path),
    name: f.file_name,
    mime: f.kind === "png" ? "image/png" : f.kind === "zip" ? "application/zip" : "application/pdf",
  };
}

/** Moves a job one stage forward. The database re-checks payment, approval and order of stages. */
export async function advance(admin: SessionUser, orderId: string, to: Stage, note: string) {
  const r = await asService(async (q) => {
    const [o] = await q<{ order_no: string; user_id: string; status: string; stage: Stage }>(
      "select o.order_no, o.user_id, o.status, j.stage from orders o join production_jobs j on j.order_id = o.id where o.id = $1 for update of o",
      [orderId],
    );
    if (!o) throw notFound("Order");
    if (o.status === "cancelled") throw conflict("This order is cancelled");
    if (STAGES.indexOf(to) !== STAGES.indexOf(o.stage) + 1)
      throw conflict(
        `An order at ${o.stage} moves to ${STAGES[STAGES.indexOf(o.stage) + 1] ?? "no further stage"} next`,
        "INVALID_TRANSITION",
      );
    if (to === "order") throw conflict("An order leaves Quote when the customer pays", "PAYMENT_REQUIRED");
    if (to === "proof") throw conflict("Send a proof to move this order to Proof");
    if (to === "completed") {
      const [m] = await q(
        "select 1 from order_items i where i.order_id = $1 and not exists (select 1 from production_files f where f.order_item_id = i.id and f.kind <> 'csv_row') limit 1",
        [orderId],
      );
      if (m)
        throw conflict(
          "Generate the production files for every item before completing the order",
          "FILES_MISSING",
        );
    }
    await moveStage(q, orderId, o.stage, to, note, admin);
    if (to === "completed")
      await q("update orders set status = 'completed', completed_at = now() where id = $1", [orderId]);
    return o;
  });
  await audit(admin, "order.stage", "order", orderId, { order: r.order_no, from: r.stage, to });
  const link = `/account/orders/${orderId}`;
  if (to === "completed")
    await notify(r.user_id, {
      event: "production_complete",
      title: `${r.order_no} is finished`,
      body: "Your order has been produced. You can repeat it in one click from your account.",
      link,
      cta: "View order",
    });
  else
    await notify(r.user_id, {
      event: "order_status",
      title: `${r.order_no} moved to ${to}`,
      body:
        to === "production"
          ? "Your approved artwork is now being produced."
          : "We are checking your artwork and will send a proof.",
      link,
      cta: "Track order",
    });
}
/** Archives a finished order, or restores it. */
export async function setArchived(admin: SessionUser, orderId: string, archived: boolean) {
  const [o] = await asService((q) =>
    q<{ order_no: string }>(
      "update orders set archived_at = case when $2::boolean then now() else null end where id = $1 and status in ('completed','cancelled') returning order_no",
      [orderId, archived],
    ),
  );
  if (!o) throw conflict("Only completed or cancelled orders can be archived");
  await audit(admin, archived ? "order.archived" : "order.restored", "order", orderId, { order: o.order_no });
}
