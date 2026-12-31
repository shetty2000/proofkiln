import { expect, test } from "@playwright/test";
import { ADMIN, CUSTOMER, login, stageReady } from "./helpers";
const fits = async (page: import("@playwright/test").Page) =>
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
    page.url(),
  ).toBeLessThanOrEqual(0);

test("no page scrolls sideways on a phone", async ({ page }) => {
  for (const p of [
    "/",
    "/products",
    "/products/stamps",
    "/product/race-bibs",
    "/calculator",
    "/gallery",
    "/how-it-works",
    "/about",
    "/contact",
    "/login",
    "/register",
  ]) {
    await page.goto(p);
    await fits(page);
  }
  await login(page, CUSTOMER);
  for (const p of ["/account", "/account/orders", "/account/designs", "/account/profile", "/basket"]) {
    await page.goto(p);
    await fits(page);
  }
  await page.context().clearCookies();
  await login(page, ADMIN);
  for (const p of [
    "/admin",
    "/admin/orders",
    "/admin/pipeline",
    "/admin/products",
    "/admin/pricing",
    "/admin/reports",
    "/admin/settings",
  ]) {
    await page.goto(p);
    await fits(page);
  }
});
test("table columns can be read on a phone without scrolling sideways", async ({ page }) => {
  await login(page, ADMIN);
  await page.goto("/admin/products");
  const status = page.locator("tbody tr").first().getByText("Active");
  const box = await status.boundingBox();
  expect(box!.x + box!.width).toBeLessThanOrEqual(page.viewportSize()!.width);
});
test("the menu and the studio work by touch", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Open menu" }).tap();
  await page.getByRole("dialog").getByRole("link", { name: "MTB Boards" }).tap();
  await page.waitForURL("/products/mtb-boards");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.goto("/studio?product=mtb-handlebar-boards");
  await stageReady(page);
  await page.getByRole("navigation", { name: "Studio tools" }).getByRole("button", { name: "Text" }).tap();
  await page.getByRole("dialog").getByLabel("Rider number", { exact: true }).fill("42");
  await page.getByRole("dialog").getByRole("button", { name: "Close" }).tap();
  await expect(page.getByRole("button", { name: "Undo" })).toBeEnabled();
});
