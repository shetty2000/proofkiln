import type { Metadata } from "next";
import Link from "next/link";
import { ProductForm } from "@/components/admin/product-form";
import { buttonStyles } from "@/components/ui/button";
import { PageHead } from "@/components/ui/display";
import { requirePageAdmin } from "@/server/auth";
import { orNotFound } from "@/server/page";
import { listCategoriesAdmin, listMaterials, ownTiers } from "@/server/services/admin";
import { getProductById, publicSettings } from "@/server/services/catalogue";
export const metadata: Metadata = { title: "Edit product" };
/** Edit a product. */
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await requirePageAdmin(`/admin/products/${id}`);
  const p = await orNotFound(getProductById(id));
  const [cats, mats, tiers, s] = await Promise.all([
    listCategoriesAdmin(),
    listMaterials(),
    ownTiers(id),
    publicSettings(),
  ]);
  return (
    <>
      <PageHead title={p.name} crumbs={[["Products", "/admin/products"], [p.name]]}>
        {p.status === "active" && (
          <Link className={buttonStyles({ variant: "outline" })} href={`/product/${p.slug}`}>
            View on site
          </Link>
        )}
      </PageHead>
      <ProductForm
        key={p.id}
        product={p}
        ownTiers={tiers}
        categories={cats}
        materials={mats}
        currency={s.currency}
      />
    </>
  );
}
