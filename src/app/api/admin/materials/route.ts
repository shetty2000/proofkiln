import { route } from "@/server/http/route";
import { materialSchema, saveMaterial } from "@/server/services/admin";
/** POST /api/admin/materials: Create or update a material. */
export const POST = route({ access: "admin", body: materialSchema }, async ({ user, body }) => ({
  id: await saveMaterial(user, body),
}));
