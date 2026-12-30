import { z } from "zod";
import { route } from "@/server/http/route";
import { createUpload } from "@/server/services/uploads";
/** POST /api/uploads: Step 1: reserve an upload. */
export const POST = route(
  {
    access: "user",
    body: z.object({
      name: z.string().min(1).max(255),
      size: z.number().int(),
      purpose: z.enum(["artwork", "image", "csv"]),
    }),
    limit: { max: 60, windowSec: 600, by: "user" },
  },
  ({ user, body }) => createUpload(user, body),
);
