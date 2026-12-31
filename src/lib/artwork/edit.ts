/** Changes a customer makes to an element, with the print area and text limits applied. */
import type { Font } from "opentype.js";
import { bringInside, clampInto, type Area } from "./geometry";
import { layoutText, PT_TO_MM } from "./text";
import type { ArtElement, TextElement } from "./types";

/** Smallest and largest text size allowed. */
export interface TextLimits {
  minTextPt: number;
  maxTextPt: number;
}
/** Rounds to one decimal place. */
const r1 = (n: number) => Math.round(n * 10) / 10;

/** The size the text is really drawn at. Fitted text can be smaller than the size that was asked for. */
export function shownSize(e: TextElement, font: Font | null): number {
  return e.placeholder && e.fit && font && e.text.trim() ? layoutText(font, e).sizePt : e.sizePt;
}

/** Re-measures an element and brings it inside the print area, making it smaller only if it has to. */
export function settle(e: ArtElement, area: Area, font: Font | null, limits: TextLimits): ArtElement {
  if (e.type !== "text" || e.placeholder) return bringInside(e, area);
  if (!font) return e;
  let size = Math.min(limits.maxTextPt, Math.max(limits.minTextPt, e.sizePt));
  for (;;) {
    const l = layoutText(font, { ...e, sizePt: size });
    const sized = { ...e, sizePt: size, w: l.width, h: l.height };
    const n = clampInto(sized, area);
    if (n || size <= limits.minTextPt) return n ?? sized;
    size = Math.max(limits.minTextPt, r1(size * 0.95));
  }
}

/**
 * Sets the size of a piece of text. Text in a template box takes its box with it: the box grows when
 * the text needs more room, up to what the print area allows.
 */
export function setTextSize(
  e: TextElement,
  pt: number,
  area: Area,
  font: Font | null,
  limits: TextLimits,
): TextElement {
  const want = Math.min(limits.maxTextPt, Math.max(limits.minTextPt, r1(pt)));
  if (!e.placeholder || !e.fit || !font || !e.text.trim())
    return settle({ ...e, sizePt: want }, area, font, limits) as TextElement;
  const fit = { ...e.fit, maxPt: want, minPt: Math.min(e.fit.minPt, want) };
  // Measured without the box, at normal spacing, to find how much room this size needs.
  const tracking = Math.min(fit.maxTracking, Math.max(fit.minTracking, 0));
  const free = layoutText(font, { ...e, placeholder: undefined, fit: undefined, sizePt: want, tracking });
  const w = Math.max(e.w, free.width * 1.02);
  const h = Math.max(e.h, free.height * 1.12, want * PT_TO_MM * 0.8);
  // The edge that the text is aligned to stays where it is.
  const side = e.align === "left" ? 1 : e.align === "right" ? -1 : 0;
  const grown = { ...e, fit, sizePt: want, w, h, x: e.x + (side * (w - e.w)) / 2 };
  const n = settle(grown, area, font, limits) as TextElement;
  // Keep whichever box lets the text come out larger; growing is no use if the shape then squeezes it.
  const kept = { ...e, fit, sizePt: want };
  return layoutText(font, n).sizePt >= layoutText(font, kept).sizePt ? n : kept;
}
