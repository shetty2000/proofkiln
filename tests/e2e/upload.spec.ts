import { expect, test } from "@playwright/test";
import { PDFDocument, rgb } from "pdf-lib";
import { CUSTOMER, login } from "./helpers";
const mm = 72 / 25.4;
test("finished PDF and AI artwork is opened, checked and previewed; unreadable files are explained", async ({
  page,
}) => {
  const pdf = await PDFDocument.create();
  const pg = pdf.addPage([104 * mm, 74 * mm]);
  pg.drawRectangle({ x: 0, y: 0, width: 104 * mm, height: 74 * mm, color: rgb(0.14, 0.29, 0.25) });
  pg.drawText("Finished art", { x: 40, y: 90, size: 30, color: rgb(1, 1, 1) });
  const good = Buffer.from(await pdf.save());
  await login(page, CUSTOMER);
  const attach = async (name: string, buffer: Buffer) => {
    await page.goto("/product/custom-labels");
    await page.getByRole("button", { name: "Upload artwork" }).click();
    await page
      .getByRole("dialog")
      .locator('input[type="file"]')
      .setInputFiles({ name, mimeType: "application/octet-stream", buffer });
  };
  for (const name of ["label.pdf", "label.ai"]) {
    await attach(name, good);
    await page.waitForURL(/design=/);
    const piece = page.getByRole("img", { name: /^Your artwork: label/ }).first();
    await expect(piece).toBeVisible();
    // the dark green page really was drawn: read a pixel near the top edge
    const px = await piece
      .locator("image")
      .first()
      .evaluate(async (el) => {
        const i = new Image();
        i.src = el.getAttribute("href")!;
        await i.decode();
        const c = document.createElement("canvas");
        c.width = i.naturalWidth;
        c.height = i.naturalHeight;
        const x = c.getContext("2d")!;
        x.drawImage(i, 0, 0);
        return [...x.getImageData(c.width / 2, 20, 1, 1).data, i.naturalWidth];
      });
    expect(px[4]).toBeGreaterThan(500);
    expect(Math.abs(px[0] - 36) + Math.abs(px[1] - 74) + Math.abs(px[2] - 64)).toBeLessThan(12);
  }
  await attach("old.ai", Buffer.from("%!PS-Adobe-3.0\n%%Title: old"));
  await expect(page.getByRole("alert").filter({ hasText: "PDF Compatible File" })).toBeVisible();
  await attach("fake.png", good);
  await expect(page.getByRole("alert").filter({ hasText: "do not match the .png extension" })).toBeVisible();
  await attach("notes.docx", Buffer.from("x"));
  await expect(page.getByRole("alert").filter({ hasText: ".docx files are not supported" })).toBeVisible();
});
