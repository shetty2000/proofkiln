import type { Metadata } from "next";
import Image from "next/image";
import { ProductCard } from "@/components/shop/cards";
import { Configurator } from "@/components/shop/configurator";
import { Crumbs } from "@/components/ui/display";
import { fromPrice } from "@/lib/from-price";
import { configFromQuery, outlineFor } from "@/lib/config-rules";
import { currentUser } from "@/server/auth";
import { one, orNotFound, type Search } from "@/server/page";
import { getProductBySlug, listProducts, listTemplates, pageSettings } from "@/server/services/catalogue";
import { getImport } from "@/server/services/csv";
import { getDesign } from "@/server/services/designs";
/** Route and query parameters of this page. */
type P = { params: Promise<{ slug: string }>; searchParams: Search };
/** Browser title and description taken from the product. */
export async function generateMetadata({ params }: P): Promise<Metadata> {
  const p = await orNotFound(getProductBySlug((await params).slug));
  return { title: p.name, description: p.summary };
}
/** Product page: options, live price, artwork and related products. */
export default async function Page({ params, searchParams }: P) {
  const [p, q, s, user] = await Promise.all([
    orNotFound(getProductBySlug((await params).slug)),
    searchParams,
    pageSettings(),
    currentUser(),
  ]);
  const design = user && one(q.design) ? await getDesign(user, one(q.design)!).catch(() => null) : null;
  const csv = user && one(q.csv) ? await getImport(user, one(q.csv)!).catch(() => null) : null;
  const [template = null] = await listTemplates(p.id);
  const usable = design && design.product_id === p.id ? design : null;
  // Other products to browse, those from the same division first.
  const related = (await listProducts())
    .filter((x) => x.id !== p.id)
    .sort((a, b) => Number(b.category_id === p.category_id) - Number(a.category_id === p.category_id))
    .slice(0, 3);
  return (
    <div className="wrap py-8 lg:py-12">
      <Crumbs
        items={[["Products", "/products"], [p.category_name, `/products/${p.category_slug}`], [p.name]]}
      />
      <Configurator
        key={`${usable?.version_id}-${csv?.id}`}
        product={p}
        settings={s}
        template={template}
        signedIn={!!user}
        initial={configFromQuery(p, q)}
        design={
          usable && {
            id: usable.id,
            name: usable.name,
            versionId: usable.version_id,
            source: usable.source,
            width: usable.config.width,
            height: usable.config.height,
            outline: outlineFor(p, usable.config),
          }
        }
        csv={
          csv && csv.valid_rows > 0 && usable && csv.design_version_id === usable.version_id
            ? { id: csv.id, file: csv.file_name, rows: csv.valid_rows }
            : null
        }
        image={
          p.image_url ? (
            <div className="relative aspect-4/3 overflow-hidden rounded-md">
              <Image
                src={p.image_url}
                alt={p.name}
                fill
                priority
                sizes="(min-width:1024px) 50vw, 100vw"
                className="object-cover"
              />
            </div>
          ) : null
        }
      />
      {related.length > 0 && (
        <section className="mt-16 border-t border-line pt-12">
          <h2 className="mb-7 text-3xl font-medium">You could also make</h2>
          <div className="grid grid-cols-2 gap-x-3 gap-y-8 sm:gap-x-6 sm:gap-y-12 lg:grid-cols-3">
            {related.map((x) => (
              <ProductCard key={x.id} p={x} from={fromPrice(x, s)} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
