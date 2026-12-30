import { z } from "zod";
import { route } from "@/server/http/route";
import { payOrder } from "@/server/services/orders";
/** SIMULATED payment. Accepts an outcome, never card data. */
export const POST = route(
  {
    access: "user",
    body: z.object({ outcome: z.enum(["success", "declined", "cancelled"]) }),
    limit: { max: 30, windowSec: 600, by: "user" },
  },
  ({ user, params, body }) => payOrder(user, params.id, body.outcome),
);
