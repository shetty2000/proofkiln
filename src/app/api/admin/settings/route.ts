import { route } from "@/server/http/route";
import { saveSettings, settingsSchema } from "@/server/services/admin";
/** PUT /api/admin/settings: Change settings. */
export const PUT = route({ access: "admin", body: settingsSchema }, async ({ user, body }) => {
  await saveSettings(user, body);
  return { ok: true };
});
