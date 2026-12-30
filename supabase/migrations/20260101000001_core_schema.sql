-- PrintForge core schema.
-- Money: integer minor units (pence/cents/paise). Rates: basis points (2000 = 20%).
-- Lengths: millimetres. Type sizes: points.

create extension if not exists pgcrypto;

-- ───────────────────────────── identity ─────────────────────────────
create table public.roles (
  id text primary key,
  description text not null
);
insert into public.roles (id, description) values
  ('customer', 'Registered customer: own profile, designs, orders and proofs'),
  ('admin', 'Administrator: users, catalogue, pricing, production, reports');

-- Not used by the UI yet. Lets several profiles share one corporate account later.
create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  created_at timestamptz not null default now()
);

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  full_name text not null default '',
  phone text not null default '',
  company text not null default '',
  billing jsonb not null default '{}'::jsonb,
  role text not null default 'customer' references public.roles(id),
  status text not null default 'active' check (status in ('active', 'suspended')),
  organization_id uuid references public.organizations(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index profiles_role_idx on public.profiles(role);
create index profiles_org_idx on public.profiles(organization_id);

-- ───────────────────────────── settings ─────────────────────────────
create table public.settings (
  key text primary key,
  value jsonb not null,
  description text not null default '',
  is_public boolean not null default false,
  updated_at timestamptz not null default now()
);

-- ───────────────────────────── catalogue ────────────────────────────
create table public.product_categories (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]+$'),
  name text not null,
  file_token text not null check (file_token ~ '^[A-Za-z0-9]+$'),
  tagline text not null default '',
  description text not null default '',
  image_url text not null default '',
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.materials (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]+$'),
  name text not null,
  description text not null default '',
  swatch text not null default '#F3F0E9' check (swatch ~ '^#[0-9A-Fa-f]{6}$'),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.products (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.product_categories(id) on delete restrict,
  slug text not null unique check (slug ~ '^[a-z0-9-]+$'),
  name text not null,
  summary text not null default '',
  description text not null default '',
  image_url text not null default '',
  status text not null default 'active' check (status in ('draft', 'active', 'archived')),
  is_featured boolean not null default false,
  -- dimension limits are expressed for the landscape reading (width = long axis);
  -- the configuration engine swaps them for portrait.
  min_width_mm double precision not null check (min_width_mm > 0),
  max_width_mm double precision not null,
  min_height_mm double precision not null check (min_height_mm > 0),
  max_height_mm double precision not null,
  size_step_mm double precision not null default 1 check (size_step_mm > 0),
  default_width_mm double precision not null,
  default_height_mm double precision not null,
  size_presets jsonb not null default '[]'::jsonb,
  orientations jsonb not null default '["landscape"]'::jsonb,
  min_qty integer not null default 1 check (min_qty > 0),
  max_qty integer not null,
  qty_step integer not null default 1 check (qty_step > 0),
  -- production specification
  outline text not null default 'rect' check (outline in ('rect', 'rounded', 'ellipse', 'plate')),
  bleed_mm double precision not null default 3 check (bleed_mm between 0 and 50),
  safe_mm double precision not null default 3 check (safe_mm between 0 and 100),
  dpi integer not null default 300 check (dpi between 72 and 1200),
  output_formats jsonb not null default '["pdf","png"]'::jsonb,
  cut_line boolean not null default false,
  crop_marks boolean not null default true,
  supports_csv boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (max_width_mm >= min_width_mm and max_height_mm >= min_height_mm),
  check (max_qty >= min_qty)
);
create index products_category_idx on public.products(category_id);
create index products_status_idx on public.products(status);

create table public.product_materials (
  product_id uuid not null references public.products(id) on delete cascade,
  material_id uuid not null references public.materials(id) on delete restrict,
  rate_per_m2_minor integer not null default 0 check (rate_per_m2_minor >= 0),
  sort_order integer not null default 0,
  primary key (product_id, material_id)
);
create index product_materials_material_idx on public.product_materials(material_id);

-- choices: [{ value, label, charge: 'none'|'per_unit'|'per_order'|'percent', amount, outline? }]
create table public.product_options (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  key text not null check (key ~ '^[a-z][a-z0-9_]*$'),
  label text not null,
  help text not null default '',
  choices jsonb not null check (jsonb_typeof(choices) = 'array' and jsonb_array_length(choices) > 0),
  default_value text not null,
  sort_order integer not null default 0,
  unique (product_id, key)
);

create table public.pricing_rules (
  product_id uuid primary key references public.products(id) on delete cascade,
  unit_base_minor integer not null default 0 check (unit_base_minor >= 0),
  setup_minor integer not null default 0 check (setup_minor >= 0),
  min_order_minor integer not null default 0 check (min_order_minor >= 0),
  updated_at timestamptz not null default now()
);

-- product_id null = house-wide default, used when a product has no tiers of its own.
create table public.volume_discounts (
  id uuid primary key default gen_random_uuid(),
  product_id uuid references public.products(id) on delete cascade,
  min_qty integer not null check (min_qty > 1),
  percent_bps integer not null check (percent_bps between 1 and 9000)
);
create unique index volume_discounts_unique on public.volume_discounts
  (coalesce(product_id, '00000000-0000-0000-0000-000000000000'::uuid), min_qty);

create table public.templates (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  name text not null,
  description text not null default '',
  width_mm double precision not null check (width_mm > 0),
  height_mm double precision not null check (height_mm > 0),
  bleed_mm double precision not null default 3 check (bleed_mm >= 0),
  safe_mm double precision not null default 3 check (safe_mm >= 0),
  min_text_pt double precision not null default 6 check (min_text_pt > 0),
  max_text_pt double precision not null default 800,
  background text not null default '#FFFFFF' check (background ~ '^#[0-9A-Fa-f]{6}$'),
  artwork jsonb not null default '[]'::jsonb,
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (max_text_pt >= min_text_pt)
);
create index templates_product_idx on public.templates(product_id);

create table public.template_placeholders (
  id uuid primary key default gen_random_uuid(),
  template_id uuid not null references public.templates(id) on delete cascade,
  key text not null check (key ~ '^[a-z][a-z0-9_]*$'),
  label text not null,
  default_value text not null default '',
  x_mm double precision not null,
  y_mm double precision not null,
  width_mm double precision not null check (width_mm > 0),
  height_mm double precision not null check (height_mm > 0),
  font_id text not null default 'anton',
  color text not null default '#101820' check (color ~ '^#[0-9A-Fa-f]{6}$'),
  align text not null default 'center' check (align in ('left', 'center', 'right')),
  min_pt double precision not null default 6 check (min_pt > 0),
  max_pt double precision not null,
  min_tracking integer not null default 0,
  max_tracking integer not null default 0,
  shrink_to_fit boolean not null default true,
  required boolean not null default true,
  sort_order integer not null default 0,
  unique (template_id, key),
  check (max_pt >= min_pt),
  check (max_tracking >= min_tracking)
);

-- ───────────────────────────── artwork ──────────────────────────────
create table public.uploaded_files (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  purpose text not null check (purpose in ('artwork', 'image', 'csv')),
  bucket text not null default 'artwork',
  path text not null unique,
  original_name text not null,
  ext text not null,
  mime text not null,
  size_bytes bigint not null default 0,
  status text not null default 'pending' check (status in ('pending', 'ready', 'rejected')),
  error text,
  width_mm double precision,
  height_mm double precision,
  width_px integer,
  height_px integer,
  preview_path text,
  created_at timestamptz not null default now()
);
create index uploaded_files_user_idx on public.uploaded_files(user_id, created_at desc);

create table public.customer_designs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete restrict,
  name text not null,
  config jsonb not null default '{}'::jsonb,
  current_version integer not null default 0,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index customer_designs_user_idx on public.customer_designs(user_id, updated_at desc);
create index customer_designs_product_idx on public.customer_designs(product_id);

-- Immutable: every save adds a version, orders and proofs point at a version.
create table public.design_versions (
  id uuid primary key default gen_random_uuid(),
  design_id uuid not null references public.customer_designs(id) on delete cascade,
  version integer not null,
  source text not null check (source in ('editor', 'upload')),
  doc jsonb,
  upload_id uuid references public.uploaded_files(id) on delete restrict,
  preview_path text,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (design_id, version),
  check ((source = 'editor' and doc is not null) or (source = 'upload' and upload_id is not null))
);

create table public.csv_imports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  upload_id uuid not null references public.uploaded_files(id) on delete restrict,
  design_version_id uuid not null references public.design_versions(id) on delete restrict,
  file_name text not null,
  columns jsonb not null default '[]'::jsonb,
  mapping jsonb not null default '{}'::jsonb,
  status text not null default 'uploaded'
    check (status in ('uploaded', 'validated', 'processing', 'completed', 'completed_with_errors', 'failed')),
  total_rows integer not null default 0,
  valid_rows integer not null default 0,
  invalid_rows integer not null default 0,
  warning_rows integer not null default 0,
  -- one worker at a time: whoever holds an unexpired lease is generating files
  lease_until timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index csv_imports_user_idx on public.csv_imports(user_id, created_at desc);

create table public.csv_records (
  id uuid primary key default gen_random_uuid(),
  import_id uuid not null references public.csv_imports(id) on delete cascade,
  row_no integer not null,
  data jsonb not null,
  status text not null default 'pending' check (status in ('pending', 'valid', 'invalid', 'generated', 'failed')),
  errors jsonb not null default '[]'::jsonb,
  warnings jsonb not null default '[]'::jsonb,
  unique (import_id, row_no)
);
create index csv_records_status_idx on public.csv_records(import_id, status);

create table public.saved_configurations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  name text not null,
  config jsonb not null,
  design_version_id uuid references public.design_versions(id) on delete set null,
  csv_import_id uuid references public.csv_imports(id) on delete set null,
  reorder_of uuid, -- orders(id); foreign key added once orders exists
  in_basket boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index saved_configurations_user_idx on public.saved_configurations(user_id, in_basket);

-- ───────────────────────────── orders ───────────────────────────────
create sequence public.order_no_seq start 1001;
create sequence public.invoice_no_seq start 1001;

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  order_no text not null unique default ('ORD-' || nextval('public.order_no_seq')),
  user_id uuid not null references public.profiles(id) on delete restrict,
  organization_id uuid references public.organizations(id) on delete set null,
  status text not null default 'pending_payment'
    check (status in ('pending_payment', 'confirmed', 'completed', 'cancelled')),
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  net_minor integer not null check (net_minor >= 0),
  discount_minor integer not null default 0 check (discount_minor >= 0),
  tax_minor integer not null check (tax_minor >= 0),
  total_minor integer not null check (total_minor >= 0),
  tax_label text not null,
  tax_rate_bps integer not null check (tax_rate_bps between 0 and 10000),
  billing jsonb not null,
  reordered_from uuid references public.orders(id) on delete set null,
  is_simulated_payment boolean not null default true,
  placed_at timestamptz not null default now(),
  paid_at timestamptz,
  completed_at timestamptz,
  archived_at timestamptz,
  updated_at timestamptz not null default now(),
  check (total_minor = net_minor + tax_minor)
);
create index orders_user_idx on public.orders(user_id, placed_at desc);
create index orders_status_idx on public.orders(status, placed_at desc);
create index orders_placed_idx on public.orders(placed_at desc);

