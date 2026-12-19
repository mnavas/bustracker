-- 0011 — Admin role on accounts. Safe to run more than once (./bustracker update re-runs 0011+).
--
-- The dashboard now requires app_metadata.role = 'admin' (lib/auth.ts), not just
-- "signed in": guardian (parent) accounts will share the auth service. Before this, every
-- account was an admin (only admins could be created), so on the first upgrade we
-- mark all existing accounts admin, plus give them the 'authenticated' role their
-- tokens were missing. Skipped on a brand-new database (auth.users doesn't exist
-- yet; the installer creates the admin with the role already set).
DO $$
BEGIN
  IF to_regclass('auth.users') IS NULL THEN
    RETURN;
  END IF;
  UPDATE auth.users SET role = 'authenticated' WHERE coalesce(role, '') = '';
  UPDATE auth.users SET aud  = 'authenticated' WHERE coalesce(aud, '')  = '';
  -- Only once: as soon as any admin exists, new accounts are never promoted here.
  IF NOT EXISTS (SELECT 1 FROM auth.users WHERE raw_app_meta_data->>'role' = 'admin') THEN
    UPDATE auth.users
       SET raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"role":"admin"}'::jsonb;
  END IF;
END $$;
