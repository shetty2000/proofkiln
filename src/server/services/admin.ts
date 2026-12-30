import "server-only";
import { z } from "zod";
import { elementSchema } from "@/lib/artwork/types";
import { docFromTemplate } from "@/lib/artwork/geometry";
import { validateDoc } from "@/lib/artwork/validate";
import { FONT_IDS } from "@/lib/fonts";
import type { SessionUser } from "../auth";
import { asService, type Query } from "../db";
import { badRequest, conflict, notFound, unprocessable } from "../http/errors";
import { getProductById } from "./catalogue";
import { audit } from "./notifications";
import { loadFonts } from "./render";

/** A web address part. */
const slug = z
  .string()
  .trim()
  .regex(/^[a-z0-9-]+$/, "Use lowercase letters, numbers and hyphens")
  .max(80);
/** An identifier for options and placeholders. */
const key = z.string().regex(/^[a-z][a-z0-9_]*$/, "Keys use lowercase letters, numbers and underscores");
/** An amount of money in pence. */
const minor = z.number().int("Use whole minor units").min(0).max(100_000_000);
/** A size in millimetres. */
const mm = z.number().positive("Sizes must be above zero").max(5000);
/** Path of a picture on this site. */
const image = z
  .string()
  .trim()
  .max(300)
  .regex(/^(\/[\w./-]+|)$/, "Use a path from the public folder, such as /images/labels.webp");
/** A cut shape. */
const outline = z.enum(["rect", "rounded", "ellipse", "plate"]);
/** A list of volume discounts without repeats. */
const tiers = z
  .array(z.object({ min_qty: z.number().int().min(2), percent_bps: z.number().int().min(1).max(9000) }))
  .max(20)
  .refine(
    (t) => new Set(t.map((x) => x.min_qty)).size === t.length,
    "Each quantity threshold can appear once",
  );

/** Checks a product sent by the console. */
export const productSchema = z
  .object({
    id: z.uuid().optional(),
    category_id: z.uuid("Choose a division"),
    slug,
    name: z.string().trim().min(2, "Enter a name").max(120),
    summary: z.string().trim().max(200),
    description: z.string().trim().max(2000),
    image_url: image,
    status: z.enum(["draft", "active", "archived"]),
    is_featured: z.boolean(),
    min_width_mm: mm,
    max_width_mm: mm,
    min_height_mm: mm,
    max_height_mm: mm,
    size_step_mm: mm,
    default_width_mm: mm,
    default_height_mm: mm,
    size_presets: z
      .array(z.object({ label: z.string().trim().min(1).max(40), width: mm, height: mm }))
      .max(12),
    orientations: z.array(z.enum(["landscape", "portrait"])).min(1, "Allow at least one orientation"),
    min_qty: z.number().int().min(1),
    max_qty: z.number().int().min(1).max(1_000_000),
    qty_step: z.number().int().min(1),
    outline,
    bleed_mm: z.number().min(0).max(50),
    safe_mm: z.number().min(0).max(100),
    dpi: z.number().int().min(72).max(1200),
    output_formats: z.array(z.enum(["pdf", "png"])).min(1, "Choose at least one output format"),
    cut_line: z.boolean(),
    crop_marks: z.boolean(),
    supports_csv: z.boolean(),
    materials: z
      .array(z.object({ id: z.uuid(), rate_per_m2_minor: minor }))
      .min(1, "Choose at least one material"),
    options: z
      .array(
        z.object({
          key,
          label: z.string().trim().min(1).max(60),
          help: z.string().max(200).default(""),
          default_value: z.string(),
          choices: z
            .array(
              z.object({
                value: z
                  .string()
                  .regex(/^[a-z0-9_-]+$/i, "Choice values use letters, numbers and hyphens")
                  .max(40),
                label: z.string().trim().min(1).max(80),
                charge: z.enum(["none", "per_unit", "per_order", "percent"]),
                amount: z.number().int().min(0).max(10_000_000),
                outline: outline.optional(),
              }),
            )
            .min(1),
        }),
      )
      .max(12),
    tiers,
    pricing: z.object({ unit_base_minor: minor, setup_minor: minor, min_order_minor: minor }),
  })
  .superRefine((p, c) => {
    /** Reports a problem on one field. */
    const bad = (path: string, message: string) => c.addIssue({ code: "custom", path: [path], message });
    if (p.max_width_mm < p.min_width_mm) bad("max_width_mm", "Maximum width is below the minimum");
    if (p.max_height_mm < p.min_height_mm) bad("max_height_mm", "Maximum height is below the minimum");
    if (p.max_qty < p.min_qty) bad("max_qty", "Maximum quantity is below the minimum");
    if (p.min_qty % p.qty_step) bad("min_qty", "Minimum quantity must be a multiple of the step");
    const portrait = p.orientations.length > 1 && p.default_height_mm > p.default_width_mm;
    const [w, h] = portrait
      ? [p.default_height_mm, p.default_width_mm]
      : [p.default_width_mm, p.default_height_mm];
    if (w < p.min_width_mm || w > p.max_width_mm)
      bad("default_width_mm", "The default width is outside the limits");
    if (h < p.min_height_mm || h > p.max_height_mm)
      bad("default_height_mm", "The default height is outside the limits");
    if (new Set(p.options.map((o) => o.key)).size !== p.options.length)
      bad("options", "Option keys must be unique");
    for (const o of p.options)
      if (!o.choices.some((x) => x.value === o.default_value))
        bad("options", `${o.label}: the default is not one of its choices`);
  });

