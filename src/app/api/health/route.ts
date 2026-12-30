import { route } from "@/server/http/route";
import { asAnon } from "@/server/db";
import { env } from "@/server/env";
/** GET /api/health: Status and which backend is active. */
export const GET = route({ access: "public" }, async () => {
  await asAnon((q) => q("select 1 from product_categories limit 1"));
  return { ok: true, backend: env().mode, email: env().EMAIL_PROVIDER };
});
