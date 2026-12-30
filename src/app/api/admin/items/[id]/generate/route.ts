import { route } from "@/server/http/route";
import { generateFiles } from "@/server/services/production";
export const maxDuration = 60;
/** POST /api/admin/items/[id]/generate: Make the print PDF and PNG. */
export const POST = route({ access: "admin" }, ({ user, params }) => generateFiles(user, params.id));
