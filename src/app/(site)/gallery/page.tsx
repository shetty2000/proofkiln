import type { Metadata } from "next";
import { Gallery } from "@/components/site/gallery";
import { Banner } from "@/components/site/banner";
import { listCategories, listProducts } from "@/server/services/catalogue";
export const metadata: Metadata = { title: "Gallery" };
/** Pictures of the work, filtered by division. */
export default async function Page() {
  const [divisions, products] = await Promise.all([listCategories(), listProducts()]);
  return (
    <>
      <Banner
        title="Gallery"
        intro="A look at what each division makes, from bottle labels to engraved cups."
      />
      <div className="wrap py-8 lg:py-12">
        <Gallery
          divisions={divisions.map((d) => ({ slug: d.slug, name: d.name }))}
          items={products
            .filter((p) => p.image_url)
            .map((p) => ({
              slug: p.slug,
              name: p.name,
              summary: p.summary,
              image: p.image_url,
              division: p.category_slug,
            }))}
        />
      </div>
    </>
  );
}
