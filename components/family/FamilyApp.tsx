"use client";
/* eslint-disable @typescript-eslint/no-explicit-any */

/* The parent page (/familia): everything the parent app does, in a phone browser.
   Same API as the app (/api/family/*), same device-token model: this browser gets
   its own token, kept in localStorage, revocable from the dashboard. */

import { LangButton, useTx } from "@/components/lang";
import type { Tx } from "@/lib/i18n";
import { APPS_URL } from "@/lib/apps";
import { useCallback, useEffect, useRef, useState } from "react";
import { BusMark, Icon, type IconName } from "@/components/brand";
import { addTiles, esc, loadLeaflet } from "@/lib/leaflet";

const TOKEN = "bt.family.token.v1";
const SEEN = "bt.family.seen.v1";

type Leg = { run_id: string | null; confirmed: boolean; route: string; leg: string; leg_label: string; time: string | null; run_status: string | null; stop_status: string | null; absent: boolean; boarded_at: string | null; dropped_at: string | null };
type Child = { id: string; name: string; photo_url: string | null; school: string | null; notify: boolean; status: { kind: string; label: string }; legs: Leg[]; watch_runs: string[] };
type Home = { company: { name: string; contact: string | null }; parent: { name: string; phone: string | null; email: string | null }; today: string; children: Child[] };
type Alert = { id: string; kind: string; title: string; body: string; created_at: string; student_id: string | null };
type LiveRun = { run_id: string; route: string; leg: string; leg_label: string; status: string; plate: string | null; driver: string | null; bus: { lat: number; lng: number; updated_at: string; fresh: boolean } | null; riding: boolean; stop: { status: string; confirmed?: boolean; lat?: number; lng?: number } | null; eta_min: number | null; distance_m: number | null; school: { lat: number; lng: number } | null };

class ApiErr extends Error { constructor(public code: string, msg: string) { super(msg); } }

