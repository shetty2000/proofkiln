import { readFileSync } from "node:fs";
import path from "node:path";
import { parse, type Font } from "opentype.js";
import { describe, expect, it } from "vitest";
import { bounds, clampInto, docFromTemplate, isInside, refitDoc, type Area } from "@/lib/artwork/geometry";
import { fitText, layoutText, missingGlyphs, PT_TO_MM } from "@/lib/artwork/text";
import type { ArtworkDoc, Template, TextElement } from "@/lib/artwork/types";
import { validateDoc } from "@/lib/artwork/validate";
import { configFromQuery, configToQuery, defaultConfig, validateConfig } from "@/lib/config-rules";
import { calculatePrice, divRound, tierFor } from "@/lib/pricing";
import { readRange } from "@/lib/range";
import { safeNext } from "@/lib/safe-next";
import type { Product } from "@/lib/types";
import { placeUpload } from "@/server/services/render";
import { outputName } from "@/server/services/production";
import { sniff, svgProblem } from "@/server/services/uploads";

const load = (f: string): Font => {
  const b = readFileSync(path.join("public/fonts", f));
  return parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.length) as ArrayBuffer);
};
const anton = load("Anton-Regular.ttf");
const fonts = () => anton;
const tax = { tax_label: "VAT", tax_rate_bps: 2000 };
const product = {
  materials: [{ id: "m1", name: "Vinyl", rate_per_m2_minor: 1000 }],
  tiers: [
    { min_qty: 100, percent_bps: 500 },
    { min_qty: 500, percent_bps: 1500 },
  ],
  options: [
    {
      key: "finish",
      label: "Finish",
      help: "",
      default_value: "none",
      choices: [
        { value: "none", label: "None", charge: "none", amount: 0 },
        { value: "matt", label: "Matt", charge: "percent", amount: 1000 },
        { value: "clip", label: "Clip", charge: "per_unit", amount: 7 },
        { value: "rush", label: "Rush", charge: "per_order", amount: 2500 },
      ],
    },
  ],
  pricing: { unit_base_minor: 10, setup_minor: 500, min_order_minor: 0 },
  min_width_mm: 50,
  max_width_mm: 300,
  min_height_mm: 20,
  max_height_mm: 100,
  size_step_mm: 1,
  default_width_mm: 100,
  default_height_mm: 50,
  orientations: ["landscape", "portrait"],
  min_qty: 10,
  max_qty: 1000,
  qty_step: 5,
} as unknown as Product;
const cfg = (o = {}) => ({
  width: 100,
  height: 100,
  materialId: "m1",
  orientation: "landscape" as const,
  quantity: 50,
  options: { finish: "none" },
  ...o,
});

describe("pricing", () => {
  it("prices by product, area, material and quantity", () => {
    // 0.01 m² × 1000 = 10, + base 10 = 20 each; × 50 + 500 setup = 1500; + 20% = 1800
    const p = calculatePrice(product, cfg(), tax);
    expect([p.net_minor, p.tax_minor, p.total_minor, p.discount_minor]).toEqual([1500, 300, 1800, 0]);
    expect(p.unit_total_e4).toBe(360_000);
  });
  it("applies volume discounts at the exact threshold, to the run and not to setup", () => {
    expect(calculatePrice(product, cfg({ quantity: 99 }), tax).discount_bps).toBe(0);
    const p = calculatePrice(product, cfg({ quantity: 100 }), tax);
    expect([p.discount_bps, p.discount_minor, p.net_minor]).toEqual([500, 100, 2400]);
    expect(calculatePrice(product, cfg({ quantity: 500 }), tax).discount_bps).toBe(1500);
    expect(tierFor(product.tiers, 499)?.min_qty).toBe(100);
    expect(p.next_tier?.min_qty).toBe(500);
  });
  it("handles every kind of option charge", () => {
    expect(calculatePrice(product, cfg({ options: { finish: "matt" } }), tax).net_minor).toBe(1600);
    expect(calculatePrice(product, cfg({ options: { finish: "clip" } }), tax).net_minor).toBe(1850);
    expect(calculatePrice(product, cfg({ options: { finish: "rush" } }), tax).net_minor).toBe(4000);
  });
  it("enforces a minimum order", () => {
    const p = calculatePrice(
      { ...product, pricing: { ...product.pricing, min_order_minor: 5000 } },
      cfg(),
      tax,
    );
    expect([p.net_minor, p.min_order_applied]).toEqual([5000, true]);
  });
  it("keeps fractions of a penny per unit and always adds up", () => {
    const tiny = { ...product, pricing: { ...product.pricing, unit_base_minor: 0, setup_minor: 0 } };
    expect(calculatePrice(tiny, cfg({ width: 20, height: 18.5, quantity: 5000 }), tax).net_minor).toBe(1572); // 0.37p × 5000 = 1850, less 15% (277.5, rounded up to 278)
    for (let i = 1; i < 400; i++)
      for (const finish of ["none", "matt", "clip", "rush"]) {
        const p = calculatePrice(
          product,
          cfg({ width: 50 + (i % 250), height: 20 + (i % 80), quantity: i * 7, options: { finish } }),
          { ...tax, tax_rate_bps: 1750 },
        );
        expect(p.lines.reduce((s, l) => s + l.amount_minor, 0)).toBe(p.net_minor);
        expect(p.net_minor + p.tax_minor).toBe(p.total_minor);
        expect(Number.isInteger(p.total_minor)).toBe(true);
      }
  });
  it("rounds half up", () => {
    expect([divRound(5, 10), divRound(4, 10), divRound(15, 10)]).toEqual([1, 0, 2]);
  });
  it("calculates tax from the configured rate", () => {
    expect(calculatePrice(product, cfg(), { tax_label: "GST", tax_rate_bps: 1800 }).tax_minor).toBe(270);
    expect(calculatePrice(product, cfg(), { tax_label: "None", tax_rate_bps: 0 }).tax_minor).toBe(0);
  });
});

