"use client";
import Link from "next/link";
import { useRouter } from "@/components/progress";
import { useState } from "react";
import { api, ApiError } from "@/lib/api";
import { useForm } from "../use-form";
import { Button, buttonStyles } from "../ui/button";
import { Notice } from "../ui/display";
import { Field, Input, PasswordInput } from "../ui/field";

/** Heading and introduction shared by the account forms. */
const Shell = ({ title, intro, children }: { title: string; intro: string; children: React.ReactNode }) => (
  <div className="w-full max-w-md">
    <h1 className="text-4xl">{title}</h1>
    <p className="mb-7 mt-2 text-mute-ink">{intro}</p>
    {children}
  </div>
);

/** What to say after an email link, by result. */
const LINK_NOTES = {
  confirmed: "Your email is confirmed. Log in with the password you chose.",
  link: "That email link has expired or was already used. If you were confirming a new account, try logging in: it may already be confirmed.",
  browser:
    "Open the reset link in the same browser where you asked for it, or ask for a new link in this one.",
};
/** Log-in form. */
export function LoginForm({
  next,
  explicitNext,
  admin,
  signedInAs,
  link,
  demo,
}: {
  next: string;
  explicitNext: boolean;
  /** the person was on the way to the production console */
  admin: boolean;
  /** email of a customer who is already logged in */
  signedInAs?: string;
  /** what happened to the email link that led here */
  link?: keyof typeof LINK_NOTES;
  demo: boolean;
}) {
  const f = useForm();
  const router = useRouter();
  /** Logs in and opens the right page for the person's role. */
  const go = async (email: string, password: string) => {
    const r = await api<{ role: string }>("POST", "/api/auth/login", { email, password, admin });
    router.push(!explicitNext && r.role === "admin" ? "/admin" : next);
    router.refresh();
  };
  return (
    <Shell
      title={admin ? "Admin log in" : "Log in"}
      intro={
        admin
          ? "For the print shop's own team: orders, proofs, production and prices."
          : "Your designs, proofs and orders are on your account."
      }
    >
      {admin && signedInAs && (
        <Notice tone="wait" className="mb-5">
          You are logged in as {signedInAs}, which is a customer account. Log in with an administrator account
          to open the console, or{" "}
          <Link href="/account" className="link">
            go to your account
          </Link>
          .
        </Notice>
      )}
      {link && (
        <Notice tone={link === "confirmed" ? "info" : "bad"} className="mb-5">
          {LINK_NOTES[link]}
        </Notice>
      )}
      <form noValidate className="grid gap-5" onSubmit={f.submit((v) => go(v.email, v.password))}>
        <Field label="Email" error={f.fields.email}>
          {(p) => <Input {...p} name="email" type="email" autoComplete="email" />}
        </Field>
        <Field label="Password" error={f.fields.password}>
          {(p) => <PasswordInput {...p} name="password" autoComplete="current-password" />}
        </Field>
        {f.error && <Notice tone="bad">{f.error}</Notice>}
        <Button type="submit" size="lg" busy={f.busy}>
          Log in
        </Button>
      </form>
      <div className="mt-6 flex flex-wrap justify-between gap-3">
        <Link className="link" href="/forgot-password">
          Forgot your password?
        </Link>
        {admin ? (
          <Link className="link" href="/login">
            Customer log in
          </Link>
        ) : (
          <Link className="link" href={`/register${explicitNext ? `?next=${encodeURIComponent(next)}` : ""}`}>
            Create an account
          </Link>
        )}
      </div>
      {demo && (
        <div className="mt-9 rounded-md border border-dashed border-ink/30 p-5">
          <h2 className="text-base">Quick log in</h2>
          <p className="mb-4 mt-1 text-sm text-mute-ink">Available on the local copy only.</p>
          <div className="flex flex-wrap gap-2">
            {!admin && (
              <Button
                variant="outline"
                size="sm"
                disabled={f.busy}
                onClick={() => f.run(() => go("customer@proofkiln.test", "Proofkiln-demo-1"))}
              >
                Log in as customer
              </Button>
            )}
            <Button
              variant="outline"
              size="sm"
              disabled={f.busy}
              onClick={() => f.run(() => go("admin@proofkiln.test", "Proofkiln-admin-1"))}
            >
              Log in as admin
            </Button>
          </div>
        </div>
      )}
    </Shell>
  );
}
/** Create-account form. */
export function RegisterForm({ next }: { next: string }) {
  const f = useForm();
  const router = useRouter();
  /** Email address waiting for confirmation, or null. */
  const [check, setCheck] = useState<string | null>(null);
  if (check)
    return (
      <Shell
        title="Check your email"
        intro={`We sent a confirmation link to ${check}. Open it to finish creating your account.`}
      >
        <Link href="/login" className={buttonStyles({ variant: "outline" })}>
          Back to log in
        </Link>
      </Shell>
    );
  return (
    <Shell title="Create account" intro="Save designs, approve proofs and repeat orders.">
      <form
        noValidate
        className="grid gap-5"
        onSubmit={f.submit(async (v) => {
          const r = await api<{ needsConfirmation: boolean }>("POST", "/api/auth/register", v);
          if (r.needsConfirmation) setCheck(v.email);
          else {
            router.push(next);
            router.refresh();
          }
        })}
      >
        <Field label="Full name" error={f.fields.full_name}>
          {(p) => <Input {...p} name="full_name" autoComplete="name" />}
        </Field>
        <Field label="Company (optional)">
          {(p) => <Input {...p} name="company" autoComplete="organization" />}
        </Field>
        <Field label="Email" error={f.fields.email}>
          {(p) => <Input {...p} name="email" type="email" autoComplete="email" />}
        </Field>
        <Field label="Password" hint="At least 10 characters" error={f.fields.password}>
          {(p) => <PasswordInput {...p} name="password" autoComplete="new-password" />}
        </Field>
        {f.error && <Notice tone="bad">{f.error}</Notice>}
        <Button type="submit" size="lg" busy={f.busy}>
          Create account
        </Button>
      </form>
      <p className="mt-6">
        Already registered?{" "}
        <Link className="link" href={`/login?next=${encodeURIComponent(next)}`}>
          Log in
        </Link>
      </p>
    </Shell>
  );
}
/** Form that requests a reset link. */
export function ForgotPasswordForm({ local }: { local: boolean }) {
  const f = useForm();
  /** True once the message has been accepted. */
  const [sent, setSent] = useState(false);
  if (sent)
    return (
      <Shell
        title="Check your email"
        intro="If that address has an account, a reset link is on its way. It works once and expires in an hour."
      >
        {local && (
          <Notice tone="wait">
            This copy runs locally, so no email was sent. An administrator can open the link under Emails in
            the production console.
          </Notice>
        )}
        <Link href="/login" className={buttonStyles({ variant: "outline", className: "mt-5" })}>
          Back to log in
        </Link>
      </Shell>
    );
  return (
    <Shell title="Reset password" intro="Enter your email and we will send a link to choose a new one.">
      <form
        noValidate
        className="grid gap-5"
        onSubmit={f.submit(async (v) => {
          await api("POST", "/api/auth/forgot", v);
          setSent(true);
        })}
      >
        <Field label="Email" error={f.fields.email}>
          {(p) => <Input {...p} name="email" type="email" autoComplete="email" />}
        </Field>
        {f.error && <Notice tone="bad">{f.error}</Notice>}
        <Button type="submit" size="lg" busy={f.busy}>
          Send reset link
        </Button>
      </form>
    </Shell>
  );
}
/** Form that sets a new password after a reset link. It does not log in, and leaving gives the link up. */
export function ResetPasswordForm({ email }: { email: string }) {
  const f = useForm();
  const router = useRouter();
  /** True once the password has been changed. */
  const [done, setDone] = useState(false);
  /** Gives the reset up. The boxes are emptied first, so the browser has nothing to offer to save. */
  async function cancel() {
    document.querySelectorAll<HTMLInputElement>("input").forEach((i) => (i.value = ""));
    await api("DELETE", "/api/auth/reset").catch(() => {});
    router.push("/login");
  }
  if (done)
    return (
      <Shell
        title="Password changed"
        intro="Every device has been logged out. Log in with your new password to continue."
      >
        <Link href="/login" className={buttonStyles()}>
          Log in
        </Link>
      </Shell>
    );
  return (
    <Shell
      title="Choose a new password"
      intro={`For ${email}. You are not logged in. Nothing changes until you press Change password.`}
    >
      <form
        noValidate
        className="grid gap-5"
        onSubmit={f.submit(async (v) => {
          if (v.password !== v.again)
            throw new ApiError(400, "MISMATCH", "The two passwords do not match", {
              fields: { again: "This does not match the new password" },
            });
          await api("POST", "/api/auth/reset", { password: v.password });
          setDone(true);
        })}
      >
        {/* Tells password managers which account this is */}
        <input type="text" hidden autoComplete="username" value={email} readOnly />
        <Field label="New password" hint="At least 10 characters" error={f.fields.password}>
          {(p) => <PasswordInput {...p} name="password" autoComplete="new-password" />}
        </Field>
        <Field label="Repeat new password" error={f.fields.again}>
          {(p) => <PasswordInput {...p} name="again" autoComplete="new-password" />}
        </Field>
        {f.error && <Notice tone="bad">{f.error}</Notice>}
        <Button type="submit" size="lg" busy={f.busy}>
          Change password
        </Button>
        <Button variant="ghost" onClick={cancel} disabled={f.busy}>
          Cancel, keep my old password
        </Button>
      </form>
    </Shell>
  );
}
