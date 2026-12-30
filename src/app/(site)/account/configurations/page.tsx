import type { Metadata } from "next";
import Link from "next/link";
import { Action } from "@/components/action";
import { buttonStyles } from "@/components/ui/button";
import { Badge, Card, Empty, Notice, PageHead } from "@/components/ui/display";
import { configToQuery } from "@/lib/config-rules";
import { money } from "@/lib/format";
import { requirePageUser } from "@/server/auth";
import { publicSettings } from "@/server/services/catalogue";
import { listConfigurations } from "@/server/services/orders";
export const metadata: Metadata = { title: "Saved configurations" };
/** Saved configurations, re-priced today, with links to order or edit them. */
export default async function Page() {
  const u = await requirePageUser("/account/configurations");
  const [all, s] = await Promise.all([listConfigurations(u), publicSettings()]);
  return (
    <>
      <PageHead
        title="Saved configurations"
        intro="Sizes, materials and quantities you kept, at today's prices."
      />
      {all.length ? (
        <Card>
          <ul className="divide-y divide-line">
            {all.map((c) => (
              <li key={c.id} className="flex flex-wrap items-start justify-between gap-4 p-5">
                <div className="max-w-xl">
                  <h2 className="text-lg">
                    {c.name}{" "}
                    {c.in_basket && (
                      <Badge status="info" className="ml-1">
                        In basket
                      </Badge>
                    )}
                  </h2>
                  <p className="mt-1 text-[0.9375rem] text-mute-ink">
                    {c.product.name}. {c.summary.map((x) => `${x.label}: ${x.value}`).join(", ")}
                  </p>
                  <p className="text-[0.9375rem]">{c.design_name ? `Artwork: ${c.design_name}` : ""}</p>
                  {c.problems[0] && c.design_version_id && (
                    <Notice tone="bad" className="mt-2">
                      {c.problems[0]}
                    </Notice>
                  )}
                </div>
                <div className="flex flex-col items-start gap-3 sm:items-end">
                  {c.price && (
                    <p className="num font-head text-xl font-semibold">
                      {money(c.price.total_minor, s.currency, s.locale)}
                    </p>
                  )}
                  <div className="flex flex-wrap gap-2">
                    {!c.in_basket && !c.problems.length && (
                      <Action
                        method="PATCH"
                        url={`/api/configurations/${c.id}`}
                        body={{ inBasket: true }}
                        variant="primary"
                        success="Added to basket"
                        go="/basket"
                      >
                        Add to basket
                      </Action>
                    )}
                    {c.product.status === "active" && (
                      <Link
                        className={buttonStyles({ size: "sm", variant: "outline" })}
                        href={`/product/${c.product.slug}?${configToQuery(c.config)}${c.design_id ? `&design=${c.design_id}` : ""}`}
                      >
                        {c.design_version_id ? "Open" : "Add artwork"}
                      </Link>
                    )}
                    <Action
                      method="DELETE"
                      url={`/api/configurations/${c.id}`}
                      variant="ghost"
                      success="Configuration deleted"
                      confirm={{
                        title: "Delete this configuration?",
                        description: "Your design stays on your account.",
                        action: "Delete",
                        danger: true,
                      }}
                    >
                      Delete
                    </Action>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      ) : (
        <Card>
          <Empty
            title="Nothing saved yet"
            body="Use Save for later on any product page to keep a configuration here."
            href="/products"
            action="Browse products"
          />
        </Card>
      )}
    </>
  );
}