describe("configuration rules", () => {
  it("accepts a valid configuration and swaps limits for portrait", () => {
    expect(validateConfig(product, cfg({ height: 50 }))).toEqual({});
    expect(validateConfig(product, cfg({ width: 50, height: 100, orientation: "portrait" }))).toEqual({});
  });
  it.each([
    [{ width: 301 }, "width"],
    [{ height: 5 }, "height"],
    [{ width: 100.5, height: 50 }, "width"],
    [{ quantity: 7, height: 50 }, "quantity"],
    [{ quantity: 12, height: 50 }, "quantity"],
    [{ quantity: NaN, height: 50 }, "quantity"],
    [{ materialId: "zz", height: 50 }, "materialId"],
    [{ options: { finish: "gold" }, height: 50 }, "options.finish"],
    [{ options: { finish: "none", hack: "1" }, height: 50 }, "options.hack"],
    [{ width: 60, height: 90 }, "height"],
  ])("rejects %j", (o, field) => {
    expect(Object.keys(validateConfig(product, cfg(o)))).toContain(field);
  });
  it("survives a round trip through the URL", () => {
    const c = cfg({ height: 50, options: { finish: "matt" } });
    expect(configFromQuery(product, Object.fromEntries(new URLSearchParams(configToQuery(c))))).toEqual(c);
    expect(configFromQuery(product, { w: "abc", m: "nope" })).toEqual(defaultConfig(product));
  });
});

describe("text fitting", () => {
  const rule = { minPt: 10, maxPt: 100, minTracking: 0, maxTracking: 0, shrink: true };
  const box = { w: 60, h: 30 };
  it("uses the maximum size when there is room", () => {
    expect(fitText(anton, "A", box, { ...rule, maxPt: 40 })).toEqual({
      sizePt: 40,
      tracking: 0,
      overflow: false,
    });
  });
  it("shrinks long text until it fits, both ways", () => {
    for (const t of ["Jo", "Christopher", "Bartholomew Montgomery"]) {
      const el = {
        text: t,
        w: box.w,
        h: box.h,
        sizePt: 1,
        tracking: 0,
        lineHeight: 1.1,
        align: "center" as const,
        placeholder: "x",
        fit: rule,
      };
      const l = layoutText(anton, el);
      const nums = [...l.path.matchAll(/-?[\d.]+/g)].map(Number);
      const xs = nums.filter((_, i) => i % 2 === 0);
      const ys = nums.filter((_, i) => i % 2);
      expect(l.overflow).toBe(false);
      expect(Math.max(...xs) - Math.min(...xs)).toBeLessThanOrEqual(box.w + 0.05);
      expect(Math.max(...ys.map(Math.abs))).toBeLessThanOrEqual(box.h / 2 + 0.05);
    }
  });
  it("tightens tracking before it shrinks", () => {
    const loose = fitText(anton, "Christopher", box, rule);
    const tight = fitText(anton, "Christopher", box, { ...rule, minTracking: -40 });
    expect(tight.tracking).toBe(-40);
    expect(tight.sizePt).toBeGreaterThan(loose.sizePt);
  });
  it("opens tracking to fill space, up to the limit", () => {
    const f = fitText(anton, "GO", { w: 80, h: 30 }, { ...rule, maxPt: 30, maxTracking: 150 });
    expect(f).toMatchObject({ sizePt: 30, tracking: 150 });
  });
  it("flags text that cannot fit at the minimum size", () => {
    expect(fitText(anton, "x".repeat(200), box, rule)).toMatchObject({ sizePt: 10, overflow: true });
  });
  it("does not shrink when the rule forbids it", () => {
    expect(fitText(anton, "Christopher", box, { ...rule, shrink: false })).toMatchObject({
      sizePt: 100,
      overflow: true,
    });
  });
  it("reports characters the font cannot draw", () => {
    expect(missingGlyphs(anton, "Zoë नम")).toEqual(["न", "म"]);
    expect(missingGlyphs(anton, "Łukasz")).toEqual([]);
  });
  it("converts points to millimetres", () => {
    expect(72 * PT_TO_MM).toBeCloseTo(25.4);
  });
});

