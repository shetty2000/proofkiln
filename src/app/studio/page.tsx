import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { SiteFooter, SiteHeader } from "@/components/site/chrome";
import { Studio } from "@/components/studio/studio";
import { Notice, PageHead } from "@/components/ui/display";
import { configFromQuery, configToQuery, validateConfig } from "@/lib/config-rules";
import { currentUser } from "@/server/auth";
import { one, orNotFound, type Search } from "@/server/page";
import { getProductBySlug, listProducts, listTemplates, publicSettings } from "@/server/services/catalogue";
import { getDesign } from "@/server/services/designs";
export const metadata: Metadata = { title: "Design studio" };

/** Design studio. Without a product it asks which one to design. */
export default async function Page({ searchParams }: { searchParams: Search }) {
  const q = await searchParams;
  const user = await currentUser();
  const designId = one(q.design);
  if (designId && !user) redirect(`/login?next=${encodeURIComponent(`/studio?design=${designId}`)}`);
  const design = designId && user ? await orNotFound(getDesign(user, designId)) : null;
  const slug = design?.product_slug ?? one(q.product);
  if (!slug) return <Chooser />;
  const [product, s] = await Promise.all([orNotFound(getProductBySlug(slug)), publicSettings()]);
  const templates = await listTemplates(product.id);
  const config = design && !q.w ? design.config : configFromQuery(product, q);
  if (Object.keys(validateConfig(product, config)).length)
    redirect(`/product/${product.slug}?${configToQuery(config)}`);
  if (design && !design.doc)
    redirect(`/product/${product.slug}?${configToQuery(design.config)}&design=${design.id}`);
  const p = one(q.panel);
  // Homepage links carry the visitor's wording as t_<placeholder>=text.
  const prefill = Object.fromEntries(
    Object.entries(q).flatMap(([k, v]) =>
      k.startsWith("t_") && typeof v === "string" ? [[k.slice(2), v.slice(0, 60)]] : [],
    ),
  );
  return (
    <Studio
      product={product}
      config={config}
      templates={templates}
      signedIn={!!user}
      saved={
        design?.doc
          ? { id: design.id, versionId: design.version_id, name: design.name, doc: design.doc }
          : null
      }
      draft={q.draft === "1"}
      prefill={prefill}
      startPanel={p === "csv" && product.supports_csv ? "csv" : undefined}
      maxUploadMb={s.max_upload_mb}
    />
  );
}
/** Product picker shown when the studio is opened without a product. */
async function Chooser() {
  const products = await listProducts();
  return (
    <>
      <SiteHeader />
      <main id="main" className="wrap py-12">
        <PageHead
          title="What are you designing?"
          intro="Pick a product and the studio opens at its usual size with a template ready. You can change the size later."
        />
        {products.length ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {products.map((p) => (
              <Link
                key={p.id}
                href={`/studio?product=${p.slug}`}
                className="group overflow-hidden rounded-md border border-line bg-white transition-colors hover:border-ink"
              >
                <div className="relative aspect-4/3 bg-warm-2">
                  {p.image_url && (
                    <Image
                      src={p.image_url}
                      alt=""
                      fill
                      sizes="(min-width:1024px) 290px, 50vw"
                      className="object-cover"
                    />
                  )}
                </div>
                <div className="p-4">
                  <h2 className="text-lg">{p.name}</h2>
                  <p className="num text-sm text-mute-ink">
                    {p.default_width_mm} × {p.default_height_mm} mm
                  </p>
                </div>
              </Link>
            ))}
          </div>
        ) : (
          <Notice>No products are available yet.</Notice>
        )}
      </main>
      <SiteFooter />
    </>
  );
}
