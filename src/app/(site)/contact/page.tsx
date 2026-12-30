import type { Metadata } from "next";
import { ContactForm } from "@/components/site/contact-form";
import { Banner } from "@/components/site/banner";
import { publicSettings } from "@/server/services/catalogue";
export const metadata: Metadata = { title: "Contact" };
/** Contact form. */
export default async function Page() {
  const s = await publicSettings();
  return (
    <>
      <Banner title="Contact" intro="Ask about a product, a large run or an order you have placed." />
      <div className="wrap grid gap-10 py-10 lg:py-14 lg:grid-cols-[1.4fr_1fr]">
        <div>
          <ContactForm />
        </div>
        <aside className="h-fit rounded-md bg-ink p-7 text-warm">
          <h2 className="text-xl">Before you write</h2>
          <ul className="mt-4 space-y-3 text-warm/80">
            <li>For an existing order, include the number that starts with ORD.</li>
            <li>
              To change artwork on a proof, use Request changes on the proof itself. It reaches the studio
              faster.
            </li>
          </ul>
          {s.contact_email && (
            <p className="mt-6 text-warm/80">
              Or email{" "}
              <a
                className="underline decoration-copper underline-offset-4"
                href={`mailto:${s.contact_email}`}
              >
                {s.contact_email}
              </a>
            </p>
          )}
        </aside>
      </div>
    </>
  );
}
