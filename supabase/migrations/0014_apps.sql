-- 0014 — What the driver and parent apps need. Safe to run more than once
-- (./bustracker update re-applies 0011+).
--
--   pairing_code    one-time code that links a driver's phone (typed or scanned)
--   guardian_invite the office's invite for a parent: opens the account sign-up
--   email_code      6-digit codes emailed to parents (verify the address, reset password)
--   run_stop        + arrival_since (the dwell timer) and marked_by (gps / driver / guardian)
--   run_stop_geo    stop coordinates as plain lat/lng (server use only)

create table if not exists public.pairing_code (
  id              uuid primary key default gen_random_uuid(),
  code            text not null unique,
  driver_id       uuid not null references public.driver(id) on delete cascade,
  bus_id          uuid references public.bus(id) on delete set null,
  expires_at      timestamptz not null default now() + interval '15 minutes',
  used_at         timestamptz,
  used_by_device  uuid references public.device(id) on delete set null,
  created_at      timestamptz not null default now()
);

create table if not exists public.guardian_invite (
  id           uuid primary key default gen_random_uuid(),
  guardian_id  uuid not null references public.guardian(id) on delete cascade,
  code         text not null unique,
  expires_at   timestamptz not null default now() + interval '14 days',
  used_at      timestamptz,
  created_at   timestamptz not null default now()
);

create table if not exists public.email_code (
  id           uuid primary key default gen_random_uuid(),
  guardian_id  uuid not null references public.guardian(id) on delete cascade,
  purpose      text not null check (purpose in ('verify', 'reset')),
  code_hash    text not null,
  attempts     integer not null default 0,
  expires_at   timestamptz not null default now() + interval '20 minutes',
  used_at      timestamptz,
  created_at   timestamptz not null default now()
);

alter table public.run_stop add column if not exists arrival_since timestamptz;
alter table public.run_stop add column if not exists marked_by text;
alter table public.device   add column if not exists label text;
alter table public.notification add column if not exists title text;
alter table public.notification add column if not exists body text;

create index if not exists notification_guardian_idx on public.notification (guardian_id, created_at desc);
create index if not exists run_date_idx on public.run (service_date);
create index if not exists absence_student_date_idx on public.absence (student_id, service_date);
create index if not exists route_point_run_idx on public.route_point (run_id, seq);

create or replace view public.run_stop_geo with (security_invoker = true) as
  select id, run_id, ST_Y(stop_geog::geometry) as lat, ST_X(stop_geog::geometry) as lng
  from public.run_stop where stop_geog is not null;

-- Same rule as every table: admins only through the API; the apps go through the
-- server, which uses the service key and checks the device itself.
do $$
declare t text;
begin
  foreach t in array array['pairing_code', 'guardian_invite', 'email_code']
  loop
    execute format('alter table public.%I enable row level security;', t);
    execute format('drop policy if exists admin_all on public.%I;', t);
    execute format(
      $p$create policy admin_all on public.%I for all to authenticated
           using ((coalesce(current_setting('request.jwt.claims', true), '{}')::jsonb #>> '{app_metadata,role}') = 'admin')
           with check ((coalesce(current_setting('request.jwt.claims', true), '{}')::jsonb #>> '{app_metadata,role}') = 'admin');$p$, t);
    execute format('grant all on public.%I to authenticated, service_role;', t);
    execute format('revoke all on public.%I from anon;', t);
  end loop;
end $$;

revoke all on public.run_stop_geo from anon, authenticated;
grant select on public.run_stop_geo to service_role;

-- One more alert: a child who was expected at the school muster but didn't board.
alter table public.notification drop constraint if exists notification_kind_check;
alter table public.notification add constraint notification_kind_check check (kind in (
  'bus_approaching', 'child_boarded', 'child_dropped', 'child_missed', 'run_started', 'run_delayed',
  'run_cancelled', 'absence_ack', 'incident', 'admin_broadcast'));
