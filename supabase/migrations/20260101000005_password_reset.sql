-- A reset link gives permission to set one account's password once. It is never a login.
create table public.password_resets (
  token_hash text primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);
create index password_resets_user on public.password_resets (user_id);
alter table public.password_resets enable row level security;
revoke all on public.password_resets from anon, authenticated;
grant all on public.password_resets to service_role;

-- Logins made before this moment no longer count, on any device.
alter table public.profiles add column password_changed_at timestamptz;
