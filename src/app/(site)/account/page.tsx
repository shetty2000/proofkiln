import type { Metadata } from "next";
import Link from "next/link";
import { OrderCard, ProofCard } from "@/components/account/cards";
import { buttonStyles } from "@/components/ui/button";
import { Card, CardHead, Empty, PageHead, Stat } from "@/components/ui/display";
import { requirePageUser } from "@/server/auth";
import { listDesigns } from "@/server/services/designs";
import { accountStats, listOrders } from "@/server/services/orders";
import { listProofs } from "@/server/services/proofs";
export const metadata: Metadata = { title: "Your account" };
/** Account overview: totals, proofs to approve, active orders and recent designs. */
export default async function Page() {
  const u = await requirePageUser("/account");
  const [s, active, proofs, designs] = await Promise.all([
    accountStats(u),
    listOrders(u, { view: "active", pageSize: 4 }, "mine"),
    listProofs(u, "mine"),
    listDesigns(u),
  ]);
  const waiting = proofs.filter((p) => p.status === "pending_review");
  const gaps = [
    !u.full_name && "your name",
    !u.billing?.line1 && "a billing address",
    !u.phone && "a phone number",
  ].filter(Boolean);
  return (
    <>
      <PageHead title={u.full_name ? `Hello, ${u.full_name.split(" ")[0]}` : "Hello"}>
        <Link href="/products" className={buttonStyles()}>
          Start a new order
        </Link>
      </PageHead>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Total orders" value={s.total} href="/account/orders" />
        <Stat label="Active orders" value={s.active} href="/account/orders?view=active" />
        <Stat label="Waiting for your approval" value={s.approvals} href="/account/proofs" />
        <Stat label="Completed orders" value={s.completed} href="/account/orders?view=done" />
      </div>
      {waiting.length > 0 && (
        <section className="mt-10">
          <h2 className="mb-4 text-2xl">Proofs waiting for you</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {waiting.slice(0, 3).map((p) => (
              <ProofCard key={p.id} p={p} />
            ))}
          </div>
        </section>
      )}
      <div className="mt-10 grid items-start gap-8 lg:grid-cols-[1.7fr_1fr]">
        <section>
          <div className="mb-4 flex items-end justify-between">
            <h2 className="text-2xl">Active orders</h2>
            <Link href="/account/orders" className="link">
              All orders
            </Link>
          </div>
          {active.rows.length ? (
            <div className="grid gap-4">
              {active.rows.map((o) => (
                <OrderCard key={o.id} o={o} />
              ))}
            </div>
          ) : (
            <Card>
              <Empty
                title="No active orders"
                body="When you place an order you can follow every stage of it here."
                href="/products"
                action="Browse products"
              />
            </Card>
          )}
        </section>
        <div className="grid gap-8">
          <Card>
            <CardHead title="Account" />
            <dl className="space-y-2.5 p-5 text-[0.9375rem]">
              <div className="flex justify-between gap-4">
                <dt className="text-mute-ink">Email</dt>
                <dd className="truncate">{u.email}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-mute-ink">Status</dt>
                <dd>Active</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-mute-ink">Profile</dt>
                <dd>{gaps.length ? "Incomplete" : "Complete"}</dd>
              </div>
            </dl>
            {gaps.length > 0 && (
              <p className="border-t border-line px-5 py-4 text-[0.9375rem]">
                Add {gaps.join(" and ")} to speed up checkout.{" "}
                <Link className="link" href="/account/profile">
                  Edit profile
                </Link>
              </p>
            )}
          </Card>
          <Card>
            <CardHead title="Recent designs">
              <Link href="/account/designs" className="link text-sm">
                All designs
              </Link>
            </CardHead>
            {designs.length ? (
              <ul className="divide-y divide-line">
                {designs.slice(0, 4).map((d) => (
                  <li key={d.id}>
                    <Link
                      href={
                        d.source === "editor"
                          ? `/studio?design=${d.id}`
                          : `/product/${d.product_slug}?design=${d.id}`
                      }
                      className="flex items-center gap-4 px-5 py-3 hover:bg-warm"
                    >
                      <span className="thumb h-12 w-16 shrink-0 bg-warm-2 p-1">
                        <img
                          src={`/api/designs/versions/${d.version_id}/preview`}
                          alt=""
                          className="max-h-full max-w-full"
                        />
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate font-medium">{d.name}</span>
                        <span className="block text-sm text-mute-ink">{d.product_name}</span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="p-5 text-mute-ink">Designs you save in the studio appear here.</p>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}
