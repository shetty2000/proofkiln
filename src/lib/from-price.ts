import { defaultConfig } from "./config-rules";
import { money } from "./format";
import { calculatePrice } from "./pricing";
import type { Product, PublicSettings } from "./types";
/** "25 from £18.00": the real price of the default configuration at the smallest quantity. */
export function fromPrice(p: Product, s: PublicSettings): string {
  if (!p.materials.length) return "Price on the product page";
  const b = calculatePrice(p, defaultConfig(p), s);
  return `${p.min_qty} from ${money(b.total_minor, s.currency, s.locale)}`;
}
