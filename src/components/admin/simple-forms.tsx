"use client";
import { Pencil, Plus } from "lucide-react";
import { useRouter } from "@/components/progress";
import { useState } from "react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import type { Product, VolumeTier } from "@/lib/types";
import { useForm } from "../use-form";
import { Button } from "../ui/button";
import { Card, CardHead, Notice } from "../ui/display";
import { Check, Field, Input, Select, Textarea } from "../ui/field";
import { Modal } from "../ui/overlay";
import { PictureField, TierRows, tierRows, tierValues, toMajor, toMinor } from "./product-form";

/** Describes one field of a small edit dialog. */
export interface FieldSpec {
  name: string;
  label: string;
  type?: "text" | "number" | "color" | "area" | "bool" | "picture";
  hint?: string;
  suffix?: string;
}
/** Field values by name. */
type Values = Record<string, string | number | boolean>;
/** Edit dialog for small records. The field list comes from the page; the server validates. */
export function RecordDialog({
  url,
  title,
  fields,
  value,
  id,
}: {
  url: string;
  title: string;
  fields: FieldSpec[];
  value: Values;
  id?: string;
}) {
  const f = useForm();
  const router = useRouter();
  /** Whether the dialog or menu is open. */
  const [open, setOpen] = useState(false);
  /** Field values being edited. */
  const [v, setV] = useState(value);
  return (
    <>
      <Button
        variant={id ? "outline" : "primary"}
        size={id ? "sm" : "md"}
        onClick={() => {
          setV(value);
          setOpen(true);
        }}
      >
        {id ? (
          <>
            <Pencil />
            Edit
          </>
        ) : (
          <>
            <Plus />
            {title}
          </>
        )}
      </Button>
      <Modal open={open} onOpenChange={setOpen} title={title}>
        <form
          noValidate
          className="grid gap-5"
          onSubmit={(e) => {
            e.preventDefault();
            void f.run(async () => {
              await api("POST", url, { ...v, id });
              setOpen(false);
              toast.success("Saved");
              router.refresh();
            });
          }}
        >
          {fields.map((s) =>
            s.type === "bool" ? (
              <Check
                key={s.name}
                checked={!!v[s.name]}
                onChange={(e) => setV({ ...v, [s.name]: e.target.checked })}
                label={s.label}
              />
            ) : s.type === "picture" ? (
              <PictureField
                key={s.name}
                value={String(v[s.name])}
                error={f.fields[s.name]}
                onChange={(x) => setV({ ...v, [s.name]: x })}
              />
            ) : (
              <Field key={s.name} label={s.label} hint={s.hint} suffix={s.suffix} error={f.fields[s.name]}>
                {(p) =>
                  s.type === "area" ? (
                    <Textarea
                      {...p}
                      rows={3}
                      value={String(v[s.name])}
                      onChange={(e) => setV({ ...v, [s.name]: e.target.value })}
                    />
                  ) : (
                    <Input
                      {...p}
                      type={s.type === "color" ? "color" : s.type === "number" ? "number" : "text"}
                      className={s.type === "color" ? "w-20 p-1" : undefined}
                      value={String(v[s.name])}
                      onChange={(e) =>
                        setV({
                          ...v,
                          [s.name]: s.type === "number" ? Number(e.target.value) : e.target.value,
                        })
                      }
                    />
                  )
                }
              </Field>
            ),
          )}
          {f.error && <Notice tone="bad">{f.error}</Notice>}
          <Button type="submit" busy={f.busy}>
            Save
          </Button>
        </form>
      </Modal>
    </>
  );
}

