import "server-only";
import { randomBytes } from "node:crypto";
import { z } from "zod";
import { calculatePrice } from "@/lib/pricing";
import { describeConfig, outlineFor, printSpec, validateConfig } from "@/lib/config-rules";
import { money } from "@/lib/format";
import type { OrderStatus, PriceBreakdown, Product, ProductConfig, ProofStatus, Stage } from "@/lib/types";
import type { SessionUser } from "../auth";
import { asService, asUser, type Query } from "../db";
import { badRequest, conflict, notFound } from "../http/errors";
import { getProductById, productsById, publicSettings } from "./catalogue";
import { assertConfig, configSchema } from "./designs";
import { notify, notifyAdmins } from "./notifications";

// ── basket ───────────────────────────────────────────────────────────
export const saveConfigSchema = z.object({
  id: z.uuid().optional(),
  productId: z.uuid(),
  config: configSchema,
  name: z.string().trim().max(120).optional(),
  designId: z.uuid().nullish(),
  csvImportId: z.uuid().nullish(),
  inBasket: z.boolean(),
});
/** A saved configuration with today's price and any problems. */
export interface SavedConfig {
  id: string;
  name: string;
  config: ProductConfig;
  in_basket: boolean;
  updated_at: string;
  reorder_of: string | null;
  design_version_id: string | null;
  design_id: string | null;
  design_name: string | null;
  csv_import_id: string | null;
  csv_file: string | null;
  csv_rows: number | null;
  product: Product;
  summary: { label: string; value: string }[];
  price: PriceBreakdown | null;
  problems: string[];
}

/** Saves a configuration, to the basket or for later. */
export async function saveConfiguration(
  u: SessionUser,
  i: z.infer<typeof saveConfigSchema>,
): Promise<string> {
  const product = await getProductById(i.productId);
  if (product.status !== "active")
    throw badRequest("This product is no longer available", undefined, "PRODUCT_UNAVAILABLE");
  const config = { ...i.config };
  let versionId: string | null = null;
  if (i.designId) {
    const [d] = await asUser(u.id, (q) =>
      q<{ vid: string; source: string; product_id: string; config: ProductConfig }>(
        "select v.id as vid, v.source, d.product_id, d.config from customer_designs d join design_versions v on v.design_id = d.id and v.version = d.current_version where d.id = $1 and d.user_id = $2 and d.archived_at is null",
        [i.designId, u.id],
      ),
    );
    if (!d || d.product_id !== product.id) throw notFound("Design");
    versionId = d.vid;
    if (d.config.width !== config.width || d.config.height !== config.height)
      throw badRequest(
        `This design was made at ${d.config.width} × ${d.config.height} mm. Open it in the studio to resize it, or change the size back`,
        undefined,
        "SIZE_MISMATCH",
      );
    // A design made for a rectangle can lose its corners on a circle. Uploaded files are the customer's own.
    if (d.source === "editor" && outlineFor(product, d.config) !== outlineFor(product, config))
      throw badRequest(
        "This design was made for another shape. Open it in the studio to fit it to this one",
        undefined,
        "SHAPE_MISMATCH",
      );
  }
  if (i.csvImportId) {
    const [c] = await asUser(u.id, (q) =>
      q<{ status: string; valid_rows: number; design_version_id: string }>(
        "select status, valid_rows, design_version_id from csv_imports where id = $1 and user_id = $2",
        [i.csvImportId, u.id],
      ),
    );
    if (!c) throw notFound("CSV import");
    if (c.status === "uploaded" || !c.valid_rows)
      throw badRequest("Match the CSV columns first. The list has no valid rows yet");
    versionId = c.design_version_id; // the list was checked against exactly this version
    config.quantity = c.valid_rows;
  }
  assertConfig(product, config);
  if (i.inBasket && !versionId)
    throw badRequest(
      "Add a design or upload artwork before adding this to the basket",
      undefined,
      "ARTWORK_REQUIRED",
    );
  const name = i.name || `${product.name}, ${config.width} × ${config.height} mm`;
  const [r] = await asService((q) =>
    i.id
      ? q<{ id: string }>(
          "update saved_configurations set name = $3, config = $4::text::jsonb, design_version_id = $5, csv_import_id = $6, in_basket = $7 where id = $1 and user_id = $2 returning id",
          [i.id, u.id, name, JSON.stringify(config), versionId, i.csvImportId ?? null, i.inBasket],
        )
      : q<{ id: string }>(
          "insert into saved_configurations (user_id, product_id, name, config, design_version_id, csv_import_id, in_basket) values ($1,$2,$3,$4::text::jsonb,$5,$6,$7) returning id",
          [u.id, product.id, name, JSON.stringify(config), versionId, i.csvImportId ?? null, i.inBasket],
        ),
  );
  if (!r) throw notFound("Configuration");
  return r.id;
}
/** Removes from the basket, or deletes completely. */
export async function removeConfiguration(u: SessionUser, id: string, onlyFromBasket: boolean) {
  const r = await asService((q) =>
    q(
      onlyFromBasket
        ? "update saved_configurations set in_basket = false where id = $1 and user_id = $2 returning id"
        : "delete from saved_configurations where id = $1 and user_id = $2 returning id",
      [id, u.id],
    ),
  );
  if (!r.length) throw notFound("Configuration");
}
/** Puts a saved configuration in the basket if it can still be ordered. */
export async function setInBasket(u: SessionUser, id: string) {
  const c = (await listConfigurations(u)).find((x) => x.id === id);
  if (!c) throw notFound("Configuration");
  if (c.problems.length) throw badRequest(c.problems[0]);
  await asService((q) =>
    q("update saved_configurations set in_basket = true where id = $1 and user_id = $2", [id, u.id]),
  );
}

