-- 0012 — Map coordinates for the dashboard. Safe to run more than once.
--
-- The API returns geography columns as hex WKB, which a map can't use. These views
-- expose plain lat/lng. They are SECURITY INVOKER, so the row-level security of the
-- underlying table applies to whoever asks (admin_all for signed-in admins, nothing
-- for anon), and anon's grant on them is revoked anyway: student homes are the most
-- sensitive data in the system (docs/privacy-and-safety.md).

create or replace view public.school_geo with (security_invoker = true) as
  select id, ST_Y(geog::geometry) as lat, ST_X(geog::geometry) as lng
  from public.school where geog is not null;

create or replace view public.student_geo with (security_invoker = true) as
  select id, ST_Y(home_geog::geometry) as lat, ST_X(home_geog::geometry) as lng
  from public.student where home_geog is not null;

create or replace view public.route_stop_geo with (security_invoker = true) as
  select id, ST_Y(stop_geog::geometry) as lat, ST_X(stop_geog::geometry) as lng
  from public.route_stop where stop_geog is not null;

-- Live positions for the dashboard map: one row per bus that has reported.
create or replace function public.bus_positions()
returns table (
  bus_id uuid, plate text, lat double precision, lng double precision,
  speed numeric, on_run boolean, route_name text, leg text, updated_at timestamptz
) language sql stable security invoker as $$
  select bp.bus_id, b.plate,
         ST_Y(bp.geog::geometry), ST_X(bp.geog::geometry),
         bp.speed, bp.on_run, r.name, ru.leg, bp.updated_at
  from public.bus_position bp
  join public.bus b on b.id = bp.bus_id
  left join public.run ru on ru.id = bp.run_id
  left join public.route r on r.id = ru.route_id;
$$;

revoke all on public.school_geo, public.student_geo, public.route_stop_geo from anon;
revoke all on function public.bus_positions() from anon, public;
grant select on public.school_geo, public.student_geo, public.route_stop_geo to authenticated, service_role;
grant execute on function public.bus_positions() to authenticated, service_role;
