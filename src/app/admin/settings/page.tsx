import type { Metadata } from "next";
import { SettingsForm } from "@/components/admin/simple-forms";
import { Card, CardHead, PageHead } from "@/components/ui/display";
import { requirePageAdmin } from "@/server/auth";
import { env } from "@/server/env";
import { allSettings } from "@/server/services/catalogue";
export const metadata: Metadata = { title: "Settings" };
/** Business settings and the state of connected services. */
export default async function Page() {
  await requirePageAdmin("/admin/settings");
  const s = await allSettings();
  const e = env();
  const sb = e.mode === "supabase";
  return (
    <>
      <PageHead title="Settings" />
      <Card className="mb-6 max-w-4xl">
        <CardHead title="Connected services" />
        <dl className="grid gap-3 p-5 sm:grid-cols-[auto_1fr] sm:gap-x-8">
          {[
            [
              "Database, login and files",
              sb
                ? "Supabase"
                : "Local database on this computer. Follow docs/SETUP_GUIDE.md to connect Supabase",
            ],
            [
              "Email",
              e.EMAIL_PROVIDER === "resend"
                ? "Sent through Resend"
                : "Not sent. Messages are logged under Emails",
            ],
            ["Payments", "Simulated. No provider is connected"],
            ["Accounting", "Xero-ready CSV export only. No live connection"],
          ].map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="font-medium">{k}</dt>
              <dd className="text-mute-ink">{v}</dd>
            </div>
          ))}
        </dl>
      </Card>
      <SettingsForm key={JSON.stringify(s)} value={s} />
    </>
  );
}
