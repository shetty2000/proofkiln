"use client";
import { useRouter } from "@/components/progress";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { api, message, type UploadedFile } from "@/lib/api";
import { label } from "@/lib/format";
import { STAGES, type Stage } from "@/lib/types";
import type { CsvProgress } from "@/server/services/production";
import { UploadBox } from "../shop/upload-artwork";
import { useForm } from "../use-form";
import { Button } from "../ui/button";
import { Notice } from "../ui/display";
import { Field, Input, Select, Textarea } from "../ui/field";
import { Modal } from "../ui/overlay";

/** The one next step for this job, or the reason it has to wait. */
export function StageMove({
  id,
  stage,
  status,
  unlocked,
  ready,
}: {
  id: string;
  stage: Stage;
  status: string;
  unlocked: boolean;
  ready: boolean;
}) {
  const f = useForm();
  const router = useRouter();
  /** Whether the dialog or menu is open. */
  const [open, setOpen] = useState(false);
  /** Optional note typed by the administrator. */
  const [note, setNote] = useState("");
  if (status === "cancelled" || status === "completed") return null;
  const next = STAGES[STAGES.indexOf(stage) + 1];
  const wait =
    stage === "quote"
      ? "Waiting for the customer to pay"
      : stage === "artwork"
        ? "Send a proof below to continue"
        : stage === "proof" && !unlocked
          ? "Waiting for the customer to approve"
          : stage === "production" && !ready
            ? "Generate every item's files to finish"
            : null;
  if (wait) return <p className="max-w-60 text-mute-ink">{wait}</p>;
  return (
    <>
      <Button onClick={() => setOpen(true)}>Move to {label(next)}</Button>
      <Modal
        open={open}
        onOpenChange={setOpen}
        title={`Move to ${label(next)}`}
        description="The customer is told, and the step is added to the job's history."
      >
        <div className="grid gap-4">
          <Field label="Note (optional)">
            {(p) => <Input {...p} value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} />}
          </Field>
          {f.error && <Notice tone="bad">{f.error}</Notice>}
          <Button
            busy={f.busy}
            onClick={() =>
              f.run(async () => {
                await api("POST", `/api/admin/orders/${id}/stage`, { to: next, note });
                setOpen(false);
                setNote("");
                toast.success(`Moved to ${label(next)}`);
                router.refresh();
              })
            }
          >
            Move to {label(next)}
          </Button>
        </div>
      </Modal>
    </>
  );
}
/** Form that issues the next proof version for an item. */
export function SendProof({ itemId, next, csv }: { itemId: string; next: number; csv: boolean }) {
  const f = useForm();
  const router = useRouter();
  /** Which artwork to proof: as ordered, latest, or a new upload. */
  const [artwork, setArtwork] = useState<"ordered" | "latest" | "upload">("ordered");
  /** Optional note typed by the administrator. */
  const [note, setNote] = useState("");
  /** The revised artwork, once uploaded. */
  const [file, setFile] = useState<UploadedFile | null>(null);
  return (
    <div className="mt-3 grid gap-4">
      {!csv && (
        <Field label="Artwork">
          {(p) => (
            <Select {...p} value={artwork} onChange={(e) => setArtwork(e.target.value as never)}>
              <option value="ordered">As ordered</option>
              <option value="latest">Customer&apos;s latest saved version</option>
              <option value="upload">Upload revised artwork</option>
            </Select>
          )}
        </Field>
      )}
      {artwork === "upload" &&
        (file ? (
          <p className="text-[0.9375rem]">
            <span className="font-medium">{file.name}</span> is ready.{" "}
            <button type="button" className="link" onClick={() => setFile(null)}>
              Replace
            </button>
          </p>
        ) : (
          <UploadBox
            purpose="artwork"
            accept=".pdf,.svg,.png,.ai"
            hint="PDF, SVG, PNG or PDF-compatible AI"
            onDone={(x) => setFile(x)}
          />
        ))}
      <Field label="Note to the customer (optional)">
        {(p) => (
          <Textarea
            {...p}
            rows={2}
            className="min-h-0"
            value={note}
            maxLength={1000}
            onChange={(e) => setNote(e.target.value)}
          />
        )}
      </Field>
      {f.error && <Notice tone="bad">{f.error}</Notice>}
      <div>
        <Button
          busy={f.busy}
          disabled={artwork === "upload" && !file}
          onClick={() =>
            f.run(async () => {
              await api("POST", `/api/admin/items/${itemId}/proof`, {
                artwork,
                note,
                uploadId: artwork === "upload" ? file?.id : undefined,
              });
              toast.success(`Proof v${next} sent`);
              router.refresh();
            })
          }
        >
          Send proof v{next}
        </Button>
      </div>
    </div>
  );
}
/** Drives the row generator one batch at a time and shows real counts. */
export function CsvRun({ itemId, initial }: { itemId: string; initial: CsvProgress }) {
  const router = useRouter();
  /** Latest progress reported by the server. */
  const [p, setP] = useState(initial);
  /** True while a request is running, so buttons cannot be pressed twice. */
  const [busy, setBusy] = useState(false);
  /** Set to true to pause after the current batch. */
  const stop = useRef(false);
  useEffect(
    () => () => {
      stop.current = true;
    },
    [],
  );
  /** Asks for batch after batch until no rows remain or the run is paused. */
  async function run(retryFailed: boolean) {
    setBusy(true);
    stop.current = false;
    try {
      let r = await api<CsvProgress>("POST", `/api/admin/items/${itemId}/csv`, { retryFailed });
      setP(r);
      while (r.remaining > 0 && !stop.current) {
        r = await api<CsvProgress>("POST", `/api/admin/items/${itemId}/csv`, {});
        setP(r);
      }
      if (!r.remaining)
        toast[r.failed || r.status === "failed" ? "warning" : "success"](
          `${r.generated} of ${r.total} rows generated${r.failed ? `, ${r.failed} failed` : ""}`,
        );
    } catch (e) {
      toast.error(message(e));
    }
    setBusy(false);
    router.refresh();
  }
  const usable = p.total - p.invalid;
  const pct = usable ? Math.round((p.generated / usable) * 100) : 0;
  return (
    <div className="mt-4 grid gap-3">
      <div
        role="progressbar"
        aria-label="Rows generated"
        aria-valuenow={pct}
        aria-valuemin={0}
        aria-valuemax={100}
        className="h-2.5 overflow-hidden rounded-full bg-ink/10"
      >
        <div className="h-full bg-pine transition-[width]" style={{ width: `${pct}%` }} />
      </div>
      <p className="num text-[0.9375rem]" aria-live="polite">
        {p.generated} of {usable} rows generated{p.failed ? `, ${p.failed} failed` : ""}
        {p.invalid ? `. ${p.invalid} skipped when the list was checked` : ""}
      </p>
      <div className="flex flex-wrap gap-2">
        {p.remaining > 0 && (
          <Button variant="dark" size="sm" busy={busy} onClick={() => run(false)}>
            {p.generated ? "Continue generating" : "Generate one file per row"}
          </Button>
        )}
        {busy && p.remaining > 0 && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              stop.current = true;
            }}
          >
            Pause
          </Button>
        )}
        {p.failed > 0 && !busy && (
          <Button variant="outline" size="sm" onClick={() => run(true)}>
            Retry failed rows
          </Button>
        )}
      </div>
    </div>
  );
}
