import { route } from "@/server/http/route";
import { listProofs } from "@/server/services/proofs";
/** GET /api/proofs: Own proofs. */
export const GET = route({ access: "user" }, ({ user }) => listProofs(user, "mine"));
