import { fileResponse, route } from "@/server/http/route";
import { errorReport } from "@/server/services/csv";
/** GET /api/csv/[id]/errors: Problem rows as CSV. */
export const GET = route({ access: "user" }, async ({ user, params }) =>
  fileResponse(
    Buffer.from(await errorReport(user, params.id)),
    "text/csv; charset=utf-8",
    "csv-problems.csv",
  ),
);
