"use client";
import { useEffect, useRef, useState } from "react";
import { money, pct, unitMoney } from "@/lib/format";
import type { PriceBreakdown, PublicSettings } from "@/lib/types";
import { cn } from "@/lib/utils";

/** Total, price per piece and breakdown. */
export function PricePanel({
  price,
  settings: s,
  className,
  children,
}: {
  price: PriceBreakdown | null;
  settings: PublicSettings;
  className?: string;
  children?: React.ReactNode;
}) {
  /** Formats an amount in the shop's currency. */
  const m = (n: number) => money(n, s.currency, s.locale);
  return (
    <section
      id="price"
      aria-label="Price"
      className={cn("rounded-md bg-ink p-5 text-warm sm:p-6", className)}
    >
      <div aria-live="polite">
        {price ? (
          <>
            {/* key restarts the nudge animation whenever the total changes */}
            <p
              key={price.total_minor}
              className="price-tick num font-head text-[2.75rem] font-semibold leading-none"
            >
              {m(price.total_minor)}
            </p>
            <p className="num mt-2 text-mute">
              including {price.tax_label}. {unitMoney(price.unit_total_e4, s.currency, s.locale)} each
            </p>
          </>
        ) : (
          <>
            <p className="font-head text-2xl font-semibold leading-tight">No price yet</p>
            <p className="mt-2 text-mute">Fix the highlighted fields to see it.</p>
          </>
        )}
      </div>
      {price && (
        <details className="mt-4 border-t border-white/12 pt-3" open>
          <summary className="cursor-pointer list-none text-sm text-mute hover:text-warm">
            Price breakdown
          </summary>
          <dl className="num mt-3 space-y-1.5 text-[0.9375rem]">
            {price.lines.map((l) => (
              <div key={l.label} className="flex justify-between gap-4">
                <dt className="text-warm/80">{l.label}</dt>
                <dd className={l.amount_minor < 0 ? "text-copper-lift" : ""}>{m(l.amount_minor)}</dd>
              </div>
            ))}
            <div className="flex justify-between gap-4 border-t border-white/12 pt-1.5">
              <dt className="text-warm/80">
                {price.tax_label} at {pct(price.tax_rate_bps)}
              </dt>
              <dd>{m(price.tax_minor)}</dd>
            </div>
          </dl>
        </details>
      )}
      {price?.next_tier && (
        <p className="num mt-4 text-sm text-copper-lift">
          Order {price.next_tier.min_qty.toLocaleString("en")} to save {pct(price.next_tier.percent_bps)} on
          the run.
        </p>
      )}
      {children && <div className="mt-5 grid gap-2.5">{children}</div>}
    </section>
  );
}

/** Keeps the live price in view while the full panel is off screen. */
export function PriceBar({
  price,
  settings: s,
  watch,
  picture,
}: {
  price: PriceBreakdown | null;
  settings: PublicSettings;
  watch: string;
  /** small picture of the piece, shown on phones where the main one has scrolled away */
  picture?: React.ReactNode;
}) {
  /** Whether the full panel is still below the screen. */
  const [show, setShow] = useState(false);
  /** The full price panel on the page. */
  const target = useRef<Element | null>(null);
  useEffect(() => {
    target.current = document.getElementById(watch);
    if (!target.current) return;
    const io = new IntersectionObserver(([e]) => setShow(!e.isIntersecting && e.boundingClientRect.top > 0), {
      threshold: 0.12,
    });
    io.observe(target.current);
    return () => io.disconnect();
  }, [watch]);
  if (!show) return null;
  return (
    <div aria-hidden className="fixed inset-x-0 bottom-0 z-20 border-t border-white/10 bg-ink text-warm">
      <div className="wrap flex h-16 items-center justify-between gap-4">
        {picture && <div className="h-12 w-16 shrink-0 lg:hidden">{picture}</div>}
        <p className="num mr-auto">
          <span className="font-head text-2xl font-semibold">
            {price ? money(price.total_minor, s.currency, s.locale) : "No price yet"}
          </span>
          {price && (
            <span className="ml-3 text-sm text-mute max-sm:hidden">
              including {price.tax_label}, {unitMoney(price.unit_total_e4, s.currency, s.locale)} each for{" "}
              {price.quantity.toLocaleString("en")}
            </span>
          )}
        </p>
        <button
          type="button"
          tabIndex={-1}
          onClick={() => target.current?.scrollIntoView({ block: "center" })}
          className="text-[0.9375rem] underline decoration-copper decoration-2 underline-offset-4"
        >
          See breakdown
        </button>
      </div>
    </div>
  );
}
