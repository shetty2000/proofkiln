import { z } from "zod";
import { docSchema } from "@/lib/artwork/types";
import { fileResponse, route } from "@/server/http/route";
import { configSchema, livePreview } from "@/server/services/designs";
/** Draws the document with the print renderer, so the customer sees what the press will see. */
export const POST = route(
  {
    access: "user",
    body: z.object({ productId: z.uuid(), config: configSchema, doc: docSchema }),
    limit: { max: 120, windowSec: 600, by: "user" },
  },
  async ({ user, body }) =>
    fileResponse(
      await livePreview(user, body.productId, body.config, body.doc),
      "image/png",
      "preview.png",
      true,
    ),
);