/** Saved configurations with today's price and anything that now stops them being ordered. */
export async function listConfigurations(u: SessionUser, onlyBasket = false): Promise<SavedConfig[]> {
  const tax = await publicSettings();
  const rows = await asUser(u.id, (q) =>
    q<Omit<SavedConfig, "product" | "summary" | "price" | "problems"> & { product_id: string }>(
      `select s.id, s.name, s.config, s.in_basket, s.updated_at, s.reorder_of, s.product_id, s.design_version_id, d.id as design_id, d.name as design_name, s.csv_import_id, c.file_name as csv_file, c.valid_rows as csv_rows
     from saved_configurations s left join design_versions v on v.id = s.design_version_id left join customer_designs d on d.id = v.design_id left join csv_imports c on c.id = s.csv_import_id
     where s.user_id = $1 and (not $2::boolean or s.in_basket) order by s.created_at desc`,
      [u.id, onlyBasket],
    ),
  );
  const products = await productsById(rows.map((r) => r.product_id));
  return rows.map((r) => {
    const product = products.get(r.product_id)!;
    const problems: string[] = [];
    if (product.status !== "active") problems.push("This product is no longer available");
    else problems.push(...Object.values(validateConfig(product, r.config)));
    if (!r.design_version_id) problems.push("Artwork is missing");
    let price: PriceBreakdown | null = null;
    try {
      price = calculatePrice(product, r.config, tax);
    } catch {
      /* material withdrawn; already reported */
    }
    return { ...r, product, summary: describeConfig(product, r.config), price, problems };
  });
}

// ── checkout ─────────────────────────────────────────────────────────
export const billingSchema = z.object({
  full_name: z.string().trim().min(2, "Enter your name").max(120),
  company: z.string().trim().max(120).default(""),
  email: z.email("Enter a valid email"),
  phone: z.string().trim().max(40).default(""),
  line1: z.string().trim().min(3, "Enter the street address").max(200),
  line2: z.string().trim().max(200).default(""),
  city: z.string().trim().min(2, "Enter the town or city").max(100),
  region: z.string().trim().max(100).default(""),
  postcode: z.string().trim().min(3, "Enter the postcode").max(20),
  country: z.string().trim().min(2, "Enter the country").max(80),
});
/** Billing details of an order. */
export type Billing = z.infer<typeof billingSchema>;

