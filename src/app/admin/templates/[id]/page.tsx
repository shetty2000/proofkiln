import type { Metadata } from "next";
import { TemplateForm } from "@/components/admin/template-form";
import { PageHead } from "@/components/ui/display";
import { requirePageAdmin } from "@/server/auth";
import { orNotFound } from "@/server/page";
import { getTemplate, listAllProducts } from "@/server/services/catalogue";
export const metadata: Metadata = { title: "Edit template" };
/** Edit a design template. */
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await requirePageAdmin(`/admin/templates/${id}`);
  const t = await orNotFound(getTemplate(id));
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
      <PageHead title={t.name} crumbs={[["Templates", "/admin/templates"], [t.name]]} />
      <TemplateForm template={t} products={products} />
    </>
  );
}
