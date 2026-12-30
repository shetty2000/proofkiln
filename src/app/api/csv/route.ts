import { z } from "zod";
import { route } from "@/server/http/route";
import { createImport } from "@/server/services/csv";
/** POST /api/csv: Start a merge from an uploaded list. */
export const POST = route(
  {
    access: "user",
    body: z.object({ uploadId: z.uuid(), designVersionId: z.uuid() }),
    limit: { max: 30, windowSec: 600, by: "user" },
  },
  ({ user, body }) => createImport(user, body),
);
