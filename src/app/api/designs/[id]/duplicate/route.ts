import { route } from "@/server/http/route";
import { duplicateDesign } from "@/server/services/designs";
/** POST /api/designs/[id]/duplicate: Copy a design. */
export const POST = route(
  { access: "user", limit: { max: 60, windowSec: 600, by: "user" } },
  ({ user, params }) => duplicateDesign(user, params.id),
);
