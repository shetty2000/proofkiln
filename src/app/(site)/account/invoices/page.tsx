import type { Metadata } from "next";
import Link from "next/link";
import { Card, Empty, PageHead, Table, Td } from "@/components/ui/display";
import { date, money } from "@/lib/format";
import { requirePageUser } from "@/server/auth";
import { listInvoices } from "@/server/services/invoices";
export const metadata: Metadata = { title: "Invoices" };
/** List of invoices and receipts to download. */
export default async function Page() {
  const u = await requirePageUser("/account/invoices");
  const all = await listInvoices(u);
  return (
    <>
      <PageHead
        title="Invoices and receipts"
        intro="Payments here are simulated, and each document says so."
      />
      <Card>
        {all.length ? (
          <Table
            caption="Invoices"
            head={[
              "Invoice",
              "Order",
              "Date",
              { label: "Total", right: true },
              { label: "Download", right: true },
            ]}
          >
            {all.map((i) => (
              <tr key={i.id}>
                <Td className="font-medium">{i.invoice_no}</Td>
                <Td>
                  <Link className="link" href={`/account/orders/${i.order_id}`}>
                    {i.order_no}
                  </Link>
                </Td>
                <Td className="num">{date(i.issued_at)}</Td>
                <Td right>{money(i.total_minor, i.currency)}</Td>
                <Td right>
                  <a className="link" href={`/api/orders/${i.order_id}/invoice`}>
                    Invoice
                  </a>{" "}
                  <a className="link ml-4" href={`/api/orders/${i.order_id}/invoice?type=receipt`}>
                    Receipt
                  </a>
                </Td>
              </tr>
            ))}
          </Table>
        ) : (
          <Empty
            title="No invoices yet"
            body="One is created for every order when it is paid."
            href="/products"
            action="Browse products"
          />
        )}
      </Card>
    </>
  );
}
