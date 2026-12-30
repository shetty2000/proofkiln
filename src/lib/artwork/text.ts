/**
 * Text layout. Text becomes glyph outlines here and nowhere else, so what the customer
 * drags around on screen is the same path that lands in the PDF. Runs in browser and Node.
 */
import type { Font, Glyph } from "opentype.js";
import type { FitRule, TextElement } from "./types";

/** One point in millimetres. */
export const PT_TO_MM = 25.4 / 72;

/** Result of setting a piece of text. */
export interface TextLayout {
  /** SVG path data in mm, origin at the element's centre */
  path: string;
  width: number;
  height: number;
  sizePt: number;
  tracking: number;
  /** the text cannot fit even at the smallest permitted size */
  overflow: boolean;
  /** characters the chosen font cannot draw */
  missing: string[];
}

/** Measured text before it is fitted. */
interface Run {
  path: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  blockH: number;
}

/** Rounds to a thousandth of a millimetre. */
const r3 = (n: number) => Math.round(n * 1000) / 1000;

/** Characters in the text that the font cannot draw. */
export function missingGlyphs(font: Font, text: string): string[] {
  const out = new Set<string>();
  for (const ch of text) if (!/\s/.test(ch) && font.charToGlyphIndex(ch) === 0) out.add(ch);
  return [...out];
}

/** Height of a capital letter, as a share of the font size. */
function capHeight(font: Font): number {
  const b = font.charToGlyph("H").getPath(0, 0, 1000).getBoundingBox();
  return (b.y2 - b.y1) / 1000 || 0.7;
}

/** Lays lines out around x = 0 (per alignment) with the cap-height block centred on y = 0. */
function layoutRun(
  font: Font,
  text: string,
  sizeMm: number,
  tracking: number,
  lineHeight: number,
  align: TextElement["align"],
  boxW: number,
  emit: boolean,
): Run {
  const lines = text.split("\n");
  const scale = sizeMm / font.unitsPerEm;
  const track = (tracking / 1000) * sizeMm;
  const cap = capHeight(font) * sizeMm;
  const blockH = cap + (lines.length - 1) * lineHeight * sizeMm;
  let x1 = Infinity;
  let y1 = Infinity;
  let x2 = -Infinity;
  let y2 = -Infinity;
  const out: string[] = [];
  lines.forEach((line, li) => {
    const glyphs = font.stringToGlyphs(line);
    let adv = 0;
    const xs = glyphs.map((g: Glyph, i) => {
      const at = adv;
      adv += (g.advanceWidth ?? 0) * scale;
      if (i < glyphs.length - 1) adv += font.getKerningValue(g, glyphs[i + 1]) * scale + track;
      return at;
    });
    const start = align === "left" ? -boxW / 2 : align === "right" ? boxW / 2 - adv : -adv / 2;
    const y = -blockH / 2 + cap + li * lineHeight * sizeMm;
    glyphs.forEach((g, i) => {
      const p = g.getPath(start + xs[i], y, sizeMm);
      if (!p.commands.length) return;
      const b = p.getBoundingBox();
      x1 = Math.min(x1, b.x1);
      y1 = Math.min(y1, b.y1);
      x2 = Math.max(x2, b.x2);
      y2 = Math.max(y2, b.y2);
      if (emit)
        for (const c of p.commands)
          out.push(
            c.type === "Z"
              ? "Z"
              : c.type === "Q"
                ? `Q${r3(c.x1)} ${r3(c.y1)} ${r3(c.x)} ${r3(c.y)}`
                : c.type === "C"
                  ? `C${r3(c.x1)} ${r3(c.y1)} ${r3(c.x2)} ${r3(c.y2)} ${r3(c.x)} ${r3(c.y)}`
                  : `${c.type}${r3(c.x)} ${r3(c.y)}`,
          );
    });
  });
  if (x1 === Infinity) {
    x1 = x2 = 0;
    y1 = -cap / 2;
    y2 = cap / 2;
  }
  return { path: out.join(""), x1, y1, x2, y2, blockH };
}

