"use client";
import { FileUp } from "lucide-react";
import { useRef, useState } from "react";
import { message, uploadFile, type UploadedFile } from "@/lib/api";
import { cn } from "@/lib/utils";
import { Notice } from "../ui/display";

/** Drop zone with real progress. `onDone` runs after the server has opened and accepted the file. */
export function UploadBox({
  purpose,
  accept,
  hint,
  onDone,
}: {
  purpose: "artwork" | "image" | "csv";
  accept: string;
  hint: string;
  onDone: (f: UploadedFile) => Promise<void> | void;
}) {
  /** Name and progress of the file being uploaded, or null. */
  const [state, setState] = useState<{ pct: number; name: string } | null>(null);
  /** Message shown when something goes wrong. */
  const [error, setError] = useState<string | null>(null);
  /** Whether a file is being dragged over the box. */
  const [over, setOver] = useState(false);
  /** The hidden file input, cleared after each upload. */
  const input = useRef<HTMLInputElement>(null);
  /** Uploads one file and hands the checked result to the page. */
  async function take(file?: File) {
    if (!file || state) return;
    setError(null);
    setState({ pct: 0, name: file.name });
    try {
      await onDone(await uploadFile(file, purpose, (pct) => setState({ pct, name: file.name })));
    } catch (e) {
      setError(message(e));
    } finally {
      setState(null);
      if (input.current) input.current.value = "";
    }
  }
  return (
    <div>
      <label
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          void take(e.dataTransfer.files[0]);
        }}
        className={cn(
          "flex min-h-40 cursor-pointer flex-col items-center justify-center rounded-md border border-dashed p-6 text-center transition-colors has-focus-visible:outline-2 has-focus-visible:outline-copper",
          over ? "border-copper bg-[#fbf1e4]" : "border-ink/35 hover:border-ink",
        )}
      >
        <input
          ref={input}
          type="file"
          accept={accept}
          className="sr-only"
          disabled={!!state}
          onChange={(e) => take(e.target.files?.[0])}
        />
        {state ? (
          <div role="status" className="w-full max-w-xs">
            <p className="truncate font-medium">{state.name}</p>
            <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-ink/10">
              <div className="h-full bg-copper transition-[width]" style={{ width: `${state.pct}%` }} />
            </div>
            <p className="num mt-2 text-sm text-mute-ink">
              {state.pct < 100 ? `Uploading, ${state.pct}%` : "Checking the file"}
            </p>
          </div>
        ) : (
          <>
            <FileUp className="mb-3 text-copper" aria-hidden />
            <span className="font-medium">Choose a file or drop it here</span>
            <span className="mt-1 max-w-sm text-sm text-mute-ink">{hint}</span>
          </>
        )}
      </label>
      {error && (
        <Notice tone="bad" className="mt-3">
          {error}
        </Notice>
      )}
    </div>
  );
}
