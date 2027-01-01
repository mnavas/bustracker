"use client";

/* The two ways a phone joins: a driver's one-time code (15 minutes) and a parent's
   invite (14 days). Both show a QR to scan, the code to type, and the link. */

import { useEffect, useState } from "react";
import { inviteGuardian, makeCompanionCode, makeDriverCode, type CodeResult } from "@/lib/actions";
import { Icon } from "@/components/brand";
import { PrintButton } from "@/components/forms";

function useLeft(until: string | null) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!until) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [until]);
  return until ? Math.max(0, Math.round((new Date(until).getTime() - now) / 1000)) : null;
}
const fmt = (s: number) => {
  const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60);
  return d > 0 ? `${d} día${d === 1 ? "" : "s"}` : h > 0 ? `${h} h ${m} min` : `${m}:${String(s % 60).padStart(2, "0")}`;
};

function CodeView({ r, title, subtitle, steps, onAgain }: { r: CodeResult; title: string; subtitle: string; steps: React.ReactNode[]; onAgain: () => void }) {
  const left = useLeft(r.expiresAt);
  const expired = left === 0;
  const [copied, setCopied] = useState(false);
  return (
    <div className="bt-print bt-in" style={{ display: "flex", gap: 24, flexWrap: "wrap", alignItems: "center", background: "var(--night)", color: "var(--street-ink)", borderRadius: 16, padding: 22, marginTop: 14 }}>
      <div style={{ background: "#fff", padding: 10, borderRadius: 14, opacity: expired ? 0.25 : 1, boxShadow: "0 0 0 6px rgba(246,185,0,.25)" }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={r.qrDataUrl} alt="Código QR" width={196} height={196} style={{ display: "block" }} />
      </div>
      <div style={{ flex: 1, minWidth: 240 }}>
        <div className="bt-eyebrow" style={{ color: "var(--accent)" }}>{r.company}</div>
        <div className="bt-display" style={{ fontSize: 21, margin: "6px 0 2px", color: "#fff" }}>{title}</div>
        <div style={{ color: "var(--street-muted)", fontSize: 13.5 }}>{subtitle}</div>
        <ol style={{ margin: "14px 0 0", paddingLeft: 18, fontSize: 14, lineHeight: 1.7 }}>{steps.map((s, i) => <li key={i}>{s}</li>)}</ol>
        <div style={{ display: "flex", gap: 18, flexWrap: "wrap", marginTop: 12, fontSize: 13, color: "var(--street-muted)", alignItems: "baseline" }}>
          <span>Servidor <span className="mono" style={{ color: "#fff", fontSize: 14 }}>{r.server.replace(/^https?:\/\//, "")}</span></span>
          <span>Código <span className="mono" style={{ color: "var(--accent)", fontSize: 20, fontWeight: 700, letterSpacing: 1 }}>{r.code}</span></span>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 14, flexWrap: "wrap" }} className="bt-no-print">
          <span className={`bt-chip ${expired ? "stop" : "yellow"}`}><Icon name="clock" size={13} /> {expired ? "Vencido" : `Vale ${fmt(left ?? 0)}`}</span>
          <span style={{ fontSize: 12, color: "var(--street-muted)" }}>Sirve una vez</span>
          <button type="button" className="bt-btn-ghost on-night" onClick={() => { navigator.clipboard?.writeText(r.link).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1800); }).catch(() => {}); }}>
            <Icon name={copied ? "check" : "route"} size={15} /> {copied ? "Copiado" : "Copiar enlace"}
          </button>
          <span style={{ marginLeft: "auto", display: "flex", gap: 8 }}>
            <button type="button" className="bt-btn-ghost on-night" onClick={onAgain}>Otro código</button>
            <PrintButton />
          </span>
        </div>
      </div>
    </div>
  );
}

export function DriverPairing({ drivers, buses }: { drivers: { id: string; name: string; busId: string | null }[]; buses: { id: string; plate: string }[] }) {
  const [driverId, setDriverId] = useState(drivers[0]?.id ?? "");
  const [busId, setBusId] = useState(drivers[0]?.busId ?? buses[0]?.id ?? "");
  const [r, setR] = useState<CodeResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (drivers.length === 0) return <div className="bt-muted" style={{ fontSize: 14 }}>Primero agrega un conductor.</div>;

  async function go() {
    setBusy(true); setError(null); setR(null);
    try { setR(await makeDriverCode(driverId, busId || null)); } catch { setError("No se pudo crear el código. Inténtalo de nuevo."); }
    setBusy(false);
  }
  const dname = drivers.find((d) => d.id === driverId)?.name ?? "";
  const plate = buses.find((b) => b.id === busId)?.plate;
  return (
    <div>
      <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) minmax(0,1fr) auto", gap: 12, alignItems: "end" }}>
        <label className="bt-field"><span>Conductor</span>
          <select className="bt-input" value={driverId} onChange={(e) => { setDriverId(e.target.value); setBusId(drivers.find((d) => d.id === e.target.value)?.busId ?? busId); setR(null); }}>
            {drivers.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
        </label>
        <label className="bt-field"><span>Bus</span>
          <select className="bt-input" value={busId} onChange={(e) => { setBusId(e.target.value); setR(null); }}>
            <option value="">Sin bus (rutas del conductor)</option>
            {buses.map((b) => <option key={b.id} value={b.id}>{b.plate}</option>)}
          </select>
        </label>
        <button className="bt-btn" onClick={go} disabled={busy}><Icon name="phone" size={16} /> {busy ? "Creando…" : "Mostrar código"}</button>
      </div>
      {error && <div role="alert" style={{ color: "var(--stop)", marginTop: 10, fontSize: 13.5 }}>{error}</div>}
      {r && (
        <CodeView r={r} title={dname} subtitle={plate ? `maneja ${plate}` : "rutas asignadas a este conductor"} onAgain={go}
          steps={[<>Abre <strong>BusTracker Conductor</strong> en el teléfono. ¿No la tiene? Escanea este código con la cámara del teléfono: abre la página para descargarla</>, <>En la app, apunta a este código (abre en el lector)</>, <>O toca <em>“Escribir el código”</em> y escribe el servidor y el código</>]} />
      )}
    </div>
  );
}