/** Creates an order from the basket, priced by the server. */
export async function createOrder(
  u: SessionUser,
  i: { billing: Billing; expectedTotalMinor: number; saveBilling: boolean },
) {
  const items = (await listConfigurations(u, true)).reverse();
  if (!items.length) throw badRequest("Your basket is empty", undefined, "BASKET_EMPTY");
  const bad = items.find((x) => x.problems.length || !x.price);
  if (bad) throw conflict(`${bad.product.name}: ${bad.problems[0] ?? "cannot be priced"}`, "BASKET_INVALID");
  const total = items.reduce((s, x) => s + x.price!.total_minor, 0);
  const st = await publicSettings();
  if (total !== i.expectedTotalMinor)
    throw conflict(
      `Prices have changed since you opened this page. The new total is ${money(total, st.currency, st.locale)}. Check it and confirm again`,
      "PRICE_CHANGED",
      { totalMinor: total },
    );

  const order = await asService(async (q) => {
    // One checkout at a time for each customer. A double click, or going back and ordering again, gets the
    // unpaid order that already exists for exactly this basket instead of a second one.
    await q("select id from profiles where id = $1 for update", [u.id]);
    const [same] = await q<{ id: string; order_no: string }>(
      `select o.id, o.order_no from orders o
       where o.user_id = $1 and o.status = 'pending_payment' and o.total_minor = $2 and o.currency = $3
         and (select jsonb_agg(i.saved_configuration_id::text order by i.saved_configuration_id::text) from order_items i where i.order_id = o.id)
           = (select jsonb_agg(v order by v) from jsonb_array_elements_text($4::text::jsonb) v)
         and not exists (select 1 from order_items i join saved_configurations s on s.id = i.saved_configuration_id
           where i.order_id = o.id and s.updated_at > o.placed_at)
       order by o.placed_at desc limit 1`,
      [u.id, total, st.currency, JSON.stringify(items.map((x) => x.id))],
    );
    if (same) {
      await q("update orders set billing = $2::text::jsonb where id = $1", [
        same.id,
        JSON.stringify(i.billing),
      ]);
      return same;
    }
    /** Adds one price figure across all items. */
    const sum = (f: (p: PriceBreakdown) => number) => items.reduce((s, x) => s + f(x.price!), 0);
    const [o] = await q<{ id: string; order_no: string }>(
      `insert into orders (user_id, organization_id, currency, net_minor, discount_minor, tax_minor, total_minor, tax_label, tax_rate_bps, billing, reordered_from)
       values ($1,(select organization_id from profiles where id = $1),$2,$3,$4,$5,$6,$7,$8,$9::text::jsonb,$10) returning id, order_no`,
      [
        u.id,
        st.currency,
        sum((p) => p.net_minor),
        sum((p) => p.discount_minor),
        sum((p) => p.tax_minor),
        total,
        st.tax_label,
        st.tax_rate_bps,
        JSON.stringify(i.billing),
        items.find((x) => x.reorder_of)?.reorder_of ?? null,
      ],
    );
    for (const [n, x] of items.entries()) {
      // Each order gets its own copy of the list, so generation progress is never shared between orders.
      const csvId = x.csv_import_id ? await cloneImport(q, x.csv_import_id) : null;
      const [it] = await q<{ id: string }>(
        "insert into order_items (order_id, line_no, product_id, category_id, product_name, quantity, design_version_id, csv_import_id, saved_configuration_id, net_minor, tax_minor) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) returning id",
        [
          o.id,
          n + 1,
          x.product.id,
          x.product.category_id,
          x.product.name,
          x.config.quantity,
          x.design_version_id,
          csvId,
          x.id,
          x.price!.net_minor,
          x.price!.tax_minor,
        ],
      );
      await q(
        "insert into order_configurations (order_item_id, config, summary, print_spec) values ($1,$2::text::jsonb,$3::text::jsonb,$4::text::jsonb)",
        [
          it.id,
          JSON.stringify(x.config),
          JSON.stringify(x.summary),
          JSON.stringify(printSpec(x.product, x.config)),
        ],
      );
      await q(
        "insert into pricing_snapshots (order_item_id, engine_version, breakdown) values ($1,$2,$3::text::jsonb)",
        [it.id, x.price!.engine_version, JSON.stringify(x.price)],
      );
      await q("insert into proofs (order_item_id) values ($1)", [it.id]);
    }
    await q("insert into production_jobs (order_id) values ($1)", [o.id]);
    await q(
      "insert into job_events (order_id, to_stage, note, actor_id, actor_name) values ($1,'quote','Order created, awaiting payment',$2,$3)",
      [o.id, u.id, u.full_name || u.email],
    );
    if (i.saveBilling)
      await q("update profiles set billing = $2::text::jsonb where id = $1", [
        u.id,
        JSON.stringify(i.billing),
      ]);
    return o;
  });
  return order;
}

