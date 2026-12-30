import Image from "next/image";
import Link from "next/link";
import type { Category, Product } from "@/lib/types";

/** One of six equal tiles. They are the main way into the catalogue: two across on phones, three on desktops. */
export function DivisionTile({ c, priority }: { c: Category; priority?: boolean }) {
  return (
    <Link
      href={`/products/${c.slug}`}
      className="group flex flex-col overflow-hidden rounded-md bg-ink text-warm"
    >
      <div className="marks relative aspect-4/3 overflow-hidden bg-ink-2">
        {c.image_url && (
          <Image
            src={c.image_url}
            alt=""
            fill
            priority={priority}
            sizes="(min-width:1024px) 32vw, 50vw"
            className="object-cover transition-transform duration-700 group-hover:scale-[1.04]"
          />
        )}
      </div>
      <div className="flex flex-1 flex-col items-start justify-between gap-3 p-3.5 sm:p-5 xl:flex-row xl:items-center xl:gap-5 xl:p-6">
        <div>
          <h3 className="text-[1.0625rem] font-medium leading-snug sm:text-2xl">{c.name}</h3>
          <p className="mt-1 text-[0.9375rem] leading-snug text-warm/75">{c.tagline}</p>
        </div>
        <span className="inline-flex h-9 shrink-0 items-center rounded-sm border border-warm/35 px-4 text-[0.9375rem] font-medium transition-colors duration-200 group-hover:border-copper group-hover:bg-copper group-hover:text-ink">
          Explore
        </span>
      </div>
    </Link>
  );
}
/** Product picture with its name, summary and starting price underneath. */
export function ProductCard({ p, from }: { p: Product; from: string }) {
  return (
    <Link href={`/product/${p.slug}`} className="group flex flex-col">
      <div className="marks relative aspect-4/3 overflow-hidden rounded-md bg-warm-2">
        {p.image_url && (
          <Image
            src={p.image_url}
            alt=""
            fill
            sizes="(min-width:1024px) 32vw, 50vw"
            className="object-cover transition-transform duration-700 group-hover:scale-[1.04]"
          />
        )}
      </div>
      <h3 className="mt-3 text-[1.0625rem] font-medium leading-snug underline sm:mt-4 sm:text-xl decoration-transparent decoration-2 underline-offset-[6px] transition-colors group-hover:decoration-copper">
        {p.name}
      </h3>
      <p className="mt-1 flex-1 text-[0.9375rem] leading-snug text-mute-ink sm:text-base">{p.summary}</p>
      <p className="num mt-2 font-medium">{from}</p>
    </Link>
  );
}
