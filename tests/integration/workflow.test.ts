import { PDFDocument } from "pdf-lib";
import sharp from "sharp";
import { unzipSync, strFromU8 } from "fflate";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { asService, asUser } from "@/server/db";
import type { Driver } from "@/server/db/driver";
import { storage } from "@/server/storage";
import type { SessionUser } from "@/server/auth";
import * as orders from "@/server/services/orders";
import * as proofs from "@/server/services/proofs";
import * as production from "@/server/services/production";
import * as csv from "@/server/services/csv";
import { invoicePdf } from "@/server/services/invoices";
import { exportOrders, report } from "@/server/services/reports";
import { listNotifications } from "@/server/services/notifications";
import { updatePricing } from "@/server/services/admin";
import { getProductBySlug } from "@/server/services/catalogue";
import {
  billing,
  designFor,
  freshDb,
  admin as getAdmin,
  customer as getCustomer,
  newCustomer,
  placeOrder,
  png,
  upload,
} from "../helpers";

let db: Driver;
let admin: SessionUser;
let customer: SessionUser;
beforeAll(async () => {
  db = await freshDb();
  admin = await getAdmin();
  customer = await getCustomer();
});
afterAll(() => db.close());

describe("checkout with simulated payment", () => {
  it("refuses an empty basket and a stale total", async () => {
    await expect(
      orders.createOrder(customer, { billing, expectedTotalMinor: 0, saveBilling: false }),
    ).rejects.toMatchObject({ code: "BASKET_EMPTY" });
    const d = await designFor(customer, "custom-labels");
    const id = await orders.saveConfiguration(customer, {
      productId: d.product.id,
      config: d.config,
      designId: d.design.id,
      inBasket: true,
    });
    await expect(
      orders.createOrder(customer, { billing, expectedTotalMinor: 1, saveBilling: false }),
    ).rejects.toMatchObject({ code: "PRICE_CHANGED", status: 409 });
    await orders.removeConfiguration(customer, id, false);
  });
  it("records failure, cancellation, retry and success, and only success confirms the order", async () => {
    const d = await designFor(customer, "custom-labels");
    await orders.saveConfiguration(customer, {
      productId: d.product.id,
      config: d.config,
      designId: d.design.id,
      inBasket: true,
    });
    const [b] = await orders.listConfigurations(customer, true);
    const o = await orders.createOrder(customer, {
      billing,
      expectedTotalMinor: b.price!.total_minor,
      saveBilling: true,
    });
    expect(o.order_no).toMatch(/^ORD-\d+$/);
    expect((await orders.payOrder(customer, o.id, "declined")).payment).toBe("failed");
    expect((await orders.payOrder(customer, o.id, "cancelled")).payment).toBe("cancelled");
    let full = await orders.getOrder(customer, o.id);
    expect([full.status, full.stage, full.invoice_no]).toEqual(["pending_payment", "quote", null]);
    expect(await orders.listConfigurations(customer, true)).toHaveLength(1);
    await orders.payOrder(customer, o.id, "success");
    full = await orders.getOrder(customer, o.id);
    expect([full.status, full.stage, full.payment_status]).toEqual(["confirmed", "order", "succeeded"]);
    expect(full.payments.map((p) => p.status)).toEqual(["failed", "cancelled", "succeeded"]);
    expect(full.total_minor).toBe(full.net_minor + full.tax_minor);
    expect(full.items[0].breakdown.total_minor).toBe(full.total_minor);
    expect(await orders.listConfigurations(customer, true)).toHaveLength(0);
    await expect(orders.payOrder(customer, o.id, "success")).rejects.toMatchObject({ code: "ALREADY_PAID" });
  });
  it("makes one order from one basket, however often checkout is pressed", async () => {
    const u = await newCustomer("twice@example.test");
    const d = await designFor(u, "custom-labels");
    const item = { productId: d.product.id, config: d.config, designId: d.design.id, inBasket: true };
    const id = await orders.saveConfiguration(u, item);
    const [b] = await orders.listConfigurations(u, true);
    const go = (line1 = billing.line1) =>
      orders.createOrder(u, {
        billing: { ...billing, line1 },
        expectedTotalMinor: b.price!.total_minor,
        saveBilling: false,
      });
    const [x, y] = await Promise.all([go(), go()]);
    expect(y.id).toBe(x.id);
    // Going back to correct the address updates the same order.
    expect((await go("20 Mill Lane")).id).toBe(x.id);
    expect((await orders.getOrder(u, x.id)).billing.line1).toBe("20 Mill Lane");
    // A changed item is a different order.
    const material = d.product.materials.find((m) => m.id !== d.config.materialId)!;
    await orders.saveConfiguration(u, { ...item, id, config: { ...d.config, materialId: material.id } });
    const [c] = await orders.listConfigurations(u, true);
    const z = await orders.createOrder(u, {
      billing,
      expectedTotalMinor: c.price!.total_minor,
      saveBilling: false,
    });
    expect(z.id).not.toBe(x.id);
  });
  it("needs artwork before an item can enter the basket", async () => {
    const d = await designFor(customer, "custom-labels");
    await expect(
      orders.saveConfiguration(customer, { productId: d.product.id, config: d.config, inBasket: true }),
    ).rejects.toMatchObject({ code: "ARTWORK_REQUIRED" });
  });
});