alter table public.saved_configurations add constraint saved_configurations_reorder_fk
  foreign key (reorder_of) references public.orders(id) on delete set null;

create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  line_no integer not null,
  product_id uuid not null references public.products(id) on delete restrict,
  category_id uuid not null references public.product_categories(id) on delete restrict,
  product_name text not null,
  quantity integer not null check (quantity > 0),
  design_version_id uuid not null references public.design_versions(id) on delete restrict,
  csv_import_id uuid references public.csv_imports(id) on delete restrict,
  saved_configuration_id uuid references public.saved_configurations(id) on delete set null,
  net_minor integer not null check (net_minor >= 0),
  tax_minor integer not null check (tax_minor >= 0),
  unique (order_id, line_no)
);
create index order_items_order_idx on public.order_items(order_id);
create index order_items_category_idx on public.order_items(category_id);
create index order_items_design_idx on public.order_items(design_version_id);

-- What was configured, plus the production spec as it stood on the day of the order.
create table public.order_configurations (
  order_item_id uuid primary key references public.order_items(id) on delete cascade,
  config jsonb not null,
  summary jsonb not null,
  print_spec jsonb not null
);

create table public.pricing_snapshots (
  order_item_id uuid primary key references public.order_items(id) on delete cascade,
  engine_version text not null,
  breakdown jsonb not null,
  created_at timestamptz not null default now()
);

