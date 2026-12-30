import { Check } from "lucide-react";
import { dateTime, label } from "@/lib/format";
import { STAGES, type Stage } from "@/lib/types";
import { cn } from "@/lib/utils";
/** The six pipeline stages, in order. */
export function StageTrack({ stage, cancelled }: { stage: Stage; cancelled?: boolean }) {
  const at = STAGES.indexOf(stage);
  return (
    <ol
      aria-label={`Stage: ${label(stage)}`}
      className={cn("grid grid-cols-3 gap-x-2 gap-y-4 sm:grid-cols-6", cancelled && "opacity-45")}
    >
      {STAGES.map((s, i) => {
        const done = i < at || stage === "completed";
        const now = i === at && !done;
        return (
          <li key={s} aria-current={now ? "step" : undefined}>
            <div className={cn("h-1.5 rounded-full", done ? "bg-pine" : now ? "bg-copper" : "bg-ink/12")} />
            <p
              className={cn(
                "mt-2 flex items-center gap-1 text-sm",
                now ? "font-semibold" : done ? "" : "text-mute-ink",
              )}
            >
              {done && <Check size={14} aria-hidden />}
              {label(s)}
            </p>
          </li>
        );
      })}
    </ol>
  );
}
/** Who approved or asked for changes on a proof, and when. */
export function Decisions({
  items,
}: {
  items: { action: string; comment: string; actor_name: string; created_at: string }[];
}) {
  return (
    <>
      {items.map((d) => (
        <p key={d.created_at} className="mt-1.5 text-[0.9375rem]">
          <span className="font-medium">{d.actor_name}</span>{" "}
          {d.action === "approved" ? "approved this version" : "asked for changes"} on{" "}
          {dateTime(d.created_at)}
          {d.comment && <span className="mt-1 block border-l-2 border-copper pl-3">{d.comment}</span>}
        </p>
      ))}
    </>
  );
}
/** History of an order's stage changes. */
export function Events({
  items,
}: {
  items: {
    from_stage: string | null;
    to_stage: string;
    note: string;
    actor_name: string;
    created_at: string;
  }[];
}) {
  return (
    <ol className="divide-y divide-line">
      {items.map((e, i) => (
        <li key={i} className="px-5 py-3">
          <p className="font-medium">
            {label(e.to_stage)}
            {e.note && <span className="font-normal">: {e.note}</span>}
          </p>
          <p className="num text-sm text-mute-ink">
            {dateTime(e.created_at)}, {e.actor_name}
          </p>
        </li>
      ))}
    </ol>
  );
}
