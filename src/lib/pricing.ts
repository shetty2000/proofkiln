/**
 * Pricing engine. Pure and shared: the browser runs it for instant feedback, the server
 * runs it again on every basket, checkout and reorder and is the only result that counts.
 *
 * All arithmetic is on integers. Per-unit values carry four extra digits (E4) so a label
 * that costs 0.37p does not round to zero before being multiplied by 5,000.
 */
import type { PriceBreakdown, PriceLine, Product, ProductConfig, VolumeTier } from "./types";

/** Stored with each order to show which rules priced it. */
export const ENGINE_VERSION = "2026.1";
/** Extra precision for per-unit prices. */
const E4 = 10_000;

/** Round half up on non-negative integers a/b without going through a float quotient. */
export function divRound(a: number, b: number): number {
  const q = Math.floor(a / b);
  const r = a - q * b;
  return r * 2 >= b ? q + 1 : q;
}

/** The best volume discount a quantity qualifies for. */
export function tierFor(tiers: VolumeTier[], qty: number): VolumeTier | null {
  return tiers.filter((t) => qty >= t.min_qty).sort((a, b) => b.min_qty - a.min_qty)[0] ?? null;
}

/** The parts of a product that affect its price. */
type PricedProduct = Pick<Product, "materials" | "options" | "tiers" | "pricing">;

/** Works out the full price of a configuration. */
export function calculatePrice(
  product: PricedProduct,
  config: ProductConfig,
  tax: { tax_label: string; tax_rate_bps: number },
): PriceBreakdown {
  const material = product.materials.find((m) => m.id === config.materialId);
  if (!material) throw new Error("Material is not available for this product");
  const qty = config.quantity;

  // Tenths of a millimetre keep the area an exact integer; 1 m² = 1e8 (0.1 mm)².
  const areaE8 = Math.round(config.width * 10) * Math.round(config.height * 10);
  const materialE4 = divRound(areaE8 * material.rate_per_m2_minor, 1e8 / E4);
  const baseE4 = product.pricing.unit_base_minor * E4;

  let percentBps = 0;
  let unitExtraE4 = 0;
  let orderExtra = 0;
  const optionLines: PriceLine[] = [];
  for (const option of product.options) {
    const choice = option.choices.find((c) => c.value === config.options[option.key]);
    if (!choice || choice.charge === "none" || choice.amount === 0) continue;
    const label = `${option.label}: ${choice.label}`;
    if (choice.charge === "percent") {
      percentBps += choice.amount;
      optionLines.push({
        label,
        amount_minor: divRound((baseE4 + materialE4) * choice.amount * qty, E4 * E4),
      });
    } else if (choice.charge === "per_unit") {
      unitExtraE4 += choice.amount * E4;
      optionLines.push({ label, amount_minor: choice.amount * qty });
    } else {
      orderExtra += choice.amount;
      optionLines.push({ label, amount_minor: choice.amount });
    }
  }

  const unitNetE4 = baseE4 + materialE4 + divRound((baseE4 + materialE4) * percentBps, E4) + unitExtraE4;
  const run = divRound(unitNetE4 * qty, E4);

  // Volume discount applies to the run, never to one-off charges such as setup.
  const tier = tierFor(product.tiers, qty);
  const discountBps = tier?.percent_bps ?? 0;
  const discount = divRound(run * discountBps, E4);

  const setup = product.pricing.setup_minor;
  const beforeMin = run - discount + setup + orderExtra;
  const net = Math.max(beforeMin, product.pricing.min_order_minor);

  // The print line absorbs per-line rounding so the lines always add up to the net total.
  const optionSum = optionLines.reduce((s, l) => s + l.amount_minor, 0);
  const lines: PriceLine[] = [
    { label: `Print and ${material.name}`, amount_minor: run + orderExtra - optionSum },
    ...optionLines,
  ];
  if (setup) lines.push({ label: "Setup", amount_minor: setup });
  if (discount)
    lines.push({
      label: `Volume discount (${discountBps / 100}% from ${tier!.min_qty})`,
      amount_minor: -discount,
    });
  if (net > beforeMin) lines.push({ label: "Minimum order top-up", amount_minor: net - beforeMin });

  const taxMinor = divRound(net * tax.tax_rate_bps, E4);
  const total = net + taxMinor;
  const next = product.tiers.filter((t) => t.min_qty > qty).sort((a, b) => a.min_qty - b.min_qty)[0] ?? null;

  return {
    engine_version: ENGINE_VERSION,
    quantity: qty,
    unit_net_e4: unitNetE4,
    lines,
    discount_bps: discountBps,
    discount_minor: discount,
    min_order_applied: net > beforeMin,
    net_minor: net,
    tax_label: tax.tax_label,
    tax_rate_bps: tax.tax_rate_bps,
    tax_minor: taxMinor,
    total_minor: total,
    unit_total_e4: divRound(total * E4, qty),
    next_tier: next,
  };
}
