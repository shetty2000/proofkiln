import { z } from "zod";
import { resetPassword } from "@/server/auth";
import { dropTicket } from "@/server/auth/reset";
import { route } from "@/server/http/route";
import { passwordChanged } from "@/server/services/notifications";
/** POST /api/auth/reset: Set a new password after opening a reset link. Does not log in. */
export const POST = route(
  {
    access: "public",
    body: z.object({ password: z.string().min(10, "Use at least 10 characters").max(200) }),
    limit: { max: 20, windowSec: 3600 },
  },
  async ({ body }) => {
    await passwordChanged(await resetPassword(body.password));
    return { ok: true };
  },
);
/** DELETE /api/auth/reset: Give up the reset, so the link cannot be used by the next person here. */
export const DELETE = route({ access: "public" }, async () => {
  await dropTicket();
  return { ok: true };
});
