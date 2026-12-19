import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

// Server Supabase client. Prefers the internal Kong URL when running in Docker,
// falling back to the public URL for local `next dev`.
const SUPABASE_URL =
  process.env.SUPABASE_INTERNAL_URL || process.env.NEXT_PUBLIC_SUPABASE_URL!;
const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

/**
 * The sign-in cookie's name. Supabase names it after the API's hostname
 * (`sb-<first part>-auth-token`). The browser signs in through the public address
 * (192.168.x.x:8000 → `sb-192-…`) while this server talks to `kong:8000`
 * (→ `sb-kong-…`). Left to the default, the server never finds the session and
 * every sign-in bounces back to /login. So always use the browser's name.
 */
export const AUTH_COOKIE = {
  name: `sb-${new URL(process.env.NEXT_PUBLIC_SUPABASE_URL!).hostname.split(".")[0]}-auth-token`,
};

export async function createClient() {
  const cookieStore = await cookies();

  return createServerClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    cookieOptions: AUTH_COOKIE,
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options)
          );
        } catch {
          // Called from a Server Component — cookie writes are handled by the
          // browser client / login flow instead. Safe to ignore here.
        }
      },
    },
  });
}
