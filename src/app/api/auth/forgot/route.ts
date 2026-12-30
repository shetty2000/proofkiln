import { BRAND } from "@/lib/brand";
import { z } from "zod";
import { requestReset } from "@/server/auth";
import { route } from "@/server/http/route";
import { notify } from "@/server/services/notifications";
/** Same answer whether or not the address exists, so accounts cannot be discovered here. */
export const POST = route(
  {
    access: "public",
    body: z.object({ email: z.email("Enter a valid email") }),
    limit: { max: 10, windowSec: 3600 },
  },
  async ({ body }) => {
    const r = await requestReset(body.email);
    if (r)
      await notify(r.userId, {
        event: "password_reset",
        title: `Reset your ${BRAND} password`,
        body: "Use the button below to choose a new password. The link works once and expires in an hour. If you did not ask for this, ignore this email.",
        link: r.link,
        emailOnly: true,
        cta: "Choose a new password",
      });
    return { ok: true };
  },
);
