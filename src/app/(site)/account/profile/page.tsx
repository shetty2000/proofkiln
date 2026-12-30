import type { Metadata } from "next";
import { ProfileForm } from "@/components/account/profile-form";
import { PageHead } from "@/components/ui/display";
import { requirePageUser } from "@/server/auth";
export const metadata: Metadata = { title: "Profile" };
/** Contact details and billing address. */
export default async function Page() {
  const u = await requirePageUser("/account/profile");
  return (
    <>
      <PageHead title="Profile and settings" />
      <ProfileForm
        user={{
          email: u.email,
          full_name: u.full_name,
          company: u.company,
          phone: u.phone,
          billing: u.billing,
        }}
      />
    </>
  );
}
