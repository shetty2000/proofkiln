import Link from "next/link";
import { date, money, plural } from "@/lib/format";
import type { OrderRow } from "@/server/services/orders";
import type { ProofListRow } from "@/server/services/proofs";
import { StageTrack } from "../order-bits";
import { buttonStyles } from "../ui/button";
import { Badge, Card } from "../ui/display";
/** Order summary with its progress and the next action. */
export function OrderCard({ o }: { o: OrderRow }) {
  const pay = o.status === "pending_payment";
  return (
    <Card className="p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex gap-4">
          <span className="thumb h-16 w-20 shrink-0 bg-warm-2 p-1.5">
            {o.preview_version && (
              <img
                src={`/api/designs/versions/${o.preview_version}/preview`}
                alt=""
                className="max-h-full max-w-full"
              />
            )}
          </span>
          <div>
            <h3 className="text-lg">
              <Link href={`/account/orders/${o.id}`} className="hover:underline">
                {o.order_no}
              </Link>
            </h3>
            <p>{o.products}</p>
            <p className="num text-sm text-mute-ink">
              {date(o.placed_at)}, {plural(o.quantity, "piece")}, {money(o.total_minor, o.currency)}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {pay ? (
            <Link href={`/checkout/${o.id}`} className={buttonStyles({ size: "sm" })}>
              Pay now
            </Link>
          ) : o.proof_status === "pending_review" ? (
            <Link href="/account/proofs" className={buttonStyles({ size: "sm" })}>
              Review proof
            </Link>
          ) : null}
          <Link href={`/account/orders/${o.id}`} className={buttonStyles({ size: "sm", variant: "outline" })}>
            View
          </Link>
        </div>
      </div>
      <div className="mt-5">
        <StageTrack stage={o.stage} />
      </div>
    </Card>
  );
}
/** Proof picture with its status, linking to the review page. */
export function ProofCard({ p }: { p: ProofListRow }) {
  return (
    <Card className="overflow-hidden">
      <Link href={`/account/proofs/${p.id}`} className="group block">
        <span className="thumb h-52 bg-warm-2 p-5">
          <img src={`/api/proofs/${p.id}/file`} alt="" className="max-h-full max-w-full shadow-lift" />
        </span>
        <span className="block p-5">
          <span className="flex items-center justify-between gap-3">
            <span className="font-head text-lg font-semibold group-hover:underline">{p.product_name}</span>
            <Badge status={p.status} />
          </span>
          <span className="num mt-1 block text-sm text-mute-ink">
            {p.order_no}, version {p.version}, sent {date(p.created_at)}
          </span>
        </span>
      </Link>
    </Card>
  );
}
