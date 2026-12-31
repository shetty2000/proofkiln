/** Every product, at every size and cut shape on offer, must open in the studio with nothing outside the print area. */
import { readFileSync } from "node:fs";
import { parse, type Font } from "opentype.js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { setTextSize, settle, shownSize } from "@/lib/artwork/edit";
import { bounds, docFromTemplate, isInside, refitDoc, type Area } from "@/lib/artwork/geometry";
import { layoutText } from "@/lib/artwork/text";
import type { TextElement } from "@/lib/artwork/types";
import { validateDoc } from "@/lib/artwork/validate";
import { defaultConfig, outlineFor } from "@/lib/config-rules";
import { FONTS } from "@/lib/fonts";
import type { Product, ProductConfig } from "@/lib/types";
import type { Driver } from "@/server/db/driver";
import { getProductBySlug, listProducts, listTemplates } from "@/server/services/catalogue";
import * as orders from "@/server/services/orders";
import { customer, designFor, freshDb } from "../helpers";

const loaded = new Map<string, Font>(
  FONTS.map((f) => {
    const b = readFileSync(`public/fonts/${f.file}`);
    return [f.id, parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer)];
  }),
);
const font = (id: string) => loaded.get(id) ?? null;
let db: Driver;
beforeAll(async () => {
  db = await freshDb();
});
afterAll(() => db.close());

/** Each combination of size preset and cut shape a product offers. */
function variants(p: Product): ProductConfig[] {
  const base = defaultConfig(p);
  const sizes = [
    [base.width, base.height],
    [p.min_width_mm, p.min_height_mm],
    [Math.min(p.max_width_mm, p.max_height_mm), Math.min(p.max_width_mm, p.max_height_mm)],
    ...p.size_presets.map((s) => [s.width, s.height]),
  ];
  const option = p.options.find((o) => o.choices.some((c) => c.outline));
  const shapes = option ? option.choices.map((c) => ({ [option.key]: c.value })) : [{}];
  return sizes.flatMap(([width, height]) =>
    shapes.map((s) => ({ ...base, width, height, options: { ...base.options, ...s } })),
  );
}
const limits = { minTextPt: 4, maxTextPt: 2000 };

describe("shaped products", () => {
  it("opens every template inside the print area, with no text on top of other text", async () => {
    let checked = 0;
    for (const p of await listProducts())
      for (const t of await listTemplates(p.id))
        for (const c of variants(p)) {
          const area: Area = {
            width: c.width,
            height: c.height,
            inset: p.safe_mm,
            outline: outlineFor(p, c),
          };
          const where = `${p.slug} / ${t.name} / ${c.width}x${c.height} ${area.outline}`;
          const plain = docFromTemplate(t, c.width, c.height);
          const doc = docFromTemplate(t, c.width, c.height, area);
          const bad = validateDoc(
            doc,
            { safe: p.safe_mm, outline: area.outline, ...limits },
            font,
            t,
            () => null,
          ).filter((i) => i.level === "error");
          expect(bad, where).toEqual([]);
          const overlaps = (d: typeof doc) => {
            const b = d.elements.filter((e) => !e.decor).map(bounds);
            return b.flatMap((q, i) =>
              b
                .slice(i + 1)
                .filter(
                  (r) => q.x1 < r.x2 - 0.1 && r.x1 < q.x2 - 0.1 && q.y1 < r.y2 - 0.1 && r.y1 < q.y2 - 0.1,
                ),
            ).length;
          };
          expect(overlaps(doc), where).toBeLessThanOrEqual(overlaps(plain));
          checked++;
        }
    expect(checked).toBeGreaterThan(60);
  });
  it("lets a stamp made for a rectangle be edited after it becomes round", async () => {
    const p = await getProductBySlug("rubber-stamps");
    const [t] = await listTemplates(p.id);
    const area: Area = { width: 40, height: 40, inset: p.safe_mm, outline: "ellipse" };
    // A design saved before the shape was changed, at the same size.
    const old = docFromTemplate(t, 40, 40);
    expect(old.elements.some((e) => !e.decor && !isInside(e, area))).toBe(true);
    const doc = refitDoc(old, 40, 40, t, area);
    const el = doc.elements.find((e) => !e.decor) as TextElement;
    const typed = settle({ ...el, text: "Oak & Iron Works" }, area, font(el.fontId), limits) as TextElement;
    expect(typed.text).toBe("Oak & Iron Works");
    expect(layoutText(font(el.fontId)!, typed).overflow).toBe(false);
  });
  it("makes text smaller and larger by the size asked for, up to the edge", async () => {
    const p = await getProductBySlug("rubber-stamps");
    const [t] = await listTemplates(p.id);
    const area: Area = { width: 40, height: 40, inset: p.safe_mm, outline: "ellipse" };
    for (const e of docFromTemplate(t, 40, 40, area).elements) {
      if (e.type !== "text" || !e.placeholder) continue;
      const f = font(e.fontId)!;
      const now = shownSize(e, f);
      const small = setTextSize(e, now - 2, area, f, limits);
      expect(shownSize(small, f)).toBeCloseTo(now - 2, 1);
      const back = setTextSize(small, now - 1, area, f, limits);
      expect(shownSize(back, f)).toBeCloseTo(now - 1, 1);
      const huge = setTextSize(e, 900, area, f, limits);
      expect(shownSize(huge, f)).toBeGreaterThanOrEqual(now - 0.1);
      expect(isInside(huge, area)).toBe(true);
      expect(layoutText(f, huge).overflow).toBe(false);
      for (const other of FONTS) {
        const n = settle({ ...e, fontId: other.id }, area, font(other.id), limits) as TextElement;
        expect(isInside(n, area)).toBe(true);
        expect(layoutText(font(other.id)!, n).overflow, other.id).toBe(false);
      }
    }
  });
  it("refuses to order a studio design on a shape it was not made for", async () => {
    const u = await customer();
    const d = await designFor(u, "custom-labels");
    await expect(
      orders.saveConfiguration(u, {
        productId: d.product.id,
        config: { ...d.config, options: { ...d.config.options, shape: "oval" } },
        designId: d.design.id,
        inBasket: true,
      }),
    ).rejects.toMatchObject({ code: "SHAPE_MISMATCH" });
  });
});
