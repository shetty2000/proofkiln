import "server-only";
import type { SessionUser } from "../auth";
import { asUser } from "../db";
import { toCsv } from "./csv";
import type { Billing } from "./orders";

/** First and last day of a report. */
export interface Range {
  from: string;
  to: string;
}
/** All revenue figures come from simulated payments; screens label them that way. */
export async function overview(u: SessionUser) {
  return (
    await asUser(u.id, (q) =>
      q<{
        orders: number;
        revenue: number;
        pending_proofs: number;
        changes: number;
        production: number;
        completed: number;
        to_check: number;
        customers: number;
      }>(
        `select (select count(*)::int from orders where status in ('confirmed','completed')) as orders, (select coalesce(sum(total_minor),0)::int from orders where status in ('confirmed','completed')) as revenue,
       (select count(*)::int from proof_versions v join proofs p on p.id = v.proof_id and p.current_version = v.version where v.status = 'pending_review') as pending_proofs,
       (select count(*)::int from proof_versions v join proofs p on p.id = v.proof_id and p.current_version = v.version where v.status = 'changes_requested') as changes,
       (select count(*)::int from production_jobs where stage = 'production') as production, (select count(*)::int from orders where status = 'completed') as completed,
       (select count(*)::int from production_jobs j join orders o on o.id = j.order_id where j.stage in ('order','artwork') and o.status = 'confirmed') as to_check, (select count(*)::int from profiles where role = 'customer') as customers`,
      ),
    )
  )[0];
}
/** Figures for a date range. */
export async function report(u: SessionUser, r: Range) {
  const p = [r.from, r.to];
  const paid =
    "o.status in ('confirmed','completed') and o.placed_at >= $1::date and o.placed_at < $2::date + 1";
  return asUser(u.id, async (q) => ({
    totals: (
      await q<{ orders: number; revenue: number; net: number; tax: number; units: number }>(
        `select count(*)::int as orders, coalesce(sum(o.total_minor),0)::int as revenue, coalesce(sum(o.net_minor),0)::int as net, coalesce(sum(o.tax_minor),0)::int as tax,
      coalesce(sum((select sum(quantity) from order_items i where i.order_id = o.id)),0)::int as units from orders o where ${paid}`,
        p,
      )
    )[0],
    families: await q<{ name: string; slug: string; orders: number; units: number; revenue: number }>(
      `select c.name, c.slug, count(distinct x.order_id)::int as orders, coalesce(sum(x.quantity),0)::int as units, coalesce(sum(x.total),0)::int as revenue
      from product_categories c left join (select i.category_id, i.order_id, i.quantity, i.net_minor + i.tax_minor as total from order_items i join orders o on o.id = i.order_id where ${paid}) x on x.category_id = c.id group by c.id order by c.sort_order`,
      p,
    ),
    stages: await q<{ stage: string; n: number }>(
      "select j.stage, count(*)::int as n from production_jobs j join orders o on o.id = j.order_id where o.status <> 'cancelled' and o.placed_at >= $1::date and o.placed_at < $2::date + 1 group by j.stage",
      p,
    ),
    statuses: await q<{ status: string; n: number }>(
      "select o.status, count(*)::int as n from orders o where o.placed_at >= $1::date and o.placed_at < $2::date + 1 group by o.status",
      p,
    ),
    daily: await q<{ day: string; orders: number; revenue: number }>(
      `select to_char(d, 'YYYY-MM-DD') as day, count(o.id)::int as orders, coalesce(sum(o.total_minor),0)::int as revenue from generate_series($1::date, $2::date, interval '1 day') d
      left join orders o on o.placed_at >= d and o.placed_at < d + interval '1 day' and o.status in ('confirmed','completed') group by d order by d`,
      p,
    ),
  }));
}
/** One order line in an export. */
interface ExportRow {
  order_no: string;
  placed_at: Date;
  status: string;
  stage: string;
  customer: string;
  email: string;
  billing: Billing;
  product_name: string;
  quantity: number;
  net_minor: number;
  tax_minor: number;
  currency: string;
  tax_label: string;
  tax_rate_bps: number;
  reference: string | null;
  invoice_no: string | null;
  line_no: number;
}
/** Builds the orders or Xero-shaped CSV. */
export async function exportOrders(u: SessionUser, r: Range, format: "orders" | "xero"): Promise<string> {
  const rows = await asUser(u.id, (q) =>
    q<ExportRow>(
      `select o.order_no, o.placed_at, o.status, j.stage, p.full_name as customer, p.email, o.billing, i.product_name, i.quantity, i.net_minor, i.tax_minor, o.currency, o.tax_label, o.tax_rate_bps, i.line_no,
      (select reference from mock_payments m where m.order_id = o.id and m.status = 'succeeded') as reference, n.invoice_no
    from orders o join order_items i on i.order_id = o.id join production_jobs j on j.order_id = o.id join profiles p on p.id = o.user_id left join invoices n on n.order_id = o.id
    where o.placed_at >= $1::date and o.placed_at < $2::date + 1 ${format === "xero" ? "and n.id is not null" : ""} order by o.placed_at, o.order_no, i.line_no`,
      [r.from, r.to],
    ),
  );
  /** Formats a date for the export. */
  const d = (x: Date) => new Date(x).toISOString().slice(0, 10);
  /** Formats pence as a plain decimal. */
  const m = (n: number) => (n / 100).toFixed(2);
  if (format === "orders")
    return toCsv([
      [
        "Order",
        "Date",
        "Status",
        "Stage",
        "Customer",
        "Email",
        "Product",
        "Quantity",
        "Net",
        "Tax",
        "Total",
        "Currency",
        "Payment",
        "Payment reference",
      ],
      ...rows.map((x) => [
        x.order_no,
        d(x.placed_at),
        x.status,
        x.stage,
        x.customer,
        x.email,
        x.product_name,
        x.quantity,
        m(x.net_minor),
        m(x.tax_minor),
        m(x.net_minor + x.tax_minor),
        x.currency,
        x.reference ? "SIMULATED" : "None",
        x.reference ?? "",
      ]),
    ]);
  // Column names follow Xero's sales-invoice import template. This is a file shape, not an integration.
  return toCsv([
    [
      "*ContactName",
      "EmailAddress",
      "POAddressLine1",
      "POAddressLine2",
      "POCity",
      "PORegion",
      "POPostalCode",
      "POCountry",
      "*InvoiceNumber",
      "Reference",
      "*InvoiceDate",
      "*DueDate",
      "*Description",
      "*Quantity",
      "*UnitAmount",
      "*AccountCode",
      "*TaxType",
      "TaxAmount",
      "Currency",
    ],
    ...rows.map((x) => [
      x.billing.company || x.billing.full_name,
      x.billing.email,
      x.billing.line1,
      x.billing.line2,
      x.billing.city,
      x.billing.region,
      x.billing.postcode,
      x.billing.country,
      x.invoice_no,
      `${x.order_no} SIMULATED`,
      d(x.placed_at),
      d(x.placed_at),
      `${x.product_name} x ${x.quantity}`,
      1,
      m(x.net_minor),
      "SET-IN-XERO",
      `${x.tax_label} ${x.tax_rate_bps / 100}%`,
      m(x.tax_minor),
      x.currency,
    ]),
  ]);
}
