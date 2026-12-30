import "server-only";
import { randomUUID } from "node:crypto";
import { PDFDocument } from "pdf-lib";
import sharp from "sharp";
import type { SessionUser } from "../auth";
import { asService, asUser } from "../db";
import { AppError, badRequest, conflict, notFound, unprocessable } from "../http/errors";
import { storage } from "../storage";
import { publicSettings } from "./catalogue";
import { rasterizePdf } from "./render";

/** What an upload will be used for. */
export type Purpose = "artwork" | "image" | "csv";
/** File types accepted for each purpose. */
const ALLOWED: Record<Purpose, string[]> = {
  artwork: ["pdf", "ai", "svg", "png"],
  image: ["png", "jpg", "jpeg", "svg", "pdf", "ai"],
  csv: ["csv"],
};
/** Content type of each file type. */
const MIME: Record<string, string> = {
  pdf: "application/pdf",
  ai: "application/pdf",
  svg: "image/svg+xml",
  png: "image/png",
  jpg: "image/jpeg",
  csv: "text/csv",
};

/** An upload in the database. */
export interface UploadRow {
  id: string;
  user_id: string;
  purpose: Purpose;
  path: string;
  original_name: string;
  ext: string;
  mime: string;
  size_bytes: number;
  status: "pending" | "ready" | "rejected";
  error: string | null;
  width_mm: number | null;
  height_mm: number | null;
  width_px: number | null;
  height_px: number | null;
  preview_path: string | null;
}
/** Columns loaded for an upload. */
const COLS =
  "id, user_id, purpose, path, original_name, ext, mime, size_bytes::int as size_bytes, status, error, width_mm, height_mm, width_px, height_px, preview_path";

/** Step 1 of 3: reserve a slot. Step 2 is the browser's PUT to `url`; step 3 is finalizeUpload. */
export async function createUpload(u: SessionUser, i: { name: string; size: number; purpose: Purpose }) {
  const dot = i.name.lastIndexOf(".");
  let ext = dot > 0 ? i.name.slice(dot + 1).toLowerCase() : "";
  if (!ALLOWED[i.purpose].includes(ext))
    throw badRequest(
      `Use ${ALLOWED[i.purpose]
        .filter((x) => x !== "jpeg")
        .map((x) => x.toUpperCase())
        .join(", ")}. ${ext ? `.${ext} files are` : "Files without an extension are"} not supported here`,
      undefined,
      "UNSUPPORTED_TYPE",
    );
  if (ext === "jpeg") ext = "jpg";
  const max = i.purpose === "csv" ? 5 : (await publicSettings()).max_upload_mb;
  if (i.size > max * 1048576) throw badRequest(`Files can be up to ${max} MB`, undefined, "FILE_TOO_LARGE");
  if (i.size <= 0) throw badRequest("This file is empty", undefined, "FILE_EMPTY");
  const id = randomUUID();
  const path = `${u.id}/${id}/source.${ext}`;
  await asService((q) =>
    q(
      "insert into uploaded_files (id, user_id, purpose, path, original_name, ext, mime, size_bytes) values ($1,$2,$3,$4,$5,$6,$7,$8)",
      [
        id,
        u.id,
        i.purpose,
        path,
        i.name.replace(/[\u0000-\u001f<>]/g, "").slice(0, 200),
        ext,
        MIME[ext],
        i.size,
      ],
    ),
  );
  return { id, upload: await storage().signedUpload("artwork", path, id) };
}

/** One upload, if the viewer may see it. */
export async function getUpload(u: SessionUser, id: string): Promise<UploadRow> {
  const [r] = await asUser(u.id, (q) =>
    q<UploadRow>(`select ${COLS} from uploaded_files where id = $1`, [id]),
  );
  if (!r) throw notFound("File");
  return r;
}
/** Stores the bytes of an upload in local mode. */
export async function receiveContent(u: SessionUser, id: string, body: Uint8Array) {
  const r = await getUpload(u, id);
  if (r.user_id !== u.id) throw notFound("File");
  if (r.status !== "pending") throw conflict("This file was already uploaded");
  await storage().put("artwork", r.path, body, r.mime);
}

