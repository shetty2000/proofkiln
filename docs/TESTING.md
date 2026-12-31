# Testing

```
npm test
npm run build
npx playwright install chromium
npm run test:e2e
npm run test:report
```

They use temporary databases and never touch `.data` or Supabase.

| Folder | Covers |
|---|---|
| `tests/unit` | Pricing, configuration, text fitting, print-area geometry, artwork checks, file checks, calculator |
| `tests/integration` | Services with a real database: checkout, proofs, approval gate, print files, CSV, reorder, reports, customer isolation, simultaneous uploads and payments, a 300-row merge |
| `tests/e2e/journey` | One order from first visit to reorder, plus a CSV job |
| `tests/e2e/access` | Who can open what, password reset, administrator changes |
| `tests/integration/shapes`, `tests/e2e/shapes` | Every product at every size and cut shape, font and size controls, loading sign |
| `tests/e2e/upload`, `mobile`, `home` | Finished-artwork uploads, phone layouts and touch, the homepage piece |

`tests/supabase-stub.mjs` stands in for Supabase's login and storage services. It checks that the connections are wired up. It is not Supabase itself, so the live site is checked by hand.

Results: [TEST-REPORT.md](TEST-REPORT.md)
