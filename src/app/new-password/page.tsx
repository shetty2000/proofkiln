import type { Metadata } from "next";
import Link from "next/link";
import { ResetPasswordForm } from "@/components/site/auth-forms";
import { Logo } from "@/components/site/logo";
import { buttonStyles } from "@/components/ui/button";
import { ticketFor } from "@/server/auth/reset";
export const metadata: Metadata = {
  title: "Choose a new password",
  robots: { index: false },
  referrer: "no-referrer",
};
/**
 * Choose a new password. Opens only with a ticket from a reset link, and has no menu, because the person
 * is not logged in and there is nothing else to do here.
 */
export default async function Page() {
  const ticket = await ticketFor();
  return (
    <>
      <header className="flex h-16 items-center bg-ink px-5 sm:px-8">
        <Logo />
      </header>
      <main id="main" className="grid place-items-center px-5 py-16 sm:py-24">
        {ticket ? (
          <ResetPasswordForm email={ticket.email} />
        ) : (
          <div className="w-full max-w-md">
            <h1 className="text-4xl">This link no longer works</h1>
            <p className="mb-7 mt-2 text-mute-ink">
              A reset link works once, and for 10 minutes after you open it. Your password has not been
              changed by opening this page.
            </p>
            <div className="flex flex-wrap gap-3">
              <Link href="/forgot-password" className={buttonStyles()}>
                Ask for a new link
              </Link>
              <Link href="/login" className={buttonStyles({ variant: "outline" })}>
                Log in
              </Link>
            </div>
          </div>
        )}
      </main>
    </>
  );
}
