import { route } from "@/server/http/route";
import { archiveDesign, getDesign } from "@/server/services/designs";
/** GET /api/designs/[id]: One design. DELETE removes it from the list. */
export const GET = route({ access: "user" }, ({ user, params }) => getDesign(user, params.id));
/** DELETE /api/designs/[id]: One design. DELETE removes it from the list. */
export const DELETE = route({ access: "user" }, async ({ user, params }) => {
  await archiveDesign(user, params.id);
  return { ok: true };
});
