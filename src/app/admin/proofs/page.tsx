import type { Metadata } from "next";
import Link from "next/link";
import { FilterBar } from "@/components/filter-bar";
import { Badge, Card, Empty, PageHead, Table, Td } from "@/components/ui/display";
import { dateTime } from "@/lib/format";
import { requirePageAdmin } from "@/server/auth";
import { one, type Search } from "@/server/page";
import { listProofs } from "@/server/services/proofs";
export const metadata: Metadata = { title: "Proofs" };
/** Current proof of every order, filtered by status. */
export default async function Page({ searchParams }: { searchParams: Search }) {
  const u = await requirePageAdmin("/admin/proofs");
  const s = one((await searchParams).status);
  const all = (await listProofs(u, "all", s !== "superseded")).filter((p) => !s || p.status === s);
  return (
    <>
      <PageHead title="Proofs" intro="The current version of every proof. Open the order to revise one." />
      <FilterBar
        fields={[
          {
            name: "status",
            label: "Status",
            options: [
              ["", "Any"],
              ["pending_review", "Pending review"],
              ["changes_requested", "Changes requested"],
              ["approved", "Approved"],
              ["superseded", "Superseded"],
            ],
          },
        ]}
      />
      <Card>
        {all.length ? (
          <Table
            caption="Proofs"
            head={["Artwork", "Order", "Customer", "Product", "Version", "Status", "Sent"]}
          >
            {all.map((p) => (
              <tr key={p.id}>
                <Td>
                  <a
                    href={`/api/proofs/${p.id}/file?format=pdf`}
                    className="thumb h-14 w-20 bg-warm-2 p-1"
                    aria-label={`Download proof v${p.version} for ${p.order_no}`}
                  >
                    <img
                      src={`/api/proofs/${p.id}/file`}
                      alt=""
                      loading="lazy"
                      className="max-h-full max-w-full"
                    />
                  </a>
                </Td>
                <Td>
                  <Link className="link whitespace-nowrap font-medium" href={`/admin/orders/${p.order_id}`}>
                    {p.order_no}
                  </Link>
                </Td>
                <Td>{p.customer_name}</Td>
                <Td>{p.product_name}</Td>
                <Td className="num">v{p.version}</Td>
                <Td>
                  <Badge status={p.status} />
                </Td>
                <Td className="num whitespace-nowrap">{dateTime(p.created_at)}</Td>
              </tr>
            ))}
          </Table>
        ) : (
          <Empty
            title="No proofs here"
            body="Proofs are sent from an order once its artwork has been checked."
            href="/admin/pipeline"
            action="Open the pipeline"
          />
        )}
      </Card>
    </>
  );
}
