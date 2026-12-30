"use client";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { api, message, type UploadedFile } from "@/lib/api";
import type { ArtworkDoc } from "@/lib/artwork/types";
import { plural } from "@/lib/format";
import type { CsvImport, CsvRecord } from "@/server/services/csv";
import { UploadBox } from "../shop/upload-artwork";
import { Button, buttonStyles } from "../ui/button";
import { Notice, Skeleton } from "../ui/display";
import { Field, Select } from "../ui/field";

/** The uploaded list and its column matching. */
export interface CsvState {
  imp: CsvImport;
  mapping: Record<string, string>;
}
/** What the studio passes in. */
interface Props {
  doc: ArtworkDoc;
  signedIn: boolean;
  dirty: boolean;
  state: CsvState | null;
  setState: (s: CsvState | null) => void;
  save: () => Promise<{ id: string; versionId: string } | null>;
  onUse: (id: string, rows: number) => void;
  minQty: number;
}

/** Studio panel for merging a list into the design. */
export function CsvPanel({ doc, signedIn, dirty, state, setState, save, onUse, minQty }: Props) {
  /** True while a request is running, so buttons cannot be pressed twice. */
  const [busy, setBusy] = useState(false);
  /** Id of the saved design version the list is checked against. */
  const [version, setVersion] = useState<string | null>(null);
  const ph = doc.elements.flatMap((e) =>
    e.type === "text" && e.placeholder
      ? [{ key: e.placeholder, label: e.label ?? e.placeholder, required: !!e.required, now: e.text }]
      : [],
  );
  if (!ph.length)
    return (
      <p className="text-mute-ink">
        This design has no placeholders to fill. Pick a template first, then come back here.
      </p>
    );
  if (!signedIn)
    return (
      <div>
        <p>Log in to merge a list. Your design comes with you.</p>
        <Button className="mt-3" variant="dark" onClick={save}>
          Log in
        </Button>
      </div>
    );

  /** Saves the design so the list has a fixed version to be checked against. */
  async function begin() {
    setBusy(true);
    const d = await save();
    if (d) setVersion(d.versionId);
    setBusy(false);
  }
  /** Starts the merge once the file has been accepted. */
  async function uploaded(f: UploadedFile) {
    const imp = await api<CsvImport>("POST", "/api/csv", { uploadId: f.id, designVersionId: version });
    setState({ imp, mapping: imp.mapping });
  }
  /** Sends the column matching and checks every row. */
  async function check() {
    setBusy(true);
    try {
      const imp = await api<CsvImport>("PUT", `/api/csv/${state!.imp.id}`, { mapping: state!.mapping });
      setState({ ...state!, imp });
    } catch (e) {
      toast.error(message(e));
    }
    setBusy(false);
  }

  if (!state)
    return (
      <div className="grid gap-4">
        <p className="text-mute-ink">
          Upload a list and each row becomes its own print file. This design can take{" "}
          {ph.map((p) => p.label.toLowerCase()).join(", ")}.
        </p>
        {dirty || !version ? (
          <>
            <p className="text-sm">The list is checked against a saved design, so save it first.</p>
            <Button variant="dark" busy={busy} onClick={begin}>
              Save design and continue
            </Button>
          </>
        ) : (
          <UploadBox
            purpose="csv"
            accept=".csv,text/csv"
            hint="CSV with column names in the first row, up to 5 MB"
            onDone={uploaded}
          />
        )}
        <a
          className="link text-sm"
          download="entry-list.csv"
          href={`data:text/csv;charset=utf-8,${encodeURIComponent([ph.map((p) => p.label).join(","), ...[1, 2, 3, 4, 5].map((n) => ph.map((p) => (/number/i.test(p.label) ? String(100 + n) : `${p.label} ${n}`)).join(","))].join("\n"))}`}
        >
          Download an example CSV
        </a>
      </div>
    );
  const { imp } = state;
  const stale = dirty;
  const checked = imp.status !== "uploaded";
  return (
    <div className="grid gap-5">
      <p>
        <span className="font-medium">{imp.file_name}</span>
        <span className="block text-sm text-mute-ink">
          {plural(imp.total_rows, "row")}, {plural(imp.columns.length, "column")}
        </span>
      </p>
      {stale && (
        <Notice tone="wait">
          The design changed after this list was checked. Start again so the rows are checked against the new
          artwork.
        </Notice>
      )}
      <fieldset className="grid gap-3" disabled={stale}>
        <legend className="mb-2 text-sm font-medium">Match columns to the design</legend>
        {ph.map((p) => (
          <Field
            key={p.key}
            label={p.label}
            hint={state.mapping[p.key] ? undefined : `Every piece will say "${p.now}"`}
          >
            {(f) => (
              <Select
                {...f}
                value={state.mapping[p.key] ?? ""}
                onChange={(e) => {
                  const m = { ...state.mapping };
                  if (e.target.value) m[p.key] = e.target.value;
                  else delete m[p.key];
                  setState({ imp: { ...imp, status: "uploaded" }, mapping: m });
                }}
              >
                <option value="">Same on every piece</option>
                {imp.columns.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        ))}
      </fieldset>
      {!checked && (
        <Button
          variant="dark"
          busy={busy}
          disabled={stale || !Object.keys(state.mapping).length}
          onClick={check}
        >
          Check every row
        </Button>
      )}
      {checked && !stale && <Results imp={imp} />}
      {checked &&
        !stale &&
        (imp.valid_rows >= minQty ? (
          <Button onClick={() => onUse(imp.id, imp.valid_rows)}>
            Use {plural(imp.valid_rows, "valid row")}
          </Button>
        ) : (
          <Notice tone="bad">
            {imp.valid_rows
              ? `This product starts at ${minQty} pieces and the list has ${plural(imp.valid_rows, "valid row")}.`
              : "No row can be printed yet. Fix the problems in your file and upload it again."}
          </Notice>
        ))}
      <Button
        variant="ghost"
        size="sm"
        onClick={() => {
          setState(null);
        }}
      >
        Use a different file
      </Button>
    </div>
  );
}
/** Row counts, a preview of each row, and the rows with problems. */
function Results({ imp }: { imp: CsvImport }) {
  /** Number of the row being previewed. */
  const [row, setRow] = useState(1);
  /** Rows with problems, or null while loading. */
  const [data, setData] = useState<CsvRecord[] | null>(null);
  const hasIssues = imp.invalid_rows + imp.warning_rows > 0;
  useEffect(() => {
    let on = true;
    if (hasIssues)
      api<{ records: CsvRecord[] }>("GET", `/api/csv/${imp.id}?filter=issues`)
        .then((r) => on && setData(r.records))
        .catch(() => on && setData([]));
    return () => {
      on = false;
    };
  }, [imp.id, imp.valid_rows, hasIssues]);
  return (
    <div className="grid gap-4">
      <dl className="num grid grid-cols-3 gap-px overflow-hidden rounded-sm border border-line bg-line text-center">
        {[
          ["Ready", imp.valid_rows],
          ["Warnings", imp.warning_rows],
          ["Skipped", imp.invalid_rows],
        ].map(([l, n]) => (
          <div key={l} className="flex flex-col-reverse bg-white py-2.5">
            <dt className="text-xs text-mute-ink">{l}</dt>
            <dd className="font-head text-2xl font-semibold leading-tight">{n}</dd>
          </div>
        ))}
      </dl>
      <figure>
        <div className="thumb min-h-32 bg-warm-2 p-3">
          <img
            key={`${imp.id}-${row}`}
            src={`/api/csv/${imp.id}/preview?row=${row}`}
            alt={`Row ${row} on the artwork`}
            className="max-h-44 max-w-full"
          />
        </div>
        <figcaption className="mt-2 flex items-center justify-between text-sm">
          <button
            type="button"
            aria-label="Previous row"
            disabled={row <= 1}
            onClick={() => setRow(row - 1)}
            className={buttonStyles({ variant: "outline", size: "icon" })}
          >
            <ChevronLeft />
          </button>
          <span className="num">
            Row {row} of {imp.total_rows}
          </span>
          <button
            type="button"
            aria-label="Next row"
            disabled={row >= imp.total_rows}
            onClick={() => setRow(row + 1)}
            className={buttonStyles({ variant: "outline", size: "icon" })}
          >
            <ChevronRight />
          </button>
        </figcaption>
      </figure>
      {hasIssues && (
        <div>
          <p className="mb-2 text-sm font-medium">Rows to look at</p>
          {data ? (
            <ul className="max-h-56 divide-y divide-line overflow-y-auto rounded-sm border border-line bg-white text-sm">
              {data.map((r) => (
                <li key={r.id} className="px-3 py-2">
                  <button
                    type="button"
                    className="num font-medium underline decoration-copper underline-offset-2"
                    onClick={() => setRow(r.row_no)}
                  >
                    Row {r.row_no}
                  </button>{" "}
                  <span className={r.errors.length ? "text-bad" : ""}>
                    {[...r.errors, ...r.warnings].join(". ")}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <Skeleton className="h-20" />
          )}
          <a className="link mt-2 inline-block text-sm" href={`/api/csv/${imp.id}/errors`}>
            Download this list
          </a>
        </div>
      )}
    </div>
  );
}
