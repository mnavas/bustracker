"use client";

import { LangButton, useTx } from "@/components/lang";
import type { Tx } from "@/lib/i18n";
import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { BusMark, Icon } from "@/components/brand";

/** Turn the sign-in service's answers into words an office manager understands. */
function friendly(tx: Tx, message: string): string {
  const m = message.toLowerCase();
  if (m.includes("invalid login") || m.includes("invalid credentials"))
    return tx("El correo y la contraseña no coinciden. Revísalos, o pide ayuda a quien instaló BusTracker.", "The email and the password don't match. Check them, or ask whoever installed BusTracker for help.");
  if (m.includes("email not confirmed")) return tx("Esta cuenta todavía no está confirmada.", "This account isn't confirmed yet.");
  if (m.includes("fetch") || m.includes("network") || m.includes("load failed"))
    return tx("No se puede conectar con el servidor. ¿Está encendido? (./bustracker status)", "Can't connect to the server. Is it on? (./bustracker status)");
  if (m.includes("rate") || m.includes("too many")) return tx("Demasiados intentos. Espera un minuto.", "Too many attempts. Wait a minute.");
  return message;
}

function LoginForm() {
  const tx = useTx();
  const router = useRouter();
  const params = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(
    params.get("denied")
      ? tx("Esta cuenta no puede abrir el panel de la empresa. Entra con una cuenta de administrador.", "This account can't open the company dashboard. Sign in with an administrator account.")
      : null
  );
  const [loading, setLoading] = useState(false);

  // A non-admin who was turned away is still signed in: sign them out quietly.
  useEffect(() => {
    if (params.get("denied")) createClient().auth.signOut();
  }, [params]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const { error } = await createClient().auth.signInWithPassword({ email, password });
      if (error) {
        setError(friendly(tx, error.message));
        setLoading(false);
        return;
      }
      router.push("/dashboard");
      router.refresh();
    } catch (err) {
      setError(friendly(tx, err instanceof Error ? err.message : "network"));
      setLoading(false);
    }
  }

  return (
    <form onSubmit={onSubmit} style={{ display: "grid", gap: 16, marginTop: 26 }}>
      <label className="bt-field">
        <span>{tx("Correo", "Email")}</span>
        <input className="bt-input" type="email" autoComplete="email" autoFocus required value={email} onChange={(e) => setEmail(e.target.value)} />
      </label>
      <label className="bt-field">
        <span>{tx("Contraseña", "Password")}</span>
        <input className="bt-input" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
      </label>

      {error && (
        <div
          role="alert"
          className="bt-in"
          style={{
            display: "flex", gap: 10, alignItems: "flex-start", background: "var(--stop-soft)", color: "#8f2a2a",
            borderRadius: 11, padding: "11px 13px", fontSize: 13.5, lineHeight: 1.45,
          }}
        >
          <span style={{ marginTop: 1 }}><Icon name="lock" size={16} /></span>
          {error}
        </div>
      )}

      <button className="bt-btn" type="submit" disabled={loading} style={{ padding: "13px 16px", fontSize: 15, marginTop: 4 }}>
        {loading ? tx("Entrando…", "Signing in…") : <>{tx("Entrar ", "Sign in ")}<Icon name="arrow" size={17} /></>}
      </button>
      <p className="bt-muted" style={{ fontSize: 12.5, margin: 0, lineHeight: 1.5 }}>
        {tx("¿La olvidaste? En el servidor, ", "Forgot it? On the server, ")}<code>./bustracker add-admin</code>{tx(" crea otra cuenta de administrador.", " makes another administrator account.")}
      </p>
      <LangButton />
    </form>
  );
}

const STOPS = (tx: Tx) => [
  { name: "Ana", state: tx("En el colegio", "At school") },
  { name: "Mateo", state: tx("En el bus", "On the bus") },
  { name: "Lucía", state: tx("El bus llega en 3 min", "The bus arrives in 3 min") },
  { name: "Tomás", state: tx("Sigue", "Next") },
];

