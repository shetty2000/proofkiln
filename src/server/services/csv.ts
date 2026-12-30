import "server-only";
import { parse } from "csv-parse/sync";
import { layoutText, missingGlyphs } from "@/lib/artwork/text";
import type { ArtworkDoc, TextElement } from "@/lib/artwork/types";
import { printSpec } from "@/lib/config-rules";
import type { ProductConfig } from "@/lib/types";
import type { SessionUser } from "../auth";
import { asService, asUser } from "../db";
import { badRequest, notFound, unprocessable } from "../http/errors";
import { storage } from "../storage";
import { getProductById, publicSettings } from "./catalogue";
import { previewWidth } from "./designs";
import { loadFonts, renderPng, uploadsById } from "./render";
import { getUpload } from "./uploads";

/** An uploaded list and its progress. */
export interface CsvImport {
  id: string;
  user_id: string;
  file_name: string;
  design_version_id: string;
  columns: string[];
  mapping: Record<string, string>;
  status: string;
  total_rows: number;
  valid_rows: number;
  invalid_rows: number;
  warning_rows: number;
  created_at: string;
}
/** One row of a list. */
export interface CsvRecord {
  id: string;
  row_no: number;
  data: Record<string, string>;
  status: string;
  errors: string[];
  warnings: string[];
}
/** Which column fills each placeholder. */
export type Mapping = Record<string, string>; // placeholder key → column

/** The placeholders in a design. */
export const placeholdersOf = (doc: ArtworkDoc) =>
  doc.elements.filter(
    (e): e is TextElement & { placeholder: string } => e.type === "text" && !!e.placeholder && !e.decor,
  );

/** Parses untrusted CSV. Cells are only ever treated as text to draw. */
export function parseCsv(
  text: string,
  maxRows: number,
): { columns: string[]; rows: Record<string, string>[] } {
  const body = text.replace(/^\uFEFF/, "");
  const first = body.split(/\r?\n/, 1)[0] ?? "";
  const delimiter = [",", ";", "\t"]
    .map((d) => [d, first.split(d).length] as const)
    .sort((a, b) => b[1] - a[1])[0][0];
  let records: string[][];
  try {
    records = parse(body, {
      delimiter,
      skip_empty_lines: true,
      relax_column_count: true,
      trim: true,
      max_record_size: 20_000,
      to_line: maxRows * 4 + 10,
    }) as string[][];
  } catch (e) {
    throw unprocessable(
      `This CSV could not be read: ${(e as Error).message.split(".")[0]}`,
      undefined,
      "CSV_INVALID",
    );
  }
  const header = records.shift();
  if (!header?.length || header.every((h) => !h))
    throw unprocessable("The first row must contain column names", undefined, "CSV_NO_HEADER");
  if (header.length > 50)
    throw unprocessable("This file has more than 50 columns", undefined, "CSV_TOO_WIDE");
  const columns = header.map((h, i) => h.slice(0, 80) || `Column ${i + 1}`);
  const lower = columns.map((x) => x.toLowerCase());
  const dup = columns.find((x, i) => lower.indexOf(x.toLowerCase()) !== i);
  if (dup)
    throw unprocessable(
      `Two columns are both called "${dup}". Rename one`,
      undefined,
      "CSV_DUPLICATE_COLUMN",
    );
  if (!records.length) throw unprocessable("The file has column names but no rows", undefined, "CSV_EMPTY");
  if (records.length > maxRows)
    throw unprocessable(
      `This file has ${records.length} rows. The limit is ${maxRows}. Split it into smaller files`,
      undefined,
      "CSV_TOO_MANY_ROWS",
    );
  return { columns, rows: records.map((r) => Object.fromEntries(columns.map((k, i) => [k, r[i] ?? ""]))) };
}