describe("proofs, approval gate and production", () => {
  it("runs quote to completed with a revision, keeping every version", async () => {
    const d = await designFor(customer, "custom-labels");
    const o = await placeOrder(customer, { product: d.product, config: d.config, designId: d.design.id });
    const item = o.items[0].id;

    await expect(production.generateFiles(admin, item)).rejects.toMatchObject({ code: "PROOF_NOT_APPROVED" });
    await expect(production.advance(admin, o.id, "production", "")).rejects.toMatchObject({
      code: "INVALID_TRANSITION",
    });
    // Even a direct service-role write is refused by the database.
    await expect(
      asService((q) => q("update production_jobs set stage = 'production' where order_id = $1", [o.id])),
    ).rejects.toThrow(/INVALID_TRANSITION/);

    const v1 = await proofs.sendProof(admin, item, { note: "", artwork: "ordered" });
    expect((await orders.getOrder(customer, o.id)).stage).toBe("proof");
    await expect(production.advance(admin, o.id, "production", "")).rejects.toThrow(/PROOF_NOT_APPROVED/);
    await expect(proofs.decideProof(customer, v1.id, "changes_requested", "")).rejects.toMatchObject({
      status: 400,
    });
    await proofs.decideProof(customer, v1.id, "changes_requested", "Move the brand name up");
    expect((await orders.getOrder(customer, o.id)).stage).toBe("artwork");

    const v2 = await proofs.sendProof(admin, item, { note: "Moved up 2 mm", artwork: "ordered" });
    expect(v2.version).toBe(2);
    await expect(proofs.decideProof(customer, v1.id, "approved", "")).rejects.toMatchObject({
      code: "PROOF_SUPERSEDED",
    });
    await expect(proofs.decideProof(admin, v2.id, "approved", "")).rejects.toMatchObject({ status: 403 });
    expect((await proofs.decideProof(customer, v2.id, "approved", "")).unlocked).toBe(true);
    await expect(proofs.decideProof(customer, v2.id, "approved", "")).rejects.toMatchObject({
      code: "PROOF_DECIDED",
    });

    const view = await proofs.getProof(customer, v2.id);
    expect(view.history.map((h) => [h.version, h.status])).toEqual([
      [2, "approved"],
      [1, "superseded"],
    ]);
    expect(view.history[1].decisions[0]).toMatchObject({
      action: "changes_requested",
      comment: "Move the brand name up",
      actor_name: "Casey Morgan",
    });
    await expect(
      asService((q) => q("update proof_approvals set action = 'approved' where comment <> ''")),
    ).rejects.toThrow(/IMMUTABLE/);
    await expect(asService((q) => q("delete from proof_approvals"))).rejects.toThrow(/IMMUTABLE/);
    await expect(
      asService((q) => q("update proof_versions set status = 'superseded' where id = $1", [v2.id])),
    ).rejects.toThrow(/IMMUTABLE/);

    expect(await production.generateFiles(admin, item)).toEqual({ files: 2 });
    const files = await production.listFiles(admin, o.id);
    const today = new Date().toISOString().slice(0, 10);
    expect(files.map((f) => f.file_name)).toEqual([
      `${o.order_no}_Labels_${today}_Print.pdf`,
      `${o.order_no}_Labels_${today}_Print.png`,
    ]);
    const pdf = await (await production.downloadFile(admin, files[0].id)).read();
    const trim = (await PDFDocument.load(pdf)).getPage(0).getTrimBox();
    expect(trim.width / (72 / 25.4)).toBeCloseTo(100, 1);
    const meta = await sharp(await (await production.downloadFile(admin, files[1].id)).read()).metadata();
    expect([meta.width, meta.height, meta.density]).toEqual([1228, 874, 300]); // (100+4) × (70+4) mm at 300 dpi
    // Running it again replaces the set instead of piling up duplicates.
    await production.generateFiles(admin, item);
    expect(await production.listFiles(admin, o.id)).toHaveLength(2);

    await expect(production.setArchived(admin, o.id, true)).rejects.toMatchObject({ status: 409 });
    await production.advance(admin, o.id, "production", "On press");
    await expect(proofs.sendProof(admin, item, { note: "", artwork: "ordered" })).rejects.toMatchObject({
      status: 409,
    });
    await production.advance(admin, o.id, "completed", "");
    await production.setArchived(admin, o.id, true);
    const done = await orders.getOrder(customer, o.id);
    expect([done.status, done.stage]).toEqual(["completed", "completed"]);
    expect(done.events.map((e) => e.to_stage).reverse()).toEqual([
      "quote",
      "order",
      "artwork",
      "proof",
      "artwork",
      "proof",
      "production",
      "completed",
    ]);
    expect((await orders.listOrders(admin, { archived: "only", q: o.order_no }, "all")).rows).toHaveLength(1);
    const events = (await listNotifications(customer)).map((n) => n.event);
    for (const e of [
      "order_confirmation",
      "payment_simulated",
      "proof_ready",
      "proof_approved",
      "changes_requested",
      "order_status",
      "production_complete",
    ])
      expect(events).toContain(e);
  });

  it("accepts a revised upload as the next proof version", async () => {
    const d = await designFor(customer, "race-bibs");
    const o = await placeOrder(customer, { product: d.product, config: d.config, designId: d.design.id });
    const up = await upload(admin, "revised.png", await png(2160, 1810), "artwork");
    const v = await proofs.sendProof(admin, o.items[0].id, {
      note: "Cleaned up",
      artwork: "upload",
      uploadId: up.id,
    });
    await proofs.decideProof(customer, v.id, "approved", "");
    expect(await production.generateFiles(admin, o.items[0].id)).toEqual({ files: 2 });
  });
});

