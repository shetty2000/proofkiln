import type { Metadata } from "next";
import { ProofCard } from "@/components/account/cards";
import { Card, Empty, PageHead } from "@/components/ui/display";
import { requirePageUser } from "@/server/auth";
import { listProofs } from "@/server/services/proofs";
export const metadata: Metadata = { title: "Proofs" };
/** All proofs, with the ones waiting for a decision first. */
export default async function Page() {
  const u = await requirePageUser("/account/proofs");
  const all = await listProofs(u, "mine");
  const open = all.filter((p) => p.status === "pending_review");
  const rest = all.filter((p) => p.status !== "pending_review");
  if (!all.length)
    return (
      <>
        <PageHead title="Proofs" />
        <Card>
          <Empty
            title="No proofs yet"
            body="After you order, we check the artwork and send a proof here for you to approve."
            href="/account/orders"
            action="See your orders"
          />
        </Card>
      </>
    );
  return (
    <>
      <PageHead title="Proofs" intro="Each order keeps every version, with who decided what and when." />
      {open.length > 0 && (
        <section className="mb-12">
          <h2 className="mb-4 text-2xl">Waiting for you</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {open.map((p) => (
              <ProofCard key={p.id} p={p} />
            ))}
          </div>
        </section>
      )}
      {rest.length > 0 && (
        <section>
          <h2 className="mb-4 text-2xl">Decided</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {rest.map((p) => (
              <ProofCard key={p.id} p={p} />
            ))}
          </div>
        </section>
      )}
    </>
  );
}
