import { route } from "@/server/http/route";
import { cancelOrder, getOrder } from "@/server/services/orders";
/** GET /api/orders/[id]: One order. DELETE cancels it while unpaid. */
export const GET = route({ access: "user" }, ({ user, params }) => getOrder(user, params.id));
/** Cancels an unpaid order. */
export const DELETE = route({ access: "user" }, async ({ user, params }) => {
  await cancelOrder(user, params.id);
  return { ok: true };
});
