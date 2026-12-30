import { fileResponse, route } from "@/server/http/route";
import { proofFile } from "@/server/services/proofs";
/** GET /api/proofs/[id]/file: Proof image. ?format=pdf for the PDF. */
export const GET = route({ access: "user" }, async ({ user, params, query }) => {
  const pdf = query.get("format") === "pdf";
  const f = await proofFile(user, params.id, pdf ? "pdf" : "png");
  return fileResponse(f.data, pdf ? "application/pdf" : "image/png", f.name, !pdf);
});