async function api<T = any>(tx: Tx, path: string, opts: { method?: string; body?: object; token?: string | null } = {}): Promise<T> {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), 12000);
  try {
    const res = await fetch(`/api/family/${path}`, {
      method: opts.method ?? (opts.body ? "POST" : "GET"),
      headers: { "Content-Type": "application/json", "Accept-Language": tx("es", "en"), ...(opts.token ? { Authorization: `Bearer ${opts.token}` } : {}) },
      body: opts.body ? JSON.stringify({ device: tx("Navegador", "Browser"), ...opts.body }) : undefined,
      signal: ctl.signal,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new ApiErr(data.error ?? "server", data.message ?? tx("Algo falló. Inténtalo de nuevo.", "Something failed. Try again."));
    return data as T;
  } catch (e) {
    if (e instanceof ApiErr) throw e;
    throw new ApiErr("offline", tx("No pudimos conectar. Revisa tu internet e inténtalo de nuevo.", "We couldn't connect. Check your internet and try again."));
  } finally {
    clearTimeout(t);
  }
}

const TONE: Record<string, string> = { near: "yellow", coming: "yellow", boarding: "yellow", onboard: "busy", home: "go", school: "go", missed: "stop", absent: "", later: "", none: "" };
const STATUS_ICON: Record<string, IconName> = { near: "bell", coming: "bus", boarding: "school", onboard: "bus", home: "home", school: "school", missed: "close", absent: "pause", later: "clock", none: "calendar" };
const STOP_WORD = (tx: Tx): Record<string, string> => ({ pending: tx("Esperando el bus", "Waiting for the bus"), approaching: tx("El bus está cerca", "The bus is near"), onboard: tx("En el bus", "On the bus"), dropped: tx("Llegó a casa", "Got home"), absent: tx("No viaja", "Not riding"), no_show: tx("No viajó", "Didn't ride"), skipped: tx("Sin parada", "No stop") });
const hm = (tx: Tx, iso: string | null) => iso ? new Date(iso).toLocaleTimeString(tx("es-EC", "en-US"), { hour: "numeric", minute: "2-digit" }) : "";
const ago = (tx: Tx, iso: string) => {
  const s = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
  if (s < 60) return tx("hace un momento", "a moment ago");
  const m = Math.round(s / 60);
  return m < 60 ? tx(`hace ${m} min`, `${m} min ago`) : m < 1440 ? tx(`hace ${Math.round(m / 60)} h`, `${Math.round(m / 60)} h ago`) : new Date(iso).toLocaleDateString(tx("es-EC", "en-US"), { day: "numeric", month: "short" });
};
const first = (n: string) => n.split(" ")[0];

function Avatar({ name, src, size = 46 }: { name: string; src?: string | null; size?: number }) {
  const ini = name.split(" ").map((p) => p[0]).slice(0, 2).join("").toUpperCase();
  return src
    // eslint-disable-next-line @next/next/no-img-element
    ? <img src={src} alt="" width={size} height={size} style={{ borderRadius: size / 3, objectFit: "cover" }} />
    : <span className="fm-avatar" style={{ width: size, height: size, borderRadius: size / 3, fontSize: size * 0.36 }}>{ini}</span>;
}

// ── Sign-up, sign-in ───────────────────────────────────────────────────────

function Field(props: React.InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  const { label, ...rest } = props;
  return <label className="fm-field"><span>{label}</span><input className="fm-input" {...rest} /></label>;
}

function Gate({ code, onToken }: { code: string | null; onToken: (t: string) => void }) {
  const tx = useTx();
  const [invite, setInvite] = useState<any>(null);
  const [mode, setMode] = useState<"invite" | "login" | "verify" | "forgot" | "reset">(code ? "invite" : "login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [otp, setOtp] = useState("");
  const [masked, setMasked] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [company, setCompany] = useState<string>("");

  useEffect(() => {
    if (code) {
      api(tx, `invite?code=${encodeURIComponent(code)}`).then((d) => { setInvite(d); setCompany(d.company); }).catch((e) => { setError(e.message); setMode("login"); });
    }
    api(tx, "info").then((d) => setCompany((c) => c || d.company)).catch(() => {});
  }, [code, tx]);

  async function run(fn: () => Promise<void>) {
    setBusy(true); setError(null); setNote(null);
    try { await fn(); } catch (e: any) {
      if (e.code === "unverified") { setMode("verify"); setNote(e.message); } else setError(e.message);
    }
    setBusy(false);
  }
  const done = (r: any) => { if (r.token) onToken(r.token); };

  const title = mode === "invite" ? (invite ? tx(`Hola, ${first(invite.name)}`, `Hello, ${first(invite.name)}`) : tx("Abriendo tu invitación…", "Opening your invitation…"))
    : mode === "verify" ? tx("Revisa tu correo", "Check your email") : mode === "forgot" || mode === "reset" ? tx("Nueva contraseña", "New password") : tx("Entra a tu cuenta", "Sign in to your account");

  return (
    <main className="fm-gate">
      <div className="fm-gate-stage">
        <LangButton className="fm-lang" />
        <div className="fm-brand"><BusMark size={34} /><span>{company || "BusTracker"}</span></div>
        <div className="fm-road" aria-hidden><span /><span /><span /></div>
        <h1 className="fm-gate-title">{title}</h1>
        {mode === "invite" && invite && (
          <p className="fm-gate-sub">
            {tx("Sigue el bus escolar de ", "Follow the school bus of ")}<strong>{invite.children.length ? invite.children.join(" y ") : tx("tus hijos", "your children")}</strong>{tx(": dónde va, cuándo llega a casa y un aviso al subir y al bajar.", ": where it is, when it gets home, and an alert when they get on and off.")}
          </p>
        )}
        {mode === "login" && <p className="fm-gate-sub">{tx("El bus escolar de tus hijos, en vivo.", "Your children's school bus, live.")}</p>}
      </div>

      <div className="fm-sheet">
        {error && <div className="fm-error" role="alert" aria-live="assertive">{error}</div>}
        {note && <div className="fm-note" role="status">{note}</div>}

        {mode === "invite" && invite && (
          <form onSubmit={(e) => { e.preventDefault(); run(async () => {
            const r = await api(tx, "join", { body: { code, password } });
            if (r.step === "verify") { setMasked(r.email); setMode("verify"); } else done(r);
          }); }} className="fm-form">
            <div className="fm-kv"><span>{tx("Tu correo", "Your email")}</span><strong>{invite.email}</strong></div>
            <Field label={invite.has_account ? tx("Elige una nueva contraseña", "Choose a new password") : tx("Elige una contraseña", "Choose a password")} type={show ? "text" : "password"} autoComplete="new-password" minLength={8} required value={password} onChange={(e) => setPassword(e.target.value)} placeholder={tx("Mínimo 8 caracteres", "At least 8 characters")} />
            <label className="fm-check"><input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} />{tx(" Mostrar contraseña", " Show password")}</label>
            <button className="fm-btn" disabled={busy || password.length < 8}>{busy ? tx("Creando…", "Making it…") : invite.has_account ? tx("Guardar y entrar", "Save and sign in") : tx("Crear mi cuenta", "Create my account")}</button>
            {invite.email_check && <p className="fm-small">{tx("Te enviaremos un código a tu correo para confirmarlo.", "We'll send a code to your email to confirm it.")}</p>}
            <p className="fm-small"><Icon name="shield" size={14} />{tx(" Solo ves a tus hijos y su bus mientras hace su ruta.", " You only see your children and their bus while it's on its route.")}</p>
            <p className="fm-small"><span>{tx("¿Prefieres una app? ", "Prefer an app? ")}<a href={APPS_URL} target="_blank" rel="noreferrer" style={{ color: "var(--busy)", fontWeight: 650, textDecoration: "underline", display: "inline-block", padding: "6px 0" }}>{tx("Descárgala para Android", "Download it for Android")}</a></span></p>
          </form>
        )}

        {mode === "verify" && (
          <form onSubmit={(e) => { e.preventDefault(); run(async () => done(await api(tx, "verify", { body: code ? { invite: code, code: otp } : { email, code: otp } }))); }} className="fm-form">
            <p className="fm-p">{tx("Te enviamos un código de 6 números", "We sent you a 6-digit code")}{masked ? <> a <strong>{masked}</strong></> : ""}{tx(". Escríbelo aquí.", ". Type it here.")}</p>
            <input className="fm-input fm-otp" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))} placeholder="000000" aria-label={tx("Código de 6 números", "6-digit code")} />
            <button className="fm-btn" disabled={busy || otp.length !== 6}>{busy ? tx("Comprobando…", "Checking…") : tx("Confirmar", "Confirm")}</button>
            <button type="button" className="fm-link" disabled={busy} onClick={() => run(async () => { await api(tx, "resend", { body: code ? { invite: code } : { email } }); setNote(tx("Listo: te enviamos un código nuevo.", "Done: we sent you a new code.")); })}>{tx("Enviar otro código", "Send another code")}</button>
            <p className="fm-small">{tx("¿No llega? Revisa la carpeta de spam o promociones.", "Not arriving? Check your spam or promotions folder.")}</p>
          </form>
        )}

        {mode === "login" && (
          <form onSubmit={(e) => { e.preventDefault(); run(async () => done(await api(tx, "login", { body: { email, password } }))); }} className="fm-form">
            <Field label={tx("Correo", "Email")} type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
            <Field label={tx("Contraseña", "Password")} type={show ? "text" : "password"} autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
            <label className="fm-check"><input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} />{tx(" Mostrar contraseña", " Show password")}</label>
            <button className="fm-btn" disabled={busy}>{busy ? tx("Entrando…", "Signing in…") : tx("Entrar", "Sign in")}</button>
            <button type="button" className="fm-link" onClick={() => { setMode("forgot"); setError(null); }}>{tx("Olvidé mi contraseña", "I forgot my password")}</button>
            <p className="fm-small">{tx("¿Primera vez? Abre el enlace o el QR de invitación que te dio la empresa.", "First time? Open the invitation link or QR the company gave you.")}</p>
            <p className="fm-small"><span>{tx("¿Prefieres una app? ", "Prefer an app? ")}<a href={APPS_URL} target="_blank" rel="noreferrer" style={{ color: "var(--busy)", fontWeight: 650, textDecoration: "underline", display: "inline-block", padding: "6px 0" }}>{tx("Descárgala para Android", "Download it for Android")}</a></span></p>
          </form>
        )}

        {mode === "forgot" && (
          <form onSubmit={(e) => { e.preventDefault(); run(async () => { await api(tx, "forgot", { body: { email } }); setMode("reset"); setNote(tx("Si ese correo tiene cuenta, te llegó un código.", "If that email has an account, a code is on its way.")); }); }} className="fm-form">
            <Field label={tx("Tu correo", "Your email")} type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
            <button className="fm-btn" disabled={busy}>{busy ? tx("Enviando…", "Sending…") : tx("Enviarme un código", "Send me a code")}</button>
            <button type="button" className="fm-link" onClick={() => setMode("login")}>{tx("Volver", "Back")}</button>
          </form>
        )}

        {mode === "reset" && (
          <form onSubmit={(e) => { e.preventDefault(); run(async () => done(await api(tx, "reset", { body: { email, code: otp, password } }))); }} className="fm-form">
            <input className="fm-input fm-otp" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))} placeholder="000000" aria-label={tx("Código de 6 números", "6-digit code")} />
            <Field label={tx("Nueva contraseña", "New password")} type="password" autoComplete="new-password" minLength={8} required value={password} onChange={(e) => setPassword(e.target.value)} placeholder={tx("Mínimo 8 caracteres", "At least 8 characters")} />
            <button className="fm-btn" disabled={busy || otp.length !== 6 || password.length < 8}>{busy ? tx("Guardando…", "Saving…") : tx("Guardar y entrar", "Save and sign in")}</button>
            <button type="button" className="fm-link" onClick={() => setMode("login")}>{tx("Volver", "Back")}</button>
          </form>
        )}
      </div>
    </main>
  );
}

