import { BRAND } from "@/lib/brand";
import "server-only";
/** Print-file engine: turns a design version into PDF and PNG. Everything here runs on the server. */
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { parse, type Font } from "opentype.js";
import {
  clip,
  degrees,
  endPath,
  LineCapStyle,
  PDFDocument,
  popGraphicsState,
  pushGraphicsState,
  rgb,
  type PDFPage,
  closePath,
  lineTo,
  moveTo,
} from "pdf-lib";
import sharp from "sharp";
import { fontFile, FONTS } from "@/lib/fonts";
import { outlinePath } from "@/lib/artwork/geometry";
import { docToSvg } from "@/lib/artwork/svg";
import { layoutText } from "@/lib/artwork/text";
import type { ArtworkDoc } from "@/lib/artwork/types";
import type { PrintSpec } from "@/lib/types";
import { asService } from "../db";
import { AppError, unprocessable } from "../http/errors";
import { storage } from "../storage";

/** One millimetre in PDF points. */
const MM = 72 / 25.4;
/** Largest picture the server will draw. */
const MAX_PIXELS = 90_000_000;
/** Fonts already loaded, by id. */
const fontCache = new Map<string, Font>();

/** Loads the artwork fonts and returns a way to look them up. */
export async function loadFonts(): Promise<(id: string) => Font | null> {
  for (const f of FONTS) {
    if (fontCache.has(f.id)) continue;
    const b = await readFile(path.join(process.cwd(), "public/fonts", fontFile(f.id)!)).catch(() => null);
    if (b)
      fontCache.set(f.id, parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer));
    else console.error(`[render] font file missing: ${f.file}`);
  }
  return (id) => fontCache.get(id) ?? null;
}

/** An uploaded file as the renderer sees it. */
export interface Upload {
  id: string;
  path: string;
  ext: string;
  mime: string;
  width_mm: number | null;
  height_mm: number | null;
  width_px: number | null;
  height_px: number | null;
}
/** What to draw: a studio design or an uploaded file. */
export type Source =
  { kind: "doc"; doc: ArtworkDoc; images: Map<string, Upload> } | { kind: "upload"; upload: Upload };

/** Loads several uploads at once. */
export async function uploadsById(ids: string[]): Promise<Map<string, Upload>> {
  if (!ids.length) return new Map();
  const rows = await asService((q) =>
    q<Upload>(
      "select id, path, ext, mime, width_mm, height_mm, width_px, height_px from uploaded_files where status = 'ready' and id in (select jsonb_array_elements_text($1::text::jsonb)::uuid)",
      [JSON.stringify(ids)],
    ),
  );
  return new Map(rows.map((r) => [r.id, r]));
}
/** Loads the artwork of a design version. */
export async function sourceForVersion(designVersionId: string): Promise<Source> {
  const [v] = await asService((q) =>
    q<{ doc: ArtworkDoc | null; upload_id: string | null }>(
      "select doc, upload_id from design_versions where id = $1",
      [designVersionId],
    ),
  );
  if (!v) throw new AppError(404, "NOT_FOUND", "Artwork not found");
  if (v.doc)
    return {
      kind: "doc",
      doc: v.doc,
      images: await uploadsById(v.doc.elements.flatMap((e) => (e.type === "image" ? [e.fileId] : []))),
    };
  const upload = (await uploadsById([v.upload_id!])).get(v.upload_id!);
  if (!upload)
    throw unprocessable("The uploaded artwork file is no longer available", undefined, "INVALID_ARTWORK");
  return { kind: "upload", upload };
}

/** Whether an upload is a PDF inside. */
const pdfLike = (u: Upload) => u.ext === "pdf" || u.ext === "ai";

/** First page of a PDF as PNG. */
export async function rasterizePdf(data: Uint8Array, widthPx: number): Promise<Buffer> {
  const { createCanvas, Path2D: P2, ImageData: ID, DOMMatrix: DM } = await import("@napi-rs/canvas");
  const g = globalThis as Record<string, unknown>;
  g.Path2D ??= P2;
  g.ImageData ??= ID;
  g.DOMMatrix ??= DM;
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const root = path.join(process.cwd(), "node_modules/pdfjs-dist");
  // isEvalSupported off: never compile code found in an uploaded file.
  const task = pdfjs.getDocument({
    data: new Uint8Array(data),
    isEvalSupported: false,
    disableFontFace: true,
    useSystemFonts: false,
    standardFontDataUrl: path.join(root, "standard_fonts") + path.sep,
    cMapUrl: path.join(root, "cmaps") + path.sep,
    cMapPacked: true,
    verbosity: 0,
  } as never);
  try {
    const page = await (await task.promise).getPage(1);
    const vp = page.getViewport({ scale: widthPx / page.getViewport({ scale: 1 }).width });
    const canvas = createCanvas(Math.max(1, Math.round(vp.width)), Math.max(1, Math.round(vp.height)));
    await page.render({
      canvas: canvas as never,
      canvasContext: canvas.getContext("2d") as never,
      viewport: vp,
      background: "#ffffff",
    } as never).promise;
    return canvas.toBuffer("image/png");
  } finally {
    await task.destroy();
  }
}

