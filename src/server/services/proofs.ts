import "server-only";
import { randomUUID } from "node:crypto";
import type { PrintSpec, ProofStatus, Stage } from "@/lib/types";
import type { ArtworkDoc } from "@/lib/artwork/types";
import type { SessionUser } from "../auth";
import { asService, asUser, type Query } from "../db";
import { badRequest, conflict, forbidden, notFound } from "../http/errors";
import { storage } from "../storage";
import { applyRow } from "./csv";
import { insertVersion, previewWidth } from "./designs";
import { audit, notify, notifyAdmins } from "./notifications";
import { proofOverlay, proofPdf, renderPng, sourceForVersion } from "./render";
import { getUpload } from "./uploads";

/** An order item with what proofing and production need. */
interface ItemCtx {
  id: string;
  order_id: string;
  order_no: string;
  user_id: string;
  status: string;
  stage: Stage;
  product_name: string;
  quantity: number;
  line_no: number;
  design_version_id: string;
  design_id: string;
  print_spec: PrintSpec;
  summary: { label: string; value: string }[];
  proof_id: string;
  current_version: number;
  csv_import_id: string | null;
}
/** Loads an order item, optionally locking it for a change. */
export async function itemContext(q: Query, itemId: string, lock = false): Promise<ItemCtx> {
  const [i] = await q<ItemCtx>(
    `select i.id, i.order_id, o.order_no, o.user_id, o.status, j.stage, i.product_name, i.quantity, i.line_no, i.design_version_id, dv.design_id, c.print_spec, c.summary, p.id as proof_id, p.current_version, i.csv_import_id
     from order_items i join orders o on o.id = i.order_id join production_jobs j on j.order_id = o.id join order_configurations c on c.order_item_id = i.id
       join proofs p on p.order_item_id = i.id join design_versions dv on dv.id = i.design_version_id where i.id = $1 ${lock ? "for update of o, p" : ""}`,
    [itemId],
  );
  if (!i) throw notFound("Order item");
  return i;
}
/** Moves a job to another stage and records it. */
export async function moveStage(
  q: Query,
  orderId: string,
  from: Stage,
  to: Stage,
  note: string,
  actor: SessionUser | null,
) {
  await q("update production_jobs set stage = $2 where order_id = $1", [orderId, to]);
  await q(
    "insert into job_events (order_id, from_stage, to_stage, note, actor_id, actor_name) values ($1,$2,$3,$4,$5,$6)",
    [orderId, from, to, note, actor?.id ?? null, actor?.full_name || actor?.email || "System"],
  );
}

