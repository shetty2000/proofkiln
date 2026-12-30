"use client";
import { useState } from "react";
import { ApiError, message } from "@/lib/api";
/** Submit state shared by every form: busy flag, field errors from the server, one general error. */
export function useForm() {
  /** True while a request is running, so buttons cannot be pressed twice. */
  const [busy, setBusy] = useState(false);
  /** Error message per field, as sent by the server. */
  const [fields, setFields] = useState<Record<string, string>>({});
  /** Message shown when something goes wrong. */
  const [error, setError] = useState<string | null>(null);
  /** Runs an action and sorts its errors into fields and a general message. */
  async function run(fn: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    setFields({});
    try {
      await fn();
      return true;
    } catch (e) {
      const f = e instanceof ApiError ? e.fields : {};
      setFields(f);
      if (!Object.keys(f).length) setError(message(e));
      else requestAnimationFrame(() => document.querySelector<HTMLElement>("[aria-invalid=true]")?.focus());
      return false;
    } finally {
      setBusy(false);
    }
  }
  /** Returns a submit handler that passes the form's values to an action. */
  const submit =
    (fn: (v: Record<string, string>) => Promise<unknown>) => (e: React.FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      void run(() =>
        fn(Object.fromEntries([...new FormData(e.currentTarget)].map(([k, v]) => [k, String(v)]))),
      );
    };
  return { busy, fields, error, setError, run, submit };
}
