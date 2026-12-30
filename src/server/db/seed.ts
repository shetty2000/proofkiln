import { BRAND } from "@/lib/brand";
import type { Driver, Query } from "./driver";
import { categories, houseTiers, materials, products, settings } from "./seed-data";

/** Shorthand for JSON.stringify. */
const J = JSON.stringify;

/** Loads the starter catalogue once. Safe to run again: it does nothing if categories exist. */
export async function seedCatalogue(driver: Driver): Promise<boolean> {
  return driver.transaction(async (q) => {
    for (const [key, value, description, isPublic] of settings)
      await q(
        "insert into settings (key, value, description, is_public) values ($1, $2::text::jsonb, $3, $4) on conflict (key) do nothing",
        [key, J(value), description, isPublic],
      );
    if ((await q("select 1 from product_categories limit 1")).length) return false;

    const cat = new Map<string, string>();
    const mat = new Map<string, string>();
    let i = 0;
    for (const [slug, name, token, tagline, description, img] of categories) {
      const [r] = await q<{ id: string }>(
        "insert into product_categories (slug, name, file_token, tagline, description, image_url, sort_order) values ($1,$2,$3,$4,$5,$6,$7) returning id",
        [slug, name, token, tagline, description, `/images/${img}.webp`, i++],
      );
      cat.set(slug, r.id);
    }
    for (const [slug, name, description, swatch] of materials) {
      const [r] = await q<{ id: string }>(
        "insert into materials (slug, name, description, swatch) values ($1,$2,$3,$4) returning id",
        [slug, name, description, swatch],
      );
      mat.set(slug, r.id);
    }
    for (const [min, bps] of houseTiers)
      await q("insert into volume_discounts (product_id, min_qty, percent_bps) values (null, $1, $2)", [
        min,
        bps,
      ]);

    for (const p of products) await insertProduct(q, p, cat, mat);
    return true;
  });
}

/** Adds one product with its materials, options, prices and templates. */
async function insertProduct(
  q: Query,
  p: (typeof products)[number],
  cat: Map<string, string>,
  mat: Map<string, string>,
) {
  const [{ id }] = await q<{ id: string }>(
    `insert into products (category_id, slug, name, summary, description, image_url, is_featured,
       min_width_mm, max_width_mm, default_width_mm, min_height_mm, max_height_mm, default_height_mm, size_step_mm, size_presets, orientations,
       min_qty, max_qty, qty_step, outline, bleed_mm, safe_mm, dpi, cut_line, crop_marks, supports_csv)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15::text::jsonb,$16::text::jsonb,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26) returning id`,
    [
      cat.get(p.cat),
      p.slug,
      p.name,
      p.summary,
      p.description,
      `/images/${p.image}.webp`,
      !!p.featured,
      p.w[0],
      p.w[1],
      p.orient[0] === "portrait" ? p.h[2] : p.w[2],
      p.h[0],
      p.h[1],
      p.orient[0] === "portrait" ? p.w[2] : p.h[2],
      p.step ?? 1,
      J(p.presets.map(([label, width, height]) => ({ label, width, height }))),
      J(p.orient),
      p.qty[0],
      p.qty[1],
      p.qty[2],
      p.outline ?? "rect",
      p.bleed,
      p.safe,
      p.dpi,
      !!p.cut,
      p.bleed > 0,
      !!p.csv,
    ],
  );
  let s = 0;
  for (const [slug, rate] of p.mats)
    await q(
      "insert into product_materials (product_id, material_id, rate_per_m2_minor, sort_order) values ($1,$2,$3,$4)",
      [id, mat.get(slug), rate, s++],
    );
  for (const [k, o] of p.opts.entries())
    await q(
      "insert into product_options (product_id, key, label, help, choices, default_value, sort_order) values ($1,$2,$3,$4,$5::text::jsonb,$6,$7)",
      [id, o.key, o.label, o.help ?? "", J(o.choices), o.def, k],
    );
  await q(
    "insert into pricing_rules (product_id, unit_base_minor, setup_minor, min_order_minor) values ($1,$2,$3,$4)",
    [id, ...p.price],
  );
  for (const [min, bps] of p.tiers ?? [])
    await q("insert into volume_discounts (product_id, min_qty, percent_bps) values ($1,$2,$3)", [
      id,
      min,
      bps,
    ]);
  for (const [k, t] of p.templates.entries()) {
    const [{ id: tid }] = await q<{ id: string }>(
      "insert into templates (product_id, name, description, width_mm, height_mm, bleed_mm, safe_mm, background, artwork, sort_order) values ($1,$2,$3,$4,$5,$6,$7,$8,$9::text::jsonb,$10) returning id",
      [id, t.name, t.description, p.w[2], p.h[2], p.bleed, p.safe, t.bg, J(t.art), k],
    );
    for (const [m, h] of t.ph.entries())
      await q(
        `insert into template_placeholders (template_id, key, label, default_value, x_mm, y_mm, width_mm, height_mm, font_id, color, align, min_pt, max_pt, min_tracking, max_tracking, sort_order)
               values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)`,
        [
          tid,
          h.key,
          h.label,
          h.value,
          ...h.box,
          h.font ?? "anton",
          h.color ?? "#101820",
          h.align ?? "center",
          h.pt[0],
          h.pt[1],
          h.track?.[0] ?? 0,
          h.track?.[1] ?? 0,
          m,
        ],
      );
  }
}

/** Fixed logins. LOCAL MODE ONLY: scripts/seed.ts generates random ones for Supabase. */
export const LOCAL_DEMO_USERS = [
  {
    email: "customer@proofkiln.test",
    password: "Proofkiln-demo-1",
    full_name: "Casey Morgan",
    company: "Ridgeline Events",
    role: "customer",
  },
  {
    email: "admin@proofkiln.test",
    password: "Proofkiln-admin-1",
    full_name: "Alex Reid",
    company: BRAND,
    role: "admin",
  },
];
/** Fills an empty local database and creates the two local logins. */
export async function seedIfEmpty(driver: Driver) {
  if (!(await seedCatalogue(driver))) return;
  const { hashPassword } = await import("../auth/local");
  for (const u of LOCAL_DEMO_USERS) {
    const hash = await hashPassword(u.password);
    await driver.transaction(async (q) => {
      const [r] = await q<{ id: string }>(
        "insert into auth.users (email, encrypted_password, raw_user_meta_data) values ($1,$2,$3::text::jsonb) returning id",
        [u.email, hash, J({ full_name: u.full_name, company: u.company })],
      );
      await q("update profiles set role = $2 where id = $1", [r.id, u.role]);
    });
  }
}
