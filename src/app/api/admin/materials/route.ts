import { route } from "@/server/http/route";
import { materialSchema, saveMaterial } from "@/server/services/admin";
import { catalogueChanged } from "@/server/services/catalogue";
/** POST /api/admin/materials: Create or update a material. */
export const POST = route({ access: "admin", body: materialSchema }, async ({ user, body }) => {
  const id = await saveMaterial(user, body);
  catalogueChanged();
  return { id };
});
