import { route } from "@/server/http/route";
import { pricingSchema, updatePricing } from "@/server/services/admin";
import { catalogueChanged } from "@/server/services/catalogue";
/** PUT /api/admin/pricing: Change prices and discounts. */
export const PUT = route({ access: "admin", body: pricingSchema }, async ({ user, body }) => {
  await updatePricing(user, body);
  catalogueChanged();
  return { ok: true };
});
