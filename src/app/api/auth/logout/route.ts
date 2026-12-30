import { logout } from "@/server/auth";
import { route } from "@/server/http/route";
/** POST /api/auth/logout: Log out. */
export const POST = route({ access: "public" }, async () => {
  await logout();
  return { ok: true };
});
