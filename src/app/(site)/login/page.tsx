import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { LoginForm } from "@/components/site/auth-forms";
import { AuthSplit } from "@/components/site/auth-split";
import { safeNext } from "@/lib/safe-next";
import { currentUser } from "@/server/auth";
import { env } from "@/server/env";
import { one, type Search } from "@/server/page";
export const metadata: Metadata = { title: "Log in" };
/** Log in. People who are already logged in go straight on. */
export default async function Page({ searchParams }: { searchParams: Search }) {
  const q = await searchParams;
  const next = safeNext(one(q.next));
  const toConsole = /^\/admin(?![^/?])/.test(next);
  const user = await currentUser();
  // A customer who opens the console stays here and can log in as an administrator instead.
  if (user && (!toConsole || user.role === "admin")) redirect(next);
  return (
    <AuthSplit>
      <LoginForm
        next={next}
        explicitNext={!!one(q.next)}
        admin={toConsole}
        signedInAs={user?.email}
        badLink={one(q.error) === "link"}
        demo={env().mode === "local"}
      />
    </AuthSplit>
  );
}
