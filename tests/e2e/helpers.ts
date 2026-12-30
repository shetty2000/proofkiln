import { expect, type Page } from "@playwright/test";
export const CUSTOMER = { email: "customer@printforge.test", password: "PrintForge-demo-1" };
export const ADMIN = { email: "admin@printforge.test", password: "PrintForge-admin-1" };
export async function login(page: Page, who: { email: string; password: string }) {
  await page.context().clearCookies();
  await page.goto("/login");
  await page.getByLabel("Email").fill(who.email);
  await page.getByLabel("Password").fill(who.password);
  await page.getByRole("button", { name: "Log in", exact: true }).click();
  await page.waitForURL(/\/(account|admin)/);
}
export const stageReady = (page: Page) =>
  expect(page.locator('[data-testid="stage"][data-ready="true"]')).toBeVisible();
export async function fillBilling(page: Page) {
  for (const [l, v] of [
    ["Full name", "Nadia Test"],
    ["Street address", "14 Mill Lane"],
    ["Town or city", "Sheffield"],
    ["Postcode", "S1 1AA"],
    ["Country", "United Kingdom"],
  ])
    await page.getByLabel(l, { exact: true }).fill(v);
}
