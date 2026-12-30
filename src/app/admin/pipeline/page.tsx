import type { Metadata } from "next";
import Link from "next/link";
import { Badge, PageHead } from "@/components/ui/display";
import { date, label, money, plural } from "@/lib/format";
import { STAGES } from "@/lib/types";
import { requirePageAdmin } from "@/server/auth";
import { listOrders } from "@/server/services/orders";
export const metadata: Metadata = { title: "Pipeline" };
/** Board of open jobs, one column per production stage. */
export default async function Page() {
  const u = await requirePageAdmin("/admin/pipeline");
  const cols = await Promise.all(
    STAGES.map((stage) => listOrders(u, { stage, archived: "exclude", pageSize: 30 }, "all")),
  );
  return (
    <>
      <PageHead
        title="Pipeline"
        intro="Every open job by stage. Open a job to check artwork, send a proof or move it on."
      />
      <div className="-mx-5 overflow-x-auto px-5 pb-4 sm:-mx-8 sm:px-8 lg:-mx-10 lg:px-10">
        <div className="grid min-w-[1180px] grid-cols-6 gap-3">
          {STAGES.map((s, i) => {
            const rows = cols[i].rows.filter((o) => o.status !== "cancelled");
            return (
              <section key={s} aria-label={label(s)} className="rounded-md bg-warm-2 p-2.5">
                <h2 className="flex items-baseline justify-between px-1.5 pb-3 pt-1 text-lg">
                  {label(s)}
                  <span className="num text-sm font-normal text-mute-ink">{rows.length}</span>
                </h2>
                <div className="grid gap-2">
                  {rows.map((o) => (
                    <Link
                      key={o.id}
                      href={`/admin/orders/${o.id}`}
                      className="block rounded-sm border border-line bg-white p-3 transition-colors hover:border-ink"
                    >
                      <span className="font-medium">{o.order_no}</span>
                      <span className="block text-[0.9375rem] leading-snug">{o.products}</span>
                      <span className="num mt-1.5 block text-sm text-mute-ink">
                        {o.customer_name || o.customer_email}
                        <br />
                        {plural(o.quantity, "piece")}, {money(o.total_minor, o.currency)}
                        <br />
                        {date(o.placed_at)}
                      </span>
                      {(s === "artwork" || s === "proof") && o.proof_status !== "none" && (
                        <Badge status={o.unlocked ? "approved" : o.proof_status} className="mt-2">
                          {o.unlocked ? "Files unlocked" : undefined}
                        </Badge>
                      )}
                    </Link>
                  ))}
                  {!rows.length && <p className="px-1.5 pb-3 text-sm text-mute-ink">No jobs here</p>}
                </div>
              </section>
            );
          })}
        </div>
      </div>
    </>
  );
}
