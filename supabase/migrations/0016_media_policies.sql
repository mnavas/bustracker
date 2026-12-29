-- Files: only the office may list or change them. Until 0.2.1 any signed-in parent could
-- replace a file and anyone could list them. ./bustracker sets the same rule after the
-- storage service starts; it is repeated here so that updating an old install closes it
-- too (the updater that runs is the old one). Safe to run again.
do $$ begin
  if to_regclass('storage.objects') is null then return; end if;
  execute 'drop policy if exists bt_media_read on storage.objects';
  execute 'drop policy if exists bt_media_write on storage.objects';
  execute 'drop policy if exists bt_media_admin on storage.objects';
  execute $p$create policy bt_media_admin on storage.objects for all to authenticated
    using (bucket_id='media' and auth.jwt()->'app_metadata'->>'role' = 'admin')
    with check (bucket_id='media' and auth.jwt()->'app_metadata'->>'role' = 'admin')$p$;
exception when insufficient_privilege or undefined_function or undefined_table or undefined_column then
  raise notice 'File rules are set when the storage service has started.';
end $$;
