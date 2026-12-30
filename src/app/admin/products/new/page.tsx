import type { Metadata } from "next";
import { ProductForm } from "@/components/admin/product-form";
import { PageHead } from "@/components/ui/display";
import { requirePageAdmin } from "@/server/auth";
import { listCategoriesAdmin, listMaterials } from "@/server/services/admin";
import { publicSettings } from "@/server/services/catalogue";
export const metadata: Metadata = { title: "New product" };
/** Create a product. */
export default async function Page() {
  await requirePageAdmin("/admin/products/new");
  const [cats, mats, s] = await Promise.all([listCategoriesAdmin(), listMaterials(), publicSettings()]);
  return (
    <>
      <PageHead title="New product" crumbs={[["Products", "/admin/products"], ["New"]]} />
      <ProductForm product={null} ownTiers={[]} categories={cats} materials={mats} currency={s.currency} />
    </>
  );
}
