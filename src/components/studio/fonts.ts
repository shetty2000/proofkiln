"use client";
import { parse, type Font } from "opentype.js";
import { fontFile } from "@/lib/fonts";
/** Fonts already loaded, by id. */
const cache = new Map<string, Font>();
/** Fonts still downloading, so the same file is not fetched twice. */
const pending = new Map<string, Promise<Font>>();
/** Returns a font if it is loaded, otherwise null. */
export const getFont = (id: string) => cache.get(id) ?? null;
/** Loads the same TTF the print engine uses. */
export function loadFont(id: string): Promise<Font> {
  const hit = cache.get(id);
  if (hit) return Promise.resolve(hit);
  let p = pending.get(id);
  if (!p) {
    p = fetch(`/fonts/${fontFile(id)}`)
      .then((r) => {
        if (!r.ok) throw new Error("font");
        return r.arrayBuffer();
      })
      .then((b) => {
        const f = parse(b);
        cache.set(id, f);
        return f;
      })
      .finally(() => pending.delete(id));
    pending.set(id, p);
  }
  return p;
}
/** Pictures already loaded, by upload id. */
const images = new Map<string, HTMLImageElement>();
/** Returns a picture if it is loaded, otherwise null. */
export const getImage = (id: string) => images.get(id) ?? null;
/** Downloads a picture placed in the design. */
export function loadImage(id: string): Promise<HTMLImageElement> {
  const hit = images.get(id);
  if (hit) return Promise.resolve(hit);
  return new Promise((ok, no) => {
    const i = new Image();
    i.onload = () => {
      images.set(id, i);
      ok(i);
    };
    i.onerror = () => no(new Error("image"));
    i.src = `/api/uploads/${id}/preview`;
  });
}
