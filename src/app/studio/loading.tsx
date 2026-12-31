import { LoaderCircle } from "lucide-react";
/** Shown in the studio's own colours while the design and its templates load. */
export default function Loading() {
  return (
    <div role="status" className="flex h-dvh flex-col bg-ink-3 text-warm">
      <div className="h-16 shrink-0 bg-ink" />
      <p className="m-auto flex items-center gap-3 text-lg">
        <LoaderCircle className="animate-spin" aria-hidden />
        Opening the studio
      </p>
    </div>
  );
}
