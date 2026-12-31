import { route } from "@/server/http/route";
import { productSchema, saveProduct } from "@/server/services/admin";
import { catalogueChanged } from "@/server/services/catalogue";
/** POST /api/admin/products: Create or update a product. */
export const POST = route({ access: "admin", body: productSchema }, async ({ user, body }) => {
  const id = await saveProduct(user, body);
  catalogueChanged();
  return { id };
});
