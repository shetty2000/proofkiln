# Proofkiln

**Design. Print. Deliver.** A web-to-print and production management platform for a print house with six divisions: labels and stickers, race and event numbers, MTB boards, stamps, trophies, and laser-cut work.

Customers configure a product, see the price change as they type, design it in the browser or upload artwork, approve a proof and track the order. Staff run every job from quote to completed in one console. Print files unlock only after the customer approves.

**Live site: https://proofkiln.vercel.app**

| | |
|---|---|
| ![Homepage](docs/images/home.webp) | ![Product page with live preview and price](docs/images/product.webp) |
| ![Design studio](docs/images/studio.webp) | ![Production console](docs/images/console.webp) |

## See it in five minutes

Customer and administrator logins for reviewers are sent privately, never stored here. Use two browsers, one for each. Anyone can also register as a customer.

1. **Price:** open [Custom Labels](https://proofkiln.vercel.app/product/custom-labels) and change the size, material and quantity. The volume discount starts at exactly 100.
2. **Design:** choose **Design and order**. Change the text, font and size, then try to drag something past the dashed line.
3. **Order:** save, add it to the basket and check out. The payment is simulated and can be approved or declined.
4. **Proof:** as the administrator, open the order from [/admin](https://proofkiln.vercel.app/admin), check the artwork and send a proof.
5. **Approve:** as the customer, ask for a change or approve it. The print files stay locked until then.
6. **Produce:** as the administrator, generate and download the print-ready PDF and PNG.

## Features

- **Storefront:** six divisions, flexible products, live price, calculator, gallery, and a homepage piece visitors can type into
- **Design studio:** canvas with text, images, shapes, layers, templates, undo and redo, zoom, and a print area artwork cannot leave
- **Print engine:** vector PDF with outlined text, bleed, crop marks and cut contour, plus PNG at the product's resolution, made on the server
- **CSV merge:** column matching, row checks, one fitted file per row, zip with a manifest
- **Proofs:** numbered versions, change requests, and a history that cannot be edited
- **Accounts:** orders, designs, proofs, saved configurations, invoices, one-click reorder
- **Console:** pipeline, orders, files, customers, products, pricing, templates, reports, archive

Checkout runs in test mode: it asks for no card details and takes no money.

## Worth a look in the code

| Topic | Where |
|---|---|
| Production is locked until approval, by the database itself | [rules and access policies](supabase/migrations/20260101000002_rules_and_rls.sql) |
| One price engine for browser and server; the server's result decides | [pricing.ts](src/lib/pricing.ts) |
| Every API request passes one check: origin, login, role, rate limit, input | [route.ts](src/server/http/route.ts) |
| The same text outlines on screen and in the print file | [text.ts](src/lib/artwork/text.ts) |
| Reset links that never log anyone in | [reset.ts](src/server/auth/reset.ts) |

## Not included

Real card payments, sending of order emails (they are recorded in the console), a live Xero connection (there is a CSV export in its format) and CMYK conversion. The reasons are in [ASSUMPTIONS.md](docs/ASSUMPTIONS.md).

## Run it

```
git clone https://github.com/shetty2000/proofkiln.git
cd proofkiln
npm install
npm run dev
```

Needs Node.js 22 or newer. It opens at http://localhost:3000 on a built-in database, with no account to create. Settings are listed in [.env.example](.env.example). To deploy, connect Supabase and Vercel as described in [DEPLOYMENT.md](docs/DEPLOYMENT.md); every push then updates the site.

## Built with

Next.js 16 (App Router), React 19, TypeScript in strict mode, Tailwind CSS 4, Radix UI, Lucide, Framer Motion, Fabric.js 7, Supabase (Postgres, Auth, Storage, row-level security), pdf-lib, sharp, opentype.js, Vitest, React Testing Library, Playwright.

## Documentation

| File | Contents |
|---|---|
| [ARCHITECTURE.md](docs/ARCHITECTURE.md) | Structure, decisions, security, requirements checklist |
| [DATABASE.md](docs/DATABASE.md) | Tables, relationships, rules, access |
| [API.md](docs/API.md) | Endpoints |
| [ASSUMPTIONS.md](docs/ASSUMPTIONS.md) | Choices made where the brief is silent |
| [TESTING.md](docs/TESTING.md), [TEST-REPORT.md](docs/TEST-REPORT.md) | What is tested, and results |
| [DEPLOYMENT.md](docs/DEPLOYMENT.md) | Hosting, settings and commands |

Artwork fonts, Jost and IBM Plex Sans are used under the SIL Open Font License.