/** Simplifies a name so "Race No." and "raceno" match. */
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
/** Guesses which column belongs to each placeholder. */
export function suggestMapping(
  placeholders: { placeholder: string; label?: string }[],
  columns: string[],
): Mapping {
  const out: Mapping = {};
  const used = new Set<string>();
  const alias: Record<string, string[]> = {
    number: ["bib", "no", "num", "racenumber", "bibnumber", "plate"],
    name: ["runner", "rider", "fullname", "athlete", "firstname", "participant"],
  };
  for (const p of placeholders) {
    const want = [p.placeholder, p.label ?? "", ...(alias[p.placeholder] ?? [])].map(norm).filter(Boolean);
    const hit =
      columns.find((c) => !used.has(c) && want.includes(norm(c))) ??
      columns.find(
        (c) =>
          !used.has(c) &&
          norm(c).length > 2 &&
          want.some((w) => w.length > 2 && (norm(c).includes(w) || w.includes(norm(c)))),
      );
    if (hit) {
      out[p.placeholder] = hit;
      used.add(hit);
    }
  }
  return out;
}
/** Puts one row's values into the design. */
export function applyRow(doc: ArtworkDoc, mapping: Mapping, data: Record<string, string>): ArtworkDoc {
  return {
    ...doc,
    elements: doc.elements.map((e) =>
      e.type === "text" && e.placeholder && mapping[e.placeholder]
        ? { ...e, text: data[mapping[e.placeholder]] ?? "" }
        : e,
    ),
  };
}

/** Problems found in one row. */
export interface RowCheck {
  errors: string[];
  warnings: string[];
}
/** Checks every row against the fitting rules and looks for repeats. */
export async function checkRows(
  doc: ArtworkDoc,
  mapping: Mapping,
  rows: Record<string, string>[],
): Promise<RowCheck[]> {
  const fonts = await loadFonts();
  const ph = placeholdersOf(doc).filter((p) => mapping[p.placeholder]);
  const seen = new Map<string, number>();
  const numbers = new Map<string, number>();
  const numberCol = mapping.number;
  return rows.map((data, i) => {
    const errors: string[] = [];
    const warnings: string[] = [];
    for (const p of ph) {
      const v = data[mapping[p.placeholder]] ?? "";
      const label = p.label ?? p.placeholder;
      const font = fonts(p.fontId);
      if (!v) {
        (p.required ? errors : warnings).push(`${label} is missing`);
        continue;
      }
      if (/[\u0000-\u0008\u000b-\u001f\u007f\ufffd]/.test(v)) {
        errors.push(`${label} contains unreadable characters. Save the file as CSV UTF-8`);
        continue;
      }
      if (v.length > 200) {
        errors.push(`${label} is longer than 200 characters`);
        continue;
      }
      if (!font) {
        errors.push(`${label} uses a missing font`);
        continue;
      }
      const gone = missingGlyphs(font, v);
      if (gone.length) {
        errors.push(`${label}: the font has no character for ${gone.join(" ")}`);
        continue;
      }
      const l = layoutText(font, { ...p, text: v });
      if (l.overflow) errors.push(`${label} "${v.slice(0, 40)}" is too long to fit`);
      else if (p.fit && l.sizePt < p.fit.maxPt * 0.5) warnings.push(`${label} was shrunk to ${l.sizePt} pt`);
    }
    const key = JSON.stringify(ph.map((p) => data[mapping[p.placeholder]] ?? ""));
    if (seen.has(key)) warnings.push(`Same as row ${seen.get(key)}`);
    else seen.set(key, i + 1);
    const no = numberCol && data[numberCol];
    if (no) {
      if (numbers.has(no) && !warnings.some((w) => w.startsWith("Same as")))
        warnings.push(`Number ${no} is also on row ${numbers.get(no)}`);
      else if (!numbers.has(no)) numbers.set(no, i + 1);
    }
    return { errors, warnings };
  });
}

