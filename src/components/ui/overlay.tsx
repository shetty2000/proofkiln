"use client";
import { X } from "lucide-react";
import { AlertDialog, Dialog } from "radix-ui";
import { useState } from "react";
import { cn } from "@/lib/utils";
import { Button, buttonStyles } from "./button";

/** Dark layer behind dialogs. */
const veil = "fixed inset-0 z-40 bg-ink/60";
/** Dialog in the middle of the screen. */
export function Modal({
  open,
  onOpenChange,
  title,
  description,
  children,
  wide,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  title: string;
  description?: string;
  children: React.ReactNode;
  wide?: boolean;
}) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className={veil} />
        <Dialog.Content
          {...(description ? {} : { "aria-describedby": undefined })}
          className={cn(
            "fixed left-1/2 top-1/2 z-50 max-h-[92dvh] w-[calc(100%-1.5rem)] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-md bg-white p-5 shadow-lift sm:p-7",
            wide ? "max-w-3xl" : "max-w-lg",
          )}
        >
          <div className="mb-4 flex items-start justify-between gap-4">
            <div>
              <Dialog.Title className="text-2xl">{title}</Dialog.Title>
              {description && (
                <Dialog.Description className="mt-1 text-mute-ink">{description}</Dialog.Description>
              )}
            </div>
            <Dialog.Close
              className="-mr-2 -mt-1 grid size-10 shrink-0 place-items-center rounded-sm hover:bg-ink/6"
              aria-label="Close"
            >
              <X size={20} />
            </Dialog.Close>
          </div>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
/** Panel that slides in from an edge. */
export function Drawer({
  open,
  onOpenChange,
  title,
  side = "right",
  children,
  className,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  title: string;
  side?: "left" | "right" | "bottom";
  children: React.ReactNode;
  className?: string;
}) {
  const pos = {
    left: "inset-y-0 left-0 w-[min(20rem,88vw)]",
    right: "inset-y-0 right-0 w-[min(24rem,92vw)]",
    bottom: "inset-x-0 bottom-0 max-h-[80dvh] rounded-t-md",
  }[side];
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className={veil} />
        <Dialog.Content
          aria-describedby={undefined}
          className={cn("fixed z-50 flex flex-col overflow-y-auto bg-white p-5 shadow-lift", pos, className)}
        >
          <div className="mb-4 flex items-center justify-between">
            <Dialog.Title className="text-xl">{title}</Dialog.Title>
            <Dialog.Close
              className="-mr-2 grid size-10 place-items-center rounded-sm hover:bg-current/10"
              aria-label="Close"
            >
              <X size={20} />
            </Dialog.Close>
          </div>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
/** Confirmation for anything that cannot be casually undone. Stays open and busy until the action settles. */
export function Confirm({
  trigger,
  title,
  description,
  action,
  onConfirm,
  danger,
}: {
  trigger: React.ReactNode;
  title: string;
  description: string;
  action: string;
  onConfirm: () => Promise<unknown>;
  danger?: boolean;
}) {
  /** Whether the dialog or menu is open. */
  const [open, setOpen] = useState(false);
  /** True while a request is running, so buttons cannot be pressed twice. */
  const [busy, setBusy] = useState(false);
  return (
    <AlertDialog.Root open={open} onOpenChange={(o) => !busy && setOpen(o)}>
      <AlertDialog.Trigger asChild>{trigger}</AlertDialog.Trigger>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className={veil} />
        <AlertDialog.Content className="fixed left-1/2 top-1/2 z-50 w-[calc(100%-1.5rem)] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-md bg-white p-6 shadow-lift">
          <AlertDialog.Title className="text-xl">{title}</AlertDialog.Title>
          <AlertDialog.Description className="mt-2 text-mute-ink">{description}</AlertDialog.Description>
          <div className="mt-6 flex flex-wrap justify-end gap-2">
            <AlertDialog.Cancel className={buttonStyles({ variant: "ghost" })} disabled={busy}>
              Keep as is
            </AlertDialog.Cancel>
            <Button
              variant={danger ? "danger" : "dark"}
              busy={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  await onConfirm();
                } finally {
                  setBusy(false);
                  setOpen(false);
                }
              }}
            >
              {action}
            </Button>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}
