import { route } from "@/server/http/route";
import { listDesigns, saveDesign, saveDesignSchema } from "@/server/services/designs";
/** GET /api/designs: List, or save a new version. */
export const GET = route({ access: "user" }, ({ user }) => listDesigns(user));
/** POST /api/designs: List, or save a new version. */
export const POST = route(
  { access: "user", body: saveDesignSchema, limit: { max: 120, windowSec: 600, by: "user" } },
  ({ user, body }) => saveDesign(user, body),
);