/** Any upload as a raster at the pixel size it will actually occupy. */
async function rasterUpload(u: Upload, widthPx: number): Promise<Buffer> {
  const data = await storage().get("artwork", u.path);
  if (pdfLike(u)) return rasterizePdf(data, widthPx);
  if (u.ext === "svg") {
    const density = Math.min(2400, Math.max(72, (72 * widthPx) / Math.max(1, u.width_px ?? 300)));
    return sharp(data, { density, limitInputPixels: MAX_PIXELS }).resize({ width: widthPx }).png().toBuffer();
  }
  return sharp(data, { limitInputPixels: MAX_PIXELS }).rotate().toColourspace("srgb").png().toBuffer();
}

/** Where a finished upload sits: on the bleed box if it was drawn with bleed, otherwise fitted to the trim. */
export function placeUpload(
  u: Pick<Upload, "width_mm" | "height_mm" | "width_px" | "height_px">,
  s: Pick<PrintSpec, "width" | "height" | "bleed">,
) {
  const w = u.width_mm ?? u.width_px ?? 1;
  const h = u.height_mm ?? u.height_px ?? 1;
  const ratio = w / h;
  /** Whether two proportions are within one per cent. */
  const close = (r: number) => Math.abs(ratio / r - 1) < 0.01;
  const W = s.width + 2 * s.bleed;
  const H = s.height + 2 * s.bleed;
  const sized = u.width_mm != null && Math.abs(u.width_mm - W) < 1 && Math.abs((u.height_mm ?? 0) - H) < 1;
  if (s.bleed > 0 && (sized || (close(W / H) && !close(s.width / s.height))))
    return { x: -s.bleed, y: -s.bleed, w: W, h: H, fit: "bleed" as const };
  if (close(s.width / s.height)) return { x: 0, y: 0, w: s.width, h: s.height, fit: "trim" as const };
  const k = Math.min(s.width / w, s.height / h);
  return { x: (s.width - w * k) / 2, y: (s.height - h * k) / 2, w: w * k, h: h * k, fit: "contain" as const };
}

/** Puts a PNG inside an address that SVG can use. */
const uri = (b: Buffer) => `data:image/png;base64,${b.toString("base64")}`;

