-- 0017 — Spanish and English.
-- Safe to run more than once (./bustracker update re-applies 0011+).

-- The office's language. Empty: the browser's, until someone chooses in Ajustes.
-- Companies that were already working keep reading Spanish after the update.
do $$ begin
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'company' and column_name = 'language') then
    alter table public.company add column language text check (language in ('es', 'en'));
    update public.company set language = 'es';
  end if;
end $$;

-- What each family's phone reads, so its alerts arrive in that language.
alter table public.device add column if not exists lang text check (lang in ('es', 'en'));

notify pgrst, 'reload schema';
