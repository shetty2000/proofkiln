import { z } from "zod";
import { changePassword } from "@/server/auth";
import { route } from "@/server/http/route";
import { passwordChanged } from "@/server/services/notifications";
/** POST /api/profile/password: Change the password. Needs the current one. */
export const POST = route(
  {
    access: "user",
    body: z.object({
      current: z.string().min(1, "Enter your current password").max(200),
      password: z.string().min(10, "Use at least 10 characters").max(200),
    }),
    limit: { max: 10, windowSec: 900, by: "user" },
  },
  async ({ user, body }) => {
    await changePassword(user, body.current, body.password);
    await passwordChanged(user.id);
    return { ok: true };
  },
);
