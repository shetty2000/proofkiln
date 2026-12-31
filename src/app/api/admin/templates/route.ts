import { route } from "@/server/http/route";
import { templateSchema, saveTemplate } from "@/server/services/admin";
import { catalogueChanged } from "@/server/services/catalogue";
/** POST /api/admin/templates: Create or update a template. */
export const POST = route({ access: "admin", body: templateSchema }, async ({ user, body }) => {
  const id = await saveTemplate(user, body);
  catalogueChanged();
  return { id };
});
