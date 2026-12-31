import { expect, test } from "@playwright/test";
import { stageReady } from "./helpers";

test("the homepage piece redraws as you type and carries the wording into the studio", async ({ page }) => {
  await page.goto("/");
  const piece = page.getByAltText("Race bib with your text on it");
  const before = await piece.getAttribute("src");
  await page.getByLabel("Race number", { exact: true }).fill("88");
  await page.getByLabel("Runner name", { exact: true }).fill("Zoë");
  await expect.poll(() => piece.getAttribute("src")).not.toBe(before);
  await page.getByLabel("Runner name", { exact: true }).fill("नमन");
  await expect(page.getByText("That is more than this piece can hold")).toBeVisible();
  await page.getByLabel("Runner name", { exact: true }).fill("Zoë");
  await expect(page.getByText("Text is fitted to the print area")).toBeVisible();
  await page.getByRole("link", { name: "Keep designing" }).click();
  await stageReady(page);
  await expect(page.getByLabel("Race number", { exact: true })).toHaveValue("88");
  await expect(page.getByLabel("Runner name", { exact: true })).toHaveValue("Zoë");
});

test("every division and product picture on the homepage loads", async ({ page }) => {
  await page.goto("/");
  for (let y = 0; y < 10000; y += 500) await page.mouse.wheel(0, 500);
  await expect
    .poll(() =>
      page.evaluate(() =>
        [...document.images]
          .filter((i) => getComputedStyle(i).visibility !== "hidden")
          .filter((i) => !i.complete || !i.naturalWidth)
          .map((i) => i.alt || i.src),
      ),
    )
    .toEqual([]);
});

test("the main button on a product without artwork opens the studio", async ({ page }) => {
  await page.goto("/product/race-bibs");
  await page.getByRole("link", { name: "Design and order" }).click();
  await stageReady(page);
  await expect(page).toHaveURL(/studio\?product=race-bibs/);
});

test("the product picture follows size, orientation, material and shape", async ({ page }) => {
  await page.goto("/product/custom-labels");
  await page.waitForLoadState("networkidle");
  const piece = page.getByRole("img", { name: "Live preview" }).first();
  await expect(page.getByAltText("Custom Labels")).toBeVisible();
  await page.locator("label", { hasText: "Brown kraft" }).click();
  await expect(piece).toHaveAccessibleName(/100 × 70 mm, Brown kraft/);
  await page.getByRole("button", { name: "Portrait" }).click();
  await expect(piece).toHaveAccessibleName(/70 × 100 mm/);
  const before = await piece.locator("clipPath path").first().getAttribute("d");
  await page.getByLabel("Shape").selectOption({ label: "Oval or circle" });
  await expect.poll(() => piece.locator("clipPath path").first().getAttribute("d")).not.toBe(before);
  // A half-typed or impossible size keeps the last good drawing.
  await page.getByLabel("Width").fill("9999");
  await expect(piece).toHaveAccessibleName(/70 × 100 mm/);
  await page.getByRole("button", { name: "Photo" }).click();
  await expect(page.getByAltText("Custom Labels")).toBeVisible();
});

test("the homepage makes one product after another and can be controlled", async ({ page }) => {
  await page.goto("/");
  const stage = page.locator("section").first();
  await expect(stage.getByText("Printing")).toBeVisible();
  await expect(stage.getByText("Finished")).toBeVisible({ timeout: 10_000 });
  await stage.getByRole("button", { name: "Pause the animation" }).click();
  await stage.getByRole("button", { name: "Next piece" }).click();
  await expect(stage.getByRole("button", { name: "Play the animation" })).toBeVisible();
  const name = await stage.getByRole("img").first().getAttribute("alt");
  await stage.getByRole("link", { name: "Make this one" }).click();
  await expect(page.getByRole("heading", { level: 1, name: name! })).toBeVisible();
});

test("the menu follows the homepage section being read", async ({ page }) => {
  await page.goto("/");
  const lit = page.getByRole("banner").locator("[data-lit=true]");
  await expect(lit).toHaveCount(0);
  for (const [to, label] of [
    ["/how-it-works", "How it works"],
    ["/gallery", "Gallery"],
    ["/about", "About"],
  ]) {
    await page
      .locator(`section[data-nav="${to}"]`)
      .first()
      .evaluate((e) => e.scrollIntoView({ behavior: "instant" }));
    await expect(lit).toHaveText(label);
  }
});
