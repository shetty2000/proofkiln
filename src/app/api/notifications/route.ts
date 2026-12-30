import { route } from "@/server/http/route";
import { listNotifications, markAllRead } from "@/server/services/notifications";
/** GET /api/notifications: List, or POST to mark all read. */
export const GET = route({ access: "user" }, ({ user }) => listNotifications(user));
/** Marks everything as read. */
export const POST = route({ access: "user" }, async ({ user }) => {
  await markAllRead(user);
  return { ok: true };
});