describe("CSV variable data", () => {
  it("merges good rows, isolates bad ones and packages the result", async () => {
    const d = await designFor(customer, "race-bibs");
    const text =
      "Bib,Runner,Club\n101,Amara Osei,Red\n102,Jo,\n103,,Blue\n101,Łukasz Żółć,\n104,नमन,\n105,\"=cmd|' /C calc'!A0\",\n101,Amara Osei,Red\n";
    const up = await upload(customer, "entries.csv", Buffer.from(text), "csv");
    let imp = await csv.createImport(customer, { uploadId: up.id, designVersionId: d.design.versionId });
    expect(imp).toMatchObject({
      columns: ["Bib", "Runner", "Club"],
      mapping: { number: "Bib", name: "Runner" },
      total_rows: 7,
      status: "uploaded",
    });
    imp = await csv.setMapping(customer, imp.id, imp.mapping);
    expect([imp.valid_rows, imp.invalid_rows]).toEqual([5, 2]); // missing name, no Devanagari in the font
    const recs = await csv.listRecords(customer, imp.id);
    expect(recs[2].errors[0]).toMatch(/missing/);
    expect(recs[4].errors[0]).toMatch(/no character/);
    expect(recs[3].warnings.join()).toMatch(/Number 101 is also on row 1/);
    expect(recs[6].warnings.join()).toMatch(/Same as row 1/);
    expect((await sharp(await csv.previewRow(customer, imp.id, 1)).metadata()).format).toBe("png");
    expect(await csv.errorReport(customer, imp.id)).toMatch(/Skipped,Runner name is missing/);
    expect([csv.csvCell("=1+1"), csv.csvCell("-5"), csv.csvCell('a"b')]).toEqual(["'=1+1", "-5", '"a""b"']); // formulas defused for spreadsheets

    const o = await placeOrder(customer, {
      product: d.product,
      config: d.config,
      designId: d.design.id,
      csvImportId: imp.id,
    });
    const item = o.items[0];
    expect(item.quantity).toBe(5);
    await expect(production.processCsv(admin, item.id)).rejects.toMatchObject({ code: "PROOF_NOT_APPROVED" });
    const p = await proofs.sendProof(admin, item.id, { note: "", artwork: "ordered" });
    await proofs.decideProof(customer, p.id, "approved", "");
    await expect(production.generateFiles(admin, item.id)).rejects.toMatchObject({ status: 400 });

    // One row that breaks at render time must not affect its neighbours.
    await asService((q) =>
      q(
        'update csv_records set data = data || \'{"Runner":"नम"}\'::jsonb where import_id = $1 and row_no = 2',
        [item.csv_import_id],
      ),
    );
    const r = await production.processCsv(admin, item.id, { budgetMs: 60_000 });
    expect(r).toMatchObject({
      status: "completed_with_errors",
      generated: 4,
      failed: 1,
      invalid: 2,
      remaining: 0,
      packaged: true,
    });
    const zip = (await production.listFiles(admin, o.id)).find((f) => f.kind === "zip")!;
    const z = unzipSync(await (await production.downloadFile(admin, zip.id)).read());
    const names = Object.keys(z).filter((n) => n.endsWith(".pdf"));
    expect(names).toHaveLength(4);
    expect(names[0]).toMatch(/^ORD-\d+_RaceNumbers_\d{4}-\d\d-\d\d_Row0001-101\.pdf$/);
    expect(strFromU8(z["manifest.csv"])).toMatch(/Skipped/);
    await PDFDocument.load(z[names[0]]);

    await asService((q) =>
      q(
        'update csv_records set data = data || \'{"Runner":"Jo"}\'::jsonb where import_id = $1 and row_no = 2',
        [item.csv_import_id],
      ),
    );
    expect(
      await production.processCsv(admin, item.id, { retryFailed: true, budgetMs: 60_000 }),
    ).toMatchObject({ generated: 5, failed: 0 });
  });
  it("rejects files it cannot trust", async () => {
    await expect(upload(customer, "x.csv", Buffer.from([1, 0, 2, 0, 5]), "csv")).rejects.toMatchObject({
      code: "FILE_REJECTED",
    });
    expect(() => csv.parseCsv("a,a\n1,2", 10)).toThrow(/both called/);
    expect(() => csv.parseCsv("a,b", 10)).toThrow(/no rows/);
    expect(() => csv.parseCsv("a\n" + "1\n".repeat(11), 10)).toThrow(/limit is 10/);
    expect(csv.parseCsv("a;b\n1;2", 10).columns).toEqual(["a", "b"]);
  });
});

