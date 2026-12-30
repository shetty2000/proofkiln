import { asService } from "@/server/db";
import { notFound } from "@/server/http/errors";
import { route } from "@/server/http/route";
import { storage } from "@/server/storage";
/** Catalogue pictures uploaded in the console. Public only while a product or division uses them. */
export const GET = route({ access: "public" }, async ({ params }) => {
  const [f] = await asService((q) =>
    q<{ preview_path: string | null }>(
      "select preview_path from uploaded_files f where f.id = $1 and f.status = 'ready' and (exists (select 1 from products where image_url = '/api/media/' || f.id::text) or exists (select 1 from product_categories where image_url = '/api/media/' || f.id::text))",
      [params.id],
    ),
  );
  if (!f?.preview_path) throw notFound("Picture");
  return new Response(new Uint8Array(await storage().get("artwork", f.preview_path)), {
    headers: {
      "content-type": "image/png",
      "cache-control": "public, max-age=31536000, immutable",
      "x-content-type-options": "nosniff",
    },
  });
});
