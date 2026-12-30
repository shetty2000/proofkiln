"use client";
import { Button } from "@/components/ui/button";
/** Shown when a page fails to load; the visitor can retry. */
export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <main id="main" className="wrap grid min-h-[60vh] place-content-center py-20">
      <h1 className="text-4xl">This page could not load</h1>
      <p className="mb-6 mt-3 max-w-md text-mute-ink">
        Something failed on our side. Your work is safe. Try again, and if it keeps happening, send us a
        message.
      </p>
      <div>
        <Button onClick={reset}>Try again</Button>
      </div>
    </main>
  );
}
