"use client";

import Link from "next/link";
import { useState } from "react";
import { docToSvg } from "@/lib/artwork/svg";
import { layoutText } from "@/lib/artwork/text";
import type { ArtworkDoc } from "@/lib/artwork/types";
import type { Outline } from "@/lib/types";
import { cn } from "@/lib/utils";
import { getFont, loadFont } from "../studio/fonts";
import { buttonStyles } from "../ui/button";
import { Input } from "../ui/field";

/** One product the visitor can try on the homepage. `svg` is drawn on the server so it shows at once. */
export interface LivePieceItem {
  slug: string;
  tab: string;
  doc: ArtworkDoc;
  outline: Outline;
  svg: string;
  /** which placeholders can be typed into */
  fields: { key: string; label: string }[];
  /** ready-made price line, such as "5 from £24.00" */
  price: string;
}

/** Turns SVG markup into an image address. */
const toSrc = (svg: string) => `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;

/** Returns a copy of the artwork with new text in the given placeholders. */
const withText = (doc: ArtworkDoc, text: Record<string, string>): ArtworkDoc => ({
  ...doc,
  elements: doc.elements.map((e) =>
    e.type === "text" && e.placeholder && text[e.placeholder] !== undefined
      ? { ...e, text: text[e.placeholder] }
      : e,
  ),
});

/** Homepage section: type a name or number and watch the real print engine set it on the product. */
export function LivePiece({ items }: { items: LivePieceItem[] }) {
  /** index of the product tab that is open */
  const [active, setActive] = useState(0);
  /** what the visitor has typed, per product and placeholder */
  const [typed, setTyped] = useState<Record<string, Record<string, string>>>({});
  /** redrawn artwork, per product; until then the server's drawing is used */
  const [drawn, setDrawn] = useState<Record<string, string>>({});
  /** true when the text is too long or uses characters the font does not have */
  const [problem, setProblem] = useState(false);

  const item = items[active];
  const text = typed[item.slug] ?? {};
  /** Text to show in a field: what was typed, or the starting text. */
  const valueOf = (key: string) => {
    if (text[key] !== undefined) return text[key];
    const el = item.doc.elements.find((e) => e.type === "text" && e.placeholder === key);
    return el?.type === "text" ? el.text : "";
  };

  /** Stores the new text and redraws. Fonts are only downloaded the first time someone types. */
  async function change(key: string, value: string) {
    const next = { ...text, [key]: value };
    setTyped((t) => ({ ...t, [item.slug]: next }));
    const doc = withText(item.doc, next);
    try {
      await Promise.all(doc.elements.map((e) => e.type === "text" && loadFont(e.fontId)));
      const bad = doc.elements.some((e) => {
        if (e.type !== "text" || !e.placeholder) return false;
        const fit = layoutText(getFont(e.fontId)!, e);
        return fit.overflow || fit.missing.length > 0;
      });
      setProblem(bad);
      if (bad) return;
      const svg = docToSvg(doc, {
        bleed: 0,
        outline: item.outline,
        trimmed: true,
        fonts: getFont,
        image: () => null,
        widthPx: 1000,
      });
      setDrawn((d) => ({ ...d, [item.slug]: svg }));
    } catch {
      // The starting artwork stays on screen if a font cannot be downloaded.
    }
  }

  const query = Object.entries(text)
    .filter(([, v]) => v.trim())
    .map(([k, v]) => `&t_${k}=${encodeURIComponent(v)}`)
    .join("");

  return (
    <div className="grid bg-ink text-warm lg:grid-cols-[1fr_1.35fr]">
      <div className="flex flex-col justify-center gap-5 px-5 py-9 sm:px-8 lg:gap-6 lg:py-16 lg:pl-[max(3rem,calc((100vw-100rem)/2+3rem))] lg:pr-16">
        <div>
          <h2 className="text-3xl font-medium sm:text-4xl lg:text-5xl">Put your name on it</h2>
          <p className="mt-3 max-w-lg text-warm/80">
            Type below and watch it being set for print. Take it into the studio when you like what you see.
          </p>
        </div>
        <div role="group" aria-label="Choose a product to try" className="flex flex-wrap gap-2">
          {items.map((i, n) => (
            <button
              key={i.slug}
              type="button"
              aria-pressed={n === active}
              onClick={() => {
                setActive(n);
                setProblem(false);
              }}
              className={cn(
                "h-10 rounded-sm border px-4 transition-colors",
                n === active ? "border-warm bg-warm text-ink" : "border-warm/30 text-warm hover:border-warm",
              )}
            >
              {i.tab}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-3">
          {item.fields.map((f) => (
            <label key={item.slug + f.key} className="block">
              <span className="mb-2 block text-warm/80">{f.label}</span>
              <Input
                className="h-12 text-lg"
                value={valueOf(f.key)}
                maxLength={40}
                onChange={(e) => change(f.key, e.target.value)}
              />
            </label>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          <Link href={`/studio?product=${item.slug}${query}`} className={buttonStyles()}>
            Keep designing
          </Link>
          <p className="num max-w-xs flex-1 basis-56 text-[0.9375rem] text-warm/75" aria-live="polite">
            {problem
              ? "That is more than this piece can hold. Try something shorter, in Latin letters."
              : `${item.price} including tax. Text is fitted to the print area as you type.`}
          </p>
        </div>
      </div>
      <div className="grid place-items-center bg-warm-2 p-6 max-lg:order-first sm:p-12 lg:p-14">
        <div className="thumb h-[clamp(14rem,30vw,32rem)] w-full">
          {/* key restarts the short entrance animation when the product changes */}
          <img
            key={item.slug}
            src={toSrc(drawn[item.slug] ?? item.svg)}
            alt={`${item.tab} with your text on it`}
            className="price-tick max-h-full max-w-full drop-shadow-[0_24px_32px_rgb(16_24_32/0.38)]"
          />
        </div>
      </div>
    </div>
  );
}
