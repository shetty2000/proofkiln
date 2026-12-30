-- Private buckets. There are deliberately no storage.objects policies: browsers cannot
-- read or list anything directly. The server checks ownership, then issues short signed URLs.
do $$ begin
  if to_regclass('storage.buckets') is not null then
    insert into storage.buckets (id, name, public) values
      ('artwork', 'artwork', false),
      ('proofs', 'proofs', false),
      ('production', 'production', false)
    on conflict (id) do update set public = false;
  end if;
end $$;
