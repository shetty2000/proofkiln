import { z } from "zod";
import { route } from "@/server/http/route";
import { getImport, listRecords, setMapping } from "@/server/services/csv";
/** GET /api/csv/[id]: Rows, or PUT to match columns and check. */
export const GET = route({ access: "user" }, async ({ user, params, query }) => ({
  import: await getImport(user, params.id),
  records: await listRecords(user, params.id, {
    status: query.get("filter") === "issues" ? "issues" : undefined,
    limit: 25,
    offset: Math.max(0, Number(query.get("offset")) || 0),
  }),
}));
/** PUT /api/csv/[id]: Rows, or PUT to match columns and check. */
export const PUT = route(
  { access: "user", body: z.object({ mapping: z.record(z.string(), z.string()) }) },
  ({ user, params, body }) => setMapping(user, params.id, body.mapping),
);
