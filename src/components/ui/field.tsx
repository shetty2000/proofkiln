"use client";
import { Eye, EyeOff } from "lucide-react";
import { useId, useState } from "react";
import { cn } from "@/lib/utils";

/** Shared look of inputs, text areas and dropdowns. */
export const controlStyles =
  "h-11 w-full rounded-sm border border-ink/25 bg-white px-3 text-base text-ink transition-colors placeholder:text-mute-ink/70 hover:border-ink/50 focus:border-ink aria-[invalid=true]:border-bad disabled:bg-warm-2 disabled:opacity-70";

/** Text input. */
export function Input({ className, ...p }: React.ComponentProps<"input">) {
  return <input className={cn(controlStyles, className)} {...p} />;
}
/** Password input with a button that shows or hides what was typed. */
export function PasswordInput({ className, ...p }: Omit<React.ComponentProps<"input">, "type">) {
  /** Whether the password can be read on screen. */
  const [shown, setShown] = useState(false);
  return (
    <>
      <Input {...p} type={shown ? "text" : "password"} className={cn("pr-12", className)} />
      <button
        type="button"
        aria-label={shown ? "Hide what you typed" : "Show what you typed"}
        aria-pressed={shown}
        onClick={() => setShown(!shown)}
        className="absolute inset-y-0 right-0 grid w-11 place-items-center text-mute-ink hover:text-ink"
      >
        {shown ? <EyeOff size={18} aria-hidden /> : <Eye size={18} aria-hidden />}
      </button>
    </>
  );
}
/** Multi-line text input. */
export function Textarea({ className, ...p }: React.ComponentProps<"textarea">) {
  return <textarea className={cn(controlStyles, "h-auto min-h-24 py-2.5", className)} {...p} />;
}
/** Dropdown. */
export function Select({ className, ...p }: React.ComponentProps<"select">) {
  return <select className={cn(controlStyles, "select truncate pr-9", className)} {...p} />;
}
/** Label, hint and error of a form field. */
interface FieldProps {
  label: string;
  hint?: string;
  error?: string;
  className?: string;
  suffix?: string;
  children: (p: { id: string; "aria-invalid"?: true; "aria-describedby"?: string }) => React.ReactNode;
}
/** Label, control, hint and error wired together for screen readers. */
export function Field({ label, hint, error, className, suffix, children }: FieldProps) {
  const id = useId();
  const note = error ?? hint;
  return (
    <div className={cn("min-w-0", className)}>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium">
        {label}
      </label>
      <div className="relative">
        {children({
          id,
          ...(error ? { "aria-invalid": true as const } : {}),
          ...(note ? { "aria-describedby": `${id}-n` } : {}),
        })}
        {suffix && (
          <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-mute-ink">
            {suffix}
          </span>
        )}
      </div>
      {note && (
        <p id={`${id}-n`} className={cn("mt-1.5 text-sm", error ? "text-bad" : "text-mute-ink")}>
          {note}
        </p>
      )}
    </div>
  );
}
/** Tick box with its label. */
export function Check({
  label,
  className,
  ...p
}: React.ComponentProps<"input"> & { label: React.ReactNode }) {
  return (
    <label className={cn("flex cursor-pointer items-start gap-2.5 text-sm", className)}>
      <input type="checkbox" className="mt-0.5 size-4.5 shrink-0 accent-ink" {...p} />
      <span>{label}</span>
    </label>
  );
}
