import type { Metadata } from "next";
import { PricingEditor } from "@/components/admin/simple-forms";
import { PageHead } from "@/components/ui/display";
import { requirePageAdmin } from "@/server/auth";
import { houseTiers, ownTiers } from "@/server/services/admin";
import { listAllProducts, publicSettings } from "@/server/services/catalogue";
export const metadata: Metadata = { title: "Pricing" };
/** Prices, material rates and volume discounts. */
export default async function Page() {
  await requirePageAdmin("/admin/pricing");
  const [all, house, s] = await Promise.all([listAllProducts(), houseTiers(), publicSettings()]);
  const live = all.filter((p) => p.status !== "archived");
  const own = Object.fromEntries(
    await Promise.all(live.map(async (p) => [p.id, await ownTiers(p.id)] as const)),
  );
  return (
    <>
      <PageHead
        title="Pricing"
        intro={`Net prices in ${s.currency}. A piece costs its base price plus its area times the material rate, plus any options. ${s.tax_label} is added at ${s.tax_rate_bps / 100}%. Placed orders keep the price they were placed at.`}
      />
      <PricingEditor products={live} own={own} house={house} currency={s.currency} />
    </>
  );
}
