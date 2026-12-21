"use client";

/* The two ways a phone joins: a driver's one-time code (15 minutes) and a parent's
   invite (14 days). Both show a QR to scan, the code to type, and the link. */

import { useEffect, useState } from "react";
import { inviteGuardian, makeDriverCode, type CodeResult } from "@/lib/actions";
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
  return d > 0 ? `${d} day${d === 1 ? "" : "s"}` : h > 0 ? `${h} h ${m} min` : `${m}:${String(s % 60).padStart(2, "0")}`;
};

function CodeView({ r, title, subtitle, steps, onAgain }: { r: CodeResult; title: string; subtitle: string; steps: React.ReactNode[]; onAgain: () => void }) {
  const left = useLeft(r.expiresAt);
  const expired = left === 0;
  const [copied, setCopied] = useState(false);
  return (
    <div className="bt-print bt-in" style={{ display: "flex", gap: 24, flexWrap: "wrap", alignItems: "center", background: "var(--night)", color: "var(--street-ink)", borderRadius: 16, padding: 22, marginTop: 14 }}>
      <div style={{ background: "#fff", padding: 10, borderRadius: 14, opacity: expired ? 0.25 : 1, boxShadow: "0 0 0 6px rgba(246,185,0,.25)" }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={r.qrDataUrl} alt="QR code" width={196} height={196} style={{ display: "block" }} />
      </div>
      <div style={{ flex: 1, minWidth: 240 }}>
        <div className="bt-eyebrow" style={{ color: "var(--accent)" }}>{r.company}</div>
        <div className="bt-display" style={{ fontSize: 21, margin: "6px 0 2px", color: "#fff" }}>{title}</div>
        <div style={{ color: "var(--street-muted)", fontSize: 13.5 }}>{subtitle}</div>
        <ol style={{ margin: "14px 0 0", paddingLeft: 18, fontSize: 14, lineHeight: 1.7 }}>{steps.map((s, i) => <li key={i}>{s}</li>)}</ol>
        <div style={{ display: "flex", gap: 18, flexWrap: "wrap", marginTop: 12, fontSize: 13, color: "var(--street-muted)", alignItems: "baseline" }}>
          <span>Server <span className="mono" style={{ color: "#fff", fontSize: 14 }}>{r.server.replace(/^https?:\/\//, "")}</span></span>
          <span>Code <span className="mono" style={{ color: "var(--accent)", fontSize: 20, fontWeight: 700, letterSpacing: 1 }}>{r.code}</span></span>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 14, flexWrap: "wrap" }} className="bt-no-print">
          <span className={`bt-chip ${expired ? "stop" : "yellow"}`}><Icon name="clock" size={13} /> {expired ? "Expired" : `Valid for ${fmt(left ?? 0)}`}</span>
          <span style={{ fontSize: 12, color: "var(--street-muted)" }}>Works once</span>
          <button type="button" className="bt-btn-ghost on-night" onClick={() => { navigator.clipboard?.writeText(r.link).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1800); }).catch(() => {}); }}>
            <Icon name={copied ? "check" : "route"} size={15} /> {copied ? "Link copied" : "Copy link"}
          </button>
          <span style={{ marginLeft: "auto", display: "flex", gap: 8 }}>
            <button type="button" className="bt-btn-ghost on-night" onClick={onAgain}>New code</button>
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
  if (drivers.length === 0) return <div className="bt-muted" style={{ fontSize: 14 }}>Add an active driver first.</div>;

  async function go() {
    setBusy(true); setError(null); setR(null);
    try { setR(await makeDriverCode(driverId, busId || null)); } catch { setError("Couldn't make a code. Check the server is running and try again."); }
    setBusy(false);
  }
  const dname = drivers.find((d) => d.id === driverId)?.name ?? "";
  const plate = buses.find((b) => b.id === busId)?.plate;
  return (
    <div>
      <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) minmax(0,1fr) auto", gap: 12, alignItems: "end" }}>
        <label className="bt-field"><span>Driver</span>
          <select className="bt-input" value={driverId} onChange={(e) => { setDriverId(e.target.value); setBusId(drivers.find((d) => d.id === e.target.value)?.busId ?? busId); setR(null); }}>
            {drivers.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
        </label>
        <label className="bt-field"><span>Bus</span>
          <select className="bt-input" value={busId} onChange={(e) => { setBusId(e.target.value); setR(null); }}>
            <option value="">No bus (routes by driver)</option>
            {buses.map((b) => <option key={b.id} value={b.id}>{b.plate}</option>)}
          </select>
        </label>
        <button className="bt-btn" onClick={go} disabled={busy}><Icon name="phone" size={16} /> {busy ? "Making code…" : "Show code"}</button>
      </div>
      {error && <div role="alert" style={{ color: "var(--stop)", marginTop: 10, fontSize: 13.5 }}>{error}</div>}
      {r && (
        <CodeView r={r} title={dname} subtitle={plate ? `driving ${plate}` : "routes assigned to this driver"} onAgain={go}
          steps={[<>Open <strong>BusTracker Conductor</strong> on the phone</>, <>Point its camera here (it opens on the scanner)</>, <>Or tap <em>“Escribir el código”</em> and type the server and code below</>]} />
      )}
    </div>
  );
}

export function GuardianInvite({ guardianId, name, email, mail }: { guardianId: string; name: string; email: string | null; mail: boolean }) {
  const [r, setR] = useState<CodeResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function go(send: boolean) {
    setBusy(true); setError(null);
    try { setR(await inviteGuardian(guardianId, send)); } catch (e) { setError(e instanceof Error && e.message.includes("email") ? "Add an email address for this guardian first: their account is checked by email." : "Couldn't make the invite. Try again."); }
    setBusy(false);
  }
  if (!email) return <span className="bt-muted" style={{ fontSize: 12.5 }}>Add an email to invite them to the app.</span>;
  return (
    <div style={{ width: "100%" }}>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        {mail && <button type="button" className="bt-btn-ghost" disabled={busy} onClick={() => go(true)}><Icon name="bell" size={15} /> {busy ? "Sending…" : "Email the invite"}</button>}
        <button type="button" className="bt-btn-ghost" disabled={busy} onClick={() => go(false)}><Icon name="phone" size={15} /> Show invite QR</button>
      </div>
      {error && <div role="alert" style={{ color: "var(--stop)", marginTop: 8, fontSize: 13 }}>{error}</div>}
      {r && (
        <>
          {r.emailed && <div className="bt-saved" role="status" style={{ marginTop: 8 }}><Icon name="check" size={15} stroke={2.4} /> Sent to {r.email}</div>}
          {mail && r.emailed === false && <div role="alert" style={{ color: "var(--stop)", marginTop: 8, fontSize: 13 }}>The email didn&apos;t go out. Check the email settings, or give them this QR.</div>}
          <CodeView r={r} title={name} subtitle={`account for ${email}`} onAgain={() => go(false)}
            steps={[<>Scan with the phone camera, or open the link: it works in the browser</>, <>Or in the <strong>BusTracker Familia</strong> app, tap <em>“Escanear la invitación”</em></>, <>They choose a password{mail ? " and confirm a code sent to their email" : ""}</>]} />
        </>
      )}
    </div>
  );
}
