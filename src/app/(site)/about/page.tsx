import { BRAND } from "@/lib/brand";
import type { Metadata } from "next";
import Link from "next/link";
import { Banner } from "@/components/site/banner";
import { buttonStyles } from "@/components/ui/button";
export const metadata: Metadata = { title: "About" };
/** About page: what the company does and how it works. */
export default function Page() {
  return (
    <>
      <Banner
        title="Print, without the back and forth"
        intro={`${BRAND} brings six kinds of print work into one platform. You set the size, make the artwork, approve the proof and follow the job, all against the same record the workshop uses.`}
        image="/images/stamps.webp"
        alt="Two turned wooden stamps beside a green impression"
      />
      <section className="wrap grid gap-8 py-12 lg:gap-12 lg:py-20 lg:grid-cols-3">
        <div>
          <h2 className="text-2xl font-medium">Products, not price lists</h2>
          <p className="mt-3 text-mute-ink">
            One flexible product covers every size, material and finish it can be made in. You never scroll
            through hundreds of near-identical listings.
          </p>
        </div>
        <div>
          <h2 className="text-2xl font-medium">The proof is the promise</h2>
          <p className="mt-3 text-mute-ink">
            Each revision is kept, with who approved it and when. The files sent to production are drawn from
            the version you approved.
          </p>
        </div>
        <div>
          <h2 className="text-2xl font-medium">Built for repeat work</h2>
          <p className="mt-3 text-mute-ink">
            Events come round every year. Your designs, lists and orders stay on your account, ready to run
            again.
          </p>
        </div>
      </section>
      <section className="bg-copper py-12 lg:py-16 text-ink">
        <div className="wrap flex flex-wrap items-center justify-between gap-8">
          <h2 className="max-w-xl text-3xl font-medium sm:text-4xl">
            Start with something small and see how it feels.
          </h2>
          <Link href="/products" className={buttonStyles({ variant: "dark", size: "lg" })}>
            Choose a product
          </Link>
        </div>
      </section>
    </>
  );
}
