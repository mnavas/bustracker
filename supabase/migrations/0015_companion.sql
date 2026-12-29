-- 0015 — The companion's page, human confirmation, closed-phone alerts.
-- Safe to run more than once (./bustracker update re-applies 0011+).

-- The adult who rides with the children gets their own phone link.
alter table public.device add column if not exists monitor_id uuid references public.monitor(id) on delete cascade;
alter table public.device drop constraint if exists device_kind_check;
alter table public.device add constraint device_kind_check check (kind in ('driver', 'guardian', 'monitor'));
alter table public.device drop constraint if exists device_check;
alter table public.device add constraint device_check check (
  (kind = 'driver' and driver_id is not null) or
  (kind = 'guardian' and guardian_id is not null) or
  (kind = 'monitor' and monitor_id is not null));

alter table public.pairing_code add column if not exists monitor_id uuid references public.monitor(id) on delete cascade;
alter table public.pairing_code alter column driver_id drop not null;
alter table public.pairing_code drop constraint if exists pairing_code_who;
alter table public.pairing_code add constraint pairing_code_who check (num_nonnulls(driver_id, monitor_id) = 1);

-- A run closed by the server because nobody ended it (not by the driver).
alter table public.run add column if not exists auto_closed boolean not null default false;

-- Browsers that asked for alerts with the page closed (Web Push).
create table if not exists public.web_push (
  id          uuid primary key default gen_random_uuid(),
  device_id   uuid not null references public.device(id) on delete cascade,
  endpoint    text not null unique,
  p256dh      text not null,
  auth        text not null,
  created_at  timestamptz not null default now(),
  last_ok_at  timestamptz
);
create index if not exists web_push_device_idx on public.web_push (device_id);

-- Keys this server makes for itself (the Web Push identity). Server only: no
-- policy, so not even a signed-in admin reads it through the API.
create table if not exists public.server_secret (
  name        text primary key,
  value       jsonb not null,
  created_at  timestamptz not null default now()
);

alter table public.web_push enable row level security;
alter table public.server_secret enable row level security;
revoke all on public.web_push, public.server_secret from anon, authenticated;
grant all on public.web_push, public.server_secret to service_role;

-- A day without service for every school was allowed twice (NULLs never collide).
create unique index if not exists school_calendar_all_idx on public.school_calendar (service_date) where school_id is null;

create index if not exists device_monitor_idx on public.device (monitor_id) where monitor_id is not null;
create index if not exists run_open_idx on public.run (service_date) where status in ('boarding', 'active');

-- The invented child that installs up to 0.2.1 started with. Only when it is exactly
-- as shipped: never rode, no account, no invitation, nothing added around it.
do $$
declare v_school uuid; v_student uuid; v_guardian uuid;
begin
  select s.id, s.school_id into v_student, v_school from public.student s join public.school c on c.id = s.school_id
   where s.name = 'Ana Pérez' and s.care_notes = 'Peanut allergy' and s.home_address = 'Calle Los Ceibos 45'
     and c.name = 'Colegio Demo' and c.address = 'Av. Principal 100';
  select id into v_guardian from public.guardian where email = 'maria@example.com' and phone = '+593990000002' and auth_user_id is null;
  if v_student is null or v_guardian is null then return; end if;
  if exists (select 1 from public.run r join public.route t on t.id = r.route_id where t.school_id = v_school)
     or exists (select 1 from public.run_stop where student_id = v_student)
     or exists (select 1 from public.guardian_invite where guardian_id = v_guardian)
     or (select count(*) from public.student where school_id = v_school) > 1
     or (select count(*) from public.route where school_id = v_school) <> 2
     or exists (select 1 from public.route_stop s join public.route t on t.id = s.route_id where t.school_id = v_school and s.student_id <> v_student)
     or (select count(*) from public.student_guardian where student_id = v_student or guardian_id = v_guardian) <> 1
  then return; end if;
  delete from public.contract where student_id = v_student;
  delete from public.route where school_id = v_school;
  delete from public.student where id = v_student;
  delete from public.guardian where id = v_guardian;
  delete from public.school where id = v_school;
  delete from public.bus where plate = 'GAB-1234' and make = 'Toyota' and model = 'Hiace'
    and not exists (select 1 from public.run) and not exists (select 1 from public.route where default_bus_id = bus.id);
  delete from public.driver d where d.name = 'Carlos Ruiz' and d.phone = '+593990000001'
    and not exists (select 1 from public.device where driver_id = d.id)
    and not exists (select 1 from public.route where default_driver_id = d.id)
    and not exists (select 1 from public.bus where current_driver_id = d.id);
end $$;

-- A run's trail as plain lat/lng, thinned to about 1,000 points (the API's row limit).
create or replace function public.run_trail(p_run uuid)
returns table (lat double precision, lng double precision) language sql stable security invoker as $$
  with n as (select greatest(1, ceil(count(*) / 900.0))::int as step from public.route_point where run_id = p_run)
  select ST_Y(t.geog::geometry), ST_X(t.geog::geometry)
  from (select geog, at, row_number() over (order by at, seq) as i, count(*) over () as total from public.route_point where run_id = p_run) t, n
  where t.i % n.step = 0 or t.i in (1, t.total) order by t.at;
$$;
revoke all on function public.run_trail(uuid) from public, anon, authenticated;
grant execute on function public.run_trail(uuid) to service_role;

-- Starting a run saves the run and its children together, or nothing. When the driver and the companion
-- press Start at the same moment, the second one waits here and gets the first one's run, list included.
create or replace function public.open_run(p_run jsonb, p_stops jsonb)
returns table (run_id uuid, made boolean)
language plpgsql security definer set search_path = public, extensions as $$
declare rid uuid;
begin
  insert into run as r (route_id, bus_id, driver_id, service_date, leg, status, started_at)
  values ((p_run->>'route_id')::uuid, (p_run->>'bus_id')::uuid, (p_run->>'driver_id')::uuid,
          (p_run->>'service_date')::date, p_run->>'leg', p_run->>'status', now())
  on conflict (route_id, service_date, leg) do update
    set bus_id = excluded.bus_id, driver_id = excluded.driver_id, status = excluded.status, started_at = excluded.started_at
    where r.status not in ('boarding', 'active', 'completed')
  returning r.id into rid;

  if rid is null then
    return query select r.id, false from run r
      where r.route_id = (p_run->>'route_id')::uuid and r.service_date = (p_run->>'service_date')::date and r.leg = p_run->>'leg';
    return;
  end if;

  delete from run_stop s where s.run_id = rid;
  insert into run_stop (run_id, student_id, seq, stop_geog, status, exception_id)
  select rid, (x->>'student_id')::uuid, (x->>'seq')::int, (x->>'stop_geog')::geography, x->>'status', (x->>'exception_id')::uuid
  from jsonb_array_elements(p_stops) x;
  return query select rid, true;
end $$;
revoke all on function public.open_run(jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.open_run(jsonb, jsonb) to service_role;