/** Size and extras for a PNG. */
export interface RasterOptions {
  widthPx: number;
  trimmed?: boolean;
  overlay?: string;
  density?: number;
}
/** Draws artwork as PNG. */
export async function renderPng(src: Source, spec: PrintSpec, o: RasterOptions): Promise<Buffer> {
  const b = o.trimmed ? 0 : spec.bleed;
  const W = spec.width + 2 * b;
  const H = spec.height + 2 * b;
  const scale = o.widthPx / W;
  if (o.widthPx * Math.round(H * scale) > MAX_PIXELS)
    throw unprocessable(
      `At this size and resolution the PNG would exceed ${MAX_PIXELS / 1e6} megapixels. Lower the product's DPI`,
      undefined,
      "INVALID_DIMENSIONS",
    );
  let svg: string;
  if (src.kind === "doc") {
    const img = new Map<string, string>();
    for (const e of src.doc.elements)
      if (e.type === "image") {
        const u = src.images.get(e.fileId);
        if (!u) throw unprocessable(`"${e.name}" is no longer available`, undefined, "INVALID_ARTWORK");
        img.set(e.id, uri(await rasterUpload(u, Math.max(1, Math.ceil(e.w * scale)))));
      }
    const doc = {
      ...src.doc,
      elements: src.doc.elements.map((e) => (e.type === "image" ? { ...e, fileId: e.id } : e)),
    };
    svg = docToSvg(doc, {
      bleed: spec.bleed,
      outline: spec.outline,
      trimmed: o.trimmed,
      widthPx: o.widthPx,
      overlay: o.overlay,
      fonts: await loadFonts(),
      image: (id) => img.get(id) ?? null,
    });
  } else {
    const p = placeUpload(src.upload, spec);
    const png = await rasterUpload(src.upload, Math.max(1, Math.ceil(p.w * scale)));
    const cut = o.trimmed
      ? outlinePath(spec.outline, spec.width, spec.height)
      : outlinePath("rect", spec.width, spec.height, b);
    svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${o.widthPx}" height="${Math.round(H * scale)}" viewBox="${-b} ${-b} ${W} ${H}"><defs><clipPath id="c"><path d="${cut}"/></clipPath></defs><g clip-path="url(#c)"><rect x="${-b}" y="${-b}" width="${W}" height="${H}" fill="#fff"/><image x="${p.x}" y="${p.y}" width="${p.w}" height="${p.h}" preserveAspectRatio="none" href="${uri(png)}"/></g>${o.overlay ?? ""}</svg>`;
  }
  try {
    return await sharp(Buffer.from(svg), { limitInputPixels: MAX_PIXELS, unlimited: true })
      .png({ compressionLevel: 8 })
      .withMetadata({ density: o.density ?? 96 })
      .toBuffer();
  } catch (e) {
    console.error("[render] png", e);
    throw unprocessable("The artwork could not be rendered to PNG", undefined, "RENDER_FAILED");
  }
}

/** Converts #RRGGBB for the PDF library. */
const color = (h: string) =>
  rgb(
    parseInt(h.slice(1, 3), 16) / 255,
    parseInt(h.slice(3, 5), 16) / 255,
    parseInt(h.slice(5, 7), 16) / 255,
  );
/** Space around the bleed for crop marks, in mm. */
const MARGIN = 7; // mm around the bleed for crop marks and the slug line

/** Page size of a finished PDF. */
export interface PdfInfo {
  pageWidthMm: number;
  pageHeightMm: number;
}
/**
 * Vector PDF: outlined text, embedded images, TrimBox/BleedBox set, crop marks and an
 * optional magenta cut contour. Output is RGB; colour conversion belongs to the RIP.
 */
export async function renderPdf(
  src: Source,
  spec: PrintSpec,
  meta: { title: string; slug?: string },
): Promise<{ data: Uint8Array; info: PdfInfo }> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(meta.title);
  pdf.setProducer(`${BRAND} print engine`);
  pdf.setCreator(BRAND);
  const m = spec.crop_marks ? MARGIN : 0;
  const off = m + spec.bleed;
  const PW = spec.width + 2 * off;
  const PH = spec.height + 2 * off;
  const page = pdf.addPage([PW * MM, PH * MM]);
  page.setTrimBox(off * MM, off * MM, spec.width * MM, spec.height * MM);
  page.setBleedBox(m * MM, m * MM, (spec.width + 2 * spec.bleed) * MM, (spec.height + 2 * spec.bleed) * MM);
  /** Artwork millimetres to PDF points, across. */
  const X = (x: number) => (x + off) * MM;
  /** Artwork millimetres to PDF points; PDF counts from the bottom. */
  const Y = (y: number) => (PH - (y + off)) * MM;

  page.pushOperators(
    pushGraphicsState(),
    ...boxOps(
      X(-spec.bleed),
      Y(spec.height + spec.bleed),
      (spec.width + 2 * spec.bleed) * MM,
      (spec.height + 2 * spec.bleed) * MM,
    ),
    clip(),
    endPath(),
  );
  try {
    if (src.kind === "doc") {
      const fonts = await loadFonts();
      const { doc } = src;
      page.drawRectangle({
        x: X(-spec.bleed),
        y: Y(doc.height + spec.bleed),
        width: (doc.width + 2 * spec.bleed) * MM,
        height: (doc.height + 2 * spec.bleed) * MM,
        color: color(doc.background),
      });
      for (const e of doc.elements) {
        const rotate = degrees(-e.rotation);
        if (e.type === "text") {
          const f = fonts(e.fontId);
          if (!f)
            throw unprocessable(`Font "${e.fontId}" is missing on the server`, undefined, "FONT_MISSING");
          if (!e.text.trim()) continue;
          const l = layoutText(f, e);
          if (l.overflow) throw unprocessable(`"${e.text}" does not fit its box`, undefined, "TEXT_OVERFLOW");
          if (l.missing.length)
            throw unprocessable(
              `"${e.text}" has characters the font cannot draw: ${l.missing.join(" ")}`,
              undefined,
              "GLYPH_MISSING",
            );
          page.drawSvgPath(l.path, { x: X(e.x), y: Y(e.y), scale: MM, rotate, color: color(e.color) });
        } else if (e.type === "image") {
          const u = src.images.get(e.fileId);
          if (!u) throw unprocessable(`"${e.name}" is no longer available`, undefined, "INVALID_ARTWORK");
          const img = await pdf.embedPng(await rasterUpload(u, Math.ceil((e.w / 25.4) * spec.dpi)));
          const a = (-e.rotation * Math.PI) / 180;
          const w = e.w * MM;
          const h = e.h * MM;
          page.drawImage(img, {
            x: X(e.x) - (w / 2) * Math.cos(a) + (h / 2) * Math.sin(a),
            y: Y(e.y) - (w / 2) * Math.sin(a) - (h / 2) * Math.cos(a),
            width: w,
            height: h,
            rotate,
          });
        } else {
          const d =
            e.shape === "ellipse"
              ? `M${-e.w / 2} 0A${e.w / 2} ${e.h / 2} 0 1 1 ${e.w / 2} 0A${e.w / 2} ${e.h / 2} 0 1 1 ${-e.w / 2} 0Z`
              : roundRect(e.w, e.h, Math.min(e.radius, e.w / 2, e.h / 2));
          page.drawSvgPath(d, {
            x: X(e.x),
            y: Y(e.y),
            scale: MM,
            rotate,
            ...(e.fill ? { color: color(e.fill) } : {}),
            ...(e.stroke ? { borderColor: color(e.stroke), borderWidth: e.strokeWidth } : {}),
          });
        }
      }
    } else {
      const p = placeUpload(src.upload, spec);
      const box = { x: X(p.x), y: Y(p.y + p.h), width: p.w * MM, height: p.h * MM };
      if (pdfLike(src.upload)) {
        const [emb] = await pdf.embedPdf(await storage().get("artwork", src.upload.path), [0]);
        page.drawPage(emb, box);
      } else
        page.drawImage(
          await pdf.embedPng(await rasterUpload(src.upload, Math.ceil((p.w / 25.4) * spec.dpi))),
          box,
        );
    }
  } catch (e) {
    if (e instanceof AppError) throw e;
    console.error("[render] pdf", e);
    throw unprocessable("The artwork could not be rendered to PDF", undefined, "RENDER_FAILED");
  }
  page.pushOperators(popGraphicsState());

  if (spec.cut_line)
    page.drawSvgPath(outlinePath(spec.outline, spec.width, spec.height), {
      x: X(0),
      y: Y(0),
      scale: MM,
      borderColor: rgb(1, 0, 1),
      borderWidth: 0.09,
    });
  if (spec.crop_marks) cropMarks(page, spec, X, Y);
  if (spec.crop_marks && meta.slug) {
    const f = await pdf.embedFont("Helvetica");
    page.drawText(meta.slug.replace(/[^\x20-\x7e]/g, " "), {
      x: X(0) + 14,
      y: 5,
      size: Math.min(5.5, (spec.width * MM) / 60),
      font: f,
      color: rgb(0.2, 0.2, 0.2),
    });
  }
  return { data: await pdf.save(), info: { pageWidthMm: PW, pageHeightMm: PH } };
}
/** PDF commands for a rectangle. */
const boxOps = (x: number, y: number, w: number, h: number) => [
  moveTo(x, y),
  lineTo(x + w, y),
  lineTo(x + w, y + h),
  lineTo(x, y + h),
  closePath(),
];
/** SVG path of a rounded rectangle. */
function roundRect(w: number, h: number, r: number) {
  const x = -w / 2;
  const y = -h / 2;
  return r <= 0
    ? `M${x} ${y}H${-x}V${-y}H${x}Z`
    : `M${x + r} ${y}H${-x - r}A${r} ${r} 0 0 1 ${-x} ${y + r}V${-y - r}A${r} ${r} 0 0 1 ${-x - r} ${-y}H${x + r}A${r} ${r} 0 0 1 ${x} ${-y - r}V${y + r}A${r} ${r} 0 0 1 ${x + r} ${y}Z`;
}
/** Draws the cutting guides at the corners. */
function cropMarks(page: PDFPage, s: PrintSpec, X: (n: number) => number, Y: (n: number) => number) {
  const gap = s.bleed + 1;
  const end = gap + 5;
  /** Draws one crop mark. */
  const line = (x1: number, y1: number, x2: number, y2: number) =>
    page.drawLine({
      start: { x: X(x1), y: Y(y1) },
      end: { x: X(x2), y: Y(y2) },
      thickness: 0.25,
      color: rgb(0, 0, 0),
      lineCap: LineCapStyle.Butt,
    });
  for (const x of [0, s.width]) {
    line(x, -gap, x, -end);
    line(x, s.height + gap, x, s.height + end);
  }
  for (const y of [0, s.height]) {
    line(-gap, y, -end, y);
    line(s.width + gap, y, s.width + end, y);
  }
}

