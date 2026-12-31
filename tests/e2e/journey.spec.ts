import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { unzipSync } from "fflate";
import { ADMIN, fillBilling, login, stageReady } from "./helpers";

// One order followed from a stranger's first visit to a repeat purchase. Steps share state on purpose.
test.describe.configure({ mode: "serial" });
let shop: Page;
let office: Page;
let orderNo = "";
let orderUrl = "";
const me = { email: "nadia@example.test", password: "a-strong-password" };
test.beforeAll(async ({ browser }) => {
  shop = await (await browser.newContext()).newPage();
  office = await (await browser.newContext()).newPage();
});

test("a visitor configures a product and sees the price change", async () => {
  await shop.goto("/");
  await expect(shop.getByRole("heading", { level: 1 })).toHaveText("Your Ideas. Precisely Printed.");
  await shop.getByRole("link", { name: "Explore Products" }).click();
  await shop.waitForURL("/products");
  await expect(shop.locator('main a[href^="/products/"]')).toHaveCount(6);
  await shop
    .getByRole("link", { name: /^Labels & Stickers/ })
    .first()
    .click();
  await shop.getByRole("link", { name: /^Custom Labels/ }).click();
  await shop.waitForURL("/product/custom-labels");
  const price = shop.getByRole("region", { name: "Price" });
  await expect(price).toContainText("£18.00");
  await shop.getByLabel("Quantity", { exact: true }).fill("500");
  await expect(price).toContainText("Volume discount (15% from 500)");
  await expect(price).toContainText("£63.32");
  await shop.getByLabel("Width").fill("999");
  await expect(shop.getByText("Width must be 20 to 300 mm")).toBeVisible();
  await expect(price).toContainText("No price yet");
  await shop.getByLabel("Width").fill("120");
  await expect(price).not.toContainText("No price yet");
});

test("designs in the studio before signing up, and keeps the design through registration", async () => {
  await shop.getByRole("link", { name: "Design online" }).click();
  await stageReady(shop);
  await shop.getByLabel("Brand name", { exact: true }).fill("Nadia & Co");
  await shop.getByRole("button", { name: "Preview" }).click();
  await expect(shop.getByAltText("Finished artwork")).toBeVisible();
  await shop.getByRole("button", { name: "Close" }).click();
  await shop.getByRole("button", { name: "Save and continue" }).click();
  await shop.waitForURL(/\/login/);
  await shop.getByRole("link", { name: "Create an account" }).click();
  await shop.getByLabel("Full name").fill("Nadia Test");
  await shop.getByLabel("Email").fill(me.email);
  await shop.getByLabel("Password").fill("short");
  await shop.getByRole("button", { name: "Create account" }).click();
  await expect(shop.locator("form").getByText("Use at least 10 characters")).toBeVisible();
  await shop.getByLabel("Password").fill(me.password);
  await shop.getByRole("button", { name: "Create account" }).click();
  await shop.waitForURL(/\/studio/);
  await stageReady(shop);
  await expect(shop.getByLabel("Brand name", { exact: true })).toHaveValue("Nadia & Co");
});

