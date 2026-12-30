"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";

/** One row of the entry list and the bib drawn from it. */
export interface BibRow {
  number: string;
  name: string;
  svg: string;
}

/** Shows an entry list beside the bibs made from it. Pointing at either side highlights the pair. */
export function ListToBibs({ rows }: { rows: BibRow[] }) {
  /** the row being pointed at or focused */
  const [on, setOn] = useState(0);
  return (
    <div className="grid items-center gap-7 lg:grid-cols-[1fr_1.9fr] lg:gap-16">
      <table className="num w-full text-left">
        <caption className="sr-only">Example entry list</caption>
        <thead>
          <tr className="border-b border-ink/25 text-sm text-mute-ink">
            <th className="py-2 pl-3 font-medium">Number</th>
            <th className="py-2 font-medium">Name</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr
              key={r.number}
              onPointerEnter={() => setOn(i)}
              className={cn("border-b border-ink/10 transition-colors", on === i && "bg-copper text-ink")}
            >
              <td className="py-2 pl-3 sm:py-3">{r.number}</td>
              <td className="py-2 sm:py-3">{r.name}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <ul className="grid grid-cols-3 gap-2.5 sm:gap-4">
        {rows.map((r, i) => (
          <li key={r.number} onPointerEnter={() => setOn(i)}>
            <img
              src={`data:image/svg+xml;utf8,${encodeURIComponent(r.svg)}`}
              alt={`Bib ${r.number}, ${r.name}`}
              loading="lazy"
              className={cn(
                "w-full transition-[transform,outline-color] duration-300 outline-3 outline-offset-4",
                on === i ? "-translate-y-1.5 outline-copper" : "outline-transparent",
              )}
            />
          </li>
        ))}
      </ul>
    </div>
  );
}
