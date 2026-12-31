"use client";
import { BRAND_SLUG } from "@/lib/brand";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDown,
  ArrowUp,
  Check as Tick,
  Copy,
  Eye,
  FileSpreadsheet,
  ImagePlus,
  Layers,
  LayoutTemplate,
  Minus,
  Plus,
  Redo2,
  Trash2,
  Type,
  Undo2,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "@/components/progress";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { api, apiBlob, ApiError, message, type UploadedFile } from "@/lib/api";
import { setTextSize, settle as settleIn, shownSize, type TextLimits } from "@/lib/artwork/edit";
import { blankDoc, docFromTemplate, fitDoc, isInside, refitDoc, type Area } from "@/lib/artwork/geometry";
import { docToSvg } from "@/lib/artwork/svg";
import { layoutText } from "@/lib/artwork/text";
import {
  docSchema,
  type ArtElement,
  type ArtworkDoc,
  type Template,
  type TextElement,
} from "@/lib/artwork/types";
import { DEFAULT_TEXT_LIMITS, validateDoc } from "@/lib/artwork/validate";
import { configToQuery, outlineFor } from "@/lib/config-rules";
import { FONTS } from "@/lib/fonts";
import type { Product, ProductConfig } from "@/lib/types";
import { cn } from "@/lib/utils";
import { UploadBox } from "../shop/upload-artwork";
import { Button } from "../ui/button";
import { Skeleton } from "../ui/display";
import { Check, Field, Input, Select, Textarea } from "../ui/field";
import { Drawer, Modal } from "../ui/overlay";
import { CsvPanel, type CsvState } from "./csv-panel";
import { getFont, getImage, loadFont, loadImage } from "./fonts";

/** The canvas, loaded in the browser only because Fabric needs one. */
const Stage = dynamic(() => import("./stage"), {
  ssr: false,
  loading: () => <Skeleton className="absolute inset-12" />,
});
/** The tool panels. */
type Panel = "template" | "text" | "image" | "layers" | "csv";
/** What the studio page passes in. */
export interface StudioProps {
  product: Product;
  config: ProductConfig;
  templates: Template[];
  signedIn: boolean;
  saved: { id: string; versionId: string; name: string; doc: ArtworkDoc } | null;
  draft: boolean;
  startPanel?: Panel;
  /** wording carried over from the homepage, by placeholder key */
  prefill: Record<string, string>;
  maxUploadMb: number;
}
/** Short random id for a new element. */
const uid = () => Math.random().toString(36).slice(2, 10);
/** Rounds to one decimal place. */
const r1 = (n: number) => Math.round(n * 10) / 10;
/** Colours offered as quick choices. */
const SWATCHES = ["#101820", "#244A40", "#C58A50", "#F3F0E9", "#FFFFFF", "#A3301F", "#2A190C", "#1F4E79"];
/** Browser storage key for a visitor's unsaved design. */
const DRAFT = `${BRAND_SLUG}.studio.draft`;

/** Puts wording from the homepage into the matching placeholders. */
const withPrefill = (doc: ArtworkDoc, prefill: Record<string, string>): ArtworkDoc => ({
  ...doc,
  elements: doc.elements.map((e) =>
    e.type === "text" && e.placeholder && prefill[e.placeholder] ? { ...e, text: prefill[e.placeholder] } : e,
  ),
});

