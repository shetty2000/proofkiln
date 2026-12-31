"use client";
import { Plus, Trash2 } from "lucide-react";
import { useRouter } from "@/components/progress";
import { useState } from "react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import type { OptionChoice, Product, VolumeTier } from "@/lib/types";
import { UploadBox } from "../shop/upload-artwork";
import { useForm } from "../use-form";
import { Button } from "../ui/button";
import { Card, CardHead, Notice } from "../ui/display";
import { Check, Field, Input, Select, Textarea } from "../ui/field";

/** Pounds to pence. */
export const toMinor = (s: string | number) => Math.round(Number(s) * 100);
/** Pence to pounds, as text for an input box. */
export const toMajor = (n: number) => String(n / 100);
/** Reads a number from an input; an empty box counts as missing, not zero. */
const num = (v: string) => (v.trim() === "" ? NaN : Number(v));
/** Turns a name into a web address, such as "Beer Mats" into "beer-mats". */
const slugify = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 80);
/** Cut shapes offered in the form. */
const OUTLINES = [
  ["rect", "Rectangle"],
  ["rounded", "Rounded corners"],
  ["ellipse", "Oval or circle"],
  ["plate", "Handlebar plate"],
] as const;

/** A product option while it is being edited; amounts are still text. */
type OptRow = {
  key: string;
  label: string;
  help: string;
  default_value: string;
  choices: (Omit<OptionChoice, "amount"> & { amount: string })[];
};
/** Whether a charge type is an amount of money and not a percentage. */
const money = (c: OptionChoice["charge"]) => c === "per_unit" || c === "per_order";

/** Editable list of volume discount thresholds. */
export function TierRows({
  tiers,
  onChange,
}: {
  tiers: { min_qty: string; percent: string }[];
  onChange: (t: { min_qty: string; percent: string }[]) => void;
}) {
  return (
    <div className="grid gap-2">
      {tiers.map((t, i) => (
        <div key={i} className="flex items-end gap-2">
          <Field label={i ? "" : "From quantity"} className="flex-1">
            {(p) => (
              <Input
                {...p}
                aria-label="From quantity"
                type="number"
                min={2}
                value={t.min_qty}
                onChange={(e) =>
                  onChange(tiers.map((x, k) => (k === i ? { ...x, min_qty: e.target.value } : x)))
                }
              />
            )}
          </Field>
          <Field label={i ? "" : "Discount"} suffix="%" className="flex-1">
            {(p) => (
              <Input
                {...p}
                aria-label="Discount percent"
                type="number"
                min={0.01}
                max={90}
                step={0.5}
                value={t.percent}
                onChange={(e) =>
                  onChange(tiers.map((x, k) => (k === i ? { ...x, percent: e.target.value } : x)))
                }
              />
            )}
          </Field>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Remove threshold"
            onClick={() => onChange(tiers.filter((_, k) => k !== i))}
          >
            <Trash2 />
          </Button>
        </div>
      ))}
      <div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => onChange([...tiers, { min_qty: "", percent: "" }])}
        >
          <Plus />
          Add threshold
        </Button>
      </div>
    </div>
  );
}
/** Converts saved thresholds into editable text rows. */
export const tierRows = (t: VolumeTier[]) =>
  t.map((x) => ({ min_qty: String(x.min_qty), percent: String(x.percent_bps / 100) }));
/** Converts edited rows back into numbers for the server. */
export const tierValues = (t: { min_qty: string; percent: string }[]) =>
  t.map((x) => ({ min_qty: num(x.min_qty), percent_bps: Math.round(num(x.percent) * 100) }));

