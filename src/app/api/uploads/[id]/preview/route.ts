import { notFound } from "@/server/http/errors";
import { fileResponse, route } from "@/server/http/route";
import { getUpload } from "@/server/services/uploads";
import { storage } from "@/server/storage";
/** GET /api/uploads/[id]/preview: Picture of an upload. */
export const GET = route({ access: "user" }, async ({ user, params }) => {
  const u = await getUpload(user, params.id);
  if (!u.preview_path) throw notFound("Preview");
  return fileResponse(await storage().get("artwork", u.preview_path), "image/png", "preview.png", true);
});