/** Decides what a file is from its bytes. The name and declared type are only hints. */
export function sniff(b: Buffer): "png" | "jpg" | "pdf" | "ps" | "svg" | "text" | "unknown" {
  if (b.length > 8 && b.readUInt32BE(0) === 0x89504e47 && b.readUInt32BE(4) === 0x0d0a1a0a) return "png";
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "jpg";
  const head = b.subarray(0, 1024).toString("latin1");
  if (head.includes("%PDF-")) return "pdf";
  if (head.startsWith("%!PS") || b.readUInt32BE(0) === 0xc5d0d3c6) return "ps";
  if (b.includes(0)) return "unknown";
  return /<svg[\s>]/i.test(b.subarray(0, 8192).toString("utf8")) ? "svg" : "text";
}
/** Anything that can run or fetch is refused rather than stripped, so the customer knows what changed. */
export function svgProblem(s: string): string | null {
  if (/<!ENTITY|<!DOCTYPE[^>]*\[/i.test(s)) return "it defines XML entities";
  if (/<(script|foreignObject|iframe|object|embed|handler)[\s>/]/i.test(s))
    return "it contains scripts or embedded pages";
  if (/\son[a-z]+\s*=/i.test(s)) return "it contains event handlers";
  if (
    /(?:href|src)\s*=\s*["']?\s*(?!#|data:image\/(?:png|jpe?g);)[^"'\s>]/i.test(s) ||
    /url\((?!(?:["'\s]|&quot;|&apos;|&#39;)*#)/i.test(s) ||
    /@import/i.test(s)
  )
    return "it links to external files. Embed images and convert text to outlines";
  return null;
}

/** Opens an uploaded file, checks it and makes a preview. Bad files are deleted. */
export async function finalizeUpload(u: SessionUser, id: string): Promise<UploadRow> {
  const r = await getUpload(u, id);
  if (r.user_id !== u.id) throw notFound("File");
  if (r.status === "ready") return r;
  if (r.status === "rejected") throw unprocessable(r.error ?? "This file was rejected");
  const data = await storage().get("artwork", r.path);
  try {
    const max = r.purpose === "csv" ? 5 : (await publicSettings()).max_upload_mb;
    if (data.length > max * 1048576) throw unprocessable(`Files can be up to ${max} MB`);
    if (data.length < 4) throw unprocessable("This file is empty");
    const info = await inspect(r, data);
    let preview: string | null = null;
    if (info.preview) {
      preview = `${u.id}/${id}/preview.png`;
      await storage().put("artwork", preview, info.preview, "image/png");
    }
    const [row] = await asService((q) =>
      q<UploadRow>(
        `update uploaded_files set status = 'ready', size_bytes = $2, width_mm = $3, height_mm = $4, width_px = $5, height_px = $6, preview_path = $7 where id = $1 returning ${COLS}`,
        [
          id,
          data.length,
          info.width_mm ?? null,
          info.height_mm ?? null,
          info.width_px ?? null,
          info.height_px ?? null,
          preview,
        ],
      ),
    );
    return row;
  } catch (e) {
    const msg =
      e instanceof AppError
        ? e.message
        : "This file is damaged or could not be read. Export it again and retry";
    if (!(e instanceof AppError)) console.error("[upload] rejected", e);
    if (e instanceof AppError && e.status >= 500) throw e;
    await asService((q) =>
      q("update uploaded_files set status = 'rejected', error = $2 where id = $1", [id, msg]),
    );
    await storage()
      .remove("artwork", r.path)
      .catch(() => {});
    throw unprocessable(msg, undefined, "FILE_REJECTED");
  }
}

/** What was learned from opening a file. */
interface Inspected {
  width_mm?: number;
  height_mm?: number;
  width_px?: number;
  height_px?: number;
  preview?: Buffer;
}
/** Opens a file, checks that it is what it claims to be, and measures it. */
async function inspect(r: UploadRow, data: Buffer): Promise<Inspected> {
  const kind = sniff(data);
  if (r.ext === "csv") {
    if (kind !== "text")
      throw unprocessable("This is not a plain-text CSV. In Excel choose Save As, CSV UTF-8");
    return {};
  }
  if (kind === "ps")
    throw unprocessable(
      'This Illustrator or EPS file has no PDF content, so it cannot be read here. In Illustrator use Save As with "Create PDF Compatible File" ticked, or export a PDF',
    );
  const expected: Record<string, string> = { pdf: "pdf", ai: "pdf", svg: "svg", png: "png", jpg: "jpg" };
  if (expected[r.ext] !== kind)
    throw unprocessable(
      `The contents do not match the .${r.ext} extension. Export the file again in the right format`,
    );
  if (kind === "pdf") {
    const pdf = await PDFDocument.load(data).catch((e: Error) => {
      throw unprocessable(
        /encrypt/i.test(e.message)
          ? "This PDF is password-protected. Save an unprotected copy"
          : "This PDF is damaged and could not be opened",
      );
    });
    if (pdf.getPageCount() < 1) throw unprocessable("This PDF has no pages");
    const { width, height } = pdf.getPage(0).getSize();
    const k = 25.4 / 72;
    if (Math.max(width, height) * k > 3000) throw unprocessable("The first page is larger than 3 metres");
    return { width_mm: width * k, height_mm: height * k, preview: await rasterizePdf(data, 1200) };
  }
  if (kind === "svg") {
    const p = svgProblem(data.toString("utf8"));
    if (p) throw unprocessable(`This SVG cannot be used because ${p}`);
  }
  const img = sharp(data, { limitInputPixels: 120_000_000 });
  const m = await img.metadata();
  if (!m.width || !m.height) throw unprocessable("This image has no size");
  const turned = (m.orientation ?? 1) >= 5;
  return {
    width_px: turned ? m.height : m.width,
    height_px: turned ? m.width : m.height,
    preview: await img
      .rotate()
      .resize({ width: 1200, height: 1200, fit: "inside", withoutEnlargement: kind !== "svg" })
      .png()
      .toBuffer(),
  };
}