/** Upload a picture, or keep one from the public folder. */
export function PictureField({
  value,
  error,
  onChange,
}: {
  value: string;
  error?: string;
  onChange: (path: string) => void;
}) {
  /** Id of a picture uploaded just now and not saved yet. */
  const [fresh, setFresh] = useState<string | null>(null);
  const src = fresh && value.endsWith(fresh) ? `/api/uploads/${fresh}/preview` : value;
  return (
    <div className="grid gap-3 sm:col-span-2 sm:grid-cols-[12rem_1fr]">
      <div className="thumb h-40 overflow-hidden rounded-sm bg-warm-2">
        {src ? (
          <img src={src} alt="Current picture" className="max-h-full max-w-full" />
        ) : (
          <span className="text-sm text-mute-ink">No picture</span>
        )}
      </div>
      <div>
        <UploadBox
          purpose="image"
          accept=".png,.jpg,.jpeg"
          hint="PNG or JPG, about 1200 × 900 pixels"
          onDone={(x) => {
            setFresh(x.id);
            onChange(`/api/media/${x.id}`);
          }}
        />
        {value && (
          <Button variant="ghost" size="sm" className="mt-1" onClick={() => onChange("")}>
            Remove picture
          </Button>
        )}
        {error && <p className="text-sm text-bad">{error}</p>}
      </div>
    </div>
  );
}

