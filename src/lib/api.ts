"use client";
/** Browser-side API client. Errors arrive as ApiError with a message that is safe to show. */
export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public details?: { fields?: Record<string, string>; [k: string]: unknown },
  ) {
    super(message);
  }
  get fields() {
    return this.details?.fields ?? {};
  }
}
/** Turns a failed response into an ApiError. */
async function toError(r: Response) {
  const b = await r.json().catch(() => null);
  return new ApiError(
    r.status,
    b?.error?.code ?? "HTTP",
    b?.error?.message ?? "The server did not answer properly. Try again",
    b?.error?.details,
  );
}
/** Error used when the server cannot be reached. */
const offline = () =>
  new ApiError(0, "NETWORK", "No connection to the server. Check your internet and try again");

/** Calls a JSON endpoint and returns its data. */
export async function api<T = unknown>(
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE",
  url: string,
  body?: unknown,
): Promise<T> {
  const r = await fetch(url, {
    method,
    ...(body !== undefined
      ? { headers: { "content-type": "application/json" }, body: JSON.stringify(body) }
      : {}),
  }).catch(() => {
    throw offline();
  });
  if (!r.ok) throw await toError(r);
  return (await r.json()).data as T;
}
/** Calls an endpoint that answers with a file. */
export async function apiBlob(url: string, body: unknown): Promise<Blob> {
  const r = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  }).catch(() => {
    throw offline();
  });
  if (!r.ok) throw await toError(r);
  return r.blob();
}
/** An upload after the server has checked it. */
export interface UploadedFile {
  id: string;
  name: string;
  ext: string;
  size: number;
  width_mm: number | null;
  height_mm: number | null;
  width_px: number | null;
  height_px: number | null;
}
/** Reserve, PUT, then let the server open the file and confirm what it is. */
export async function uploadFile(
  file: File,
  purpose: "artwork" | "image" | "csv",
  onProgress?: (pct: number) => void,
): Promise<UploadedFile> {
  const { id, upload } = await api<{ id: string; upload: { url: string } }>("POST", "/api/uploads", {
    name: file.name,
    size: file.size,
    purpose,
  });
  await new Promise<void>((done, fail) => {
    const x = new XMLHttpRequest();
    x.open("PUT", upload.url);
    x.setRequestHeader("content-type", file.type || "application/octet-stream");
    x.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress?.(Math.round((e.loaded / e.total) * 100));
    };
    x.onload = () => {
      if (x.status < 300) return done();
      let m = "The upload did not finish. Try again";
      try {
        m = JSON.parse(x.responseText).error.message ?? m;
      } catch {
        /* storage answered with something else */
      }
      fail(new ApiError(x.status, "UPLOAD", m));
    };
    x.onerror = () => fail(offline());
    x.send(file);
  });
  return api<UploadedFile>("POST", `/api/uploads/${id}/finalize`);
}
/** Text of an error that is safe to show. */
export const message = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong. Try again");