export function CompanionPairing({ people }: { people: { id: string; name: string; routes: string[] }[] }) {
  const [id, setId] = useState(people[0]?.id ?? "");
  const [r, setR] = useState<CodeResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const who = people.find((p) => p.id === id);
  async function go() {
    setBusy(true); setError(null); setR(null);
    try { setR(await makeCompanionCode(id)); } catch { setError("No se pudo crear el código. Inténtalo de nuevo."); }
    setBusy(false);
  }
  return (
    <div>
      <div style={{ display: "flex", gap: 12, alignItems: "end", flexWrap: "wrap" }}>
        <label className="bt-field" style={{ flex: "1 1 220px" }}><span>Acompañante</span>
          <select className="bt-input" value={id} onChange={(e) => { setId(e.target.value); setR(null); }}>
            {people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </label>
        <button className="bt-btn" onClick={go} disabled={busy || !id}><Icon name="phone" size={16} /> {busy ? "Creando…" : "Mostrar código"}</button>
      </div>
      {who && who.routes.length === 0 && <div className="bt-muted" style={{ marginTop: 10, fontSize: 13.5 }}>{who.name} todavía no está en ninguna ruta: elígele en Rutas → Ajustes de la ruta.</div>}
      {error && <div role="alert" style={{ color: "var(--stop)", marginTop: 10, fontSize: 13.5 }}>{error}</div>}
      {r && <CodeView r={r} title={who?.name ?? ""} subtitle={who?.routes.length ? who.routes.join(", ") : "sin ruta todavía"} onAgain={go}
        steps={[<>Escanea con la cámara del teléfono: abre la página con el código puesto</>, <>Toca <strong>Entrar</strong></>, <>Para volver otro día, guarda la página o agrégala al inicio</>]} />}
    </div>
  );
}

export function GuardianInvite({ guardianId, name, email, mail }: { guardianId: string; name: string; email: string | null; mail: boolean }) {
  const [r, setR] = useState<CodeResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function go(send: boolean) {
    setBusy(true); setError(null);
    try { setR(await inviteGuardian(guardianId, send)); } catch (e) { setError(e instanceof Error && e.message.includes("correo") ? "Primero agrega el correo de este familiar." : "No se pudo crear la invitación. Inténtalo de nuevo."); }
    setBusy(false);
  }
  if (!email) return <span className="bt-muted" style={{ fontSize: 12.5 }}>Agrega su correo para poder invitarle.</span>;
  return (
    <div style={{ width: "100%" }}>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        {mail && <button type="button" className="bt-btn-ghost" disabled={busy} onClick={() => go(true)}><Icon name="bell" size={15} /> {busy ? "Enviando…" : "Enviar por correo"}</button>}
        <button type="button" className="bt-btn-ghost" disabled={busy} onClick={() => go(false)}><Icon name="phone" size={15} /> Mostrar el QR</button>
      </div>
      {error && <div role="alert" style={{ color: "var(--stop)", marginTop: 8, fontSize: 13 }}>{error}</div>}
      {r && (
        <>
          {r.emailed && <div className="bt-saved" role="status" style={{ marginTop: 8 }}><Icon name="check" size={15} stroke={2.4} /> Enviada a {r.email}</div>}
          {mail && r.emailed === false && <div role="alert" style={{ color: "var(--stop)", marginTop: 8, fontSize: 13 }}>El correo no salió. Revisa la configuración o dale este QR.</div>}
          <CodeView r={r} title={name} subtitle={`cuenta de ${email}`} onAgain={() => go(false)}
            steps={[<>Escanea con la cámara del teléfono o abre el enlace: funciona en el navegador</>, <>O en la app <strong>BusTracker Familia</strong>, toca <em>“Escanear la invitación”</em></>, <>Elige una contraseña{mail ? " y confirma el código que llega a su correo" : ""}</>]} />
        </>
      )}
    </div>
  );
}
