import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { label } from "@/lib/format";
import { cn } from "@/lib/utils";
import { buttonStyles } from "./button";

/** White bordered box. */
export const Card = ({ className, ...p }: React.ComponentProps<"div">) => (
  <div className={cn("rounded-md border border-line bg-white", className)} {...p} />
);
/** Card title row with optional actions. */
export function CardHead({
  title,
  children,
  className,
}: {
  title: string;
  children?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4",
        className,
      )}
    >
      <h2 className="text-lg">{title}</h2>
      {children}
    </div>
  );
}
/** Badge colours by meaning. */
const TONES: Record<string, string> = {
  good: "bg-pine text-white",
  wait: "bg-[#f0dcc4] text-[#5a3407]",
  info: "bg-[#dfe5e8] text-ink",
  bad: "bg-bad-soft text-bad",
  off: "bg-warm-2 text-mute-ink",
};
/** Chooses the badge colour for a status. */
const toneOf = (s: string) =>
  ["approved", "completed", "succeeded", "active", "sent", "generated", "valid"].includes(s)
    ? "good"
    : [
          "pending_review",
          "pending_payment",
          "unpaid",
          "proof",
          "processing",
          "completed_with_errors",
          "logged",
          "draft",
        ].includes(s)
      ? "wait"
      : ["changes_requested", "failed", "suspended", "invalid"].includes(s)
        ? "bad"
        : ["superseded", "cancelled", "archived", "none", "quote"].includes(s)
          ? "off"
          : "info";