describe("print area", () => {
  const area: Area = { width: 100, height: 60, inset: 5, outline: "rect" };
  const box = (o = {}) => ({ x: 50, y: 30, w: 20, h: 10, rotation: 0, ...o });
  it("knows inside from outside", () => {
    expect(isInside(box(), area)).toBe(true);
    expect(isInside(box({ x: 14 }), area)).toBe(false);
    expect(isInside(box({ x: 15 }), area)).toBe(true);
  });
  it("takes rotation into account", () => {
    expect(isInside(box({ w: 60, h: 10, y: 20 }), area)).toBe(true);
    expect(isInside(box({ w: 60, h: 10, y: 20, rotation: 90 }), area)).toBe(false);
  });
  it("follows shaped outlines, not just the rectangle", () => {
    const c = { x: 12, y: 10, w: 10, h: 8, rotation: 0 };
    expect(isInside(c, area)).toBe(true);
    expect(isInside(c, { ...area, outline: "ellipse" })).toBe(false);
    expect(isInside({ ...c, x: 12, y: 51 }, { ...area, outline: "plate" })).toBe(false);
  });
  it.each(["rect", "rounded", "ellipse", "plate"] as const)(
    "pushes a stray box back inside a %s",
    (outline) => {
      for (const p of [
        [-50, -50],
        [200, 30],
        [50, 300],
        [0, 60],
      ]) {
        const r = clampInto(box({ x: p[0], y: p[1], rotation: 20 }), { ...area, outline });
        expect(r).not.toBeNull();
        expect(isInside(r!, { ...area, outline })).toBe(true);
      }
    },
  );
  it("refuses a box that is simply too big", () => {
    expect(clampInto(box({ w: 95 }), area)).toBeNull();
  });
});

const template: Template = {
  id: "11111111-1111-4111-8111-111111111111",
  product_id: "p",
  name: "T",
  description: "",
  width_mm: 100,
  height_mm: 60,
  bleed_mm: 3,
  safe_mm: 5,
  min_text_pt: 6,
  max_text_pt: 400,
  background: "#FFFFFF",
  is_active: true,
  sort_order: 0,
  artwork: [
    {
      id: "band",
      type: "shape",
      shape: "rect",
      x: 50,
      y: 5,
      w: 106,
      h: 16,
      rotation: 0,
      fill: "#101820",
      stroke: null,
      strokeWidth: 0,
      radius: 0,
      decor: true,
    },
  ],
  placeholders: [
    {
      key: "name",
      label: "Name",
      default_value: "Morgan",
      x_mm: 10,
      y_mm: 20,
      width_mm: 80,
      height_mm: 30,
      font_id: "anton",
      color: "#101820",
      align: "center",
      min_pt: 10,
      max_pt: 90,
      min_tracking: 0,
      max_tracking: 0,
      shrink_to_fit: true,
      required: true,
      sort_order: 0,
    },
  ],
};
const limits = { safe: 5, outline: "rect" as const, minTextPt: 6, maxTextPt: 400 };
const check = (d: ArtworkDoc) => validateDoc(d, limits, fonts, template, () => null).map((i) => i.code);
describe("artwork validation", () => {
  const doc = docFromTemplate(template, 100, 60);
  const edit = (p: object, id = "ph-name") =>
    ({ ...doc, elements: doc.elements.map((e) => (e.id === id ? { ...e, ...p } : e)) }) as ArtworkDoc;
  it("passes an untouched template, including art that runs into the bleed", () => {
    expect(check(doc)).toEqual([]);
  });
  it("blocks elements outside the print area", () => {
    expect(check(edit({ x: 95 }))).toContain("OUTSIDE_PRINT_AREA");
  });
  it("does not let a customer element pose as template art to escape the print area", () => {
    expect(check(edit({ decor: true, x: 95 }))).toContain("DECOR_TAMPERED");
    expect(check(edit({ w: 300 }, "band"))).toContain("DECOR_TAMPERED");
  });
  it("blocks empty, unprintable and overflowing text", () => {
    expect(check(edit({ text: " " }))).toContain("TEXT_EMPTY");
    expect(check(edit({ text: "नम" }))).toContain("GLYPH_MISSING");
    expect(check(edit({ text: "x".repeat(300) }))).toContain("TEXT_OVERFLOW");
  });
  it("blocks free text whose claimed size is not its real size", () => {
    const t: TextElement = {
      id: "t",
      type: "text",
      text: "Hello",
      x: 50,
      y: 30,
      w: 1,
      h: 1,
      rotation: 0,
      fontId: "anton",
      sizePt: 200,
      color: "#101820",
      align: "center",
      tracking: 0,
      lineHeight: 1.1,
    };
    expect(check({ ...doc, elements: [...doc.elements, t] })).toContain("BOX_MISMATCH");
  });
  it("refits to a new size, keeps the wording and stays valid", () => {
    const r = refitDoc(edit({ text: "Priya" }), 200, 90, template);
    expect(validateDoc(r, limits, fonts, template, () => null)).toEqual([]);
    expect(r.elements.find((e) => e.id === "ph-name")).toMatchObject({ text: "Priya", w: 160 });
    expect(bounds(r.elements[0]).x2).toBeCloseTo(206);
  });
});

