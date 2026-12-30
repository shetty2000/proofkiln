/** npm run test:report: turns the latest Vitest and Playwright results into docs/TEST-REPORT.md. */
import { readFileSync, writeFileSync } from "node:fs";
/** One test result. */
type Row = { name: string; pass: boolean };
/** All test results. */
const rows: Row[] = [];
/** Results of the unit and integration tests. */
const v = JSON.parse(readFileSync("test-results/vitest.json", "utf8"));
for (const f of v.testResults)
  for (const t of f.assertionResults)
    rows.push({ name: `${t.ancestorTitles.join(" > ")} > ${t.title}`, pass: t.status === "passed" });
/** A group of browser tests. */
type Suite = { suites?: Suite[]; specs?: { title: string; ok: boolean; tests: { projectName: string }[] }[] };
/** Results of the browser tests. */
const p = JSON.parse(readFileSync("test-results/playwright.json", "utf8"));
/** Browser test results as rows. */
const e2e: Row[] = [];
/** Collects results from nested groups. */
const walk = (s: Suite) => {
  s.specs?.forEach((x) => e2e.push({ name: `browser (${x.tests[0].projectName}) > ${x.title}`, pass: x.ok }));
  s.suites?.forEach(walk);
};
p.suites.forEach(walk);
rows.push(...e2e);
/** Each required case: name, expected result, and which tests prove it. */
const CASES: [string, string, RegExp][] = [
  ["Customer registration", "Account is created, weak passwords refused", /through registration/],
  [
    "Customer login",
    "Correct details work, wrong ones get one neutral message",
    /wrong passwords|password can be reset/,
  ],
  [
    "Administrator authorization",
    "Only administrators reach the console and its API",
    /customers cannot open/,
  ],
  [
    "Unauthorized access prevention",
    "Visitors get 401, other customers' records read as missing",
    /visitors are sent|customer isolation/,
  ],
  [
    "Product configuration",
    "Valid input accepted, every limit enforced",
    /configuration rules|visitor configures/,
  ],
  [
    "Dynamic pricing",
    "Price follows product, size, material, options and quantity",
    /prices by product|every kind of option|price calculator|visitor configures/,
  ],
  ["Volume discount calculations", "Discount starts exactly at its threshold", /volume discounts/],
  ["Tax calculations", "Uses the configured rate, always adds up", /calculates tax|always adds up/],
  ["Artwork editing", "Add, edit, move, rotate, duplicate, reorder, delete, undo, redo", /canvas edits/],
  [
    "Print-area constraints",
    "Nothing can be moved or saved outside the print area",
    /print area|artwork validation|canvas edits/,
  ],
  ["Design saving", "Saved, reloaded, versioned", /canvas edits/],
  [
    "Artwork upload validation",
    "Judged by content; scripts and fakes refused",
    /goes by content|refuses active|canvas edits|finished PDF/,
  ],
  ["PDF generation", "Right trim size, reopened and checked", /quote to completed|production generates/],
  ["PNG generation", "Right pixel size and dpi", /quote to completed/],
  ["CSV import", "Columns detected, bad files explained", /merges good rows|cannot trust/],
  [
    "CSV variable-data merge",
    "One file per valid row, failures isolated",
    /merges good rows|300-row|one file per runner/,
  ],
  ["Text fitting", "Tightens, shrinks, flags overflow", /text fitting/],
  ["Proof versioning", "v1 kept when v2 is issued", /quote to completed|approves v2|revised upload/],
  ["Approval history", "Cannot be edited or deleted", /quote to completed/],
  [
    "Production unlock after approval",
    "Refused before approval by app and database",
    /quote to completed|approves v2/,
  ],
  ["Mock payment success", "Order confirmed, invoice issued", /records failure|and pays/],
  ["Mock payment failure", "Order kept, retry works", /records failure|and pays/],
  ["Order creation", "Snapshot stored, stale totals refused", /empty basket|records failure/],
  ["Customer order history", "Order listed with its status", /reorders in one click/],
  ["One-click reorder", "Approved artwork, today's price", /^reorder|reorders in one click/],
  ["Admin production pipeline", "One stage at a time, in order", /quote to completed|completes the job/],
  ["Production file downloads", "Administrators only", /completes the job|customer isolation/],
  ["Reports", "Totals match orders, payments marked simulated", /matching totals|completes the job/],
  ["Responsive mobile interface", "No sideways scroll; menu and studio work by touch", /browser \(mobile\)/],
  ["Error handling", "Clear messages, correct status codes", /cross-site writes|explains when|flags text/],
];
/** Tests that did not pass. */
const failed = rows.filter((r) => !r.pass);
/** Lines of the report. */
const md = [
  "# Test report",
  "",
  `Generated ${new Date().toISOString().slice(0, 16).replace("T", " ")} UTC by \`npm run test:report\` from the latest runs.`,
  "",
  `**${rows.length - failed.length} of ${rows.length} automated tests passed** (${rows.length - e2e.length} unit, component and integration; ${e2e.length} in a real browser against a production build).`,
  "",
  "## The 30 mandatory cases",
  "",
  "| # | Test | Expected | Actual | Result |",
  "|---|---|---|---|---|",
  ...CASES.map(([n, exp, re], i) => {
    const m = rows.filter((r) => re.test(r.name));
    const bad = m.filter((r) => !r.pass).length;
    return `| ${i + 1} | ${n} | ${exp} | ${m.length ? `${m.length - bad} of ${m.length} related tests passed` : "No test found"} | ${m.length && !bad ? "Pass" : "**Fail**"} |`;
  }),
  "",
  "## Known limits of this testing",
  "",
  "- **A real Supabase project has not been tested.** The integration suite was also run on a real PostgreSQL 16 server, and the full browser journey was run in Supabase mode with `tests/supabase-stub.mjs` standing in for Supabase's login and storage APIs. Follow the checks at the end of `docs/SETUP_GUIDE.md` on your own project.",
  "- **Vercel has not been tested.** The production build was run with `next start`, and the server bundle was measured at about 122 MB.",
  "- Email sending through Resend has not been tested with a real key.",
  "- Browser tests run in Chromium only. Safari and Firefox have not been checked.",
  "- Print files were checked by size, resolution and structure, and by eye. No press or RIP has run them.",
  "",
  "## Every test",
  "",
  ...rows.map((r) => `- ${r.pass ? "Pass" : "**Fail**"}: ${r.name}`),
  "",
];
writeFileSync("docs/TEST-REPORT.md", md.join("\n"));
console.log(`${rows.length} tests, ${failed.length} failed`);
if (CASES.some(([, , re]) => !rows.some((r) => re.test(r.name)))) {
  console.error("A mandatory case has no test");
  process.exit(1);
}
