import type { Metadata } from "next";
import { ForgotPasswordForm } from "@/components/site/auth-forms";
import { env } from "@/server/env";
import { AuthSplit } from "@/components/site/auth-split";
export const metadata: Metadata = { title: "Reset password" };
/** Asks for an email address to send a password reset link to. */
export default function Page() {
  return (
    <AuthSplit>
      <ForgotPasswordForm local={env().mode === "local"} />
    </AuthSplit>
  );
}
