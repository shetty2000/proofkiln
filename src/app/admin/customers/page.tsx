import type { Metadata } from "next";
import Link from "next/link";
import { FilterBar } from "@/components/filter-bar";
import { Badge, Card, Empty, PageHead, Pager, Table, Td } from "@/components/ui/display";
import { date, money } from "@/lib/format";
import { requirePageAdmin } from "@/server/auth";
import { one, type Search } from "@/server/page";
import { listCustomers } from "@/server/services/admin";
import { publicSettings } from "@/server/services/catalogue";
export const metadata: Metadata = { title: "Customers" };
/** Customer search. */
export default async function Page({ searchParams }: { searchParams: Search }) {
  await requirePageAdmin("/admin/customers");
  const q = await searchParams;
  const [r, s] = await Promise.all([
    listCustomers({ q: one(q.q), status: one(q.status), page: Number(one(q.page)) || 1 }),
    publicSettings(),
  ]);
  return (
    <>
      <PageHead title="Customers" />
      <FilterBar
        search="Name, email or company"
        fields={[
          {
            name: "status",
            label: "Status",
            options: [
              ["", "Any"],
              ["active", "Active"],
              ["suspended", "Suspended"],
            ],
          },
        ]}
      />
      <Card>
        {r.rows.length ? (
          <>
            <Table
              caption="Customers"
              head={[
                "Name",
                "Email",
                "Joined",
                { label: "Orders", right: true },
                { label: "Spent (test)", right: true },
                "Role",
                "Status",
              ]}
            >
              {r.rows.map((c) => (
                <tr key={c.id}>
                  <Td>
                    <Link className="link font-medium" href={`/admin/customers/${c.id}`}>
                      {c.full_name || "No name"}
                    </Link>
                    {c.company && <span className="block text-sm text-mute-ink">{c.company}</span>}
                  </Td>
                  <Td>{c.email}</Td>
                  <Td className="num">{date(c.created_at)}</Td>
                  <Td right>{c.orders}</Td>
                  <Td right>{money(c.spent, s.currency, s.locale)}</Td>
                  <Td>{c.role === "admin" ? "Administrator" : "Customer"}</Td>
                  <Td>
                    <Badge status={c.status} />
                  </Td>
                </tr>
              ))}
            </Table>
            <Pager
              {...r}
              href={(p) =>
                `/admin/customers?${new URLSearchParams({ ...(one(q.q) ? { q: one(q.q)! } : {}), ...(one(q.status) ? { status: one(q.status)! } : {}), page: String(p) })}`
              }
            />
          </>
        ) : (
          <Empty title="No customers match" body="Change or clear the search." />
        )}
      </Card>
    </>
  );
}
