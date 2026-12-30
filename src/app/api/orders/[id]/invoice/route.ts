import { fileResponse, route } from "@/server/http/route";
import { invoicePdf } from "@/server/services/invoices";
/** GET /api/orders/[id]/invoice: PDF. ?type=receipt for a receipt. */
export const GET = route({ access: "user" }, async ({ user, params, query }) => {
  const f = await invoicePdf(user, params.id, query.get("type") === "receipt" ? "receipt" : "invoice");
  return fileResponse(f.data, "application/pdf", f.name);
});
