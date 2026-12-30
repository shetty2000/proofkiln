import { route } from "@/server/http/route";
import { listCustomers } from "@/server/services/admin";
/** GET /api/admin/customers: Search customers. */
export const GET = route({ access: "admin" }, ({ query }) =>
  listCustomers({
    q: query.get("q") ?? undefined,
    status: query.get("status") ?? undefined,
    page: Number(query.get("page")) || 1,
  }),
);
