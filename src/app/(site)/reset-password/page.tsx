import type { Metadata } from "next";
import { ResetPasswordForm } from "@/components/site/auth-forms";
import { one, type Search } from "@/server/page";
import { AuthSplit } from "@/components/site/auth-split";
export const metadata: Metadata = { title: "Choose a new password" };
/** Choose a new password after following the emailed link. */
export default async function Page({ searchParams }: { searchParams: Search }) {
  const q = await searchParams;
  return (
    <AuthSplit>
      <ResetPasswordForm token={one(q.token)} />
    </AuthSplit>
  );
}
