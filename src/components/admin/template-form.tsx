"use client";
import { Plus, Trash2 } from "lucide-react";
import { useRouter } from "@/components/progress";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { docFromTemplate, outlinePath } from "@/lib/artwork/geometry";
import { docToSvg } from "@/lib/artwork/svg";
import type { ShapeElement, Template, TemplatePlaceholder } from "@/lib/artwork/types";
import { validateDoc } from "@/lib/artwork/validate";
import { FONTS } from "@/lib/fonts";
import type { Outline } from "@/lib/types";
import { getFont, loadFont } from "../studio/fonts";
import { useForm } from "../use-form";
import { Button } from "../ui/button";
import { Card, CardHead, Notice } from "../ui/display";
import { Check, Field, Input, Select } from "../ui/field";

/** The product details a template needs. */
type P = {
  id: string;
  name: string;
  width: number;
  height: number;
  bleed: number;
  safe: number;
  outline: Outline;
};
/** Number field that keeps half-typed input until it is valid. */
const N = ({
  label,
  value,
  onValue,
  step = 0.5,
}: {
  label: string;
  value: number;
  onValue: (n: number) => void;
  step?: number;
}) => {
  /** Text being typed, or null when the saved value should be shown. */
  const [t, setT] = useState<string | null>(null);
  return (
    <Field label={label}>
      {(p) => (
        <Input
          {...p}
          type="number"
          step={step}
          value={t ?? (Number.isFinite(value) ? value : "")}
          onChange={(e) => {
            setT(e.target.value);
            if (e.target.value !== "" && Number.isFinite(Number(e.target.value)))
              onValue(Number(e.target.value));
          }}
          onBlur={() => setT(null)}
        />
      )}
    </Field>
  );
};

