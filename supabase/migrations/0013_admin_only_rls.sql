-- 0013 — Only ADMIN accounts get full access. Safe to run more than once.
--
-- 0008 gave every signed-in account (role `authenticated`) full access to every
-- table. That was fine while only admins could sign in, but guardian (parent)
-- accounts use the same auth service: any of them could have read every child's
-- name, home and care notes through the API. Now the full-access policy requires
-- the admin mark that only the server can set (app_metadata.role = 'admin', see
-- lib/auth.ts). Guardian- and driver-scoped policies come with the apps
-- (0008's TODO); until then non-admin accounts see nothing.

do $$
declare t text;
begin
  foreach t in array array[
    'company','school','driver','monitor','bus',
    'guardian','student','student_guardian',
    'route','route_stop','contract','route_schedule','school_calendar',
    'device','push_token',
    'run','bus_position','route_point','run_stop','absence','geofence_event',
    'incident','notification'
  ]
  loop
    execute format('drop policy if exists admin_all on %I;', t);
    execute format(
      $p$create policy admin_all on %I for all to authenticated
           using ((coalesce(current_setting('request.jwt.claims', true), '{}')::jsonb #>> '{app_metadata,role}') = 'admin')
           with check ((coalesce(current_setting('request.jwt.claims', true), '{}')::jsonb #>> '{app_metadata,role}') = 'admin');$p$, t);
  end loop;
end $$;