test("the canvas edits, undoes, and will not let artwork leave the print area", async () => {
  await shop.getByRole("button", { name: "Add a heading" }).click();
  await expect(shop.getByRole("heading", { name: "Heading" })).toBeVisible();
  await shop.getByLabel("Text", { exact: true }).fill("Hi");
  await shop.getByLabel("Size of text in points").fill("20");
  await shop.getByLabel("Size of text in points").press("Enter");
  const left = shop.getByLabel("Left", { exact: true });
  const top = shop.getByLabel("Top", { exact: true });
  const n = async (l: typeof left) => Number(await l.inputValue());
  const start = await n(left);

  // drag with the mouse, far past the edge of the canvas
  const box = (await shop.getByTestId("stage").boundingBox())!;
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  await shop.mouse.move(cx, cy);
  await shop.mouse.down();
  await shop.mouse.move(cx - 150, cy - 60, { steps: 6 });
  await shop.mouse.move(box.x + 2, box.y + 2, { steps: 12 });
  await shop.mouse.up();
  await expect.poll(() => n(left)).toBeLessThan(start - 20);
  expect(await n(left)).toBeGreaterThanOrEqual(1.9);
  expect(await n(top)).toBeGreaterThanOrEqual(1.9); // 2 mm safe margin
  // and by typing a position outside it
  await left.fill("-50");
  await left.press("Enter");
  await expect.poll(() => n(left)).toBeGreaterThanOrEqual(1.9);

  await shop.getByLabel("Rotation").fill("30");
  await shop.getByLabel("Rotation").press("Enter");
  await expect(shop.getByLabel("Rotation")).toHaveValue("30");
  await shop.getByRole("button", { name: "Undo" }).click();
  await expect(shop.getByLabel("Rotation")).toHaveValue("0");
  await shop.getByRole("button", { name: "Redo" }).click();
  await expect(shop.getByLabel("Rotation")).toHaveValue("30");
  await shop.getByLabel("Font").selectOption({ label: "Lobster" });
  await expect(shop.getByLabel("Font")).toHaveValue("lobster");
  await shop.locator("aside").getByRole("button", { name: "Duplicate" }).click();
  await shop.getByRole("button", { name: "Layers" }).click();
  await expect(shop.locator("aside li", { hasText: "Hi" })).toHaveCount(2);
  await shop.getByRole("button", { name: "Delete Hi" }).first().click();
  await expect(shop.locator("aside li", { hasText: "Hi" })).toHaveCount(1);
  await shop.getByRole("button", { name: "Send Hi back" }).click();

  // a logo, through the real upload pipeline
  await shop.getByRole("button", { name: "Images" }).click();
  await shop.locator('aside input[type="file"]').setInputFiles({
    name: "logo.svg",
    mimeType: "image/svg+xml",
    buffer: Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="100"><circle cx="100" cy="50" r="45" fill="#A3301F"/></svg>',
    ),
  });
  await expect(shop.getByRole("heading", { name: "logo.svg" })).toBeVisible();
  await shop.getByRole("button", { name: "Images" }).click();
  await shop.locator('aside input[type="file"]').setInputFiles({
    name: "evil.svg",
    mimeType: "image/svg+xml",
    buffer: Buffer.from("<svg><script>alert(1)</script></svg>"),
  });
  await expect(shop.getByRole("alert").filter({ hasText: "contains scripts" })).toBeVisible();

  await shop.getByRole("button", { name: "Save", exact: true }).click();
  await expect(shop.getByRole("button", { name: "Saved" })).toBeDisabled();
  await shop.reload();
  await stageReady(shop);
  await expect(shop.getByLabel("Brand name", { exact: true })).toHaveValue("Nadia & Co");
  await shop.getByRole("button", { name: "Layers" }).click();
  await expect(shop.locator("aside li", { hasText: "logo.svg" })).toHaveCount(1);
});

