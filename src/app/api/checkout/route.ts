import { z } from "zod";
import { route } from "@/server/http/route";
import { billingSchema, createOrder } from "@/server/services/orders";
/** Creates the order from the server-side basket. The browser's total is only compared, never used. */
export const POST = route(
  {
    access: "user",
    body: z.object({
      billing: billingSchema,
      expectedTotalMinor: z.number().int(),
      saveBilling: z.boolean().default(false),
    }),
    limit: { max: 30, windowSec: 600, by: "user" },
  },
  ({ user, body }) => createOrder(user, body),
);
