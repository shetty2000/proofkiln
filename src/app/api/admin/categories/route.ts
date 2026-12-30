import { route } from "@/server/http/route";
import { categorySchema, saveCategory } from "@/server/services/admin";
/** POST /api/admin/categories: Create or update a division. */
export const POST = route({ access: "admin", body: categorySchema }, async ({ user, body }) => ({
  id: await saveCategory(user, body),
}));