// ── Live map ───────────────────────────────────────────────────────────────

/** The GPS alone says where the bus stopped, never that the child got on or arrived. */
const stopWord = (tx: Tx, r: LiveRun) => r.stop && !r.stop.confirmed && r.stop.status === (r.leg === "to_school" ? "onboard" : "dropped")
  ? tx("El bus paró en casa", "The bus stopped at home") : STOP_WORD(tx)[r.stop?.status ?? ""] ?? tx("En ruta", "On the road");

function LiveMap({ run }: { run: LiveRun }) {
  const tx = useTx();
  const el = useRef<HTMLDivElement>(null);
  const m = useRef<any>(null);
  const L = useRef<any>(null);
  const layers = useRef<any[]>([]);
  const fitted = useRef(false);

  useEffect(() => {
    let off = false;
    (async () => {
      const Lf = await loadLeaflet();
      if (off || !el.current || m.current) return;
      L.current = Lf;
      m.current = Lf.map(el.current, { zoomControl: false, attributionControl: true }).setView([-2.17, -79.9], 14);
      addTiles(Lf, m.current);
      draw();
    })();
    return () => { off = true; m.current?.remove(); m.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function draw() {
    const Lf = L.current, map = m.current;
    if (!Lf || !map) return;
    layers.current.forEach((x) => x.remove());
    layers.current = [];
    const pts: [number, number][] = [];
    const add = (lat: number, lng: number, html: string) => {
      layers.current.push(Lf.marker([lat, lng], { icon: Lf.divIcon({ html, className: "", iconSize: [0, 0] }), keyboard: false }).addTo(map));
      pts.push([lat, lng]);
    };
    if (run.stop?.lat != null && run.stop.lng != null && run.riding) add(run.stop.lat, run.stop.lng, `<div class="fm-pin home">🏠</div>`);
    if (run.school) add(run.school.lat, run.school.lng, `<div class="fm-pin school">🏫</div>`);
    if (run.bus) add(run.bus.lat, run.bus.lng, `<div class="bt-marker${run.bus.fresh ? "" : " stale"}"><span class="bt-dot" style="background:#1a1403"></span>${esc(run.plate ?? "BUS")}</div>`);
    if (!fitted.current && pts.length) {
      map.fitBounds(pts, { padding: [46, 46], maxZoom: 16 });
      fitted.current = true;
    } else if (run.bus) map.panTo([run.bus.lat, run.bus.lng], { animate: true });
  }
  useEffect(draw, [run]);
  return <div ref={el} className="fm-map" role="img" aria-label={tx("Mapa con la posición del bus", "Map with the bus's position")} />;
}

function LiveView({ child, token, onClose }: { child: Child; token: string; onClose: () => void }) {
  const tx = useTx();
  const [runs, setRuns] = useState<LiveRun[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pick, setPick] = useState(0);
  useEffect(() => {
    let off = false;
    const load = () => api(tx, `live?student_id=${child.id}`, { token }).then((d) => { if (!off) { setRuns(d.runs); setError(null); } }).catch((e) => !off && setError(e.message));
    load();
    const t = setInterval(() => document.visibilityState === "visible" && load(), 5000);
    return () => { off = true; clearInterval(t); };
  }, [child.id, token, tx]);
  const run = runs?.[Math.min(pick, (runs?.length ?? 1) - 1)];

  return (
    <div className="fm-live">
      <header className="fm-live-head">
        <button className="fm-icon-btn" onClick={onClose} aria-label={tx("Volver", "Back")}><Icon name="arrow" size={20} /></button>
        <div style={{ minWidth: 0 }}>
          <div className="fm-eyebrow">{run ? `${run.route} · ${run.leg_label}` : tx("Bus de", "Bus of")}</div>
          <div className="fm-live-title">{first(child.name)}</div>
        </div>
      </header>
      {error && <div className="fm-error" role="alert" style={{ margin: 14 }}>{error}</div>}
      {runs && runs.length === 0 && (
        <div className="fm-empty">
          <div className="fm-tile"><Icon name="bus" size={26} /></div>
          <strong>{tx("El bus no está en ruta ahora", "The bus isn't on the road now")}</strong>
          <span>{tx("Aparece aquí cuando el conductor empiece un recorrido de ", "It appears here when the driver starts a run for ")}{first(child.name)}.</span>
        </div>
      )}
      {run && (
        <>
          {runs!.length > 1 && (
            <div className="fm-seg" role="tablist">{runs!.map((r, i) => <button key={r.run_id} role="tab" aria-selected={i === pick} className={i === pick ? "on" : ""} onClick={() => setPick(i)}>{r.route}</button>)}</div>
          )}
          <LiveMap run={run} />
          <div className="fm-eta">
            {!run.bus ? (
              <><strong>{run.riding && run.stop ? stopWord(tx, run) : tx("Bus en ruta", "Bus on the road")}</strong><span>{tx("Este bus no está mostrando su ubicación. Te avisamos de cada cambio.", "This bus isn't showing its location. We'll tell you about every change.")}</span></>
            ) : !run.bus.fresh ? (
              <><strong>{tx("Actualizando…", "Updating…")}</strong><span>{tx("Última ubicación ", "Last location ")}{ago(tx, run.bus.updated_at)}{tx(". Puede ser una zona sin señal.", ". It may be an area with no signal.")}</span></>
            ) : run.eta_min != null ? (
              <><div className="fm-eta-num">{run.eta_min}<small> min</small></div><span>{run.leg === "to_school" ? tx("para llegar a tu casa", "until it reaches your home") : tx(`para que ${first(child.name)} llegue a casa`, `until ${first(child.name)} gets home`)} · {run.distance_m! < 1000 ? `${run.distance_m} m` : `${(run.distance_m! / 1000).toFixed(1)} km`}</span></>
            ) : run.riding && run.stop ? (
              <><strong>{stopWord(tx, run)}</strong><span>{run.status === "boarding" ? tx("Subiendo al bus en el colegio.", "Getting on the bus at school.") : run.leg === "to_school" && run.stop.status === "onboard" && run.stop.confirmed ? tx("Rumbo al colegio.", "On the way to school.") : tx("Te avisamos de cada cambio.", "We'll tell you about every change.")}</span></>
            ) : (
              <><strong>{tx("Bus en ruta", "Bus on the road")}</strong><span>{tx("Hoy ", "Today ")}{first(child.name)}{tx(" no viaja en este recorrido; ves el bus porque es una de sus rutas.", " isn't riding on this run; you see the bus because it's one of their routes.")}</span></>
            )}
            <div className="fm-eta-meta">
              {run.plate && <span className="fm-plate">{run.plate}</span>}
              {run.driver && <span><Icon name="driver" size={14} /> {run.driver}</span>}
              {run.bus && <span className="fm-dim">{run.bus.fresh ? tx("En vivo", "Live") : tx("Sin señal", "No signal")}</span>}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

// ── Alerts with the page closed ────────────────────────────────────────────

type PushState = "loading" | "on" | "off" | "blocked" | "install" | "https" | "no";

/** What this phone can do about alerts with the page closed, and the switch for it. */
function usePush(token: string) {
  const tx = useTx();
  const [state, setState] = useState<PushState>("loading");
  useEffect(() => {
    (async () => {
      if (!window.isSecureContext) return setState("https");
      if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
        // iPhones allow it only for pages added to the home screen
        return setState(/iPhone|iPad/.test(navigator.userAgent) ? "install" : "no");
      }
      if (Notification.permission === "denied") return setState("blocked");
      const reg = await navigator.serviceWorker.register("/avisos-sw.js", { scope: "/familia" });
      const sub = await reg.pushManager.getSubscription();
      if (sub && Notification.permission === "granted") {
        // Tell the server again: another parent may have used this browser before
        const j = sub.toJSON();
        await api(tx, "push_on", { token, body: { endpoint: j.endpoint, p256dh: j.keys?.p256dh, auth: j.keys?.auth } });
        return setState("on");
      }
      setState("off");
    })().catch(() => setState("off"));
  }, [token, tx]);
  const turnOn = async () => {
    if ((await Notification.requestPermission()) !== "granted") { setState("blocked"); throw new Error(tx("El navegador no dio permiso para los avisos.", "The browser didn't allow the alerts.")); }
    const { key } = await api(tx, "push_key", { token });
    const reg = await navigator.serviceWorker.ready;
    const raw = Uint8Array.from(atob(key.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
    await (await reg.pushManager.getSubscription())?.unsubscribe();
    const j = (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: raw })).toJSON();
    await api(tx, "push_on", { token, body: { endpoint: j.endpoint, p256dh: j.keys?.p256dh, auth: j.keys?.auth } });
    setState("on");
  };
  const turnOff = async () => {
    await api(tx, "push_off", { token, body: {} });
    const reg = await navigator.serviceWorker.getRegistration("/familia");
    await (await reg?.pushManager.getSubscription())?.unsubscribe();
    setState("off");
  };
  return { state, turnOn, turnOff };
}

function PushCard({ push, say }: { push: ReturnType<typeof usePush>; say: (m: string) => void }) {
  const tx = useTx();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (push.state === "loading" || push.state === "on") return null;
  const text: Record<string, [string, string]> = {
    off: [tx("Recibe los avisos con el teléfono guardado", "Get the alerts with your phone in your pocket"), tx("Cuando el bus esté cerca, al subir y al llegar, aunque esta página esté cerrada.", "When the bus is near, on boarding and on arrival, even with this page closed.")],
    blocked: [tx("Los avisos están bloqueados en este navegador", "Alerts are blocked in this browser"), tx("Ábrelos en los ajustes del sitio (el candado junto a la dirección) y vuelve a entrar.", "Allow them in the site's settings (the lock next to the address) and come back.")],
    install: [tx("En iPhone, primero agrega esta página al inicio", "On iPhone, first add this page to the home screen"), tx("Toca Compartir y luego “Agregar a inicio”. Ábrela desde ahí para activar los avisos.", "Tap Share and then “Add to Home Screen”. Open it from there to turn on the alerts.")],
    https: [tx("Con esta página cerrada no te llegan avisos", "With this page closed you get no alerts"), tx("La empresa todavía no activa la conexión segura (https). Deja la página abierta mientras esperas el bus.", "The company hasn't turned on the secure connection (https) yet. Keep the page open while you wait for the bus.")],
    no: [tx("Este navegador no puede avisarte con la página cerrada", "This browser can't alert you with the page closed"), tx("Ábrela en Chrome, Firefox o Edge, o deja la página abierta mientras esperas el bus.", "Open it in Chrome, Firefox or Edge, or keep the page open while you wait for the bus.")],
  };
  const [title, sub] = text[push.state];
  return (
    <section className="fm-push" aria-label={tx("Avisos con la página cerrada", "Alerts with the page closed")}>
      <Icon name="bell" size={20} />
      <div><strong>{title}</strong><p>{sub}</p>{error && <p role="alert" style={{ color: "#9b2c2c" }}>{error}</p>}
        {push.state === "off" && <button className="fm-btn" disabled={busy} onClick={async () => {
          setBusy(true); setError(null);
          try { await push.turnOn(); say(tx("Avisos activados en este teléfono.", "Alerts are on for this phone.")); } catch (e: any) { setError(e.message || tx("No se pudo activar. Inténtalo de nuevo.", "It couldn't be turned on. Try again.")); }
          setBusy(false);
        }}>{busy ? tx("Activando…", "Turning on…") : tx("Activar avisos", "Turn on alerts")}</button>}
      </div>
    </section>
  );
}

// ── Sheets: absence, history, profile ──────────────────────────────────────

function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  const tx = useTx();
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  return (
    <div className="fm-backdrop" onClick={onClose}>
      <div className="fm-panel" role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <div className="fm-panel-head"><h2>{title}</h2><button className="fm-icon-btn light" onClick={onClose} aria-label={tx("Cerrar", "Close")}><Icon name="close" size={18} /></button></div>
        {children}
      </div>
    </div>
  );
}

function nextDays(tx: Tx, today: string, n: number) {
  const out: { date: string; label: string }[] = [];
  const d = new Date(`${today}T12:00:00Z`);
  for (let i = 0; out.length < n && i < 14; i++) {
    const x = new Date(d.getTime() + i * 86400000);
    if (i > 1 && (x.getUTCDay() === 0 || x.getUTCDay() === 6)) continue;
    const date = x.toISOString().slice(0, 10);
    out.push({ date, label: i === 0 ? tx("Hoy", "Today") : i === 1 ? tx("Mañana", "Tomorrow") : x.toLocaleDateString(tx("es-EC", "en-US"), { weekday: "short", day: "numeric", timeZone: "UTC" }) });
  }
  return out;
}

function AbsenceSheet({ child, today, token, onClose, onDone }: { child: Child; today: string; token: string; onClose: () => void; onDone: (msg: string) => void }) {
  const tx = useTx();
  const days = nextDays(tx, today, 6);
  const [date, setDate] = useState(today);
  const [shift, setShift] = useState<"am" | "pm" | "both">("both");
  const [reason, setReason] = useState<string>("sick");
  const [note, setNote] = useState("");
  const [list, setList] = useState<any[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { api(tx, `absences?student_id=${child.id}`, { token }).then((d) => setList(d.absences)).catch(() => {}); }, [child.id, token, tx]);
  const SH = { am: tx("Ida", "To school"), pm: tx("Regreso", "Going home"), both: tx("Todo el día", "All day") };
  return (
    <Sheet title={tx(`${first(child.name)} no viaja`, `${first(child.name)} isn't riding`)} onClose={onClose}>
      <div className="fm-group"><span className="fm-label">{tx("¿Qué día?", "Which day?")}</span>
        <div className="fm-chips">{days.map((d) => <button key={d.date} className={`fm-chip${date === d.date ? " on" : ""}`} aria-pressed={date === d.date} onClick={() => setDate(d.date)}>{d.label}</button>)}</div>
      </div>
      <div className="fm-group"><span className="fm-label">{tx("¿Qué viaje?", "Which trip?")}</span>
        <div className="fm-chips">{(["both", "am", "pm"] as const).map((s) => <button key={s} className={`fm-chip${shift === s ? " on" : ""}`} aria-pressed={shift === s} onClick={() => setShift(s)}>{SH[s]}</button>)}</div>
      </div>
      <div className="fm-group"><span className="fm-label">{tx("Motivo (opcional)", "Reason (optional)")}</span>
        <div className="fm-chips">{[["sick", tx("Enfermedad", "Sick")], ["travel", tx("Viaje", "Trip")], ["other", tx("Otro motivo", "Another reason")]].map(([k, l]) => <button key={k} className={`fm-chip${reason === k ? " on" : ""}`} aria-pressed={reason === k} onClick={() => setReason(k)}>{l}</button>)}</div>
        <input className="fm-input" style={{ marginTop: 10 }} placeholder={tx("Nota para la empresa (opcional)", "Note for the company (optional)")} value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} />
      </div>
      {error && <div className="fm-error" role="alert">{error}</div>}
      <button className="fm-btn" disabled={busy} onClick={async () => {
        setBusy(true); setError(null);
        try {
          const d = await api(tx, "absence", { token, body: { student_id: child.id, date, shift, reason, note } });
          setList(d.absences);
          onDone(tx(`Listo: ${first(child.name)} no viaja ${days.find((x) => x.date === date)?.label.toLowerCase()} (${SH[shift].toLowerCase()}).`, `Done: ${first(child.name)} isn't riding ${days.find((x) => x.date === date)?.label.toLowerCase()} (${SH[shift].toLowerCase()}).`));
        } catch (e: any) { setError(e.message); }
        setBusy(false);
      }}>{busy ? tx("Enviando…", "Sending…") : tx("Avisar a la empresa", "Tell the company")}</button>
      {list.length > 0 && (
        <div className="fm-group" style={{ marginTop: 18 }}><span className="fm-label">{tx("Avisos enviados", "Notices sent")}</span>
          {list.map((a) => (
            <div key={a.id} className="fm-line">
              <span><strong>{a.service_date === today ? tx("Hoy", "Today") : new Date(`${a.service_date}T12:00:00Z`).toLocaleDateString(tx("es-EC", "en-US"), { weekday: "long", day: "numeric", month: "short", timeZone: "UTC" })}</strong> · {SH[a.shift as "am"]}</span>
              <button className="fm-link" onClick={async () => { const d = await api(tx, "absence_cancel", { token, body: { id: a.id } }); setList(d.absences); onDone(tx("Aviso cancelado: viaja como siempre.", "Notice cancelled: they ride as usual.")); }}>{tx("Cancelar", "Cancel")}</button>
            </div>
          ))}
        </div>
      )}
    </Sheet>
  );
}

function HistorySheet({ child, token, onClose }: { child: Child; token: string; onClose: () => void }) {
  const tx = useTx();
  const [d, setD] = useState<any>(null);
  useEffect(() => { api(tx, `history?student_id=${child.id}`, { token }).then(setD).catch(() => setD({ history: [], plan: [] })); }, [child.id, token, tx]);
  const DAYS = ["D", "L", "M", "M", "J", "V", "S"];
  return (
    <Sheet title={tx(`Viajes de ${first(child.name)}`, `Trips of ${first(child.name)}`)} onClose={onClose}>
      {!d ? <p className="fm-p">{tx("Cargando…", "Loading…")}</p> : (
        <>
          <div className="fm-group"><span className="fm-label">{tx("Sus rutas", "Their routes")}</span>
            {d.plan.length === 0 && <p className="fm-p">{tx("Todavía no está en ninguna ruta.", "Not on any route yet.")}</p>}
            {d.plan.map((p: any, i: number) => (
              <div key={i} className="fm-line"><span><strong>{p.route}</strong> · {p.leg_label}</span>
                <span className="fm-days">{[1, 2, 3, 4, 5, 6, 0].map((x) => <i key={x} className={p.days.includes(x) ? "on" : ""}>{DAYS[x]}</i>)}</span></div>
            ))}
          </div>
          <div className="fm-group"><span className="fm-label">{tx("Últimos 30 días", "Last 30 days")}</span>
            {d.history.length === 0 && <p className="fm-p">{tx("Aún no hay viajes registrados.", "No trips recorded yet.")}</p>}
            {d.history.map((h: any, i: number) => (
              <div key={i} className="fm-line">
                <span><strong>{new Date(`${h.date}T12:00:00Z`).toLocaleDateString(tx("es-EC", "en-US"), { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" })}</strong> · {h.leg_label}</span>
                <span className={`fm-tag ${h.status === "onboard" && h.leg === "from_school" && h.run_status === "completed" ? "no_show" : ["dropped", "onboard"].includes(h.status) && h.by === "gps" ? "approaching" : h.status}`}>{(h.status === "dropped" || (h.status === "onboard" && h.leg === "to_school")) && h.by === "gps" ? tx(`Paró en casa ${hm(tx, h.dropped_at ?? h.boarded_at)}`, `Stopped at home ${hm(tx, h.dropped_at ?? h.boarded_at)}`) : h.status === "onboard" && h.leg === "to_school" ? tx(`Subió ${hm(tx, h.boarded_at)}`, `Got on ${hm(tx, h.boarded_at)}`) : h.status === "onboard" ? (h.run_status === "completed" ? tx("Entrega sin confirmar", "Drop-off not confirmed") : tx(`Subió ${hm(tx, h.boarded_at)}`, `Got on ${hm(tx, h.boarded_at)}`)) : h.status === "dropped" ? tx(`Llegó ${hm(tx, h.dropped_at)}`, `Arrived ${hm(tx, h.dropped_at)}`) : STOP_WORD(tx)[h.status] ?? h.status}</span>
              </div>
            ))}
          </div>
        </>
      )}
    </Sheet>
  );
}

function ProfileSheet({ push, home, token, onClose, onSaved, onLogout }: { push: ReturnType<typeof usePush>; home: Home; token: string; onClose: () => void; onSaved: (h: Home, msg: string) => void; onLogout: () => void }) {
  const tx = useTx();
  const [name, setName] = useState(home.parent.name);
  const [phone, setPhone] = useState(home.parent.phone ?? "");
  const [busy, setBusy] = useState(false);
  return (
    <Sheet title={tx("Tu cuenta", "Your account")} onClose={onClose}>
      <div className="fm-form">
        <div className="fm-kv"><span>{tx("Correo", "Email")}</span><strong>{home.parent.email}</strong></div>
        <Field label={tx("Tu nombre", "Your name")} value={name} onChange={(e) => setName(e.target.value)} />
        <Field label={tx("Teléfono", "Phone")} type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
        <button className="fm-btn ghost" disabled={busy} onClick={async () => { setBusy(true); try { onSaved(await api(tx, "profile", { token, body: { name, phone } }), tx("Datos guardados.", "Saved.")); } catch {} setBusy(false); }}>{tx("Guardar", "Save")}</button>
      </div>
      <div className="fm-group" style={{ marginTop: 18 }}><span className="fm-label">{tx("Avisos", "Alerts")}</span>
        {home.children.map((c) => (
          <label key={c.id} className="fm-line">
            <span>{tx("Avisos de ", "Alerts about ")}<strong>{first(c.name)}</strong></span>
            <input type="checkbox" className="fm-switch" checked={c.notify} onChange={async (e) => onSaved(await api(tx, "notify", { token, body: { student_id: c.id, on: e.target.checked } }), e.target.checked ? tx(`Recibirás los avisos de ${first(c.name)}.`, `You'll get the alerts about ${first(c.name)}.`) : tx(`Ya no recibirás avisos de ${first(c.name)}.`, `You won't get alerts about ${first(c.name)} any more.`))} />
          </label>
        ))}
        {(push.state === "on" || push.state === "off") && (
          <label className="fm-line"><span>{tx("Avisos en este teléfono con la página cerrada", "Alerts on this phone with the page closed")}</span>
            <input type="checkbox" className="fm-switch" checked={push.state === "on"} onChange={(e) => { (e.target.checked ? push.turnOn() : push.turnOff()).catch(() => {}); }} />
          </label>
        )}
        <p className="fm-small">{tx("Aunque apagues los avisos de un hijo, si algo no cuadra alguien de la familia siempre lo recibe.", "Even if you turn off a child's alerts, when something doesn't add up someone in the family always gets told.")}</p>
        <p className="fm-small">{tx("Los cambios de dirección o de notas médicas los hace la empresa: ", "The company makes changes to addresses or medical notes: ")}{home.company.contact ?? tx("llámales", "call them")}.</p>
      </div>
      <p className="fm-small" style={{ marginTop: 14 }}><span>{tx("¿Prefieres una app? ", "Prefer an app? ")}<a href={APPS_URL} target="_blank" rel="noreferrer" style={{ color: "var(--busy)", fontWeight: 650, textDecoration: "underline", display: "inline-block", padding: "6px 0" }}>{tx("Descárgala para Android", "Download it for Android")}</a></span></p>
      <LangButton className="fm-btn ghost" />
      <button className="fm-btn danger" onClick={onLogout} style={{ marginTop: 10 }}><Icon name="logout" size={17} />{tx(" Salir de este navegador", " Sign out of this browser")}</button>
    </Sheet>
  );
}

// ── Home ───────────────────────────────────────────────────────────────────

/** The bus stopped at home but nobody said the child got off: only the family can tell. */
function ArrivedAsk({ c, leg, token, company, onAnswer }: { c: Child; leg: Leg; token: string; company: Home["company"]; onAnswer: (h: Home, m: string) => void }) {
  const tx = useTx();
  const [busy, setBusy] = useState(false);
  const [alarm, setAlarm] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const n = first(c.name), tel = company.contact?.replace(/[^\d+]/g, "");
  const answer = async (arrived: boolean) => {
    setBusy(true); setError(null);
    // The phone numbers come first: they must not wait for the network
    if (!arrived) setAlarm(true);
    try {
      const h = await api<Home>(tx, "confirm", { token, body: { student_id: c.id, run_id: leg.run_id, arrived } });
      if (arrived) onAnswer(h, tx(`Gracias: ${n} está en casa.`, `Thanks: ${n} is home.`)); else setSent(true);
    } catch (e: any) { setError(e.message); }
    setBusy(false);
  };
  if (alarm) return (
    <div className="fm-ask stop" role="alert">
      <strong>{tx("Llama ahora a la oficina.", "Call the office now.")}</strong>
      <p>{sent ? tx("Tu aviso ya les llegó.", "They already have your notice.") : error ? tx("Tu aviso no salió: no hay conexión.", "Your notice didn't go out: there's no connection.") : tx("Enviando tu aviso…", "Sending your notice…")}</p>
      {tel ? <a className="fm-btn urgent" href={`tel:${tel}`}><Icon name="phone" size={17} />{tx(" Llamar · ", " Call · ")}{company.contact}</a> : <p>{tx("Llama a ", "Call ")}{company.name}.</p>}
      <a className="fm-btn ghost" href="tel:911">{tx("Emergencia: 911", "Emergency: 911")}</a>
    </div>
  );
  return (
    <div className="fm-ask">
      <strong>{tx(`¿${n} ya está en casa?`, `Is ${n} home yet?`)}</strong>
      {error && <p role="alert" style={{ color: "#9b2c2c" }}>{error}</p>}
      <div className="fm-actions-row">
        <button className="fm-btn go" disabled={busy} onClick={() => answer(true)}><Icon name="check" size={17} stroke={2.6} />{tx(" Sí, llegó", " Yes, home")}</button>
        <button className="fm-btn danger" disabled={busy} onClick={() => answer(false)}>{tx("No ha llegado", "Not home yet")}</button>
      </div>
    </div>
  );
}

function ChildCard({ c, token, onAnswer, onLive, onAbsence, onHistory, idx, company }: { c: Child; token: string; onAnswer: (h: Home, m: string) => void; idx: number; onLive: () => void; onAbsence: () => void; onHistory: () => void; company: Home["company"] }) {
  const tx = useTx();
  // Something is wrong (didn't board, drop-off not confirmed): calling comes first.
  const tel = c.status.kind === "missed" ? company.contact?.replace(/[^\d+]/g, "") : null;
  const ask = c.legs.find((l) => l.leg === "from_school" && l.run_id && !l.absent
    && ((l.stop_status === "dropped" && !l.confirmed) || (l.run_status === "completed" && (["onboard", "pending", "approaching"].includes(l.stop_status ?? "") || (["no_show", "skipped"].includes(l.stop_status ?? "") && l.boarded_at)))));
  const live = c.legs.some((l) => l.run_status === "active" || l.run_status === "boarding") || c.watch_runs.length > 0;
  return (
    <article className="fm-card fm-in" style={{ animationDelay: `${idx * 60}ms` }}>
      <div className="fm-card-top">
        <Avatar name={c.name} src={c.photo_url} />
        <div style={{ minWidth: 0, flex: 1 }}>
          <h2 className="fm-name">{c.name}</h2>
          <div className="fm-dim">{c.school ?? ""}</div>
        </div>
      </div>
      <div className={`fm-status ${TONE[c.status.kind] ?? ""}`} aria-live="polite">
        <Icon name={STATUS_ICON[c.status.kind] ?? "bus"} size={18} />
        <span>{c.status.label}</span>
        {c.status.kind === "near" && <span className="fm-pulse" aria-hidden />}
      </div>
      {ask && <ArrivedAsk c={c} leg={ask} token={token} company={company} onAnswer={onAnswer} />}
      {c.legs.length > 0 && (
        <ol className="fm-legs">
          {c.legs.map((l, i) => (
            <li key={i} className={l.absent ? "off" : ""}>
              <span className="fm-time">{l.time ?? "—"}</span>
              <span className="fm-leg">{l.leg_label}<small>{l.route}</small></span>
              <span className={`fm-tag ${l.leg === "from_school" && l.stop_status === "onboard" && l.run_status === "completed" ? "no_show" : l.stop_status === "dropped" && !l.confirmed ? "approaching" : l.stop_status ?? (l.run_status ?? "")}`}>
                {l.absent ? tx("No viaja", "Not riding") : l.leg === "to_school" && l.run_status === "completed" && (["pending", "approaching"].includes(l.stop_status ?? "") || (l.stop_status === "onboard" && !l.confirmed)) ? tx("Sin confirmar", "Not confirmed") : (l.stop_status === "dropped" || l.stop_status === "onboard") && !l.confirmed ? tx("Paró en casa", "Stopped at home") : l.stop_status === "onboard" && l.leg === "to_school" && l.run_status === "completed" ? tx("Llegó", "Arrived") : l.stop_status === "onboard" && l.run_status === "completed" ? tx("Sin confirmar", "Not confirmed") : l.stop_status ? STOP_WORD(tx)[l.stop_status] : l.run_status === "completed" ? tx("Terminó", "Ended") : l.run_status ? tx("En ruta", "On the road") : tx("Pendiente", "Pending")}
              </span>
            </li>
          ))}
        </ol>
      )}
      <div className="fm-actions">
        {tel && <a className="fm-btn urgent" href={`tel:${tel}`}><Icon name="phone" size={17} />{tx(" Llamar a la oficina · ", " Call the office · ")}{company.contact}</a>}
        <button className={`fm-btn${live ? "" : " ghost"}`} onClick={onLive}><Icon name="map" size={17} /> {live ? tx("Ver el bus en vivo", "See the bus live") : tx("Ver el bus", "See the bus")}</button>
        <div className="fm-actions-row">
          <button className="fm-btn ghost" onClick={onAbsence}><Icon name="calendar" size={16} />{tx(" No viaja", " Not riding")}</button>
          <button className="fm-btn ghost" onClick={onHistory}><Icon name="clock" size={16} />{tx(" Viajes", " Trips")}</button>
        </div>
      </div>
    </article>
  );
}

function App({ token, onLogout }: { token: string; onLogout: () => void }) {
  const tx = useTx();
  const [home, setHome] = useState<Home | null>(null);
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState<{ kind: "live" | "absence" | "history" | "profile"; child?: Child } | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [banner, setBanner] = useState<Alert | null>(null);
  const [seen, setSeen] = useState<string>(() => (typeof window !== "undefined" && localStorage.getItem(SEEN)) || "");
  const lastAlert = useRef<string | null>(null);

  const push = usePush(token);
  const say = (m: string) => { setToast(m); setTimeout(() => setToast((t) => (t === m ? null : t)), 3200); };

  const load = useCallback(async () => {
    try {
      const [h, a] = await Promise.all([api<Home>(tx, "home", { token }), api<{ alerts: Alert[] }>(tx, "alerts", { token })]);
      setHome(h); setAlerts(a.alerts); setError(null);
      const newest = a.alerts[0];
      if (newest && lastAlert.current && newest.created_at > lastAlert.current) {
        setBanner(newest);
        navigator.vibrate?.([80, 60, 80]);
        setTimeout(() => setBanner((b) => (b?.id === newest.id ? null : b)), 7000);
      }
      if (newest) lastAlert.current = newest.created_at;
      else lastAlert.current ??= new Date(0).toISOString();
    } catch (e: any) {
      if (e.code === "unauthorized") onLogout();
      else setError(e.message);
    }
  }, [token, onLogout, tx]);

  useEffect(() => {
    // load() fetches first; its state updates land after the response, not during the effect
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
    const t = setInterval(() => document.visibilityState === "visible" && load(), 12000);
    const v = () => document.visibilityState === "visible" && load();
    document.addEventListener("visibilitychange", v);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", v); };
  }, [load]);

  const unread = alerts.filter((a) => a.created_at > seen).length;
  const markSeen = () => { if (alerts[0]) { localStorage.setItem(SEEN, alerts[0].created_at); setSeen(alerts[0].created_at); } };

  if (!home) {
    return (
      <main className="fm-app">
        <header className="fm-top"><div className="fm-brand"><BusMark size={30} /><span>BusTracker</span></div></header>
        {error ? <div className="fm-error" role="alert" style={{ margin: 18 }}>{error} <button className="fm-link" onClick={load}>{tx("Reintentar", "Try again")}</button></div>
          : <div className="fm-skeleton" aria-busy="true"><div /><div /></div>}
      </main>
    );
  }

  if (view?.kind === "live" && view.child) return <LiveView child={view.child} token={token} onClose={() => { setView(null); load(); }} />;

  return (
    <main className="fm-app">
      <header className="fm-top">
        <div className="fm-brand"><BusMark size={30} /><span>{home.company.name}</span></div>
        <button className="fm-icon-btn" onClick={() => setView({ kind: "profile" })} aria-label={tx("Tu cuenta", "Your account")}><Icon name="settings" size={20} /></button>
        <div className="fm-hello">{tx("Hola, ", "Hello, ")}{first(home.parent.name)}</div>
      </header>

      {banner && (
        <button className="fm-banner" role="status" onClick={() => setBanner(null)}>
          <Icon name="bell" size={18} /><span><strong>{banner.title}</strong>{banner.body}</span>
        </button>
      )}
      {error && <div className="fm-note" role="status" style={{ margin: "12px 18px 0" }}>{tx("Sin conexión: mostramos lo último que vimos. ", "No connection: this is the last we saw. ")}{error}</div>}

      {home.children.length > 0 && <PushCard push={push} say={say} />}

      <section className="fm-list">
        {home.children.length === 0 && (
          <div className="fm-empty"><div className="fm-tile"><Icon name="student" size={26} /></div><strong>{tx("Aún no hay estudiantes en tu cuenta", "No students in your account yet")}</strong><span>{tx("Pide a ", "Ask ")}{home.company.name}{tx(" que te asigne a tus hijos", " to assign your children to you")}{home.company.contact ? ` (${home.company.contact})` : ""}.</span></div>
        )}
        {home.children.map((c, i) => (
          <ChildCard key={c.id} c={c} idx={i} company={home.company} token={token} onAnswer={(h, m) => { setHome(h); say(m); }}
            onLive={() => setView({ kind: "live", child: c })}
            onAbsence={() => setView({ kind: "absence", child: c })}
            onHistory={() => setView({ kind: "history", child: c })} />
        ))}
      </section>

      <section className="fm-feed" aria-label={tx("Avisos", "Alerts")}>
        <div className="fm-feed-head">
          <h2>{tx("Avisos ", "Alerts ")}{unread > 0 && <span className="fm-badge">{unread}</span>}</h2>
          {unread > 0 && <button className="fm-link" onClick={markSeen}>{tx("Marcar como vistos", "Mark as read")}</button>}
        </div>
        {alerts.length === 0 && <p className="fm-p fm-dim">{tx("Aquí verás cuando el bus esté cerca, al subir y al llegar a casa.", "Here you'll see when the bus is near, when they get on and when they get home.")}</p>}
        {alerts.slice(0, 15).map((a) => (
          <div key={a.id} className={`fm-alert ${a.kind}${a.created_at > seen ? " new" : ""}`}>
            <span className="fm-alert-dot" aria-hidden />
            <div><strong>{a.title}</strong><p>{a.body}</p><time dateTime={a.created_at}>{ago(tx, a.created_at)}</time></div>
          </div>
        ))}
      </section>

      {home.company.contact && <a className="fm-call" href={`tel:${home.company.contact.replace(/[^\d+]/g, "")}`}><Icon name="phone" size={16} />{tx(" Llamar a ", " Call ")}{home.company.name}</a>}

      {view?.kind === "absence" && view.child && <AbsenceSheet child={view.child} today={home.today} token={token} onClose={() => setView(null)} onDone={(m) => { say(m); load(); }} />}
      {view?.kind === "history" && view.child && <HistorySheet child={view.child} token={token} onClose={() => setView(null)} />}
      {view?.kind === "profile" && <ProfileSheet push={push} home={home} token={token} onClose={() => setView(null)} onSaved={(h, m) => { setHome((x) => ({ ...x!, ...h })); say(m); }} onLogout={async () => { await api(tx, "logout", { token, body: {} }).catch(() => {}); onLogout(); }} />}

      {toast && <div className="fm-toast" role="status" aria-live="polite"><Icon name="check" size={16} stroke={2.4} /> {toast}</div>}
    </main>
  );
}

export default function FamilyApp() {
  const [token, setToken] = useState<string | null>(null);
  const [code, setCode] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get("code");
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reading the browser's storage once, after hydration
    setCode(q); setToken(localStorage.getItem(TOKEN)); setReady(true);
  }, []);
  const logout = useCallback(() => { localStorage.removeItem(TOKEN); setToken(null); }, []);
  if (!ready) return null;
  if (!token || code) {
    return <Gate code={token ? code : code} onToken={(t) => {
      localStorage.setItem(TOKEN, t);
      if (code) window.history.replaceState(null, "", "/familia");
      setCode(null); setToken(t);
    }} />;
  }
  return <App token={token} onLogout={logout} />;
}
