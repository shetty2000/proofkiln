"use client";
import Link from "next/link";
import { useRouter } from "@/components/progress";
import { useState } from "react";
import { api, ApiError, message } from "@/lib/api";
import { label, money } from "@/lib/format";
import type { PublicSettings } from "@/lib/types";
import type { SavedConfig } from "@/server/services/orders";
import { useForm } from "../use-form";
import { Button, buttonStyles } from "../ui/button";
import { Card, Notice } from "../ui/display";
import { Check, Field, Input } from "../ui/field";
import { OrderLines, Totals } from "./basket";

/** Customer details used to fill the form in advance. */
interface U {
  full_name: string;
  email: string;
  company: string;
  phone: string;
  billing: Record<string, string>;
}
/** Billing fields: key, label, browser autofill hint, layout class. */
const FIELDS: [string, string, string, string?][] = [
  ["full_name", "Full name", "name"],
  ["company", "Company (optional)", "organization"],
  ["email", "Email", "email"],
  ["phone", "Phone (optional)", "tel"],
  ["line1", "Street address", "address-line1", "sm:col-span-2"],
  ["line2", "Address line 2 (optional)", "address-line2", "sm:col-span-2"],
  ["city", "Town or city", "address-level2"],
  ["region", "County or state (optional)", "address-level1"],
  ["postcode", "Postcode", "postal-code"],
  ["country", "Country", "country-name"],
];

/** Item review and billing form; creates the order. */
export function Checkout({
  items,
  settings,
  user,
}: {
  items: SavedConfig[];
  settings: PublicSettings;
  user: U;
}) {
  const f = useForm();
  const router = useRouter();
  const total = items.reduce((n, i) => n + i.price!.total_minor, 0);
  const start: Record<string, string> = {
    ...user.billing,
    full_name: user.billing.full_name || user.full_name,
    email: user.billing.email || user.email,
    company: user.billing.company || user.company,
    phone: user.billing.phone || user.phone,
  };
  return (
    <form
      noValidate
      className="grid items-start gap-8 lg:grid-cols-[1.7fr_1fr]"
      onSubmit={f.submit(async ({ saveBilling, ...billing }) => {
        try {
          const o = await api<{ id: string }>("POST", "/api/checkout", {
            billing,
            expectedTotalMinor: total,
            saveBilling: saveBilling === "on",
          });
          router.push(`/checkout/${o.id}`);
        } catch (e) {
          if (e instanceof ApiError && e.code === "PRICE_CHANGED") router.refresh();
          if (e instanceof ApiError && Object.keys(e.fields).length)
            throw new ApiError(e.status, e.code, e.message, {
              fields: Object.fromEntries(
                Object.entries(e.fields).map(([k, v]) => [k.replace("billing.", ""), v]),
              ),
            });
          throw e;
        }
      })}
    >
      <div className="grid gap-8">
        <section>
          <h2 className="mb-4 text-2xl">1. Check your items</h2>
          <OrderLines items={items} settings={settings} />
        </section>
        <section>
          <h2 className="mb-4 text-2xl">2. Billing details</h2>
          <Card className="grid gap-5 p-5 sm:grid-cols-2 sm:p-6">
            {FIELDS.map(([k, l, ac, cls]) => (
              <Field key={k} label={l} className={cls} error={f.fields[k]}>
                {(p) => (
                  <Input
                    {...p}
                    name={k}
                    autoComplete={ac}
                    type={k === "email" ? "email" : "text"}
                    defaultValue={start[k] ?? ""}
                  />
                )}
              </Field>
            ))}
            <Check
              name="saveBilling"
              defaultChecked
              label="Keep these details for next time"
              className="sm:col-span-2"
            />
          </Card>
        </section>
      </div>
      <Totals items={items} settings={settings}>
        {f.error && <Notice tone="bad">{f.error}</Notice>}
        <Button type="submit" size="lg" busy={f.busy}>
          Place order
        </Button>
        <p className="text-sm text-mute">
          Next is a simulated payment. You will not be asked for card details.
        </p>
      </Totals>
    </form>
  );
}

/** Simulated payment screen. It never asks for card details. */
export function TestPayment({
  id,
  orderNo,
  total,
  currency,
  attempts,
}: {
  id: string;
  orderNo: string;
  total: number;
  currency: string;
  attempts: { attempt: number; status: string }[];
}) {
  const router = useRouter();
  /** The outcome being sent, or null. */
  const [busy, setBusy] = useState<string | null>(null);
  /** Message shown after a declined or cancelled payment. */
  const [result, setResult] = useState<{ kind: "failed" | "cancelled" | "error"; text: string } | null>(null);
  /** Sends the chosen outcome; a short wait makes the step readable. */
  async function pay(outcome: "success" | "declined" | "cancelled") {
    setBusy(outcome);
    setResult(null);
    try {
      const [r] = await Promise.all([
        api<{ payment: string }>("POST", `/api/orders/${id}/pay`, { outcome }),
        new Promise((d) => setTimeout(d, 700)),
      ]);
      if (r.payment === "succeeded") {
        router.push(`/order-confirmation/${id}`);
        router.refresh();
        return;
      }
      setResult(
        r.payment === "failed"
          ? {
              kind: "failed",
              text: "The test payment was declined, as you asked. Your order is saved. Try again when you are ready.",
            }
          : {
              kind: "cancelled",
              text: "You left the payment. The order is saved as a quote, and you can pay it from your account.",
            },
      );
      router.refresh();
    } catch (e) {
      setResult({ kind: "error", text: message(e) });
    }
    setBusy(null);
  }
  return (
    <div className="w-full max-w-lg overflow-hidden rounded-md border border-line bg-white">
      <p className="bg-copper px-6 py-3 font-medium">Test mode. No card details, no real charge.</p>
      <div className="p-6 sm:p-8">
        <h1 className="text-3xl">Pay for {orderNo}</h1>
        <p className="num mt-3 font-head text-5xl font-semibold">{money(total, currency)}</p>
        <p className="mt-4 text-mute-ink">
          Your order is saved and waiting for payment. This page stands in for a payment provider, so you
          choose what the provider should answer. Approving marks the order as paid and starts production.
        </p>
        <div aria-live="polite">
          {result && (
            <Notice tone={result.kind === "cancelled" ? "wait" : "bad"} className="mt-5">
              {result.text}
            </Notice>
          )}
        </div>
        <div className="mt-6 grid gap-2.5">
          <Button size="lg" busy={busy === "success"} disabled={!!busy} onClick={() => pay("success")}>
            {attempts.length ? "Try again: approve payment" : "Approve test payment"}
          </Button>
          <Button
            variant="outline"
            busy={busy === "declined"}
            disabled={!!busy}
            onClick={() => pay("declined")}
          >
            Decline test payment
          </Button>
          <Button
            variant="ghost"
            busy={busy === "cancelled"}
            disabled={!!busy}
            onClick={() => pay("cancelled")}
          >
            Leave without paying
          </Button>
        </div>
        {attempts.length > 0 && (
          <ul className="num mt-6 border-t border-line pt-4 text-sm text-mute-ink">
            {attempts.map((a) => (
              <li key={a.attempt}>
                Attempt {a.attempt}: {a.status === "cancelled" ? "Left without paying" : label(a.status)}
              </li>
            ))}
          </ul>
        )}
        {result?.kind === "cancelled" && (
          <Link
            href={`/account/orders/${id}`}
            className={buttonStyles({ variant: "outline", className: "mt-5 w-full" })}
          >
            Go to the order
          </Link>
        )}
      </div>
    </div>
  );
}
