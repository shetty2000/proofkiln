-- Business invariants that must hold no matter which code path writes, then RLS.

create or replace function public.touch_updated_at() returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at := now(); return new; end $$;

do $$ declare t text; begin
  foreach t in array array['profiles','product_categories','products','templates','customer_designs',
                           'csv_imports','saved_configurations','orders','production_jobs'] loop
    execute format('create trigger touch before update on public.%I for each row execute function public.touch_updated_at()', t);
  end loop;
end $$;

-- Every auth user gets a customer profile. The role is never read from sign-up metadata.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, email, full_name, company)
  values (new.id, new.email, coalesce(new.raw_user_meta_data ->> 'full_name', ''),
          coalesce(new.raw_user_meta_data ->> 'company', ''))
  on conflict (id) do nothing;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles p
                 where p.id = (select auth.uid()) and p.role = 'admin' and p.status = 'active')
$$;
create or replace function public.is_active_user() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.status = 'active')
$$;
create or replace function public.owns_order(oid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.orders o where o.id = oid and o.user_id = (select auth.uid()))
$$;
create or replace function public.owns_order_item(iid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.order_items i join public.orders o on o.id = i.order_id
                 where i.id = iid and o.user_id = (select auth.uid()))
$$;

-- ── Approval gate ──────────────────────────────────────────────────
-- Production files can only be recorded against an approved proof of the same item.
create or replace function public.require_approved_proof() returns trigger
language plpgsql set search_path = '' as $$
begin
  if not exists (
    select 1 from public.proof_versions v join public.proofs p on p.id = v.proof_id
    where v.id = new.proof_version_id and v.status = 'approved' and p.order_item_id = new.order_item_id
  ) then
    raise exception 'PROOF_NOT_APPROVED: production files require an approved proof' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger production_files_gate before insert or update on public.production_files
  for each row execute function public.require_approved_proof();

create or replace function public.order_unlocked(oid uuid) returns boolean
language sql stable set search_path = '' as $$
  select exists (select 1 from public.order_items where order_id = oid)
     and not exists (
       select 1 from public.order_items i
       where i.order_id = oid and not exists (
         select 1 from public.proofs p join public.proof_versions v on v.proof_id = p.id
         where p.order_item_id = i.id and v.version = p.current_version and v.status = 'approved'))
$$;

-- ── Pipeline: one step forward at a time; the only step back is proof → artwork ──
create or replace function public.guard_job_stage() returns trigger
language plpgsql set search_path = '' as $$
declare
  stages constant text[] := array['quote','order','artwork','proof','production','completed'];
  a int := array_position(stages, old.stage);
  b int := array_position(stages, new.stage);
begin
  if a = b then return new; end if;
  if not (b = a + 1 or (old.stage = 'proof' and new.stage = 'artwork')) then
    raise exception 'INVALID_TRANSITION: % to % is not allowed', old.stage, new.stage using errcode = 'P0001';
  end if;
  if new.stage = 'order' and not exists (
    select 1 from public.mock_payments m where m.order_id = new.order_id and m.status = 'succeeded') then
    raise exception 'PAYMENT_REQUIRED: order has no successful payment' using errcode = 'P0001';
  end if;
  if new.stage in ('production','completed') and not public.order_unlocked(new.order_id) then
    raise exception 'PROOF_NOT_APPROVED: every item needs an approved proof' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger production_jobs_guard before update of stage on public.production_jobs
  for each row execute function public.guard_job_stage();

-- ── Append-only history ────────────────────────────────────────────
create or replace function public.block_mutation() returns trigger
language plpgsql set search_path = '' as $$
begin raise exception 'IMMUTABLE: % rows cannot be changed', tg_table_name using errcode = 'P0001'; end $$;
create trigger proof_approvals_immutable before update on public.proof_approvals
  for each row when (old.action is distinct from new.action or old.comment is distinct from new.comment
    or old.actor_name is distinct from new.actor_name or old.created_at is distinct from new.created_at
    or old.proof_version_id is distinct from new.proof_version_id)
  execute function public.block_mutation();
create trigger proof_approvals_no_delete before delete on public.proof_approvals
  for each row execute function public.block_mutation();
create trigger design_versions_immutable before update on public.design_versions
  for each row when (old.doc is distinct from new.doc or old.upload_id is distinct from new.upload_id
    or old.version is distinct from new.version or old.design_id is distinct from new.design_id)
  execute function public.block_mutation();
create trigger pricing_snapshots_immutable before update on public.pricing_snapshots
  for each row execute function public.block_mutation();

-- An approved proof version is frozen; a pending one may be decided or superseded.
create or replace function public.guard_proof_version() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.status in ('approved') then
    raise exception 'IMMUTABLE: approved proof versions cannot be changed' using errcode = 'P0001';
  end if;
  if old.pdf_path <> new.pdf_path or old.preview_path <> new.preview_path
     or old.version <> new.version or old.design_version_id <> new.design_version_id then
    raise exception 'IMMUTABLE: proof files cannot be replaced, add a new version' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger proof_versions_guard before update on public.proof_versions
  for each row execute function public.guard_proof_version();

