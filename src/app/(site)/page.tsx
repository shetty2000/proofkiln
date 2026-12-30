import Image from "next/image";
import Link from "next/link";
import { Rise } from "@/components/motion";
import { DivisionTile, ProductCard } from "@/components/shop/cards";
import { ListToBibs } from "@/components/site/list-to-bibs";
import { LivePiece } from "@/components/site/live-piece";
import { Maker, type MakerItem } from "@/components/site/maker";
import { FaqList, Steps } from "@/components/site/sections";
import { buttonStyles } from "@/components/ui/button";
import { BRAND } from "@/lib/brand";
import { fromPrice } from "@/lib/from-price";
import { listCategories, listProducts, publicSettings } from "@/server/services/catalogue";
import { bibRows, heroPieces } from "@/server/services/showcase";

/** Reasons to choose the platform, shown as a two-column list. */
const REASONS = [
  [
    "You cannot design outside the print area",
    "The studio holds every element inside the safe zone, so nothing gets trimmed off by surprise.",
  ],
  [
    "Nothing prints without your approval",
    "Every proof is versioned. Production files stay locked until you approve one.",
  ],
  [
    "The price is always on screen",
    "Change the size, material or quantity and it updates, with tax and volume discounts already in.",
  ],
  [
    "Repeat orders take one click",
    "Your approved artwork stays on your account, ready to run again at today's rates.",
  ],
];

/** Pictures in the homepage gallery: product address, file, description, and grid size. */
const GALLERY = [
  ["event-passes", "pass", "Three green marshal passes", "lg:col-span-2 lg:row-span-2"],
  ["roll-labels", "rolls", "Two rolls of labels and a printed strip", "lg:col-span-2"],
  ["acrylic-awards", "acrylic", "Two engraved acrylic awards on walnut", ""],
  ["laser-cut-tags", "tags", "Five wooden tags with a mountain cut-out", ""],
];

/** Pieces made in the opening animation: product, picture, wording, direction and background. */
const MAKING: Omit<MakerItem, "name" | "price">[] = [
  { slug: "race-bibs", image: "race", verb: "Printing", from: "top", ground: "#1b2a35" },
  { slug: "laser-cut-signs", image: "laser", verb: "Cutting", from: "left", ground: "#352a22" },
  { slug: "custom-labels", image: "labels", verb: "Labelling", from: "bottom", ground: "#204239" },
  { slug: "engraved-cups", image: "trophies", verb: "Engraving", from: "bottom", ground: "#182129" },
  { slug: "mtb-handlebar-boards", image: "mtb", verb: "Printing", from: "top", ground: "#2a3d3b" },
  { slug: "rubber-stamps", image: "stamps", verb: "Stamping", from: "left", ground: "#43301f" },
];

