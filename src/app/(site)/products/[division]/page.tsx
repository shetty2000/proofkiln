import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ProductCard } from "@/components/shop/cards";
import { Banner } from "@/components/site/banner";
import { Crumbs, Empty } from "@/components/ui/display";
import { fromPrice } from "@/lib/from-price";
import { listCategories, listProducts, publicSettings } from "@/server/services/catalogue";
/** Route parameters of this page. */
type P = { params: Promise<{ division: string }> };
/** Looks up a division by its web address. */
const find = async (slug: string) => (await listCategories()).find((c) => c.slug === slug);
/** Browser title and description taken from the division. */
export async function generateMetadata({ params }: P): Promise<Metadata> {
  const c = await find((await params).division);
  return { title: c?.name ?? "Products", description: c?.description };
}
/** One division with its products. */
export default async function Page({ params }: P) {
  const c = await find((await params).division);
  if (!c) notFound();
  const [products, s] = await Promise.all([listProducts({ category: c.slug }), publicSettings()]);
  return (
    <>
      <Banner
        above={<Crumbs dark items={[["Products", "/products"], [c.name]]} />}
        title={c.name}
        intro={c.description}
        image={c.image_url || undefined}
      />
      <div className="wrap py-10 lg:py-16">
        {products.length ? (
          <div className="grid grid-cols-2 gap-x-3 gap-y-8 sm:gap-x-6 sm:gap-y-12 lg:grid-cols-3">
            {products.map((p) => (
              <ProductCard key={p.id} p={p} from={fromPrice(p, s)} />
            ))}
          </div>
        ) : (
          <Empty
            title="Nothing here yet"
            body="Products in this division are being set up. The other five are open."
            href="/products"
            action="See all products"
          />
        )}
      </div>
    </>
  );
}
