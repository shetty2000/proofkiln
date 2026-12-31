"use client";
import { Brush, FileSpreadsheet, Upload } from "lucide-react";
import Link from "next/link";
import { useRouter } from "@/components/progress";
import { useState } from "react";
import { toast } from "sonner";
import { api, message, type UploadedFile } from "@/lib/api";
import { configToQuery, describeConfig, outlineFor, validateConfig } from "@/lib/config-rules";
import { calculatePrice } from "@/lib/pricing";
import type { Template } from "@/lib/artwork/types";
import type { Outline, Product, ProductConfig, PublicSettings } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Button, buttonStyles } from "../ui/button";
import { Notice } from "../ui/display";
import { Modal } from "../ui/overlay";
import { ConfigFields } from "./config-fields";
import { LiveProduct } from "./live-product";
import { PriceBar, PricePanel } from "./price-panel";
import { UploadBox } from "./upload-artwork";

/** Choices that need no label in the line under the picture. */
const PLAIN = ["Size", "Material", "Orientation"];

/** The design attached to this configuration. */
export interface AttachedDesign {
  id: string;
  name: string;
  versionId: string;
  source: "editor" | "upload";
  width: number;
  height: number;
  /** cut shape it was made for */
  outline: Outline;
}
/** What the product page passes in. */
interface Props {
  product: Product;
  settings: PublicSettings;
  signedIn: boolean;
  initial: ProductConfig;
  design: AttachedDesign | null;
  csv: { id: string; file: string; rows: number } | null;
  image: React.ReactNode;
  /** artwork used in the live preview until the customer adds their own */
  template: Template | null;
}

