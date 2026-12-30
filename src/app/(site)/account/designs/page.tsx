import type { Metadata } from "next";
import Link from "next/link";
import { Action } from "@/components/action";
import { buttonStyles } from "@/components/ui/button";
import { Badge, Card, Empty, PageHead } from "@/components/ui/display";
import { configToQuery } from "@/lib/config-rules";
import { date } from "@/lib/format";
import { requirePageUser } from "@/server/auth";
import { listDesigns } from "@/server/services/designs";
export const metadata: Metadata = { title: "Designs" };
/** The customer's saved designs, with order, edit, duplicate and remove actions. */
export default async function Page() {
  const u = await requirePageUser("/account/designs");
  const all = await listDesigns(u);
  return (
    <>
      <PageHead
        title="Designs"
        intro="Everything you saved in the studio or uploaded. Order any of them again."
      >
        <Link href="/studio" className={buttonStyles()}>
          New design
        </Link>
      </PageHead>
      {all.length ? (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {all.map((d) => {
            const live = d.product_status === "active";
            return (
              <Card key={d.id} className="flex flex-col overflow-hidden">
                <div className="thumb h-48 bg-warm-2 p-5">
                  <img
                    src={`/api/designs/versions/${d.version_id}/preview`}
                    alt=""
                    className="max-h-full max-w-full"
                  />
                </div>
                <div className="flex flex-1 flex-col p-5">
                  <div className="flex items-start justify-between gap-3">
                    <h2 className="text-lg">{d.name}</h2>
                    {d.approved && <Badge status="approved" />}
                  </div>
                  <p className="num mt-1 flex-1 text-sm text-mute-ink">
                    {d.product_name}, {d.config.width} × {d.config.height} mm.{" "}
                    {d.source === "editor" ? "Studio design" : "Uploaded file"}, version {d.current_version},{" "}
                    {date(d.updated_at)}
                  </p>
                  <div className="mt-4 flex flex-wrap gap-2">
                    {live ? (
                      <Link
                        className={buttonStyles({ size: "sm" })}
                        href={`/product/${d.product_slug}?${configToQuery(d.config)}&design=${d.id}`}
                      >
                        Order
                      </Link>
                    ) : (
                      <span className="text-sm text-mute-ink">Product no longer available</span>
                    )}
                    {live && d.source === "editor" && (
                      <Link
                        className={buttonStyles({ size: "sm", variant: "outline" })}
                        href={`/studio?design=${d.id}`}
                      >
                        Edit
                      </Link>
                    )}
                    {live && (
                      <Action url={`/api/designs/${d.id}/duplicate`} success="Copy created">
                        Duplicate
                      </Action>
                    )}
                    <Action
                      method="DELETE"
                      url={`/api/designs/${d.id}`}
                      variant="ghost"
                      success="Design removed"
                      confirm={{
                        title: `Remove "${d.name}"?`,
                        description: "It leaves this list. Orders and proofs that used it keep their copy.",
                        action: "Remove design",
                        danger: true,
                      }}
                    >
                      Remove
                    </Action>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      ) : (
        <Card>
          <Empty
            title="No designs yet"
            body="Pick a product, edit a template, and save it. It will be here whenever you need it."
            href="/studio"
            action="Open the studio"
          />
        </Card>
      )}
    </>
  );
}
