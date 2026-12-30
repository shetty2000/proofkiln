-- Moves an existing database to the product's current name. A business name typed in the console is left alone.
update public.settings
set value = to_jsonb('Proofkiln'::text)
where key = 'business_name' and value #>> '{}' in ('PrintForge', 'Print Forge');
