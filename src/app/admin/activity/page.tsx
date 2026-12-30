import type { Metadata } from "next";
import { Card, CardHead, PageHead, Table, Td } from "@/components/ui/display";
import { dateTime } from "@/lib/format";
import { requirePageAdmin } from "@/server/auth";
import { listAudit, listMessages } from "@/server/services/admin";
export const metadata: Metadata = { title: "Activity and messages" };
/** Contact form messages and the log of administrator actions. */
export default async function Page() {
  await requirePageAdmin("/admin/activity");
  const [log, msgs] = await Promise.all([listAudit(), listMessages()]);
  return (
    <>
      <PageHead title="Activity and messages" />
      <Card className="mb-8">
        <CardHead title="Messages from the contact form" />
        {msgs.length ? (
          <ul className="divide-y divide-line">
            {msgs.map((m) => (
              <li key={m.id} className="p-5">
                <p>
                  <span className="font-medium">{m.name}</span>,{" "}
                  <a className="link" href={`mailto:${m.email}`}>
                    {m.email}
                  </a>{" "}
                  <span className="num text-sm text-mute-ink">{dateTime(m.created_at)}</span>
                </p>
                <p className="text-sm text-mute-ink">{m.topic}</p>
                <p className="mt-2 max-w-3xl whitespace-pre-line">{m.message}</p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="p-5 text-mute-ink">No messages yet.</p>
        )}
      </Card>
      <Card>
        <CardHead title="Administrator activity" />
        {log.length ? (
          <Table caption="Activity" head={["When", "Who", "Action", "Detail"]}>
            {log.map((a) => (
              <tr key={a.id}>
                <Td className="num whitespace-nowrap">{dateTime(a.created_at)}</Td>
                <Td>{a.actor ?? "System"}</Td>
                <Td>{a.action}</Td>
                <Td className="max-w-lg truncate text-sm text-mute-ink">
                  {Object.entries(a.detail)
                    .filter(([, v]) => typeof v !== "object")
                    .map(([k, v]) => `${k}: ${v}`)
                    .join(", ")}
                </Td>
              </tr>
            ))}
          </Table>
        ) : (
          <p className="p-5 text-mute-ink">Changes made in this console are listed here.</p>
        )}
      </Card>
    </>
  );
}