/** The morning scene: one route, the bus moving stop to stop. */
function Scene() {
  const tx = useTx();
  const [step, setStep] = useState(1);
  useEffect(() => {
    const t = setInterval(() => setStep((s) => (s >= 3 ? 1 : s + 1)), 2600);
    return () => clearInterval(t);
  }, []);
  return (
    <div style={{ position: "relative", zIndex: 1, width: "100%", maxWidth: 470 }}>
      <div className="bt-eyebrow" style={{ color: "var(--accent)" }}>{tx("Transporte escolar", "School transport")}</div>
      <h2 className="bt-display" style={{ fontSize: "clamp(28px, 3.1vw, 40px)", lineHeight: 1.1, margin: "12px 0 14px", color: "#fff" }}>
        {tx("Alguien vio subir", "Somebody saw every")}<br />{tx("a cada estudiante.", "student get on.")}
      </h2>
      <p style={{ color: "var(--street-muted)", fontSize: 15.5, lineHeight: 1.6, margin: 0, maxWidth: 410 }}>
        {tx("Mira cada bus en vivo. Las familias saben cuándo está cerca, y una persona confirma quién sube y quién llega a casa.", "See every bus live. Families know when it's near, and a person confirms who gets on and who gets home.")}
      </p>

      <div
        style={{
          marginTop: 32, borderRadius: 18, background: "rgba(10, 15, 34, .72)", border: "1px solid var(--night-line)",
          padding: "16px 18px", boxShadow: "0 30px 60px -30px rgba(0,0,0,.8)", backdropFilter: "blur(6px)",
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 8, fontWeight: 700 }}>
            <span style={{ color: "var(--accent)" }}><Icon name="route" size={17} /></span>{tx(" Ruta A · ida", " Route A · to school")}
          </span>
          <span className="bt-plate" style={{ transform: "scale(.9)" }}>GAB-1234</span>
        </div>
        <div style={{ position: "relative", margin: "18px 6px 6px" }}>
          <div className="bt-route-line" />
          <div style={{ position: "absolute", inset: 0, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            {[0, 1, 2, 3].map((i) => (
              <span
                key={i}
                style={{
                  width: 12, height: 12, borderRadius: 99,
                  background: i < step ? "var(--accent)" : "#0b1128",
                  border: "2px solid var(--accent)", transition: "background .4s",
                }}
              />
            ))}
          </div>
          <div
            style={{
              position: "absolute", top: -22, left: `calc(${(step / 3) * 100}% - ${step === 3 ? 20 : 8}px)`,
              transition: "left 1.6s cubic-bezier(.4,0,.2,1)", color: "var(--accent)",
            }}
          >
            <Icon name="bus" size={20} />
          </div>
        </div>
        <div style={{ display: "grid", gap: 2, marginTop: 14 }}>
          {STOPS(tx).map((s, i) => {
            const state = i < step ? (i === 0 ? s.state : tx("En el bus", "On the bus")) : i === step ? tx("El bus llega en 3 min", "The bus arrives in 3 min") : tx("Sigue", "Next");
            const tone = i < step ? "#4fd197" : i === step ? "var(--accent)" : "var(--street-muted)";
            return (
              <div key={s.name} style={{ display: "flex", alignItems: "center", gap: 10, padding: "6px 4px", fontSize: 14 }}>
                <span style={{ width: 8, height: 8, borderRadius: 99, background: tone }} />
                <span style={{ color: "var(--street-ink)" }}>{s.name}</span>
                <span style={{ marginLeft: "auto", color: tone, fontSize: 13 }}>{state}</span>
              </div>
            );
          })}
        </div>
      </div>

      <div
        style={{
          display: "flex", gap: 10, alignItems: "center", marginTop: 14, padding: "10px 14px", borderRadius: 14,
          background: "rgba(255,255,255,.06)", border: "1px solid var(--night-line)", fontSize: 13.5, maxWidth: 380,
        }}
      >
        <span style={{ color: "var(--accent)" }}><Icon name="bell" size={17} /></span>
        <span><strong>{tx("El bus de Lucía llega en 3 minutos.", "Lucía's bus arrives in 3 minutes.")}</strong> <span style={{ color: "var(--street-muted)" }}>{tx("aviso a su familia", "alert to the family")}</span></span>
      </div>
    </div>
  );
}

export default function LoginPage() {
  const tx = useTx();
  return (
    <main className="bt-login">
      <section className="bt-login-scene bt-stage">
        <Scene />
        <div className="bt-stripe" style={{ position: "absolute", left: 0, right: 0, bottom: 0 }} />
      </section>
      <section className="bt-login-form">
        <div style={{ width: "100%", maxWidth: 380 }} className="bt-in">
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <BusMark size={44} />
            <div>
              <h1 className="bt-display" style={{ fontSize: 24, margin: 0 }}>
                Bus<span style={{ color: "var(--accent-strong)" }}>Tracker</span>
              </h1>
              <div className="bt-muted" style={{ fontSize: 13.5 }}>{tx("Panel de la empresa", "Company dashboard")}</div>
            </div>
          </div>
          <Suspense>
            <LoginForm />
          </Suspense>
        </div>
      </section>
    </main>
  );
}
