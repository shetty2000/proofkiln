import { route } from "@/server/http/route";
import { listCategories, listProducts } from "@/server/services/catalogue";
/** GET /api/products: Divisions and products. */
export const GET = route({ access: "public" }, async ({ query }) => ({
  categories: await listCategories(),
  products: await listProducts({
    category: query.get("category") ?? undefined,
    featured: query.get("featured") === "true",
  }),
}));
