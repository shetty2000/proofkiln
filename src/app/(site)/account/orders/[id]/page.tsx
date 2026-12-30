import type { Metadata } from "next";
import Link from "next/link";
import { Action } from "@/components/action";
import { Decisions, Events, StageTrack } from "@/components/order-bits";
import { buttonStyles } from "@/components/ui/button";
import { Badge, Card, CardHead, Notice, PageHead } from "@/components/ui/display";
import { date, dateTime, label, money, pct, unitMoney } from "@/lib/format";
import { requirePageUser } from "@/server/auth";
import { orNotFound } from "@/server/page";
import { getOrder } from "@/server/services/orders";
export const metadata: Metadata = { title: "Order" };
/** One order: progress, items, proofs, totals, billing and history. */
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const u = await requirePageUser(`/account/orders/${id}`);
  const o = await orNotFound(getOrder(u, id));
  /** Formats an amount in the order's currency. */
  const m = (n: number) => money(n, o.currency);
  const waiting = o.items.flatMap((i) =>
    i.proofs.filter((p) => p.version === i.current_version && p.status === "pending_review"),
  );
  return (
    <>
      <PageHead
        title={o.order_no}
        crumbs={[["Orders", "/account/orders"], [o.order_no]]}
        intro={`Placed ${date(o.placed_at)}${o.reordered_from_no ? `, a repeat of ${o.reordered_from_no}` : ""}`}
      >
        {o.invoice_no && (
          <>
            <a className={buttonStyles({ variant: "outline" })} href={`/api/orders/${o.id}/invoice`}>
              Invoice
            </a>
            <a
              className={buttonStyles({ variant: "outline" })}
              href={`/api/orders/${o.id}/invoice?type=receipt`}
            >
              Receipt
            </a>
          </>
        )}
        {o.status === "pending_payment" ? (
          <>
            <Action
              method="DELETE"
              url={`/api/orders/${o.id}`}
              size="md"
              success="Order cancelled"
              confirm={{
                title: `Cancel ${o.order_no}?`,
                description: "The order closes and cannot be paid. Your design stays on your account.",
                action: "Cancel order",
                danger: true,
              }}
            >
              Cancel
            </Action>
            <Link className={buttonStyles()} href={`/checkout/${o.id}`}>
              Pay now
            </Link>
          </>
        ) : (
          <Action
            url={`/api/orders/${o.id}/reorder`}
            go="/basket"
            success="Added to your basket at today's price"
            variant="primary"
            size="md"
          >
            Reorder
          </Action>
        )}
      </PageHead>
      {waiting.length > 0 && (
        <Notice tone="wait" className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <span>A proof is waiting for your approval. Nothing is printed until you approve it.</span>
          <Link
            href={`/account/proofs/${waiting[0].id}`}
            className={buttonStyles({ size: "sm", variant: "dark" })}
          >
            Review proof
          </Link>
        </Notice>
      )}
      <Card className="mb-8 p-6">
        <StageTrack stage={o.stage} cancelled={o.status === "cancelled"} />
        {o.status === "cancelled" && <p className="mt-4 font-medium">This order was cancelled.</p>}
      </Card>
      <div className="grid items-start gap-8 lg:grid-cols-[1.7fr_1fr]">
        <div className="grid gap-6">
          {o.items.map((i) => (
            <Card key={i.id}>
              <CardHead title={i.product_name}>
                <Badge status={i.proofs[0]?.status ?? "none"} />
              </CardHead>
              <div className="grid gap-5 p-5 sm:grid-cols-[11rem_1fr]">
                <div className="thumb h-36 bg-warm-2 p-3">
                  <img
                    src={
                      i.proofs[0]
                        ? `/api/proofs/${i.proofs[0].id}/file`
                        : `/api/designs/versions/${i.design_version_id}/preview`
                    }
                    alt="Artwork"
                    className="max-h-full max-w-full"
                  />
                </div>
                <dl className="grid grid-cols-[auto_1fr] gap-x-5 gap-y-1 self-start text-[0.9375rem]">
                  {i.summary.map((s) => (
                    <div key={s.label} className="contents">
                      <dt className="text-mute-ink">{s.label}</dt>
                      <dd className="num">{s.value}</dd>
                    </div>
                  ))}
                  <dt className="text-mute-ink">Design</dt>
                  <dd>
                    {i.design_name}
                    {i.csv_file ? `, from ${i.csv_file}` : ""}
                  </dd>
                  <dt className="text-mute-ink">Price</dt>
                  <dd className="num">
                    {m(i.net_minor + i.tax_minor)}, {unitMoney(i.breakdown.unit_total_e4, o.currency)} each
                  </dd>
                </dl>
              </div>
              {i.proofs.length > 0 && (
                <ul className="divide-y divide-line border-t border-line">
                  {i.proofs.map((p) => (
                    <li key={p.id} className="px-5 py-4">
                      <div className="flex flex-wrap items-center gap-3">
                        <Link href={`/account/proofs/${p.id}`} className="link font-medium">
                          Proof v{p.version}
                        </Link>
                        <Badge status={p.status} />
                        <span className="num text-sm text-mute-ink">{dateTime(p.created_at)}</span>
                      </div>
                      <Decisions items={p.decisions} />
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          ))}
        </div>
        <div className="grid gap-6">
          <Card>
            <CardHead title="Total" />
            <dl className="num space-y-2 p-5">
              {[
                ["Net", o.net_minor],
                [`${o.tax_label} at ${pct(o.tax_rate_bps)}`, o.tax_minor],
              ].map(([l, v]) => (
                <div key={l} className="flex justify-between">
                  <dt className="text-mute-ink">{l}</dt>
                  <dd>{m(v as number)}</dd>
                </div>
              ))}
              <div className="flex justify-between border-t border-line pt-2 font-head text-xl font-semibold">
                <dt>Total</dt>
                <dd>{m(o.total_minor)}</dd>
              </div>
            </dl>
            <div className="border-t border-line px-5 py-4 text-sm">
              <p className="font-medium">Simulated payment</p>
              {o.payments.length ? (
                o.payments.map((p) => (
                  <p key={p.reference} className="num text-mute-ink">
                    {p.status === "cancelled" ? "Left without paying" : label(p.status)}, {p.reference}
                  </p>
                ))
              ) : (
                <p className="text-mute-ink">Not paid yet</p>
              )}
            </div>
          </Card>
          <Card>
            <CardHead title="Billing" />
            <address className="p-5 not-italic text-[0.9375rem]">
              {[
                o.billing.full_name,
                o.billing.company,
                o.billing.line1,
                o.billing.line2,
                o.billing.city,
                o.billing.region,
                o.billing.postcode,
                o.billing.country,
              ]
                .filter(Boolean)
                .map((l, i) => (
                  <span key={i} className="block">
                    {l}
                  </span>
                ))}
            </address>
          </Card>
          <Card>
            <CardHead title="History" />
            <Events items={o.events} />
          </Card>
        </div>
      </div>
    </>
  );
}
