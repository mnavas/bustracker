"use client";

/* The two ways a phone joins: a driver's one-time code (15 minutes) and a parent's
   invite (14 days). Both show a QR to scan, the code to type, and the link. */

import { useTx } from "@/components/lang";
import type { Tx } from "@/lib/i18n";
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
const fmt = (tx: Tx, s: number) => {
  const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60);
  return d > 0 ? tx(`${d} día${d === 1 ? "" : "s"}`, `${d} day${d === 1 ? "" : "s"}`) : h > 0 ? `${h} h ${m} min` : `${m}:${String(s % 60).padStart(2, "0")}`;
};

function CodeView({ r, title, subtitle, steps, onAgain }: { r: CodeResult; title: string; subtitle: string; steps: React.ReactNode[]; onAgain: () => void }) {
  const tx = useTx();
  const left = useLeft(r.expiresAt);
  const expired = left === 0;
  const [copied, setCopied] = useState(false);
  return (
    <div className="bt-print bt-in" style={{ display: "flex", gap: 24, flexWrap: "wrap", alignItems: "center", background: "var(--night)", color: "var(--street-ink)", borderRadius: 16, padding: 22, marginTop: 14 }}>
      <div style={{ background: "#fff", padding: 10, borderRadius: 14, opacity: expired ? 0.25 : 1, boxShadow: "0 0 0 6px rgba(246,185,0,.25)" }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={r.qrDataUrl} alt={tx("Código QR", "QR code")} width={196} height={196} style={{ display: "block" }} />
      </div>
      <div style={{ flex: 1, minWidth: 240 }}>
        <div className="bt-eyebrow" style={{ color: "var(--accent)" }}>{r.company}</div>
        <div className="bt-display" style={{ fontSize: 21, margin: "6px 0 2px", color: "#fff" }}>{title}</div>
        <div style={{ color: "var(--street-muted)", fontSize: 13.5 }}>{subtitle}</div>
        <ol style={{ margin: "14px 0 0", paddingLeft: 18, fontSize: 14, lineHeight: 1.7 }}>{steps.map((s, i) => <li key={i}>{s}</li>)}</ol>
        <div style={{ display: "flex", gap: 18, flexWrap: "wrap", marginTop: 12, fontSize: 13, color: "var(--street-muted)", alignItems: "baseline" }}>
          <span>{tx("Servidor ", "Server ")}<span className="mono" style={{ color: "#fff", fontSize: 14 }}>{r.server.replace(/^https?:\/\//, "")}</span></span>
          <span>{tx("Código ", "Code ")}<span className="mono" style={{ color: "var(--accent)", fontSize: 20, fontWeight: 700, letterSpacing: 1 }}>{r.code}</span></span>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 14, flexWrap: "wrap" }} className="bt-no-print">
          <span className={`bt-chip ${expired ? "stop" : "yellow"}`}><Icon name="clock" size={13} /> {expired ? tx("Vencido", "Expired") : tx(`Vale ${fmt(tx, left ?? 0)}`, `Valid for ${fmt(tx, left ?? 0)}`)}</span>
          <span style={{ fontSize: 12, color: "var(--street-muted)" }}>{tx("Sirve una vez", "Works once")}</span>
          <button type="button" className="bt-btn-ghost on-night" onClick={() => { navigator.clipboard?.writeText(r.link).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1800); }).catch(() => {}); }}>
            <Icon name={copied ? "check" : "route"} size={15} /> {copied ? tx("Copiado", "Copied") : tx("Copiar enlace", "Copy link")}
          </button>
          <span style={{ marginLeft: "auto", display: "flex", gap: 8 }}>
            <button type="button" className="bt-btn-ghost on-night" onClick={onAgain}>{tx("Otro código", "Another code")}</button>
            <PrintButton />
          </span>
        </div>
      </div>
    </div>
  );
}

