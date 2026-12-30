import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Checkout } from "@/components/shop/checkout";
import { PageHead } from "@/components/ui/display";
import { requirePageUser } from "@/server/auth";
import { publicSettings } from "@/server/services/catalogue";
import { listConfigurations } from "@/server/services/orders";
export const metadata: Metadata = { title: "Checkout" };
/** Checkout: review the items and enter billing details. */
export default async function Page() {
  const u = await requirePageUser("/checkout");
  const [items, s] = await Promise.all([listConfigurations(u, true), publicSettings()]);
  if (!items.length || items.some((i) => i.problems.length)) redirect("/basket");
  return (
    <div className="wrap py-12">
      <PageHead title="Checkout" crumbs={[["Basket", "/basket"], ["Checkout"]]} />
      <Checkout
        items={items}
        settings={s}
        user={{
          full_name: u.full_name,
          email: u.email,
          company: u.company,
          phone: u.phone,
          billing: u.billing,
        }}
      />
    </div>
  );
}
