import type { Metadata } from "next";
import Link from "next/link";
import { ProofDecision } from "@/components/account/proof-decision";
import { Decisions } from "@/components/order-bits";
import { buttonStyles } from "@/components/ui/button";
import { Badge, Card, CardHead, Notice, PageHead } from "@/components/ui/display";
import { dateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { requirePageUser } from "@/server/auth";
import { orNotFound } from "@/server/page";
import { getProof } from "@/server/services/proofs";
export const metadata: Metadata = { title: "Review proof" };
/** One proof, where the customer approves it or asks for changes. */
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const u = await requirePageUser(`/account/proofs/${id}`);
  const p = await orNotFound(getProof(u, id));
  return (
    <>
      <PageHead
        title={`Proof v${p.version}`}
        crumbs={[["Proofs", "/account/proofs"], [`${p.order_no} v${p.version}`]]}
        intro={`${p.product_name}, order ${p.order_no}`}
      >
        <a href={`/api/proofs/${p.id}/file?format=pdf`} className={buttonStyles({ variant: "outline" })}>
          Download PDF
        </a>
      </PageHead>
      <div className="grid items-start gap-8 lg:grid-cols-[1.7fr_1fr]">
        <figure className="rounded-md bg-ink-3 p-6 sm:p-12">
          <img
            src={`/api/proofs/${p.id}/file`}
            alt={`Proof version ${p.version} for ${p.product_name}`}
            className="mx-auto max-h-[70dvh] max-w-full"
          />
          <figcaption className="mt-5 text-center text-sm text-warm/80">
            The dashed line is the cut edge. Anything outside it is trimmed off. The repeated stamp is not
            printed.
          </figcaption>
        </figure>
        <div className="grid gap-6">
          <Card className="p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-lg">Your decision</h2>
              <Badge status={p.status} />
            </div>
            {p.note && (
              <p className="mt-4 border-l-2 border-copper pl-3">
                <span className="block text-sm text-mute-ink">Note from the studio</span>
                {p.note}
              </p>
            )}
            {p.csv_import_id && (
              <Notice className="mt-4">
                This shows the first of {p.quantity} personalised pieces. The rest follow the same layout,
                with each name and number fitted to its box.
              </Notice>
            )}
            {p.is_current && p.status === "pending_review" ? (
              <ProofDecision id={p.id} version={p.version} orderId={p.order_id} />
            ) : p.is_current ? (
              <p className="mt-4 text-mute-ink">
                {p.status === "approved"
                  ? "You approved this version. It is what we print."
                  : "We are working on your changes and will send a new version."}
              </p>
            ) : (
              <p className="mt-4 text-mute-ink">
                A newer version replaced this one.{" "}
                <Link className="link" href={`/account/proofs/${p.history[0].id}`}>
                  Open v{p.history[0].version}
                </Link>
              </p>
            )}
          </Card>
          <Card>
            <CardHead title="What we will make" />
            <dl className="grid grid-cols-[auto_1fr] gap-x-5 gap-y-1.5 p-5 text-[0.9375rem]">
              {p.summary.map((s) => (
                <div key={s.label} className="contents">
                  <dt className="text-mute-ink">{s.label}</dt>
                  <dd className="num">{s.value}</dd>
                </div>
              ))}
            </dl>
          </Card>
          <Card>
            <CardHead title="Versions" />
            <ol className="divide-y divide-line">
              {p.history.map((h) => (
                <li key={h.id} className={cn("px-5 py-4", h.id === p.id && "bg-warm/60")}>
                  <div className="flex items-center justify-between gap-3">
                    <Link
                      href={`/account/proofs/${h.id}`}
                      className="link font-medium"
                      aria-current={h.id === p.id ? "page" : undefined}
                    >
                      Version {h.version}
                    </Link>
                    <Badge status={h.status} />
                  </div>
                  <p className="num mt-1 text-sm text-mute-ink">Sent {dateTime(h.created_at)}</p>
                  <Decisions items={h.decisions} />
                </li>
              ))}
            </ol>
          </Card>
        </div>
      </div>
    </>
  );
}