/** Reads an uploaded list and stores its rows. */
export async function createImport(
  u: SessionUser,
  i: { uploadId: string; designVersionId: string },
): Promise<CsvImport> {
  const up = await getUpload(u, i.uploadId);
  if (up.user_id !== u.id || up.purpose !== "csv" || up.status !== "ready")
    throw badRequest("Upload a CSV file first");
  const doc = await versionDoc(u, i.designVersionId);
  const ph = placeholdersOf(doc);
  if (!ph.length)
    throw unprocessable(
      "This design has no placeholders to fill. Start from a template that has them",
      undefined,
      "NO_PLACEHOLDERS",
    );
  const { columns, rows } = parseCsv(
    (await storage().get("artwork", up.path)).toString("utf8"),
    (await publicSettings()).max_csv_rows,
  );
  const mapping = suggestMapping(ph, columns);
  const id = await asService(async (q) => {
    const [r] = await q<{ id: string }>(
      "insert into csv_imports (user_id, upload_id, design_version_id, file_name, columns, mapping, total_rows) values ($1,$2,$3,$4,$5::text::jsonb,$6::text::jsonb,$7) returning id",
      [
        u.id,
        up.id,
        i.designVersionId,
        up.original_name,
        JSON.stringify(columns),
        JSON.stringify(mapping),
        rows.length,
      ],
    );
    await q(
      "insert into csv_records (import_id, row_no, data) select $1, (x->>'n')::int, x->'d' from jsonb_array_elements($2::text::jsonb) x",
      [r.id, JSON.stringify(rows.map((d, n) => ({ n: n + 1, d })))],
    );
    return r.id;
  });
  return getImport(u, id);
}
/** Loads the design a list belongs to. */
async function versionDoc(u: SessionUser, versionId: string): Promise<ArtworkDoc> {
  const [v] = await asUser(u.id, (q) =>
    q<{ doc: ArtworkDoc | null }>("select doc from design_versions where id = $1", [versionId]),
  );
  if (!v) throw notFound("Design");
  if (!v.doc)
    throw unprocessable(
      "CSV merge needs a design made in the studio. Uploaded artwork has no placeholders",
      undefined,
      "NO_PLACEHOLDERS",
    );
  return v.doc;
}
/** Columns loaded for a list. */
const COLS =
  "id, user_id, file_name, design_version_id, columns, mapping, status, total_rows, valid_rows, invalid_rows, warning_rows, created_at";
/** One list, if the viewer may see it. */
export async function getImport(u: SessionUser, id: string): Promise<CsvImport> {
  const [r] = await asUser(u.id, (q) => q<CsvImport>(`select ${COLS} from csv_imports where id = $1`, [id]));
  if (!r) throw notFound("CSV import");
  return r;
}
/** Rows of a list, optionally only those with problems. */
export const listRecords = (
  u: SessionUser,
  id: string,
  o: { status?: string; limit?: number; offset?: number } = {},
) =>
  asUser(u.id, (q) =>
    q<CsvRecord>(
      "select id, row_no, data, status, errors, warnings from csv_records where import_id = $1 and ($2::text is null or status = $2 or ($2 = 'issues' and (jsonb_array_length(errors) > 0 or jsonb_array_length(warnings) > 0))) order by row_no limit $3 offset $4",
      [id, o.status ?? null, o.limit ?? 50, o.offset ?? 0],
    ),
  );