/** Admin: renders and issues the next proof version. Earlier versions stay on file, marked superseded. */
export async function sendProof(
  admin: SessionUser,
  itemId: string,
  o: { note: string; artwork: "ordered" | "latest" | "upload"; uploadId?: string },
) {
  const ctx = await asService((q) => itemContext(q, itemId));
  if (ctx.status !== "confirmed") throw conflict("Proofs can only be sent for paid, open orders");
  if (ctx.stage === "production" || ctx.stage === "completed")
    throw conflict("This order is already in production");

  // Which artwork is being proofed?
  let versionId = ctx.design_version_id;
  let newVersion: { id: string; uploadId: string } | null = null;
  if (o.artwork === "latest") {
    if (ctx.csv_import_id)
      throw badRequest(
        "CSV jobs are tied to the design the list was checked against. Send the ordered artwork or upload a file",
      );
    const [v] = await asService((q) =>
      q<{ id: string; w: number; h: number }>(
        "select v.id, (d.config->>'width')::float8 as w, (d.config->>'height')::float8 as h from customer_designs d join design_versions v on v.design_id = d.id and v.version = d.current_version where d.id = $1",
        [ctx.design_id],
      ),
    );
    if (v.w !== ctx.print_spec.width || v.h !== ctx.print_spec.height)
      throw badRequest("The customer has since resized this design, so it no longer matches the order");
    versionId = v.id;
  } else if (o.artwork === "upload") {
    if (ctx.csv_import_id)
      throw badRequest("A CSV job needs a design with placeholders, so it cannot be replaced by an upload");
    if (!o.uploadId) throw badRequest("Upload the revised artwork first");
    const up = await getUpload(admin, o.uploadId);
    if (up.status !== "ready" || up.user_id !== admin.id || up.purpose !== "artwork")
      throw badRequest("Upload the revised artwork first");
    newVersion = { id: randomUUID(), uploadId: up.id };
  }

  const next = ctx.current_version + 1;
  const stamp = `PROOF V${next}`;
  let src = newVersion
    ? { kind: "upload" as const, upload: { ...(await getUpload(admin, newVersion.uploadId)) } }
    : await sourceForVersion(versionId);
  // A CSV job is proofed with real data from its first valid row, not with the template's starting text.
  if (ctx.csv_import_id && src.kind === "doc") {
    const [r] = await asService((q) =>
      q<{ mapping: Record<string, string>; data: Record<string, string> }>(
        "select c.mapping, r.data from csv_imports c join csv_records r on r.import_id = c.id where c.id = $1 and r.status in ('valid','generated') order by r.row_no limit 1",
        [ctx.csv_import_id],
      ),
    );
    if (r) src = { ...src, doc: applyRow(src.doc as ArtworkDoc, r.mapping, r.data) };
  }
  const png = await renderPng(src, ctx.print_spec, {
    widthPx: Math.round(previewWidth(ctx.print_spec) * 1.2),
    overlay: await proofOverlay(ctx.print_spec, stamp),
  });
  const pdf = await proofPdf(png, ctx.print_spec, `${ctx.order_no} proof v${next}`, [
    `Order ${ctx.order_no}, item ${ctx.line_no}: ${ctx.product_name}`,
    `Version ${next}`,
    ...ctx.summary.map((s) => `${s.label}: ${s.value}`),
    ...(ctx.csv_import_id ? [`Showing the first of ${ctx.quantity} personalised pieces`] : []),
  ]);
  const dir = `${ctx.order_no}/item-${ctx.line_no}/v${next}-${randomUUID().slice(0, 8)}`;
  await storage().put("proofs", `${dir}/proof.png`, png, "image/png");
  await storage().put("proofs", `${dir}/proof.pdf`, pdf, "application/pdf");

  const id = await asService(async (q) => {
    const now = await itemContext(q, itemId, true);
    if (now.current_version !== ctx.current_version || now.stage !== ctx.stage)
      throw conflict("Someone else updated this order just now. Reload and try again");
    if (newVersion) {
      const [{ v }] = await q<{ v: number }>(
        "select max(version)::int + 1 as v from design_versions where design_id = $1",
        [ctx.design_id],
      );
      await insertVersion(q, {
        id: newVersion.id,
        designId: ctx.design_id,
        version: v,
        doc: null,
        uploadId: newVersion.uploadId,
        previewPath: null,
        by: admin.id,
      });
      versionId = newVersion.id;
    }
    await q(
      "update proof_versions set status = 'superseded' where proof_id = $1 and status in ('pending_review','changes_requested')",
      [ctx.proof_id],
    );
    const [p] = await q<{ id: string }>(
      "insert into proof_versions (proof_id, version, design_version_id, pdf_path, preview_path, note, submitted_by) values ($1,$2,$3,$4,$5,$6,$7) returning id",
      [ctx.proof_id, next, versionId, `${dir}/proof.pdf`, `${dir}/proof.png`, o.note, admin.id],
    );
    await q("update proofs set current_version = $2 where id = $1", [ctx.proof_id, next]);
    let stage = now.stage;
    if (stage === "order") {
      await moveStage(q, ctx.order_id, "order", "artwork", "Artwork checked", admin);
      stage = "artwork";
    }
    if (stage === "artwork")
      await moveStage(
        q,
        ctx.order_id,
        "artwork",
        "proof",
        `Proof v${next} sent for ${ctx.product_name}`,
        admin,
      );
    return p.id;
  });
  await audit(admin, "proof.sent", "proof_version", id, {
    order: ctx.order_no,
    version: next,
    artwork: o.artwork,
  });
  await notify(ctx.user_id, {
    event: "proof_ready",
    title: `Proof v${next} is ready for ${ctx.order_no}`,
    body: `Your proof for ${ctx.product_name} is ready. Check it carefully, then approve it or ask for changes. Printing starts only after you approve.${o.note ? `\nNote from the studio: ${o.note}` : ""}`,
    link: `/account/proofs/${id}`,
    cta: "Review proof",
  });
  return { id, version: next };
}

