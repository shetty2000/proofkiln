"use client";
import Link from "next/link";
import { useRouter } from "@/components/progress";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { useForm } from "../use-form";
import { Button } from "../ui/button";
import { Card, CardHead, Notice } from "../ui/display";
import { Field, Input } from "../ui/field";
/** Billing fields: key, label, browser autofill hint, layout class. */
const ADDR: [string, string, string, string?][] = [
  ["line1", "Street address", "address-line1", "sm:col-span-2"],
  ["line2", "Address line 2", "address-line2", "sm:col-span-2"],
  ["city", "Town or city", "address-level2"],
  ["region", "County or state", "address-level1"],
  ["postcode", "Postcode", "postal-code"],
  ["country", "Country", "country-name"],
];
/** Form for contact details and billing address. */
export function ProfileForm({
  user,
}: {
  user: { email: string; full_name: string; company: string; phone: string; billing: Record<string, string> };
}) {
  const f = useForm();
  const router = useRouter();
  return (
    <form
      noValidate
      className="grid max-w-3xl gap-6"
      onSubmit={f.submit(async ({ full_name, company, phone, ...billing }) => {
        await api("PATCH", "/api/profile", { full_name, company, phone, billing });
        toast.success("Profile saved");
        router.refresh();
      })}
    >
      <Card>
        <CardHead title="Contact" />
        <div className="grid gap-5 p-5 sm:grid-cols-2">
          <Field label="Full name" error={f.fields.full_name}>
            {(p) => <Input {...p} name="full_name" defaultValue={user.full_name} autoComplete="name" />}
          </Field>
          <Field label="Company">
            {(p) => <Input {...p} name="company" defaultValue={user.company} autoComplete="organization" />}
          </Field>
          <Field label="Phone">
            {(p) => <Input {...p} name="phone" defaultValue={user.phone} autoComplete="tel" />}
          </Field>
          <Field label="Email" hint="Contact us to change your login email">
            {(p) => <Input {...p} value={user.email} disabled readOnly />}
          </Field>
        </div>
      </Card>
      <Card>
        <CardHead title="Billing address" />
        <div className="grid gap-5 p-5 sm:grid-cols-2">
          {ADDR.map(([k, l, ac, c]) => (
            <Field key={k} label={l} className={c}>
              {(p) => <Input {...p} name={k} defaultValue={user.billing?.[k] ?? ""} autoComplete={ac} />}
            </Field>
          ))}
        </div>
      </Card>
      {f.error && <Notice tone="bad">{f.error}</Notice>}
      <div className="flex flex-wrap items-center gap-5">
        <Button type="submit" busy={f.busy}>
          Save profile
        </Button>
        <Link className="link" href="/account/password">
          Change password
        </Link>
      </div>
    </form>
  );
}
