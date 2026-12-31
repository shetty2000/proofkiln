"use client";
import { useRouter } from "@/components/progress";
import { useState } from "react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { useForm } from "../use-form";
import { Button } from "../ui/button";
import { Notice } from "../ui/display";
import { Check, Field, Textarea } from "../ui/field";
/** Approve or request-changes controls on a proof. */
export function ProofDecision({ id, version, orderId }: { id: string; version: number; orderId: string }) {
  const f = useForm();
  const router = useRouter();
  /** Which panel is showing: the choice, or the change request. */
  const [mode, setMode] = useState<"choose" | "changes">("choose");
  /** Whether the customer ticked that they checked the artwork. */
  const [read, setRead] = useState(false);
  /** What the customer wants changed. */
  const [comment, setComment] = useState("");
  /** Sends the decision and returns to the order. */
  const send = (action: "approved" | "changes_requested") =>
    f.run(async () => {
      await api("POST", `/api/proofs/${id}/decision`, { action, comment });
      toast.success(
        action === "approved" ? `Proof v${version} approved` : "Your changes were sent to the studio",
      );
      router.push(`/account/orders/${orderId}`);
      router.refresh();
    });
  if (mode === "changes")
    return (
      <div className="mt-4 grid gap-4">
        <Field
          label="What should change?"
          error={f.fields.comment}
          hint="Say where on the artwork and what you want instead"
        >
          {(p) => (
            <Textarea
              {...p}
              autoFocus
              rows={5}
              value={comment}
              maxLength={2000}
              onChange={(e) => setComment(e.target.value)}
            />
          )}
        </Field>
        {f.error && <Notice tone="bad">{f.error}</Notice>}
        <div className="flex gap-2">
          <Button variant="dark" busy={f.busy} onClick={() => send("changes_requested")}>
            Send changes
          </Button>
          <Button variant="ghost" disabled={f.busy} onClick={() => setMode("choose")}>
            Back
          </Button>
        </div>
      </div>
    );
  return (
    <div className="mt-4 grid gap-4">
      <Check
        checked={read}
        onChange={(e) => setRead(e.target.checked)}
        label="I have checked spelling, numbers, layout and size. I understand this is what will be printed."
      />
      {f.error && <Notice tone="bad">{f.error}</Notice>}
      <Button size="lg" busy={f.busy} disabled={!read} onClick={() => send("approved")}>
        Approve v{version}
      </Button>
      <Button variant="outline" disabled={f.busy} onClick={() => setMode("changes")}>
        Request changes
      </Button>
    </div>
  );
}