/** Pricing page: one product on the left, house discounts on the right. */
export function PricingEditor({
  products,
  own,
  house,
  currency,
}: {
  products: Product[];
  own: Record<string, VolumeTier[]>;
  house: VolumeTier[];
  currency: string;
}) {
  /** Id of the product being edited. */
  const [id, setId] = useState(products[0]?.id ?? "");
  const p = products.find((x) => x.id === id);
  return (
    <div className="grid items-start gap-8 xl:grid-cols-[1.4fr_1fr]">
      {p && (
        <Card>
          <CardHead title="Product pricing" />
          <div className="p-5">
            <Field label="Product">
              {(f) => (
                <Select {...f} value={id} onChange={(e) => setId(e.target.value)}>
                  {products.map((x) => (
                    <option key={x.id} value={x.id}>
                      {x.name}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            <OneProduct key={id} p={p} own={own[id] ?? []} currency={currency} />
          </div>
        </Card>
      )}
      <House tiers={house} />
    </div>
  );
}
/** Editor for the discounts used by products without their own. */
function House({ tiers }: { tiers: VolumeTier[] }) {
  const f = useForm();
  const router = useRouter();
  /** Discount rows being edited. */
  const [t, setT] = useState(tierRows(tiers));
  return (
    <Card>
      <CardHead title="House volume discounts" />
      <div className="grid gap-4 p-5">
        <p className="text-sm text-mute-ink">
          Used by every product without its own thresholds. The discount applies to the run, not to setup.
        </p>
        <TierRows tiers={t} onChange={setT} />
        {(f.error || Object.keys(f.fields).length > 0) && (
          <Notice tone="bad">{f.error ?? Object.values(f.fields)[0]}</Notice>
        )}
        <div>
          <Button
            busy={f.busy}
            onClick={() =>
              f.run(async () => {
                await api("PUT", "/api/admin/pricing", {
                  product_id: null,
                  pricing: null,
                  tiers: tierValues(t),
                });
                toast.success("House discounts saved");
                router.refresh();
              })
            }
          >
            Save discounts
          </Button>
        </div>
      </div>
    </Card>
  );
}
/** Price editor for a single product. */
function OneProduct({ p, own, currency }: { p: Product; own: VolumeTier[]; currency: string }) {
  const f = useForm();
  const router = useRouter();
  /** Field values being edited. */
  const [v, setV] = useState({
    unit: toMajor(p.pricing.unit_base_minor),
    setup: toMajor(p.pricing.setup_minor),
    min: toMajor(p.pricing.min_order_minor),
  });
  /** Price per square metre by material id. */
  const [rates, setRates] = useState(
    Object.fromEntries(p.materials.map((m) => [m.id, toMajor(m.rate_per_m2_minor)])),
  );
  /** Discount rows being edited. */
  const [t, setT] = useState(tierRows(own));
  /** Draws a labelled money field. */
  const n = (k: "unit" | "setup" | "min", l: string) => (
    <Field label={l} suffix={currency}>
      {(x) => (
        <Input
          {...x}
          type="number"
          step="0.01"
          min={0}
          value={v[k]}
          onChange={(e) => setV({ ...v, [k]: e.target.value })}
        />
      )}
    </Field>
  );
  return (
    <div className="mt-5 grid gap-6">
      <div className="grid gap-4 sm:grid-cols-3">
        {n("unit", "Base per piece")}
        {n("setup", "Setup per order")}
        {n("min", "Minimum order")}
      </div>
      <fieldset>
        <legend className="mb-2 text-sm font-medium">Material, per square metre</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          {p.materials.map((m) => (
            <Field key={m.id} label={m.name} suffix={currency}>
              {(x) => (
                <Input
                  {...x}
                  type="number"
                  step="0.01"
                  min={0}
                  value={rates[m.id]}
                  onChange={(e) => setRates({ ...rates, [m.id]: e.target.value })}
                />
              )}
            </Field>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend className="mb-2 text-sm font-medium">Volume discounts for this product</legend>
        {!t.length && <p className="mb-2 text-sm text-mute-ink">Using the house discounts.</p>}
        <TierRows tiers={t} onChange={setT} />
      </fieldset>
      {(f.error || Object.keys(f.fields).length > 0) && (
        <Notice tone="bad">{f.error ?? Object.values(f.fields)[0]}</Notice>
      )}
      <div>
        <Button
          busy={f.busy}
          onClick={() =>
            f.run(async () => {
              await api("PUT", "/api/admin/pricing", {
                product_id: p.id,
                pricing: {
                  unit_base_minor: toMinor(v.unit),
                  setup_minor: toMinor(v.setup),
                  min_order_minor: toMinor(v.min),
                },
                tiers: tierValues(t),
                materials: Object.entries(rates).map(([id, r]) => ({ id, rate_per_m2_minor: toMinor(r) })),
              });
              toast.success("Pricing saved. New orders use it straight away");
              router.refresh();
            })
          }
        >
          Save pricing
        </Button>
      </div>
    </div>
  );
}

/** Business, money and limit settings. */
export function SettingsForm({ value }: { value: Record<string, unknown> }) {
  const f = useForm();
  const router = useRouter();
  /** Current value of a setting as text. */
  const s = (k: string) => String(value[k] ?? "");
  /** Draws a labelled settings field. */
  const i = (
    k: string,
    l: string,
    hint?: string,
    extra: React.ComponentProps<"input"> & { suffix?: string } = {},
  ) => {
    const { suffix, defaultValue, ...rest } = extra;
    return (
      <Field label={l} hint={hint} suffix={suffix} error={f.fields[k]}>
        {(p) => <Input {...p} name={k} defaultValue={defaultValue ?? s(k)} {...rest} />}
      </Field>
    );
  };
  return (
    <form
      noValidate
      className="grid max-w-4xl gap-6"
      onSubmit={f.submit(async (v) => {
        await api("PUT", "/api/admin/settings", {
          ...v,
          tax_rate_bps: Math.round(Number(v.tax_rate_bps) * 100),
          max_upload_mb: Number(v.max_upload_mb),
          max_csv_rows: Number(v.max_csv_rows),
        });
        toast.success("Settings saved");
        router.refresh();
      })}
    >
      <Card>
        <CardHead title="Business" />
        <div className="grid gap-5 p-5 sm:grid-cols-2">
          {i("business_name", "Name")}
          {i("contact_email", "Contact email")}
          {i("business_address", "Address", "Printed on invoices")}
          {i("tax_number", "Tax registration number", "Printed on invoices when set")}
        </div>
      </Card>
      <Card>
        <CardHead title="Money" />
        <div className="grid gap-5 p-5 sm:grid-cols-2">
          {i("currency", "Currency", "Three-letter code. Applies to new orders; past orders keep theirs")}
          {i("locale", "Number format", "Such as en-GB or en-IN")}
          {i("tax_label", "Tax name")}
          {i("tax_rate_bps", "Tax rate", "Added to every new order", {
            type: "number",
            step: "0.01",
            suffix: "%",
            defaultValue: Number(value.tax_rate_bps) / 100,
          })}
        </div>
      </Card>
      <Card>
        <CardHead title="Limits" />
        <div className="grid gap-5 p-5 sm:grid-cols-2">
          {i("max_upload_mb", "Largest upload", undefined, { type: "number", suffix: "MB" })}
          {i("max_csv_rows", "Most rows in a CSV", undefined, { type: "number" })}
        </div>
      </Card>
      {f.error && <Notice tone="bad">{f.error}</Notice>}
      <div>
        <Button type="submit" size="lg" busy={f.busy}>
          Save settings
        </Button>
      </div>
    </form>
  );
}
/** Button that opens a logged email in a dialog. */
export function EmailPreview({ id, subject }: { id: string; subject: string }) {
  /** Whether the dialog or menu is open. */
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
        Preview
      </Button>
      <Modal open={open} onOpenChange={setOpen} title={subject} wide>
        <iframe
          title={subject}
          src={`/api/admin/emails/${id}`}
          className="h-[60dvh] w-full border border-line"
        />
      </Modal>
    </>
  );
}
