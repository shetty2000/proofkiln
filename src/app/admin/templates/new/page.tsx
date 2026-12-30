import type { Metadata } from "next";
import { TemplateForm } from "@/components/admin/template-form";
import { PageHead } from "@/components/ui/display";
import { requirePageAdmin } from "@/server/auth";
import { listAllProducts } from "@/server/services/catalogue";
export const metadata: Metadata = { title: "New template" };
/** Create a design template. */
export default async function Page() {
  await requirePageAdmin("/admin/templates/new");
  const products = (await listAllProducts())
    .filter((p) => p.status !== "archived")
    .map((p) => ({
      id: p.id,
      name: p.name,
      width: Math.max(p.default_width_mm, p.default_height_mm),
      height: Math.min(p.default_width_mm, p.default_height_mm),
      bleed: p.bleed_mm,
      safe: p.safe_mm,
      outline: p.outline,
    }));
  return (
    <>
      <PageHead title="New template" crumbs={[["Templates", "/admin/templates"], ["New template"]]} />
      <TemplateForm template={null} products={products} />
    </>
  );
}
