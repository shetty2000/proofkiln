"use client";
import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { cn } from "@/lib/utils";
/** One gallery picture. */
interface Item {
  slug: string;
  name: string;
  summary: string;
  image: string;
  division: string;
}
/** Gallery grouped by division, with filter buttons. */
export function Gallery({
  divisions,
  items,
}: {
  divisions: { slug: string; name: string }[];
  items: Item[];
}) {
  /** Web address of the chosen division, or "all". */
  const [on, setOn] = useState("all");
  const shown = items.filter((i) => on === "all" || i.division === on);
  return (
    <>
      <div
        role="group"
        aria-label="Filter by division"
        className="-mx-5 mb-8 flex gap-2 overflow-x-auto px-5 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0"
      >
        {[{ slug: "all", name: "Everything" }, ...divisions].map((d) => (
          <button
            type="button"
            key={d.slug}
            aria-pressed={on === d.slug}
            onClick={() => setOn(d.slug)}
            className={cn(
              "h-10 shrink-0 rounded-sm border px-4 text-[0.9375rem] transition-colors",
              on === d.slug ? "border-ink bg-ink text-warm" : "border-ink/25 hover:border-ink",
            )}
          >
            {d.name}
          </button>
        ))}
      </div>
      {(on === "all" ? divisions : divisions.filter((d) => d.slug === on)).map((d) => {
        const its = shown.filter((i) => i.division === d.slug);
        return its.length ? (
          <section key={d.slug} className="mb-14">
            <h2 className="mb-4 text-2xl font-medium sm:text-3xl">{d.name}</h2>
            <div className="grid grid-cols-2 gap-x-3 gap-y-8 sm:gap-x-6">
              {its.map((i) => (
                <Link key={i.slug} href={`/product/${i.slug}`} className="group block">
                  <div className="relative aspect-4/3 overflow-hidden rounded-md bg-warm-2">
                    <Image
                      src={i.image}
                      alt={i.name}
                      fill
                      sizes="50vw"
                      className="object-cover transition-transform duration-500 group-hover:scale-[1.02]"
                    />
                  </div>
                  <p className="mt-3 font-head font-semibold leading-snug sm:text-lg group-hover:underline group-hover:decoration-copper group-hover:decoration-2 group-hover:underline-offset-4">
                    {i.name}
                  </p>
                  <p className="text-[0.9375rem] leading-snug text-mute-ink">{i.summary}</p>
                </Link>
              ))}
            </div>
          </section>
        ) : null;
      })}
    </>
  );
}
