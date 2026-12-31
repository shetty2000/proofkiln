# Architecture

## Shape of the system

```
Browser ── pages (React) ── Fabric.js studio
   │  fetch /api/...
   ▼
Next.js on Node ── http/route.ts     origin check, login, role, rate limit, validation
   │                services/*        business rules
   │                services/render   PDF and PNG
   ├── db/driver    ── Postgres (Supabase, or PGlite locally)
   ├── auth         ── Supabase Auth, or a local adapter
   ├── storage      ── Supabase Storage, or local files
   └── email        ── Resend, or a log
```

| Folder | Holds |
|---|---|
| `src/app/(site)`, `/studio`, `/admin` | Pages: public and customer, studio, console |
| `src/app/api` | REST endpoints, thin wrappers around services |
| `src/lib` | Pure logic shared by browser and server: pricing, configuration rules, artwork geometry, text fitting, validation |
| `src/server` | Server only: database, auth, storage, email, services |
| `src/components/ui` | Reusable components |
| `supabase/migrations` | Schema, rules and access policies |

## Decisions that matter

**One codebase, two backends.** With no Supabase settings, the app runs on PGlite, which is Postgres compiled to WebAssembly. The migrations and row-level security are the same files in both modes, so access rules are exercised in every local run and test. Trade-off: two small adapters to maintain for login and storage.

**Shared rules, server decides.** Pricing and artwork checks are pure functions. The browser runs them for speed; the server runs them again on every save and checkout and ignores any price it is sent.

**Our own artwork document.** Designs are stored as plain JSON in millimetres, not Fabric's format. The editor, proof and print engine read the same numbers, and the editor library could be replaced. Text is turned into outlines by the same code in the browser and on the server, so what is on screen is what is printed and missing fonts cannot happen at the printer. Trade-off: text is edited in a side panel, not by typing on the canvas.

**The approval gate is in the database.** Triggers refuse production files without an approved proof, refuse skipped stages, and refuse changes to approval history. A bug in the application code cannot get round them.

**Long CSV jobs run in short batches.** Each request works for about eight seconds and reports progress; the console calls again until it is done. This fits serverless time limits and resumes after an interruption. Trade-off: the page must stay open while it runs. A queue worker calling the same `processCsv()` would remove that.

**Files go straight to storage.** The browser uploads to a signed address and the server then opens the file to decide what it really is. This avoids Vercel's request size limit.

## Security

- Role and account status are read from the database on every request, never from the token.
- Customers read through row-level security. They have no write access to orders, payments, proofs or production tables at all.
- The console has its own login page, which refuses customer accounts before a session is made. The role is still checked on every console page and request.
- Email links never log anyone in. A reset link gives a one-use, 10-minute permission to set one account's password, stored as a hash and separate from sessions.
- Changing a password while logged in needs the current one. Any password change ends every earlier login at once, on all devices.
- Another person's record answers "not found", so ids cannot be probed.
- Buckets are private with no public policies. Downloads are checked, then streamed or given a 60-second link.
- Uploads are judged by content. SVG with scripts, event handlers or external links is refused. Customer files are served with a sandbox policy.
- Writes from other sites are blocked, sensitive endpoints are rate-limited, and exported CSV cells cannot run as spreadsheet formulas.

## Built to extend

| Later | How |
|---|---|
| A seventh division, new products, materials, templates | Add them in the console. No code |
| Corporate accounts | `organizations` and `organization_id` already exist on profiles and orders |
| Real payments | Replace `payOrder()` in `services/orders.ts` with a gateway webhook that calls the same `confirmOrder()` |
| Xero | `exportOrders(..., "xero")` already produces its invoice columns; an API client can send the same rows |
| Mobile app | It can use the same REST API. Bearer-token login would need adding to `currentUser()` |

## Requirements checklist

| PRD | Requirement | Where |
|---|---|---|
| 02, 05 | Instant pricing, automatic volume discounts, VAT-inclusive totals | `lib/pricing.ts` |
| 03 | Visitor, customer, administrator | `http/route.ts`, RLS policies |
| 04 | Six divisions, one product for many variants, fitting rules | `lib/config-rules.ts`, `lib/artwork/text.ts` |
| 06 | Templates, print-area lock, live preview, uploads, saved designs | `components/studio` |
| 07 | Server-made PDF and PNG, CSV merge, naming convention | `services/render.ts`, `production.ts`, `csv.ts` |
| 08 | Versions, approval log, change requests, gate | `services/proofs.ts`, migration 2 |
| 09, 10 | Accounts, history, reorder, all six dashboard modules | `app/(site)/account` |
| 11 | Pipeline, search, unlock indicator, downloads, reports, archive | `app/admin` |
| 12 | Boutique-industrial look, mobile first | `globals.css`, `components/ui` |
| 13 | Email notifications, server-side generation | `services/notifications.ts` |
| 14 | Extensible structure | table above |
