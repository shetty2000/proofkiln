import { z } from "zod";
import { STAGES } from "@/lib/types";
import { route } from "@/server/http/route";
import { advance } from "@/server/services/production";
/** POST /api/admin/orders/[id]/stage: Move a job one stage. */
export const POST = route(
  { access: "admin", body: z.object({ to: z.enum(STAGES), note: z.string().trim().max(500).default("") }) },
  async ({ user, params, body }) => {
    await advance(user, params.id, body.to, body.note);
    return { ok: true };
  },
);
