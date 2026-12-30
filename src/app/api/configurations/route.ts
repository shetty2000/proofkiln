import { route } from "@/server/http/route";
import { listConfigurations, saveConfigSchema, saveConfiguration } from "@/server/services/orders";
/** GET /api/configurations: Saved configurations and basket. */
export const GET = route({ access: "user" }, ({ user, query }) =>
  listConfigurations(user, query.get("basket") === "true"),
);
/** POST /api/configurations: Saved configurations and basket. */
export const POST = route({ access: "user", body: saveConfigSchema }, async ({ user, body }) => ({
  id: await saveConfiguration(user, body),
}));
