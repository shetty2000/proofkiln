import { NextResponse } from "next/server";
import { fileResponse, route } from "@/server/http/route";
import { downloadFile } from "@/server/services/production";
/** GET /api/admin/files/[id]: Download a print file. */
export const GET = route({ access: "admin" }, async ({ user, params }) => {
  const f = await downloadFile(user, params.id);
  return f.url ? NextResponse.redirect(f.url) : fileResponse(await f.read(), f.mime, f.name);
});
