import { createClient } from "@/lib/supabase/server";
import type { User } from "@supabase/supabase-js";

/**
 * Only accounts marked admin may use the dashboard.
 *
 * "Signed in" is not enough: guardian (parent) accounts live in the same auth
 * service. Admins carry `app_metadata.role = "admin"`, which only the server's
 * service key can set (./bustracker install / add-admin); users can't change
 * their own app_metadata.
 */
export function isAdmin(user: User | null): boolean {
  return user?.app_metadata?.role === "admin";
}

/** The signed-in admin, or null. */
export async function getAdmin(): Promise<User | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return isAdmin(user) ? user : null;
}

/** Throw if there is no signed-in admin. Used to guard server actions and API routes. */
export async function requireUser() {
  const user = await getAdmin();
  if (!user) throw new Error("Unauthorized");
  return user;
}
