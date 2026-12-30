"use client";
import { Minus, Plus } from "lucide-react";
import { useState } from "react";
import { sizeLimits, type FieldErrors } from "@/lib/config-rules";
import type { Orientation, Product, ProductConfig } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Field, Input, Select } from "../ui/field";

/** Keeps what the person is typing separate from the parsed number, so clearing the box does not fight them. */
function NumberInput({
  value,
  onValue,
  ...p
}: Omit<React.ComponentProps<"input">, "value"> & { value: number; onValue: (n: number) => void }) {
  /** Exactly what is in the box, even if it is not a number yet. */
  const [text, setText] = useState(String(value));
  /** Last value received from the parent, used to spot outside changes. */
  const [seen, setSeen] = useState(value);
  if (!Object.is(value, seen)) {
    // Object.is, because an empty box is NaN
    setSeen(value);
    if (Number(text) !== value && !(Number.isNaN(value) && text === ""))
      setText(Number.isNaN(value) ? "" : String(value));
  }
  return (
    <Input
      {...p}
      type="number"
      inputMode="decimal"
      value={text}
      onChange={(e) => {
        setText(e.target.value);
        const n = e.target.value === "" ? NaN : Number(e.target.value);
        setSeen(n);
        onValue(n);
      }}
    />
  );
}
/** Shared style of group headings. */
const legend = "mb-2 block text-sm font-medium";
/** Style of a selectable button. */
const chip = (on: boolean) =>
  cn(
    "rounded-sm border px-3.5 py-2 text-left text-[0.9375rem] transition-colors",
    on ? "border-ink bg-ink text-warm" : "border-ink/25 bg-white hover:border-ink",
  );

