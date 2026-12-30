import { expect, test } from "@playwright/test";
import { stageReady } from "./helpers";

test("the homepage piece redraws as you type and carries the wording into the studio", async ({ page }) => {
  await page.goto("/");
  const piece = page.getByAltText("Race bib with your text on it");
  const before = await piece.getAttribute("src");
  await page.getByLabel("Race number").fill("88");
  await page.getByLabel("Runner name").fill("Zoë");
  await expect.poll(() => piece.getAttribute("src")).not.toBe(before);
  await page.getByLabel("Runner name").fill("नमन");
  await expect(page.getByText("That is more than this piece can hold")).toBeVisible();
  await page.getByLabel("Runner name").fill("Zoë");
  await expect(page.getByText("Text is fitted to the print area")).toBeVisible();
  await page.getByRole("link", { name: "Keep designing" }).click();
  await stageReady(page);
  await expect(page.getByLabel("Race number")).toHaveValue("88");
  await expect(page.getByLabel("Runner name")).toHaveValue("Zoë");
});

test("every division and product picture on the homepage loads", async ({ page }) => {
  await page.goto("/");
  for (let y = 0; y < 10000; y += 500) await page.mouse.wheel(0, 500);
  await expect
    .poll(() =>
      page.evaluate(() =>
        [...document.images].filter((i) => !i.complete || !i.naturalWidth).map((i) => i.alt || i.src),
      ),
    )
    .toEqual([]);
});
