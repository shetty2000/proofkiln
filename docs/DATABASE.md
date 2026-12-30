# Database

> Setup and hosting steps are in [SETUP_GUIDE.md](SETUP_GUIDE.md).

PostgreSQL. The schema lives in `supabase/migrations`: 1 creates tables, 2 adds rules and access policies, 3 creates the storage buckets.

Conventions: money is integer minor units (pence), rates are basis points (2000 is 20%), lengths are millimetres, type sizes are points.

```mermaid
erDiagram
  profiles ||--o{ customer_designs : owns
  profiles ||--o{ orders : places
  product_categories ||--o{ products : groups
  products ||--o{ product_materials : offers
  materials ||--o{ product_materials : used_in
  products ||--o{ product_options : has
  products ||--|| pricing_rules : priced_by
  products ||--o{ volume_discounts : discounts
  products ||--o{ templates : starts_from
  templates ||--o{ template_placeholders : has
  customer_designs ||--o{ design_versions : versions
  design_versions ||--o{ csv_imports : merged_with
  csv_imports ||--o{ csv_records : rows
  orders ||--o{ order_items : contains
  order_items ||--|| order_configurations : snapshot
  order_items ||--|| pricing_snapshots : snapshot
  order_items ||--|| proofs : proofed_by
  proofs ||--o{ proof_versions : versions
  proof_versions ||--o{ proof_approvals : decided_by
  proof_versions ||--o{ production_files : unlocks
  orders ||--|| production_jobs : tracked_by
  orders ||--o{ job_events : history
  orders ||--o{ mock_payments : paid_by
  orders ||--o| invoices : billed_by
```

## Tables

| Area | Tables |
|---|---|
| People | `roles`, `profiles`, `organizations` (ready for corporate accounts, no screens yet) |
| Catalogue | `product_categories`, `products`, `materials`, `product_materials` (rate per m²), `product_options`, `pricing_rules`, `volume_discounts` (no product means house default), `templates`, `template_placeholders` |
| Artwork | `uploaded_files`, `customer_designs`, `design_versions`, `csv_imports`, `csv_records` |
| Orders | `saved_configurations` (also the basket), `orders`, `order_items`, `order_configurations`, `pricing_snapshots`, `mock_payments`, `invoices` |
| Production | `proofs`, `proof_versions`, `proof_approvals`, `production_jobs`, `job_events`, `production_files` |
| System | `settings`, `notifications`, `email_events`, `contact_messages`, `audit_logs`, `rate_limits` |

An order copies its configuration, print specification, price breakdown and tax rate, so later catalogue changes never alter it.

## Rules the database enforces

| Rule | How |
|---|---|
| Production files need an approved proof of the same item | trigger `production_files_gate` |
| Jobs move one stage at a time; the only step back is proof to artwork | trigger `production_jobs_guard` |
| Leaving Quote needs a successful payment; entering Production needs every item approved | same trigger |
| Approvals, design versions and price snapshots cannot be changed | `*_immutable` triggers |
| One successful payment per order | unique index `mock_payments_one_success` |
| Total equals net plus tax | check on `orders` |

## Who can read and write

Row-level security is on for every table.

| | Visitor | Customer | Administrator |
|---|---|---|---|
| Active catalogue, public settings | read | read | read all |
| Own profile | | read, edit contact fields only | read all |
| Own designs, orders, proofs, invoices | | read | read all |
| Production files, emails, audit log, messages | | nothing | read |

Everything else is written by server code after it has checked the caller.