-- ───────────────────────── privileges + RLS ─────────────────────────
-- Supabase exposes `public` over its REST API, so grants are explicit and minimal.
-- Transactional writes (orders, payments, proofs, production) have NO client grant at
-- all: they only happen through server code that has already checked the caller.
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
grant usage on schema public to anon, authenticated, service_role;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;

do $$ declare t record; begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t.tablename);
  end loop;
end $$;

-- public catalogue
grant select on public.product_categories, public.materials, public.products, public.product_materials,
  public.product_options, public.pricing_rules, public.volume_discounts, public.templates,
  public.template_placeholders, public.settings to anon, authenticated;

create policy read_active on public.product_categories for select using (is_active or public.is_admin());
create policy read_active on public.materials for select using (is_active or public.is_admin());
create policy read_active on public.products for select using (status = 'active' or public.is_admin());
create policy read_active on public.product_materials for select using (true);
create policy read_active on public.product_options for select using (true);
create policy read_active on public.pricing_rules for select using (true);
create policy read_active on public.volume_discounts for select using (true);
create policy read_active on public.templates for select using (is_active or public.is_admin());
create policy read_active on public.template_placeholders for select using (true);
create policy read_public on public.settings for select using (is_public or public.is_admin());

-- profile: owner may read, and edit contact fields only (column grant keeps role/status out of reach)
grant select on public.profiles to authenticated;
grant update (full_name, phone, company, billing) on public.profiles to authenticated;
create policy own_read on public.profiles for select to authenticated
  using (id = (select auth.uid()) or public.is_admin());
create policy own_update on public.profiles for update to authenticated
  using (id = (select auth.uid()) and public.is_active_user()) with check (id = (select auth.uid()));

-- customer-owned, readable by owner or admin
do $$ declare t text; begin
  foreach t in array array['uploaded_files','customer_designs','csv_imports','saved_configurations','orders','notifications'] loop
    execute format('grant select on public.%I to authenticated', t);
    execute format('create policy own_read on public.%I for select to authenticated using (user_id = (select auth.uid()) or public.is_admin())', t);
  end loop;
end $$;

grant select on public.design_versions, public.csv_records, public.order_items, public.order_configurations,
  public.pricing_snapshots, public.mock_payments, public.invoices, public.proofs, public.proof_versions,
  public.proof_approvals, public.production_jobs, public.job_events to authenticated;

create policy own_read on public.design_versions for select to authenticated using (
  exists (select 1 from public.customer_designs d where d.id = design_id));
create policy own_read on public.csv_records for select to authenticated using (
  exists (select 1 from public.csv_imports c where c.id = import_id));
create policy own_read on public.order_items for select to authenticated using (public.owns_order(order_id) or public.is_admin());
create policy own_read on public.order_configurations for select to authenticated using (public.owns_order_item(order_item_id) or public.is_admin());
create policy own_read on public.pricing_snapshots for select to authenticated using (public.owns_order_item(order_item_id) or public.is_admin());
create policy own_read on public.mock_payments for select to authenticated using (public.owns_order(order_id) or public.is_admin());
create policy own_read on public.invoices for select to authenticated using (public.owns_order(order_id) or public.is_admin());
create policy own_read on public.proofs for select to authenticated using (public.owns_order_item(order_item_id) or public.is_admin());
create policy own_read on public.proof_versions for select to authenticated using (
  exists (select 1 from public.proofs p where p.id = proof_id));
create policy own_read on public.proof_approvals for select to authenticated using (
  exists (select 1 from public.proof_versions v where v.id = proof_version_id));
create policy own_read on public.production_jobs for select to authenticated using (public.owns_order(order_id) or public.is_admin());
create policy own_read on public.job_events for select to authenticated using (public.owns_order(order_id) or public.is_admin());

-- admin-only: customers have no policy here, so these always read as empty for them
grant select on public.production_files, public.email_events, public.audit_logs, public.contact_messages,
  public.roles, public.organizations to authenticated;
create policy admin_read on public.production_files for select to authenticated using (public.is_admin());
create policy admin_read on public.email_events for select to authenticated using (public.is_admin());
create policy admin_read on public.audit_logs for select to authenticated using (public.is_admin());
create policy admin_read on public.contact_messages for select to authenticated using (public.is_admin());
create policy admin_read on public.roles for select to authenticated using (public.is_admin());
create policy admin_read on public.organizations for select to authenticated using (public.is_admin());

-- trigger helpers are not an API
revoke execute on function public.handle_new_user() from public;
revoke execute on function public.owns_order(uuid), public.owns_order_item(uuid), public.is_admin(),
  public.is_active_user(), public.order_unlocked(uuid) from public;
grant execute on function public.is_admin() to anon, authenticated, service_role;
grant execute on function public.owns_order(uuid), public.owns_order_item(uuid),
  public.is_active_user(), public.order_unlocked(uuid) to authenticated, service_role;