/** Stores the column mapping and checks every row against the placeholders' fitting rules. */
export async function setMapping(u: SessionUser, id: string, mapping: Mapping): Promise<CsvImport> {
  const imp = await getImport(u, id);
  if (imp.user_id !== u.id) throw notFound("CSV import");
  const [used] = await asService((q) =>
    q("select 1 from order_items where csv_import_id = $1 limit 1", [id]),
  );
  if (used) throw badRequest("This list is already part of an order. Upload it again to make changes");
  const doc = await versionDoc(u, imp.design_version_id);
  const keys = new Set(placeholdersOf(doc).map((p) => p.placeholder));
  for (const [k, c] of Object.entries(mapping)) {
    if (!keys.has(k)) throw badRequest(`The design has no "${k}" placeholder`);
    if (!imp.columns.includes(c)) throw badRequest(`The file has no "${c}" column`);
  }
  if (!Object.keys(mapping).length) throw badRequest("Match at least one placeholder to a column");
  const recs = await asService((q) =>
    q<{ id: string; data: Record<string, string> }>(
      "select id, data from csv_records where import_id = $1 order by row_no",
      [id],
    ),
  );
  const checks = await checkRows(
    doc,
    mapping,
    recs.map((r) => r.data),
  );
  const bad = checks.filter((c) => c.errors.length).length;
  await asService(async (q) => {
    await q(
      `update csv_records r set errors = x.v->'e', warnings = x.v->'w', status = case when jsonb_array_length(x.v->'e') > 0 then 'invalid' else 'valid' end
             from jsonb_array_elements($1::text::jsonb) as x(v) where r.id = (x.v->>'i')::uuid`,
      [JSON.stringify(recs.map((r, i) => ({ i: r.id, e: checks[i].errors, w: checks[i].warnings })))],
    );
    await q(
      "update csv_imports set mapping = $2::text::jsonb, status = 'validated', valid_rows = $3, invalid_rows = $4, warning_rows = $5 where id = $1",
      [
        id,
        JSON.stringify(mapping),
        recs.length - bad,
        bad,
        checks.filter((c) => !c.errors.length && c.warnings.length).length,
      ],
    );
  });
  return getImport(u, id);
}
/** Draws the design with one row's values. */
export async function previewRow(u: SessionUser, id: string, rowNo: number): Promise<Buffer> {
  const imp = await getImport(u, id);
  const doc = await versionDoc(u, imp.design_version_id);
  const [r] = await asUser(u.id, (q) =>
    q<{ data: Record<string, string>; config: ProductConfig; product_id: string }>(
      "select r.data, d.config, d.product_id from csv_records r join csv_imports c on c.id = r.import_id join design_versions v on v.id = c.design_version_id join customer_designs d on d.id = v.design_id where r.import_id = $1 and r.row_no = $2",
      [id, rowNo],
    ),
  );
  if (!r) throw notFound("Row");
  const row = applyRow(doc, imp.mapping, r.data);
  const spec = {
    ...printSpec(await getProductById(r.product_id), r.config),
    width: doc.width,
    height: doc.height,
  };
  const images = await uploadsById(row.elements.flatMap((e) => (e.type === "image" ? [e.fileId] : [])));
  return renderPng({ kind: "doc", doc: row, images }, spec, {
    widthPx: Math.round(previewWidth(spec) * 0.6),
    trimmed: true,
  });
}
/** Quotes a cell and defuses spreadsheet formulas, because these files get opened in Excel. */
export const csvCell = (v: unknown) => {
  const s = v == null ? "" : String(v);
  const t = /^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s) ? `'${s}` : s;
  return /[",\r\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
};
/** Builds a CSV file that opens correctly in Excel. */
export const toCsv = (rows: unknown[][]) =>
  "\uFEFF" + rows.map((r) => r.map(csvCell).join(",")).join("\r\n") + "\r\n";
/** CSV of the rows that have problems. */
export async function errorReport(u: SessionUser, id: string): Promise<string> {
  const imp = await getImport(u, id);
  const recs = await listRecords(u, id, { status: "issues", limit: 100000 });
  return toCsv([
    ["Row", "Result", "Problems", ...imp.columns],
    ...recs.map((r) => [
      r.row_no,
      r.errors.length ? "Skipped" : "Warning",
      [...r.errors, ...r.warnings].join("; "),
      ...imp.columns.map((c) => r.data[c] ?? ""),
    ]),
  ]);
}
