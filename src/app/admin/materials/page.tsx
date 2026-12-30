import type { Metadata } from "next";
import { RecordDialog, type FieldSpec } from "@/components/admin/simple-forms";
import { Badge, Card, PageHead, Table, Td } from "@/components/ui/display";
import { requirePageAdmin } from "@/server/auth";
import { listMaterials } from "@/server/services/admin";
export const metadata: Metadata = { title: "Materials" };
/** Fields shown in the material edit dialog. */
const F: FieldSpec[] = [
  { name: "name", label: "Name" },
  { name: "slug", label: "Short code" },
  { name: "description", label: "Description" },
  { name: "swatch", label: "Colour swatch", type: "color" },
  { name: "is_active", label: "Available", type: "bool" },
];
/** List of materials with add and edit. */
export default async function Page() {
  await requirePageAdmin("/admin/materials");
  const all = await listMaterials();
  return (
    <>
      <PageHead title="Materials" intro="Prices per square metre are set on each product.">
        <RecordDialog
          title="New material"
          url="/api/admin/materials"
          fields={F}
          value={{ name: "", slug: "", description: "", swatch: "#F3F0E9", is_active: true }}
        />
      </PageHead>
      <Card>
        <Table
          caption="Materials"
          head={["Material", "Description", { label: "Products", right: true }, "Status", ""]}
        >
          {all.map(({ id, used_by, ...m }) => (
            <tr key={id}>
              <Td>
                <span className="flex items-center gap-3 font-medium">
                  <span className="size-7 rounded-sm border border-ink/15" style={{ background: m.swatch }} />
                  {m.name}
                </span>
              </Td>
              <Td>{m.description}</Td>
              <Td right>{used_by}</Td>
              <Td>
                <Badge status={m.is_active ? "active" : "archived"}>
                  {m.is_active ? "Available" : "Withdrawn"}
                </Badge>
              </Td>
              <Td right>
                <RecordDialog title={m.name} id={id} url="/api/admin/materials" fields={F} value={m} />
              </Td>
            </tr>
          ))}
        </Table>
      </Card>
    </>
  );
}
