import { BRAND } from "@/lib/brand";
import "server-only";
import { asService, asUser } from "../db";
import { siteUrl } from "../env";
import { sendEmail } from "../email";
import type { SessionUser } from "../auth";

/** Things people are told about. */
export type NotifyEvent =
  | "registration"
  | "password_reset"
  | "password_changed"
  | "order_confirmation"
  | "payment_simulated"
  | "payment_failed"
  | "proof_ready"
  | "proof_approved"
  | "changes_requested"
  | "order_status"
  | "production_complete";
/** One notification. */
export interface Message {
  event: NotifyEvent;
  title: string;
  body: string;
  link: string;
  emailOnly?: boolean;
  cta?: string;
}

/**
 * In-app notification plus email. Runs after the business transaction has committed and
 * never throws: a mail outage must not undo an order. Failures are recorded on the email row.
 */
export async function notify(userId: string, m: Message) {
  try {
    const [u] = await asService((q) =>
      q<{ email: string; full_name: string }>("select email, full_name from profiles where id = $1", [
        userId,
      ]),
    );
    if (!u) return;
    if (!m.emailOnly)
      await asService((q) =>
        q("insert into notifications (user_id, event, title, body, link) values ($1,$2,$3,$4,$5)", [
          userId,
          m.event,
          m.title,
          m.body,
          m.link,
        ]),
      );
    await sendEmail({
      userId,
      to: u.email,
      event: m.event,
      subject: m.title,
      name: u.full_name,
      body: m.body,
      url: m.link.startsWith("http") ? m.link : siteUrl() + m.link,
      cta: m.cta ?? `Open ${BRAND}`,
    });
  } catch (e) {
    console.error(`[notify] ${m.event}`, e);
  }
}
/** Tells a person that their password changed, in case it was not them. */
export const passwordChanged = (userId: string) =>
  notify(userId, {
    event: "password_changed",
    title: "Your password was changed",
    body: "Every device that was logged in before has been logged out. If this was not you, reset your password now and contact us.",
    link: "/account/password",
    cta: "Check your account",
  });
/** Tells every active administrator. */
export async function notifyAdmins(m: Message) {
  const admins = await asService((q) =>
    q<{ id: string }>("select id from profiles where role = 'admin' and status = 'active'"),
  ).catch(() => []);
  for (const a of admins) await notify(a.id, m);
}
/** A stored notification. */
export interface NotificationRow {
  id: string;
  event: string;
  title: string;
  body: string;
  link: string;
  read_at: string | null;
  created_at: string;
}
/** The person's notifications, newest first. */
export const listNotifications = (u: SessionUser, limit = 50) =>
  asUser(u.id, (q) =>
    q<NotificationRow>(
      "select id, event, title, body, link, read_at, created_at from notifications where user_id = $1 order by created_at desc limit $2",
      [u.id, limit],
    ),
  );
/** Number of unread notifications. */
export const unreadCount = async (u: SessionUser) =>
  (
    await asUser(u.id, (q) =>
      q<{ n: number }>(
        "select count(*)::int as n from notifications where user_id = $1 and read_at is null",
        [u.id],
      ),
    )
  )[0].n;
/** Marks every notification as read. */
export const markAllRead = (u: SessionUser) =>
  asService((q) =>
    q("update notifications set read_at = now() where user_id = $1 and read_at is null", [u.id]),
  );

/** Records an administrator action. */
export async function audit(
  actor: SessionUser | null,
  action: string,
  entity: string,
  entityId: string | null,
  detail: Record<string, unknown> = {},
) {
  await asService((q) =>
    q(
      "insert into audit_logs (actor_id, action, entity, entity_id, detail) values ($1,$2,$3,$4,$5::text::jsonb)",
      [actor?.id ?? null, action, entity, entityId, JSON.stringify(detail)],
    ),
  );
}