/** Copies a list for one order, so orders never share progress. */
async function cloneImport(q: Query, id: string): Promise<string> {
  const [c] = await q<{ id: string }>(
    `insert into csv_imports (user_id, upload_id, design_version_id, file_name, columns, mapping, status, total_rows, valid_rows, invalid_rows, warning_rows)
     select user_id, upload_id, design_version_id, file_name, columns, mapping, 'validated', total_rows, valid_rows, invalid_rows, warning_rows from csv_imports where id = $1 returning id`,
    [id],
  );
  await q(
    `insert into csv_records (import_id, row_no, data, status, errors, warnings)
           select $2, row_no, data, case when status = 'invalid' then 'invalid' else 'valid' end, case when status = 'invalid' then errors else '[]'::jsonb end, warnings from csv_records where import_id = $1`,
    [id, c.id],
  );
  return c.id;
}

/** Result chosen on the test payment screen. */
export type MockOutcome = "success" | "declined" | "cancelled";
/**
 * SIMULATED payment. No card data is collected and no money moves. The outcome is chosen on
 * the test payment screen so every branch can be exercised. A real gateway would replace
 * this function with a webhook handler that calls the same confirmOrder().
 */
export async function payOrder(u: SessionUser, orderId: string, outcome: MockOutcome) {
  const r = await asService(async (q) => {
    const [o] = await q<{
      id: string;
      order_no: string;
      status: OrderStatus;
      total_minor: number;
      currency: string;
    }>(
      "select id, order_no, status, total_minor, currency from orders where id = $1 and user_id = $2 for update",
      [orderId, u.id],
    );
    if (!o) throw notFound("Order");
    if (o.status === "cancelled") throw conflict("This order was cancelled");
    if (o.status !== "pending_payment") throw conflict("This order has already been paid", "ALREADY_PAID");
    const [{ n }] = await q<{ n: number }>(
      "select coalesce(max(attempt), 0)::int + 1 as n from mock_payments where order_id = $1",
      [o.id],
    );
    const status = outcome === "success" ? "succeeded" : outcome === "declined" ? "failed" : "cancelled";
    const reference = `TEST-${randomBytes(6).toString("hex").toUpperCase()}`;
    await q(
      "insert into mock_payments (order_id, attempt, reference, amount_minor, currency, status, failure_reason) values ($1,$2,$3,$4,$5,$6,$7)",
      [
        o.id,
        n,
        reference,
        o.total_minor,
        o.currency,
        status,
        outcome === "declined" ? "Simulated decline" : null,
      ],
    );
    if (outcome === "success") await confirmOrder(q, o.id, u);
    return { ...o, reference, payment: status };
  });
  const link = `/account/orders/${r.id}`;
  const amount = money(r.total_minor, r.currency);
  if (outcome === "success") {
    await notify(u.id, {
      event: "order_confirmation",
      title: `Order ${r.order_no} confirmed`,
      body: `We have your order and will check the artwork next. You will get a proof to approve before anything is printed.`,
      link,
      cta: "View order",
    });
    await notify(u.id, {
      event: "payment_simulated",
      title: `Test payment recorded for ${r.order_no}`,
      body: `A simulated payment of ${amount} was recorded (reference ${r.reference}). This is a demo transaction: no money was taken.`,
      link,
      cta: "View order",
    });
    await notifyAdmins({
      event: "order_confirmation",
      title: `New order ${r.order_no}`,
      body: `${u.full_name || u.email} placed an order for ${amount} (test payment).`,
      link: `/admin/orders/${r.id}`,
      cta: "Open order",
    });
  } else if (outcome === "declined") {
    await notify(u.id, {
      event: "payment_failed",
      title: `Test payment failed for ${r.order_no}`,
      body: "The simulated payment was declined. Your order is saved, so you can try again.",
      link: `/checkout/${r.id}`,
      cta: "Try again",
    });
  }
  return { orderNo: r.order_no, payment: r.payment, reference: r.reference };
}
/** Marks an order as paid, creates its invoice and clears the basket. */
async function confirmOrder(q: Query, id: string, u: SessionUser) {
  await q("update orders set status = 'confirmed', paid_at = now() where id = $1", [id]);
  await q("update production_jobs set stage = 'order' where order_id = $1", [id]);
  await q(
    "insert into job_events (order_id, from_stage, to_stage, note, actor_id, actor_name) values ($1,'quote','order','Test payment succeeded',$2,$3)",
    [id, u.id, u.full_name || u.email],
  );
  await q(
    "update saved_configurations set in_basket = false where id in (select saved_configuration_id from order_items where order_id = $1)",
    [id],
  );
  const s = Object.fromEntries(
    (await q<{ key: string; value: unknown }>("select key, value from settings")).map((x) => [
      x.key,
      x.value,
    ]),
  );
  const [o] = await q(
    "select order_no, currency, net_minor, discount_minor, tax_minor, total_minor, tax_label, tax_rate_bps, billing, placed_at from orders where id = $1",
    [id],
  );
  const items = await q(
    "select i.line_no, i.product_name, i.quantity, i.net_minor, i.tax_minor, c.summary from order_items i join order_configurations c on c.order_item_id = i.id where i.order_id = $1 order by i.line_no",
    [id],
  );
  await q("insert into invoices (order_id, data) values ($1, $2::text::jsonb)", [
    id,
    JSON.stringify({
      seller: { name: s.business_name, address: s.business_address, tax_number: s.tax_number },
      order: o,
      items,
    }),
  ]);
}
/** Cancels an unpaid order. */
export async function cancelOrder(u: SessionUser, id: string) {
  await asService(async (q) => {
    const [o] = await q<{ status: string }>(
      "select status from orders where id = $1 and user_id = $2 for update",
      [id, u.id],
    );
    if (!o) throw notFound("Order");
    if (o.status !== "pending_payment")
      throw conflict("Only unpaid orders can be cancelled here. Contact us about a paid order");
    await q("update orders set status = 'cancelled' where id = $1", [id]);
    await q(
      "insert into job_events (order_id, from_stage, to_stage, note, actor_id, actor_name) values ($1,'quote','quote','Checkout cancelled',$2,$3)",
      [id, u.id, u.full_name || u.email],
    );
  });
}

