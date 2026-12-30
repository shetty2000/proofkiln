import Link from "next/link";
import { Bars, Daily } from "@/components/admin/charts";
import { OrderTable } from "@/components/admin/order-table";
import { Card, CardHead, Empty, PageHead, Stat } from "@/components/ui/display";
import { money, plural } from "@/lib/format";
import { readRange } from "@/lib/range";
import { requirePageAdmin } from "@/server/auth";
import { publicSettings } from "@/server/services/catalogue";
import { listOrders } from "@/server/services/orders";
import { overview, report } from "@/server/services/reports";
/** Console overview: key figures, two charts and the latest orders. */
export default async function Page() {
  const u = await requirePageAdmin();
  const [s, r, recent, st] = await Promise.all([
    overview(u),
    report(u, readRange()),
    listOrders(u, { archived: "exclude", pageSize: 8 }, "all"),
    publicSettings(),
  ]);
  /** Formats an amount in the shop's currency. */
  const m = (n: number) => money(n, st.currency, st.locale);
  return (
    <>
      <PageHead
        title="Overview"
        intro="Revenue is the total of simulated payments. No real money has been taken."
      />
      <div className="grid grid-cols-2 gap-4 xl:grid-cols-6">
        <Stat label="Paid orders" value={s.orders} href="/admin/orders" />
        <Stat label="Revenue (test)" value={m(s.revenue)} href="/admin/reports" />
        <Stat label="Artwork to check" value={s.to_check} href="/admin/pipeline" />
        <Stat label="Proofs with customers" value={s.pending_proofs} href="/admin/proofs" />
        <Stat label="In production" value={s.production} href="/admin/pipeline" />
        <Stat label="Completed" value={s.completed} href="/admin/orders?stage=completed" />
      </div>
      <div className="mt-8 grid items-start gap-8 xl:grid-cols-2">
        <Card>
          <CardHead title="Order value, last 30 days" />
          <div className="p-5">
            <Daily
              title="Test revenue per day"
              days={r.daily.map((d) => ({ day: d.day, value: d.revenue, note: plural(d.orders, "order") }))}
              format={r.daily.map((d) => m(d.revenue))}
            />
          </div>
        </Card>
        <Card>
          <CardHead title="Pieces by division, last 30 days" />
          <div className="p-5">
            <Bars
              unit="Pieces ordered by division"
              rows={r.families.map((f) => ({
                label: f.name,
                value: f.units,
                text: f.units.toLocaleString("en"),
                note: plural(f.orders, "order"),
              }))}
            />
          </div>
        </Card>
      </div>
      <Card className="mt-8">
        <CardHead title="Latest orders">
          <Link href="/admin/orders" className="link">
            All orders
          </Link>
        </CardHead>
        {recent.rows.length ? (
          <OrderTable rows={recent.rows} />
        ) : (
          <Empty title="No orders yet" body="Orders appear here the moment a customer checks out." />
        )}
      </Card>
    </>
  );
}
