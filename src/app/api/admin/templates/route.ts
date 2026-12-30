import { route } from "@/server/http/route";
import { templateSchema, saveTemplate } from "@/server/services/admin";
/** POST /api/admin/templates: Create or update a template. */
export const POST = route({ access: "admin", body: templateSchema }, async ({ user, body }) => ({
  id: await saveTemplate(user, body),
}));