/** A proof as shown on the review page. */
export interface ProofView {
  id: string;
  version: number;
  status: ProofStatus;
  note: string;
  created_at: string;
  is_current: boolean;
  user_id: string;
  order_id: string;
  order_no: string;
  product_name: string;
  quantity: number;
  csv_import_id: string | null;
  summary: { label: string; value: string }[];
  history: {
    id: string;
    version: number;
    status: ProofStatus;
    note: string;
    created_at: string;
    decisions: { action: string; comment: string; actor_name: string; created_at: string }[];
  }[];
}
/** Loads proofs with their order and item. */
const VIEW_SQL = `select v.id, v.version, v.status, v.note, v.created_at, v.version = p.current_version as is_current, o.user_id, o.id as order_id, o.order_no, i.product_name, i.quantity, i.csv_import_id, c.summary
  from proof_versions v join proofs p on p.id = v.proof_id join order_items i on i.id = p.order_item_id join orders o on o.id = i.order_id join order_configurations c on c.order_item_id = i.id`;
/** One proof with the history of all versions. */
export async function getProof(u: SessionUser, id: string): Promise<ProofView> {
  return asUser(u.id, async (q) => {
    const [v] = await q<ProofView>(`${VIEW_SQL} where v.id = $1`, [id]);
    if (!v || (u.role !== "admin" && v.user_id !== u.id)) throw notFound("Proof");
    v.history = await q(
      `select h.id, h.version, h.status, h.note, h.created_at, coalesce((select jsonb_agg(jsonb_build_object('action', a.action, 'comment', a.comment, 'actor_name', a.actor_name, 'created_at', a.created_at) order by a.created_at) from proof_approvals a where a.proof_version_id = h.id), '[]'::jsonb) as decisions
      from proof_versions h where h.proof_id = (select proof_id from proof_versions where id = $1) order by h.version desc`,
      [id],
    );
    return v;
  });
}
/** A proof in a list. */
export type ProofListRow = Omit<ProofView, "history" | "summary"> & { customer_name?: string };
/** Proofs of the customer, or of everyone for administrators. */
export const listProofs = (u: SessionUser, scope: "mine" | "all", onlyCurrent = true) =>
  asUser(u.id, (q) =>
    q<ProofListRow>(
      `${VIEW_SQL.replace("c.summary", "(select coalesce(nullif(full_name, ''), email) from profiles where id = o.user_id) as customer_name")} where ($1::uuid is null or o.user_id = $1) and (not $2::boolean or v.version = p.current_version) order by (v.status = 'pending_review' and v.version = p.current_version) desc, v.created_at desc limit 200`,
      [scope === "mine" ? u.id : null, onlyCurrent],
    ),
  );

