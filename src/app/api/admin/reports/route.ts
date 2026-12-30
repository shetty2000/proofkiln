import { route } from "@/server/http/route";
import { report } from "@/server/services/reports";
import { readRange } from "@/lib/range";
/** GET /api/admin/reports: Figures for a date range. */
export const GET = route({ access: "admin" }, ({ user, query }) =>
  report(user, readRange(query.get("from"), query.get("to"))),
);
