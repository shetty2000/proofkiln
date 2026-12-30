/** Formats pence as currency. */
export function money(minor: number, currency: string, locale = "en-GB") {
  return new Intl.NumberFormat(locale, { style: "currency", currency }).format(minor / 100);
}
/** Unit prices can be fractions of a penny. */
export function unitMoney(e4: number, currency: string, locale = "en-GB") {
  const v = e4 / 1_000_000;
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: v < 1 ? 4 : 2,
  }).format(v);
}
/** Formats basis points as a percentage. */
export const pct = (bps: number) => `${bps / 100}%`;
// Fixed zone and locale: server and browser must print the same string or hydration breaks.
export function date(d: string | Date) {
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(d));
}
/** Formats a date with its time. */
export function dateTime(d: string | Date) {
  return (
    new Intl.DateTimeFormat("en-GB", {
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "UTC",
    }).format(new Date(d)) + " UTC"
  );
}
/** Formats a file size. */
export function bytes(n: number) {
  return n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(0)} KB` : `${(n / 1048576).toFixed(1)} MB`;
}
/** Number with the right word, such as "1 order" or "3 orders". */
export const plural = (n: number, one: string, many = one + "s") =>
  `${n.toLocaleString("en")} ${n === 1 ? one : many}`;

/** Readable names for stored statuses. */
export const LABELS: Record<string, string> = {
  quote: "Quote",
  order: "Order",
  artwork: "Artwork",
  proof: "Proof",
  production: "Production",
  completed: "Completed",
  pending_payment: "Awaiting payment",
  confirmed: "Confirmed",
  cancelled: "Cancelled",
  pending_review: "Pending review",
  changes_requested: "Changes requested",
  approved: "Approved",
  superseded: "Superseded",
  none: "No proof yet",
  succeeded: "Paid (test)",
  failed: "Failed (test)",
  unpaid: "Unpaid",
  active: "Active",
  suspended: "Suspended",
  draft: "Draft",
  archived: "Archived",
  logged: "Logged, not sent",
  sent: "Sent",
  uploaded: "Uploaded",
  validated: "Ready",
  processing: "Processing",
  completed_with_errors: "Completed with errors",
  valid: "Valid",
  invalid: "Invalid",
  generated: "Generated",
  pending: "Pending",
};
/** Readable name of a status. */
export const label = (s: string) => LABELS[s] ?? s;
