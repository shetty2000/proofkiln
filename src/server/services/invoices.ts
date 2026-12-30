import "server-only";
import { PDFDocument, rgb } from "pdf-lib";
import { date, money } from "@/lib/format";
import type { SessionUser } from "../auth";
import { asUser } from "../db";
import { notFound } from "../http/errors";
import type { Billing } from "./orders";

/** Everything printed on an invoice, saved at payment. */
interface InvoiceData {
  seller: { name: string; address: string; tax_number: string };
  order: {
    order_no: string;
    currency: string;
    net_minor: number;
    tax_minor: number;
    total_minor: number;
    tax_label: string;
    tax_rate_bps: number;
    billing: Billing;
    placed_at: string;
  };
  items: {
    line_no: number;
    product_name: string;
    quantity: number;
    net_minor: number;
    summary: { label: string; value: string }[];
  }[];
}
/** An invoice in the list. */
export interface InvoiceRow {
  id: string;
  invoice_no: string;
  issued_at: string;
  order_id: string;
  order_no: string;
  total_minor: number;
  currency: string;
}
/** The customer's invoices. */
export const listInvoices = (u: SessionUser) =>
  asUser(u.id, (q) =>
    q<InvoiceRow>(
      "select n.id, n.invoice_no, n.issued_at, o.id as order_id, o.order_no, o.total_minor, o.currency from invoices n join orders o on o.id = n.order_id where o.user_id = $1 order by n.issued_at desc",
      [u.id],
    ),
  );

/** Drawn from the snapshot taken at payment, so later price or address changes never alter it. */
export async function invoicePdf(u: SessionUser, orderId: string, kind: "invoice" | "receipt") {
  const [n] = await asUser(u.id, (q) =>
    q<{ invoice_no: string; data: InvoiceData; issued_at: string; reference: string }>(
      "select n.invoice_no, n.data, n.issued_at, (select reference from mock_payments m where m.order_id = n.order_id and m.status = 'succeeded') as reference from invoices n where n.order_id = $1",
      [orderId],
    ),
  );
  if (!n) throw notFound("Invoice");
  const { seller, order: o, items } = n.data;
  const pdf = await PDFDocument.create();
  const f = await pdf.embedFont("Helvetica");
  const b = await pdf.embedFont("Helvetica-Bold");
  const ink = rgb(0.063, 0.094, 0.125);
  const mute = rgb(0.33, 0.37, 0.4);
  // Standard PDF fonts cover Latin-1 only; use the currency code where the symbol is missing.
  const enc = (s: string) =>
    s
      .replace(/[\u00a0\u202f]/g, " ")
      .replace(/[–—]/g, "-")
      .replace(/[^\x20-\x7e\xa1-\xff€]/g, "?");
  /** Formats money, falling back to the currency code if the symbol cannot be printed. */
  const cash = (m: number) => {
    const s = money(m, o.currency);
    return /^[\x20-\x7e\xa0-\xff€]+$/.test(s) ? s : `${o.currency} ${(m / 100).toFixed(2)}`;
  };
  let page = pdf.addPage([595, 842]);
  let y = 780;
  /** Writes text from the left. */
  const text = (s: string, x: number, size = 10, font = f, c = ink) =>
    page.drawText(enc(s), { x, y, size, font, color: c });
  /** Writes text that ends at the given position. */
  const right = (s: string, x: number, size = 10, font = f) =>
    page.drawText(enc(s), { x: x - font.widthOfTextAtSize(enc(s), size), y, size, font, color: ink });
  /** Moves down the page and starts a new one when needed. */
  const down = (d: number) => {
    y -= d;
    if (y < 70) {
      page = pdf.addPage([595, 842]);
      y = 780;
    }
  };
  text(seller.name, 50, 18, b);
  right(kind === "invoice" ? "Invoice" : "Receipt", 545, 18, b);
  down(18);
  text(seller.address, 50, 9, f, mute);
  right(n.invoice_no, 545);
  down(13);
  if (seller.tax_number) text(`${o.tax_label} number ${seller.tax_number}`, 50, 9, f, mute);
  right(date(n.issued_at), 545);
  down(28);
  page.drawRectangle({ x: 50, y: y - 8, width: 495, height: 24, color: rgb(0.97, 0.91, 0.84) });
  text(
    `TEST TRANSACTION. Simulated payment ${n.reference}. No money changed hands. Not a tax document.`,
    58,
    8.5,
    b,
  );
  down(36);
  text("Billed to", 50, 9, f, mute);
  text("Order", 330, 9, f, mute);
  down(14);
  const a = o.billing;
  const addr = [
    a.full_name,
    a.company,
    a.line1,
    a.line2,
    [a.city, a.region].filter(Boolean).join(", "),
    a.postcode,
    a.country,
  ].filter(Boolean);
  const rhs = [
    o.order_no,
    `Placed ${date(o.placed_at)}`,
    kind === "receipt" ? "Paid in full (simulated)" : "Status: paid (simulated)",
  ];
  addr.forEach((l, i) => {
    text(l, 50);
    if (rhs[i]) text(rhs[i], 330);
    down(14);
  });
  down(16);
  text("Item", 50, 9, b);
  right("Quantity", 420, 9, b);
  right(`Net (${o.currency})`, 545, 9, b);
  down(8);
  page.drawLine({ start: { x: 50, y }, end: { x: 545, y }, thickness: 0.7, color: ink });
  down(16);
  for (const it of items) {
    text(it.product_name, 50, 10, b);
    right(it.quantity.toLocaleString("en"), 420);
    right(cash(it.net_minor), 545);
    down(13);
    let line = "";
    for (const s of it.summary.filter((x) => x.label !== "Quantity").map((x) => `${x.label}: ${x.value}`)) {
      if (f.widthOfTextAtSize(enc(line + s), 8.5) > 320) {
        text(line, 50, 8.5, f, mute);
        down(11);
        line = "";
      }
      line += (line ? ", " : "") + s;
    }
    if (line) text(line, 50, 8.5, f, mute);
    down(20);
  }
  page.drawLine({ start: { x: 330, y: y + 6 }, end: { x: 545, y: y + 6 }, thickness: 0.5, color: mute });
  down(10);
  for (const [l, v, bold] of [
    ["Net", o.net_minor, false],
    [`${o.tax_label} at ${o.tax_rate_bps / 100}%`, o.tax_minor, false],
    ["Total", o.total_minor, true],
  ] as const) {
    text(l, 330, bold ? 12 : 10, bold ? b : f);
    right(cash(v), 545, bold ? 12 : 10, bold ? b : f);
    down(18);
  }
  return {
    data: await pdf.save(),
    name: `${n.invoice_no}_${o.order_no}_${kind === "invoice" ? "Invoice" : "Receipt"}.pdf`,
  };
}
