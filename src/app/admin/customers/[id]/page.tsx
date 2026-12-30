import type { Metadata } from "next";
import Link from "next/link";
import { Action } from "@/components/action";
import { OrderTable } from "@/components/admin/order-table";
import { Badge, Card, CardHead, PageHead, Table, Td } from "@/components/ui/display";
import { date, dateTime } from "@/lib/format";
import { requirePageAdmin } from "@/server/auth";
import { orNotFound } from "@/server/page";
import { getCustomer } from "@/server/services/admin";
import { listOrders } from "@/server/services/orders";
export const metadata: Metadata = { title: "Customer" };
/** One customer: details, orders, designs, proofs, and account controls. */
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const u = await requirePageAdmin(`/admin/customers/${id}`);
  const c = await orNotFound(getCustomer(id));
  const o = await listOrders(u, { customer: id, pageSize: 50 }, "all");
  const self = c.id === u.id;
  const on = c.status === "active";
  const adm = c.role === "admin";
  const url = `/api/admin/customers/${id}`;
  return (
    <>
      <PageHead
        title={c.full_name || c.email}
        crumbs={[["Customers", "/admin/customers"], [c.full_name || c.email]]}
        intro={`Joined ${date(c.created_at)}`}
      >
        {!self && (
          <>
            <Action
              size="md"
              method="PATCH"
              url={url}
              body={{ status: on ? "suspended" : "active" }}
              success={on ? "Account suspended" : "Account reactivated"}
              confirm={
                on
                  ? {
                      title: "Suspend this account?",
                      description:
                        "They are logged out at once and cannot log in until you reactivate them. Their orders are kept.",
                      action: "Suspend account",
                      danger: true,
                    }
                  : undefined
              }
            >
              {on ? "Suspend account" : "Reactivate account"}
            </Action>
            <Action
              size="md"
              method="PATCH"
              url={url}
              body={{ role: adm ? "customer" : "admin" }}
              success="Role changed"
              confirm={{
                title: adm ? "Remove administrator access?" : "Make this person an administrator?",
                description: adm
                  ? "They keep their customer account but lose the production console."
                  : "They will see every customer, order and production file, and can change prices.",
                action: adm ? "Remove access" : "Give access",
                danger: true,
              }}
            >
              {adm ? "Remove admin access" : "Make administrator"}
            </Action>
          </>
        )}
      </PageHead>
      <div className="grid items-start gap-8 xl:grid-cols-[1fr_2.2fr]">
        <Card>
          <CardHead title="Details">
            <Badge status={c.status} />
          </CardHead>
          <dl className="grid grid-cols-[auto_1fr] gap-x-5 gap-y-1.5 p-5 text-[0.9375rem]">
            {[
              ["Email", c.email],
              ["Company", c.company || "None"],
              ["Phone", c.phone || "None"],
              ["Role", adm ? "Administrator" : "Customer"],
              [
                "Address",
                [c.billing?.line1, c.billing?.city, c.billing?.postcode].filter(Boolean).join(", ") || "None",
              ],
            ].map(([k, v]) => (
              <div key={k} className="contents">
                <dt className="text-mute-ink">{k}</dt>
                <dd className="break-words">{v}</dd>
              </div>
            ))}
          </dl>
        </Card>
        <div className="grid min-w-0 gap-8">
          <Card>
            <CardHead title="Orders" />
            {o.rows.length ? (
              <OrderTable rows={o.rows} />
            ) : (
              <p className="p-5 text-mute-ink">No orders yet.</p>
            )}
          </Card>
          <Card>
            <CardHead title="Designs" />
            {c.designs.length ? (
              <ul className="grid grid-cols-2 gap-4 p-5 sm:grid-cols-4">
                {c.designs.map((d) => (
                  <li key={d.id}>
                    <div className="thumb h-28 bg-warm-2 p-2">
                      <img
                        src={`/api/designs/versions/${d.version_id}/preview`}
                        alt=""
                        loading="lazy"
                        className="max-h-full max-w-full"
                      />
                    </div>
                    <p className="mt-2 truncate font-medium">{d.name}</p>
                    <p className="text-sm text-mute-ink">
                      {d.product_name}, v{d.current_version}
                    </p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="p-5 text-mute-ink">No designs yet.</p>
            )}
          </Card>
          <Card>
            <CardHead title="Proofs" />
            {c.proofs.length ? (
              <Table caption="Proofs" head={["Order", "Product", "Version", "Status", "Sent"]}>
                {c.proofs.map((p) => (
                  <tr key={p.id}>
                    <Td>
                      <Link className="link" href={`/admin/orders/${p.order_id}`}>
                        {p.order_no}
                      </Link>
                    </Td>
                    <Td>{p.product_name}</Td>
                    <Td className="num">v{p.version}</Td>
                    <Td>
                      <Badge status={p.status} />
                    </Td>
                    <Td className="num">{dateTime(p.created_at)}</Td>
                  </tr>
                ))}
              </Table>
            ) : (
              <p className="p-5 text-mute-ink">No proofs yet.</p>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}