/** Form for creating or editing a product with its materials, options and prices. */
export function ProductForm({
  product,
  ownTiers,
  categories,
  materials,
  currency,
}: {
  product: Product | null;
  ownTiers: VolumeTier[];
  categories: { id: string; name: string }[];
  materials: { id: string; name: string }[];
  currency: string;
}) {
  const f = useForm();
  const router = useRouter();
  const p = product;
  /** Text and number fields, by field name. */
  const [v, setV] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      Object.entries({
        name: p?.name ?? "",
        slug: p?.slug ?? "",
        category_id: p?.category_id ?? categories[0]?.id ?? "",
        summary: p?.summary ?? "",
        description: p?.description ?? "",
        image_url: p?.image_url ?? "",
        status: p?.status ?? "draft",
        outline: p?.outline ?? "rect",
        min_width_mm: p?.min_width_mm ?? 50,
        max_width_mm: p?.max_width_mm ?? 300,
        default_width_mm: p?.default_width_mm ?? 100,
        min_height_mm: p?.min_height_mm ?? 50,
        max_height_mm: p?.max_height_mm ?? 300,
        default_height_mm: p?.default_height_mm ?? 100,
        size_step_mm: p?.size_step_mm ?? 1,
        min_qty: p?.min_qty ?? 1,
        max_qty: p?.max_qty ?? 1000,
        qty_step: p?.qty_step ?? 1,
        bleed_mm: p?.bleed_mm ?? 3,
        safe_mm: p?.safe_mm ?? 3,
        dpi: p?.dpi ?? 300,
        unit_base: toMajor(p?.pricing.unit_base_minor ?? 0),
        setup: toMajor(p?.pricing.setup_minor ?? 0),
        min_order: toMajor(p?.pricing.min_order_minor ?? 0),
      }).map(([k, x]) => [k, String(x)]),
    ),
  );
  /** Tick boxes, by field name. */
  const [b, setB] = useState({
    is_featured: p?.is_featured ?? false,
    landscape: p?.orientations.includes("landscape") ?? true,
    portrait: p?.orientations.includes("portrait") ?? false,
    pdf: p?.output_formats.includes("pdf") ?? true,
    png: p?.output_formats.includes("png") ?? true,
    cut_line: p?.cut_line ?? false,
    crop_marks: p?.crop_marks ?? true,
    supports_csv: p?.supports_csv ?? false,
  });
  /** Price per square metre for each ticked material, by material id. */
  const [mats, setMats] = useState<Record<string, string>>(
    Object.fromEntries((p?.materials ?? []).map((m) => [m.id, toMajor(m.rate_per_m2_minor)])),
  );
  /** Quick sizes offered to customers. */
  const [presets, setPresets] = useState(
    (p?.size_presets ?? []).map((s) => ({
      label: s.label,
      width: String(s.width),
      height: String(s.height),
    })),
  );
  /** Product options such as finish or mount. */
  const [opts, setOpts] = useState<OptRow[]>(
    (p?.options ?? []).map((o) => ({
      key: o.key,
      label: o.label,
      help: o.help,
      default_value: o.default_value,
      choices: o.choices.map((c) => ({
        ...c,
        amount: money(c.charge) ? toMajor(c.amount) : String(c.amount / 100),
      })),
    })),
  );
  /** Volume discount rows being edited. */
  const [tiers, setTiers] = useState(tierRows(ownTiers));
  /** Returns a change handler for one field; the web address follows the name on new products. */
  const set = (k: string) => (e: { target: { value: string } }) =>
    setV((x) => ({
      ...x,
      [k]: e.target.value,
      ...(k === "name" && !p && x.slug === slugify(x.name) ? { slug: slugify(e.target.value) } : {}),
    }));
  /** Draws a labelled text field. */
  const text = (
    k: string,
    label: string,
    extra: React.ComponentProps<"input"> & { hint?: string; suffix?: string } = {},
  ) => {
    const { hint, suffix, className, ...rest } = extra;
    return (
      <Field label={label} error={f.fields[k]} hint={hint} suffix={suffix} className={className}>
        {(x) => <Input {...x} value={v[k]} onChange={set(k)} {...rest} />}
      </Field>
    );
  };
  /** Draws a labelled number field. */
  const n = (k: string, label: string, suffix?: string, hint?: string) =>
    text(k, label, { type: "number", step: "any", suffix, hint });
  /** Draws a tick box. */
  const bool = (k: keyof typeof b, label: string) => (
    <Check checked={b[k]} onChange={(e) => setB((x) => ({ ...x, [k]: e.target.checked }))} label={label} />
  );
  /** Updates one option. */
  const opt = (i: number, patch: Partial<OptRow>) =>
    setOpts((x) => x.map((o, k) => (k === i ? { ...o, ...patch } : o)));
  /** Updates one choice inside an option. */
  const choice = (i: number, j: number, patch: Partial<OptRow["choices"][number]>) =>
    opt(i, { choices: opts[i].choices.map((c, k) => (k === j ? { ...c, ...patch } : c)) });

  /** Converts the form into the server's format and saves it. */
  const save = () =>
    f.run(async () => {
      /** Reads a field as a number. */
      const N = (k: string) => num(v[k]);
      const r = await api<{ id: string }>("POST", "/api/admin/products", {
        id: p?.id,
        category_id: v.category_id,
        slug: v.slug,
        name: v.name,
        summary: v.summary,
        description: v.description,
        image_url: v.image_url,
        status: v.status,
        outline: v.outline,
        is_featured: b.is_featured,
        ...Object.fromEntries(
          [
            "min_width_mm",
            "max_width_mm",
            "default_width_mm",
            "min_height_mm",
            "max_height_mm",
            "default_height_mm",
            "size_step_mm",
            "min_qty",
            "max_qty",
            "qty_step",
            "bleed_mm",
            "safe_mm",
            "dpi",
          ].map((k) => [k, N(k)]),
        ),
        size_presets: presets.map((s) => ({ label: s.label, width: num(s.width), height: num(s.height) })),
        orientations: [b.landscape && "landscape", b.portrait && "portrait"].filter(Boolean),
        output_formats: [b.pdf && "pdf", b.png && "png"].filter(Boolean),
        cut_line: b.cut_line,
        crop_marks: b.crop_marks,
        supports_csv: b.supports_csv,
        materials: Object.entries(mats).map(([id, r]) => ({ id, rate_per_m2_minor: toMinor(r) })),
        options: opts.map((o) => ({
          ...o,
          choices: o.choices.map(({ outline, ...c }) => ({
            ...c,
            amount: c.charge === "none" ? 0 : Math.round(num(c.amount) * 100),
            ...(outline ? { outline } : {}),
          })),
        })),
        tiers: tierValues(tiers),
        pricing: {
          unit_base_minor: toMinor(v.unit_base),
          setup_minor: toMinor(v.setup),
          min_order_minor: toMinor(v.min_order),
        },
      });
      toast.success("Product saved");
      router.push(`/admin/products/${r.id}`);
      router.refresh();
    });
  const grid = "grid gap-5 p-5 sm:grid-cols-2 lg:grid-cols-4";
  return (
    <form
      noValidate
      className="grid gap-6"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <Card>
        <CardHead title="Basics" />
        <div className="grid gap-5 p-5 sm:grid-cols-2">
          {text("name", "Name")}
          {text("slug", "Web address", { hint: "/product/…" })}
          <Field label="Division" error={f.fields.category_id}>
            {(x) => (
              <Select {...x} value={v.category_id} onChange={set("category_id")}>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="Status" hint="Only active products can be ordered">
            {(x) => (
              <Select {...x} value={v.status} onChange={set("status")}>
                <option value="draft">Draft</option>
                <option value="active">Active</option>
                <option value="archived">Archived</option>
              </Select>
            )}
          </Field>
          {text("summary", "One-line summary", { className: "sm:col-span-2" })}
          <Field label="Description" error={f.fields.description} className="sm:col-span-2">
            {(x) => <Textarea {...x} rows={3} value={v.description} onChange={set("description")} />}
          </Field>
          <PictureField
            value={v.image_url}
            error={f.fields.image_url}
            onChange={(image_url) => setV((x) => ({ ...x, image_url }))}
          />
          <div className="self-center">{bool("is_featured", "Show on the homepage")}</div>
        </div>
      </Card>
      <Card>
        <CardHead title="Sizes and quantity" />
        <div className={grid}>
          {n("min_width_mm", "Smallest width", "mm")}
          {n("max_width_mm", "Largest width", "mm")}
          {n("default_width_mm", "Starting width", "mm")}
          {n("size_step_mm", "Size step", "mm")}
          {n("min_height_mm", "Smallest height", "mm")}
          {n("max_height_mm", "Largest height", "mm")}
          {n("default_height_mm", "Starting height", "mm")}
          <div />
          {n("min_qty", "Smallest quantity")}
          {n("max_qty", "Largest quantity")}
          {n("qty_step", "Quantity step")}
        </div>
        <div className="grid gap-5 border-t border-line p-5 lg:grid-cols-2">
          <fieldset>
            <legend className="mb-2 text-sm font-medium">Orientations</legend>
            <div className="flex gap-6">
              {bool("landscape", "Landscape")}
              {bool("portrait", "Portrait")}
            </div>
            <p className="mt-2 text-sm text-mute-ink">Limits above are for landscape. Portrait swaps them.</p>
            {f.fields.orientations && <p className="mt-1 text-sm text-bad">{f.fields.orientations}</p>}
          </fieldset>
          <fieldset>
            <legend className="mb-2 text-sm font-medium">Quick sizes</legend>
            <div className="grid gap-2">
              {presets.map((s, i) => (
                <div key={i} className="flex gap-2">
                  <Input
                    aria-label="Name"
                    value={s.label}
                    onChange={(e) =>
                      setPresets(presets.map((x, k) => (k === i ? { ...x, label: e.target.value } : x)))
                    }
                  />
                  <Input
                    aria-label="Width in mm"
                    type="number"
                    className="w-24 shrink-0"
                    value={s.width}
                    onChange={(e) =>
                      setPresets(presets.map((x, k) => (k === i ? { ...x, width: e.target.value } : x)))
                    }
                  />
                  <Input
                    aria-label="Height in mm"
                    type="number"
                    className="w-24 shrink-0"
                    value={s.height}
                    onChange={(e) =>
                      setPresets(presets.map((x, k) => (k === i ? { ...x, height: e.target.value } : x)))
                    }
                  />
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label="Remove size"
                    onClick={() => setPresets(presets.filter((_, k) => k !== i))}
                  >
                    <Trash2 />
                  </Button>
                </div>
              ))}
              <div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setPresets([...presets, { label: "", width: "", height: "" }])}
                >
                  <Plus />
                  Add size
                </Button>
              </div>
            </div>
          </fieldset>
        </div>
      </Card>
      <Card>
        <CardHead title="Materials and price" />
        <div className="p-5">
          <p className="mb-3 text-sm text-mute-ink">
            Tick the materials this product can use and set each one&apos;s net price per square metre in{" "}
            {currency}.
          </p>
          {f.fields.materials && (
            <Notice tone="bad" className="mb-3">
              {f.fields.materials}
            </Notice>
          )}
          <div className="grid gap-x-8 gap-y-2 md:grid-cols-2">
            {materials.map((m) => (
              <div key={m.id} className="flex min-h-11 items-center justify-between gap-3">
                <Check
                  checked={m.id in mats}
                  onChange={(e) =>
                    setMats((x) => {
                      const c = { ...x };
                      if (e.target.checked) c[m.id] = "0";
                      else delete c[m.id];
                      return c;
                    })
                  }
                  label={m.name}
                />
                {m.id in mats && (
                  <Input
                    aria-label={`${m.name} price per square metre`}
                    type="number"
                    step="0.01"
                    min={0}
                    className="w-28 text-right"
                    value={mats[m.id]}
                    onChange={(e) => setMats((x) => ({ ...x, [m.id]: e.target.value }))}
                  />
                )}
              </div>
            ))}
          </div>
        </div>
        <div className="grid gap-5 border-t border-line p-5 sm:grid-cols-3">
          {n("unit_base", `Base price per piece, ${currency}`)}
          {n("setup", `Setup charge per order, ${currency}`)}
          {n("min_order", `Minimum order value, ${currency}`)}
        </div>
        <div className="border-t border-line p-5">
          <h3 className="mb-1 text-base">Volume discounts</h3>
          <p className="mb-3 text-sm text-mute-ink">
            Leave empty to use the house discounts from the Pricing page.
          </p>
          {f.fields.tiers && (
            <Notice tone="bad" className="mb-3">
              {f.fields.tiers}
            </Notice>
          )}
          <div className="max-w-md">
            <TierRows tiers={tiers} onChange={setTiers} />
          </div>
        </div>
      </Card>
      <Card>
        <CardHead title="Options">
          <Button
            variant="outline"
            size="sm"
            onClick={() =>
              setOpts([
                ...opts,
                {
                  key: `option_${opts.length + 1}`,
                  label: "New option",
                  help: "",
                  default_value: "a",
                  choices: [{ value: "a", label: "First choice", charge: "none", amount: "0" }],
                },
              ])
            }
          >
            <Plus />
            Add option
          </Button>
        </CardHead>
        {f.fields.options && (
          <Notice tone="bad" className="m-5">
            {f.fields.options}
          </Notice>
        )}
        {!opts.length && (
          <p className="p-5 text-mute-ink">
            No extra options. Add one for things like finish, holes or mounting.
          </p>
        )}
        {opts.map((o, i) => (
          <div key={i} className="border-b border-line p-5 last:border-0">
            <div className="flex flex-wrap items-end gap-3">
              <Field label="Label" className="min-w-40 flex-1">
                {(x) => <Input {...x} value={o.label} onChange={(e) => opt(i, { label: e.target.value })} />}
              </Field>
              <Field label="Key" className="w-40">
                {(x) => <Input {...x} value={o.key} onChange={(e) => opt(i, { key: e.target.value })} />}
              </Field>
              <Field label="Help text" className="min-w-40 flex-1">
                {(x) => <Input {...x} value={o.help} onChange={(e) => opt(i, { help: e.target.value })} />}
              </Field>
              <Button
                variant="ghost"
                size="icon"
                aria-label={`Remove ${o.label}`}
                onClick={() => setOpts(opts.filter((_, k) => k !== i))}
              >
                <Trash2 />
              </Button>
            </div>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[720px] text-left text-sm">
                <thead>
                  <tr className="text-mute-ink">
                    <th className="pb-1.5 font-medium">Default</th>
                    <th className="pb-1.5 font-medium">Value</th>
                    <th className="pb-1.5 font-medium">Label</th>
                    <th className="pb-1.5 font-medium">Charge</th>
                    <th className="pb-1.5 font-medium">Amount</th>
                    <th className="pb-1.5 font-medium">Cut shape</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {o.choices.map((c, j) => (
                    <tr key={j}>
                      <td className="py-1">
                        <input
                          type="radio"
                          aria-label={`${c.label} is the default`}
                          name={`d${i}`}
                          className="size-4.5 accent-ink"
                          checked={o.default_value === c.value}
                          onChange={() => opt(i, { default_value: c.value })}
                        />
                      </td>
                      <td className="py-1 pr-2">
                        <Input
                          aria-label="Value"
                          value={c.value}
                          onChange={(e) => {
                            const was = c.value;
                            choice(i, j, { value: e.target.value });
                            if (o.default_value === was)
                              setOpts((x) =>
                                x.map((y, k) => (k === i ? { ...y, default_value: e.target.value } : y)),
                              );
                          }}
                        />
                      </td>
                      <td className="py-1 pr-2">
                        <Input
                          aria-label="Label"
                          value={c.label}
                          onChange={(e) => choice(i, j, { label: e.target.value })}
                        />
                      </td>
                      <td className="py-1 pr-2">
                        <Select
                          aria-label="Charge"
                          value={c.charge}
                          onChange={(e) => choice(i, j, { charge: e.target.value as OptionChoice["charge"] })}
                        >
                          <option value="none">Free</option>
                          <option value="per_unit">Per piece</option>
                          <option value="per_order">Per order</option>
                          <option value="percent">Percent</option>
                        </Select>
                      </td>
                      <td className="py-1 pr-2">
                        <Input
                          aria-label="Amount"
                          type="number"
                          step="0.01"
                          min={0}
                          disabled={c.charge === "none"}
                          value={c.amount}
                          onChange={(e) => choice(i, j, { amount: e.target.value })}
                        />
                      </td>
                      <td className="py-1 pr-2">
                        <Select
                          aria-label="Cut shape"
                          value={c.outline ?? ""}
                          onChange={(e) => choice(i, j, { outline: (e.target.value || undefined) as never })}
                        >
                          <option value="">No change</option>
                          {OUTLINES.map(([k, l]) => (
                            <option key={k} value={k}>
                              {l}
                            </option>
                          ))}
                        </Select>
                      </td>
                      <td>
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={`Remove ${c.label}`}
                          disabled={o.choices.length === 1}
                          onClick={() => opt(i, { choices: o.choices.filter((_, k) => k !== j) })}
                        >
                          <Trash2 />
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Button
              variant="ghost"
              size="sm"
              className="mt-1"
              onClick={() =>
                opt(i, {
                  choices: [
                    ...o.choices,
                    {
                      value: `choice-${o.choices.length + 1}`,
                      label: "New choice",
                      charge: "none",
                      amount: "0",
                    },
                  ],
                })
              }
            >
              <Plus />
              Add choice
            </Button>
          </div>
        ))}
      </Card>
      <Card>
        <CardHead title="Print output" />
        <div className={grid}>
          <Field label="Cut shape">
            {(x) => (
              <Select {...x} value={v.outline} onChange={set("outline")}>
                {OUTLINES.map(([k, l]) => (
                  <option key={k} value={k}>
                    {l}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          {n("bleed_mm", "Bleed", "mm")}
          {n("safe_mm", "Safe margin", "mm")}
          {n("dpi", "Resolution", "dpi")}
        </div>
        <div className="flex flex-wrap gap-x-8 gap-y-3 border-t border-line p-5">
          {bool("pdf", "Make a PDF")}
          {bool("png", "Make a PNG")}
          {bool("crop_marks", "Add crop marks")}
          {bool("cut_line", "Add a cut contour")}
          {bool("supports_csv", "Allow CSV merge")}
        </div>
        {f.fields.output_formats && <p className="px-5 pb-4 text-sm text-bad">{f.fields.output_formats}</p>}
      </Card>
      {(f.error || Object.keys(f.fields).length > 0) && (
        <Notice tone="bad">{f.error ?? Object.values(f.fields)[0]}</Notice>
      )}
      <div className="sticky bottom-0 -mx-5 border-t border-line bg-warm px-5 py-4">
        <Button type="submit" size="lg" busy={f.busy}>
          {p ? "Save product" : "Create product"}
        </Button>
      </div>
    </form>
  );
}
