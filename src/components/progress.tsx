"use client";
import { LoaderCircle } from "lucide-react";
import { usePathname, useRouter as useNextRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState, useTransition } from "react";

/** Browser events that switch the loading sign on and off. */
const START = "page-loading-start";
const STOP = "page-loading-stop";

/**
 * The router, with a loading sign. Use it instead of Next's own: the bar at the top of the page runs
 * from the click until the new page, or the refreshed data, is on screen.
 */
export function useRouter() {
  const router = useNextRouter();
  /** True from the call until React has the new page ready. */
  const [waiting, start] = useTransition();
  useEffect(() => {
    if (!waiting) return;
    dispatchEvent(new Event(START));
    return () => void dispatchEvent(new Event(STOP));
  }, [waiting]);
  return useMemo(
    () => ({
      push: (...a: Parameters<typeof router.push>) => start(() => router.push(...a)),
      replace: (...a: Parameters<typeof router.replace>) => start(() => router.replace(...a)),
      refresh: () => start(() => router.refresh()),
    }),
    [router],
  );
}

/** Whether a click on a link opens another page of this site in this tab. */
function opensPage(e: MouseEvent): boolean {
  if (e.defaultPrevented || e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return false;
  const a = (e.target as Element).closest?.("a");
  if (!a || !a.href || (a.target && a.target !== "_self") || a.hasAttribute("download")) return false;
  const to = new URL(a.href);
  return (
    to.origin === location.origin &&
    !to.pathname.startsWith("/api/") &&
    to.pathname + to.search !== location.pathname + location.search
  );
}

/** Bar across the top of the page, and a small sign for longer waits, shown while a page loads. */
export function PageProgress() {
  const path = usePathname();
  const query = useSearchParams().toString();
  /** Address that was open when a link was clicked, or null when no link is loading. */
  const [from, setFrom] = useState<string | null>(null);
  /** How many router calls are waiting. */
  const [calls, setCalls] = useState(0);
  const here = `${path}?${query}`;
  // The link's page has arrived.
  if (from !== null && from !== here) setFrom(null);

  useEffect(() => {
    /** Notes a click on a link. It listens first, before the link itself handles the click. */
    const click = (e: MouseEvent) => {
      if (opensPage(e)) setFrom(here);
    };
    addEventListener("click", click, true);
    return () => removeEventListener("click", click, true);
  }, [here]);
  useEffect(() => {
    /** Adds or removes one waiting call. */
    const more = () => setCalls((n) => n + 1);
    const less = () => setCalls((n) => Math.max(0, n - 1));
    addEventListener(START, more);
    addEventListener(STOP, less);
    return () => {
      removeEventListener(START, more);
      removeEventListener(STOP, less);
    };
  }, []);
  // A page that never arrives, for example because the connection dropped, must not load for ever.
  useEffect(() => {
    if (from === null) return;
    const t = setTimeout(() => setFrom(null), 20_000);
    return () => clearTimeout(t);
  }, [from]);

  if (from === null && !calls) return null;
  return (
    <div role="status" className="pointer-events-none fixed inset-x-0 top-0 z-100" data-testid="page-loading">
      <div className="page-bar h-1 bg-copper" />
      <p className="page-chip absolute right-4 top-20 flex items-center gap-2 rounded-sm bg-ink px-3 py-2 text-sm font-medium text-warm shadow-lift ring-1 ring-white/20">
        <LoaderCircle size={16} className="animate-spin" aria-hidden />
        Loading
      </p>
    </div>
  );
}
