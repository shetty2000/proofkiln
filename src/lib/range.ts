/** Report range from query strings. Defaults to the last 30 days, caps at two years. */
export function readRange(from?: string | null, to?: string | null, today = new Date()) {
  /** Formats a date as 2026-01-31. */
  const iso = (d: Date) => d.toISOString().slice(0, 10);
  /** Returns the text only if it is a real date. */
  const ok = (s?: string | null) =>
    s && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s)) ? s : null;
  let t = ok(to) ?? iso(today);
  let f = ok(from) ?? iso(new Date(Date.parse(t) - 29 * 86400000));
  if (f > t) [f, t] = [t, f];
  const min = iso(new Date(Date.parse(t) - 730 * 86400000));
  return { from: f < min ? min : f, to: t };
}
