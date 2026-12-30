"use client";
import Link from "next/link";
import { useState } from "react";
import { configToQuery, defaultConfig, validateConfig } from "@/lib/config-rules";
import { calculatePrice } from "@/lib/pricing";
import type { Product, ProductConfig, PublicSettings } from "@/lib/types";
import { buttonStyles } from "../ui/button";
import { Field, Select } from "../ui/field";
import { ConfigFields } from "./config-fields";
import { PriceBar, PricePanel } from "./price-panel";
/** Product picker, options and live price. */
export function Calculator({ products, settings }: { products: Product[]; settings: PublicSettings }) {
  /** Chosen product. */
  const [p, setP] = useState(products[0]);
  /** Chosen size, material, quantity and options. */
  const [c, setC] = useState<ProductConfig>(() => defaultConfig(products[0]));
  const errors = validateConfig(p, c);
  const ok = !Object.keys(errors).length;
  return (
    <div className="grid items-start gap-8 lg:grid-cols-[1.4fr_1fr]">
      <div className="rounded-md border border-line bg-white p-5 sm:p-7">
        <Field label="Product" className="mb-7">
          {(f) => (
            <Select
              {...f}
              value={p.id}
              onChange={(e) => {
                const n = products.find((x) => x.id === e.target.value)!;
                setP(n);
                setC(defaultConfig(n));
              }}
            >
              {[...new Set(products.map((x) => x.category_name))].map((g) => (
                <optgroup key={g} label={g}>
                  {products
                    .filter((x) => x.category_name === g)
                    .map((x) => (
                      <option key={x.id} value={x.id}>
                        {x.name}
                      </option>
                    ))}
                </optgroup>
              ))}
            </Select>
          )}
        </Field>
        <ConfigFields key={p.id} product={p} value={c} onChange={setC} errors={errors} />
      </div>
      <PricePanel
        price={ok ? calculatePrice(p, c, settings) : null}
        settings={settings}
        className="lg:sticky lg:top-24"
      >
        <Link href={`/product/${p.slug}?${configToQuery(c)}`} className={buttonStyles({ size: "lg" })}>
          Continue with this
        </Link>
      </PricePanel>
      <PriceBar price={ok ? calculatePrice(p, c, settings) : null} settings={settings} watch="price" />
    </div>
  );
}
