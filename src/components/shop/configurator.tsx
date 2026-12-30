"use client";
import { Brush, FileSpreadsheet, Upload } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { api, message, type UploadedFile } from "@/lib/api";
import { configToQuery, validateConfig } from "@/lib/config-rules";
import { calculatePrice } from "@/lib/pricing";
import type { Product, ProductConfig, PublicSettings } from "@/lib/types";
import { Button, buttonStyles } from "../ui/button";
import { Notice } from "../ui/display";
import { Modal } from "../ui/overlay";
import { ConfigFields } from "./config-fields";
import { PriceBar, PricePanel } from "./price-panel";
import { UploadBox } from "./upload-artwork";

/** The design attached to this configuration. */
export interface AttachedDesign {
  id: string;
  name: string;
  versionId: string;
  source: "editor" | "upload";
  width: number;
  height: number;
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
}

/** Product page controls: options, artwork, price and basket. */
export function Configurator({ product: p, settings, signedIn, initial, design, csv, image }: Props) {
  const router = useRouter();
  /** The configuration being edited. */
  const [c, setC] = useState<ProductConfig>(csv ? { ...initial, quantity: csv.rows } : initial);
  /** Which save button is working, or null. */
  const [busy, setBusy] = useState<"basket" | "save" | null>(null);
  /** Whether the upload dialog is open. */
  const [uploading, setUploading] = useState(false);
  const errors = validateConfig(p, c);
  const ok = !Object.keys(errors).length;
  const q = configToQuery(c);
  const here = `/product/${p.slug}?${q}${design ? `&design=${design.id}` : ""}${csv ? `&csv=${csv.id}` : ""}`;
  const mismatch = design && (design.width !== c.width || design.height !== c.height);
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
  return (
    <div className="mt-6 grid items-start gap-10 lg:grid-cols-[1.15fr_1fr] lg:gap-14">
      <div className="lg:sticky lg:top-24">
        {design ? (
          <figure className="crop mx-3.5 mt-3.5">
            <div className="thumb aspect-4/3 bg-warm-2 p-6">
              <img
                src={`/api/designs/versions/${design.versionId}/preview`}
                alt={`Your artwork: ${design.name}`}
                className="max-h-full max-w-full drop-shadow-lg"
              />
            </div>
          </figure>
        ) : (
          image
        )}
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
          onChange={setC}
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
                  This artwork is {design.width} × {design.height} mm, but you have chosen {c.width} ×{" "}
                  {c.height} mm.{" "}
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
          <Button
            size="lg"
            busy={busy === "basket"}
            disabled={!ok || !design || !!mismatch || !!busy}
            onClick={() => save(true)}
          >
            Add to basket
          </Button>
          {!design && <p className="text-center text-sm text-mute">Add artwork to continue to checkout</p>}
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
      <PriceBar price={ok ? calculatePrice(p, c, settings) : null} settings={settings} watch="price" />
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
