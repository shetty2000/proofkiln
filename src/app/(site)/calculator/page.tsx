import type { Metadata } from "next";
import { Calculator } from "@/components/shop/calculator";
import { PageHead } from "@/components/ui/display";
import { listProducts, publicSettings } from "@/server/services/catalogue";
export const metadata: Metadata = { title: "Price calculator" };
/** Public price calculator. */
export default async function Page() {
  const [products, s] = await Promise.all([listProducts(), publicSettings()]);
  return (
    <div className="wrap py-12">
      <PageHead
        title="Price calculator"
        intro={`Work out a price without an account. Totals include ${s.tax_label}.`}
      />
      <Calculator products={products} settings={s} />
    </div>
  );
}
