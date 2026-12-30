import type { Metadata } from "next";
import { DivisionTile, ProductCard } from "@/components/shop/cards";
import { Banner } from "@/components/site/banner";
import { fromPrice } from "@/lib/from-price";
import { listCategories, listProducts, publicSettings } from "@/server/services/catalogue";
export const metadata: Metadata = { title: "Products" };
/** All divisions, then every product. */
export default async function Page() {
  const [divisions, products, s] = await Promise.all([listCategories(), listProducts(), publicSettings()]);
  return (
    <>
      <Banner
        title="Products"
        intro="Pick a division to see its range. Every product is made to the size you type in."
      />
      <div className="wrap pt-8 sm:pt-12">
        <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-3">
          {divisions.map((c, i) => (
            <DivisionTile key={c.id} c={c} priority={i < 3} />
          ))}
        </div>
      </div>
      <section className="wrap py-14 lg:py-20">
        <h2 className="mb-7 text-3xl font-medium sm:text-4xl">Every product</h2>
        <div className="grid grid-cols-2 gap-x-3 gap-y-8 sm:gap-x-6 sm:gap-y-12 lg:grid-cols-3">
          {products.map((p) => (
            <ProductCard key={p.id} p={p} from={fromPrice(p, s)} />
          ))}
        </div>
      </section>
    </>
  );
}
