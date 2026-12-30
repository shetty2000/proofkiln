import type { Metadata } from "next";
import { Action } from "@/components/action";
import { OrderTable } from "@/components/admin/order-table";
import { FilterBar } from "@/components/filter-bar";
import { Card, Empty, PageHead, Pager } from "@/components/ui/display";
import { requirePageAdmin } from "@/server/auth";
import { one, type Search } from "@/server/page";
import { listCategoriesAdmin } from "@/server/services/admin";
import { listOrders } from "@/server/services/orders";
export const metadata: Metadata = { title: "Archive" };
/** Finished jobs that were archived, searchable and restorable. */
export default async function Page({ searchParams }: { searchParams: Search }) {
  const u = await requirePageAdmin("/admin/archive");
  const q = await searchParams;
  const cats = await listCategoriesAdmin();
  const r = await listOrders(
    u,
    {
      archived: "only",
      q: one(q.q),
      category: one(q.category),
      page: Number(one(q.page)) || 1,
      pageSize: 20,
    },
    "all",
  );
  return (
    <>
      <PageHead
        title="Archive"
        intro="Finished jobs, kept with their artwork, proofs and production files."
      />
      <FilterBar
        search="Order number, customer or product"
        fields={[
          {
            name: "category",
            label: "Product type",
            options: [["", "Any"], ...cats.map((c) => [c.slug, c.name] as [string, string])],
          },
        ]}
      />
      <Card>
        {r.rows.length ? (
          <>
            <OrderTable
              rows={r.rows}
              extra={(o) => (
                <Action
                  url={`/api/admin/orders/${o.id}/archive`}
                  body={{ archived: false }}
                  success="Returned to orders"
                >
                  Restore
                </Action>
              )}
            />
            <Pager
              {...r}
              href={(p) =>
                `/admin/archive?${new URLSearchParams({ ...(one(q.q) ? { q: one(q.q)! } : {}), ...(one(q.category) ? { category: one(q.category)! } : {}), page: String(p) })}`
              }
            />
          </>
        ) : (
          <Empty
            title="Nothing archived"
            body="Archive a completed order from its page and it will be kept here."
          />
        )}
      </Card>
    </>
  );
}