describe("reorder", () => {
  it("uses the approved artwork and today's price", async () => {
    const u = await newCustomer("reorder@example.test");
    const d = await designFor(u, "laser-cut-tags");
    const o = await placeOrder(u, { product: d.product, config: d.config, designId: d.design.id });
    const p = await getProductBySlug("laser-cut-tags");
    await updatePricing(admin, {
      product_id: p.id,
      pricing: { ...p.pricing, setup_minor: p.pricing.setup_minor + 500 },
      tiers: [],
      materials: [],
    });
    const r = await orders.reorder(u, o.id);
    expect(r.added).toBe(1);
    expect(r.changes[0].now).toBeGreaterThan(r.changes[0].before);
    const [b] = await orders.listConfigurations(u, true);
    expect(b.design_version_id).toBe(o.items[0].design_version_id);
    const o2 = await orders.createOrder(u, {
      billing,
      expectedTotalMinor: b.price!.total_minor,
      saveBilling: false,
    });
    expect((await orders.getOrder(u, o2.id)).reordered_from_no).toBe(o.order_no);
    expect((await orders.getOrder(u, o.id)).total_minor).toBe(o.total_minor); // snapshot untouched
  });
  it("explains when a product has been withdrawn", async () => {
    const u = await newCustomer("withdrawn@example.test");
    const d = await designFor(u, "mtb-side-plates");
    const o = await placeOrder(u, { product: d.product, config: d.config, designId: d.design.id });
    await asService((q) => q("update products set status = 'archived' where id = $1", [d.product.id]));
    await expect(orders.reorder(u, o.id)).rejects.toMatchObject({ code: "REORDER_UNAVAILABLE" });
    await asService((q) => q("update products set status = 'active' where id = $1", [d.product.id]));
  });
});