/** Loads a proof's picture or PDF, if the viewer may see it. */
export async function proofFile(u: SessionUser, id: string, kind: "png" | "pdf") {
  const [v] = await asUser(u.id, (q) =>
    q<{ pdf_path: string; preview_path: string; order_no: string; version: number }>(
      "select v.pdf_path, v.preview_path, o.order_no, v.version from proof_versions v join proofs p on p.id = v.proof_id join order_items i on i.id = p.order_item_id join orders o on o.id = i.order_id where v.id = $1",
      [id],
    ),
  );
  if (!v) throw notFound("Proof");
  return {
    data: await storage().get("proofs", kind === "pdf" ? v.pdf_path : v.preview_path),
    name: `${v.order_no}_Proof_v${v.version}.${kind}`,
  };
}

/** Customer's decision. Only the owner can decide, only on the current version, only once. */
export async function decideProof(
  u: SessionUser,
  id: string,
  action: "approved" | "changes_requested",
  comment: string,
) {
  if (action === "changes_requested" && comment.trim().length < 5)
    throw badRequest("Describe what should change", { fields: { comment: "Describe what should change" } });
  const r = await asService(async (q) => {
    const [v] = await q<{ version: number; status: ProofStatus; item_id: string; current_version: number }>(
      "select v.version, v.status, p.order_item_id as item_id, p.current_version from proof_versions v join proofs p on p.id = v.proof_id where v.id = $1",
      [id],
    );
    if (!v) throw notFound("Proof");
    const ctx = await itemContext(q, v.item_id, true);
    if (ctx.user_id !== u.id)
      throw u.role === "admin" ? forbidden("Only the customer can approve a proof") : notFound("Proof");
    const [fresh] = await q<{ status: ProofStatus }>(
      "select status from proof_versions where id = $1 for update",
      [id],
    );
    if (v.version !== ctx.current_version)
      throw conflict(`A newer proof (v${ctx.current_version}) has replaced this one`, "PROOF_SUPERSEDED");
    if (fresh.status !== "pending_review")
      throw conflict("This proof has already been decided", "PROOF_DECIDED");
    if (ctx.status !== "confirmed") throw conflict("This order is no longer open");
    await q(
      "insert into proof_approvals (proof_version_id, action, comment, actor_id, actor_name) values ($1,$2,$3,$4,$5)",
      [id, action, comment.trim(), u.id, u.full_name || u.email],
    );
    await q("update proof_versions set status = $2 where id = $1", [id, action]);
    if (action === "changes_requested" && ctx.stage === "proof")
      await moveStage(q, ctx.order_id, "proof", "artwork", `Changes requested on proof v${v.version}`, u);
    const [{ ok }] = await q<{ ok: boolean }>("select order_unlocked($1) as ok", [ctx.order_id]);
    // With several items in one order, another item's change request may have moved the job back.
    if (ok && ctx.stage === "artwork")
      await moveStage(q, ctx.order_id, "artwork", "proof", "All proofs approved", u);
    return { ...ctx, version: v.version, unlocked: ok };
  });
  if (action === "approved") {
    await notify(u.id, {
      event: "proof_approved",
      title: `You approved proof v${r.version} for ${r.order_no}`,
      body: `Thank you. ${r.product_name} is cleared for production exactly as shown on that proof.`,
      link: `/account/orders/${r.order_id}`,
      cta: "Track order",
    });
    await notifyAdmins({
      event: "proof_approved",
      title: `${r.order_no}: proof v${r.version} approved`,
      body: r.unlocked
        ? "Every item is approved. Production files are unlocked."
        : "Other items in this order still need approval.",
      link: `/admin/orders/${r.order_id}`,
      cta: "Open order",
    });
  } else {
    await notify(u.id, {
      event: "changes_requested",
      title: `Change request received for ${r.order_no}`,
      body: "We have your notes and will send a revised proof.",
      link: `/account/orders/${r.order_id}`,
      cta: "View order",
    });
    await notifyAdmins({
      event: "changes_requested",
      title: `${r.order_no}: changes requested on proof v${r.version}`,
      body: comment.trim(),
      link: `/admin/orders/${r.order_id}`,
      cta: "Open order",
    });
  }
  return { status: action, unlocked: r.unlocked };
}
