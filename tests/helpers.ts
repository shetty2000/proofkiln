import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import sharp from "sharp";
import type { ArtworkDoc } from "@/lib/artwork/types";
import { docFromTemplate } from "@/lib/artwork/geometry";
import { defaultConfig } from "@/lib/config-rules";
import type { Product } from "@/lib/types";
import type { SessionUser } from "@/server/auth";
import { asService, setDriver } from "@/server/db";
import { pgliteDriver, postgresDriver, type Driver } from "@/server/db/driver";
import { migrate } from "@/server/db/migrate";
import { seedIfEmpty } from "@/server/db/seed";
import * as orders from "@/server/services/orders";
import { getProductBySlug, listTemplates } from "@/server/services/catalogue";
import { saveDesign } from "@/server/services/designs";
import { createUpload, finalizeUpload, receiveContent, type Purpose } from "@/server/services/uploads";
import { createUser } from "@/server/auth/local";

process.env.PRINTFORGE_DATA_DIR = mkdtempSync(path.join(tmpdir(), "printforge-test-"));

/** PGlite by default. TEST_DATABASE_URL runs the same suite on a real, empty Postgres server. */
export async function freshDb(): Promise<Driver> {
  const url = process.env.TEST_DATABASE_URL;
  const d = url ? await postgresDriver(url) : await pgliteDriver();
  if (url)
    await d.exec(
      "drop schema if exists public cascade; create schema public; drop schema if exists auth cascade; drop schema if exists local_auth cascade; drop schema if exists supabase_migrations cascade;",
    );
  await migrate(d, { shim: true });
  await seedIfEmpty(d);
  setDriver(d);
  return d;
}
export async function userByEmail(email: string): Promise<SessionUser> {
  const [u] = await asService((q) =>
    q<SessionUser>(
      "select id, email, full_name, phone, company, billing, role, status, created_at from profiles where email = $1",
      [email],
    ),
  );
  return u;
}
export const admin = () => userByEmail("admin@printforge.test");
export const customer = () => userByEmail("customer@printforge.test");
export async function newCustomer(email: string) {
  await createUser(email, "a-long-password-1", { full_name: email.split("@")[0], company: "" });
  return userByEmail(email);
}

export const billing = {
  full_name: "Casey Morgan",
  company: "Ridgeline Events",
  email: "casey@example.test",
  phone: "",
  line1: "14 Mill Lane",
  line2: "",
  city: "Sheffield",
  region: "",
  postcode: "S1 1AA",
  country: "United Kingdom",
};

export async function designFor(
  u: SessionUser,
  slug: string,
  edit: (d: ArtworkDoc) => ArtworkDoc = (d) => d,
) {
  const product = await getProductBySlug(slug);
  const [t] = await listTemplates(product.id);
  const config = defaultConfig(product);
  const doc = edit(docFromTemplate(t, config.width, config.height));
  return {
    product,
    config,
    doc,
    template: t,
    design: await saveDesign(u, { name: "Test design", productId: product.id, config, doc }),
  };
}
export async function upload(u: SessionUser, name: string, data: Buffer, purpose: Purpose) {
  const up = await createUpload(u, { name, size: data.length, purpose });
  await receiveContent(u, up.id, data);
  return finalizeUpload(u, up.id);
}
/** Places and pays for one item. */
export async function placeOrder(
  u: SessionUser,
  i: { product: Product; config: ReturnType<typeof defaultConfig>; designId: string; csvImportId?: string },
) {
  await orders.saveConfiguration(u, {
    productId: i.product.id,
    config: i.config,
    designId: i.designId,
    csvImportId: i.csvImportId,
    inBasket: true,
  });
  const basket = await orders.listConfigurations(u, true);
  const o = await orders.createOrder(u, {
    billing,
    expectedTotalMinor: basket.reduce((s, b) => s + b.price!.total_minor, 0),
    saveBilling: false,
  });
  await orders.payOrder(u, o.id, "success");
  return orders.getOrder(u, o.id);
}
export const png = (w: number, h: number) =>
  sharp({ create: { width: w, height: h, channels: 3, background: "#244A40" } })
    .png()
    .toBuffer();
