import { BRAND } from "@/lib/brand";
import "server-only";
import { z } from "zod";
import { elementSchema, type Template } from "@/lib/artwork/types";
import type { Category, Product, PublicSettings } from "@/lib/types";
import { asAnon, asService, type Query } from "../db";
import { notFound } from "../http/errors";

/** Shorthand for Number. */
const n = (v: unknown) => Number(v);

/** Loads a product with materials, options, discounts and prices in one query. */
const PRODUCT_SQL = `
  select p.*, c.slug as category_slug, c.name as category_name, c.file_token,
    coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'slug', m.slug, 'name', m.name, 'description', m.description, 'swatch', m.swatch, 'rate_per_m2_minor', pm.rate_per_m2_minor) order by pm.sort_order)
      from product_materials pm join materials m on m.id = pm.material_id where pm.product_id = p.id and m.is_active), '[]'::jsonb) as materials,
    coalesce((select jsonb_agg(jsonb_build_object('id', o.id, 'key', o.key, 'label', o.label, 'help', o.help, 'choices', o.choices, 'default_value', o.default_value) order by o.sort_order)
      from product_options o where o.product_id = p.id), '[]'::jsonb) as options,
    coalesce((select jsonb_agg(jsonb_build_object('min_qty', v.min_qty, 'percent_bps', v.percent_bps) order by v.min_qty) from volume_discounts v where v.product_id = p.id),
      (select jsonb_agg(jsonb_build_object('min_qty', v.min_qty, 'percent_bps', v.percent_bps) order by v.min_qty) from volume_discounts v where v.product_id is null), '[]'::jsonb) as tiers,
    (select jsonb_build_object('unit_base_minor', r.unit_base_minor, 'setup_minor', r.setup_minor, 'min_order_minor', r.min_order_minor) from pricing_rules r where r.product_id = p.id) as pricing
  from products p join product_categories c on c.id = p.category_id`;

/** Converts a database row into a product. */
function toProduct(r: Record<string, unknown>): Product {
  const { created_at, updated_at, ...rest } = r;
  void created_at;
  void updated_at;
  return {
    ...rest,
    pricing: r.pricing ?? { unit_base_minor: 0, setup_minor: 0, min_order_minor: 0 },
  } as unknown as Product;
}

/** Divisions shown on the site. */
export const listCategories = () =>
  asAnon((q) =>
    q<Category>(
      "select id, slug, name, file_token, tagline, description, image_url, sort_order, is_active from product_categories order by sort_order, name",
    ),
  );

/** Products on sale, optionally for one division or only featured ones. */
export async function listProducts(f: { category?: string; featured?: boolean } = {}): Promise<Product[]> {
  const rows = await asAnon((q) =>
    q(
      `${PRODUCT_SQL} where p.status = 'active' and c.is_active and ($1::text is null or c.slug = $1) and (not $2::boolean or p.is_featured) order by c.sort_order, p.created_at, p.name`,
      [f.category ?? null, !!f.featured],
    ),
  );
  return rows.map(toProduct);
}
/** A product on sale, by web address. */
export async function getProductBySlug(slug: string): Promise<Product> {
  const [r] = await asAnon((q) =>
    q(`${PRODUCT_SQL} where p.slug = $1 and p.status = 'active' and c.is_active`, [slug]),
  );
  if (!r) throw notFound("Product");
  return toProduct(r);
}
/** Any status. For admin screens and for reading past orders. */
export async function getProductById(id: string, q?: Query): Promise<Product> {
  const sql = `${PRODUCT_SQL} where p.id = $1`;
  const [r] = q ? await q(sql, [id]) : await asService((s) => s(sql, [id]));
  if (!r) throw notFound("Product");
  return toProduct(r);
}
/** Every product, for the console. */
export async function listAllProducts(): Promise<Product[]> {
  return (await asService((q) => q(`${PRODUCT_SQL} order by c.sort_order, p.status, p.name`))).map(toProduct);
}

/** Loads a template with its placeholders. */
const TEMPLATE_SQL = `select t.*, p.name as product_name,
    coalesce((select jsonb_agg(to_jsonb(h) - 'template_id' order by h.sort_order) from template_placeholders h where h.template_id = t.id), '[]'::jsonb) as placeholders
  from templates t join products p on p.id = t.product_id`;
/** Converts a database row into a template. */
function toTemplate(r: Record<string, unknown>): Template {
  const { created_at, updated_at, ...rest } = r;
  void created_at;
  void updated_at;
  // Same schema as customer documents, so tamper checks compare like with like.
  return { ...rest, artwork: z.array(elementSchema).parse(r.artwork) } as unknown as Template;
}
/** Templates offered for a product. */
export async function listTemplates(productId: string): Promise<Template[]> {
  return (
    await asAnon((q) =>
      q(`${TEMPLATE_SQL} where t.product_id = $1 and t.is_active order by t.sort_order`, [productId]),
    )
  ).map(toTemplate);
}
/** One template by id. */
export async function getTemplate(id: string): Promise<Template> {
  const [r] = await asService((q) => q(`${TEMPLATE_SQL} where t.id = $1`, [id]));
  if (!r) throw notFound("Template");
  return toTemplate(r);
}
/** Every template, for the console. */
export const listAllTemplates = async () =>
  (await asService((q) => q(`${TEMPLATE_SQL} order by p.name, t.sort_order`))).map(toTemplate);

/** Every setting, including private ones. Server only. */
export async function allSettings(): Promise<Record<string, unknown>> {
  const rows = await asService((q) => q<{ key: string; value: unknown }>("select key, value from settings"));
  return Object.fromEntries(rows.map((r) => [r.key, r.value]));
}
/** The settings pages may show. */
export async function publicSettings(): Promise<PublicSettings> {
  const s = await allSettings();
  return {
    business_name: String(s.business_name ?? BRAND),
    currency: String(s.currency ?? "GBP"),
    locale: String(s.locale ?? "en-GB"),
    tax_label: String(s.tax_label ?? "Tax"),
    tax_rate_bps: n(s.tax_rate_bps ?? 0),
    contact_email: String(s.contact_email ?? ""),
    max_upload_mb: n(s.max_upload_mb ?? 25),
    max_csv_rows: n(s.max_csv_rows ?? 1000),
  };
}