/** Product page controls: options, artwork, price and basket. */
export function Configurator({
  product: p,
  settings,
  signedIn,
  initial,
  design,
  csv,
  image,
  template,
}: Props) {
  const router = useRouter();
  /** The configuration being edited. */
  const [c, setC] = useState<ProductConfig>(csv ? { ...initial, quantity: csv.rows } : initial);
  /** The last valid size, so the preview does not jump while a number is half typed. */
  const [drawn, setDrawn] = useState<ProductConfig>(c);
  /** Which picture is shown: the live piece or the product photo. */
  const [view, setView] = useState<"live" | "photo">(design || !image ? "live" : "photo");
  /** Which save button is working, or null. */
  const [busy, setBusy] = useState<"basket" | "save" | null>(null);
  /** Whether the upload dialog is open. */
  const [uploading, setUploading] = useState(false);
  const errors = validateConfig(p, c);
  const ok = !Object.keys(errors).length;
  if (drawn !== c && !errors.width && !errors.height) setDrawn(c);
  /** Applies a change and brings the live piece forward, so the effect is seen at once. */
  function change(next: ProductConfig) {
    setC(next);
    if (next.quantity === c.quantity) setView("live");
  }
  const q = configToQuery(c);
  const here = `/product/${p.slug}?${q}${design ? `&design=${design.id}` : ""}${csv ? `&csv=${csv.id}` : ""}`;
  const resized = design && (design.width !== c.width || design.height !== c.height);
  /** The design was drawn for another cut shape, so its edges may be cut off. */
  const reshaped = design?.source === "editor" && design.outline !== outlineFor(p, c);
  const mismatch = resized || reshaped;
  /** Sends a visitor to log in and brings them back here afterwards. */
  const login = (next: string) => router.push(`/login?next=${encodeURIComponent(next)}`);

  /** Saves the configuration, either to the basket or for later. */
  async function save(inBasket: boolean) {
    if (!signedIn) return login(here);
    setBusy(inBasket ? "basket" : "save");
    try {
      await api("POST", "/api/configurations", {
        productId: p.id,
        config: c,
        designId: design?.id,
        csvImportId: csv?.id,
        inBasket,
      });
      if (inBasket) {
        router.push("/basket");
        router.refresh();
      } else toast.success("Configuration saved to your account");
    } catch (e) {
      toast.error(message(e));
    }
    setBusy(null);
  }
  /** Turns an uploaded file into a design and attaches it. */
  async function attach(f: UploadedFile) {
    const d = await api<{ id: string }>("POST", "/api/designs", {
      name: f.name.replace(/\.[^.]+$/, "").slice(0, 120) || "Uploaded artwork",
      productId: p.id,
      config: c,
      uploadId: f.id,
    });
    setUploading(false);
    toast.success("Artwork attached");
    router.replace(`/product/${p.slug}?${q}&design=${d.id}`, { scroll: false });
  }
  /** Draws the piece, large for the page or small for the price bar. */
  const live = (compact: boolean) => (
    <LiveProduct
      product={p}
      config={design && resized ? { ...drawn, width: design.width, height: design.height } : drawn}
      template={template}
      design={design}
      compact={compact}
      className={compact ? "h-full" : undefined}
    />
  );
  return (
    <div className="mt-6 grid items-start gap-10 lg:grid-cols-[1.15fr_1fr] lg:gap-14">
      <div className="lg:sticky lg:top-24">
        <div className="relative overflow-hidden rounded-md">
          {view === "live" || !image ? live(false) : image}
          {image && (
            <div
              role="group"
              aria-label="Picture"
              className="absolute left-3 top-3 flex rounded-sm bg-white p-1"
            >
              {(["live", "photo"] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  aria-pressed={view === v}
                  onClick={() => setView(v)}
                  className={cn(
                    "rounded-sm px-3 py-1.5 text-sm font-medium transition-colors",
                    view === v ? "bg-ink text-warm" : "text-mute-ink hover:text-ink",
                  )}
                >
                  {v === "live" ? "Your piece" : "Photo"}
                </button>
              ))}
            </div>
          )}
        </div>
        <p className="num mt-3 text-sm text-mute-ink" aria-live="polite">
          {view === "live"
            ? describeConfig(p, drawn)
                .filter((r) => r.label !== "Quantity")
                .map((r) => (PLAIN.includes(r.label) ? r.value : `${r.label}: ${r.value}`))
                .join(", ")
            : "Change any option to see your piece."}
        </p>
        <h1 className="mt-7 text-4xl">{p.name}</h1>
        <p className="mt-3 max-w-xl text-mute-ink">{p.description}</p>
        <dl className="num mt-6 grid grid-cols-2 gap-x-6 gap-y-3 border-t border-line pt-5 text-[0.9375rem] sm:grid-cols-4">
          {[
            ["Bleed", p.bleed_mm ? `${p.bleed_mm} mm` : "Not needed"],
            ["Safe margin", `${p.safe_mm} mm`],
            ["Print resolution", `${p.dpi} dpi`],
            ["Print files", p.output_formats.map((x) => x.toUpperCase()).join(" and ")],
          ].map(([k, v]) => (
            <div key={k}>
              <dt className="text-sm text-mute-ink">{k}</dt>
              <dd className="font-medium">{v}</dd>
            </div>
          ))}
        </dl>
      </div>
      <div className="grid gap-7">
        <ConfigFields
          product={p}
          value={c}
          onChange={change}
          errors={errors}
          lockQuantity={csv ? `One for each valid row in ${csv.file}` : undefined}
        />
        <section aria-label="Artwork" className="rounded-md border border-line bg-white p-5">
          <h2 className="text-lg">Artwork</h2>
          {design ? (
            <>
              <p className="mt-1.5">
                <span className="font-medium">{design.name}</span>{" "}
                <span className="text-mute-ink">
                  {design.source === "upload" ? "uploaded file" : "made in the studio"}
                </span>
              </p>
              {csv && (
                <p className="mt-1 text-mute-ink">
                  Personalised from {csv.file}, {csv.rows} rows
                </p>
              )}
              {mismatch && (
                <Notice tone="wait" className="mt-3">
                  {resized
                    ? `This artwork is ${design.width} × ${design.height} mm, but you have chosen ${c.width} × ${c.height} mm.`
                    : "This artwork was made for another shape, so its edges could be cut off."}{" "}
                  {design.source === "editor"
                    ? "Open the studio to refit it."
                    : "Upload a version at the new size."}
                </Notice>
              )}
              <div className="mt-4 flex flex-wrap gap-2">
                {design.source === "editor" && (
                  <Link
                    href={`/studio?design=${design.id}&product=${p.slug}&${q}`}
                    className={buttonStyles({ variant: mismatch ? "dark" : "outline", size: "sm" })}
                  >
                    <Brush />
                    {mismatch ? "Refit in the studio" : "Edit in the studio"}
                  </Link>
                )}
                {p.supports_csv && design.source === "editor" && !mismatch && (
                  <Link
                    href={`/studio?design=${design.id}&product=${p.slug}&${q}&panel=csv`}
                    className={buttonStyles({ variant: "outline", size: "sm" })}
                  >
                    <FileSpreadsheet />
                    {csv ? "Change CSV" : "Merge a CSV"}
                  </Link>
                )}
                <Link
                  href={`/product/${p.slug}?${q}`}
                  replace
                  scroll={false}
                  className={buttonStyles({ variant: "ghost", size: "sm" })}
                >
                  Remove
                </Link>
              </div>
            </>
          ) : (
            <>
              <p className="mt-1.5 text-mute-ink">
                Design it here from a template, or upload a finished file.
                {p.supports_csv ? " Names and numbers can be merged from a CSV in the studio." : ""}
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                {ok ? (
                  <Link href={`/studio?product=${p.slug}&${q}`} className={buttonStyles({ variant: "dark" })}>
                    <Brush />
                    Design online
                  </Link>
                ) : (
                  <Button variant="dark" disabled>
                    <Brush />
                    Design online
                  </Button>
                )}
                <Button
                  variant="outline"
                  disabled={!ok}
                  onClick={() => (signedIn ? setUploading(true) : login(here))}
                >
                  <Upload />
                  Upload artwork
                </Button>
              </div>
            </>
          )}
        </section>
        <PricePanel price={ok ? calculatePrice(p, c, settings) : null} settings={settings}>
          {design ? (
            <>
              <Button
                size="lg"
                busy={busy === "basket"}
                disabled={!ok || !!mismatch || !!busy}
                onClick={() => save(true)}
              >
                Add to basket
              </Button>
              {mismatch && (
                <p className="text-center text-sm text-mute">
                  Fit your artwork to the new {resized ? "size" : "shape"} first
                </p>
              )}
            </>
          ) : (
            <>
              {/* Nothing can be printed without artwork, so the main button leads to that step. */}
              {ok ? (
                <Link href={`/studio?product=${p.slug}&${q}`} className={buttonStyles({ size: "lg" })}>
                  Design and order
                </Link>
              ) : (
                <Button size="lg" disabled>
                  Design and order
                </Button>
              )}
              <p className="text-center text-sm text-mute">
                Add your artwork, then your basket and checkout. Already have a file? Use Upload artwork.
              </p>
            </>
          )}
          <Button
            variant="inverse"
            busy={busy === "save"}
            disabled={!ok || !!mismatch || !!busy}
            onClick={() => save(false)}
          >
            Save for later
          </Button>
        </PricePanel>
      </div>
      <PriceBar
        price={ok ? calculatePrice(p, c, settings) : null}
        settings={settings}
        watch="price"
        picture={live(true)}
      />
      <Modal
        open={uploading}
        onOpenChange={setUploading}
        title="Upload artwork"
        description={`Make the file ${c.width + 2 * p.bleed_mm} × ${c.height + 2 * p.bleed_mm} mm${p.bleed_mm ? `, which includes ${p.bleed_mm} mm bleed on each side` : ""}.`}
      >
        <UploadBox
          purpose="artwork"
          accept=".pdf,.svg,.png,.ai"
          hint={`PDF, SVG, PNG or PDF-compatible AI, up to ${settings.max_upload_mb} MB. Only the first page is used.`}
          onDone={attach}
        />
      </Modal>
    </div>
  );
}
