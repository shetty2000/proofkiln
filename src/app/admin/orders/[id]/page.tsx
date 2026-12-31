import type { Metadata } from "next";
import Link from "next/link";
import { Action } from "@/components/action";
import { CsvRun, SendProof, StageMove } from "@/components/admin/job-actions";
import { Decisions, Events, StageTrack } from "@/components/order-bits";
import { buttonStyles } from "@/components/ui/button";
import { Badge, Card, CardHead, Notice, PageHead } from "@/components/ui/display";
import { bytes, date, dateTime, label, money, pct } from "@/lib/format";
import { requirePageAdmin } from "@/server/auth";
import { orNotFound } from "@/server/page";
import { getOrder } from "@/server/services/orders";
import { csvProgress, listFiles } from "@/server/services/production";
import { asUser } from "@/server/db";
export const metadata: Metadata = { title: "Job" };
/** One job: artwork, proofs, print files, pricing and history. */
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const u = await requirePageAdmin(`/admin/orders/${id}`);
  const o = await orNotFound(getOrder(u, id));
  const files = await listFiles(u, id);
  /** Formats an amount in the order's currency. */
  const m = (n: number) => money(n, o.currency);
  const csv = Object.fromEntries(
    await Promise.all(
      o.items
        .filter((i) => i.csv_import_id)
        .map(async (i) => [i.id, await csvProgress(i.id, i.csv_import_id!)] as const),
    ),
  );
  const sources = await asUser(u.id, (q) =>
    q<{ vid: string; id: string; original_name: string }>(
      "select v.id as vid, f.id, f.original_name from design_versions v join uploaded_files f on f.id = v.upload_id where v.id in (select jsonb_array_elements_text($1::text::jsonb)::uuid)",
      [JSON.stringify(o.items.map((i) => i.design_version_id))],
    ),
  );
  const open = o.status === "confirmed" && ["order", "artwork", "proof"].includes(o.stage);
  const ready = o.items.every((i) => files.some((f) => f.order_item_id === i.id && f.kind !== "csv_row"));
  return (
    <>
      <PageHead
        title={o.order_no}
        crumbs={[["Orders", "/admin/orders"], [o.order_no]]}
        intro={`${date(o.placed_at)}, ${o.customer_name || o.customer_email}${o.reordered_from_no ? `, a repeat of ${o.reordered_from_no}` : ""}`}
      >
        {(o.status === "completed" || o.status === "cancelled") && (
          <Action
            size="md"
            url={`/api/admin/orders/${o.id}/archive`}
            body={{ archived: !o.archived_at }}
            success={o.archived_at ? "Returned to orders" : "Archived"}
          >
            {o.archived_at ? "Restore from archive" : "Archive"}
          </Action>
        )}
      </PageHead>
      <Card className="mb-8 grid gap-6 p-6 xl:grid-cols-[1fr_auto] xl:items-center">
        <StageTrack stage={o.stage} cancelled={o.status === "cancelled"} />
        <StageMove id={o.id} stage={o.stage} status={o.status} unlocked={o.unlocked} ready={ready} />
      </Card>
      <div className="grid items-start gap-8 xl:grid-cols-[1.9fr_1fr]">
        <div className="grid gap-6">
          {o.items.map((i) => {
            const mine = files.filter((f) => f.order_item_id === i.id);
            const cur = i.proofs[0];
            const ok = cur?.status === "approved";
            const src = sources.find((s) => s.vid === i.design_version_id);
            const main = mine.filter((f) => f.kind !== "csv_row");
            const rows = mine.filter((f) => f.kind === "csv_row");
            return (
              <Card key={i.id}>
                <CardHead title={`${i.line_no}. ${i.product_name}`}>
                  <Badge status={cur?.status ?? "none"} />
                </CardHead>
                <div className="grid gap-5 p-5 sm:grid-cols-[13rem_1fr]">
                  <div>
                    <div className="thumb h-44 bg-warm-2 p-3">
                      <img
                        src={
                          cur
                            ? `/api/proofs/${cur.id}/file`
                            : `/api/designs/versions/${i.design_version_id}/preview`
                        }
                        alt="Artwork"
                        className="max-h-full max-w-full"
                      />
                    </div>
                    {src && (
                      <a
                        className="link mt-2 inline-block text-sm"
                        href={`/api/admin/uploads/${src.id}/source`}
                      >
                        Customer file: {src.original_name}
                      </a>
                    )}
                  </div>
                  <dl className="grid grid-cols-[auto_1fr] gap-x-5 gap-y-1 self-start text-[0.9375rem]">
                    {i.summary.map((s) => (
                      <div key={s.label} className="contents">
                        <dt className="text-mute-ink">{s.label}</dt>
                        <dd className="num">{s.value}</dd>
                      </div>
                    ))}
                    <dt className="text-mute-ink">Print spec</dt>
                    <dd className="num">
                      {i.print_spec.bleed} mm bleed, {i.print_spec.dpi} dpi,{" "}
                      {i.print_spec.output_formats.map((f) => f.toUpperCase()).join(" and ")}
                    </dd>
                    {i.csv_file && (
                      <>
                        <dt className="text-mute-ink">List</dt>
                        <dd>{i.csv_file}</dd>
                      </>
                    )}
                  </dl>
                </div>
                {open && (
                  <div className="border-t border-line p-5">
                    <h3 className="mb-3 text-base">
                      {cur ? "Send a revised proof" : "Check the artwork, then send a proof"}
                    </h3>
                    {cur?.status === "changes_requested" && (
                      <Notice tone="bad" className="mb-4">
                        <span className="font-medium">The customer asked for:</span>{" "}
                        {cur.decisions.at(-1)?.comment}
                      </Notice>
                    )}
                    {ok ? (
                      <p className="text-mute-ink">
                        Proof v{cur.version} is approved. Sending another locks the files again until the
                        customer approves the new one.
                      </p>
                    ) : null}
                    <SendProof
                      key={cur?.id ?? "first"}
                      itemId={i.id}
                      next={i.current_version + 1}
                      csv={!!i.csv_import_id}
                    />
                  </div>
                )}
                <div className="border-t border-line p-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h3 className="text-base">Production files</h3>
                    {ok ? (
                      <Badge status="approved">Unlocked by proof v{cur.version}</Badge>
                    ) : (
                      <Badge status="none">Locked until a proof is approved</Badge>
                    )}
                  </div>
                  {ok &&
                    (i.csv_import_id ? (
                      <CsvRun itemId={i.id} initial={csv[i.id]} />
                    ) : (
                      <div className="mt-4">
                        <Action
                          url={`/api/admin/items/${i.id}/generate`}
                          variant={main.length ? "outline" : "dark"}
                          success="Files generated and checked"
                        >
                          {main.length ? "Generate again" : "Generate print files"}
                        </Action>
                      </div>
                    ))}
                  {main.length > 0 && (
                    <ul className="mt-4 divide-y divide-line border-y border-line">
                      {main.map((f) => (
                        <li key={f.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                          <div className="min-w-0">
                            <p className="break-all font-medium">{f.file_name}</p>
                            <p className="num text-sm text-mute-ink">
                              {f.kind.toUpperCase()}, {bytes(f.size_bytes)}, made {dateTime(f.created_at)},
                              checked. SHA-256 {f.sha256.slice(0, 12)}
                            </p>
                          </div>
                          <a href={`/api/admin/files/${f.id}`} className={buttonStyles({ size: "sm" })}>
                            Download
                          </a>
                        </li>
                      ))}
                    </ul>
                  )}
                  {rows.length > 0 && (
                    <details className="mt-3">
                      <summary className="link inline-block list-none text-sm">
                        Show all {rows.length} row files
                      </summary>
                      <ul className="mt-3 max-h-72 divide-y divide-line overflow-y-auto border-y border-line text-sm">
                        {rows.map((f) => (
                          <li key={f.id} className="flex justify-between gap-3 py-2">
                            <span className="break-all">{f.file_name}</span>
                            <a className="link shrink-0" href={`/api/admin/files/${f.id}`}>
                              Download
                            </a>
                          </li>
                        ))}
                      </ul>
                    </details>
                  )}
                </div>
                {i.proofs.length > 0 && (
                  <div className="border-t border-line">
                    <h3 className="px-5 pt-5 text-base">Proof history</h3>
                    <ul className="divide-y divide-line">
                      {i.proofs.map((p) => (
                        <li key={p.id} className="px-5 py-4">
                          <div className="flex flex-wrap items-center gap-3">
                            <a className="link font-medium" href={`/api/proofs/${p.id}/file?format=pdf`}>
                              Proof v{p.version}
                            </a>
                            <Badge status={p.status} />
                            <span className="num text-sm text-mute-ink">{dateTime(p.created_at)}</span>
                          </div>
                          {p.note && <p className="mt-1.5 text-[0.9375rem]">Note sent: {p.note}</p>}
                          <Decisions items={p.decisions} />
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </Card>
            );
          })}
        </div>
        <div className="grid gap-6">
          <Card>
            <CardHead title="Customer" />
            <div className="p-5 text-[0.9375rem]">
              <Link className="link font-medium" href={`/admin/customers/${o.user_id}`}>
                {o.customer_name || o.customer_email}
              </Link>
              <p>{o.customer_email}</p>
              <address className="mt-3 not-italic text-mute-ink">
                {[
                  o.billing.full_name,
                  o.billing.company,
                  o.billing.line1,
                  o.billing.line2,
                  o.billing.city,
                  o.billing.region,
                  o.billing.postcode,
                  o.billing.country,
                ]
                  .filter(Boolean)
                  .map((l, k) => (
                    <span key={k} className="block">
                      {l}
                    </span>
                  ))}
              </address>
            </div>
          </Card>
          <Card>
            <CardHead title="Amount" />
            <dl className="num space-y-2 p-5">
              {o.items
                .flatMap((i) => i.breakdown.lines.map((l) => ({ ...l, k: i.id + l.label })))
                .map((l) => (
                  <div key={l.k} className="flex justify-between gap-4 text-[0.9375rem]">
                    <dt className="text-mute-ink">{l.label}</dt>
                    <dd>{m(l.amount_minor)}</dd>
                  </div>
                ))}
              <div className="flex justify-between border-t border-line pt-2">
                <dt>
                  {o.tax_label} at {pct(o.tax_rate_bps)}
                </dt>
                <dd>{m(o.tax_minor)}</dd>
              </div>
              <div className="flex justify-between font-head text-xl font-semibold">
                <dt>Total</dt>
                <dd>{m(o.total_minor)}</dd>
              </div>
            </dl>
            <div className="border-t border-line px-5 py-4 text-sm">
              <p className="font-medium">Simulated payments</p>
              {o.payments.length ? (
                o.payments.map((p) => (
                  <p key={p.reference} className="num text-mute-ink">
                    {p.status === "cancelled" ? "Left without paying" : label(p.status)}, {p.reference}
                  </p>
                ))
              ) : (
                <p className="text-mute-ink">None yet</p>
              )}
            </div>
          </Card>
          <Card>
            <CardHead title="History" />
            <Events items={o.events} />
          </Card>
        </div>
      </div>
    </>
  );
}
