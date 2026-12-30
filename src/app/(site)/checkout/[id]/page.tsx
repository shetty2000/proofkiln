import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { TestPayment } from "@/components/shop/checkout";
import { requirePageUser } from "@/server/auth";
import { orNotFound } from "@/server/page";
import { getOrder } from "@/server/services/orders";
export const metadata: Metadata = { title: "Test payment" };
/** Simulated payment step for an unpaid order. */
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const u = await requirePageUser(`/checkout/${id}`);
  const o = await orNotFound(getOrder(u, id));
  if (o.status !== "pending_payment")
    redirect(o.status === "cancelled" ? `/account/orders/${id}` : `/order-confirmation/${id}`);
  return (
    <div className="wrap grid place-items-center py-14">
      <TestPayment
        id={o.id}
        orderNo={o.order_no}
        total={o.total_minor}
        currency={o.currency}
        attempts={o.payments.map((p) => ({ attempt: p.attempt, status: p.status }))}
      />
    </div>
  );
}