/** Puts a past order's items back in the basket at today's rules and prices, using the artwork that was approved. */
export async function reorder(u: SessionUser, orderId: string) {
  const [o] = await asUser(u.id, (q) =>
    q<{ id: string; status: string }>("select id, status from orders where id = $1 and user_id = $2", [
      orderId,
      u.id,
    ]),
  );
  if (!o) throw notFound("Order");
  const items = await asUser(u.id, (q) =>
    q<{
      product_id: string;
      product_name: string;
      config: ProductConfig;
      csv_import_id: string | null;
      version_id: string;
      before: number;
    }>(
      `select i.product_id, i.product_name, c.config, i.csv_import_id, i.net_minor + i.tax_minor as before,
       coalesce((select v.design_version_id from proofs p join proof_versions v on v.proof_id = p.id where p.order_item_id = i.id and v.status = 'approved' order by v.version desc limit 1), i.design_version_id) as version_id
     from order_items i join order_configurations c on c.order_item_id = i.id where i.order_id = $1 order by i.line_no`,
      [orderId],
    ),
  );
  const tax = await publicSettings();
  const skipped: string[] = [];
  const changes: { product: string; before: number; now: number }[] = [];
  let added = 0;
  for (const it of items) {
    const p = await getProductById(it.product_id);
    const problem =
      p.status !== "active" ? "no longer available" : Object.values(validateConfig(p, it.config))[0];
    if (problem) {
      skipped.push(`${it.product_name}: ${problem}`);
      continue;
    }
    const now = calculatePrice(p, it.config, tax).total_minor;
    if (now !== it.before) changes.push({ product: p.name, before: it.before, now });
    await asService((q) =>
      q(
        "insert into saved_configurations (user_id, product_id, name, config, design_version_id, csv_import_id, in_basket, reorder_of) values ($1,$2,$3,$4::text::jsonb,$5,$6,true,$7)",
        [
          u.id,
          p.id,
          `${p.name}, reorder`,
          JSON.stringify(it.config),
          it.version_id,
          it.csv_import_id,
          orderId,
        ],
      ),
    );
    added++;
  }
  if (!added) throw conflict(`This order cannot be repeated. ${skipped.join(". ")}`, "REORDER_UNAVAILABLE");
  return { added, skipped, changes };
}

