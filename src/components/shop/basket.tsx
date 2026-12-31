"use client";
import { Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "@/components/progress";
import { useState } from "react";
import { toast } from "sonner";
import { api, message } from "@/lib/api";
import { configToQuery } from "@/lib/config-rules";
import { money, unitMoney } from "@/lib/format";
import type { PublicSettings } from "@/lib/types";
import type { SavedConfig } from "@/server/services/orders";
import { buttonStyles } from "../ui/button";
import { Card, Notice } from "../ui/display";

/** List of configured items with artwork and price. */
export function OrderLines({
  items,
  settings: s,
  onRemove,
  busy,
}: {
  items: SavedConfig[];
  settings: PublicSettings;
  onRemove?: (id: string) => void;
  busy?: string | null;
}) {
  return (
    <Card>
      <ul className="divide-y divide-line">
        {items.map((i) => (
          <li key={i.id} className="grid gap-4 p-5 sm:grid-cols-[8rem_1fr_auto]">
            <div className="thumb aspect-4/3 overflow-hidden rounded-sm bg-warm-2 p-2">
              {i.design_version_id && (
                <img
                  src={`/api/designs/versions/${i.design_version_id}/preview`}
                  alt=""
                  className="max-h-full max-w-full"
                />
              )}
            </div>
            <div>
              <h2 className="text-lg">{i.product.name}</h2>
              <p className="mt-1 text-[0.9375rem] text-mute-ink">
                {i.summary.map((x) => `${x.label}: ${x.value}`).join(", ")}
              </p>
              {i.design_name && (
                <p className="mt-1 text-[0.9375rem]">
                  Artwork: {i.design_name}
                  {i.csv_file ? `, personalised from ${i.csv_file}` : ""}
                </p>
              )}
              {i.problems.length > 0 && (
                <Notice tone="bad" className="mt-3">
                  {i.problems[0]}
                </Notice>
              )}
              {onRemove && (
                <div className="mt-3 flex gap-2">
                  <Link
                    className={buttonStyles({ variant: "outline", size: "sm" })}
                    href={`/product/${i.product.slug}?${configToQuery(i.config)}${i.design_id ? `&design=${i.design_id}` : ""}${i.csv_import_id ? `&csv=${i.csv_import_id}` : ""}`}
                  >
                    Change
                  </Link>
                  <button
                    type="button"
                    disabled={busy === i.id}
                    onClick={() => onRemove(i.id)}
                    className={buttonStyles({ variant: "ghost", size: "sm" })}
                  >
                    <Trash2 />
                    Remove
                  </button>
                </div>
              )}
            </div>
            {i.price && (
              <div className="num sm:text-right">
                <p className="font-head text-xl font-semibold">
                  {money(i.price.total_minor, s.currency, s.locale)}
                </p>
                <p className="text-sm text-mute-ink">
                  {unitMoney(i.price.unit_total_e4, s.currency, s.locale)} each
                </p>
              </div>
            )}
          </li>
        ))}
      </ul>
    </Card>
  );
}
/** Net, tax and total, with the actions passed in as children. */
export function Totals({
  items,
  settings: s,
  children,
}: {
  items: SavedConfig[];
  settings: PublicSettings;
  children?: React.ReactNode;
}) {
  /** Adds one price figure across all items. */
  const sum = (f: (p: NonNullable<SavedConfig["price"]>) => number) =>
    items.reduce((n, i) => n + (i.price ? f(i.price) : 0), 0);
  /** Formats an amount in the shop's currency. */
  const m = (n: number) => money(n, s.currency, s.locale);
  const saved = sum((p) => p.discount_minor);
  return (
    <section aria-label="Total" className="rounded-md bg-ink p-6 text-warm lg:sticky lg:top-24">
      <dl className="num space-y-2">
        <div className="flex justify-between">
          <dt className="text-mute">Net</dt>
          <dd>{m(sum((p) => p.net_minor))}</dd>
        </div>
        {saved > 0 && (
          <div className="flex justify-between text-copper-lift">
            <dt>Volume discount, included</dt>
            <dd>{m(-saved)}</dd>
          </div>
        )}
        <div className="flex justify-between">
          <dt className="text-mute">
            {s.tax_label} at {s.tax_rate_bps / 100}%
          </dt>
          <dd>{m(sum((p) => p.tax_minor))}</dd>
        </div>
        <div className="flex items-baseline justify-between border-t border-white/12 pt-3 font-head text-3xl font-semibold">
          <dt className="text-lg">Total</dt>
          <dd data-testid="total">{m(sum((p) => p.total_minor))}</dd>
        </div>
      </dl>
      <div className="mt-5 grid gap-3">{children}</div>
    </section>
  );
}
/** Basket page contents. */
export function Basket({ items, settings }: { items: SavedConfig[]; settings: PublicSettings }) {
  const router = useRouter();
  /** Id of the item being removed. */
  const [busy, setBusy] = useState<string | null>(null);
  const blocked = items.some((i) => i.problems.length);
  /** Takes an item out of the basket; it stays in saved configurations. */
  async function remove(id: string) {
    setBusy(id);
    try {
      await api("PATCH", `/api/configurations/${id}`, { inBasket: false });
      toast.success("Moved to your saved configurations");
      router.refresh();
    } catch (e) {
      toast.error(message(e));
    }
    setBusy(null);
  }
  return (
    <div className="grid items-start gap-8 lg:grid-cols-[1.7fr_1fr]">
      <OrderLines items={items} settings={settings} onRemove={remove} busy={busy} />
      <Totals items={items} settings={settings}>
        {blocked ? (
          <Notice tone="bad">Fix or remove the highlighted item to continue.</Notice>
        ) : (
          <Link href="/checkout" className={buttonStyles({ size: "lg" })}>
            Continue to checkout
          </Link>
        )}
        <Link href="/products" className={buttonStyles({ variant: "inverse" })}>
          Add something else
        </Link>
      </Totals>
    </div>
  );
}