/** Fingerprint of a file, used to detect damage. */
export const sha256 = (d: Uint8Array) => createHash("sha256").update(d).digest("hex");

/** Re-opens a finished file and checks it is what it claims to be before anyone calls it print-ready. */
export async function verifyPdf(data: Uint8Array, spec: PrintSpec) {
  const p = (await PDFDocument.load(data)).getPage(0);
  const t = p.getTrimBox();
  if (Math.abs(t.width / MM - spec.width) > 0.05 || Math.abs(t.height / MM - spec.height) > 0.05)
    throw unprocessable("The PDF failed its size check", undefined, "VERIFY_FAILED");
}
/** Checks a finished PNG's size and resolution. */
export async function verifyPng(data: Uint8Array, widthPx: number, dpi: number) {
  const m = await sharp(data, { limitInputPixels: MAX_PIXELS }).metadata();
  if (m.width !== widthPx || Math.abs((m.density ?? 0) - dpi) > 1)
    throw unprocessable("The PNG failed its resolution check", undefined, "VERIFY_FAILED");
  return { width: m.width, height: m.height! };
}
/** Width of the print PNG in pixels, bleed included. */
export const printWidthPx = (s: PrintSpec) => Math.round(((s.width + 2 * s.bleed) / 25.4) * s.dpi);