// ── reading ──────────────────────────────────────────────────────────
export const PROOF_STATUS_SQL = `(select case when count(*) filter (where v.id is null) = count(*) then 'none' when bool_or(v.status = 'changes_requested') then 'changes_requested'
   when bool_or(v.status = 'pending_review') then 'pending_review' when bool_and(coalesce(v.status = 'approved', false)) then 'approved' else 'none' end
   from order_items i join proofs p on p.order_item_id = i.id left join proof_versions v on v.proof_id = p.id and v.version = p.current_version where i.order_id = o.id)`;
/** Latest payment result of an order. */
export const PAYMENT_STATUS_SQL =
  "coalesce((select m.status from mock_payments m where m.order_id = o.id order by m.attempt desc limit 1), 'unpaid')";

/** An order in a list. */
export interface OrderRow {
  id: string;
  order_no: string;
  user_id: string;
  status: OrderStatus;
  stage: Stage;
  currency: string;
  total_minor: number;
  placed_at: string;
  completed_at: string | null;
  archived_at: string | null;
  payment_status: string;
  proof_status: ProofStatus | "none";
  products: string;
  quantity: number;
  preview_version: string | null;
  customer_name: string;
  customer_email: string;
  unlocked: boolean;
}
/** Loads orders for lists. */
const LIST_SQL = `select o.id, o.order_no, o.user_id, o.status, j.stage, o.currency, o.total_minor, o.placed_at, o.completed_at, o.archived_at, ${PAYMENT_STATUS_SQL} as payment_status, ${PROOF_STATUS_SQL} as proof_status,
   (select string_agg(i.product_name, ', ' order by i.line_no) from order_items i where i.order_id = o.id) as products,
   (select sum(i.quantity)::int from order_items i where i.order_id = o.id) as quantity,
   (select i.design_version_id from order_items i where i.order_id = o.id order by i.line_no limit 1) as preview_version,
   u.full_name as customer_name, u.email as customer_email, order_unlocked(o.id) as unlocked
 from orders o join production_jobs j on j.order_id = o.id join profiles u on u.id = o.user_id`;

