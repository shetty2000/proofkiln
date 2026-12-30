import { NextResponse } from "next/server";
import { fileResponse, route } from "@/server/http/route";
import { getUpload } from "@/server/services/uploads";
import { storage } from "@/server/storage";
/** Original customer file, for prepress. Always a download, never opened inline. */
export const GET = route({ access: "admin" }, async ({ user, params }) => {
  const u = await getUpload(user, params.id);
  const url = await storage().signedDownload("artwork", u.path, u.original_name);
  return url
    ? NextResponse.redirect(url)
    : fileResponse(await storage().get("artwork", u.path), "application/octet-stream", u.original_name);
});
