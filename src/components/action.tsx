"use client";
import { useRouter } from "@/components/progress";
import { useState } from "react";
import { toast } from "sonner";
import { api, message } from "@/lib/api";
import { Button } from "./ui/button";
import { Confirm } from "./ui/overlay";

/** Settings for the button: endpoint, message, and optional confirmation. */
interface Props {
  method?: "POST" | "PATCH" | "DELETE";
  url: string;
  body?: unknown;
  children: React.ReactNode;
  success?: string;
  go?: string;
  variant?: React.ComponentProps<typeof Button>["variant"];
  size?: React.ComponentProps<typeof Button>["size"];
  confirm?: { title: string; description: string; action: string; danger?: boolean };
  disabled?: boolean;
  className?: string;
}
/** A button that calls one endpoint, says what happened, and refreshes the page's data. */
export function Action({
  method = "POST",
  url,
  body,
  children,
  success,
  go,
  variant = "outline",
  size = "sm",
  confirm,
  disabled,
  className,
}: Props) {
  const router = useRouter();
  /** True while a request is running, so buttons cannot be pressed twice. */
  const [busy, setBusy] = useState(false);
  /** Calls the endpoint, reports the result and refreshes the page. */
  async function run() {
    setBusy(true);
    try {
      await api(method, url, body);
      if (success) toast.success(success);
      if (go) router.push(go);
      router.refresh();
    } catch (e) {
      toast.error(message(e));
    }
    setBusy(false);
  }
  const btn = (
    <Button
      variant={variant}
      size={size}
      busy={busy}
      disabled={disabled}
      className={className}
      {...(confirm ? {} : { onClick: run })}
    >
      {children}
    </Button>
  );
  return confirm ? <Confirm trigger={btn} {...confirm} onConfirm={run} /> : btn;
}