/** Small status label. */
export function Badge({
  status,
  children,
  className,
}: {
  status: string;
  children?: React.ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center whitespace-nowrap rounded-sm px-2 py-0.5 text-[0.8125rem] font-medium",
        TONES[toneOf(status)],
        className,
      )}
    >
      {children ?? label(status)}
    </span>
  );
}
/** Grey block shown while content loads. */
export const Skeleton = ({ className }: { className?: string }) => (
  <div aria-hidden className={cn("animate-pulse rounded-sm bg-ink/8", className)} />
);
/** Placeholder for a whole page. */
export function PageSkeleton() {
  return (
    <div role="status" aria-label="Loading" className="space-y-5">
      <Skeleton className="h-10 w-64" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-24" />
        ))}
      </div>
      <Skeleton className="h-72" />
    </div>
  );
}
/** Message shown when a list has nothing in it. */
export function Empty({
  title,
  body,
  href,
  action,
  children,
}: {
  title: string;
  body: string;
  href?: string;
  action?: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="px-6 py-14 text-center">
      <div aria-hidden className="crop mx-auto mb-8 h-12 w-16 border border-dashed border-ink/25" />
      <h3 className="text-xl">{title}</h3>
      <p className="mx-auto mt-2 max-w-md text-mute-ink">{body}</p>
      {href && (
        <Link href={href} className={cn(buttonStyles(), "mt-6")}>
          {action}
        </Link>
      )}
      {children}
    </div>
  );
}
/** Breadcrumb trail. */
export function Crumbs({ items, dark }: { items: [string, string?][]; dark?: boolean }) {
  return (
    <nav aria-label="Breadcrumb" className={cn("text-sm", dark ? "text-mute" : "text-mute-ink")}>
      <ol className="flex flex-wrap gap-x-2">
        {items.map(([l, h], i) => (
          <li key={l} className="flex gap-x-2">
            {i > 0 && <span aria-hidden>/</span>}
            {h ? (
              <Link href={h} className="hover:underline">
                {l}
              </Link>
            ) : (
              <span aria-current="page" className={dark ? "text-warm" : "text-ink"}>
                {l}
              </span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}
/** Page title with introduction, breadcrumb and actions. */
export function PageHead({
  title,
  intro,
  children,
  crumbs,
}: {
  title: string;
  intro?: string;
  children?: React.ReactNode;
  crumbs?: [string, string?][];
}) {
  return (
    <header className="mb-7">
      {crumbs && (
        <div className="mb-3">
          <Crumbs items={crumbs} />
        </div>
      )}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl sm:text-4xl">{title}</h1>
          {intro && <p className="mt-2 max-w-2xl text-mute-ink">{intro}</p>}
        </div>
        {children && <div className="flex flex-wrap gap-2">{children}</div>}
      </div>
    </header>
  );
}
/** One headline figure. */
export function Stat({
  label: l,
  value,
  note,
  href,
}: {
  label: string;
  value: React.ReactNode;
  note?: string;
  href?: string;
}) {
  const body = (
    <>
      <p className="text-sm text-mute-ink">{l}</p>
      <p className="num mt-1 font-head text-2xl sm:text-3xl font-semibold leading-tight">{value}</p>
      {note && <p className="mt-1 text-sm text-mute-ink">{note}</p>}
    </>
  );
  return href ? (
    <Link
      href={href}
      className="block rounded-md border border-line bg-white p-4 transition-colors sm:p-5 hover:border-ink"
    >
      {body}
    </Link>
  ) : (
    <Card className="p-4 sm:p-5">{body}</Card>
  );
}
/** Table that turns into stacked rows on phones and tablets. */
export function Table({
  head,
  children,
  className,
  caption,
}: {
  head: (string | { label: string; right?: boolean })[];
  children: React.ReactNode;
  className?: string;
  caption: string;
}) {
  // Column titles handed to the stylesheet, which prints them beside each value on small screens.
  const titles = Object.fromEntries(
    head.map((h, i) => [`--h${i + 1}`, JSON.stringify(typeof h === "string" ? h : h.label)]),
  );
  return (
    <div className="relative overflow-x-auto">
      <table
        style={titles as React.CSSProperties}
        className={cn("stack w-full text-left text-[0.9375rem] lg:min-w-[640px]", className)}
      >
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="border-b border-line text-sm text-mute-ink">
            {head.map((h, i) => {
              const o = typeof h === "string" ? { label: h, right: false } : h;
              return (
                <th
                  key={i}
                  scope="col"
                  className={cn("px-4 py-3 font-medium first:pl-5 last:pr-5", o.right && "text-right")}
                >
                  {o.label || <span className="sr-only">Actions</span>}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody className="divide-y divide-line">{children}</tbody>
      </table>
    </div>
  );
}
/** Table cell; `right` aligns numbers. */
export const Td = ({ className, right, ...p }: React.ComponentProps<"td"> & { right?: boolean }) => (
  <td
    className={cn("px-4 py-3 align-middle first:pl-5 last:pr-5", right && "num text-right", className)}
    {...p}
  />
);
/** Previous and next page links with the total. */
export function Pager({
  page,
  pages,
  total,
  href,
}: {
  page: number;
  pages: number;
  total: number;
  href: (p: number) => string;
}) {
  if (pages <= 1)
    return <p className="border-t border-line px-5 py-3 text-sm text-mute-ink">{total} in total</p>;
  const b = "grid size-9 place-items-center rounded-sm border border-line hover:border-ink";
  return (
    <nav
      aria-label="Pages"
      className="flex items-center justify-between border-t border-line px-5 py-3 text-sm"
    >
      <span className="num text-mute-ink">
        Page {page} of {pages}, {total} in total
      </span>
      <span className="flex gap-2">
        {page > 1 ? (
          <Link href={href(page - 1)} className={b} aria-label="Previous page">
            <ChevronLeft size={16} />
          </Link>
        ) : (
          <span className={cn(b, "opacity-35")}>
            <ChevronLeft size={16} aria-hidden />
          </span>
        )}
        {page < pages ? (
          <Link href={href(page + 1)} className={b} aria-label="Next page">
            <ChevronRight size={16} />
          </Link>
        ) : (
          <span className={cn(b, "opacity-35")}>
            <ChevronRight size={16} aria-hidden />
          </span>
        )}
      </span>
    </nav>
  );
}
/** Boxed message for information, warnings and errors. */
export function Notice({
  tone = "info",
  children,
  className,
}: {
  tone?: "info" | "bad" | "wait";
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      role={tone === "bad" ? "alert" : undefined}
      className={cn(
        "rounded-sm border px-4 py-3 text-[0.9375rem]",
        tone === "bad"
          ? "border-bad/40 bg-bad-soft text-bad"
          : tone === "wait"
            ? "border-copper/60 bg-[#fbf1e4]"
            : "border-line bg-white",
        className,
      )}
    >
      {children}
    </div>
  );
}
