# API

> Setup and hosting steps are in [SETUP_GUIDE.md](SETUP_GUIDE.md).

REST over JSON, grouped by domain under `/api`. Every endpoint checks access on the server.

**Success:** `{ "data": ... }`

**Error:** `{ "error": { "code": "PRICE_CHANGED", "message": "Safe to show", "details": { "fields": { "width": "..." } } } }`

| Status | Meaning |
|---|---|
| 400 | Input is not valid. `details.fields` names each field |
| 401, 403 | Not logged in, not allowed |
| 404 | Missing, or belongs to someone else |
| 409 | Not possible in the current state, such as `PROOF_NOT_APPROVED`, `PRICE_CHANGED`, `ALREADY_PAID` |
| 422 | The file or artwork cannot be used |
| 429 | Too many attempts |
| 500, 502 | Our fault, or storage did not answer |

Login is a secure cookie. Writes must come from the same site. Lists take `page`; downloads return the file itself.

Request bodies are validated with Zod. The schemas sit in the route file or the service it calls, and are the exact definition of each body.

**Uploading** takes three calls: `POST /api/uploads` returns an address, `PUT` the bytes there, then `POST /api/uploads/{id}/finalize`.

## Public

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/auth/callback` | Landing point for Supabase email links |
| POST | `/api/auth/forgot` | Ask for a reset link |
| POST | `/api/auth/link` | Open a reset link sent from the Supabase dashboard. Does not log in |
| POST | `/api/auth/login` | Log in |
| POST | `/api/auth/logout` | Log out |
| POST | `/api/auth/register` | Create a customer account |
| POST | `/api/auth/reset` | Set a new password with a reset link. Does not log in |
| DELETE | `/api/auth/reset` | Give a reset up |
| POST | `/api/contact` | Send a message |
| GET | `/api/health` | Status and which backend is active |
| GET | `/api/media/[id]` | Product and division pictures |
| POST | `/api/pricing/quote` | Price a configuration |
| GET | `/api/products/[slug]` | One product with templates |
| GET | `/api/products` | Divisions and products |

## Customer

| Method | Path | Purpose |
|---|---|---|
| POST | `/api/checkout` | Create an order from the basket |
| PATCH, DELETE | `/api/configurations/[id]` | Move in or out of the basket, or delete |
| GET, POST | `/api/configurations` | Saved configurations and basket |
| GET | `/api/csv/[id]/errors` | Problem rows as CSV |
| GET | `/api/csv/[id]/preview` | One row drawn. `?row=5` |
| GET, PUT | `/api/csv/[id]` | Rows, or PUT to match columns and check |
| POST | `/api/csv` | Start a merge from an uploaded list |
| POST | `/api/designs/[id]/duplicate` | Copy a design |
| GET, DELETE | `/api/designs/[id]` | One design. DELETE removes it from the list |
| POST | `/api/designs/preview` | Draw a document with the print engine |
| GET, POST | `/api/designs` | List, or save a new version |
| GET | `/api/designs/versions/[id]/preview` | Saved preview |
| GET, POST | `/api/notifications` | List, or POST to mark all read |
| GET | `/api/orders/[id]/invoice` | PDF. `?type=receipt` for a receipt |
| POST | `/api/orders/[id]/pay` | Simulated payment: success, declined or cancelled |
| POST | `/api/orders/[id]/reorder` | Copy a past order into the basket |
| GET, DELETE | `/api/orders/[id]` | One order. DELETE cancels it while unpaid |
| GET | `/api/orders` | Own orders |
| GET, PATCH | `/api/profile` | Read or update |
| POST | `/api/proofs/[id]/decision` | Approve or request changes |
| GET | `/api/proofs/[id]/file` | Proof image. `?format=pdf` for the PDF |
| GET | `/api/proofs/[id]` | One proof with its history |
| GET | `/api/proofs` | Own proofs |
| PUT | `/api/uploads/[id]/content` | Step 2: send the bytes (local mode only) |
| POST | `/api/uploads/[id]/finalize` | Step 3: open and check the file |
| GET | `/api/uploads/[id]/preview` | Picture of an upload |
| POST | `/api/uploads` | Step 1: reserve an upload |

## Administrator

| Method | Path | Purpose |
|---|---|---|
| POST | `/api/admin/categories` | Create or update a division |
| GET, PATCH | `/api/admin/customers/[id]` | Details, or change role and status |
| GET | `/api/admin/customers` | Search customers |
| GET | `/api/admin/emails/[id]` | Read a logged email |
| GET | `/api/admin/files/[id]` | Download a print file |
| POST | `/api/admin/items/[id]/csv` | Generate the next batch of rows |
| POST | `/api/admin/items/[id]/generate` | Make the print PDF and PNG |
| POST | `/api/admin/items/[id]/proof` | Issue the next proof version |
| POST | `/api/admin/materials` | Create or update a material |
| POST | `/api/admin/orders/[id]/archive` | Archive or restore |
| POST | `/api/admin/orders/[id]/stage` | Move a job one stage |
| GET | `/api/admin/orders` | Search orders |
| PUT | `/api/admin/pricing` | Change prices and discounts |
| POST | `/api/admin/products` | Create or update a product |
| GET | `/api/admin/reports/export` | Orders as CSV. `?format=xero` for Xero columns |
| GET | `/api/admin/reports` | Figures for a date range |
| PUT | `/api/admin/settings` | Change settings |
| POST | `/api/admin/templates` | Create or update a template |
| GET | `/api/admin/uploads/[id]/source` | A customer's original file |
