import { z } from "zod";
import { resetPassword } from "@/server/auth";
import { route } from "@/server/http/route";
/** POST /api/auth/reset: Set a new password. */
export const POST = route(
  {
    access: "public",
    body: z.object({
      password: z.string().min(10, "Use at least 10 characters").max(200),
      token: z.string().max(200).optional(),
    }),
    limit: { max: 20, windowSec: 3600 },
  },
  async ({ body }) => {
    await resetPassword(body.password, body.token);
    return { ok: true };
  },
);
