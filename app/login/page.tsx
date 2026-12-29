"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { BusMark, Icon } from "@/components/brand";

/** Turn the sign-in service's answers into words an office manager understands. */
function friendly(message: string): string {
  const m = message.toLowerCase();
  if (m.includes("invalid login") || m.includes("invalid credentials"))
    return "El correo y la contraseña no coinciden. Revísalos, o pide ayuda a quien instaló BusTracker.";
  if (m.includes("email not confirmed")) return "Esta cuenta todavía no está confirmada.";
  if (m.includes("fetch") || m.includes("network") || m.includes("load failed"))
    return "No se puede conectar con el servidor. ¿Está encendido? (./bustracker status)";
  if (m.includes("rate") || m.includes("too many")) return "Demasiados intentos. Espera un minuto.";
  return message;
}

function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(
    params.get("denied")
      ? "Esta cuenta no puede abrir el panel de la empresa. Entra con una cuenta de administrador."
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
        setError(friendly(error.message));
        setLoading(false);
        return;
      }
      router.push("/dashboard");
      router.refresh();
    } catch (err) {
      setError(friendly(err instanceof Error ? err.message : "network"));
      setLoading(false);
    }
  }

  return (
    <form onSubmit={onSubmit} style={{ display: "grid", gap: 16, marginTop: 26 }}>
      <label className="bt-field">
        <span>Correo</span>
        <input className="bt-input" type="email" autoComplete="email" autoFocus required value={email} onChange={(e) => setEmail(e.target.value)} />
      </label>
      <label className="bt-field">
        <span>Contraseña</span>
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
        {loading ? "Entrando…" : <>Entrar <Icon name="arrow" size={17} /></>}
      </button>
      <p className="bt-muted" style={{ fontSize: 12.5, margin: 0, lineHeight: 1.5 }}>
        ¿La olvidaste? En el servidor, <code>./bustracker add-admin</code> crea otra cuenta de administrador.
      </p>
    </form>
  );
}

const STOPS = [
  { name: "Ana", state: "En el colegio" },
  { name: "Mateo", state: "En el bus" },
  { name: "Lucía", state: "El bus llega en 3 min" },
  { name: "Tomás", state: "Sigue" },
];

/** The morning scene: one route, the bus moving stop to stop. */
function Scene() {
  const [step, setStep] = useState(1);
  useEffect(() => {
    const t = setInterval(() => setStep((s) => (s >= 3 ? 1 : s + 1)), 2600);
    return () => clearInterval(t);
  }, []);
  return (
    <div style={{ position: "relative", zIndex: 1, width: "100%", maxWidth: 470 }}>
      <div className="bt-eyebrow" style={{ color: "var(--accent)" }}>Transporte escolar</div>
      <h2 className="bt-display" style={{ fontSize: "clamp(28px, 3.1vw, 40px)", lineHeight: 1.1, margin: "12px 0 14px", color: "#fff" }}>
        Alguien vio subir<br />a cada niño.
      </h2>
      <p style={{ color: "var(--street-muted)", fontSize: 15.5, lineHeight: 1.6, margin: 0, maxWidth: 410 }}>
        Mira cada bus en vivo. Las familias saben cuándo está cerca, y una persona confirma quién sube y quién llega a casa.
      </p>

      <div
        style={{
          marginTop: 32, borderRadius: 18, background: "rgba(10, 15, 34, .72)", border: "1px solid var(--night-line)",
          padding: "16px 18px", boxShadow: "0 30px 60px -30px rgba(0,0,0,.8)", backdropFilter: "blur(6px)",
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 8, fontWeight: 700 }}>
            <span style={{ color: "var(--accent)" }}><Icon name="route" size={17} /></span> Ruta A · ida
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
          {STOPS.map((s, i) => {
            const state = i < step ? (i === 0 ? s.state : "En el bus") : i === step ? "El bus llega en 3 min" : "Sigue";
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
        <span><strong>El bus de Lucía llega en 3 minutos.</strong> <span style={{ color: "var(--street-muted)" }}>aviso a su familia</span></span>
      </div>
    </div>
  );
}

export default function LoginPage() {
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
              <div className="bt-muted" style={{ fontSize: 13.5 }}>Panel de la empresa</div>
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
