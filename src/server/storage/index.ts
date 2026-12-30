import "server-only";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { supabaseAdmin } from "../auth/supabase-admin";
import { dataDir } from "../db";
import { env } from "../env";
import { AppError } from "../http/errors";

/** Three private buckets. Customer proofs and internal production files never share one. */
export type Bucket = "artwork" | "proofs" | "production";
/** What both storage backends can do. */
export interface Storage {
  put(b: Bucket, p: string, data: Uint8Array, mime: string): Promise<void>;
  get(b: Bucket, p: string): Promise<Buffer>;
  remove(b: Bucket, p: string): Promise<void>;
  /** Short-lived direct download, or null when the server has to stream the file itself. */
  signedDownload(b: Bucket, p: string, name: string): Promise<string | null>;
  /** Where the browser should PUT an upload. */
  signedUpload(b: Bucket, p: string, uploadId: string): Promise<{ url: string; direct: boolean }>;
}
/** Logs a storage problem and returns an error that is safe to show. */
const failed = (what: string, e: unknown) => {
  console.error(`[storage] ${what}`, e);
  return new AppError(502, "STORAGE_ERROR", `The file could not be ${what}. Try again`);
};

/** Stores files in the local data folder. */
const local: Storage = {
  async put(b, p, data) {
    const f = resolve(b, p);
    try {
      await mkdir(path.dirname(f), { recursive: true });
      await writeFile(f, data);
    } catch (e) {
      throw failed("saved", e);
    }
  },
  async get(b, p) {
    const f = resolve(b, p);
    try {
      return await readFile(f);
    } catch (e) {
      throw failed("read", e);
    }
  },
  async remove(b, p) {
    await rm(resolve(b, p), { force: true });
  },
  async signedDownload() {
    return null;
  },
  async signedUpload(_b, _p, id) {
    return { url: `/api/uploads/${id}/content`, direct: false };
  },
};
/** Turns a path into a full file name and refuses to leave the bucket. */
function resolve(b: Bucket, p: string) {
  const root = path.join(dataDir(), "storage", b);
  const f = path.resolve(root, p);
  if (!f.startsWith(root + path.sep)) throw new AppError(400, "BAD_PATH", "Invalid file path");
  return f;
}

/** Stores files in private Supabase buckets. */
const supabase: Storage = {
  async put(b, p, data, mime) {
    const { error } = await supabaseAdmin()
      .storage.from(b)
      .upload(p, data, { contentType: mime, upsert: false });
    if (error) throw failed("saved", error);
  },
  async get(b, p) {
    const { data, error } = await supabaseAdmin().storage.from(b).download(p);
    if (error || !data) throw failed("read", error);
    return Buffer.from(await data.arrayBuffer());
  },
  async remove(b, p) {
    await supabaseAdmin().storage.from(b).remove([p]);
  },
  async signedDownload(b, p, name) {
    const { data, error } = await supabaseAdmin().storage.from(b).createSignedUrl(p, 60, { download: name });
    if (error) throw failed("read", error);
    return data.signedUrl;
  },
  async signedUpload(b, p) {
    const { data, error } = await supabaseAdmin().storage.from(b).createSignedUploadUrl(p);
    if (error) throw failed("prepared for upload", error);
    return { url: data.signedUrl, direct: true };
  },
};
/** The storage backend in use. */
export const storage = (): Storage => (env().mode === "supabase" ? supabase : local);