/** The design studio: toolbar, panels, canvas and saving. */
export function Studio({
  product,
  config,
  templates,
  signedIn,
  saved,
  draft,
  startPanel,
  prefill,
  maxUploadMb,
}: StudioProps) {
  const router = useRouter();
  const area: Area = useMemo(
    () => ({
      width: config.width,
      height: config.height,
      inset: product.safe_mm,
      outline: outlineFor(product, config),
    }),
    [config, product],
  );
  /** The artwork with its undo and redo steps. */
  const [hist, setHist] = useState<{
    doc: ArtworkDoc;
    past: ArtworkDoc[];
    future: ArtworkDoc[];
    key: string;
  }>(() => ({
    doc: saved
      ? refitDoc(
          saved.doc,
          config.width,
          config.height,
          templates.find((t) => t.id === saved.doc.templateId) ?? null,
          area,
        )
      : templates[0]
        ? withPrefill(docFromTemplate(templates[0], config.width, config.height, area), prefill)
        : blankDoc(config.width, config.height),
    past: [],
    future: [],
    key: "",
  }));
  const doc = hist.doc;
  /** Design name. */
  const [name, setName] = useState(saved?.name ?? `${product.name} design`);
  /** Id and version of the saved design, or null. */
  const [design, setDesign] = useState(saved && { id: saved.id, versionId: saved.versionId });
  /** The artwork as last saved, used to tell whether there are changes. */
  const [clean, setClean] = useState<ArtworkDoc | null>(doc === saved?.doc ? doc : null);
  /** Id of the selected element, or null. */
  const [selected, setSelected] = useState<string | null>(null);
  /** The open tool panel. */
  const [panel, setPanel] = useState<Panel>(startPanel ?? "text");
  /** Whether the bottom panel is open on phones. */
  const [sheet, setSheet] = useState(false);
  /** Zoom level, where 1 fits the screen. */
  const [zoom, setZoom] = useState(1);
  /** Goes up when fonts or images finish loading, which triggers a redraw. */
  const [tick, setTick] = useState(0);
  /** The preview picture, or null when closed. */
  const [preview, setPreview] = useState<{ url: string | null; error?: string } | null>(null);
  /** Which save button is working, or null. */
  const [busy, setBusy] = useState<"save" | "next" | null>(null);
  /** The list being merged, or null. */
  const [csv, setCsv] = useState<CsvState | null>(null);
  /** The text field, focused when text is double-clicked. */
  const textBox = useRef<HTMLTextAreaElement>(null);
  /** Time of the last "outside the print area" message, to avoid repeats. */
  const lastBlock = useRef(0);
  const template = templates.find((t) => t.id === doc.templateId) ?? null;
  const limits: TextLimits = useMemo(
    () =>
      template ? { minTextPt: template.min_text_pt, maxTextPt: template.max_text_pt } : DEFAULT_TEXT_LIMITS,
    [template],
  );
  const el = doc.elements.find((e) => e.id === selected && !e.decor) ?? null;
  const mine = doc.elements.filter((e) => !e.decor);
  const dirty = doc !== clean;

  // ── document changes ──
  const commit = useCallback(
    (fn: (d: ArtworkDoc) => ArtworkDoc, key = "") =>
      setHist((h) => {
        const next = fn(h.doc);
        if (next === h.doc) return h;
        // Typing in one field is one undo step, not one per keystroke.
        return key && key === h.key
          ? { ...h, doc: next, future: [] }
          : { doc: next, past: [...h.past.slice(-59), h.doc], future: [], key };
      }),
    [],
  );
  const undo = useCallback(
    () =>
      setHist((h) =>
        h.past.length
          ? { doc: h.past.at(-1)!, past: h.past.slice(0, -1), future: [h.doc, ...h.future], key: "" }
          : h,
      ),
    [],
  );
  const redo = useCallback(
    () =>
      setHist((h) =>
        h.future.length
          ? { doc: h.future[0], past: [...h.past, h.doc], future: h.future.slice(1), key: "" }
          : h,
      ),
    [],
  );
  const blocked = useCallback(() => {
    if (Date.now() - lastBlock.current > 2500) {
      lastBlock.current = Date.now();
      toast("That would go outside the print area", { id: "blocked" });
    }
  }, []);

  /** Re-measures an element and brings it back inside the print area. */
  const settle = useCallback(
    (e: ArtElement) => settleIn(e, area, e.type === "text" ? getFont(e.fontId) : null, limits),
    [area, limits],
  );
  const patch = useCallback(
    (id: string, p: Partial<ArtElement>, key = "") => {
      commit(
        (d) => {
          const i = d.elements.findIndex((e) => e.id === id);
          const old = d.elements[i];
          if (!old) return d;
          const next = settle({ ...old, ...p } as ArtElement);
          return { ...d, elements: d.elements.map((e, k) => (k === i ? next : e)) };
        },
        key && `${id}.${key}`,
      );
    },
    [commit, settle],
  );
  /** Changes the size of a piece of text and says so when the print area leaves no more room. */
  function resizeText(e: TextElement, pt: number) {
    const font = getFont(e.fontId);
    const next = setTextSize(e, pt, area, font, limits);
    commit((d) => ({ ...d, elements: d.elements.map((x) => (x.id === e.id ? next : x)) }), `${e.id}.size`);
    if (shownSize(next, font) < Math.min(pt, limits.maxTextPt) - 0.5)
      toast(`${r1(shownSize(next, font))} pt is the largest that fits here. Move the text or shorten it`, {
        id: "size",
      });
  }
  /** Changes the typeface once its file has arrived. */
  async function changeFont(id: string, fontId: string) {
    await loadFont(fontId)
      .then(() => patch(id, { fontId } as Partial<TextElement>))
      .catch(() => toast.error("That font did not load. Try again"));
  }

  // ── fonts and images arrive after first paint ──
  const needs = doc.elements
    .map((e) => (e.type === "text" ? `f:${e.fontId}` : e.type === "image" ? `i:${e.fileId}` : ""))
    .filter(Boolean)
    .sort()
    .join("|");
  useEffect(() => {
    let on = true;
    void Promise.allSettled(
      [...new Set(needs.split("|"))]
        .filter(Boolean)
        .map((n) => (n[0] === "f" ? loadFont(n.slice(2)) : loadImage(n.slice(2)))),
    ).then((r) => {
      if (!on) return;
      if (r.some((x) => x.status === "rejected"))
        toast.error("A font or image did not load. Reload the page to try again");
      setTick((t) => t + 1);
    });
    return () => {
      on = false;
    };
  }, [needs]);

  // ── keep a visitor's work through the log-in detour, and warn before losing changes ──
  useEffect(() => {
    if (!draft) return;
    queueMicrotask(() => {
      try {
        const d = JSON.parse(localStorage.getItem(DRAFT) ?? "null");
        if (d?.product === product.id) {
          const parsed = docSchema.safeParse(d.doc);
          if (parsed.success && parsed.data.width === config.width && parsed.data.height === config.height) {
            setHist({ doc: fitDoc(parsed.data, area), past: [], future: [], key: "" });
            setName(d.name);
            toast.success("Your design is back. Save it to your account");
          }
          localStorage.removeItem(DRAFT);
        }
      } catch {
        /* storage unavailable */
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, on arrival
  }, []);
  const guard = dirty && hist.past.length > 0;
  useEffect(() => {
    if (!guard) return;
    /** Handles this browser event. */
    const f = (e: BeforeUnloadEvent) => e.preventDefault();
    addEventListener("beforeunload", f);
    return () => removeEventListener("beforeunload", f);
  }, [guard]);

  // tick: fonts load outside React, so re-validate once they are in
  const issues = useMemo(() => {
    void tick;
    return doc.elements.every((e) => e.type !== "text" || getFont(e.fontId))
      ? validateDoc(
          doc,
          {
            safe: product.safe_mm,
            outline: area.outline,
            minTextPt: limits.minTextPt,
            maxTextPt: limits.maxTextPt,
          },
          getFont,
          template,
          (id) => {
            const i = getImage(id);
            return i
              ? { width_px: null, height_px: null, vector: true }
              : { width_px: null, height_px: null, vector: true };
          },
        )
      : [];
  }, [doc, tick, product.safe_mm, area.outline, limits.minTextPt, limits.maxTextPt, template]);
  const errors = issues.filter((i) => i.level === "error");

  // ── actions ──
  const insert = useCallback(
    (e: ArtElement) => {
      const n = settle(e);
      if (!isInside(n, area)) return blocked();
      commit((d) => ({ ...d, elements: [...d.elements, n] }));
      setSelected(n.id);
    },
    [settle, blocked, commit, area],
  );
  /** Adds a heading or a line of text in the middle. */
  async function addText(preset: "heading" | "line") {
    const fontId = preset === "heading" ? "anton" : "barlow-condensed";
    await loadFont(fontId).catch(() => {});
    insert({
      id: uid(),
      type: "text",
      text: preset === "heading" ? "Heading" : "Line of text",
      x: config.width / 2,
      y: config.height / 2,
      w: 10,
      h: 10,
      rotation: 0,
      fontId,
      sizePt: r1(
        Math.max(
          limits.minTextPt,
          Math.min(config.width, config.height) * (preset === "heading" ? 0.55 : 0.25),
        ),
      ),
      color: doc.background.toUpperCase() === "#101820" ? "#F3F0E9" : "#101820",
      align: "center",
      tracking: 0,
      lineHeight: 1.1,
    });
    setTimeout(() => textBox.current?.select(), 60);
  }
  /** Adds a rectangle or oval in the middle. */
  function addShape(shape: "rect" | "ellipse") {
    const s = Math.min(config.width, config.height) * 0.3;
    insert({
      id: uid(),
      type: "shape",
      shape,
      x: config.width / 2,
      y: config.height / 2,
      w: r1(s * 1.5),
      h: r1(s),
      rotation: 0,
      fill: "#C58A50",
      stroke: null,
      strokeWidth: 0,
      radius: 0,
    });
  }
  /** Adds an uploaded picture at a sensible size. */
  async function addImage(f: UploadedFile) {
    await loadImage(f.id);
    const w0 = f.width_mm ?? f.width_px ?? 1;
    const h0 = f.height_mm ?? f.height_px ?? 1;
    const k = Math.min((config.width * 0.45) / w0, (config.height * 0.45) / h0);
    insert({
      id: uid(),
      type: "image",
      fileId: f.id,
      name: f.name.slice(0, 200),
      x: config.width / 2,
      y: config.height / 2,
      w: r1(w0 * k),
      h: r1(h0 * k),
      rotation: 0,
    });
    setSheet(false);
  }
  const remove = useCallback(
    (id: string) => {
      commit((d) => ({ ...d, elements: d.elements.filter((e) => e.id !== id) }));
      setSelected(null);
    },
    [commit],
  );
  const duplicate = useCallback(
    (id: string) => {
      const e = doc.elements.find((x) => x.id === id);
      if (!e) return;
      const c = { ...e, id: uid(), x: e.x + config.width * 0.03, y: e.y + config.height * 0.05 };
      if (c.type === "text" && c.placeholder) {
        c.sizePt = getFont(c.fontId) ? layoutText(getFont(c.fontId)!, c).sizePt : c.sizePt;
        delete c.placeholder;
        delete c.fit;
        delete c.label;
        delete c.required;
      }
      insert(c);
    },
    [doc, insert, config],
  );
  /** Moves an element one step up or down in the layer order. */
  const move = (id: string, d: 1 | -1) =>
    commit((x) => {
      const i = x.elements.findIndex((e) => e.id === id);
      const j = i + d;
      if (j < 0 || j >= x.elements.length || x.elements[j].decor) return x;
      const n = [...x.elements];
      [n[i], n[j]] = [n[j], n[i]];
      return { ...x, elements: n };
    });
  /** Replaces the artwork with a template, or with a blank canvas. */
  function applyTemplate(t: Template | null) {
    commit(() =>
      t ? docFromTemplate(t, config.width, config.height, area) : blankDoc(config.width, config.height),
    );
    setSelected(null);
    setCsv(null);
    setSheet(false);
  }

  useEffect(() => {
    /** Handles this browser event. */
    const f = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest("input,textarea,select,[role=dialog]")) return;
      const mod = e.ctrlKey || e.metaKey;
      const k = e.key.toLowerCase();
      if (mod && k === "z") {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
      } else if (mod && k === "y") {
        e.preventDefault();
        redo();
      } else if (!el) return;
      else if (mod && k === "d") {
        e.preventDefault();
        duplicate(el.id);
      } else if (k === "delete" || k === "backspace") {
        e.preventDefault();
        remove(el.id);
      } else if (k === "escape") setSelected(null);
      else if (k.startsWith("arrow")) {
        e.preventDefault();
        const s = e.shiftKey ? 5 : 0.5;
        patch(
          el.id,
          {
            x: el.x + (k === "arrowleft" ? -s : k === "arrowright" ? s : 0),
            y: el.y + (k === "arrowup" ? -s : k === "arrowdown" ? s : 0),
          },
          "nudge",
        );
      }
    };
    addEventListener("keydown", f);
    return () => removeEventListener("keydown", f);
  }, [el, undo, redo, duplicate, remove, patch]);

  const q = configToQuery(config);
  /** Checks and saves the design. Visitors are sent to log in with their work kept. */
  async function save(then: "stay" | "next"): Promise<{ id: string; versionId: string } | null> {
    if (errors.length) {
      toast.error(errors[0].message);
      setSelected(errors[0].elementId);
      return null;
    }
    if (!signedIn) {
      try {
        localStorage.setItem(DRAFT, JSON.stringify({ product: product.id, name, doc }));
      } catch {
        toast.error("Your browser blocked storage, so log in first to keep this design");
        return null;
      }
      setClean(doc);
      setTimeout(() =>
        router.push(`/login?next=${encodeURIComponent(`/studio?product=${product.slug}&${q}&draft=1`)}`),
      );
      return null;
    }
    if (design && !dirty) {
      if (then === "next") router.push(`/product/${product.slug}?${q}&design=${design.id}`);
      return design;
    }
    setBusy(then === "next" ? "next" : "save");
    try {
      const r = await api<{ id: string; versionId: string; issues: { level: string; message: string }[] }>(
        "POST",
        "/api/designs",
        { id: design?.id, name: name.trim() || "Untitled design", productId: product.id, config, doc },
      );
      const d = { id: r.id, versionId: r.versionId };
      setDesign(d);
      setClean(doc);
      setCsv(null);
      for (const w of r.issues.filter((i) => i.level === "warning")) toast.warning(w.message);
      if (then === "next") router.push(`/product/${product.slug}?${q}&design=${r.id}`);
      else {
        toast.success("Design saved");
        history.replaceState(null, "", `/studio?design=${r.id}&product=${product.slug}&${q}`);
        setBusy(null);
      }
      return d;
    } catch (e) {
      const list =
        e instanceof ApiError ? (e.details?.issues as { elementId: string | null }[] | undefined) : undefined;
      if (list?.[0]?.elementId) setSelected(list[0].elementId);
      toast.error(message(e));
      setBusy(null);
      return null;
    }
  }
  /** Draws the finished artwork with the print renderer. */
  async function showPreview() {
    setPreview({ url: null });
    try {
      if (signedIn) {
        setPreview({
          url: URL.createObjectURL(
            await apiBlob("/api/designs/preview", { productId: product.id, config, doc }),
          ),
        });
        return;
      }
      const svg = docToSvg(doc, {
        bleed: product.bleed_mm,
        outline: area.outline,
        trimmed: true,
        fonts: getFont,
        image: () => null,
        widthPx: 1400,
      });
      setPreview({ url: URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" })) });
    } catch (e) {
      setPreview({ url: null, error: message(e) });
    }
  }
  /** Closes the preview and frees its picture. */
  const closePreview = () => {
    if (preview?.url) URL.revokeObjectURL(preview.url);
    setPreview(null);
  };

  // ── panels ──
  const TOOLS: [Panel, string, React.ReactNode][] = [
    ["template", "Templates", <LayoutTemplate key="t" />],
    ["text", "Text", <Type key="x" />],
    ["image", "Images", <ImagePlus key="i" />],
    ["layers", "Layers", <Layers key="l" />],
    ...(product.supports_csv
      ? [["csv", "CSV merge", <FileSpreadsheet key="c" />] as [Panel, string, React.ReactNode]]
      : []),
  ];
  /** Opens a tool panel on phones. */
  const open = (p: Panel) => {
    setPanel(p);
    setSelected(null);
    setSheet(true);
  };
  const toolPanel = {
    template: (
      <div className="grid gap-3">
        <p className="text-sm text-mute-ink">
          Choosing one replaces the current artwork. Undo brings it back.
        </p>
        {templates.map((t) => (
          <TemplateButton
            key={t.id}
            t={t}
            area={area}
            config={config}
            on={doc.templateId === t.id}
            onClick={() => applyTemplate(t)}
          />
        ))}
        <button
          type="button"
          onClick={() => applyTemplate(null)}
          className="rounded-sm border border-dashed border-ink/35 p-3 text-left hover:border-ink"
        >
          Blank canvas
        </button>
      </div>
    ),
    text: (
      <div className="grid gap-3">
        <Button variant="dark" onClick={() => addText("heading")}>
          Add a heading
        </Button>
        <Button variant="outline" onClick={() => addText("line")}>
          Add a line of text
        </Button>
        {mine.some((e) => e.type === "text") && (
          <div className="mt-3 grid gap-4 border-t border-line pt-5">
            {mine.map(
              (e) =>
                e.type === "text" && (
                  <div key={e.id} className="grid gap-2">
                    <Field
                      label={e.label ?? "Text"}
                      error={issues.find((i) => i.elementId === e.id && i.level === "error")?.message}
                    >
                      {(p) => (
                        <Input
                          {...p}
                          value={e.text.replace(/\n/g, " ")}
                          onChange={(x) => patch(e.id, { text: x.target.value }, "text")}
                        />
                      )}
                    </Field>
                    <div className="flex gap-2">
                      <FontPicker
                        value={e.fontId}
                        label={`Font of ${layerName(e)}`}
                        onPick={(f) => changeFont(e.id, f)}
                      />
                      <SizeStepper
                        value={shownSize(e, getFont(e.fontId))}
                        limits={limits}
                        name={layerName(e)}
                        onSize={(pt) => resizeText(e, pt)}
                      />
                    </div>
                    <button
                      type="button"
                      className="link justify-self-start text-sm"
                      onClick={() => setSelected(e.id)}
                    >
                      Colour, spacing and position
                    </button>
                  </div>
                ),
            )}
          </div>
        )}
        <div className="mt-3 border-t border-line pt-5">
          <p className="mb-2 text-sm font-medium">Background</p>
          <Colour
            value={doc.background}
            onChange={(background) => commit((d) => ({ ...d, background }), "background")}
            label="Background colour"
          />
        </div>
      </div>
    ),
    image: (
      <div className="grid gap-5">
        {signedIn ? (
          <UploadBox
            purpose="image"
            accept=".png,.jpg,.jpeg,.svg,.pdf,.ai"
            hint={`PNG, JPG, SVG, PDF or AI, up to ${maxUploadMb} MB`}
            onDone={addImage}
          />
        ) : (
          <div className="rounded-sm border border-line p-4">
            <p>Log in to add images. Your design comes with you.</p>
            <Button className="mt-3" size="sm" variant="dark" onClick={() => save("stay")}>
              Log in
            </Button>
          </div>
        )}
        <div>
          <p className="mb-2 text-sm font-medium">Shapes</p>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={() => addShape("rect")}>
              Rectangle
            </Button>
            <Button variant="outline" size="sm" onClick={() => addShape("ellipse")}>
              Oval
            </Button>
          </div>
        </div>
      </div>
    ),
    layers: mine.length ? (
      <ul className="grid gap-1.5">
        {[...mine].reverse().map((e, i) => (
          <li key={e.id} className="flex items-center gap-1 rounded-sm border border-line bg-white pl-3">
            <button
              type="button"
              className="min-w-0 flex-1 truncate py-2.5 text-left"
              onClick={() => setSelected(e.id)}
            >
              {layerName(e)}
            </button>
            <IconBtn label={`Bring ${layerName(e)} forward`} disabled={i === 0} onClick={() => move(e.id, 1)}>
              <ArrowUp />
            </IconBtn>
            <IconBtn
              label={`Send ${layerName(e)} back`}
              disabled={i === mine.length - 1}
              onClick={() => move(e.id, -1)}
            >
              <ArrowDown />
            </IconBtn>
            <IconBtn label={`Delete ${layerName(e)}`} onClick={() => remove(e.id)}>
              <Trash2 />
            </IconBtn>
          </li>
        ))}
        {doc.elements.some((e) => e.decor) && (
          <li className="px-3 py-2 text-sm text-mute-ink">Template artwork stays at the back</li>
        )}
      </ul>
    ) : (
      <p className="text-mute-ink">Nothing on the canvas yet. Add some text or an image.</p>
    ),
    csv: (
      <CsvPanel
        doc={doc}
        signedIn={signedIn}
        dirty={dirty || !design}
        state={csv}
        setState={setCsv}
        save={async () => await save("stay")}
        onUse={(id, rows) =>
          router.push(
            `/product/${product.slug}?${configToQuery({ ...config, quantity: rows })}&design=${design!.id}&csv=${id}`,
          )
        }
        minQty={product.min_qty}
      />
    ),
  }[panel];
  const props = el && (
    <Properties
      key={el.id}
      el={el}
      patch={(p, k) => patch(el.id, p, k)}
      onSize={(pt) => el.type === "text" && resizeText(el, pt)}
      onFont={(f) => changeFont(el.id, f)}
      limits={limits}
      textRef={textBox}
      issues={issues.filter((i) => i.elementId === el.id)}
      onDuplicate={() => duplicate(el.id)}
      onDelete={() => remove(el.id)}
      tick={tick}
    />
  );

  return (
    <div className="flex h-dvh flex-col bg-ink-3 text-ink">
      <h1 className="sr-only">Design studio: {product.name}</h1>
      <header className="flex h-16 shrink-0 items-center gap-2 bg-ink px-3 text-warm sm:gap-3 sm:px-5">
        <Link
          href={
            design ? `/product/${product.slug}?${q}&design=${design.id}` : `/product/${product.slug}?${q}`
          }
          className="grid size-10 shrink-0 place-items-center rounded-sm hover:bg-white/10"
          aria-label="Leave the studio"
        >
          <X size={20} />
        </Link>
        <div className="min-w-0 flex-1">
          <input
            aria-label="Design name"
            value={name}
            maxLength={120}
            onChange={(e) => setName(e.target.value)}
            className="w-full max-w-72 truncate rounded-sm bg-transparent px-1.5 py-0.5 font-head text-lg font-semibold hover:bg-white/8 focus:bg-white/10"
          />
          <p className="num hidden truncate px-1.5 text-sm text-mute sm:block">
            {product.name}, {config.width} × {config.height} mm
          </p>
        </div>
        <div className="flex shrink-0 items-center">
          <Tool label="Undo" disabled={!hist.past.length} onClick={undo}>
            <Undo2 />
          </Tool>
          <Tool label="Redo" disabled={!hist.future.length} onClick={redo}>
            <Redo2 />
          </Tool>
        </div>
        <Button
          variant="inverse"
          size="sm"
          className="max-md:w-9 max-md:px-0"
          onClick={showPreview}
          aria-label="Preview"
        >
          <Eye />
          <span className="max-md:hidden">Preview</span>
        </Button>
        <Button
          variant="inverse"
          size="sm"
          className="max-sm:hidden"
          busy={busy === "save"}
          disabled={!!busy || (!dirty && !!design)}
          onClick={() => save("stay")}
        >
          {!dirty && design ? (
            <>
              <Tick />
              Saved
            </>
          ) : (
            "Save"
          )}
        </Button>
        <Button size="sm" busy={busy === "next"} disabled={!!busy} onClick={() => save("next")}>
          <span className="sm:hidden">Done</span>
          <span className="max-sm:hidden">Save and continue</span>
        </Button>
      </header>
      <div className="flex min-h-0 flex-1">
        <nav
          aria-label="Studio tools"
          className="hidden w-24 shrink-0 flex-col gap-1 bg-ink-2 p-2 text-warm lg:flex"
        >
          {TOOLS.map(([k, l, icon]) => (
            <button
              key={k}
              type="button"
              aria-pressed={panel === k && !el}
              onClick={() => {
                setPanel(k);
                setSelected(null);
              }}
              className={cn(
                "flex flex-col items-center gap-1.5 rounded-sm px-1 py-3 text-[0.8125rem] transition-colors [&_svg]:size-5",
                panel === k && !el ? "bg-warm text-ink" : "hover:bg-white/8",
              )}
            >
              {icon}
              {l}
            </button>
          ))}
        </nav>
        <aside
          aria-label={el ? "Selected element" : TOOLS.find((t) => t[0] === panel)![1]}
          className="hidden w-[21rem] shrink-0 overflow-y-auto bg-warm p-5 lg:block"
        >
          <h2 className="mb-4 text-xl">{el ? layerName(el) : TOOLS.find((t) => t[0] === panel)![1]}</h2>
          {el ? props : toolPanel}
        </aside>
        <main id="main" className="relative min-w-0 flex-1">
          <Stage
            doc={doc}
            area={area}
            bleed={product.bleed_mm}
            selected={selected}
            zoom={zoom}
            tick={tick}
            onSelect={(id) => setSelected(id)}
            onChange={patch}
            onZoom={setZoom}
            onBlocked={blocked}
            onEdit={() => {
              setSheet(true);
              setTimeout(() => textBox.current?.select(), 80);
            }}
          />
          <div className="absolute right-3 top-3 flex items-center rounded-sm bg-ink text-warm">
            <Tool label="Zoom out" onClick={() => setZoom((z) => Math.max(0.5, z / 1.25))}>
              <ZoomOut />
            </Tool>
            <button
              type="button"
              className="num w-13 text-center text-sm"
              aria-label="Fit to screen"
              onClick={() => setZoom(1)}
            >
              {Math.round(zoom * 100)}%
            </button>
            <Tool label="Zoom in" onClick={() => setZoom((z) => Math.min(6, z * 1.25))}>
              <ZoomIn />
            </Tool>
          </div>
          <ul
            aria-label="Guides"
            className="pointer-events-none absolute bottom-3 left-3 hidden gap-5 rounded-sm bg-ink/85 px-3 py-2 text-[0.8125rem] text-warm sm:flex"
          >
            <li className="flex items-center gap-2">
              <span className="w-5 border-t border-dashed border-copper" />
              Print area
            </li>
            <li className="flex items-center gap-2">
              <span className="w-5 border-t border-white" />
              Cut line
            </li>
            {product.bleed_mm > 0 && (
              <li className="flex items-center gap-2">
                <span className="size-3 bg-ink-3 ring-1 ring-white/30" />
                Bleed, trimmed off
              </li>
            )}
          </ul>
          <div aria-live="polite">
            {errors.length > 0 && tick > 0 && (
              <button
                type="button"
                onClick={() => {
                  setSelected(errors[0].elementId);
                }}
                className="absolute left-3 right-32 top-3 rounded-sm bg-bad px-3 py-2 text-left text-sm text-white sm:right-auto sm:max-w-md"
              >
                {errors[0].message}
                {errors.length > 1 ? ` and ${errors.length - 1} more` : ""}
              </button>
            )}
          </div>
        </main>
      </div>
      <nav
        aria-label="Studio tools"
        className="flex shrink-0 justify-around bg-ink px-1 pb-[env(safe-area-inset-bottom)] text-warm lg:hidden"
      >
        {el ? (
          <>
            <button type="button" className="flex-1 py-4 font-medium" onClick={() => setSheet(true)}>
              Edit {el.type === "text" ? "text" : el.type}
            </button>
            <Tool label="Duplicate" onClick={() => duplicate(el.id)} className="size-14">
              <Copy />
            </Tool>
            <Tool label="Delete" onClick={() => remove(el.id)} className="size-14">
              <Trash2 />
            </Tool>
          </>
        ) : (
          TOOLS.map(([k, l, icon]) => (
            <button
              key={k}
              type="button"
              onClick={() => open(k)}
              className="flex flex-1 flex-col items-center gap-1 py-2.5 text-xs [&_svg]:size-5"
            >
              {icon}
              {l}
            </button>
          ))
        )}
      </nav>
      <div className="lg:hidden">
        <MobileSheet
          open={sheet}
          onOpenChange={setSheet}
          title={el ? layerName(el) : TOOLS.find((t) => t[0] === panel)![1]}
        >
          {el ? props : toolPanel}
        </MobileSheet>
      </div>
      <Modal
        open={!!preview}
        onOpenChange={(o) => !o && closePreview()}
        title="Preview"
        description="Drawn by the same engine that makes the print file, trimmed to the cut line."
        wide
      >
        {preview?.error ? (
          <p role="alert" className="text-bad">
            {preview.error}
          </p>
        ) : preview?.url ? (
          <div className="thumb bg-warm-2 p-6">
            <img
              src={preview.url}
              alt="Finished artwork"
              className="max-h-[60dvh] max-w-full drop-shadow-lg"
            />
          </div>
        ) : (
          <Skeleton className="h-72" />
        )}
      </Modal>
    </div>
  );
}

/** The phone panel must not exist on desktop, where the same controls sit in the sidebar. */
function MobileSheet(p: React.ComponentProps<typeof Drawer>) {
  /** Whether the screen is phone or tablet sized. */
  const [small, setSmall] = useState(false);
  useEffect(() => {
    const m = matchMedia("(max-width: 1023.9px)");
    /** Handles this browser event. */
    const f = () => setSmall(m.matches);
    f();
    m.addEventListener("change", f);
    return () => m.removeEventListener("change", f);
  }, []);
  return small ? <Drawer {...p} side="bottom" className="max-h-[62dvh] bg-warm" /> : null;
}
/** Name shown for an element in the layers list. */
const layerName = (e: ArtElement) =>
  e.type === "text"
    ? (e.label ?? (e.text.split("\n")[0].slice(0, 28) || "Empty text"))
    : e.type === "image"
      ? e.name
      : e.shape === "rect"
        ? "Rectangle"
        : "Oval";
/** Small icon button used in the panels. */
const IconBtn = ({ label, className, ...p }: React.ComponentProps<"button"> & { label: string }) => (
  <button
    type="button"
    aria-label={label}
    title={label}
    className={cn(
      "grid size-10 shrink-0 place-items-center rounded-sm hover:bg-ink/6 disabled:opacity-30 [&_svg]:size-4",
      className,
    )}
    {...p}
  />
);
/** Icon button used in the dark toolbar. */
const Tool = ({ label, className, ...p }: React.ComponentProps<"button"> & { label: string }) => (
  <button
    type="button"
    aria-label={label}
    title={label}
    className={cn(
      "grid size-10 shrink-0 place-items-center rounded-sm hover:bg-white/10 disabled:opacity-35 [&_svg]:size-4.5",
      className,
    )}
    {...p}
  />
);

/** Colour swatches plus a custom colour picker. */
function Colour({ value, onChange, label }: { value: string; onChange: (c: string) => void; label: string }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      {SWATCHES.map((s) => (
        <button
          key={s}
          type="button"
          aria-label={s}
          aria-pressed={value.toUpperCase() === s}
          onClick={() => onChange(s)}
          className={cn(
            "size-8 rounded-sm border border-ink/25",
            value.toUpperCase() === s && "ring-2 ring-copper ring-offset-2 ring-offset-warm",
          )}
          style={{ background: s }}
        />
      ))}
      <input
        type="color"
        aria-label={`${label}, custom`}
        value={value}
        onChange={(e) => onChange(e.target.value.toUpperCase())}
        className="h-8 w-11 cursor-pointer rounded-sm border border-ink/25 bg-white p-0.5"
      />
    </div>
  );
}
/** Number field that applies its value on Enter or when left. */
function Num({
  label,
  value,
  onValue,
  step = 1,
  suffix,
  min,
  max,
  disabled,
}: {
  label: string;
  value: number;
  onValue: (n: number) => void;
  step?: number;
  suffix?: string;
  min?: number;
  max?: number;
  disabled?: boolean;
}) {
  /** Text being typed, or null when the saved value should be shown. */
  const [t, setT] = useState<string | null>(null);
  /** Applies the typed number, kept within the limits. */
  const done = () => {
    if (t !== null) {
      const n = Number(t);
      if (t !== "" && Number.isFinite(n)) onValue(Math.min(max ?? Infinity, Math.max(min ?? -Infinity, n)));
      setT(null);
    }
  };
  return (
    <Field label={label} suffix={suffix}>
      {(p) => (
        <Input
          {...p}
          type="number"
          step={step}
          min={min}
          max={max}
          disabled={disabled}
          value={t ?? r1(value)}
          onChange={(e) => setT(e.target.value)}
          onBlur={done}
          onKeyDown={(e) => e.key === "Enter" && done()}
        />
      )}
    </Field>
  );
}
/** Typeface menu used wherever text can be edited. */
function FontPicker({
  value,
  label,
  onPick,
}: {
  value: string;
  label: string;
  onPick: (fontId: string) => void;
}) {
  return (
    <Select
      aria-label={label}
      className="min-w-0 flex-1 truncate pr-8 text-[0.9375rem]"
      value={value}
      onChange={(e) => onPick(e.target.value)}
    >
      {FONTS.map((f) => (
        <option key={f.id} value={f.id}>
          {f.name}
        </option>
      ))}
    </Select>
  );
}
/** Text size in points: minus, a number to type into, and plus. */
function SizeStepper({
  value,
  limits,
  name,
  onSize,
}: {
  value: number;
  limits: TextLimits;
  name: string;
  onSize: (pt: number) => void;
}) {
  /** Text being typed, or null when the real size should be shown. */
  const [typed, setTyped] = useState<string | null>(null);
  /** One press changes the size by about a twentieth, and by at least half a point. */
  const step = Math.max(0.5, Math.round(value / 10) / 2);
  /** Applies the typed size. */
  const done = () => {
    const n = Number(typed);
    if (typed && Number.isFinite(n) && n > 0) onSize(n);
    setTyped(null);
  };
  return (
    <div className="flex h-11 shrink-0 items-center rounded-sm border border-ink/25 bg-white">
      <IconBtn
        label={`Make ${name} smaller`}
        className="size-9"
        disabled={value <= limits.minTextPt}
        onClick={() => onSize(value - step)}
      >
        <Minus />
      </IconBtn>
      <input
        aria-label={`Size of ${name} in points`}
        inputMode="decimal"
        className="num h-full w-11 bg-transparent text-center"
        value={typed ?? r1(value)}
        onChange={(e) => setTyped(e.target.value)}
        onFocus={(e) => e.target.select()}
        onBlur={done}
        onKeyDown={(e) => e.key === "Enter" && done()}
      />
      <IconBtn
        label={`Make ${name} larger`}
        className="size-9"
        disabled={value >= limits.maxTextPt}
        onClick={() => onSize(value + step)}
      >
        <Plus />
      </IconBtn>
    </div>
  );
}
/** Settings of the selected element. */
function Properties({
  el,
  patch,
  onSize,
  onFont,
  limits,
  textRef,
  issues,
  onDuplicate,
  onDelete,
  tick,
}: {
  el: ArtElement;
  patch: (p: Partial<ArtElement>, key?: string) => void;
  onSize: (pt: number) => void;
  onFont: (fontId: string) => void;
  limits: TextLimits;
  textRef: React.RefObject<HTMLTextAreaElement | null>;
  issues: { message: string; level: string }[];
  onDuplicate: () => void;
  onDelete: () => void;
  tick: number;
}) {
  void tick;
  const font = el.type === "text" ? getFont(el.fontId) : null;
  const fitted = el.type === "text" && el.placeholder && font && el.text.trim() ? layoutText(font, el) : null;
  return (
    <div className="grid gap-5">
      {issues.map((i) => (
        <p
          key={i.message}
          role="alert"
          className={cn(
            "rounded-sm px-3 py-2 text-sm",
            i.level === "error" ? "bg-bad-soft text-bad" : "bg-[#fbf1e4]",
          )}
        >
          {i.message}
        </p>
      ))}
      {el.type === "text" && (
        <>
          <Field label="Text">
            {(p) => (
              <Textarea
                {...p}
                ref={textRef}
                rows={2}
                className="min-h-0"
                value={el.text}
                maxLength={500}
                onChange={(e) => patch({ text: e.target.value }, "text")}
              />
            )}
          </Field>
          <div>
            <p className="mb-1.5 text-sm font-medium">Font and size</p>
            <div className="flex gap-2">
              <FontPicker value={el.fontId} label="Font" onPick={onFont} />
              <SizeStepper value={shownSize(el, font)} limits={limits} name="text" onSize={onSize} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Num
              label="Letter spacing"
              value={el.placeholder && el.fit ? el.fit.maxTracking : el.tracking}
              min={-100}
              max={600}
              step={10}
              onValue={(n) =>
                patch(
                  el.placeholder && el.fit
                    ? {
                        fit: {
                          ...el.fit,
                          maxTracking: Math.round(n),
                          minTracking: Math.min(el.fit.minTracking, Math.round(n)),
                        },
                      }
                    : { tracking: Math.round(n) },
                )
              }
            />
          </div>
          {fitted && el.fit && (
            <div className="rounded-sm border border-line bg-white p-3 text-sm">
              <p className="num">
                {fitted.sizePt < el.fit.maxPt - 0.05
                  ? `Made smaller, to ${fitted.sizePt} pt, so that it fits its box.`
                  : `Set at ${fitted.sizePt} pt.`}
              </p>
              <Check
                className="mt-2.5"
                checked={el.fit.shrink}
                onChange={(e) => patch({ fit: { ...el.fit!, shrink: e.target.checked } })}
                label="Shrink long text to fit"
              />
            </div>
          )}
          <div>
            <p className="mb-1.5 text-sm font-medium">Alignment</p>
            <div className="flex gap-1.5">
              {(
                [
                  ["left", AlignLeft],
                  ["center", AlignCenter],
                  ["right", AlignRight],
                ] as const
              ).map(([a, I]) => (
                <IconBtn
                  key={a}
                  label={`Align ${a}`}
                  aria-pressed={el.align === a}
                  className={cn(
                    "border border-ink/25",
                    el.align === a && "border-ink bg-ink text-warm hover:bg-ink",
                  )}
                  onClick={() => patch({ align: a })}
                >
                  <I />
                </IconBtn>
              ))}
            </div>
          </div>
          <div>
            <p className="mb-2 text-sm font-medium">Colour</p>
            <Colour value={el.color} label="Text colour" onChange={(color) => patch({ color }, "color")} />
          </div>
        </>
      )}
      {el.type === "shape" && (
        <div>
          <p className="mb-2 text-sm font-medium">Fill</p>
          <Colour
            value={el.fill ?? "#FFFFFF"}
            label="Fill colour"
            onChange={(fill) => patch({ fill }, "fill")}
          />
        </div>
      )}
      <fieldset>
        <legend className="mb-2 text-sm font-medium">
          Position and size, from the top left of the cut line
        </legend>
        <div className="grid grid-cols-2 gap-3">
          <Num
            label="Left"
            suffix="mm"
            step={0.5}
            value={el.x - el.w / 2}
            onValue={(n) => patch({ x: n + el.w / 2 })}
          />
          <Num
            label="Top"
            suffix="mm"
            step={0.5}
            value={el.y - el.h / 2}
            onValue={(n) => patch({ y: n + el.h / 2 })}
          />
          {(el.type !== "text" || el.placeholder) && (
            <>
              <Num
                label="Width"
                suffix="mm"
                min={1}
                step={0.5}
                value={el.w}
                onValue={(w) => patch(el.type === "image" ? { w, h: (el.h * w) / el.w } : { w })}
              />
              <Num
                label="Height"
                suffix="mm"
                min={1}
                step={0.5}
                value={el.h}
                onValue={(h) => patch(el.type === "image" ? { h, w: (el.w * h) / el.h } : { h })}
              />
            </>
          )}
          <Num
            label="Rotation"
            suffix="°"
            value={el.rotation}
            min={-360}
            max={360}
            onValue={(rotation) => patch({ rotation })}
          />
        </div>
      </fieldset>
      <div className="flex gap-2 border-t border-line pt-4">
        <Button variant="outline" size="sm" onClick={onDuplicate}>
          <Copy />
          Duplicate
        </Button>
        <Button variant="ghost" size="sm" onClick={onDelete}>
          <Trash2 />
          Delete
        </Button>
      </div>
    </div>
  );
}
/** Template picture in the templates panel. */
function TemplateButton({
  t,
  area,
  config,
  on,
  onClick,
}: {
  t: Template;
  area: Area;
  config: ProductConfig;
  on: boolean;
  onClick: () => void;
}) {
  /** The drawn template, or null while its fonts load. */
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    const d = docFromTemplate(t, config.width, config.height, area);
    void Promise.all(d.elements.map((e) => e.type === "text" && loadFont(e.fontId)))
      .then(() => {
        if (live)
          setSrc(
            `data:image/svg+xml;utf8,${encodeURIComponent(docToSvg(d, { bleed: 0, outline: area.outline, trimmed: true, fonts: getFont, image: () => null, widthPx: 400 }))}`,
          );
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [t, config.width, config.height, area]);
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={cn(
        "rounded-sm border bg-white p-3 text-left transition-colors",
        on ? "border-ink ring-1 ring-ink" : "border-line hover:border-ink",
      )}
    >
      <div className="thumb h-36 bg-warm-2 p-3">
        {src ? <img src={src} alt="" className="max-h-30 max-w-full" /> : <Skeleton className="size-24" />}
      </div>
      <p className="mt-2.5 font-medium">{t.name}</p>
      <p className="text-sm text-mute-ink">{t.description}</p>
    </button>
  );
}
