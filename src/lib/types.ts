/** Domain types shared by server and browser. Lengths are mm, money is integer minor units. */

export type Outline = "rect" | "rounded" | "ellipse" | "plate";
/** Which way round the piece is. */
export type Orientation = "landscape" | "portrait";
/** How an option changes the price. */
export type ChargeType = "none" | "per_unit" | "per_order" | "percent";

/** One choice of a product option. */
export interface OptionChoice {
  value: string;
  label: string;
  charge: ChargeType;
  /** minor units for per_unit/per_order, basis points for percent */
  amount: number;
  /** choosing this value changes the cut shape */
  outline?: Outline;
}
/** A product option such as finish or mount. */
export interface ProductOption {
  id?: string;
  key: string;
  label: string;
  help: string;
  choices: OptionChoice[];
  default_value: string;
}
/** A material as offered on one product, with its rate. */
export interface ProductMaterial {
  id: string;
  slug: string;
  name: string;
  description: string;
  swatch: string;
  rate_per_m2_minor: number;
}
/** A volume discount threshold. */
export interface VolumeTier {
  min_qty: number;
  percent_bps: number;
}
/** A quick size on the product page. */
export interface SizePreset {
  label: string;
  width: number;
  height: number;
}
/** A print division. */
export interface Category {
  id: string;
  slug: string;
  name: string;
  file_token: string;
  tagline: string;
  description: string;
  image_url: string;
  sort_order: number;
  is_active: boolean;
}
/** A product with everything needed to configure and price it. */
export interface Product {
  id: string;
  category_id: string;
  category_slug: string;
  category_name: string;
  file_token: string;
  slug: string;
  name: string;
  summary: string;
  description: string;
  image_url: string;
  status: "draft" | "active" | "archived";
  is_featured: boolean;
  min_width_mm: number;
  max_width_mm: number;
  min_height_mm: number;
  max_height_mm: number;
  size_step_mm: number;
  default_width_mm: number;
  default_height_mm: number;
  size_presets: SizePreset[];
  orientations: Orientation[];
  min_qty: number;
  max_qty: number;
  qty_step: number;
  outline: Outline;
  bleed_mm: number;
  safe_mm: number;
  dpi: number;
  output_formats: ("pdf" | "png")[];
  cut_line: boolean;
  crop_marks: boolean;
  supports_csv: boolean;
  materials: ProductMaterial[];
  options: ProductOption[];
  tiers: VolumeTier[];
  pricing: { unit_base_minor: number; setup_minor: number; min_order_minor: number };
}

/** What a customer chose. */
export interface ProductConfig {
  width: number;
  height: number;
  materialId: string;
  orientation: Orientation;
  quantity: number;
  options: Record<string, string>;
}

/** One line of the price breakdown. */
export interface PriceLine {
  label: string;
  amount_minor: number;
}
/** Full result of the pricing engine. */
export interface PriceBreakdown {
  engine_version: string;
  quantity: number;
  /** net price of one unit before discount, in 1/10000 of a minor unit */
  unit_net_e4: number;
  lines: PriceLine[];
  discount_bps: number;
  discount_minor: number;
  min_order_applied: boolean;
  net_minor: number;
  tax_label: string;
  tax_rate_bps: number;
  tax_minor: number;
  total_minor: number;
  /** tax-inclusive price of one unit after discounts and fixed charges, 1/10000 minor */
  unit_total_e4: number;
  next_tier: VolumeTier | null;
}

/** Settings the browser may see. */
export interface PublicSettings {
  business_name: string;
  currency: string;
  locale: string;
  tax_label: string;
  tax_rate_bps: number;
  contact_email: string;
  max_upload_mb: number;
  max_csv_rows: number;
}

/** Production stages in order. */
export const STAGES = ["quote", "order", "artwork", "proof", "production", "completed"] as const;
/** A production stage. */
export type Stage = (typeof STAGES)[number];
/** State of a proof version. */
export type ProofStatus = "pending_review" | "changes_requested" | "approved" | "superseded";
/** State of an order. */
export type OrderStatus = "pending_payment" | "confirmed" | "completed" | "cancelled";

/** Settings the print engine needs for one piece. */
export interface PrintSpec {
  width: number;
  height: number;
  bleed: number;
  safe: number;
  dpi: number;
  outline: Outline;
  cut_line: boolean;
  crop_marks: boolean;
  output_formats: ("pdf" | "png")[];
  file_token: string;
}