/** Customer-facing overlay: trim line plus a version stamp, so a proof can never be mistaken for a print file. */
export async function proofOverlay(spec: PrintSpec, stamp: string): Promise<string> {
  const f = (await loadFonts())("barlow-condensed")!;
  const s = Math.max(spec.width, spec.height);
  const one = layoutText(f, {
    text: stamp,
    sizePt: (s * 0.045) / 0.3528,
    tracking: 80,
    lineHeight: 1,
    align: "center",
    w: 1,
    h: 1,
  });
  const step = one.width * 1.35;
  const rows: string[] = [];
  for (let y = -s; y < s * 2; y += s * 0.2)
    for (let x = -s; x < s * 2; x += step)
      rows.push(
        `<path transform="translate(${x + ((y / (s * 0.2)) % 2) * (step / 2)} ${y})" d="${one.path}"/>`,
      );
  return `<g opacity=".16" fill="#7f7f7f" transform="rotate(-24 ${spec.width / 2} ${spec.height / 2})">${rows.join("")}</g><path d="${outlinePath(spec.outline, spec.width, spec.height)}" fill="none" stroke="#C0208A" stroke-width="${s * 0.002}" stroke-dasharray="${s * 0.01} ${s * 0.006}"/>`;
}
/** Proof PDF for the customer: a flattened, stamped, screen-resolution page. Not usable for print. */
export async function proofPdf(
  png: Buffer,
  spec: PrintSpec,
  title: string,
  lines: string[],
): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(title);
  const page = pdf.addPage([595.28, 841.89]);
  const font = await pdf.embedFont("Helvetica");
  const bold = await pdf.embedFont("Helvetica-Bold");
  page.drawText("Artwork proof", { x: 48, y: 780, size: 20, font: bold, color: color("#101820") });
  /** Replaces characters the built-in PDF font cannot print. */
  const safe = (s: string) => s.replace(/[^\x20-\x7e\xa0-\xff]/g, "?");
  lines.forEach((l, i) =>
    page.drawText(safe(l), { x: 48, y: 756 - i * 15, size: 9.5, font, color: color("#3b454d") }),
  );
  const img = await pdf.embedPng(png);
  const top = 740 - lines.length * 15;
  const k = Math.min(499 / img.width, (top - 90) / img.height);
  page.drawImage(img, {
    x: 48 + (499 - img.width * k) / 2,
    y: top - img.height * k,
    width: img.width * k,
    height: img.height * k,
  });
  page.drawText(
    "The dashed line is the cut edge. Anything outside it is trimmed off. Screen colours are a guide only.",
    { x: 48, y: 48, size: 8.5, font, color: color("#3b454d") },
  );
  void spec;
  return pdf.save();
}
