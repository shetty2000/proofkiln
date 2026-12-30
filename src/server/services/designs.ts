import "server-only";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { docSchema, type ArtworkDoc } from "@/lib/artwork/types";
import { DEFAULT_TEXT_LIMITS, validateDoc, type Issue } from "@/lib/artwork/validate";
import { printSpec, validateConfig } from "@/lib/config-rules";
import type { Product, ProductConfig } from "@/lib/types";
import type { SessionUser } from "../auth";
import { asService, asUser, type Query } from "../db";
import { badRequest, notFound, unprocessable } from "../http/errors";
import { storage } from "../storage";
import { getProductById, getTemplate } from "./catalogue";
import { loadFonts, renderPng, sourceForVersion, uploadsById, type Source } from "./render";
import { getUpload } from "./uploads";

/** Checks a configuration sent by the browser. */
export const configSchema = z.object({
  width: z.number(),
  height: z.number(),
  materialId: z.string(),
  orientation: z.enum(["landscape", "portrait"]),
  quantity: z.number().int(),
  options: z.record(z.string(), z.string()),
});
/** Checks a request to save a design. */
export const saveDesignSchema = z
  .object({
    id: z.uuid().optional(),
    name: z.string().trim().min(1, "Give the design a name").max(120),
    productId: z.uuid(),
    config: configSchema,
    doc: docSchema.optional(),
    uploadId: z.uuid().optional(),
  })
  .refine((v) => !!v.doc !== !!v.uploadId, "Send either a document or an upload");

/** A design with its latest version. */
export interface DesignRow {
  id: string;
  name: string;
  product_id: string;
  product_name: string;
  product_slug: string;
  product_status: string;
  config: ProductConfig;
  current_version: number;
  version_id: string;
  source: "editor" | "upload";
  updated_at: string;
  approved: boolean;
  supports_csv: boolean;
}
/** Loads designs with their latest version. */
const DESIGN_SQL = `select d.id, d.name, d.product_id, coalesce(p.name, 'Archived product') as product_name, coalesce(p.slug, '') as product_slug, coalesce(p.status, 'archived') as product_status, coalesce(p.supports_csv, false) as supports_csv,
    d.config, d.current_version, v.id as version_id, v.source, d.updated_at,
    exists (select 1 from proof_versions pv join design_versions dv on dv.id = pv.design_version_id where dv.design_id = d.id and pv.status = 'approved') as approved
  from customer_designs d join design_versions v on v.design_id = d.id and v.version = d.current_version left join products p on p.id = d.product_id`;

/** The customer's designs. */
export const listDesigns = (u: SessionUser) =>
  asUser(u.id, (q) =>
    q<DesignRow>(`${DESIGN_SQL} where d.user_id = $1 and d.archived_at is null order by d.updated_at desc`, [
      u.id,
    ]),
  );

/** One design with its artwork. */
export async function getDesign(
  u: SessionUser,
  id: string,
): Promise<DesignRow & { doc: ArtworkDoc | null; upload_id: string | null }> {
  const [r] = await asUser(u.id, (q) =>
    q<DesignRow & { doc: ArtworkDoc | null; upload_id: string | null }>(
      DESIGN_SQL.replace("v.source,", "v.source, v.doc, v.upload_id,") + " where d.id = $1",
      [id],
    ),
  );
  if (!r) throw notFound("Design");
  return r;
}

/** Full server-side check of an editor document. The browser runs the same rules, but its answer is not trusted. */
export async function checkDoc(
  u: SessionUser,
  product: Product,
  config: ProductConfig,
  doc: ArtworkDoc,
): Promise<{ issues: Issue[]; source: Source }> {
  const spec = printSpec(product, config);
  if (Math.abs(doc.width - spec.width) > 0.01 || Math.abs(doc.height - spec.height) > 0.01)
    throw badRequest("The artwork size does not match the configured size", undefined, "SIZE_MISMATCH");
  const template = doc.templateId ? await getTemplate(doc.templateId) : null;
  if (template && template.product_id !== product.id)
    throw badRequest("This template belongs to another product");
  const ids = doc.elements.flatMap((e) => (e.type === "image" ? [e.fileId] : []));
  const own = new Set(
    (
      await asUser(u.id, (q) =>
        q<{ id: string }>(
          "select id from uploaded_files where status = 'ready' and id in (select jsonb_array_elements_text($1::text::jsonb)::uuid)",
          [JSON.stringify(ids)],
        ),
      )
    ).map((r) => r.id),
  );
  const images = await uploadsById(ids.filter((i) => own.has(i)));
  const issues = validateDoc(
    doc,
    {
      safe: product.safe_mm,
      outline: spec.outline,
      ...(template
        ? { minTextPt: template.min_text_pt, maxTextPt: template.max_text_pt }
        : DEFAULT_TEXT_LIMITS),
    },
    await loadFonts(),
    template,
    (id) => {
      const i = images.get(id);
      return i
        ? { width_px: i.width_px, height_px: i.height_px, vector: i.ext !== "png" && i.ext !== "jpg" }
        : null;
    },
  );
  return { issues, source: { kind: "doc", doc, images } };
}
/** Stops with an error if the configuration is not valid. */
export function assertConfig(p: Product, c: ProductConfig) {
  const fields = validateConfig(p, c);
  if (Object.keys(fields).length)
    throw badRequest(Object.values(fields)[0], { fields }, "INVALID_CONFIGURATION");
}

