import { fileResponse, route } from "@/server/http/route";
import { previewRow } from "@/server/services/csv";
/** GET /api/csv/[id]/preview: One row drawn. ?row=5. */
export const GET = route({ access: "user" }, async ({ user, params, query }) =>
  fileResponse(
    await previewRow(user, params.id, Math.max(1, Math.trunc(Number(query.get("row")) || 1))),
    "image/png",
    "row.png",
    true,
  ),
);
