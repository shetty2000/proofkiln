import { route } from "@/server/http/route";
import { getEmailHtml } from "@/server/services/admin";
/** GET /api/admin/emails/[id]: Read a logged email. */
export const GET = route(
  { access: "admin" },
  async ({ params }) =>
    new Response(await getEmailHtml(params.id), {
      headers: {
        "content-type": "text/html; charset=utf-8",
        "cache-control": "no-store",
        "content-security-policy":
          "default-src 'none'; style-src 'unsafe-inline'; sandbox allow-popups allow-popups-to-escape-sandbox allow-top-navigation-by-user-activation",
      },
    }),
);