/** Creates or updates a product with everything attached to it. */
export async function saveProduct(a: SessionUser, p: z.infer<typeof productSchema>): Promise<string> {
  const cols = [
    "category_id",
    "slug",
    "name",
    "summary",
    "description",
    "image_url",
    "status",
    "is_featured",
    "min_width_mm",
    "max_width_mm",
    "min_height_mm",
    "max_height_mm",
    "size_step_mm",
    "default_width_mm",
    "default_height_mm",
    "min_qty",
    "max_qty",
    "qty_step",
    "outline",
    "bleed_mm",
    "safe_mm",
    "dpi",
    "cut_line",
    "crop_marks",
    "supports_csv",
  ] as const;
  const json = ["size_presets", "orientations", "output_formats"] as const;
  const names = [...cols, ...json];
  const vals = [...cols.map((c) => p[c]), ...json.map((c) => JSON.stringify(p[c]))];
  const ph = names.map((_, i) => `$${i + 1}${i >= cols.length ? "::text::jsonb" : ""}`);
  const id = await asService(async (q) => {
    const [r] = p.id
      ? await q<{ id: string }>(
          `update products set ${names.map((c, i) => `${c} = ${ph[i]}`).join(", ")} where id = $${names.length + 1} returning id`,
          [...vals, p.id],
        )
      : await q<{ id: string }>(
          `insert into products (${names.join(", ")}) values (${ph.join(", ")}) returning id`,
          vals,
        );
    if (!r) throw notFound("Product");
    await q("delete from product_materials where product_id = $1", [r.id]);
    for (const [i, m] of p.materials.entries())
      await q(
        "insert into product_materials (product_id, material_id, rate_per_m2_minor, sort_order) values ($1,$2,$3,$4)",
        [r.id, m.id, m.rate_per_m2_minor, i],
      );
    await q("delete from product_options where product_id = $1", [r.id]);
    for (const [i, o] of p.options.entries())
      await q(
        "insert into product_options (product_id, key, label, help, choices, default_value, sort_order) values ($1,$2,$3,$4,$5::text::jsonb,$6,$7)",
        [r.id, o.key, o.label, o.help, JSON.stringify(o.choices), o.default_value, i],
      );
    await savePricing(q, r.id, p.pricing, p.tiers);
    return r.id;
  });
  await audit(a, p.id ? "product.updated" : "product.created", "product", id, {
    name: p.name,
    status: p.status,
  });
  return id;
}
/** Replaces the prices and discounts of a product, or the house discounts. */
async function savePricing(
  q: Query,
  id: string | null,
  pr: z.infer<typeof productSchema>["pricing"] | null,
  t: z.infer<typeof tiers>,
) {
  if (id && pr)
    await q(
      `insert into pricing_rules (product_id, unit_base_minor, setup_minor, min_order_minor) values ($1,$2,$3,$4)
     on conflict (product_id) do update set unit_base_minor = excluded.unit_base_minor, setup_minor = excluded.setup_minor, min_order_minor = excluded.min_order_minor, updated_at = now()`,
      [id, pr.unit_base_minor, pr.setup_minor, pr.min_order_minor],
    );
  await q("delete from volume_discounts where product_id is not distinct from $1::uuid", [id]);
  for (const x of t)
    await q("insert into volume_discounts (product_id, min_qty, percent_bps) values ($1,$2,$3)", [
      id,
      x.min_qty,
      x.percent_bps,
    ]);
}
/** Tiers set on the product itself, as opposed to the house defaults it would otherwise inherit. */
export const ownTiers = (id: string) =>
  asService((q) =>
    q<{ min_qty: number; percent_bps: number }>(
      "select min_qty, percent_bps from volume_discounts where product_id = $1 order by min_qty",
      [id],
    ),
  );
