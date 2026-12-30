import { z } from "zod";
import { route } from "@/server/http/route";
import { getCustomer, updateCustomer } from "@/server/services/admin";
/** GET /api/admin/customers/[id]: Details, or change role and status. */
export const GET = route({ access: "admin" }, ({ params }) => getCustomer(params.id));
/** PATCH /api/admin/customers/[id]: Details, or change role and status. */
export const PATCH = route(
  {
    access: "admin",
    body: z.object({
      status: z.enum(["active", "suspended"]).optional(),
      role: z.enum(["customer", "admin"]).optional(),
    }),
  },
  async ({ user, params, body }) => {
    await updateCustomer(user, params.id, body);
    return { ok: true };
  },
);
