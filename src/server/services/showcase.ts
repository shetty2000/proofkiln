import "server-only";
import type { LivePieceItem } from "@/components/site/live-piece";
import type { BibRow } from "@/components/site/list-to-bibs";
import { docFromTemplate } from "@/lib/artwork/geometry";
import { docToSvg } from "@/lib/artwork/svg";
import type { ArtworkDoc } from "@/lib/artwork/types";
import { defaultConfig, outlineFor } from "@/lib/config-rules";
import { fromPrice } from "@/lib/from-price";
import type { Product, PublicSettings } from "@/lib/types";
import { listTemplates } from "./catalogue";
import { applyRow } from "./csv";
import { loadFonts } from "./render";

/** Products offered in the homepage hero, with the two placeholders a visitor can type into. */
const TRY = [
  { slug: "race-bibs", tab: "Race bib", keys: ["number", "name"] },
  { slug: "custom-labels", tab: "Bottle label", keys: ["brand", "product"] },
  { slug: "mtb-handlebar-boards", tab: "Number board", keys: ["number", "name"] },
  { slug: "laser-cut-signs", tab: "Timber sign", keys: ["name", "line"] },
];

/** Entry list shown in the "one list" section. */
const ENTRIES = [
  ["101", "Amara"],
  ["102", "Jonas"],
  ["103", "Priya"],
  ["104", "Mateo"],
  ["105", "Ines"],
  ["106", "Bartholomew"],
];

/** Draws a document at its cut size, exactly as the studio preview does. */
async function draw(doc: ArtworkDoc, product: Product, widthPx: number): Promise<string> {
  const outline = outlineFor(product, defaultConfig(product));
  return docToSvg(doc, {
    bleed: 0,
    outline,
    trimmed: true,
    fonts: await loadFonts(),
    image: () => null,
    widthPx,
  });
}

/** Builds the hero items. Products that were archived or have no template are left out. */
export async function heroPieces(products: Product[], settings: PublicSettings): Promise<LivePieceItem[]> {
  const out: LivePieceItem[] = [];
  for (const t of TRY) {
    const product = products.find((p) => p.slug === t.slug);
    const template = product && (await listTemplates(product.id))[0];
    if (!product || !template) continue;
    const config = defaultConfig(product);
    const doc = docFromTemplate(template, config.width, config.height, {
      inset: product.safe_mm,
      outline: outlineFor(product, config),
    });
    const fields = t.keys.flatMap((key) => {
      const p = template.placeholders.find((x) => x.key === key);
      return p ? [{ key, label: p.label }] : [];
    });
    if (!fields.length) continue;
    out.push({
      slug: product.slug,
      tab: t.tab,
      doc,
      outline: outlineFor(product, config),
      svg: await draw(doc, product, 1000),
      fields,
      price: fromPrice(product, settings),
    });
  }
  return out;
}

/** Runs a short entry list through the same row merge that production uses. */
export async function bibRows(products: Product[]): Promise<BibRow[]> {
  const product = products.find((p) => p.slug === "race-bibs");
  const template = product && (await listTemplates(product.id))[0];
  if (!product || !template) return [];
  const doc = docFromTemplate(template, product.default_width_mm, product.default_height_mm);
  return Promise.all(
    ENTRIES.map(async ([number, name]) => ({
      number,
      name,
      svg: await draw(applyRow(doc, { number: "n", name: "p" }, { n: number, p: name }), product, 520),
    })),
  );
}
