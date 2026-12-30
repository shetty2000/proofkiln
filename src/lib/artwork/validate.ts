/** One validator for the editor's live warnings and the server's hard stop. */
import type { Font } from "opentype.js";
import type { Outline } from "../types";
import { docFromTemplate, isInside, type Area } from "./geometry";
import { layoutText } from "./text";
import type { ArtElement, ArtworkDoc, Template } from "./types";

/** One problem found in a design. */
export interface Issue {
  elementId: string | null;
  level: "error" | "warning";
  code: string;
  message: string;
}
/** Print-area and text limits to check against. */
export interface Limits {
  safe: number;
  outline: Outline;
  minTextPt: number;
  maxTextPt: number;
}
/** What is known about a placed picture. */
export interface ImageInfo {
  width_px: number | null;
  height_px: number | null;
  vector: boolean;
}

/** Text size limits used when there is no template. */
export const DEFAULT_TEXT_LIMITS = { minTextPt: 5, maxTextPt: 2000 };

/** How an element is named in messages. */
const name = (e: ArtElement) =>
  e.type === "text" ? (e.label ?? `"${e.text.slice(0, 20)}"`) : e.type === "image" ? e.name : "Shape";

/** Checks a design and returns everything that is wrong with it. */
export function validateDoc(
  doc: ArtworkDoc,
  limits: Limits,
  fonts: (id: string) => Font | null,
  template: Template | null,
  images: (id: string) => ImageInfo | null,
): Issue[] {
  const out: Issue[] = [];
  const area: Area = { width: doc.width, height: doc.height, inset: limits.safe, outline: limits.outline };
  const reference = template
    ? new Map(
        docFromTemplate(template, doc.width, doc.height)
          .elements.filter((e) => e.decor)
          .map((e) => [e.id, JSON.stringify(e, Object.keys(e).sort())]),
      )
    : new Map<string, string>();
  /** Records a problem. */
  const add = (e: ArtElement | null, level: Issue["level"], code: string, message: string) =>
    out.push({ elementId: e?.id ?? null, level, code, message });
  const ids = new Set<string>();

  if (!doc.elements.some((e) => !e.decor))
    add(null, "error", "EMPTY", "Add some text or an image before continuing");
  for (const e of doc.elements) {
    if (ids.has(e.id)) add(e, "error", "DUPLICATE_ID", "Two elements share an id");
    ids.add(e.id);
    if (e.decor) {
      // Template artwork may enter the bleed, so it has to be the template's, untouched.
      if (reference.get(e.id) !== JSON.stringify(e, Object.keys(e).sort()))
        add(e, "error", "DECOR_TAMPERED", "Template artwork cannot be changed");
      continue;
    }
    if (!isInside(e, area)) add(e, "error", "OUTSIDE_PRINT_AREA", `${name(e)} is outside the print area`);
    if (e.type === "text") {
      const font = fonts(e.fontId);
      if (!font) {
        add(e, "error", "FONT_MISSING", `${name(e)} uses a font that is not available`);
        continue;
      }
      if (!e.text.trim()) {
        if (e.required || !e.placeholder) add(e, "error", "TEXT_EMPTY", `${name(e)} is empty`);
        continue;
      }
      const l = layoutText(font, e);
      if (l.missing.length)
        add(e, "error", "GLYPH_MISSING", `${name(e)}: this font has no character for ${l.missing.join(" ")}`);
      if (l.overflow)
        add(e, "error", "TEXT_OVERFLOW", `${name(e)} is too long to fit, even at the smallest size`);
      if (!e.placeholder) {
        if (Math.abs(l.width - e.w) > 0.5 || Math.abs(l.height - e.h) > 0.5)
          add(e, "error", "BOX_MISMATCH", `${name(e)} has a size that does not match its text`);
        if (l.sizePt < limits.minTextPt)
          add(e, "error", "TEXT_TOO_SMALL", `${name(e)} is below the ${limits.minTextPt} pt minimum`);
        if (l.sizePt > limits.maxTextPt)
          add(e, "error", "TEXT_TOO_LARGE", `${name(e)} is above the ${limits.maxTextPt} pt maximum`);
      }
    }
    if (e.type === "image") {
      const info = images(e.fileId);
      if (!info) add(e, "error", "IMAGE_MISSING", `${name(e)} could not be found in your uploads`);
      else if (!info.vector && info.width_px) {
        const dpi = info.width_px / (e.w / 25.4);
        if (dpi < 150)
          add(
            e,
            "warning",
            "LOW_RESOLUTION",
            `${name(e)} will print at about ${Math.round(dpi)} dpi. 300 is sharp, below 150 looks soft`,
          );
      }
    }
  }
  return out;
}
