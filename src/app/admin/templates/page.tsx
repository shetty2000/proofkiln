import type { Metadata } from "next";
import Link from "next/link";
import { buttonStyles } from "@/components/ui/button";
import { Badge, Card, PageHead, Table, Td } from "@/components/ui/display";
import { requirePageAdmin } from "@/server/auth";
import { listAllTemplates } from "@/server/services/catalogue";
export const metadata: Metadata = { title: "Templates" };
/** List of design templates. */
export default async function Page() {
  await requirePageAdmin("/admin/templates");
  const all = await listAllTemplates();
  return (
    <>
      <PageHead
        title="Templates"
        intro="Starting artwork for the studio, with the fitting rules for each piece of text."
      >
        <Link href="/admin/templates/new" className={buttonStyles()}>
          New template
        </Link>
      </PageHead>
      <Card>
        <Table caption="Templates" head={["Template", "Product", "Size", "Placeholders", "Status", ""]}>
          {all.map((t) => (
            <tr key={t.id}>
              <Td>
                <Link className="link font-medium" href={`/admin/templates/${t.id}`}>
                  {t.name}
                </Link>
              </Td>
              <Td>{t.product_name}</Td>
              <Td className="num">
                {t.width_mm} × {t.height_mm} mm
              </Td>
              <Td>{t.placeholders.map((p) => p.label).join(", ")}</Td>
              <Td>
                <Badge status={t.is_active ? "active" : "archived"}>
                  {t.is_active ? "Offered" : "Hidden"}
                </Badge>
              </Td>
              <Td right>
                <Link
                  className={buttonStyles({ size: "sm", variant: "outline" })}
                  href={`/admin/templates/${t.id}`}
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