test("checks out, survives a declined test payment, and pays", async () => {
  await shop.getByRole("button", { name: "Save and continue" }).click();
  await shop.waitForURL(/\/product\/custom-labels\?.*design=/);
  await shop.getByRole("button", { name: "Add to basket" }).click();
  await shop.waitForURL("/basket");
  const total = await shop.getByTestId("total").innerText();
  await shop.getByRole("link", { name: "Continue to checkout" }).click();
  await shop.getByLabel("Street address").fill("");
  await shop.getByRole("button", { name: "Place order" }).click();
  await expect(shop.getByText("Enter the street address")).toBeVisible();
  await fillBilling(shop);
  await shop.getByRole("button", { name: "Place order" }).click();
  await shop.waitForURL(/\/checkout\/[0-9a-f-]{36}/);
  await expect(shop.getByText("Test mode. No card details, no real charge.")).toBeVisible();
  await expect(shop.getByText(total).first()).toBeVisible();
  await expect(shop.locator("main input")).toHaveCount(0);
  await shop.getByRole("button", { name: "Decline test payment" }).click();
  await expect(shop.getByRole("alert").filter({ hasText: "declined" })).toBeVisible();
  await shop.getByRole("button", { name: /Try again/ }).click();
  await shop.waitForURL(/\/order-confirmation\//);
  orderNo = /ORD-\d+/.exec(await shop.getByRole("heading", { level: 1 }).innerText())![0];
  await shop.getByRole("link", { name: "Track this order" }).click();
  await shop.waitForURL(/\/account\/orders\//);
  orderUrl = shop.url();
  const pdf = await shop.request.get(orderUrl.replace("/account/orders/", "/api/orders/") + "/invoice");
  expect(pdf.headers()["content-type"]).toBe("application/pdf");
});

test("the studio sends a proof, the customer asks for changes, then approves v2", async () => {
  await login(office, ADMIN);
  await office.goto(orderUrl.replace("/account/", "/admin/"));
  await expect(office.getByText("Locked until a proof is approved")).toBeVisible();
  await expect(office.getByRole("button", { name: "Generate print files" })).toHaveCount(0);
  await office.getByRole("button", { name: "Send proof v1" }).click();
  await expect(office.getByRole("button", { name: "Send proof v2" })).toBeVisible();
  await expect(office.getByText("Waiting for the customer to approve")).toBeVisible();

  await shop.goto("/account");
  await shop.locator('a[href^="/account/proofs/"]').first().click();
  await expect(shop.getByRole("button", { name: "Approve v1" })).toBeDisabled();
  await shop.getByRole("button", { name: "Request changes" }).click();
  await shop.getByLabel("What should change?").fill("Please move the logo to the left");
  await shop.getByRole("button", { name: "Send changes" }).click();
  await shop.waitForURL(/\/account\/orders\//);

  await office.reload();
  await expect(office.getByText("Please move the logo to the left").first()).toBeVisible();
  await office.getByLabel("Note to the customer (optional)").fill("Logo moved");
  await office.getByRole("button", { name: "Send proof v2" }).click();
  await expect(office.getByRole("button", { name: "Send proof v3" })).toBeVisible();

  await shop.goto("/account/proofs");
  await shop.locator('a[href^="/account/proofs/"]').first().click();
  await expect(shop.getByText("Logo moved")).toBeVisible();
  await shop.getByLabel(/I have checked spelling/).check();
  await shop.getByRole("button", { name: "Approve v2" }).click();
  await shop.waitForURL(/\/account\/orders\//);
  await expect(shop.getByText("approved this version").first()).toBeVisible();
});

test("production generates, downloads and completes the job", async () => {
  await office.reload();
  await office.getByRole("button", { name: "Generate print files" }).click();
  const day = new Date().toISOString().slice(0, 10);
  await expect(office.getByText(`${orderNo}_Labels_${day}_Print.pdf`)).toBeVisible();
  const [dl] = await Promise.all([
    office.waitForEvent("download"),
    office.locator('a[href^="/api/admin/files/"]').first().click(),
  ]);
  expect(dl.suggestedFilename()).toBe(`${orderNo}_Labels_${day}_Print.pdf`);
  expect(
    readFileSync((await dl.path())!)
      .subarray(0, 5)
      .toString(),
  ).toBe("%PDF-");
  // the customer cannot reach that same address
  expect(
    (
      await shop.request.get(
        (await office.locator('a[href^="/api/admin/files/"]').first().getAttribute("href")) as string,
      )
    ).status(),
  ).toBe(403);
  for (const s of ["Production", "Completed"]) {
    await office.getByRole("button", { name: `Move to ${s}` }).click();
    await office
      .getByRole("dialog")
      .getByRole("button", { name: `Move to ${s}` })
      .click();
    await expect(office.getByText(`Moved to ${s}`)).toBeVisible();
    await expect(office.getByRole("dialog")).toHaveCount(0);
  }
  await office.getByRole("button", { name: "Archive", exact: true }).click();
  await expect(office.getByRole("button", { name: "Restore from archive" })).toBeVisible();
  await office.goto(`/admin/archive?q=${orderNo}`);
  await expect(office.getByRole("link", { name: orderNo })).toBeVisible();
  await office.goto("/admin/reports");
  await expect(office.getByText("All revenue below comes from simulated test payments")).toBeVisible();
  expect(await (await office.request.get("/api/admin/reports/export")).text()).toContain(orderNo);
});

test("the customer reorders in one click", async () => {
  await shop.goto("/account/orders");
  await expect(shop.getByRole("row", { name: new RegExp(orderNo) })).toContainText("Completed");
  await shop
    .getByRole("row", { name: new RegExp(orderNo) })
    .getByRole("button", { name: "Reorder" })
    .click();
  await shop.waitForURL("/basket");
  await expect(shop.getByRole("heading", { name: "Custom Labels" })).toBeVisible();
  await shop.getByRole("link", { name: "Continue to checkout" }).click();
  await expect(shop.getByLabel("Street address")).toHaveValue("14 Mill Lane"); // remembered
  await shop.getByRole("button", { name: "Place order" }).click();
  await shop.getByRole("button", { name: "Approve test payment" }).click();
  await shop.waitForURL(/\/order-confirmation\//);
});

test("a CSV list becomes one file per runner", async () => {
  await shop.goto("/studio?product=race-bibs");
  await stageReady(shop);
  await shop.getByRole("button", { name: "CSV merge" }).click();
  await shop.getByRole("button", { name: "Save design and continue" }).click();
  const rows = Array.from({ length: 12 }, (_, i) => `${200 + i},Runner ${i + 1}`).join("\n");
  await shop.locator('aside input[type="file"]').setInputFiles({
    name: "entries.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(`Bib,Runner\n${rows}\n999,\n`),
  });
  await expect(shop.getByLabel("Race number", { exact: true })).toHaveValue("Bib");
  await expect(shop.getByLabel("Runner name", { exact: true })).toHaveValue("Runner");
  await shop.getByRole("button", { name: "Check every row" }).click();
  await expect(shop.getByText("Runner name is missing")).toBeVisible();
  await expect(shop.getByAltText("Row 1 on the artwork")).toBeVisible();
  await shop.getByRole("button", { name: "Use 12 valid rows" }).click();
  await shop.waitForURL(/csv=/);
  await expect(shop.getByLabel("Quantity", { exact: true })).toHaveValue("12");
  await expect(shop.getByLabel("Quantity", { exact: true })).toBeDisabled();
  await shop.getByRole("button", { name: "Add to basket" }).click();
  await shop.waitForURL("/basket");
  await shop.getByRole("link", { name: "Continue to checkout" }).click();
  await shop.getByRole("button", { name: "Place order" }).click();
  await shop.getByRole("button", { name: "Approve test payment" }).click();
  await shop.getByRole("link", { name: "Track this order" }).click();
  await shop.waitForURL(/\/account\/orders\//);
  await office.goto(shop.url().replace("/account/", "/admin/"));
  await office.getByRole("button", { name: "Send proof v1" }).click();
  await expect(office.getByRole("button", { name: "Send proof v2" })).toBeVisible();
  await shop.goto("/account/proofs");
  await shop.locator('a[href^="/account/proofs/"]').first().click();
  await expect(shop.getByText("first of 12 personalised pieces")).toBeVisible();
  await shop.getByLabel(/I have checked/).check();
  await shop.getByRole("button", { name: "Approve v1" }).click();
  await shop.waitForURL(/\/account\/orders\//);
  await office.reload();
  await office.getByRole("button", { name: "Generate one file per row" }).click();
  await expect(office.getByText("12 of 12 rows generated").first()).toBeVisible({ timeout: 60_000 });
  const [zip] = await Promise.all([
    office.waitForEvent("download"),
    office.locator("li", { hasText: "_Rows.zip" }).getByRole("link", { name: "Download" }).click(),
  ]);
  const names = Object.keys(unzipSync(readFileSync((await zip.path())!)));
  expect(names.filter((n) => n.endsWith(".pdf"))).toHaveLength(12);
  expect(names).toContain("manifest.csv");
});
