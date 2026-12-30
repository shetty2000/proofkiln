import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { buttonStyles } from "@/components/ui/button";
import { Badge, Card, PageHead, Table, Td } from "@/components/ui/display";
import { requirePageAdmin } from "@/server/auth";
import { listAllProducts } from "@/server/services/catalogue";
export const metadata: Metadata = { title: "Products" };
/** List of all products, including drafts and archived ones. */
export default async function Page() {
  await requirePageAdmin("/admin/products");
  const all = await listAllProducts();
  return (
    <>
      <PageHead title="Products" intro="One product covers every size and material it can be made in.">
        <Link href="/admin/products/new" className={buttonStyles()}>
          New product
        </Link>
      </PageHead>
      <Card>
        <Table
          caption="Products"
          head={["Product", "Division", "Size range", "Quantity", "CSV", "Status", ""]}
        >
          {all.map((p) => (
            <tr key={p.id}>
              <Td>
                <span className="flex items-center gap-4">
                  <span className="relative h-12 w-16 shrink-0 overflow-hidden rounded-sm bg-warm-2">
                    {p.image_url && (
                      <Image src={p.image_url} alt="" fill sizes="64px" className="object-cover" />
                    )}
                  </span>
                  <span>
                    <Link className="link font-medium" href={`/admin/products/${p.id}`}>
                      {p.name}
                    </Link>
                  </span>
                </span>
              </Td>
              <Td>{p.category_name}</Td>
              <Td className="num sm:whitespace-nowrap">
                {p.min_width_mm} × {p.min_height_mm} to {p.max_width_mm} × {p.max_height_mm} mm
              </Td>
              <Td className="num">
                {p.min_qty.toLocaleString("en")} to {p.max_qty.toLocaleString("en")}
              </Td>
              <Td>{p.supports_csv ? "Yes" : "No"}</Td>
              <Td>
                <Badge status={p.status} />
              </Td>
              <Td right>
                <Link
                  className={buttonStyles({ size: "sm", variant: "outline" })}
                  href={`/admin/products/${p.id}`}
                >
                  Edit
                </Link>
              </Td>
            </tr>
          ))}
        </Table>
      </Card>
    </>
  );
}
