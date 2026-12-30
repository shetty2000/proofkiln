import { AccountTabs } from "@/components/nav-shell";
import { requirePageUser } from "@/server/auth";
import { unreadCount } from "@/server/services/notifications";
import { accountStats } from "@/server/services/orders";
/** Frame for every account page: checks the login and draws the tabs. */
export default async function Layout({ children }: { children: React.ReactNode }) {
  const u = await requirePageUser("/account");
  const [n, s] = await Promise.all([unreadCount(u), accountStats(u)]);
  return (
    <div className="wrap pb-16 pt-2">
      <AccountTabs
        items={[
          { href: "/account", label: "Overview" },
          { href: "/account/orders", label: "Orders" },
          { href: "/account/proofs", label: "Proofs", count: s.approvals },
          { href: "/account/designs", label: "Designs" },
          { href: "/account/configurations", label: "Saved configurations" },
          { href: "/account/invoices", label: "Invoices" },
          { href: "/account/notifications", label: "Notifications", count: n },
          { href: "/account/profile", label: "Profile" },
        ]}
      />
      <div className="pt-9">{children}</div>
    </div>
  );
}
