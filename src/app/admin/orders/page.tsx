import type { Metadata } from "next";
import { OrderTable } from "@/components/admin/order-table";
import { FilterBar } from "@/components/filter-bar";
import { Card, Empty, PageHead, Pager } from "@/components/ui/display";
import { label } from "@/lib/format";
import { STAGES } from "@/lib/types";
import { requirePageAdmin } from "@/server/auth";
import { one, type Search } from "@/server/page";
import { listCategoriesAdmin } from "@/server/services/admin";
import { listOrders } from "@/server/services/orders";
export const metadata: Metadata = { title: "Orders" };
/** Accepts a date from the address bar only if it looks like 2026-01-31. */
const iso = (s?: string) => (s && /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : undefined);
/** Searchable list of all orders. */
export default async function Page({ searchParams }: { searchParams: Search }) {
  const u = await requirePageAdmin("/admin/orders");
  const q = await searchParams;
  const cats = await listCategoriesAdmin();
  const cust = one(q.customer);
  const f = {
    q: one(q.q),
    status: one(q.status),
    stage: one(q.stage),
    category: one(q.category),
    customer: cust && /^[0-9a-f-]{36}$/.test(cust) ? cust : undefined,
    from: iso(one(q.from)),
    to: iso(one(q.to)),
  };
  const r = await listOrders(u, { ...f, page: Number(one(q.page)) || 1, pageSize: 20 }, "all");
  /** Address of another page of results with the current filters kept. */
  const href = (p: number) =>
    `/admin/orders?${new URLSearchParams({ ...(Object.fromEntries(Object.entries(f).filter(([, v]) => v)) as Record<string, string>), page: String(p) })}`;
  return (
    <>
      <PageHead title="Orders" />
      <FilterBar
        search="Order number, customer or product"
        fields={[
          {
            name: "status",
            label: "Status",
            options: [
              ["", "Any"],
              ...["pending_payment", "confirmed", "completed", "cancelled"].map(
                (s) => [s, label(s)] as [string, string],
              ),
            ],
          },
          {
            name: "stage",
            label: "Stage",
            options: [["", "Any"], ...STAGES.map((s) => [s, label(s)] as [string, string])],
          },
          {
            name: "category",
            label: "Product type",
            options: [["", "Any"], ...cats.map((c) => [c.slug, c.name] as [string, string])],
          },
          { name: "from", label: "From", type: "date" },
          { name: "to", label: "To", type: "date" },
        ]}
      />
      <Card>
        {r.rows.length ? (
          <>
            <OrderTable rows={r.rows} />
            <Pager {...r} href={href} />
          </>
        ) : (
          <Empty title="No orders match" body="Change or clear the filters to see more." />
        )}
      </Card>
    </>
  );
}