/**
 * Per-placeholder fitting, in the order a sign-writer would do it:
 *   1. set at the maximum size
 *   2. too wide? tighten the tracking, down to the rule's minimum
 *   3. still too wide or too tall? shrink, down to the minimum size
 *   4. room to spare? open the tracking up, to the rule's maximum
 * If step 3 bottoms out the result is flagged as overflow and must not be printed.
 */
export function fitText(
  font: Font,
  text: string,
  box: { w: number; h: number },
  rule: FitRule,
  lineHeight = 1.1,
  align: TextElement["align"] = "center",
) {
  /** Keeps letter spacing within the rule's limits. */
  const clampT = (t: number) => Math.min(rule.maxTracking, Math.max(rule.minTracking, t));
  const t0 = clampT(0);
  /** Measures the text at a given letter spacing, per millimetre of size. */
  const probe = (t: number) => {
    const r = layoutRun(font, text, 100, t, lineHeight, "center", 0, false);
    return { w: (r.x2 - r.x1) / 100, h: (2 * Math.max(-r.y1, r.y2)) / 100 };
  };
  const longest = Math.max(1, ...text.split("\n").map((l) => [...l].length));
  const max = rule.maxPt * PT_TO_MM;
  const at0 = probe(t0);
  let tracking = t0;
  if (at0.w * max > box.w && rule.minTracking < t0 && longest > 1) {
    tracking = Math.floor(clampT(t0 - ((at0.w * max - box.w) / max / (longest - 1)) * 1000));
  } else if (at0.w * max < box.w && at0.h * max <= box.h && rule.maxTracking > t0 && longest > 1) {
    tracking = Math.floor(clampT(t0 + ((box.w - at0.w * max) / max / (longest - 1)) * 1000));
  }
  const m = probe(tracking);
  const fits = Math.min(max, m.w > 0 ? box.w / m.w : max, m.h > 0 ? box.h / m.h : max);
  let sizePt = rule.shrink ? Math.floor((fits / PT_TO_MM) * 10 + 1e-6) / 10 : rule.maxPt;
  let overflow = !rule.shrink && fits < max - 1e-6;
  if (sizePt < rule.minPt) {
    sizePt = rule.minPt;
    overflow = true;
  }
  void align;
  return { sizePt, tracking, overflow };
}

/** Sets a text element and returns its outline. */
export function layoutText(
  font: Font,
  el: Pick<
    TextElement,
    "text" | "sizePt" | "tracking" | "lineHeight" | "align" | "fit" | "placeholder" | "w" | "h"
  >,
): TextLayout {
  const missing = missingGlyphs(font, el.text);
  if (el.placeholder && el.fit) {
    const f = fitText(font, el.text, el, el.fit, el.lineHeight, el.align);
    const run = layoutRun(
      font,
      el.text,
      f.sizePt * PT_TO_MM,
      f.tracking,
      el.lineHeight,
      el.align,
      el.w,
      true,
    );
    return { path: run.path, width: el.w, height: el.h, ...f, missing };
  }
  // Free text: the box is the ink itself, centred on the element.
  const size = el.sizePt * PT_TO_MM;
  const probe = layoutRun(font, el.text, size, el.tracking, el.lineHeight, el.align, 0, false);
  const run = layoutRun(font, el.text, size, el.tracking, el.lineHeight, el.align, 0, true);
  const cx = (probe.x1 + probe.x2) / 2;
  const cy = (probe.y1 + probe.y2) / 2;
  return {
    path: translatePath(run.path, -cx, -cy),
    width: Math.max(0.1, r3(probe.x2 - probe.x1)),
    height: Math.max(0.1, r3(probe.y2 - probe.y1)),
    sizePt: el.sizePt,
    tracking: el.tracking,
    overflow: false,
    missing,
  };
}

/** Moves an SVG path by the given distance. */
function translatePath(d: string, dx: number, dy: number): string {
  return d.replace(
    /([MLQC])([^MLQCZ]+)/g,
    (_, c: string, nums: string) =>
      c +
      nums
        .trim()
        .split(/\s+/)
        .map((n, i) => r3(Number(n) + (i % 2 ? dy : dx)))
        .join(" "),
  );
}
