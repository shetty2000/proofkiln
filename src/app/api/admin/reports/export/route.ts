import { BRAND_SLUG } from "@/lib/brand";
import { readRange } from "@/lib/range";
import { fileResponse, route } from "@/server/http/route";
import { exportOrders } from "@/server/services/reports";
/** GET /api/admin/reports/export: Orders as CSV. ?format=xero for Xero columns. */
export const GET = route({ access: "admin" }, async ({ user, query }) => {
  const r = readRange(query.get("from"), query.get("to"));
  const f = query.get("format") === "xero" ? "xero" : "orders";
  return fileResponse(
    Buffer.from(await exportOrders(user, r, f)),
    "text/csv; charset=utf-8",
    `${BRAND_SLUG}-${f}-${r.from}-to-${r.to}.csv`,
  );
});