describe("uploads", () => {
  it("goes by content, not by name", () => {
    expect(sniff(Buffer.from("%PDF-1.7 ..."))).toBe("pdf");
    expect(sniff(Buffer.from("%!PS-Adobe-3.0"))).toBe("ps");
    expect(sniff(Buffer.from('<?xml version="1.0"?><svg xmlns="x">'))).toBe("svg");
    expect(sniff(Buffer.from([0x4d, 0x5a, 0, 0, 1, 2]))).toBe("unknown");
  });
  it("refuses active or external SVG", () => {
    for (const s of [
      "<svg><script>1</script></svg>",
      '<svg onload="x()"/>',
      '<svg><image href="https://evil.test/a.png"/></svg>',
      "<svg><foreignObject/></svg>",
      '<!DOCTYPE svg [<!ENTITY a "b">]><svg/>',
      '<svg><rect fill="url(https://evil.test/x)"/></svg>',
    ])
      expect(svgProblem(s), s).toBeTruthy();
    expect(
      svgProblem(
        '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><use xlink:href="#a"/><rect fill="url(#g)" style="fill:url(&quot;#g&quot;)"/></svg>',
      ),
    ).toBeNull();
  });
  it("places finished artwork on the bleed, the trim, or fitted", () => {
    const s = { width: 100, height: 60, bleed: 3 };
    expect(placeUpload({ width_mm: 106, height_mm: 66, width_px: null, height_px: null }, s).fit).toBe(
      "bleed",
    );
    expect(placeUpload({ width_mm: null, height_mm: null, width_px: 1000, height_px: 600 }, s).fit).toBe(
      "trim",
    );
    expect(placeUpload({ width_mm: 50, height_mm: 50, width_px: null, height_px: null }, s)).toMatchObject({
      fit: "contain",
      w: 60,
      h: 60,
    });
  });
});

describe("small safety nets", () => {
  it("names output files predictably", () => {
    const d = new Date("2026-12-30T10:00:00Z");
    expect(outputName("ORD-1001", "Labels", d, "Print", "pdf")).toBe("ORD-1001_Labels_2026-12-30_Print.pdf");
    expect(outputName("ORD-1", "RaceNumbers", d, "Row0001-../../Zoë & co", "pdf")).toBe(
      "ORD-1_RaceNumbers_2026-12-30_Row0001-..-..-Zoe-co.pdf",
    );
  });
  it("only redirects within the site", () => {
    expect(safeNext("/basket?x=1")).toBe("/basket?x=1");
    for (const b of ["//evil.test", "https://evil.test", "/\\evil.test", "javascript:1", null])
      expect(safeNext(b)).toBe("/account");
  });
  it("sanitises report ranges", () => {
    expect(readRange("2026-02-10", "2026-02-01")).toEqual({ from: "2026-02-01", to: "2026-02-10" });
    expect(readRange("x", "y", new Date("2026-01-31"))).toEqual({ from: "2026-01-02", to: "2026-01-31" });
  });
});
