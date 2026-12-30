/** Artwork document → SVG. Used for proofs, previews and as the source of the print PNG. */
import type { Font } from "opentype.js";
import type { Outline } from "../types";
import { outlinePath } from "./geometry";
import { layoutText } from "./text";
import type { ArtworkDoc } from "./types";

/** How the document should be drawn. */
export interface SvgOptions {
  bleed: number;
  outline: Outline;
  fonts: (id: string) => Font | null;
  /** data URI for an uploaded image */
  image: (id: string) => string | null;
  /** clip to the cut contour (what the customer will hold) instead of showing the bleed */
  trimmed?: boolean;
  widthPx?: number;
  overlay?: string;
}
/** Makes text safe to place inside SVG. */
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** Draws an artwork document as SVG. */
export function docToSvg(doc: ArtworkDoc, o: SvgOptions): string {
  const b = o.trimmed ? 0 : o.bleed;
  const W = doc.width + 2 * b;
  const H = doc.height + 2 * b;
  const px = o.widthPx ? ` width="${o.widthPx}" height="${Math.round((o.widthPx * H) / W)}"` : "";
  const body = doc.elements
    .map((e) => {
      const tf = `translate(${e.x} ${e.y}) rotate(${e.rotation})`;
      if (e.type === "text") {
        const f = o.fonts(e.fontId);
        if (!f) throw new Error(`Font ${e.fontId} is not available`);
        return e.text.trim()
          ? `<path transform="${tf}" fill="${e.color}" d="${layoutText(f, e).path}"/>`
          : "";
      }
      if (e.type === "image") {
        const src = o.image(e.fileId);
        if (!src) throw new Error(`Image ${e.fileId} is not available`);
        return `<image transform="${tf}" x="${-e.w / 2}" y="${-e.h / 2}" width="${e.w}" height="${e.h}" preserveAspectRatio="none" href="${esc(src)}"/>`;
      }
      const st = `fill="${e.fill ?? "none"}"${e.stroke ? ` stroke="${e.stroke}" stroke-width="${e.strokeWidth}"` : ""}`;
      return e.shape === "ellipse"
        ? `<ellipse transform="${tf}" rx="${e.w / 2}" ry="${e.h / 2}" ${st}/>`
        : `<rect transform="${tf}" x="${-e.w / 2}" y="${-e.h / 2}" width="${e.w}" height="${e.h}" rx="${e.radius}" ${st}/>`;
    })
    .join("");
  const clip = o.trimmed
    ? outlinePath(o.outline, doc.width, doc.height)
    : outlinePath("rect", doc.width, doc.height, b);
  return `<svg xmlns="http://www.w3.org/2000/svg"${px} viewBox="${-b} ${-b} ${W} ${H}"><defs><clipPath id="c"><path d="${clip}"/></clipPath></defs><g clip-path="url(#c)"><rect x="${-b}" y="${-b}" width="${W}" height="${H}" fill="${doc.background}"/>${body}</g>${o.overlay ?? ""}</svg>`;
}