/** Homepage. */
export default async function Home() {
  const [divisions, featured, all, settings] = await Promise.all([
    listCategories(),
    listProducts({ featured: true }),
    listProducts(),
    publicSettings(),
  ]);
  const [pieces, bibs] = await Promise.all([heroPieces(all, settings), bibRows(all)]);

  // Names and prices come from the catalogue; archived products are skipped.
  const making = MAKING.flatMap((m): MakerItem[] => {
    const p = all.find((x) => x.slug === m.slug);
    return p
      ? [{ ...m, image: `/images/make/${m.image}.webp`, name: p.name, price: fromPrice(p, settings) }]
      : [];
  });

  // Workshop figures come from the live catalogue, so they stay true when products change.
  const biggest = [...all].sort(
    (a, b) => b.max_width_mm * b.max_height_mm - a.max_width_mm * a.max_height_mm,
  )[0];
  const sharpest = Math.max(0, ...all.map((p) => p.dpi));
  const materials = new Set(all.flatMap((p) => p.materials.map((m) => m.id))).size;

  return (
    <>
      <Maker items={making}>
        <Rise>
          <h1 className="text-[clamp(2.6rem,4.6vw,5.5rem)] font-medium leading-[0.94] tracking-[-0.04em]">
            Your Ideas. Precisely Printed.
          </h1>
        </Rise>
        <Rise delay={0.12}>
          <p className="mt-5 max-w-md text-warm/85 sm:text-lg">
            From custom labels to precision <span className="whitespace-nowrap">laser-cut</span> products,
            configure, design and order professional print products through one powerful platform.
          </p>
        </Rise>
        <Rise delay={0.22} className="mt-7 flex flex-wrap gap-3">
          <Link href="/products" className={buttonStyles({ className: "max-sm:px-4" })}>
            Explore Products
          </Link>
          <Link href="/studio" className={buttonStyles({ variant: "inverse", className: "max-sm:px-4" })}>
            Start Designing
          </Link>
        </Rise>
      </Maker>

      <section data-nav="/products" aria-labelledby="divisions">
        <div className="wrap flex flex-wrap items-end justify-between gap-4 pb-7 pt-14 lg:pt-20">
          <h2 id="divisions" className="text-3xl font-medium sm:text-4xl lg:text-5xl">
            Six divisions under one roof
          </h2>
          <Link href="/products" className="link py-1 font-medium">
            See every product
          </Link>
        </div>
        <div className="wrap grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-3 pb-14 lg:pb-24">
          {divisions.map((c) => (
            <DivisionTile key={c.id} c={c} />
          ))}
        </div>
      </section>

      <section data-nav="/products" className="bg-sand py-14 lg:py-24" aria-labelledby="featured">
        <div className="wrap">
          <h2 id="featured" className="text-3xl font-medium sm:text-4xl lg:text-5xl">
            Popular starting points
          </h2>
          <p className="mb-7 mt-2 max-w-xl text-mute-ink">
            Set your own size, material and quantity. The price updates as you change them.
          </p>
          <div className="grid grid-cols-2 gap-x-3 gap-y-8 sm:gap-x-6 sm:gap-y-12 lg:grid-cols-3">
            {featured.slice(0, 6).map((p) => (
              <div key={p.id} className="grid">
                <ProductCard p={p} from={fromPrice(p, settings)} />
              </div>
            ))}
          </div>
        </div>
      </section>

      {pieces.length > 0 && (
        <section data-nav="/products">
          <LivePiece items={pieces} />
        </section>
      )}

      {bibs.length > 0 && (
        <section data-nav="/products" className="bg-sage py-14 lg:py-24">
          <div className="wrap">
            <div className="mb-8 grid gap-3 lg:mb-12 lg:grid-cols-2 lg:gap-16">
              <h2 className="text-3xl font-medium sm:text-4xl lg:text-5xl">One list in. Every number out.</h2>
              <p className="max-w-lg self-end text-mute-ink sm:text-lg">
                Upload your entry list and each row becomes its own print file. Short names and long ones are
                fitted to the same space, so nobody has to nudge them by hand.
              </p>
            </div>
            <ListToBibs rows={bibs} />
            <Link href="/product/race-bibs" className={buttonStyles({ className: "mt-8" })}>
              Set up race bibs
            </Link>
          </div>
        </section>
      )}

      <section data-nav="/how-it-works" className="bg-pine py-14 lg:py-24 text-warm">
        <div className="wrap">
          <h2 className="max-w-2xl text-3xl font-medium sm:text-4xl lg:text-5xl">
            From idea to finished order
          </h2>
          <Steps dark />
          <figure className="crop mx-3.5 mt-10 lg:mt-16">
            <div className="relative aspect-[1360/850] overflow-hidden rounded-sm">
              <Image
                src="/images/studio.webp"
                alt="The design studio with a race bib open, showing the cut line and print area"
                fill
                sizes="(min-width:1024px) 90vw, 100vw"
                className="object-cover"
              />
            </div>
          </figure>
        </div>
      </section>

      <section data-nav="/gallery" className="bg-mist py-14 lg:py-24" aria-labelledby="gallery">
        <div className="wrap">
          <div className="mb-7 flex flex-wrap items-end justify-between gap-4 ">
            <h2 id="gallery" className="text-3xl font-medium sm:text-4xl lg:text-5xl">
              From the gallery
            </h2>
            <Link href="/gallery" className="link font-medium">
              Open the gallery
            </Link>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:auto-rows-[clamp(13rem,17vw,19rem)] lg:grid-cols-4">
            {GALLERY.map(([slug, image, alt, size]) => (
              <Link
                key={slug}
                href={`/product/${slug}`}
                className={`group marks relative block aspect-4/3 overflow-hidden rounded-md lg:aspect-auto ${size}`}
              >
                <Image
                  src={`/images/${image}.webp`}
                  alt={alt}
                  fill
                  sizes="50vw"
                  className="object-cover transition-transform duration-500 group-hover:scale-[1.04]"
                />
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section data-nav="/calculator" className="bg-copper py-12 lg:py-16 text-ink">
        <div className="wrap flex flex-wrap items-center justify-between gap-8">
          <h2 className="max-w-2xl text-3xl font-medium sm:text-4xl lg:text-5xl">
            Have something to print? Start with the size.
          </h2>
          <div className="flex flex-wrap gap-3">
            <Link href="/products" className={buttonStyles({ variant: "dark" })}>
              Choose a product
            </Link>
            <Link
              href="/calculator"
              className={buttonStyles({ variant: "outline", className: "border-ink/50" })}
            >
              Get a price
            </Link>
          </div>
        </div>
      </section>

      <section data-nav="/about" className="bg-warm-2">
        <div className="grid lg:grid-cols-2">
          <div className="relative min-h-64">
            <Image
              src="/images/d_stamps.webp"
              alt="A walnut stamp beside a crisp green impression"
              fill
              sizes="(min-width:1024px) 50vw, 100vw"
              className="object-cover"
            />
          </div>
          <div className="px-5 py-12 sm:px-10 lg:px-16 lg:py-20">
            <h2 className="max-w-lg text-3xl font-medium sm:text-4xl">Why print through {BRAND}</h2>
            <dl className="mt-9 max-w-xl divide-y divide-line border-y border-line">
              {REASONS.map(([title, text]) => (
                <div key={title} className="py-4">
                  <dt className="font-head text-lg font-semibold leading-snug">{title}</dt>
                  <dd className="mt-1.5 text-mute-ink">{text}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      </section>

      {biggest && (
        <section data-nav="/about" className="relative overflow-hidden bg-ink py-14 text-warm lg:py-20">
          <div className="wrap relative">
            <h2 className="text-3xl font-medium sm:text-4xl lg:text-5xl">What the workshop can make</h2>
            <dl className="mt-9 grid grid-cols-2 gap-x-5 gap-y-8 lg:gap-x-10 lg:grid-cols-4">
              {[
                [
                  `${biggest.max_width_mm} × ${biggest.max_height_mm} mm`,
                  `Largest piece, ${biggest.name.toLowerCase()}`,
                ],
                [`${sharpest} dpi`, "Finest output, on stamps and plates"],
                [String(materials), "Materials across the range"],
                ["PDF and PNG", "Print files made for every order"],
              ].map(([value, label]) => (
                <div key={label} className="flex flex-col-reverse justify-end border-t-2 border-copper pt-4">
                  <dt className="mt-2 text-[0.9375rem] leading-snug text-warm/80">{label}</dt>
                  <dd className="num font-head text-[1.375rem] font-semibold sm:text-3xl leading-none">
                    {value}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        </section>
      )}

      <section data-nav="/contact" className="bg-warm py-14 lg:py-24">
        <div className="wrap grid gap-6 lg:grid-cols-[1fr_1.6fr] lg:gap-10">
          <h2 className="text-3xl font-medium sm:text-4xl lg:text-5xl">Common questions</h2>
          <FaqList />
        </div>
      </section>
    </>
  );
}
