"use client";
import { ExternalLink, LogOut, Menu } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { Logo } from "./site/logo";
import { useLogout } from "./site/header";
import { Drawer } from "./ui/overlay";

/** One navigation link, with an optional count badge. */
export interface NavItem {
  href: string;
  label: string;
  count?: number;
}
/** A titled group of links. */
export interface NavGroup {
  title?: string;
  items: NavItem[];
}
/** Dark side navigation used by the production console. */
export function NavShell({
  groups,
  who,
  children,
}: {
  groups: NavGroup[];
  who: string;
  children: React.ReactNode;
}) {
  /** Whether the dialog or menu is open. */
  const [open, setOpen] = useState(false);
  const logout = useLogout();
  const foot = (
    <div className="mt-auto border-t border-white/10 pt-4 text-sm">
      <p className="truncate px-3 pb-2 text-mute">{who}</p>
      <Link href="/" className="flex items-center gap-2.5 rounded-sm px-3 py-2 hover:bg-white/8">
        <ExternalLink size={16} />
        View site
      </Link>
      <button
        type="button"
        onClick={logout}
        className="flex w-full items-center gap-2.5 rounded-sm px-3 py-2 hover:bg-white/8"
      >
        <LogOut size={16} />
        Log out
      </button>
    </div>
  );
  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[15.5rem_1fr]">
      <aside className="sticky top-0 hidden h-dvh flex-col overflow-y-auto bg-ink p-4 text-warm lg:flex">
        <div className="px-3 pb-6 pt-2">
          <Logo href="/admin" />
        </div>
        <NavLinks groups={groups} />
        {foot}
      </aside>
      <header className="sticky top-0 z-30 flex h-16 items-center justify-between bg-ink px-5 text-warm lg:hidden">
        <Logo href="/admin" />
        <button
          type="button"
          aria-label="Open menu"
          className="grid size-11 place-items-center"
          onClick={() => setOpen(true)}
        >
          <Menu />
        </button>
      </header>
      <Drawer open={open} onOpenChange={setOpen} title="Production console" className="bg-ink text-warm">
        <div
          className="flex flex-1 flex-col"
          onClick={(e) => (e.target as HTMLElement).closest("a") && setOpen(false)}
        >
          <NavLinks groups={groups} />
          {foot}
        </div>
      </Drawer>
      <main id="main" className="min-w-0 px-5 py-8 sm:px-8 lg:px-10">
        {children}
      </main>
    </div>
  );
}
/** Draws the grouped links and highlights the current page. */
function NavLinks({ groups }: { groups: NavGroup[] }) {
  const path = usePathname();
  return (
    <nav aria-label="Console" className="grid gap-5 pb-6">
      {groups.map((g, i) => (
        <div key={i}>
          {g.title && <p className="mb-1 px-3 text-sm text-mute">{g.title}</p>}
          {g.items.map((n) => {
            const on = n.href === "/admin" ? path === n.href : path.startsWith(n.href);
            return (
              <Link
                key={n.href}
                href={n.href}
                aria-current={on ? "page" : undefined}
                className={cn(
                  "flex items-center justify-between rounded-sm px-3 py-2 text-[0.9375rem] transition-colors",
                  on ? "bg-warm font-medium text-ink" : "text-warm/85 hover:bg-white/8",
                )}
              >
                {n.label}
                {!!n.count && (
                  <span className="num rounded-full bg-copper px-1.5 text-xs font-semibold leading-5 text-ink">
                    {n.count}
                  </span>
                )}
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );
}
/** Horizontal tabs used inside the customer account, under the normal site header. */
export function AccountTabs({ items }: { items: NavItem[] }) {
  const path = usePathname();
  /** The scrolling strip that holds the tabs. */
  const strip = useRef<HTMLElement>(null);
  // On phones the strip is wider than the screen, so the current tab is brought into view.
  useEffect(() => {
    const el = strip.current;
    const tab = el?.querySelector<HTMLElement>("[aria-current]");
    if (el && tab) el.scrollLeft = tab.offsetLeft - (el.clientWidth - tab.offsetWidth) / 2;
  }, [path]);
  return (
    <nav
      ref={strip}
      aria-label="Account"
      className="relative -mx-5 overflow-x-auto border-b border-line px-5 sm:mx-0 sm:px-0"
    >
      <ul className="flex min-w-max gap-6">
        {items.map((n) => {
          const on = n.href === "/account" ? path === n.href : path.startsWith(n.href);
          return (
            <li key={n.href}>
              <Link
                href={n.href}
                aria-current={on ? "page" : undefined}
                className={cn(
                  "flex items-center gap-2 border-b-2 py-3.5 text-[0.9375rem] transition-colors",
                  on ? "border-copper font-medium" : "border-transparent text-mute-ink hover:text-ink",
                )}
              >
                {n.label}
                {!!n.count && (
                  <span className="num rounded-full bg-copper px-1.5 text-xs font-semibold leading-5 text-ink">
                    {n.count}
                  </span>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