describe("invoices, reports and export", () => {
  it("produces a clearly labelled invoice and matching totals", async () => {
    const { rows } = await orders.listOrders(customer, { status: "completed" }, "mine");
    const inv = await invoicePdf(customer, rows[0].id, "invoice");
    expect((await PDFDocument.load(inv.data)).getPageCount()).toBe(1);
    expect(inv.name).toMatch(/^INV-\d+_ORD-\d+_Invoice\.pdf$/);
    const today = new Date().toISOString().slice(0, 10);
    const r = await report(admin, { from: today, to: today });
    const all = (await orders.listOrders(admin, { pageSize: 500 }, "all")).rows.filter((o) =>
      ["confirmed", "completed"].includes(o.status),
    );
    expect(r.totals.revenue).toBe(all.reduce((s, o) => s + o.total_minor, 0));
    expect(r.families.reduce((s, f) => s + f.revenue, 0)).toBe(r.totals.revenue);
    expect(await exportOrders(admin, { from: today, to: today }, "orders")).toContain("SIMULATED");
    expect(await exportOrders(admin, { from: today, to: today }, "xero")).toMatch(/^\uFEFF\*ContactName/);
  });
});

describe("customer isolation", () => {
  it("hides other customers' records and all production files", async () => {
    const other = await newCustomer("other@example.test");
    const { rows } = await orders.listOrders(customer, {}, "mine");
    await expect(orders.getOrder(other, rows[0].id)).rejects.toMatchObject({ status: 404 });
    await expect(orders.reorder(other, rows[0].id)).rejects.toMatchObject({ status: 404 });
    await expect(invoicePdf(other, rows[0].id, "invoice")).rejects.toMatchObject({ status: 404 });
    const [v] = await proofs.listProofs(customer, "mine");
    await expect(proofs.getProof(other, v.id)).rejects.toMatchObject({ status: 404 });
    await expect(proofs.proofFile(other, v.id, "pdf")).rejects.toMatchObject({ status: 404 });
    await expect(proofs.decideProof(other, v.id, "approved", "")).rejects.toMatchObject({ status: 404 });
    const [f] = await asService((q) => q<{ id: string }>("select id from production_files limit 1"));
    await expect(production.downloadFile(customer, f.id)).rejects.toMatchObject({ status: 404 });
    for (const t of [
      "orders",
      "customer_designs",
      "uploaded_files",
      "proof_versions",
      "csv_records",
      "invoices",
      "mock_payments",
      "production_files",
      "audit_logs",
      "email_events",
      "job_events",
      "design_versions",
    ])
      expect(await asUser(other.id, (q) => q(`select * from ${t}`)), t).toEqual([]);
  });
  it("gives customers no way to write privileged data, even with direct SQL as their role", async () => {
    const tries = [
      "update profiles set role = 'admin'",
      "update profiles set status = 'active'",
      "update orders set total_minor = 0",
      "insert into mock_payments (order_id, attempt, reference, amount_minor, currency, status) select id, 9, 'x', 0, 'GBP', 'succeeded' from orders limit 1",
      "update proof_versions set status = 'approved'",
      "update products set status = 'archived'",
      "update settings set value = '0'",
      "delete from proof_approvals",
      "insert into notifications (user_id, event, title) select id, 'x', 'x' from profiles",
    ];
    for (const s of tries)
      await expect(
        asUser(customer.id, (q) => q(s)),
        s,
      ).rejects.toThrow(/permission denied/);
    expect(
      await asUser(customer.id, (q) => q("update profiles set full_name = 'Casey Morgan' returning id")),
    ).toHaveLength(1);
  });
  it("locks a suspended customer out of profile writes", async () => {
    const s = await newCustomer("suspended@example.test");
    await asService((q) => q("update profiles set status = 'suspended' where id = $1", [s.id]));
    expect(await asUser(s.id, (q) => q("update profiles set full_name = 'x' returning id"))).toEqual([]);
  });
  it("keeps storage paths inside their bucket", async () => {
    await expect(storage().get("proofs", "../production/secret.pdf")).rejects.toMatchObject({
      code: "BAD_PATH",
    });
  });
});

