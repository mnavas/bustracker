/* The language of this request (server only). See lib/i18n.ts. */
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { createAdminClient } from "@/lib/supabase/admin";
import { LANG_COOKIE, isLang, langFrom, makeTx, type Lang, type Tx } from "@/lib/i18n";

/** Picked with the button on the page. */
async function pickedLang(): Promise<Lang | null> {
  const c = (await cookies()).get(LANG_COOKIE)?.value;
  return isLang(c) ? c : null;
}
/** What this person's phone or browser asks for. null: it didn't say. */
export async function askedLang(): Promise<Lang | null> {
  try {
    const c = await pickedLang();
    if (c) return c;
    return langFrom((await headers()).get("accept-language"));
  } catch { return null; }   // not inside a request (the server's own timers)
}
/** Families, companions and the phone apps. */
export const getLang = async (): Promise<Lang> => (await askedLang()) ?? "es";
export const getTx = async (): Promise<Tx> => makeTx(await getLang());

/** The language the office chose in Ajustes. null: not chosen yet. */
export async function companyLang(): Promise<Lang | null> {
  const { data } = await createAdminClient().from("company").select("language").limit(1).maybeSingle();
  return isLang(data?.language) ? data.language : null;
}
/** The dashboard: the button in this browser, else what the office chose, else the browser's language. */
export const officeLang = cache(async (): Promise<Lang> => (await pickedLang()) ?? (await companyLang()) ?? (await getLang()));
export const officeTx = async (): Promise<Tx> => makeTx(await officeLang());
