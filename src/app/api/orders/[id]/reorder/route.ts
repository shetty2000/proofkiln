import { route } from "@/server/http/route";
import { reorder } from "@/server/services/orders";
/** POST /api/orders/[id]/reorder: Copy a past order into the basket. */
export const POST = route(
  { access: "user", limit: { max: 30, windowSec: 600, by: "user" } },
  ({ user, params }) => reorder(user, params.id),
);