describe("load", () => {
  it("takes simultaneous uploads without mixing them up", async () => {
    const files = await Promise.all(
      Array.from({ length: 12 }, async (_, i) => ({
        name: `f${i}.png`,
        w: 100 + i * 10,
        data: await png(100 + i * 10, 80),
      })),
    );
    const done = await Promise.all(files.map((f) => upload(customer, f.name, f.data, "image")));
    expect(done.map((d) => [d.original_name, d.width_px])).toEqual(files.map((f) => [f.name, f.w]));
  });
  it("lets only one of several simultaneous payments through", async () => {
    const u = await newCustomer("double@example.test");
    const d = await designFor(u, "rubber-stamps");
    await orders.saveConfiguration(u, {
      productId: d.product.id,
      config: d.config,
      designId: d.design.id,
      inBasket: true,
    });
    const [b] = await orders.listConfigurations(u, true);
    const o = await orders.createOrder(u, {
      billing,
      expectedTotalMinor: b.price!.total_minor,
      saveBilling: false,
    });
    const r = await Promise.allSettled([1, 2, 3, 4].map(() => orders.payOrder(u, o.id, "success")));
    expect(r.filter((x) => x.status === "fulfilled")).toHaveLength(1);
    expect((await orders.getOrder(u, o.id)).payments).toHaveLength(1);
  });
  it("generates a 300-row list in resumable batches", async () => {
    const d = await designFor(customer, "race-bibs");
    const names = ["Amara Osei", "Jonas Berg", "Priya Raman", "Maximiliano Fernandez-Castellanos", "Wei"];
    const up = await upload(
      customer,
      "big.csv",
      Buffer.from(
        "Number,Name\n" + Array.from({ length: 300 }, (_, i) => `${i + 1},${names[i % 5]}`).join("\n"),
      ),
      "csv",
    );
    const imp = await csv.createImport(customer, { uploadId: up.id, designVersionId: d.design.versionId });
    await csv.setMapping(customer, imp.id, imp.mapping);
    const o = await placeOrder(customer, {
      product: d.product,
      config: d.config,
      designId: d.design.id,
      csvImportId: imp.id,
    });
    const item = o.items[0].id;
    await proofs.decideProof(
      customer,
      (await proofs.sendProof(admin, item, { note: "", artwork: "ordered" })).id,
      "approved",
      "",
    );
    let calls = 1;
    let p = await production.processCsv(admin, item, { budgetMs: 300 });
    expect(p.remaining).toBeGreaterThan(0);
    while (p.remaining) {
      p = await production.processCsv(admin, item, { budgetMs: 2000 });
      calls++;
    }
    expect(p).toMatchObject({ generated: 300, failed: 0, status: "completed", packaged: true });
    expect(calls).toBeGreaterThan(1);
  });
});