/** The house volume discounts. */
export const houseTiers = () =>
  asService((q) =>
    q<{ min_qty: number; percent_bps: number }>(
      "select min_qty, percent_bps from volume_discounts where product_id is null order by min_qty",
    ),
  );
/** Checks a pricing change. */
export const pricingSchema = z.object({
  product_id: z.uuid().nullable(),
  pricing: productSchema.shape.pricing.nullable(),
  tiers,
  materials: z.array(z.object({ id: z.uuid(), rate_per_m2_minor: minor })).default([]),
});
/** Saves a pricing change. */
export async function updatePricing(a: SessionUser, i: z.infer<typeof pricingSchema>) {
  await asService(async (q) => {
    await savePricing(q, i.product_id, i.pricing, i.tiers);
    for (const m of i.materials)
      await q(
        "update product_materials set rate_per_m2_minor = $3 where product_id = $1 and material_id = $2",
        [i.product_id, m.id, m.rate_per_m2_minor],
      );
  });
  await audit(a, "pricing.updated", "product", i.product_id, { ...i });
}

/** Checks a division. */
export const categorySchema = z.object({
  id: z.uuid().optional(),
  slug,
  name: z.string().trim().min(2, "Enter a name").max(80),
  file_token: z
    .string()
    .regex(/^[A-Za-z0-9]+$/, "Use letters and numbers only")
    .max(40),
  tagline: z.string().trim().max(120),
  description: z.string().trim().max(600),
  image_url: image,
  sort_order: z.number().int().min(0),
  is_active: z.boolean(),
});
/** Checks a material. */
export const materialSchema = z.object({
  id: z.uuid().optional(),
  slug,
  name: z.string().trim().min(2, "Enter a name").max(80),
  description: z.string().trim().max(200),
  swatch: z.string().regex(/^#[0-9A-Fa-f]{6}$/, "Use a colour like #C58A50"),
  is_active: z.boolean(),
});
/** Creates or updates a row in a simple table. */
async function upsert(
  a: SessionUser,
  table: "product_categories" | "materials",
  v: Record<string, unknown> & { id?: string },
) {
  const { id, ...rest } = v;
  const names = Object.keys(rest);
  const vals = Object.values(rest); // names come from the schema above, never from the request
  const [r] = await asService((q) =>
    id
      ? q<{ id: string }>(
          `update ${table} set ${names.map((c, i) => `${c} = $${i + 1}`).join(", ")} where id = $${names.length + 1} returning id`,
          [...vals, id],
        )
      : q<{ id: string }>(
          `insert into ${table} (${names.join(", ")}) values (${names.map((_, i) => `$${i + 1}`).join(", ")}) returning id`,
          vals,
        ),
  );
  if (!r) throw notFound();
  await audit(a, `${table}.${id ? "updated" : "created"}`, table, r.id, { name: rest.name });
  return r.id;
}
/** Saves a division. */
export const saveCategory = (a: SessionUser, v: z.infer<typeof categorySchema>) =>
  upsert(a, "product_categories", v);
/** Saves a material. */
export const saveMaterial = (a: SessionUser, v: z.infer<typeof materialSchema>) => upsert(a, "materials", v);
/** A material with the number of products using it. */
export interface MaterialRow {
  id: string;
  slug: string;
  name: string;
  description: string;
  swatch: string;
  is_active: boolean;
  used_by: number;
}
/** All materials. */
export const listMaterials = () =>
  asService((q) =>
    q<MaterialRow>(
      "select m.id, m.slug, m.name, m.description, m.swatch, m.is_active, (select count(*)::int from product_materials p where p.material_id = m.id) as used_by from materials m order by m.name",
    ),
  );
/** All divisions, including hidden ones. */
export const listCategoriesAdmin = () =>
  asService((q) =>
    q<z.infer<typeof categorySchema> & { id: string; products: number }>(
      "select c.id, c.slug, c.name, c.file_token, c.tagline, c.description, c.image_url, c.sort_order, c.is_active, (select count(*)::int from products p where p.category_id = c.id and p.status <> 'archived') as products from product_categories c order by c.sort_order",
    ),
  );

/** A position in millimetres; it may reach into the bleed. */
const pos = z.number().min(-200).max(5000);
/** Checks a template. */
export const templateSchema = z.object({
  id: z.uuid().optional(),
  product_id: z.uuid("Choose a product"),
  name: z.string().trim().min(2, "Enter a name").max(80),
  description: z.string().trim().max(200),
  width_mm: mm,
  height_mm: mm,
  bleed_mm: z.number().min(0).max(50),
  safe_mm: z.number().min(0).max(100),
  min_text_pt: z.number().min(1).max(500),
  max_text_pt: z.number().min(1).max(5000),
  background: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
  artwork: z.array(elementSchema).max(60),
  is_active: z.boolean(),
  sort_order: z.number().int().min(0),
  placeholders: z
    .array(
      z.object({
        key,
        label: z.string().trim().min(1).max(60),
        default_value: z.string().max(200),
        x_mm: pos,
        y_mm: pos,
        width_mm: mm,
        height_mm: mm,
        font_id: z.enum(FONT_IDS),
        color: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
        align: z.enum(["left", "center", "right"]),
        min_pt: z.number().positive(),
        max_pt: z.number().positive().max(5000),
        min_tracking: z.number().int().min(-200).max(1000),
        max_tracking: z.number().int().min(-200).max(1000),
        shrink_to_fit: z.boolean(),
        required: z.boolean(),
        sort_order: z.number().int(),
      }),
    )
    .max(30),
});
/** Creates or updates a template after checking that it can be printed. */
export async function saveTemplate(a: SessionUser, t: z.infer<typeof templateSchema>): Promise<string> {
  const product = await getProductById(t.product_id);
  for (const p of t.placeholders) {
    if (p.max_pt < p.min_pt) throw badRequest(`${p.label}: maximum size is below the minimum`);
    if (p.max_tracking < p.min_tracking)
      throw badRequest(`${p.label}: maximum tracking is below the minimum`);
  }
  // A template must pass the same rules customers face, with its own starting text in place.
  const full = { ...t, id: "00000000-0000-4000-8000-000000000000" };
  const issues = validateDoc(
    docFromTemplate(full, t.width_mm, t.height_mm),
    {
      safe: Math.max(t.safe_mm, product.safe_mm),
      outline: product.outline,
      minTextPt: t.min_text_pt,
      maxTextPt: t.max_text_pt,
    },
    await loadFonts(),
    full,
    () => null,
  ).filter((i) => i.level === "error" && i.code !== "EMPTY" && i.code !== "TEXT_EMPTY");
  if (issues.length) throw unprocessable(issues[0].message, { issues }, "TEMPLATE_INVALID");
  const id = await asService(async (q) => {
    const v = [
      t.product_id,
      t.name,
      t.description,
      t.width_mm,
      t.height_mm,
      t.bleed_mm,
      t.safe_mm,
      t.min_text_pt,
      t.max_text_pt,
      t.background,
      JSON.stringify(t.artwork),
      t.is_active,
      t.sort_order,
    ];
    const [r] = t.id
      ? await q<{ id: string }>(
          "update templates set product_id=$1, name=$2, description=$3, width_mm=$4, height_mm=$5, bleed_mm=$6, safe_mm=$7, min_text_pt=$8, max_text_pt=$9, background=$10, artwork=$11::text::jsonb, is_active=$12, sort_order=$13 where id=$14 returning id",
          [...v, t.id],
        )
      : await q<{ id: string }>(
          "insert into templates (product_id, name, description, width_mm, height_mm, bleed_mm, safe_mm, min_text_pt, max_text_pt, background, artwork, is_active, sort_order) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11::text::jsonb,$12,$13) returning id",
          v,
        );
    if (!r) throw notFound("Template");
    await q("delete from template_placeholders where template_id = $1", [r.id]);
    for (const p of t.placeholders)
      await q(
        `insert into template_placeholders (template_id, key, label, default_value, x_mm, y_mm, width_mm, height_mm, font_id, color, align, min_pt, max_pt, min_tracking, max_tracking, shrink_to_fit, required, sort_order) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18)`,
        [
          r.id,
          p.key,
          p.label,
          p.default_value,
          p.x_mm,
          p.y_mm,
          p.width_mm,
          p.height_mm,
          p.font_id,
          p.color,
          p.align,
          p.min_pt,
          p.max_pt,
          p.min_tracking,
          p.max_tracking,
          p.shrink_to_fit,
          p.required,
          p.sort_order,
        ],
      );
    return r.id;
  });
  await audit(a, t.id ? "template.updated" : "template.created", "template", id, { name: t.name });
  return id;
}

/** A customer in the list. */
export interface CustomerRow {
  id: string;
  email: string;
  full_name: string;
  company: string;
  role: string;
  status: string;
  created_at: string;
  orders: number;
  spent: number;
  last_order: string | null;
}
/** Searches customers. */
export async function listCustomers(f: { q?: string; status?: string; page?: number }) {
  const size = 20;
  const page = Math.max(1, f.page ?? 1);
  const like = f.q ? `%${f.q.replace(/[%_\\]/g, "\\$&")}%` : null;
  const w =
    "where ($1::text is null or u.full_name ilike $1 or u.email ilike $1 or u.company ilike $1) and ($2::text is null or u.status = $2)";
  return asService(async (q) => {
    const [{ n }] = await q<{ n: number }>(`select count(*)::int as n from profiles u ${w}`, [
      like,
      f.status ?? null,
    ]);
    const rows = await q<CustomerRow>(
      `select u.id, u.email, u.full_name, u.company, u.role, u.status, u.created_at, (select count(*)::int from orders o where o.user_id = u.id) as orders,
      (select coalesce(sum(total_minor),0)::int from orders o where o.user_id = u.id and o.status in ('confirmed','completed')) as spent, (select max(placed_at) from orders o where o.user_id = u.id) as last_order from profiles u ${w} order by u.created_at desc limit ${size} offset ${(page - 1) * size}`,
      [like, f.status ?? null],
    );
    return { rows, total: n, page, pages: Math.max(1, Math.ceil(n / size)) };
  });
}
/** One customer with designs and proofs. */
export async function getCustomer(id: string) {
  return asService(async (q) => {
    const [c] = await q<CustomerRow & { phone: string; billing: Record<string, string> }>(
      "select id, email, full_name, company, phone, billing, role, status, created_at from profiles where id = $1",
      [id],
    );
    if (!c) throw notFound("Customer");
    const designs = await q<{
      id: string;
      name: string;
      product_name: string;
      version_id: string;
      updated_at: string;
      current_version: number;
    }>(
      "select d.id, d.name, p.name as product_name, v.id as version_id, d.updated_at, d.current_version from customer_designs d join products p on p.id = d.product_id join design_versions v on v.design_id = d.id and v.version = d.current_version where d.user_id = $1 order by d.updated_at desc limit 24",
      [id],
    );
    const proofs = await q<{
      id: string;
      order_id: string;
      order_no: string;
      product_name: string;
      version: number;
      status: string;
      created_at: string;
    }>(
      "select v.id, o.id as order_id, o.order_no, i.product_name, v.version, v.status, v.created_at from proof_versions v join proofs p on p.id = v.proof_id join order_items i on i.id = p.order_item_id join orders o on o.id = i.order_id where o.user_id = $1 order by v.created_at desc limit 50",
      [id],
    );
    return { ...c, designs, proofs };
  });
}
/** Changes a customer's role or status. */
export async function updateCustomer(
  a: SessionUser,
  id: string,
  i: { status?: "active" | "suspended"; role?: "customer" | "admin" },
) {
  if (id === a.id) throw conflict("You cannot change your own role or status. Ask another administrator");
  await asService(async (q) => {
    const [c] = await q(
      "update profiles set status = coalesce($2, status), role = coalesce($3, role) where id = $1 returning id",
      [id, i.status ?? null, i.role ?? null],
    );
    if (!c) throw notFound("Customer");
  });
  await audit(a, "customer.updated", "profile", id, i);
}

/** Checks the business settings. */
export const settingsSchema = z.object({
  business_name: z.string().trim().min(1, "Enter the business name").max(80),
  business_address: z.string().trim().max(300),
  contact_email: z.union([z.literal(""), z.email("Enter a valid email")]),
  tax_number: z.string().trim().max(40),
  currency: z
    .string()
    .regex(/^[A-Z]{3}$/, "Use a three-letter code such as GBP")
    .refine((c) => {
      try {
        return (
          new Intl.NumberFormat("en", { style: "currency", currency: c }).resolvedOptions()
            .maximumFractionDigits === 2
        );
      } catch {
        return false;
      }
    }, "Only currencies with two decimal places are supported"),
  locale: z.string().refine((l) => {
    try {
      return Intl.NumberFormat.supportedLocalesOf(l).length > 0;
    } catch {
      return false;
    }
  }, "Use a locale such as en-GB"),
  tax_label: z.string().trim().min(1, "Enter the tax name").max(20),
  tax_rate_bps: z.number().int().min(0).max(10000),
  max_upload_mb: z.number().int().min(1).max(100),
  max_csv_rows: z.number().int().min(1).max(5000),
});
/** Saves the business settings. */
export async function saveSettings(a: SessionUser, s: z.infer<typeof settingsSchema>) {
  await asService(async (q) => {
    for (const [k, v] of Object.entries(s))
      await q(
        "insert into settings (key, value, is_public, updated_at) values ($1, $2::text::jsonb, false, now()) on conflict (key) do update set value = excluded.value, updated_at = now()",
        [k, JSON.stringify(v)],
      );
  });
  await audit(a, "settings.updated", "settings", null, s);
}
/** A logged email. */
export interface EmailRow {
  id: string;
  event: string;
  recipient: string;
  subject: string;
  provider: string;
  status: string;
  error: string | null;
  created_at: string;
}
/** The latest logged emails. */
export const listEmails = () =>
  asService((q) =>
    q<EmailRow>(
      "select id, event, recipient, subject, provider, status, error, created_at from email_events order by created_at desc limit 200",
    ),
  );
/** Contents of a logged email. */
export async function getEmailHtml(id: string) {
  const [e] = await asService((q) =>
    q<{ html: string }>("select html from email_events where id = $1", [id]),
  );
  if (!e) throw notFound("Email");
  return e.html;
}
/** The latest administrator actions. */
export const listAudit = () =>
  asService((q) =>
    q<{
      id: string;
      action: string;
      entity: string;
      detail: Record<string, unknown>;
      created_at: string;
      actor: string | null;
    }>(
      "select a.id, a.action, a.entity, a.detail, a.created_at, coalesce(nullif(p.full_name, ''), p.email) as actor from audit_logs a left join profiles p on p.id = a.actor_id order by a.created_at desc limit 200",
    ),
  );
/** The latest contact form messages. */
export const listMessages = () =>
  asService((q) =>
    q<{ id: string; name: string; email: string; topic: string; message: string; created_at: string }>(
      "select id, name, email, topic, message, created_at from contact_messages order by created_at desc limit 100",
    ),
  );
