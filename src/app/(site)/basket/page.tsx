import type { Metadata } from "next";
import { Basket } from "@/components/shop/basket";
import { Empty, PageHead } from "@/components/ui/display";
import { requirePageUser } from "@/server/auth";
import { publicSettings } from "@/server/services/catalogue";
import { listConfigurations } from "@/server/services/orders";
export const metadata: Metadata = { title: "Basket" };
/** Basket with today's prices. */
export default async function Page() {
  const u = await requirePageUser("/basket");
  const [items, s] = await Promise.all([listConfigurations(u, true), publicSettings()]);
  return (
    <div className="wrap py-12">
      <PageHead title="Basket" />
      {items.length ? (
        <Basket items={items} settings={s} />
      ) : (
        <Empty
          title="Your basket is empty"
          body="Configure a product and attach artwork to see it here."
          href="/products"
          action="Browse products"
        />
      )}
    </div>
  );
}
