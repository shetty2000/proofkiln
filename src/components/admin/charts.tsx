"use client";
import { useState } from "react";
import { cn } from "@/lib/utils";

/** Ranked single-series bars with the value written on each row, so no axis or legend is needed. */
export function Bars({
  rows,
  unit,
}: {
  rows: { label: string; value: number; text: string; note?: string }[];
  unit: string;
}) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <dl className="grid gap-4" aria-label={unit}>
      {rows.map((r) => (
        <div key={r.label} title={`${r.label}: ${r.text}${r.note ? `, ${r.note}` : ""}`}>
          <div className="flex justify-between gap-4 text-[0.9375rem]">
            <dt>{r.label}</dt>
            <dd className="num font-medium">
              {r.text}
              {r.note && <span className="ml-2 font-normal text-mute-ink">{r.note}</span>}
            </dd>
          </div>
          <div className="mt-1.5 h-2.5">
            <div
              className="h-full rounded-r-[4px] bg-pine"
              style={{ width: r.value ? `max(4px, ${(r.value / max) * 100}%)` : 0 }}
            />
          </div>
        </div>
      ))}
    </dl>
  );
}
/** Daily columns with a hover and keyboard readout, plus the same numbers as a table. */
export function Daily({
  days,
  format,
  title,
}: {
  days: { day: string; value: number; note: string }[];
  format: (string | null)[];
  title: string;
}) {
  /** Index of the day under the pointer. */
  const [at, setAt] = useState<number | null>(null);
  const max = Math.max(1, ...days.map((d) => d.value));
  const W = 720;
  const H = 200;
  const step = W / days.length;
  const bw = Math.max(1, Math.min(24, step - 2));
  const on = at === null ? null : days[at];
  /** Formats a date as "3 Dec". */
  const nice = (s: string) =>
    new Date(s + "T00:00:00Z").toLocaleDateString("en-GB", {
      day: "numeric",
      month: "short",
      timeZone: "UTC",
    });
  const peak = days.findIndex((d) => d.value === max);
  return (
    <figure>
      <figcaption className="mb-3 flex min-h-6 justify-between gap-4 text-sm">
        <span className="text-mute-ink">{title}</span>
        <span className="num font-medium" aria-live="polite">
          {on
            ? `${nice(on.day)}: ${format[at!]}, ${on.note}`
            : peak >= 0 && days[peak].value
              ? `Highest ${format[peak]} on ${nice(days[peak].day)}`
              : "Nothing in this period"}
        </span>
      </figcaption>
      <svg
        viewBox={`0 0 ${W} ${H + 1}`}
        className="w-full"
        role="img"
        aria-label={`${title}, ${days.length} days. Figures are in the table below.`}
        onPointerLeave={() => setAt(null)}
      >
        {[0.5, 1].map((g) => (
          <line
            key={g}
            x1="0"
            x2={W}
            y1={H - H * g * 0.94}
            y2={H - H * g * 0.94}
            stroke="#d8d2c4"
            strokeWidth="1"
          />
        ))}
        <line x1="0" x2={W} y1={H} y2={H} stroke="#56606a" strokeWidth="1" />
        {days.map((d, i) => {
          const h = (d.value / max) * H * 0.94;
          const x = i * step + (step - bw) / 2;
          const r = Math.min(4, bw / 2, h);
          return (
            <g key={d.day} onPointerEnter={() => setAt(i)}>
              <rect x={i * step} y="0" width={step} height={H} fill="transparent" />
              {h > 0 && (
                <path
                  d={`M${x} ${H}V${H - h + r}q0 ${-r} ${r} ${-r}h${bw - 2 * r}q${r} 0 ${r} ${r}V${H}Z`}
                  fill={at === i ? "#101820" : "#244a40"}
                />
              )}
            </g>
          );
        })}
      </svg>
      <div aria-hidden className="num mt-1.5 flex justify-between text-sm text-mute-ink">
        {[0, Math.floor((days.length - 1) / 2), days.length - 1]
          .filter((v, i, a) => a.indexOf(v) === i)
          .map((i) => (
            <span key={i}>{nice(days[i].day)}</span>
          ))}
      </div>
      <details className="mt-2 text-sm">
        <summary className="link inline-block list-none">Show as a table</summary>
        <div className="mt-3 max-h-64 overflow-y-auto">
          <table className="num w-full text-left">
            <thead>
              <tr className="text-mute-ink">
                <th className="py-1 font-medium">Day</th>
                <th className="py-1 text-right font-medium">Value</th>
                <th className="py-1 text-right font-medium">Orders</th>
              </tr>
            </thead>
            <tbody>
              {days.map((d, i) => (
                <tr key={d.day} className={cn("border-t border-line", !d.value && "text-mute-ink")}>
                  <td className="py-1">{nice(d.day)}</td>
                  <td className="text-right">{format[i]}</td>
                  <td className="text-right">{d.note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}
