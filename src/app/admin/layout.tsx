import { BRAND } from "@/lib/brand";
import type { Metadata } from "next";
import { NavShell } from "@/components/nav-shell";
import { requirePageAdmin } from "@/server/auth";
import { overview } from "@/server/services/reports";
export const metadata: Metadata = {
  title: { default: "Production console", template: `%s | ${BRAND} console` },
  robots: { index: false },
};
/** Frame for the production console: administrators only, with side navigation. */
export default async function Layout({ children }: { children: React.ReactNode }) {
  const u = await requirePageAdmin();
  const s = await overview(u);
  return (
    <NavShell
      who={u.email}
      groups={[
        { items: [{ href: "/admin", label: "Overview" }] },
        {
          title: "Production",
          items: [
            { href: "/admin/pipeline", label: "Pipeline", count: s.to_check },
            { href: "/admin/orders", label: "Orders" },
            { href: "/admin/proofs", label: "Proofs", count: s.changes },
            { href: "/admin/production", label: "Files and CSV" },
            { href: "/admin/archive", label: "Archive" },
          ],
        },
        {
          title: "Catalogue",
          items: [
            { href: "/admin/products", label: "Products" },
            { href: "/admin/categories", label: "Divisions" },
            { href: "/admin/materials", label: "Materials" },
            { href: "/admin/pricing", label: "Pricing" },
            { href: "/admin/templates", label: "Templates" },
          ],
        },
        {
          title: "Business",
          items: [
            { href: "/admin/customers", label: "Customers" },
            { href: "/admin/reports", label: "Reports" },
            { href: "/admin/emails", label: "Emails" },
            { href: "/admin/activity", label: "Activity and messages" },
            { href: "/admin/settings", label: "Settings" },
          ],
        },
      ]}
    >
      {children}
    </NavShell>
  );
}
