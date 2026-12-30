import { z } from "zod";
import { route } from "@/server/http/route";
import { setArchived } from "@/server/services/production";
/** POST /api/admin/orders/[id]/archive: Archive or restore. */
export const POST = route(
  { access: "admin", body: z.object({ archived: z.boolean() }) },
  async ({ user, params, body }) => {
    await setArchived(user, params.id, body.archived);
    return { ok: true };
  },
);
