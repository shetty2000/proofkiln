import { z } from "zod";
import { followDashboardLink } from "@/server/auth";
import { route } from "@/server/http/route";
/** POST /api/auth/link: Open a reset link sent from the Supabase dashboard. Does not log in. */
export const POST = route(
  {
    access: "public",
    body: z.object({ accessToken: z.string().min(1).max(8000) }),
    limit: { max: 30, windowSec: 900 },
  },
  async ({ body }) => {
    await followDashboardLink(body.accessToken);
    return { ok: true };
  },
);
