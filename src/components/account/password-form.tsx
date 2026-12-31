"use client";
import Link from "next/link";
import { toast } from "sonner";
import { useRouter } from "@/components/progress";
import { api, ApiError } from "@/lib/api";
import { useForm } from "../use-form";
import { Button } from "../ui/button";
import { Card, Notice } from "../ui/display";
import { Field, PasswordInput } from "../ui/field";

/** Changes the password of a logged-in person, who has to give the current one first. */
export function PasswordForm({ email }: { email: string }) {
  const f = useForm();
  const router = useRouter();
  return (
    <Card className="max-w-lg p-5 sm:p-6">
      <form
        noValidate
        className="grid gap-5"
        onSubmit={f.submit(async ({ current, password, again }) => {
          if (password !== again)
            throw new ApiError(400, "MISMATCH", "The two passwords do not match", {
              fields: { again: "This does not match the new password" },
            });
          await api("POST", "/api/profile/password", { current, password });
          toast.success("Password changed. Other devices are logged out");
          router.push("/account/profile");
          router.refresh();
        })}
      >
        {/* Tells password managers which account this is */}
        <input type="text" hidden autoComplete="username" value={email} readOnly />
        <Field label="Current password" error={f.fields.current}>
          {(p) => <PasswordInput {...p} name="current" autoComplete="current-password" />}
        </Field>
        <Field label="New password" hint="At least 10 characters" error={f.fields.password}>
          {(p) => <PasswordInput {...p} name="password" autoComplete="new-password" />}
        </Field>
        <Field label="Repeat new password" error={f.fields.again}>
          {(p) => <PasswordInput {...p} name="again" autoComplete="new-password" />}
        </Field>
        {f.error && <Notice tone="bad">{f.error}</Notice>}
        <div className="flex flex-wrap items-center gap-5">
          <Button type="submit" busy={f.busy}>
            Change password
          </Button>
          <Link href="/forgot-password" className="link">
            Forgot the current one?
          </Link>
        </div>
      </form>
    </Card>
  );
}
