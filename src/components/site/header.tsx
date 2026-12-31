"use client";
import { ChevronDown, LayoutDashboard, LogOut, Menu, ShoppingBag, UserRound } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRouter } from "@/components/progress";
import { DropdownMenu } from "radix-ui";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import { buttonStyles } from "../ui/button";
import { Drawer } from "../ui/overlay";
import { Logo } from "./logo";

/** Data the header needs. */
export interface HeaderProps {
  divisions: { slug: string; name: string; image: string }[];
  user: { name: string; admin: boolean } | null;
  basket: number;
}
/** Main navigation links after "Products". */
const LINKS = [
  ["/how-it-works", "How it works"],
  ["/gallery", "Gallery"],
  ["/calculator", "Price calculator"],
  ["/about", "About"],
  ["/contact", "Contact"],
] as const;
/** Style of a menu entry. */
const item =
  "flex cursor-pointer items-center gap-2.5 rounded-sm px-3 py-2.5 text-[0.9375rem] outline-none data-[highlighted]:bg-warm";
/** Style of a drop-down panel. */
const panel = "z-50 min-w-60 rounded-md border border-line bg-white p-1.5 text-ink shadow-lift";

/** Returns a function that logs out and goes to the homepage. */
export function useLogout() {
  const router = useRouter();
  return async () => {
    await api("POST", "/api/auth/logout").catch(() => {});
    router.push("/");
    router.refresh();
  };
}