create table public.mock_payments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  attempt integer not null,
  provider text not null default 'mock',
  reference text not null unique,
  amount_minor integer not null,
  currency text not null,
  status text not null check (status in ('succeeded', 'failed', 'cancelled')),
  failure_reason text,
  created_at timestamptz not null default now(),
  unique (order_id, attempt)
);
create unique index mock_payments_one_success on public.mock_payments(order_id) where status = 'succeeded';

create table public.invoices (
  id uuid primary key default gen_random_uuid(),
  invoice_no text not null unique default ('INV-' || nextval('public.invoice_no_seq')),
  order_id uuid not null unique references public.orders(id) on delete restrict,
  data jsonb not null,
  issued_at timestamptz not null default now()
);

-- ───────────────────────── proofs & production ──────────────────────
create table public.proofs (
  id uuid primary key default gen_random_uuid(),
  order_item_id uuid not null unique references public.order_items(id) on delete cascade,
  current_version integer not null default 0,
  created_at timestamptz not null default now()
);

create table public.proof_versions (
  id uuid primary key default gen_random_uuid(),
  proof_id uuid not null references public.proofs(id) on delete cascade,
  version integer not null,
  status text not null default 'pending_review'
    check (status in ('pending_review', 'changes_requested', 'approved', 'superseded')),
  design_version_id uuid not null references public.design_versions(id) on delete restrict,
  pdf_path text not null,
  preview_path text not null,
  note text not null default '',
  submitted_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (proof_id, version)
);

