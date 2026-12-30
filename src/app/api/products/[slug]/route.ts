import { route } from "@/server/http/route";
import { getProductBySlug, listTemplates } from "@/server/services/catalogue";
/** GET /api/products/[slug]: One product with templates. */
export const GET = route({ access: "public" }, async ({ params }) => {
  const product = await getProductBySlug(params.slug);
  return { product, templates: await listTemplates(product.id) };
});
