import { route } from "@/server/http/route";
import { listOrders } from "@/server/services/orders";
/** GET /api/admin/orders: Search orders. */
export const GET = route({ access: "admin" }, ({ user, query }) => {
  /** Reads one filter from the address; blank counts as not set. */
  const g = (k: string) => query.get(k) || undefined;
  return listOrders(
    user,
    {
      q: g("q"),
      status: g("status"),
      stage: g("stage"),
      category: g("category"),
      customer: g("customer"),
      from: g("from"),
      to: g("to"),
      page: Number(g("page")) || 1,
    },
    "all",
  );
});