/** Search and filter values. */
export interface OrderFilter {
  q?: string;
  status?: string;
  stage?: string;
  category?: string;
  customer?: string;
  from?: string;
  to?: string;
  archived?: "only" | "exclude";
  page?: number;
  pageSize?: number;
  view?: "active" | "done";
}
/** Builds the filter part of the query with safe parameters. */
function where(f: OrderFilter, userId: string | null) {
  const p: unknown[] = [];
  const w: string[] = [];
  /** Adds one condition with its value. */
  const add = (sql: string, v: unknown) => {
    p.push(v);
    w.push(sql.replaceAll("$?", `$${p.length}`));
  };
  if (userId) add("o.user_id = $?", userId);
  if (f.q)
    add(
      "(o.order_no ilike $? or u.full_name ilike $? or u.email ilike $? or exists (select 1 from order_items i where i.order_id = o.id and i.product_name ilike $?))",
      `%${f.q.replace(/[%_\\]/g, "\\$&")}%`,
    );
  if (f.status) add("o.status = $?", f.status);
  if (f.stage) add("j.stage = $?", f.stage);
  if (f.customer) add("o.user_id = $?::uuid", f.customer);
  if (f.category)
    add(
      "exists (select 1 from order_items i join product_categories c on c.id = i.category_id where i.order_id = o.id and c.slug = $?)",
      f.category,
    );
  if (f.from) add("o.placed_at >= $?::date", f.from);
  if (f.to) add("o.placed_at < $?::date + 1", f.to);
  if (f.archived === "only") w.push("o.archived_at is not null");
  if (f.archived === "exclude") w.push("o.archived_at is null");
  if (f.view === "active") w.push("o.status in ('pending_payment','confirmed')");
  if (f.view === "done") w.push("o.status in ('completed','cancelled')");
  return { p, sql: w.length ? ` where ${w.join(" and ")}` : "" };
}
/** Searches orders: the customer's own, or all of them for administrators. */
export async function listOrders(u: SessionUser, f: OrderFilter, scope: "mine" | "all") {
  const { p, sql } = where(f, scope === "mine" ? u.id : null);
  const size = Math.min(f.pageSize ?? 12, 5000);
  const page = Math.max(1, f.page ?? 1);
  return asUser(u.id, async (q) => {
    const [{ n }] = await q<{ n: number }>(
      `select count(*)::int as n from orders o join production_jobs j on j.order_id = o.id join profiles u on u.id = o.user_id${sql}`,
      p,
    );
    const rows = await q<OrderRow>(
      `${LIST_SQL}${sql} order by o.placed_at desc, o.order_no desc limit ${size} offset ${(page - 1) * size}`,
      p,
    );
    return { rows, total: n, page, pages: Math.max(1, Math.ceil(n / size)) };
  });
}

