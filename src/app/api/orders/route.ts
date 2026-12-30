import { route } from "@/server/http/route";
import { listOrders } from "@/server/services/orders";
/** GET /api/orders: Own orders. */
export const GET = route({ access: "user" }, ({ user, query }) =>
  listOrders(
    user,
    {
      q: query.get("q") ?? undefined,
      status: query.get("status") ?? undefined,
      page: Number(query.get("page")) || 1,
    },
    "mine",
  ),
);