export function DriverPairing({ drivers, buses }: { drivers: { id: string; name: string; busId: string | null }[]; buses: { id: string; plate: string }[] }) {
  const tx = useTx();
  const [driverId, setDriverId] = useState(drivers[0]?.id ?? "");
  const [busId, setBusId] = useState(drivers[0]?.busId ?? buses[0]?.id ?? "");
  const [r, setR] = useState<CodeResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (drivers.length === 0) return <div className="bt-muted" style={{ fontSize: 14 }}>{tx("Primero agrega un conductor.", "Add a driver first.")}</div>;

  async function go() {
    setBusy(true); setError(null); setR(null);
    try { setR(await makeDriverCode(driverId, busId || null)); } catch { setError(tx("No se pudo crear el código. Inténtalo de nuevo.", "The code couldn't be made. Try again.")); }
    setBusy(false);
  }
  const dname = drivers.find((d) => d.id === driverId)?.name ?? "";
  const plate = buses.find((b) => b.id === busId)?.plate;
  return (
    <div>
      <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) minmax(0,1fr) auto", gap: 12, alignItems: "end" }}>
        <label className="bt-field"><span>{tx("Conductor", "Driver")}</span>
          <select className="bt-input" value={driverId} onChange={(e) => { setDriverId(e.target.value); setBusId(drivers.find((d) => d.id === e.target.value)?.busId ?? busId); setR(null); }}>
            {drivers.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
        </label>
        <label className="bt-field"><span>Bus</span>
          <select className="bt-input" value={busId} onChange={(e) => { setBusId(e.target.value); setR(null); }}>
            <option value="">{tx("Sin bus (rutas del conductor)", "No bus (the driver's routes)")}</option>
            {buses.map((b) => <option key={b.id} value={b.id}>{b.plate}</option>)}
          </select>
        </label>
        <button className="bt-btn" onClick={go} disabled={busy}><Icon name="phone" size={16} /> {busy ? tx("Creando…", "Making it…") : tx("Mostrar código", "Show code")}</button>
      </div>
      {error && <div role="alert" style={{ color: "var(--stop)", marginTop: 10, fontSize: 13.5 }}>{error}</div>}
      {r && (
        <CodeView r={r} title={dname} subtitle={plate ? tx(`maneja ${plate}`, `drives ${plate}`) : tx("rutas asignadas a este conductor", "routes assigned to this driver")} onAgain={go}
          steps={[<>{tx("Abre ", "Open ")}<strong>BusTracker Conductor</strong>{tx(" en el teléfono. ¿No la tiene? Escanea este código con la cámara del teléfono: abre la página para descargarla", " on the phone. Don't have it? Scan this code with the phone's camera: it opens the page to download it")}</>, <>{tx("En la app, apunta a este código (abre en el lector)", "In the app, point at this code (it opens in the scanner)")}</>, <>{tx("O toca ", "Or tap ")}<em>{tx("“Escribir el código”", "“Type the code”")}</em>{tx(" y escribe el servidor y el código", " and type the server and the code")}</>]} />
      )}
    </div>
  );
}

