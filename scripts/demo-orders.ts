/**
 * npm run demo:orders
 * Places orders for one customer through the real services, leaving one at each stage of the
 * pipeline, so every dashboard screen has something to show.
 */
import { arg, loadEnv } from "./lib";
loadEnv();
/** Places each order and takes it to its stage. */
async function main() {
  const { env } = await import("../src/server/env");
  // PowerShell can drop the "--", so the address is accepted wherever it stands on the line.
  const email =
    [arg("customer"), ...process.argv.slice(2)].find((a) => a?.includes("@")) ??
    (env().mode === "local" ? "customer@proofkiln.test" : undefined);
  if (!email) throw new Error("With Supabase, name the customer: npm run demo:orders someone@example.com");
  const db = await import("../src/server/db");
  const cat = await import("../src/server/services/catalogue");
  const des = await import("../src/server/services/designs");
  const ord = await import("../src/server/services/orders");
  const prf = await import("../src/server/services/proofs");
  const prod = await import("../src/server/services/production");
  const up = await import("../src/server/services/uploads");
  const csv = await import("../src/server/services/csv");
  const { docFromTemplate } = await import("../src/lib/artwork/geometry");
  const { defaultConfig } = await import("../src/lib/config-rules");
  const { storage } = await import("../src/server/storage");
  type U = import("../src/server/auth").SessionUser;
  /** Loads one user. */
  const find = async (w: string, v: string) =>
    (
      await db.asService((q) =>
        q<U>(
          `select id, email, full_name, phone, company, billing, role, status, created_at from profiles where ${w} limit 1`,
          [v],
        ),
      )
    )[0];
  const u = await find("email = $1", email);
  const a = await find("role = $1 and status = 'active'", "admin");
  if (!u) throw new Error(`No account for ${email}`);
  if (!a) throw new Error("Create an administrator first");
  const billing = {
    full_name: u.full_name || "Customer",
    company: u.company,
    email: u.email,
    phone: "",
    line1: "14 Mill Lane",
    line2: "",
    city: "Sheffield",
    region: "",
    postcode: "S1 1AA",
    country: "United Kingdom",
  };
  const jobs: [
    string,
    number,
    "quote" | "order" | "proof" | "changes" | "production" | "completed",
    boolean?,
  ][] = [
    ["engraved-cups", 12, "completed"],
    ["race-bibs", 0, "completed", true],
    ["custom-labels", 500, "production"],
    ["mtb-handlebar-boards", 60, "proof"],
    ["laser-cut-signs", 2, "changes"],
    ["rubber-stamps", 1, "order"],
    ["roll-labels", 1000, "quote"],
  ];
  for (const [i, [slug, qty, stop, list]] of jobs.entries()) {
    const p = await cat.getProductBySlug(slug);
    const [t] = await cat.listTemplates(p.id);
    const config = { ...defaultConfig(p), ...(qty ? { quantity: qty } : {}) };
    const d = await des.saveDesign(u, {
      name: `${p.name} design`,
      productId: p.id,
      config,
      doc: docFromTemplate(t, config.width, config.height),
    });
    let csvImportId: string | undefined;
    if (list) {
      const body = Buffer.from(
        "Number,Name\n101,Amara\n102,Jonas\n103,Priya\n104,Mateo\n105,Ines\n106,Wei\n",
      );
      const f = await up.createUpload(u, { name: "entry-list.csv", size: body.length, purpose: "csv" });
      await storage().put("artwork", `${u.id}/${f.id}/source.csv`, body, "text/csv");
      await up.finalizeUpload(u, f.id);
      const imp = await csv.createImport(u, { uploadId: f.id, designVersionId: d.versionId });
      await csv.setMapping(u, imp.id, imp.mapping);
      csvImportId = imp.id;
    }
    await ord.saveConfiguration(u, { productId: p.id, config, designId: d.id, csvImportId, inBasket: true });
    const basket = await ord.listConfigurations(u, true);
    const o = await ord.createOrder(u, {
      billing,
      expectedTotalMinor: basket.reduce((s, b) => s + b.price!.total_minor, 0),
      saveBilling: false,
    });
    /** Spreads the orders over the last weeks and prints a line. */
    const done = async () => {
      await db.asService((q) =>
        q("update orders set placed_at = now() - make_interval(days => $2::int) where id = $1", [
          o.id,
          (jobs.length - i) * 3,
        ]),
      );
      console.log(`  ${o.order_no}  ${p.name}  ${stop}`);
    };
    if (stop === "quote") {
      await db.asService((q) =>
        q("update saved_configurations set in_basket = false where user_id = $1", [u.id]),
      );
      await done();
      continue;
    }
    await ord.payOrder(u, o.id, "success");
    if (stop === "order") {
      await done();
      continue;
    }
    const item = (await ord.getOrder(u, o.id)).items[0].id;
    const v = await prf.sendProof(a, item, { note: "", artwork: "ordered" });
    if (stop === "changes")
      await prf.decideProof(u, v.id, "changes_requested", "Please make the second line a little smaller.");
    if (stop === "production" || stop === "completed") {
      await prf.decideProof(u, v.id, "approved", "");
      if (list) while ((await prod.processCsv(a, item)).remaining > 0);
      else await prod.generateFiles(a, item);
      await prod.advance(a, o.id, "production", "");
      if (stop === "completed") await prod.advance(a, o.id, "completed", "");
    }
    await done();
  }
  await (await db.driver()).close();
}
main().then(
  () => process.exit(0),
  (e) => {
    console.error("\nFailed:", e.message);
    process.exit(1);
  },
);