/** Site header with product menu, account menu, basket and phone menu. */
export function Header({ divisions, user, basket }: HeaderProps) {
  const path = usePathname();
  /** Whether the dialog or menu is open. */
  const [open, setOpen] = useState(false);
  const logout = useLogout();
  /** On the homepage, the menu entry that matches the section being read. */
  const [reading, setReading] = useState("");
  useEffect(() => {
    if (path !== "/") return;
    const parts = [...document.querySelectorAll<HTMLElement>("[data-nav]")];
    /** Finds the last section whose top has passed the upper third of the screen. */
    const check = () => {
      const line = innerHeight * 0.35;
      setReading(parts.findLast((e) => e.getBoundingClientRect().top <= line)?.dataset.nav ?? "");
    };
    check();
    addEventListener("scroll", check, { passive: true });
    addEventListener("resize", check);
    return () => {
      removeEventListener("scroll", check);
      removeEventListener("resize", check);
    };
  }, [path]);
  /** Whether a menu entry is lit: its page is open, or its homepage section is on screen. */
  const lit = (h: string) => (path === "/" ? reading === h : path.startsWith(h));
  /** Style of a main navigation link; a copper line grows under the lit or pointed-at entry. */
  const link = (h: string) =>
    cn(
      "relative py-1.5 text-[0.9375rem] transition-colors duration-300 after:absolute after:inset-x-0 after:-bottom-0.5 after:h-0.5 after:origin-left after:bg-copper after:transition-transform after:duration-300 hover:text-white hover:after:scale-x-100",
      lit(h) ? "text-white after:scale-x-100" : "text-warm/80 after:scale-x-0",
    );
  return (
    <header className="sticky top-0 z-30 border-b border-white/10 bg-ink text-warm">
      <div className="mx-auto flex h-16 w-full max-w-[100rem] px-5 sm:px-8 lg:px-12 items-center justify-between gap-6">
        <Logo />
        <nav aria-label="Main" className="hidden items-center gap-7 whitespace-nowrap xl:flex">
          <DropdownMenu.Root>
            <DropdownMenu.Trigger className={cn(link("/products"), "flex items-center gap-1")}>
              Products <ChevronDown size={15} aria-hidden />
            </DropdownMenu.Trigger>
            <DropdownMenu.Portal>
              <DropdownMenu.Content align="start" sideOffset={14} className={cn(panel, "w-[36rem] p-3")}>
                <div className="grid grid-cols-3 gap-2">
                  {divisions.map((d) => (
                    <DropdownMenu.Item key={d.slug} asChild>
                      <Link
                        href={`/products/${d.slug}`}
                        className="cursor-pointer rounded-sm p-1.5 outline-none data-[highlighted]:bg-warm"
                      >
                        <span className="relative block aspect-4/3 overflow-hidden rounded-sm bg-warm-2">
                          {d.image && (
                            <Image src={d.image} alt="" fill sizes="260px" className="object-cover" />
                          )}
                        </span>
                        <span className="mt-2 block text-sm font-medium leading-snug">{d.name}</span>
                      </Link>
                    </DropdownMenu.Item>
                  ))}
                </div>
                <DropdownMenu.Separator className="my-2 h-px bg-line" />
                <DropdownMenu.Item asChild>
                  <Link className={cn(item, "font-medium")} href="/products">
                    See every product
                  </Link>
                </DropdownMenu.Item>
              </DropdownMenu.Content>
            </DropdownMenu.Portal>
          </DropdownMenu.Root>
          {LINKS.map(([h, l]) => (
            <Link key={h} href={h} data-lit={lit(h)} className={link(h)}>
              {l}
            </Link>
          ))}
        </nav>
        <div className="flex items-center gap-1.5">
          <Link
            href="/basket"
            className="relative grid size-11 place-items-center rounded-sm hover:bg-white/8"
            aria-label={`Basket, ${basket} ${basket === 1 ? "item" : "items"}`}
          >
            <ShoppingBag size={20} />
            {basket > 0 && (
              <span className="num absolute right-1 top-1 grid h-4.5 min-w-4.5 place-items-center rounded-full bg-copper px-1 text-xs font-semibold text-ink">
                {basket}
              </span>
            )}
          </Link>
          {user ? (
            <DropdownMenu.Root>
              <DropdownMenu.Trigger className="hidden h-11 items-center gap-2 rounded-sm px-3 text-[0.9375rem] hover:bg-white/8 sm:flex">
                <UserRound size={19} aria-hidden />
                <span className="max-w-32 truncate">{user.name}</span>
              </DropdownMenu.Trigger>
              <DropdownMenu.Portal>
                <DropdownMenu.Content align="end" sideOffset={8} className={panel}>
                  <DropdownMenu.Item asChild>
                    <Link className={item} href="/account">
                      <UserRound size={17} />
                      Your account
                    </Link>
                  </DropdownMenu.Item>
                  {user.admin && (
                    <DropdownMenu.Item asChild>
                      <Link className={item} href="/admin">
                        <LayoutDashboard size={17} />
                        Production console
                      </Link>
                    </DropdownMenu.Item>
                  )}
                  <DropdownMenu.Item className={item} onSelect={logout}>
                    <LogOut size={17} />
                    Log out
                  </DropdownMenu.Item>
                </DropdownMenu.Content>
              </DropdownMenu.Portal>
            </DropdownMenu.Root>
          ) : (
            <div className="hidden items-center gap-2 sm:flex">
              <Link href="/login" className="px-3 py-2 text-[0.9375rem] hover:text-white">
                Log in
              </Link>
              <Link href="/register" className={buttonStyles({ size: "sm" })}>
                Create account
              </Link>
            </div>
          )}
          <button
            type="button"
            className="grid size-11 place-items-center rounded-sm hover:bg-white/8 xl:hidden"
            aria-label="Open menu"
            onClick={() => setOpen(true)}
          >
            <Menu size={22} />
          </button>
        </div>
      </div>
      <Drawer open={open} onOpenChange={setOpen} title="Menu" className="bg-ink text-warm">
        <nav
          aria-label="Mobile"
          className="flex flex-1 flex-col"
          onClick={(e) => {
            if ((e.target as HTMLElement).closest("a,button")) setOpen(false);
          }}
        >
          {[["/products", "All products"], ...divisions.map((d) => [`/products/${d.slug}`, d.name])].map(
            ([h, l], i) => (
              <Link
                key={h}
                href={h}
                className={cn("py-2.5", i ? "pl-4 text-warm/80" : "font-head text-xl font-semibold")}
              >
                {l}
              </Link>
            ),
          )}
          <div className="my-3 h-px bg-white/12" />
          {LINKS.map(([h, l]) => (
            <Link key={h} href={h} className="py-2.5 font-head text-xl font-semibold">
              {l}
            </Link>
          ))}
          <div className="mt-auto grid gap-2 pt-6">
            {user ? (
              <>
                <Link href="/account" className={buttonStyles()}>
                  Your account
                </Link>
                {user.admin && (
                  <Link href="/admin" className={buttonStyles({ variant: "inverse" })}>
                    Production console
                  </Link>
                )}
                <button type="button" onClick={logout} className={buttonStyles({ variant: "inverse" })}>
                  Log out
                </button>
              </>
            ) : (
              <>
                <Link href="/register" className={buttonStyles()}>
                  Create account
                </Link>
                <Link href="/login" className={buttonStyles({ variant: "inverse" })}>
                  Log in
                </Link>
              </>
            )}
          </div>
        </nav>
      </Drawer>
    </header>
  );
}
