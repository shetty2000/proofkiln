import { route } from "@/server/http/route";
import { categorySchema, saveCategory } from "@/server/services/admin";
import { catalogueChanged } from "@/server/services/catalogue";
/** POST /api/admin/categories: Create or update a division. */
export const POST = route({ access: "admin", body: categorySchema }, async ({ user, body }) => {
  const id = await saveCategory(user, body);
  catalogueChanged();
  return { id };
});
