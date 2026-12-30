import { route } from "@/server/http/route";
import { pricingSchema, updatePricing } from "@/server/services/admin";
/** PUT /api/admin/pricing: Change prices and discounts. */
export const PUT = route({ access: "admin", body: pricingSchema }, async ({ user, body }) => {
  await updatePricing(user, body);
  return { ok: true };
});
