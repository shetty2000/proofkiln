import { env } from "@/server/env";
import { AppError, notFound } from "@/server/http/errors";
import { route } from "@/server/http/route";
import { publicSettings } from "@/server/services/catalogue";
import { receiveContent } from "@/server/services/uploads";
/** Local mode only. With Supabase the browser uploads straight to storage with a signed URL. */
export const PUT = route({ access: "user" }, async ({ req, user, params }) => {
  if (env().mode !== "local") throw notFound("Endpoint");
  const max = (await publicSettings()).max_upload_mb * 1048576;
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (const r = req.body!.getReader(); ;) {
    const { done, value } = await r.read();
    if (done) break;
    if ((size += value.byteLength) > max) {
      await r.cancel();
      throw new AppError(413, "FILE_TOO_LARGE", "This file is too large");
    }
    chunks.push(value);
  }
  await receiveContent(user, params.id, Buffer.concat(chunks));
  return { ok: true };
});
