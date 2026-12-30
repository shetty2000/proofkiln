/** Validates a product configuration against the product's own parameters. */
import type { Orientation, Outline, PrintSpec, Product, ProductConfig } from "./types";

/** Error message per field. */
export type FieldErrors = Record<string, string>;

/** Formats a size without needless decimals. */
const fmt = (n: number) => String(Math.round(n * 10) / 10);

/** Limits are stored for the landscape reading; portrait swaps the axes. */
export function sizeLimits(p: Product, orientation: Orientation) {
  const l = { minW: p.min_width_mm, maxW: p.max_width_mm, minH: p.min_height_mm, maxH: p.max_height_mm };
  return orientation === "portrait" && p.orientations.length > 1
    ? { minW: l.minH, maxW: l.maxH, minH: l.minW, maxH: l.maxW }
    : l;
}

/** Whether a value is a multiple of the step. */
const onStep = (v: number, step: number) => Math.abs(v / step - Math.round(v / step)) < 1e-6;

/** Checks a configuration; an empty result means it is valid. */
export function validateConfig(p: Product, c: ProductConfig): FieldErrors {
  const e: FieldErrors = {};
  if (!p.orientations.includes(c.orientation)) e.orientation = "This orientation is not available";
  const lim = sizeLimits(p, c.orientation);
  if (!Number.isFinite(c.width) || c.width < lim.minW || c.width > lim.maxW)
    e.width = `Width must be ${fmt(lim.minW)} to ${fmt(lim.maxW)} mm`;
  else if (!onStep(c.width, p.size_step_mm)) e.width = `Width goes up in steps of ${fmt(p.size_step_mm)} mm`;
  if (!Number.isFinite(c.height) || c.height < lim.minH || c.height > lim.maxH)
    e.height = `Height must be ${fmt(lim.minH)} to ${fmt(lim.maxH)} mm`;
  else if (!onStep(c.height, p.size_step_mm))
    e.height = `Height goes up in steps of ${fmt(p.size_step_mm)} mm`;
  if (!e.width && !e.height && p.orientations.length > 1) {
    if (c.orientation === "landscape" && c.width < c.height)
      e.height = "Landscape needs width to be at least the height";
    if (c.orientation === "portrait" && c.height < c.width)
      e.width = "Portrait needs height to be at least the width";
  }
  if (!Number.isInteger(c.quantity) || c.quantity < p.min_qty || c.quantity > p.max_qty)
    e.quantity = `Quantity must be ${p.min_qty.toLocaleString("en")} to ${p.max_qty.toLocaleString("en")}`;
  else if (c.quantity % p.qty_step !== 0) e.quantity = `Quantity goes up in steps of ${p.qty_step}`;
  if (!p.materials.some((m) => m.id === c.materialId)) e.materialId = "Choose a material";
  for (const o of p.options)
    if (!o.choices.some((x) => x.value === c.options[o.key]))
      e[`options.${o.key}`] = `Choose ${o.label.toLowerCase()}`;
  for (const k of Object.keys(c.options))
    if (!p.options.some((o) => o.key === k)) e[`options.${k}`] = "This option is not available";
  return e;
}

/** The configuration a product page starts with. */
export function defaultConfig(p: Product): ProductConfig {
  return {
    width: p.default_width_mm,
    height: p.default_height_mm,
    materialId: p.materials[0]?.id ?? "",
    orientation:
      p.orientations.length > 1
        ? p.default_width_mm >= p.default_height_mm
          ? "landscape"
          : "portrait"
        : p.orientations[0],
    quantity: p.min_qty,
    options: Object.fromEntries(p.options.map((o) => [o.key, o.default_value])),
  };
}

/** Cut shape of a configuration; an option may override the product's. */
export function outlineFor(p: Product, c: Pick<ProductConfig, "options">): Outline {
  for (const o of p.options) {
    const chosen = o.choices.find((x) => x.value === c.options[o.key]);
    if (chosen?.outline) return chosen.outline;
  }
  return p.outline;
}

/** Print settings of a configuration, saved with each order. */
export function printSpec(p: Product, c: ProductConfig): PrintSpec {
  return {
    width: c.width,
    height: c.height,
    bleed: p.bleed_mm,
    safe: p.safe_mm,
    dpi: p.dpi,
    outline: outlineFor(p, c),
    cut_line: p.cut_line,
    crop_marks: p.crop_marks,
    output_formats: p.output_formats,
    file_token: p.file_token,
  };
}

/** Human-readable rows, used in the basket, on orders and on invoices. */
export function describeConfig(p: Product, c: ProductConfig): { label: string; value: string }[] {
  return [
    { label: "Size", value: `${fmt(c.width)} × ${fmt(c.height)} mm` },
    { label: "Material", value: p.materials.find((m) => m.id === c.materialId)?.name ?? "Unavailable" },
    ...(p.orientations.length > 1
      ? [{ label: "Orientation", value: c.orientation === "portrait" ? "Portrait" : "Landscape" }]
      : []),
    ...p.options.map((o) => ({
      label: o.label,
      value: o.choices.find((x) => x.value === c.options[o.key])?.label ?? "Unavailable",
    })),
    { label: "Quantity", value: c.quantity.toLocaleString("en") },
  ];
}

/** Round-trips a configuration through the URL so visitors can configure before signing up. */
export function configToQuery(c: ProductConfig): string {
  const q = new URLSearchParams({
    w: String(c.width),
    h: String(c.height),
    m: c.materialId,
    o: c.orientation,
    q: String(c.quantity),
  });
  for (const [k, v] of Object.entries(c.options)) q.set(`x_${k}`, v);
  return q.toString();
}
/** Reads a configuration from the address bar, ignoring anything invalid. */
export function configFromQuery(p: Product, q: Record<string, string | string[] | undefined>): ProductConfig {
  const d = defaultConfig(p);
  /** Reads one text value. */
  const s = (k: string) => (typeof q[k] === "string" ? (q[k] as string) : undefined);
  /** Reads one number, or uses the fallback. */
  const n = (k: string, f: number) => {
    const v = Number(s(k));
    return s(k) && Number.isFinite(v) ? v : f;
  };
  const o = s("o");
  return {
    width: n("w", d.width),
    height: n("h", d.height),
    quantity: Math.trunc(n("q", d.quantity)),
    materialId: p.materials.some((m) => m.id === s("m")) ? s("m")! : d.materialId,
    orientation:
      o === "portrait" || o === "landscape"
        ? p.orientations.includes(o)
          ? o
          : d.orientation
        : d.orientation,
    options: Object.fromEntries(
      p.options.map((x) => {
        const v = s(`x_${x.key}`);
        return [x.key, v && x.choices.some((ch) => ch.value === v) ? v : x.default_value];
      }),
    ),
  };
}