/** Size, orientation, material, option and quantity controls for a product. */
export function ConfigFields({
  product: p,
  value: c,
  onChange,
  errors,
  lockQuantity,
}: {
  product: Product;
  value: ProductConfig;
  onChange: (c: ProductConfig) => void;
  errors: FieldErrors;
  lockQuantity?: string;
}) {
  /** Merges changes into the configuration. */
  const set = (patch: Partial<ProductConfig>) => onChange({ ...c, ...patch });
  const lim = sizeLimits(p, c.orientation);
  /** Switches orientation by swapping width and height. */
  const orient = (o: Orientation) => {
    if (o !== c.orientation) set({ orientation: o, width: c.height, height: c.width });
  };
  /** Applies a quick size, keeping the current orientation. */
  const preset = (w: number, h: number) =>
    set(
      c.orientation === "portrait" && p.orientations.length > 1 && w > h
        ? { width: h, height: w }
        : { width: w, height: h },
    );
  /** Raises or lowers the quantity by one step within the limits. */
  const bump = (d: number) => {
    const q =
      Math.round((Number.isFinite(c.quantity) ? c.quantity : p.min_qty) / p.qty_step) * p.qty_step +
      d * p.qty_step;
    set({ quantity: Math.min(p.max_qty, Math.max(p.min_qty, q)) });
  };
  const discounted = p.tiers.filter((t) => t.min_qty <= p.max_qty && t.min_qty >= p.min_qty);
  return (
    <div className="grid gap-7">
      <fieldset>
        <legend className={legend}>Size</legend>
        {p.size_presets.length > 0 && (
          <div className="mb-3 flex flex-wrap gap-2">
            {p.size_presets.map((s) => {
              const on = [c.width, c.height].sort().join() === [s.width, s.height].sort().join();
              return (
                <button
                  key={s.label}
                  type="button"
                  aria-pressed={on}
                  onClick={() => preset(s.width, s.height)}
                  className={chip(on)}
                >
                  {s.label}{" "}
                  <span className={cn("num", on ? "text-warm/75" : "text-mute-ink")}>
                    {s.width} × {s.height}
                  </span>
                </button>
              );
            })}
          </div>
        )}
        <div className="grid grid-cols-2 gap-3">
          <Field label="Width" suffix="mm" error={errors.width} hint={`${lim.minW} to ${lim.maxW}`}>
            {(f) => (
              <NumberInput
                {...f}
                value={c.width}
                min={lim.minW}
                max={lim.maxW}
                step={p.size_step_mm}
                onValue={(width) => set({ width })}
              />
            )}
          </Field>
          <Field label="Height" suffix="mm" error={errors.height} hint={`${lim.minH} to ${lim.maxH}`}>
            {(f) => (
              <NumberInput
                {...f}
                value={c.height}
                min={lim.minH}
                max={lim.maxH}
                step={p.size_step_mm}
                onValue={(height) => set({ height })}
              />
            )}
          </Field>
        </div>
      </fieldset>
      {p.orientations.length > 1 && (
        <fieldset>
          <legend className={legend}>Orientation</legend>
          <div className="flex gap-2">
            {p.orientations.map((o) => (
              <button
                key={o}
                type="button"
                aria-pressed={c.orientation === o}
                onClick={() => orient(o)}
                className={cn(chip(c.orientation === o), "flex items-center gap-2.5")}
              >
                <span
                  aria-hidden
                  className={cn("border border-current", o === "landscape" ? "h-3 w-4.5" : "h-4.5 w-3")}
                />
                {o === "landscape" ? "Landscape" : "Portrait"}
              </button>
            ))}
          </div>
          {errors.orientation && <p className="mt-1.5 text-sm text-bad">{errors.orientation}</p>}
        </fieldset>
      )}
      <fieldset>
        <legend className={legend}>Material</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {p.materials.map((m) => (
            <label
              key={m.id}
              className={cn(
                "flex cursor-pointer items-center gap-3 rounded-sm border bg-white p-3 transition-colors has-focus-visible:outline-2 has-focus-visible:outline-copper",
                c.materialId === m.id ? "border-ink ring-1 ring-ink" : "border-ink/25 hover:border-ink",
              )}
            >
              <input
                type="radio"
                name="material"
                className="sr-only"
                checked={c.materialId === m.id}
                onChange={() => set({ materialId: m.id })}
              />
              <span
                aria-hidden
                className="size-9 shrink-0 rounded-sm border border-ink/15"
                style={{ background: m.swatch }}
              />
              <span className="min-w-0">
                <span className="block font-medium leading-tight">{m.name}</span>
                <span className="block text-sm leading-snug text-mute-ink">{m.description}</span>
              </span>
            </label>
          ))}
        </div>
        {errors.materialId && <p className="mt-1.5 text-sm text-bad">{errors.materialId}</p>}
      </fieldset>
      {p.options.length > 0 && (
        <div className="grid gap-5 sm:grid-cols-2">
          {p.options.map((o) => (
            <Field key={o.key} label={o.label} hint={o.help || undefined} error={errors[`options.${o.key}`]}>
              {(f) => (
                <Select
                  {...f}
                  value={c.options[o.key]}
                  onChange={(e) => set({ options: { ...c.options, [o.key]: e.target.value } })}
                >
                  {o.choices.map((x) => (
                    <option key={x.value} value={x.value}>
                      {x.label}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
          ))}
        </div>
      )}
      <div>
        <Field
          label="Quantity"
          error={errors.quantity}
          hint={
            lockQuantity ??
            `${p.min_qty.toLocaleString("en")} to ${p.max_qty.toLocaleString("en")}${p.qty_step > 1 ? `, in steps of ${p.qty_step}` : ""}`
          }
        >
          {(f) => (
            <div className="flex">
              <button
                type="button"
                aria-label="Decrease quantity"
                disabled={!!lockQuantity}
                onClick={() => bump(-1)}
                className="grid h-11 w-12 shrink-0 place-items-center rounded-l-sm border border-r-0 border-ink/25 bg-white hover:bg-warm disabled:opacity-50"
              >
                <Minus size={16} />
              </button>
              <NumberInput
                {...f}
                className="rounded-none text-center"
                disabled={!!lockQuantity}
                value={c.quantity}
                min={p.min_qty}
                max={p.max_qty}
                step={p.qty_step}
                onValue={(quantity) => set({ quantity })}
              />
              <button
                type="button"
                aria-label="Increase quantity"
                disabled={!!lockQuantity}
                onClick={() => bump(1)}
                className="grid h-11 w-12 shrink-0 place-items-center rounded-r-sm border border-l-0 border-ink/25 bg-white hover:bg-warm disabled:opacity-50"
              >
                <Plus size={16} />
              </button>
            </div>
          )}
        </Field>
        {discounted.length > 0 && !lockQuantity && (
          <div className="mt-3 flex flex-wrap gap-2" aria-label="Volume discounts">
            {discounted.map((t) => {
              const q = Math.ceil(t.min_qty / p.qty_step) * p.qty_step;
              return (
                <button
                  key={t.min_qty}
                  type="button"
                  onClick={() => set({ quantity: q })}
                  className={cn(
                    "num rounded-sm border px-2.5 py-1.5 text-sm transition-colors max-sm:py-2",
                    c.quantity >= t.min_qty
                      ? "border-pine bg-pine text-white"
                      : "border-ink/20 hover:border-ink",
                  )}
                >
                  {t.min_qty.toLocaleString("en")}+ saves {t.percent_bps / 100}%
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