/** Checks, draws and saves a design as a new version. */
export async function saveDesign(u: SessionUser, i: z.infer<typeof saveDesignSchema>) {
  const product = await getProductById(i.productId);
  if (product.status !== "active")
    throw badRequest("This product is no longer available", undefined, "PRODUCT_UNAVAILABLE");
  assertConfig(product, i.config);
  let source: Source;
  let issues: Issue[] = [];
  if (i.doc) {
    ({ issues, source } = await checkDoc(u, product, i.config, i.doc));
    const errors = issues.filter((x) => x.level === "error");
    if (errors.length) throw unprocessable(errors[0].message, { issues }, "ARTWORK_INVALID");
  } else {
    const up = await getUpload(u, i.uploadId!);
    if (up.user_id !== u.id || up.status !== "ready" || up.purpose === "csv")
      throw badRequest("Finish uploading the artwork first");
    source = { kind: "upload", upload: up };
  }
  // Render before writing anything: a design that cannot be drawn is not saved.
  const spec = printSpec(product, i.config);
  const preview = await renderPng(source, spec, { widthPx: previewWidth(spec), trimmed: true });
  const versionId = randomUUID();
  const previewPath = `${u.id}/designs/${versionId}.png`;
  await storage().put("artwork", previewPath, preview, "image/png");

  const id = await asService(async (q) => {
    let designId = i.id;
    let version = 1;
    if (designId) {
      const [d] = await q<{ current_version: number; product_id: string }>(
        "select current_version, product_id from customer_designs where id = $1 and user_id = $2 and archived_at is null for update",
        [designId, u.id],
      );
      if (!d) throw notFound("Design");
      if (d.product_id !== product.id) throw badRequest("This design belongs to another product");
      version = d.current_version + 1;
      await q(
        "update customer_designs set name = $2, config = $3::text::jsonb, current_version = $4 where id = $1",
        [designId, i.name, JSON.stringify(i.config), version],
      );
    } else {
      [{ id: designId }] = await q<{ id: string }>(
        "insert into customer_designs (user_id, product_id, name, config, current_version) values ($1,$2,$3,$4::text::jsonb,1) returning id",
        [u.id, product.id, i.name, JSON.stringify(i.config)],
      );
    }
    await insertVersion(q, {
      id: versionId,
      designId: designId!,
      version,
      doc: i.doc ?? null,
      uploadId: i.uploadId ?? null,
      previewPath,
      by: u.id,
    });
    return designId!;
  });
  return { id, versionId, issues };
}
/** Adds a design version. */
export function insertVersion(
  q: Query,
  v: {
    id: string;
    designId: string;
    version: number;
    doc: ArtworkDoc | null;
    uploadId: string | null;
    previewPath: string | null;
    by: string;
  },
) {
  return q(
    "insert into design_versions (id, design_id, version, source, doc, upload_id, preview_path, created_by) values ($1,$2,$3,$4,$5::text::jsonb,$6,$7,$8)",
    [
      v.id,
      v.designId,
      v.version,
      v.doc ? "editor" : "upload",
      v.doc ? JSON.stringify(v.doc) : null,
      v.uploadId,
      v.previewPath,
      v.by,
    ],
  );
}
/** Width of preview pictures; the longer side is 1000 pixels. */
export const previewWidth = (s: { width: number; height: number }) =>
  Math.round(s.width >= s.height ? 1000 : (1000 * s.width) / s.height);

/** Removes a design from the list; past orders keep their copy. */
export async function archiveDesign(u: SessionUser, id: string) {
  const r = await asService((q) =>
    q(
      "update customer_designs set archived_at = now() where id = $1 and user_id = $2 and archived_at is null returning id",
      [id, u.id],
    ),
  );
  if (!r.length) throw notFound("Design");
}
/** Copies a design. */
export async function duplicateDesign(u: SessionUser, id: string) {
  const d = await getDesign(u, id);
  return saveDesign(u, {
    name: `${d.name} copy`.slice(0, 120),
    productId: d.product_id,
    config: d.config,
    ...(d.doc ? { doc: d.doc } : { uploadId: d.upload_id! }),
  });
}
/** Preview image of a version, if the viewer may see it (RLS decides). */
export async function versionPreview(u: SessionUser, versionId: string): Promise<Buffer> {
  const [v] = await asUser(u.id, (q) =>
    q<{ preview_path: string | null }>("select preview_path from design_versions where id = $1", [versionId]),
  );
  if (!v?.preview_path) throw notFound("Preview");
  return storage().get("artwork", v.preview_path);
}
/** Draws an unsaved design with the print renderer. */
export async function livePreview(u: SessionUser, productId: string, config: ProductConfig, doc: ArtworkDoc) {
  const product = await getProductById(productId);
  assertConfig(product, config);
  const { issues, source } = await checkDoc(u, product, config, doc);
  const fatal = issues.find((i) => i.level === "error" && i.code !== "EMPTY" && i.code !== "TEXT_EMPTY");
  if (fatal) throw unprocessable(fatal.message, { issues }, "ARTWORK_INVALID");
  const spec = printSpec(product, config);
  return renderPng(source, spec, { widthPx: Math.round(previewWidth(spec) * 1.4), trimmed: true });
}
export { sourceForVersion };
