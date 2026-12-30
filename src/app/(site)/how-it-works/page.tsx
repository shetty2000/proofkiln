import type { Metadata } from "next";
import Link from "next/link";
import { FaqList, Steps } from "@/components/site/sections";
import { buttonStyles } from "@/components/ui/button";
import { Banner } from "@/components/site/banner";
export const metadata: Metadata = { title: "How it works" };
/** Explains the ordering steps and the guide lines used in the studio. */
export default function Page() {
  return (
    <>
      <Banner
        title="How it works"
        intro="Four steps for you. Behind them, one record follows the job from quote to finished order."
      />
      <div className="wrap pb-16 pt-4 lg:pb-20">
        <Steps />
        <section className="mt-16 lg:mt-20 grid gap-10 lg:grid-cols-2 lg:gap-16">
          <div>
            <h2 className="text-3xl font-medium">Reading the studio guides</h2>
            <p className="mt-4 text-mute-ink">
              Three lines appear around every design. They come from the product, so they are always right for
              what you are making.
            </p>
            <dl className="mt-6 space-y-4">
              <div>
                <dt className="font-medium">Bleed</dt>
                <dd className="text-mute-ink">Background colour runs out to here and is cut away.</dd>
              </div>
              <div>
                <dt className="font-medium">Cut line</dt>
                <dd className="text-mute-ink">The finished edge of your product.</dd>
              </div>
              <div>
                <dt className="font-medium">Print area</dt>
                <dd className="text-mute-ink">
                  Text and images stay inside this line. The studio will not let them cross it.
                </dd>
              </div>
            </dl>
          </div>
          <svg
            viewBox="-14 -12 148 104"
            role="img"
            aria-label="A label with its bleed, cut line and print area marked"
            className="w-full rounded-md bg-white p-4"
          >
            <rect x="-4" y="-4" width="108" height="78" fill="#244A40" />
            <rect width="100" height="70" rx="5" fill="none" stroke="#fff" strokeWidth=".7" />
            <rect
              x="5"
              y="5"
              width="90"
              height="60"
              rx="3"
              fill="none"
              stroke="#C58A50"
              strokeWidth=".7"
              strokeDasharray="2.4 1.6"
            />
            <text
              x="50"
              y="42"
              textAnchor="middle"
              fill="#F3F0E9"
              fontSize="17"
              className="font-head"
              fontWeight="600"
            >
              Your art
            </text>
            <g fontSize="5" fill="#101820" className="font-body">
              <path d="M104 -1H112M100 18H112M95 35H112" stroke="#101820" strokeWidth=".4" />
              <text x="113" y="1">
                Bleed
              </text>
              <text x="113" y="20">
                Cut line
              </text>
              <text x="113" y="37">
                Print area
              </text>
            </g>
          </svg>
        </section>
        <section className="mt-16 lg:mt-20 grid gap-10 lg:grid-cols-[1fr_1.6fr]">
          <div>
            <h2 className="text-3xl font-medium">Common questions</h2>
            <Link href="/products" className={buttonStyles({ className: "mt-6" })}>
              Choose a product
            </Link>
          </div>
          <FaqList />
        </section>
      </div>
    </>
  );
}
