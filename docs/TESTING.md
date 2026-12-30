# Testing

> Commands for running the tests are in [SETUP_GUIDE.md](SETUP_GUIDE.md#9-run-the-tests).

| Folder | Covers |
|---|---|
| `tests/unit` | Pricing, configuration, text fitting, print-area geometry, artwork checks, file checks, calculator |
| `tests/integration` | Services with a real database: checkout, proofs, approval gate, print files, CSV, reorder, reports, customer isolation, simultaneous uploads and payments, a 300-row merge |
| `tests/e2e/journey` | One order from first visit to reorder, plus a CSV job |
| `tests/e2e/access` | Who can open what, password reset, administrator changes |
| `tests/e2e/upload`, `mobile`, `home` | Finished-artwork uploads, phone layouts and touch, the homepage piece |

`tests/supabase-stub.mjs` stands in for Supabase's login and storage services. It checks that the connections are wired up. The live checks in the setup guide are still needed.

Results: [TEST-REPORT.md](TEST-REPORT.md)
