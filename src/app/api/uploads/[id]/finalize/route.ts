import { route } from "@/server/http/route";
import { finalizeUpload } from "@/server/services/uploads";
export const maxDuration = 60;
/** POST /api/uploads/[id]/finalize: Step 3: open and check the file. */
export const POST = route({ access: "user" }, async ({ user, params }) => {
  const u = await finalizeUpload(user, params.id);
  return {
    id: u.id,
    name: u.original_name,
    ext: u.ext,
    size: u.size_bytes,
    width_mm: u.width_mm,
    height_mm: u.height_mm,
    width_px: u.width_px,
    height_px: u.height_px,
  };
});
