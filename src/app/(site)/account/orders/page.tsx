import type { Metadata } from "next";
import Link from "next/link";
import { Action } from "@/components/action";
import { FilterBar } from "@/components/filter-bar";
import { Badge, Card, Empty, PageHead, Pager, Table, Td } from "@/components/ui/display";
import { date, money } from "@/lib/format";
import { requirePageUser } from "@/server/auth";
import { one, type Search } from "@/server/page";
import { listOrders } from "@/server/services/orders";
export const metadata: Metadata = { title: "Orders" };
/** Order history with search, filter and paging. */
export default async function Page({ searchParams }: { searchParams: Search }) {
  const u = await requirePageUser("/account/orders");
  const q = await searchParams;
  const view = one(q.view);
  const r = await listOrders(
    u,
    {
      q: one(q.q),
      view: view === "active" || view === "done" ? view : undefined,
      page: Number(one(q.page)) || 1,
      pageSize: 10,
    },
    "mine",
  );
  /** Address of another page of results with the current filters kept. */
  const href = (p: number) =>
    `/account/orders?${new URLSearchParams({ ...(one(q.q) ? { q: one(q.q)! } : {}), ...(view ? { view } : {}), page: String(p) })}`;
  const filtered = !!(one(q.q) || view);
  return (
    <>
      <PageHead title="Orders" />
      <FilterBar
        search="Order number or product"
        fields={[
          {
            name: "view",
            label: "Show",
            options: [
              ["", "All orders"],
              ["active", "Active"],
              ["done", "Finished"],
            ],
          },
        ]}
      />
      <Card>
        {r.rows.length ? (
          <>
            <Table
              caption="Your orders"
              head={["Order", "Product", "Date", { label: "Total", right: true }, "Status", "Proof", ""]}
            >
              {r.rows.map((o) => (
                <tr key={o.id}>
                  <Td>
                    <Link href={`/account/orders/${o.id}`} className="link whitespace-nowrap font-medium">
                      {o.order_no}
                    </Link>
                  </Td>
                  <Td>{o.products}</Td>
                  <Td className="num whitespace-nowrap">{date(o.placed_at)}</Td>
                  <Td right>{money(o.total_minor, o.currency)}</Td>
                  <Td>
                    <Badge status={o.status === "confirmed" ? o.stage : o.status} />
                  </Td>
                  <Td>
                    <Badge status={o.proof_status} />
                  </Td>
                  <Td right>
                    {o.status === "pending_payment" ? (
                      <Link href={`/checkout/${o.id}`} className="link">
                        Pay now
                      </Link>
                    ) : (
                      <Action
                        url={`/api/orders/${o.id}/reorder`}
                        go="/basket"
                        success="Added to your basket at today's price"
                      >
                        Reorder
                      </Action>
                    )}
                  </Td>
                </tr>
              ))}
            </Table>
            <Pager {...r} href={href} />
          </>
        ) : (
          <Empty
            title={filtered ? "No orders match" : "No orders yet"}
            body={
              filtered
                ? "Try a different search or show all orders."
                : "Your first order will appear here with its proof and progress."
            }
            href={filtered ? "/account/orders" : "/products"}
            action={filtered ? "Show all orders" : "Browse products"}
          />
        )}
      </Card>
    </>
  );
}
