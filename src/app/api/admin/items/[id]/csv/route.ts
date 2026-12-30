import { z } from "zod";
import { route } from "@/server/http/route";
import { processCsv } from "@/server/services/production";
export const maxDuration = 60;
/** Works for a few seconds, then reports progress. Call again until `remaining` is 0. */
export const POST = route(
  { access: "admin", body: z.object({ retryFailed: z.boolean().default(false) }) },
  ({ user, params, body }) => processCsv(user, params.id, body),
);