create table public.proof_approvals (
  id uuid primary key default gen_random_uuid(),
  proof_version_id uuid not null references public.proof_versions(id) on delete cascade,
  action text not null check (action in ('approved', 'changes_requested')),
  comment text not null default '',
  actor_id uuid references public.profiles(id) on delete set null,
  actor_name text not null,
  created_at timestamptz not null default now()
);
create index proof_approvals_version_idx on public.proof_approvals(proof_version_id);

create table public.production_jobs (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null unique references public.orders(id) on delete cascade,
  stage text not null default 'quote'
    check (stage in ('quote', 'order', 'artwork', 'proof', 'production', 'completed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index production_jobs_stage_idx on public.production_jobs(stage);

create table public.job_events (
  id uuid primary key default gen_random_uuid(),
  seq bigint generated always as identity, -- several events can share one transaction timestamp
  order_id uuid not null references public.orders(id) on delete cascade,
  from_stage text,
  to_stage text not null,
  note text not null default '',
  actor_id uuid references public.profiles(id) on delete set null,
  actor_name text not null default 'System',
  created_at timestamptz not null default now()
);
create index job_events_order_idx on public.job_events(order_id, created_at);

create table public.production_files (
  id uuid primary key default gen_random_uuid(),
  order_item_id uuid not null references public.order_items(id) on delete cascade,
  proof_version_id uuid not null references public.proof_versions(id) on delete restrict,
  csv_record_id uuid references public.csv_records(id) on delete set null,
  kind text not null check (kind in ('pdf', 'png', 'zip', 'csv_row')),
  file_name text not null,
  path text not null unique,
  size_bytes bigint not null check (size_bytes > 0),
  sha256 text not null,
  spec jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index production_files_item_idx on public.production_files(order_item_id, kind);

-- ───────────────────────── messaging & audit ────────────────────────
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  event text not null,
  title text not null,
  body text not null default '',
  link text not null default '',
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_user_idx on public.notifications(user_id, created_at desc);

-- status 'logged' = rendered and stored but NOT sent, because no provider is configured.
create table public.email_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete set null,
  event text not null,
  recipient text not null,
  subject text not null,
  html text not null,
  provider text not null,
  status text not null check (status in ('logged', 'sent', 'failed')),
  error text,
  created_at timestamptz not null default now()
);
create index email_events_created_idx on public.email_events(created_at desc);

create table public.contact_messages (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email text not null,
  topic text not null default '',
  message text not null,
  created_at timestamptz not null default now()
);

create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles(id) on delete set null,
  action text not null,
  entity text not null,
  entity_id text,
  detail jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index audit_logs_created_idx on public.audit_logs(created_at desc);

create table public.rate_limits (
  bucket text primary key,
  hits integer not null,
  resets_at timestamptz not null
);
