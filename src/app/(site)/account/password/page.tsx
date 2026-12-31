import type { Metadata } from "next";
import { PasswordForm } from "@/components/account/password-form";
import { PageHead } from "@/components/ui/display";
import { requirePageUser } from "@/server/auth";
export const metadata: Metadata = { title: "Change password" };
/** Change the password while logged in. */
export default async function Page() {
  const u = await requirePageUser("/account/password");
  return (
    <>
      <PageHead
        title="Change password"
        crumbs={[["Profile", "/account/profile"], ["Change password"]]}
        intro="Every other device is logged out as soon as you save."
      />
      <PasswordForm email={u.email} />
    </>
  );
}
