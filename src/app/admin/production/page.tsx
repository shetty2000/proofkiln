import type { Metadata } from "next";
import Link from "next/link";
import { buttonStyles } from "@/components/ui/button";
import { Badge, Card, CardHead, Empty, PageHead, Table, Td } from "@/components/ui/display";
import { bytes, dateTime } from "@/lib/format";
import { requirePageAdmin } from "@/server/auth";
import { asUser } from "@/server/db";
import { recentFiles } from "@/server/services/production";
export const metadata: Metadata = { title: "Files and CSV" };
/** Print files and CSV jobs across all orders. */
export default async function Page() {
  const u = await requirePageAdmin("/admin/production");
  const files = await recentFiles(u);
  const jobs = await asUser(u.id, (q) =>
    q<{
      order_id: string;
      order_no: string;
      product_name: string;
      file_name: string;
      status: string;
      total_rows: number;
      valid_rows: number;
      done: number;
    }>(
      "select o.id as order_id, o.order_no, i.product_name, c.file_name, c.status, c.total_rows, c.valid_rows, (select count(*)::int from csv_records r where r.import_id = c.id and r.status = 'generated') as done from csv_imports c join order_items i on i.csv_import_id = c.id join orders o on o.id = i.order_id where o.status <> 'cancelled' order by o.placed_at desc limit 100",
    ),
  );
  return (
    <>
      <PageHead
        title="Files and CSV"
        intro="Print files made from approved proofs, and the lists behind personalised jobs."
      />
      <Card className="mb-8">
        <CardHead title="CSV jobs" />
        {jobs.length ? (
          <Table
            caption="CSV jobs"
            head={["Order", "Product", "List", { label: "Generated", right: true }, "Status"]}
          >
            {jobs.map((j) => (
              <tr key={j.order_id + j.file_name}>
                <Td>
                  <Link className="link whitespace-nowrap font-medium" href={`/admin/orders/${j.order_id}`}>
                    {j.order_no}
                  </Link>
                </Td>
                <Td>{j.product_name}</Td>
                <Td>{j.file_name}</Td>
                <Td right>
                  {j.done} of {j.valid_rows}
                </Td>
                <Td>
                  <Badge status={j.status} />
                </Td>
              </tr>
            ))}
          </Table>
        ) : (
          <p className="p-5 text-mute-ink">No personalised orders yet.</p>
        )}
      </Card>
      <Card>
        <CardHead title="Print files" />
        {files.length ? (
          <Table
            caption="Print files"
            head={["File", "Order", "Proof", { label: "Size", right: true }, "Made", ""]}
          >
            {files.map((f) => (
              <tr key={f.id}>
                <Td className="break-all">{f.file_name}</Td>
                <Td>
                  <Link className="link" href={`/admin/orders/${f.order_id}`}>
                    {f.order_no}
                  </Link>
                </Td>
                <Td className="num">v{f.version}</Td>
                <Td right>{bytes(f.size_bytes)}</Td>
                <Td className="num whitespace-nowrap">{dateTime(f.created_at)}</Td>
                <Td right>
                  <a
                    className={buttonStyles({ size: "sm", variant: "outline" })}
                    href={`/api/admin/files/${f.id}`}
                  >
                    Download
                  </a>
                </Td>
              </tr>
            ))}
          </Table>
        ) : (
          <Empty
            title="No print files yet"
            body="They are generated from an order after the customer approves its proof."
            href="/admin/pipeline"
            action="Open the pipeline"
          />
        )}
      </Card>
    </>
  );
}
