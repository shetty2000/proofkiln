import { fileResponse, route } from "@/server/http/route";
import { versionPreview } from "@/server/services/designs";
/** GET /api/designs/versions/[id]/preview: Saved preview. */
export const GET = route({ access: "user" }, async ({ user, params }) =>
  fileResponse(await versionPreview(user, params.id), "image/png", "preview.png", true),
);
