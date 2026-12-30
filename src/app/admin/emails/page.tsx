import type { Metadata } from "next";
import { EmailPreview } from "@/components/admin/simple-forms";
import { Badge, Card, Empty, Notice, PageHead, Table, Td } from "@/components/ui/display";
import { dateTime } from "@/lib/format";
import { requirePageAdmin } from "@/server/auth";
import { env } from "@/server/env";
import { listEmails } from "@/server/services/admin";
export const metadata: Metadata = { title: "Emails" };
/** Every email the platform wrote and whether it was sent. */
export default async function Page() {
  await requirePageAdmin("/admin/emails");
  const all = await listEmails();
  return (
    <>
      <PageHead title="Emails" intro="Every message the platform wrote, and whether it was really sent." />
      {env().EMAIL_PROVIDER === "log" && (
        <Notice tone="wait" className="mb-6">
          No email provider is connected, so nothing is sent. Open a message here to read it or follow its
          link.
        </Notice>
      )}
      <Card>
        {all.length ? (
          <Table caption="Emails" head={["Subject", "To", "Status", "Written", ""]}>
            {all.map((e) => (
              <tr key={e.id}>
                <Td className="font-medium">
                  {e.subject}
                  {e.error && <span className="block text-sm font-normal text-bad">{e.error}</span>}
                </Td>
                <Td>{e.recipient}</Td>
                <Td>
                  <Badge status={e.status} />
                </Td>
                <Td className="num whitespace-nowrap">{dateTime(e.created_at)}</Td>
                <Td right>
                  <EmailPreview id={e.id} subject={e.subject} />
                </Td>
              </tr>
            ))}
          </Table>
        ) : (
          <Empty
            title="No emails yet"
            body="They are written when people register, order and approve proofs."
          />
        )}
      </Card>
    </>
  );
}
