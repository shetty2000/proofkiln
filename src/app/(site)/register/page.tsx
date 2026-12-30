import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { RegisterForm } from "@/components/site/auth-forms";
import { AuthSplit } from "@/components/site/auth-split";
import { safeNext } from "@/lib/safe-next";
import { currentUser } from "@/server/auth";
import { one, type Search } from "@/server/page";
export const metadata: Metadata = { title: "Create account" };
/** Create an account. */
export default async function Page({ searchParams }: { searchParams: Search }) {
  const q = await searchParams;
  const next = safeNext(one(q.next));
  if (await currentUser()) redirect(next);
  return (
    <AuthSplit>
      <RegisterForm next={next} />
    </AuthSplit>
  );
}
