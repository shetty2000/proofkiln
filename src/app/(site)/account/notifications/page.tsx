import type { Metadata } from "next";
import Link from "next/link";
import { Action } from "@/components/action";
import { Card, Empty, PageHead } from "@/components/ui/display";
import { dateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { requirePageUser } from "@/server/auth";
import { listNotifications } from "@/server/services/notifications";
export const metadata: Metadata = { title: "Notifications" };
/** The customer's notifications, newest first. */
export default async function Page() {
  const u = await requirePageUser("/account/notifications");
  const all = await listNotifications(u);
  return (
    <>
      <PageHead title="Notifications">
        {all.some((n) => !n.read_at) && (
          <Action url="/api/notifications" size="md">
            Mark all as read
          </Action>
        )}
      </PageHead>
      <Card>
        {all.length ? (
          <ul className="divide-y divide-line">
            {all.map((n) => (
              <li key={n.id} className="flex gap-4 px-5 py-4">
                <span
                  className={cn("mt-2.5 size-2 shrink-0 rounded-full", n.read_at ? "bg-ink/15" : "bg-copper")}
                >
                  <span className="sr-only">{n.read_at ? "Read" : "Unread"}</span>
                </span>
                <div>
                  <Link href={n.link || "#"} className={cn("hover:underline", !n.read_at && "font-medium")}>
                    {n.title}
                  </Link>
                  <p className="whitespace-pre-line text-[0.9375rem] text-mute-ink">{n.body}</p>
                  <p className="num mt-1 text-sm text-mute-ink">{dateTime(n.created_at)}</p>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <Empty title="No notifications" body="Proofs, approvals and order progress show up here." />
        )}
      </Card>
    </>
  );
}
