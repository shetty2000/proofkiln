import { expect, test } from "@playwright/test";

/** A round stamp used to open with its text outside the circle, and then refused every change. */
test("a round stamp opens ready to edit, and its font and size can be changed", async ({ page }) => {
  await page.goto("/product/rubber-stamps");
  await page.getByRole("button", { name: /Round/ }).click();
  await page.getByLabel("Shape").selectOption("oval");
  await page.getByRole("link", { name: "Design online" }).click();
  await expect(page.locator("[data-testid=stage][data-ready=true]")).toBeVisible();
  const size = page.getByLabel("Size of Name in points");
  await expect(size).toHaveValue(/^\d/);
  await expect(page.getByText(/outside the print area/)).toHaveCount(0);

  await page.getByLabel("Name", { exact: true }).fill("Vicky & Sons");
  await expect(page.getByLabel("Name", { exact: true })).toHaveValue("Vicky & Sons");
  await page.getByLabel("Font of Name").selectOption("lobster");
  await expect(page.getByLabel("Font of Name")).toHaveValue("lobster");

  await size.fill("9");
  await size.press("Enter");
  await expect(size).toHaveValue("9");
  await page.getByRole("button", { name: "Make Name larger" }).click();
  expect(Number(await size.inputValue())).toBeGreaterThan(9);
  await size.fill("900");
  await size.press("Enter");
  await expect(page.getByText(/is the largest that fits here/)).toBeVisible();
  await expect(page.getByText(/outside the print area/)).toHaveCount(0);

  await page.getByRole("button", { name: "Add a line of text" }).click();
  await page.getByLabel("Size of text in points").fill("6");
  await page.getByLabel("Size of text in points").press("Enter");
  await expect(page.getByLabel("Size of text in points")).toHaveValue("6");
});

test("a loading sign shows from the click until the next page is there", async ({ page }) => {
  await page.goto("/about");
  await page.waitForLoadState("networkidle");
  // Make the next page slow, as it can be on a weak connection.
  await page.route(/\/contact/, async (r) => {
    await new Promise((d) => setTimeout(d, 1500));
    await r.continue();
  });
  await page.getByRole("banner").getByRole("link", { name: "Contact" }).click();
  await expect(page.getByTestId("page-loading").or(page.getByLabel("Loading")).first()).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toContainText(/./);
  await expect(page.getByLabel("Name")).toBeVisible();
  await expect(page.getByTestId("page-loading")).toHaveCount(0);
});
