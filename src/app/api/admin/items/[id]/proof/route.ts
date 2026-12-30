import { z } from "zod";
import { route } from "@/server/http/route";
import { sendProof } from "@/server/services/proofs";
export const maxDuration = 60;
/** POST /api/admin/items/[id]/proof: Issue the next proof version. */
export const POST = route(
  {
    access: "admin",
    body: z.object({
      note: z.string().trim().max(1000).default(""),
      artwork: z.enum(["ordered", "latest", "upload"]),
      uploadId: z.uuid().optional(),
    }),
  },
  ({ user, params, body }) => sendProof(user, params.id, body),
);
