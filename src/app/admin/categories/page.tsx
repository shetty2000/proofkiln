import type { Metadata } from "next";
import { RecordDialog, type FieldSpec } from "@/components/admin/simple-forms";
import { Badge, Card, PageHead, Table, Td } from "@/components/ui/display";
import { requirePageAdmin } from "@/server/auth";
import { listCategoriesAdmin } from "@/server/services/admin";
export const metadata: Metadata = { title: "Divisions" };
/** Fields shown in the division edit dialog. */
const F: FieldSpec[] = [
  { name: "name", label: "Name" },
  { name: "slug", label: "Web address" },
  { name: "file_token", label: "Name used in print files", hint: "Letters and numbers, such as Labels" },
  { name: "tagline", label: "Tagline" },
  { name: "description", label: "Description", type: "area" },
  { name: "image_url", label: "Picture", type: "picture" },
  { name: "sort_order", label: "Position", type: "number" },
  { name: "is_active", label: "Show on the site", type: "bool" },
];
/** List of divisions with add and edit. */
export default async function Page() {
  await requirePageAdmin("/admin/categories");
  const all = await listCategoriesAdmin();
  return (
    <>
      <PageHead
        title="Divisions"
        intro="Add a seventh here and it appears across the site, with no code change."
      >
        <RecordDialog
          title="New division"
          url="/api/admin/categories"
          fields={F}
          value={{
            name: "",
            slug: "",
            file_token: "",
            tagline: "",
            description: "",
            image_url: "",
            sort_order: all.length,
            is_active: true,
          }}
        />
      </PageHead>
      <Card>
        <Table
          caption="Divisions"
          head={["Division", "Tagline", "File name", { label: "Products", right: true }, "Status", ""]}
        >
          {all.map(({ products, id, ...c }) => (
            <tr key={id}>
              <Td className="font-medium">{c.name}</Td>
              <Td>{c.tagline}</Td>
              <Td>{c.file_token}</Td>
              <Td right>{products}</Td>
              <Td>
                <Badge status={c.is_active ? "active" : "archived"}>{c.is_active ? "Shown" : "Hidden"}</Badge>
              </Td>
              <Td right>
                <RecordDialog title={c.name} id={id} url="/api/admin/categories" fields={F} value={c} />
              </Td>
            </tr>
          ))}
        </Table>
      </Card>
    </>
  );
}
