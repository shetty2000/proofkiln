import Link from "next/link";
import { date, money } from "@/lib/format";
import type { OrderRow } from "@/server/services/orders";
import { Badge, Table, Td } from "../ui/display";
/** Table of orders used on the overview, search, archive and customer pages. */
export function OrderTable({ rows, extra }: { rows: OrderRow[]; extra?: (o: OrderRow) => React.ReactNode }) {
  return (
    <Table
      caption="Orders"
      className="lg:min-w-[980px]"
      head={[
        "Order",
        "Customer",
        "Product",
        "Date",
        { label: "Amount", right: true },
        "Payment",
        "Proof",
        "Stage",
        "Files",
        ...(extra ? [""] : []),
      ]}
    >
      {rows.map((o) => (
        <tr key={o.id}>
          <Td>
            <Link className="link whitespace-nowrap font-medium" href={`/admin/orders/${o.id}`}>
              {o.order_no}
            </Link>
          </Td>
          <Td>
            <Link className="hover:underline" href={`/admin/customers/${o.user_id}`}>
              {o.customer_name || o.customer_email}
            </Link>
          </Td>
          <Td className="max-w-52">{o.products}</Td>
          <Td className="num whitespace-nowrap">{date(o.placed_at)}</Td>
          <Td right>{money(o.total_minor, o.currency)}</Td>
          <Td>
            <Badge status={o.payment_status} />
          </Td>
          <Td>
            <Badge status={o.proof_status} />
          </Td>
          <Td>
            <Badge status={o.status === "cancelled" ? "cancelled" : o.stage} />
          </Td>
          <Td>
            {o.unlocked ? <Badge status="approved">Unlocked</Badge> : <Badge status="none">Locked</Badge>}
          </Td>
          {extra && <Td right>{extra(o)}</Td>}
        </tr>
      ))}
    </Table>
  );
}
