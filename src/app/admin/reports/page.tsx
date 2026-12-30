import type { Metadata } from "next";
import { Bars, Daily } from "@/components/admin/charts";
import { FilterBar } from "@/components/filter-bar";
import { buttonStyles } from "@/components/ui/button";
import { Card, CardHead, Notice, PageHead, Stat } from "@/components/ui/display";
import { date, label, money, plural } from "@/lib/format";
import { readRange } from "@/lib/range";
import { STAGES } from "@/lib/types";
import { requirePageAdmin } from "@/server/auth";
import { one, type Search } from "@/server/page";
import { publicSettings } from "@/server/services/catalogue";
import { report } from "@/server/services/reports";
export const metadata: Metadata = { title: "Reports" };
/** Figures for a date range, with exports. */
export default async function Page({ searchParams }: { searchParams: Search }) {
  const u = await requirePageAdmin("/admin/reports");
  const q = await searchParams;
  const range = readRange(one(q.from), one(q.to));
  const [r, s] = await Promise.all([report(u, range), publicSettings()]);
  /** Formats an amount in the shop's currency. */
  const m = (n: number) => money(n, s.currency, s.locale);
  const e = `from=${range.from}&to=${range.to}`;
  return (
    <>
      <PageHead title="Reports" intro={`${date(range.from)} to ${date(range.to)}`}>
        <a className={buttonStyles({ variant: "outline" })} href={`/api/admin/reports/export?${e}`}>
          Export orders CSV
        </a>
        <a
          className={buttonStyles({ variant: "outline" })}
          href={`/api/admin/reports/export?${e}&format=xero`}
        >
          Export Xero-ready CSV
        </a>
      </PageHead>
      <Notice tone="wait" className="mb-6">
        All revenue below comes from simulated test payments. It is not income.
      </Notice>
      <FilterBar
        fields={[
          { name: "from", label: "From", type: "date", value: range.from },
          { name: "to", label: "To", type: "date", value: range.to },
        ]}
      />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Paid orders" value={r.totals.orders} />
        <Stat
          label="Revenue (test)"
          value={m(r.totals.revenue)}
          note={`${m(r.totals.net)} net, ${m(r.totals.tax)} ${s.tax_label}`}
        />
        <Stat
          label="Average order (test)"
          value={m(r.totals.orders ? Math.round(r.totals.revenue / r.totals.orders) : 0)}
        />
        <Stat label="Pieces ordered" value={r.totals.units.toLocaleString("en")} />
      </div>
      <Card className="mt-8">
        <CardHead title="Order value by day" />
        <div className="p-5">
          <Daily
            title="Test revenue per day"
            days={r.daily.map((d) => ({ day: d.day, value: d.revenue, note: plural(d.orders, "order") }))}
            format={r.daily.map((d) => m(d.revenue))}
          />
        </div>
      </Card>
      <div className="mt-8 grid items-start gap-8 xl:grid-cols-2">
        <Card>
          <CardHead title="Revenue by division (test)" />
          <div className="p-5">
            <Bars
              unit="Test revenue by division"
              rows={r.families.map((f) => ({
                label: f.name,
                value: f.revenue,
                text: m(f.revenue),
                note: plural(f.units, "piece"),
              }))}
            />
          </div>
        </Card>
        <Card>
          <CardHead title="Orders by stage" />
          <div className="p-5">
            <Bars
              unit="Orders by stage"
              rows={STAGES.map((x) => {
                const n = r.stages.find((y) => y.stage === x)?.n ?? 0;
                return { label: label(x), value: n, text: String(n) };
              })}
            />
            <p className="num mt-5 border-t border-line pt-4 text-sm text-mute-ink">
              {plural(r.statuses.find((x) => x.status === "cancelled")?.n ?? 0, "cancelled order")} not shown
            </p>
          </div>
        </Card>
      </div>
    </>
  );
}
