"use client";

/* The language for everything drawn in the browser. See lib/i18n.ts. */
import { createContext, useContext, useEffect, useMemo } from "react";
import { LANG_COOKIE, makeTx, type Lang, type Tx } from "@/lib/i18n";

const Ctx = createContext<Lang>("es");

export function LangProvider({ lang, children }: { lang: Lang; children: React.ReactNode }) {
  useEffect(() => { document.documentElement.lang = lang; }, [lang]);
  return <Ctx.Provider value={lang}>{children}</Ctx.Provider>;
}
export const useLang = () => useContext(Ctx);
export function useTx(): Tx {
  const lang = useContext(Ctx);
  return useMemo(() => makeTx(lang), [lang]);
}

/** Says "English" to whoever reads Spanish, and "Español" to whoever reads English. */
export function LangButton({ className = "bt-lang", short = false }: { className?: string; short?: boolean }) {
  const other: Lang = useLang() === "es" ? "en" : "es";
  const change = () => {
    document.cookie = `${LANG_COOKIE}=${other}; path=/; max-age=31536000; samesite=lax`;
    location.reload();   // the server answers in this language too
  };
  const name = other === "en" ? "English" : "Español";
  return <button type="button" className={className} lang={other} title={name} aria-label={name} onClick={change}>{short ? other.toUpperCase() : name}</button>;
}
