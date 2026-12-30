# PrintForge

**Design. Print. Deliver.** A web-to-print and production management platform for a print house with six divisions: labels and stickers, race and event numbers, MTB boards, stamps, trophies, and laser-cut work.

Customers configure a product, see the price change as they type, design it in the browser or upload artwork, approve a proof and track the order. Staff run every job from quote to completed in one console. Print files unlock only after the customer approves.

> **Setup, hosting and testing:** everything is in one place, [docs/SETUP_GUIDE.md](docs/SETUP_GUIDE.md).

## Features

- **Storefront:** six divisions, flexible products, live price, calculator, gallery, and a homepage piece visitors can type into
- **Design studio:** canvas with text, images, shapes, layers, templates, undo and redo, zoom, and a print area artwork cannot leave
- **Print engine:** vector PDF with outlined text, bleed, crop marks and cut contour, plus PNG at the product's resolution, made on the server
- **CSV merge:** column matching, row checks, one fitted file per row, zip with a manifest
- **Proofs:** numbered versions, change requests, and a history that cannot be edited
- **Accounts:** orders, designs, proofs, saved configurations, invoices, one-click reorder
- **Console:** pipeline, orders, files, customers, products, pricing, templates, reports, archive

Checkout runs in test mode: it asks for no card details and takes no money.

## Built with

Next.js 16 (App Router), React 19, TypeScript in strict mode, Tailwind CSS 4, Radix UI, Lucide, Framer Motion, Fabric.js 7, Supabase (Postgres, Auth, Storage, row-level security), pdf-lib, sharp, opentype.js, Vitest, React Testing Library, Playwright.

## Documentation

| File | Contents |
|---|---|
| [SETUP_GUIDE.md](docs/SETUP_GUIDE.md) | Local setup, GitHub, Supabase, Vercel, logins, tests, fixes |
| [ARCHITECTURE.md](docs/ARCHITECTURE.md) | Structure, decisions, security, requirements checklist |
| [DATABASE.md](docs/DATABASE.md) | Tables, relationships, rules, access |
| [API.md](docs/API.md) | Endpoints |
| [ASSUMPTIONS.md](docs/ASSUMPTIONS.md) | Choices made where the brief is silent |
| [TESTING.md](docs/TESTING.md), [TEST-REPORT.md](docs/TEST-REPORT.md) | What is tested, and results |
| [IMPLEMENTATION_STATUS.md](docs/IMPLEMENTATION_STATUS.md) | What is done and what remains |

Artwork fonts, Jost and IBM Plex Sans are used under the SIL Open Font License.
