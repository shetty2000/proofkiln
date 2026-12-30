import { z } from "zod";
import { calculatePrice } from "@/lib/pricing";
import { route } from "@/server/http/route";
import { getProductById, publicSettings } from "@/server/services/catalogue";
import { assertConfig, configSchema } from "@/server/services/designs";
import { notFound } from "@/server/http/errors";
/** POST /api/pricing/quote: Price a configuration. */
export const POST = route(
  {
    access: "public",
    body: z.object({ productId: z.uuid(), config: configSchema }),
    limit: { max: 300, windowSec: 60 },
  },
  async ({ body }) => {
    const p = await getProductById(body.productId);
    if (p.status !== "active") throw notFound("Product");
    assertConfig(p, body.config);
    const s = await publicSettings();
    return { currency: s.currency, price: calculatePrice(p, body.config, s) };
  },
);
