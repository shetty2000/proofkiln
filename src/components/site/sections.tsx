import { Plus } from "lucide-react";
import { cn } from "@/lib/utils";

/** The four ordering steps: title and explanation. */
const STEPS = [
  ["Configure", "Choose a product, type in the size, pick a material and see the price straight away."],
  ["Design", "Build the artwork in the studio from a template, or upload a finished PDF, SVG, AI or PNG."],
  ["Approve", "We send a proof. Ask for changes as often as you need. Printing waits for your yes."],
  ["Track and repeat", "Follow the order through production, then run it again whenever you like."],
];
/** Draws the ordering steps. */
export function Steps({ dark }: { dark?: boolean }) {
  return (
    <ol className="mt-8 grid gap-x-8 gap-y-6 lg:mt-12 sm:grid-cols-2 lg:grid-cols-4">
      {STEPS.map(([t, d], i) => (
        <li key={t} className={cn("border-t-2 pt-4", dark ? "border-copper" : "border-ink")}>
          <span
            className={cn("num font-head text-lg font-medium", dark ? "text-copper-lift" : "text-mute-ink")}
          >
            {i + 1}
          </span>
          <h3 className="mt-1 text-2xl font-medium">{t}</h3>
          <p className={cn("mt-2", dark ? "text-warm/80" : "text-mute-ink")}>{d}</p>
        </li>
      ))}
    </ol>
  );
}
/** Common questions and their answers. */
export const FAQ: [string, string][] = [
  [
    "Do I need design software?",
    "No. Every product has templates you can edit in the browser. If you already have artwork, upload a PDF, SVG, PNG or PDF-compatible AI file instead.",
  ],
  [
    "What is bleed, and do I need to add it?",
    "Bleed is a few millimetres of background past the cut line, so a tiny shift in cutting never leaves a white edge. The studio adds it for you. If you upload finished artwork, include the bleed shown on the product page.",
  ],
  [
    "Can I put a different name or number on each piece?",
    "Yes, on race numbers, boards, passes, plates and tags. Design one, upload a CSV, match its columns to the artwork, and check the rows before you order.",
  ],
  [
    "What happens after I order?",
    "We check the artwork and send a proof. You approve it or ask for changes. Production files are only created after you approve.",
  ],
  [
    "Is my card charged?",
    "No. Checkout runs in test mode. It never asks for card details and takes no money.",
  ],
];
/** Expandable list of common questions. */
export function FaqList() {
  return (
    <div className="divide-y divide-line border-y border-line">
      {FAQ.map(([q, a]) => (
        <details key={q} className="group">
          <summary className="flex list-none items-center justify-between gap-6 py-4.5 font-head text-lg font-semibold">
            {q}
            <Plus
              size={20}
              className="shrink-0 text-copper transition-transform duration-200 group-open:rotate-45"
              aria-hidden
            />
          </summary>
          <p className="max-w-2xl pb-6 text-mute-ink">{a}</p>
        </details>
      ))}
    </div>
  );
}
