import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { buttonStyles } from "@/components/ui/button";
import { Card } from "@/components/ui/display";
import { money } from "@/lib/format";
import { requirePageUser } from "@/server/auth";
import { orNotFound } from "@/server/page";
import { getOrder } from "@/server/services/orders";
export const metadata: Metadata = { title: "Order confirmed" };
/** Thank-you page shown after a successful payment. */
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const u = await requirePageUser(`/order-confirmation/${id}`);
  const o = await orNotFound(getOrder(u, id));
  if (o.status === "pending_payment" || o.status === "cancelled") redirect(`/account/orders/${id}`);
  return (
    <div className="wrap max-w-3xl py-16">
      <h1 className="text-5xl">Order {o.order_no} is in</h1>
      <p className="mt-4 text-lg text-mute-ink">
        Next, we check your artwork and send a proof. Nothing is printed until you approve it.
      </p>
      <Card className="mt-8 divide-y divide-line">
        {o.items.map((i) => (
          <div key={i.id} className="flex justify-between gap-6 p-5">
            <div>
              <p className="font-medium">{i.product_name}</p>
              <p className="text-mute-ink">{i.summary.map((s) => `${s.label}: ${s.value}`).join(", ")}</p>
            </div>
            <p className="num">{money(i.net_minor + i.tax_minor, o.currency)}</p>
          </div>
        ))}
        <div className="num flex justify-between p-5 font-head text-xl font-semibold">
          <span>Total</span>
          <span>{money(o.total_minor, o.currency)}</span>
        </div>
      </Card>
      <p className="mt-5 rounded-sm border border-copper/60 bg-[#fbf1e4] px-4 py-3">
        Test transaction. The payment was simulated (reference {o.payments.at(-1)?.reference}) and no money
        was taken.
      </p>
      <div className="mt-8 flex flex-wrap gap-3">
        <Link href={`/account/orders/${o.id}`} className={buttonStyles()}>
          Track this order
        </Link>
        <a href={`/api/orders/${o.id}/invoice?type=receipt`} className={buttonStyles({ variant: "outline" })}>
          Download receipt
        </a>
      </div>
    </div>
  );
}