/** A proof version with its decisions. */
export interface ProofVersionRow {
  id: string;
  version: number;
  status: ProofStatus;
  note: string;
  created_at: string;
  submitted_by_name: string;
  decisions: { action: string; comment: string; actor_name: string; created_at: string }[];
}
/** One item of an order. */
export interface OrderItemRow {
  id: string;
  line_no: number;
  product_name: string;
  product_id: string;
  category_name: string;
  file_token: string;
  quantity: number;
  net_minor: number;
  tax_minor: number;
  design_version_id: string;
  design_id: string;
  design_name: string;
  csv_import_id: string | null;
  csv_file: string | null;
  summary: { label: string; value: string }[];
  print_spec: import("@/lib/types").PrintSpec;
  breakdown: PriceBreakdown;
  proofs: ProofVersionRow[];
  current_version: number;
}
/** An order with everything attached to it. */
export interface OrderDetail extends OrderRow {
  net_minor: number;
  discount_minor: number;
  tax_minor: number;
  tax_label: string;
  tax_rate_bps: number;
  billing: Billing;
  paid_at: string | null;
  reordered_from: string | null;
  reordered_from_no: string | null;
  invoice_no: string | null;
  items: OrderItemRow[];
  payments: {
    attempt: number;
    reference: string;
    status: string;
    failure_reason: string | null;
    created_at: string;
  }[];
  events: {
    from_stage: Stage | null;
    to_stage: Stage;
    note: string;
    actor_name: string;
    created_at: string;
  }[];
}
/** Read through RLS: a customer asking for someone else's order simply finds nothing. */
export async function getOrder(u: SessionUser, id: string): Promise<OrderDetail> {
  return asUser(u.id, async (q) => {
    const [o] = await q<OrderDetail>(
      LIST_SQL.replace(
        "select o.id,",
        "select o.net_minor, o.discount_minor, o.tax_minor, o.tax_label, o.tax_rate_bps, o.billing, o.paid_at, o.reordered_from, (select order_no from orders r where r.id = o.reordered_from) as reordered_from_no, (select invoice_no from invoices n where n.order_id = o.id) as invoice_no, o.id,",
      ) + " where o.id = $1",
      [id],
    );
    if (!o || (u.role !== "admin" && o.user_id !== u.id)) throw notFound("Order");
    o.items = await q<OrderItemRow>(
      `select i.id, i.line_no, i.product_name, i.product_id, coalesce(pc.name, '') as category_name, c.print_spec->>'file_token' as file_token, i.quantity, i.net_minor, i.tax_minor, i.design_version_id, d.id as design_id, d.name as design_name, i.csv_import_id, ci.file_name as csv_file,
         c.summary, c.print_spec, s.breakdown, p.current_version,
         coalesce((select jsonb_agg(jsonb_build_object('id', v.id, 'version', v.version, 'status', v.status, 'note', v.note, 'created_at', v.created_at, 'submitted_by_name', 'Proofkiln studio',
            'decisions', coalesce((select jsonb_agg(jsonb_build_object('action', a.action, 'comment', a.comment, 'actor_name', a.actor_name, 'created_at', a.created_at) order by a.created_at) from proof_approvals a where a.proof_version_id = v.id), '[]'::jsonb)) order by v.version desc)
           from proof_versions v where v.proof_id = p.id), '[]'::jsonb) as proofs
       from order_items i join order_configurations c on c.order_item_id = i.id join pricing_snapshots s on s.order_item_id = i.id join proofs p on p.order_item_id = i.id
         join design_versions dv on dv.id = i.design_version_id join customer_designs d on d.id = dv.design_id left join csv_imports ci on ci.id = i.csv_import_id left join product_categories pc on pc.id = i.category_id
       where i.order_id = $1 order by i.line_no`,
      [id],
    );
    o.payments = await q(
      "select attempt, reference, status, failure_reason, created_at from mock_payments where order_id = $1 order by attempt",
      [id],
    );
    o.events = await q(
      "select from_stage, to_stage, note, actor_name, created_at from job_events where order_id = $1 order by seq desc",
      [id],
    );
    return o;
  });
}
/** Counts shown on the account overview. */
export const accountStats = async (u: SessionUser) =>
  (
    await asUser(u.id, (q) =>
      q<{ total: number; active: number; completed: number; approvals: number }>(
        `select (select count(*)::int from orders where user_id = $1 and status <> 'cancelled') as total, (select count(*)::int from orders where user_id = $1 and status in ('pending_payment','confirmed')) as active,
     (select count(*)::int from orders where user_id = $1 and status = 'completed') as completed,
     (select count(*)::int from proof_versions v join proofs p on p.id = v.proof_id and p.current_version = v.version join order_items i on i.id = p.order_item_id join orders o on o.id = i.order_id where o.user_id = $1 and v.status = 'pending_review') as approvals`,
        [u.id],
      ),
    )
  )[0];