/** Template editor: every value is a number the print engine reads, previewed live with that engine. */
export function TemplateForm({ template, products }: { template: Template | null; products: P[] }) {
  const f = useForm();
  const router = useRouter();
  const p0 = products[0];
  /** Text being typed, or null when the saved value should be shown. */
  const [t, setT] = useState<Template>(
    () =>
      template ?? {
        id: "",
        product_id: p0.id,
        name: "",
        description: "",
        width_mm: p0.width,
        height_mm: p0.height,
        bleed_mm: p0.bleed,
        safe_mm: p0.safe,
        min_text_pt: 6,
        max_text_pt: 800,
        background: "#FFFFFF",
        artwork: [],
        is_active: true,
        sort_order: 0,
        placeholders: [],
      },
  );
  /** Goes up when fonts or images finish loading, which triggers a redraw. */
  const [tick, setTick] = useState(0);
  const prod = products.find((p) => p.id === t.product_id) ?? p0;
  /** Updates fields of the template. */
  const set = (x: Partial<Template>) => setT((o) => ({ ...o, ...x }));
  /** Updates one placeholder. */
  const ph = (i: number, x: Partial<TemplatePlaceholder>) =>
    set({ placeholders: t.placeholders.map((p, k) => (k === i ? { ...p, ...x } : p)) });
  /** Updates one fixed shape. */
  const art = (i: number, x: Partial<ShapeElement>) =>
    set({ artwork: t.artwork.map((a, k) => (k === i ? ({ ...a, ...x } as ShapeElement) : a)) });
  const fonts = [...new Set(t.placeholders.map((p) => p.font_id))].sort().join();
  useEffect(() => {
    void Promise.all(fonts.split(",").filter(Boolean).map(loadFont)).then(() => setTick((n) => n + 1));
  }, [fonts]);
  const view = useMemo(() => {
    void tick;
    try {
      if (!t.placeholders.every((p) => getFont(p.font_id))) return null;
      const d = docFromTemplate(t, t.width_mm, t.height_mm);
      const s = Math.max(t.width_mm, t.height_mm);
      const safe = Math.max(t.safe_mm, prod.safe);
      const overlay = `<path d="${outlinePath(prod.outline, t.width_mm, t.height_mm)}" fill="none" stroke="#fff" stroke-width="${s * 0.005}"/><path d="${outlinePath(prod.outline, t.width_mm, t.height_mm)}" fill="none" stroke="#101820" stroke-width="${s * 0.0025}"/><path d="${outlinePath(prod.outline, t.width_mm, t.height_mm, -safe)}" fill="none" stroke="#C58A50" stroke-width="${s * 0.003}" stroke-dasharray="${s * 0.015}"/>${d.elements
        .filter((e) => !e.decor)
        .map(
          (e) =>
            `<rect x="${e.x - e.w / 2}" y="${e.y - e.h / 2}" width="${e.w}" height="${e.h}" fill="none" stroke="#1F6FEB" stroke-width="${s * 0.0025}" stroke-dasharray="${s * 0.008}"/>`,
        )
        .join("")}`;
      return {
        src: `data:image/svg+xml;utf8,${encodeURIComponent(docToSvg(d, { bleed: t.bleed_mm, outline: prod.outline, fonts: getFont, image: () => null, widthPx: 900, overlay }))}`,
        issues: validateDoc(
          d,
          { safe, outline: prod.outline, minTextPt: t.min_text_pt, maxTextPt: t.max_text_pt },
          getFont,
          t,
          () => null,
        ).filter((i) => i.level === "error" && i.code !== "EMPTY"),
      };
    } catch {
      return null;
    }
  }, [t, tick, prod]);
  return (
    <form
      noValidate
      className="grid items-start gap-8 xl:grid-cols-[1.3fr_1fr]"
      onSubmit={(e) => {
        e.preventDefault();
        void f.run(async () => {
          const { id, product_name, ...body } = t;
          void product_name;
          const r = await api<{ id: string }>("POST", "/api/admin/templates", {
            ...body,
            id: id || undefined,
            placeholders: t.placeholders.map((x, i) => {
              const { id: pid, ...rest } = x;
              void pid;
              return { ...rest, sort_order: i };
            }),
          });
          toast.success("Template saved");
          router.push(`/admin/templates/${r.id}`);
          router.refresh();
        });
      }}
    >
      <div className="grid gap-6">
        <Card>
          <CardHead title="Template" />
          <div className="grid gap-5 p-5 sm:grid-cols-2">
            <Field label="Name" error={f.fields.name}>
              {(p) => <Input {...p} value={t.name} onChange={(e) => set({ name: e.target.value })} />}
            </Field>
            <Field label="Product">
              {(p) => (
                <Select
                  {...p}
                  value={t.product_id}
                  onChange={(e) => {
                    const n = products.find((x) => x.id === e.target.value)!;
                    set({
                      product_id: n.id,
                      ...(template
                        ? {}
                        : { width_mm: n.width, height_mm: n.height, bleed_mm: n.bleed, safe_mm: n.safe }),
                    });
                  }}
                >
                  {products.map((x) => (
                    <option key={x.id} value={x.id}>
                      {x.name}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            <Field label="Description" className="sm:col-span-2">
              {(p) => (
                <Input {...p} value={t.description} onChange={(e) => set({ description: e.target.value })} />
              )}
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-4 border-t border-line p-5 sm:grid-cols-4">
            <N label="Width, mm" value={t.width_mm} onValue={(width_mm) => set({ width_mm })} />
            <N label="Height, mm" value={t.height_mm} onValue={(height_mm) => set({ height_mm })} />
            <N label="Bleed, mm" value={t.bleed_mm} onValue={(bleed_mm) => set({ bleed_mm })} />
            <N label="Safe margin, mm" value={t.safe_mm} onValue={(safe_mm) => set({ safe_mm })} />
            <N
              label="Smallest text, pt"
              value={t.min_text_pt}
              onValue={(min_text_pt) => set({ min_text_pt })}
            />
            <N
              label="Largest text, pt"
              value={t.max_text_pt}
              onValue={(max_text_pt) => set({ max_text_pt })}
            />
            <Field label="Background">
              {(p) => (
                <Input
                  {...p}
                  type="color"
                  className="p-1"
                  value={t.background}
                  onChange={(e) => set({ background: e.target.value.toUpperCase() })}
                />
              )}
            </Field>
            <Check
              className="self-end pb-3"
              checked={t.is_active}
              onChange={(e) => set({ is_active: e.target.checked })}
              label="Offer in the studio"
            />
          </div>
        </Card>
        <Card>
          <CardHead title="Placeholders">
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                set({
                  placeholders: [
                    ...t.placeholders,
                    {
                      key: `field_${t.placeholders.length + 1}`,
                      label: "New field",
                      default_value: "Text",
                      x_mm: t.width_mm * 0.15,
                      y_mm: t.height_mm * 0.4,
                      width_mm: t.width_mm * 0.7,
                      height_mm: t.height_mm * 0.2,
                      font_id: "anton",
                      color: "#101820",
                      align: "center",
                      min_pt: 8,
                      max_pt: 60,
                      min_tracking: 0,
                      max_tracking: 0,
                      shrink_to_fit: true,
                      required: true,
                      sort_order: 99,
                    },
                  ],
                })
              }
            >
              <Plus />
              Add placeholder
            </Button>
          </CardHead>
          {!t.placeholders.length && (
            <p className="p-5 text-mute-ink">
              Placeholders are the boxes customers fill in, and the ones a CSV can feed.
            </p>
          )}
          {t.placeholders.map((p, i) => (
            <details key={i} className="border-b border-line last:border-0" open={t.placeholders.length < 3}>
              <summary className="flex list-none items-center justify-between px-5 py-3 font-medium">
                {p.label}
                <span className="num text-sm font-normal text-mute-ink">
                  {p.min_pt} to {p.max_pt} pt
                </span>
              </summary>
              <div className="grid grid-cols-2 gap-4 px-5 pb-5 sm:grid-cols-4">
                <Field label="Label">
                  {(x) => <Input {...x} value={p.label} onChange={(e) => ph(i, { label: e.target.value })} />}
                </Field>
                <Field label="Key">
                  {(x) => <Input {...x} value={p.key} onChange={(e) => ph(i, { key: e.target.value })} />}
                </Field>
                <Field label="Starting text" className="col-span-2">
                  {(x) => (
                    <Input
                      {...x}
                      value={p.default_value}
                      onChange={(e) => ph(i, { default_value: e.target.value })}
                    />
                  )}
                </Field>
                <N label="Left, mm" value={p.x_mm} onValue={(x_mm) => ph(i, { x_mm })} />
                <N label="Top, mm" value={p.y_mm} onValue={(y_mm) => ph(i, { y_mm })} />
                <N label="Width, mm" value={p.width_mm} onValue={(width_mm) => ph(i, { width_mm })} />
                <N label="Height, mm" value={p.height_mm} onValue={(height_mm) => ph(i, { height_mm })} />
                <Field label="Font">
                  {(x) => (
                    <Select {...x} value={p.font_id} onChange={(e) => ph(i, { font_id: e.target.value })}>
                      {FONTS.map((o) => (
                        <option key={o.id} value={o.id}>
                          {o.name}
                        </option>
                      ))}
                    </Select>
                  )}
                </Field>
                <Field label="Align">
                  {(x) => (
                    <Select
                      {...x}
                      value={p.align}
                      onChange={(e) => ph(i, { align: e.target.value as never })}
                    >
                      <option value="left">Left</option>
                      <option value="center">Centre</option>
                      <option value="right">Right</option>
                    </Select>
                  )}
                </Field>
                <Field label="Colour">
                  {(x) => (
                    <Input
                      {...x}
                      type="color"
                      className="p-1"
                      value={p.color}
                      onChange={(e) => ph(i, { color: e.target.value.toUpperCase() })}
                    />
                  )}
                </Field>
                <div />
                <N label="Smallest, pt" value={p.min_pt} onValue={(min_pt) => ph(i, { min_pt })} />
                <N label="Largest, pt" value={p.max_pt} onValue={(max_pt) => ph(i, { max_pt })} />
                <N
                  label="Tightest spacing"
                  step={5}
                  value={p.min_tracking}
                  onValue={(min_tracking) => ph(i, { min_tracking: Math.round(min_tracking) })}
                />
                <N
                  label="Widest spacing"
                  step={5}
                  value={p.max_tracking}
                  onValue={(max_tracking) => ph(i, { max_tracking: Math.round(max_tracking) })}
                />
                <Check
                  className="col-span-2"
                  checked={p.shrink_to_fit}
                  onChange={(e) => ph(i, { shrink_to_fit: e.target.checked })}
                  label="Shrink long text to fit"
                />
                <Check
                  checked={p.required}
                  onChange={(e) => ph(i, { required: e.target.checked })}
                  label="Required"
                />
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => set({ placeholders: t.placeholders.filter((_, k) => k !== i) })}
                >
                  <Trash2 />
                  Remove
                </Button>
              </div>
            </details>
          ))}
        </Card>
        <Card>
          <CardHead title="Fixed shapes">
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                set({
                  artwork: [
                    ...t.artwork,
                    {
                      id: `art-${Date.now()}`,
                      type: "shape",
                      shape: "rect",
                      x: t.width_mm / 2,
                      y: t.height_mm / 2,
                      w: t.width_mm / 3,
                      h: t.height_mm / 6,
                      rotation: 0,
                      fill: "#C58A50",
                      stroke: null,
                      strokeWidth: 0,
                      radius: 0,
                      decor: true,
                    },
                  ],
                })
              }
            >
              <Plus />
              Add shape
            </Button>
          </CardHead>
          {!t.artwork.length && (
            <p className="p-5 text-mute-ink">
              Bands and rules behind the text. Customers cannot move them, and they may run into the bleed.
            </p>
          )}
          {t.artwork.map(
            (a, i) =>
              a.type === "shape" && (
                <div
                  key={a.id}
                  className="grid grid-cols-2 items-end gap-4 border-b border-line p-5 last:border-0 sm:grid-cols-7"
                >
                  <Field label="Shape">
                    {(x) => (
                      <Select
                        {...x}
                        value={a.shape}
                        onChange={(e) => art(i, { shape: e.target.value as never })}
                      >
                        <option value="rect">Box</option>
                        <option value="ellipse">Oval</option>
                      </Select>
                    )}
                  </Field>
                  <N label="Left" value={a.x - a.w / 2} onValue={(n) => art(i, { x: n + a.w / 2 })} />
                  <N label="Top" value={a.y - a.h / 2} onValue={(n) => art(i, { y: n + a.h / 2 })} />
                  <N
                    label="Width"
                    value={a.w}
                    onValue={(w) => w > 0 && art(i, { w, x: a.x - a.w / 2 + w / 2 })}
                  />
                  <N
                    label="Height"
                    value={a.h}
                    onValue={(h) => h > 0 && art(i, { h, y: a.y - a.h / 2 + h / 2 })}
                  />
                  <Field label="Fill">
                    {(x) => (
                      <Input
                        {...x}
                        type="color"
                        className="p-1"
                        value={a.fill ?? "#FFFFFF"}
                        onChange={(e) => art(i, { fill: e.target.value.toUpperCase() })}
                      />
                    )}
                  </Field>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label="Remove shape"
                    onClick={() => set({ artwork: t.artwork.filter((_, k) => k !== i) })}
                  >
                    <Trash2 />
                  </Button>
                </div>
              ),
          )}
        </Card>
      </div>
      <div className="grid gap-4 xl:sticky xl:top-8">
        <Card>
          <CardHead title="Preview" />
          <div className="grid min-h-60 place-items-center bg-ink-3 p-6">
            {view && (
              <img src={view.src} alt="Template with its guides" className="max-h-[60dvh] max-w-full" />
            )}
          </div>
        </Card>
        {view?.issues.map((i) => (
          <Notice key={i.elementId + i.code} tone="bad">
            {i.message}
          </Notice>
        ))}
        {(f.error || Object.keys(f.fields).length > 0) && (
          <Notice tone="bad">{f.error ?? Object.values(f.fields)[0]}</Notice>
        )}
        <Button type="submit" size="lg" busy={f.busy}>
          Save template
        </Button>
      </div>
    </form>
  );
}