export function CompanionPairing({ people }: { people: { id: string; name: string; routes: string[] }[] }) {
  const tx = useTx();
  const [id, setId] = useState(people[0]?.id ?? "");
  const [r, setR] = useState<CodeResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const who = people.find((p) => p.id === id);
  async function go() {
    setBusy(true); setError(null); setR(null);
    try { setR(await makeCompanionCode(id)); } catch { setError(tx("No se pudo crear el código. Inténtalo de nuevo.", "The code couldn't be made. Try again.")); }
    setBusy(false);
  }
  return (
    <div>
      <div style={{ display: "flex", gap: 12, alignItems: "end", flexWrap: "wrap" }}>
        <label className="bt-field" style={{ flex: "1 1 220px" }}><span>{tx("Acompañante", "Companion")}</span>
          <select className="bt-input" value={id} onChange={(e) => { setId(e.target.value); setR(null); }}>
            {people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </label>
        <button className="bt-btn" onClick={go} disabled={busy || !id}><Icon name="phone" size={16} /> {busy ? tx("Creando…", "Making it…") : tx("Mostrar código", "Show code")}</button>
      </div>
      {who && who.routes.length === 0 && <div className="bt-muted" style={{ marginTop: 10, fontSize: 13.5 }}>{who.name}{tx(" todavía no está en ninguna ruta: elígele en Rutas → Ajustes de la ruta.", " isn't on any route yet: choose them in Routes → Route settings.")}</div>}
      {error && <div role="alert" style={{ color: "var(--stop)", marginTop: 10, fontSize: 13.5 }}>{error}</div>}
      {r && <CodeView r={r} title={who?.name ?? ""} subtitle={who?.routes.length ? who.routes.join(", ") : tx("sin ruta todavía", "no route yet")} onAgain={go}
        steps={[<>{tx("Escanea con la cámara del teléfono: abre la página con el código puesto", "Scan with the phone's camera: it opens the page with the code filled in")}</>, <>{tx("Toca ", "Tap ")}<strong>{tx("Entrar", "Sign in")}</strong></>, <>{tx("Para volver otro día, guarda la página o agrégala al inicio", "To come back another day, save the page or add it to the home screen")}</>]} />}
    </div>
  );
}

export function GuardianInvite({ guardianId, name, email, mail }: { guardianId: string; name: string; email: string | null; mail: boolean }) {
  const tx = useTx();
  const [r, setR] = useState<CodeResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function go(send: boolean) {
    setBusy(true); setError(null);
    try { setR(await inviteGuardian(guardianId, send)); } catch (e) { setError(e instanceof Error && e.message.includes("correo") ? tx("Primero agrega el correo de este familiar.", "Add this family member's email first.") : tx("No se pudo crear la invitación. Inténtalo de nuevo.", "The invitation couldn't be made. Try again.")); }
    setBusy(false);
  }
  if (!email) return <span className="bt-muted" style={{ fontSize: 12.5 }}>{tx("Agrega su correo para poder invitarle.", "Add their email to invite them.")}</span>;
  return (
    <div style={{ width: "100%" }}>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        {mail && <button type="button" className="bt-btn-ghost" disabled={busy} onClick={() => go(true)}><Icon name="bell" size={15} /> {busy ? tx("Enviando…", "Sending…") : tx("Enviar por correo", "Send by email")}</button>}
        <button type="button" className="bt-btn-ghost" disabled={busy} onClick={() => go(false)}><Icon name="phone" size={15} />{tx(" Mostrar el QR", " Show the QR")}</button>
      </div>
      {error && <div role="alert" style={{ color: "var(--stop)", marginTop: 8, fontSize: 13 }}>{error}</div>}
      {r && (
        <>
          {r.emailed && <div className="bt-saved" role="status" style={{ marginTop: 8 }}><Icon name="check" size={15} stroke={2.4} />{tx(" Enviada a ", " Sent to ")}{r.email}</div>}
          {mail && r.emailed === false && <div role="alert" style={{ color: "var(--stop)", marginTop: 8, fontSize: 13 }}>{tx("El correo no salió. Revisa la configuración o dale este QR.", "The email didn't go out. Check the settings or give them this QR.")}</div>}
          <CodeView r={r} title={name} subtitle={tx(`cuenta de ${email}`, `account of ${email}`)} onAgain={() => go(false)}
            steps={[<>{tx("Escanea con la cámara del teléfono o abre el enlace: funciona en el navegador", "Scan with the phone's camera or open the link: it works in the browser")}</>, <>{tx("O en la app ", "Or in the app ")}<strong>BusTracker Familia</strong>{tx(", toca ", ", tap ")}<em>{tx("“Escanear la invitación”", "“Scan the invitation”")}</em></>, <>{tx("Elige una contraseña", "Choose a password")}{mail ? tx(" y confirma el código que llega a su correo", " and confirm the code sent to your email") : ""}</>]} />
        </>
      )}
    </div>
  );
}
