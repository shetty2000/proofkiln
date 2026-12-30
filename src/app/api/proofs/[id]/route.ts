import { route } from "@/server/http/route";
import { getProof } from "@/server/services/proofs";
/** GET /api/proofs/[id]: One proof with its history. */
export const GET = route({ access: "user" }, ({ user, params }) => getProof(user, params.id));
