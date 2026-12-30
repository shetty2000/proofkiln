// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Calculator } from "@/components/shop/calculator";
import { StageTrack } from "@/components/order-bits";
import { Badge } from "@/components/ui/display";
import type { Product, PublicSettings } from "@/lib/types";

vi.stubGlobal(
  "IntersectionObserver",
  class {
    observe() {}
    disconnect() {}
  },
);
afterEach(cleanup);
const settings = { currency: "GBP", locale: "en-GB", tax_label: "VAT", tax_rate_bps: 2000 } as PublicSettings;
const product = {
  id: "p",
  slug: "labels",
  name: "Labels",
  category_name: "Labels",
  materials: [
    { id: "a", name: "Paper", description: "", swatch: "#FFFFFF", rate_per_m2_minor: 1000 },
    { id: "b", name: "Vinyl", description: "", swatch: "#FFFFFF", rate_per_m2_minor: 5000 },
  ],
  options: [],
  tiers: [{ min_qty: 100, percent_bps: 1000 }],
  pricing: { unit_base_minor: 10, setup_minor: 0, min_order_minor: 0 },
  size_presets: [],
  orientations: ["landscape"],
  min_width_mm: 50,
  max_width_mm: 200,
  min_height_mm: 50,
  max_height_mm: 200,
  size_step_mm: 1,
  default_width_mm: 100,
  default_height_mm: 100,
  min_qty: 10,
  max_qty: 1000,
  qty_step: 10,
} as unknown as Product;

describe("price calculator", () => {
  it("updates as options change and shows field errors instead of a wrong price", async () => {
    const u = userEvent.setup();
    render(<Calculator products={[product]} settings={settings} />);
    expect(screen.getByText("£2.40")).toBeDefined(); // (10 + 10) × 10 + 20%
    await u.click(screen.getByRole("radio", { name: /Vinyl/ }));
    expect(screen.getByText("£7.20")).toBeDefined();
    await u.click(screen.getByRole("button", { name: /100\+ saves 10%/ }));
    expect(screen.getByText("£64.80")).toBeDefined();
    await u.clear(screen.getByLabelText("Width"));
    await u.type(screen.getByLabelText("Width"), "900");
    expect(screen.getByText("Width must be 50 to 200 mm")).toBeDefined();
    expect(screen.getByText("No price yet")).toBeDefined();
    expect(screen.getByLabelText("Width").getAttribute("aria-invalid")).toBe("true");
  });
});
describe("status display", () => {
  it("marks the current stage for assistive technology", () => {
    render(<StageTrack stage="proof" />);
    expect(screen.getByText("Proof").closest("li")?.getAttribute("aria-current")).toBe("step");
  });
  it("says plainly that an email was not sent", () => {
    render(<Badge status="logged" />);
    expect(screen.getByText("Logged, not sent")).toBeDefined();
  });
});
