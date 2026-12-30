import { z } from "zod";
import { route } from "@/server/http/route";
import { decideProof } from "@/server/services/proofs";
/** POST /api/proofs/[id]/decision: Approve or request changes. */
export const POST = route(
  {
    access: "user",
    body: z.object({
      action: z.enum(["approved", "changes_requested"]),
      comment: z.string().max(2000).default(""),
    }),
  },
  ({ user, params, body }) => decideProof(user, params.id, body.action, body.comment),
);
