/* Two languages, side by side: every sentence is written in Spanish and English where
   it is used, tx("Guardar", "Save"). A missing one doesn't compile.

   Who decides the language:
   - the office: Ajustes → Idioma (until it's chosen, the browser's language)
   - families, companions and the phone apps: their own phone, or the button on the page */

export type Lang = "es" | "en";
/** Picks one: tx("Guardar", "Save"). */
export type Tx = (es: string, en: string) => string;
export const makeTx = (lang: Lang): Tx => (es, en) => (lang === "en" ? en : es);

export const LANG_COOKIE = "bt_lang";
export const isLang = (v: unknown): v is Lang => v === "es" || v === "en";

/** From an Accept-Language header. null: the phone or browser didn't say. */
export function langFrom(header: string | null | undefined): Lang | null {
  const first = (header ?? "").split(",").map((p) => p.trim().slice(0, 2).toLowerCase()).filter((p) => /^[a-z]{2}$/.test(p));
  if (!first.length) return null;
  const known = first.find((p) => isLang(p) || p === "pt");
  return known === "en" || !known ? "en" : "es";   // Portuguese readers get Spanish, the rest English
}
