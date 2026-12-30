import { z } from "zod";
import { route } from "@/server/http/route";
import { removeConfiguration, setInBasket } from "@/server/services/orders";
/** PATCH /api/configurations/[id]: Move in or out of the basket, or delete. */
export const PATCH = route(
  { access: "user", body: z.object({ inBasket: z.boolean() }) },
  async ({ user, params, body }) => {
    if (body.inBasket) await setInBasket(user, params.id);
    else await removeConfiguration(user, params.id, true);
    return { ok: true };
  },
);
/** DELETE /api/configurations/[id]: Move in or out of the basket, or delete. */
export const DELETE = route({ access: "user" }, async ({ user, params }) => {
  await removeConfiguration(user, params.id, false);
  return { ok: true };
});
