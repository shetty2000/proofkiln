import Link from "next/link";
import { currentUser } from "@/server/auth";
import { asUser } from "@/server/db";
import { listCategories, pageSettings } from "@/server/services/catalogue";
import { Header } from "./header";
import { Logo } from "./logo";

/** Loads the divisions, user and basket count for the header. */
export async function SiteHeader() {
  const [divisions, user] = await Promise.all([listCategories(), currentUser()]);
  const basket = user
    ? (
        await asUser(user.id, (q) =>
          q<{ n: number }>(
            "select count(*)::int as n from saved_configurations where user_id = $1 and in_basket",
            [user.id],
          ),
        )
      )[0].n
    : 0;
  return (
    <Header
      divisions={divisions.map((d) => ({ slug: d.slug, name: d.name, image: d.image_url }))}
      user={user && { name: user.full_name.split(" ")[0] || "Account", admin: user.role === "admin" }}
      basket={basket}
    />
  );
}
/** Footer with links to every main page. */
export async function SiteFooter() {
  const [divisions, s] = await Promise.all([listCategories(), pageSettings()]);
  /** Draws one column of footer links. */
  const col = (title: string, links: [string, string][]) => (
    <nav aria-label={title}>
      <h2 className="mb-3 text-lg text-white">{title}</h2>
      <ul className="space-y-1">
        {links.map(([h, l]) => (
          <li key={h}>
            <Link href={h} className="inline-block py-1 hover:text-white">
              {l}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
  return (
    <footer className="bg-ink text-mute">
      <p className="wrap pt-14 font-head text-[clamp(1.9rem,6vw,7rem)] font-medium leading-none tracking-[-0.035em] text-warm">
        Design. Print. Deliver.
      </p>
      <div className="wrap grid grid-cols-2 gap-x-6 gap-y-9 py-10 lg:grid-cols-[1.5fr_1fr_1fr_1fr] lg:py-14">
        <div className="max-lg:col-span-2">
          <Logo />
          <p className="mt-2 max-w-xs">
            Six print divisions, one place to design, approve and track the work.
          </p>
          {s.contact_email && (
            <p className="mt-4">
              <a className="hover:text-white" href={`mailto:${s.contact_email}`}>
                {s.contact_email}
              </a>
            </p>
          )}
        </div>
        {col(
          "Products",
          divisions.map((d) => [`/products/${d.slug}`, d.name]),
        )}
        {col("Platform", [
          ["/calculator", "Price calculator"],
          ["/studio", "Design studio"],
          ["/gallery", "Gallery"],
          ["/how-it-works", "How it works"],
        ])}
        {col("Company", [
          ["/about", "About"],
          ["/contact", "Contact"],
          ["/login", "Log in"],
          ["/register", "Create account"],
          ["/admin", "Admin log in"],
        ])}
      </div>
      <div className="border-t border-white/10">
        <p className="wrap py-5 text-sm">
          © {new Date().getUTCFullYear()} {s.business_name}. Checkout runs in test mode, so no card is ever
          charged.
        </p>
      </div>
    </footer>
  );
}
