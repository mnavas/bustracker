"use client";
/* eslint-disable @typescript-eslint/no-explicit-any */

/* The parent page (/familia): everything the parent app does, in a phone browser.
   Same API as the app (/api/family/*), same device-token model: this browser gets
   its own token, kept in localStorage, revocable from the dashboard. */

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

async function api<T = any>(path: string, opts: { method?: string; body?: object; token?: string | null } = {}): Promise<T> {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), 12000);
  try {
    const res = await fetch(`/api/family/${path}`, {
      method: opts.method ?? (opts.body ? "POST" : "GET"),
      headers: { "Content-Type": "application/json", ...(opts.token ? { Authorization: `Bearer ${opts.token}` } : {}) },
      body: opts.body ? JSON.stringify({ device: "Navegador", ...opts.body }) : undefined,
      signal: ctl.signal,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new ApiErr(data.error ?? "server", data.message ?? "Algo falló. Inténtalo de nuevo.");
    return data as T;
  } catch (e) {
    if (e instanceof ApiErr) throw e;
    throw new ApiErr("offline", "No pudimos conectar. Revisa tu internet e inténtalo de nuevo.");
  } finally {
    clearTimeout(t);
  }
}

const TONE: Record<string, string> = { near: "yellow", coming: "yellow", boarding: "yellow", onboard: "busy", home: "go", school: "go", missed: "stop", absent: "", later: "", none: "" };
const STATUS_ICON: Record<string, IconName> = { near: "bell", coming: "bus", boarding: "school", onboard: "bus", home: "home", school: "school", missed: "close", absent: "pause", later: "clock", none: "calendar" };
const STOP_WORD: Record<string, string> = { pending: "Esperando el bus", approaching: "El bus está cerca", onboard: "En el bus", dropped: "Llegó a casa", absent: "No viaja", no_show: "No viajó", skipped: "Sin parada" };
const hm = (iso: string | null) => iso ? new Date(iso).toLocaleTimeString("es-EC", { hour: "numeric", minute: "2-digit" }) : "";
const ago = (iso: string) => {
  const s = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
  if (s < 60) return "hace un momento";
  const m = Math.round(s / 60);
  return m < 60 ? `hace ${m} min` : m < 1440 ? `hace ${Math.round(m / 60)} h` : new Date(iso).toLocaleDateString("es-EC", { day: "numeric", month: "short" });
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
      api(`invite?code=${encodeURIComponent(code)}`).then((d) => { setInvite(d); setCompany(d.company); }).catch((e) => { setError(e.message); setMode("login"); });
    }
    api("info").then((d) => setCompany((c) => c || d.company)).catch(() => {});
  }, [code]);

  async function run(fn: () => Promise<void>) {
    setBusy(true); setError(null); setNote(null);
    try { await fn(); } catch (e: any) {
      if (e.code === "unverified") { setMode("verify"); setNote(e.message); } else setError(e.message);
    }
    setBusy(false);
  }
  const done = (r: any) => { if (r.token) onToken(r.token); };

  const title = mode === "invite" ? (invite ? `Hola, ${first(invite.name)}` : "Abriendo tu invitación…")
    : mode === "verify" ? "Revisa tu correo" : mode === "forgot" || mode === "reset" ? "Nueva contraseña" : "Entra a tu cuenta";

  return (
    <main className="fm-gate">
      <div className="fm-gate-stage">
        <div className="fm-brand"><BusMark size={34} /><span>{company || "BusTracker"}</span></div>
        <div className="fm-road" aria-hidden><span /><span /><span /></div>
        <h1 className="fm-gate-title">{title}</h1>
        {mode === "invite" && invite && (
          <p className="fm-gate-sub">
            Sigue el bus escolar de <strong>{invite.children.length ? invite.children.join(" y ") : "tus hijos"}</strong>: dónde va, cuándo llega a casa y un aviso al subir y al bajar.
          </p>
        )}
        {mode === "login" && <p className="fm-gate-sub">El bus escolar de tus hijos, en vivo.</p>}
      </div>

      <div className="fm-sheet">
        {error && <div className="fm-error" role="alert" aria-live="assertive">{error}</div>}
        {note && <div className="fm-note" role="status">{note}</div>}

        {mode === "invite" && invite && (
          <form onSubmit={(e) => { e.preventDefault(); run(async () => {
            const r = await api("join", { body: { code, password } });
            if (r.step === "verify") { setMasked(r.email); setMode("verify"); } else done(r);
          }); }} className="fm-form">
            <div className="fm-kv"><span>Tu correo</span><strong>{invite.email}</strong></div>
            <Field label={invite.has_account ? "Elige una nueva contraseña" : "Elige una contraseña"} type={show ? "text" : "password"} autoComplete="new-password" minLength={8} required value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Mínimo 8 caracteres" />
            <label className="fm-check"><input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} /> Mostrar contraseña</label>
            <button className="fm-btn" disabled={busy || password.length < 8}>{busy ? "Creando…" : invite.has_account ? "Guardar y entrar" : "Crear mi cuenta"}</button>
            {invite.email_check && <p className="fm-small">Te enviaremos un código a tu correo para confirmarlo.</p>}
            <p className="fm-small"><Icon name="shield" size={14} /> Solo ves a tus hijos y su bus mientras hace su ruta.</p>
            <p className="fm-small"><span>¿Prefieres una app? <a href={APPS_URL} target="_blank" rel="noreferrer" style={{ color: "var(--busy)", fontWeight: 650, textDecoration: "underline", display: "inline-block", padding: "6px 0" }}>Descárgala para Android</a></span></p>
          </form>
        )}

        {mode === "verify" && (
          <form onSubmit={(e) => { e.preventDefault(); run(async () => done(await api("verify", { body: code ? { invite: code, code: otp } : { email, code: otp } }))); }} className="fm-form">
            <p className="fm-p">Te enviamos un código de 6 números{masked ? <> a <strong>{masked}</strong></> : ""}. Escríbelo aquí.</p>
            <input className="fm-input fm-otp" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))} placeholder="000000" aria-label="Código de 6 números" />
            <button className="fm-btn" disabled={busy || otp.length !== 6}>{busy ? "Comprobando…" : "Confirmar"}</button>
            <button type="button" className="fm-link" disabled={busy} onClick={() => run(async () => { await api("resend", { body: code ? { invite: code } : { email } }); setNote("Listo: te enviamos un código nuevo."); })}>Enviar otro código</button>
            <p className="fm-small">¿No llega? Revisa la carpeta de spam o promociones.</p>
          </form>
        )}

        {mode === "login" && (
          <form onSubmit={(e) => { e.preventDefault(); run(async () => done(await api("login", { body: { email, password } }))); }} className="fm-form">
            <Field label="Correo" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
            <Field label="Contraseña" type={show ? "text" : "password"} autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
            <label className="fm-check"><input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} /> Mostrar contraseña</label>
            <button className="fm-btn" disabled={busy}>{busy ? "Entrando…" : "Entrar"}</button>
            <button type="button" className="fm-link" onClick={() => { setMode("forgot"); setError(null); }}>Olvidé mi contraseña</button>
            <p className="fm-small">¿Primera vez? Abre el enlace o el QR de invitación que te dio la empresa.</p>
            <p className="fm-small"><span>¿Prefieres una app? <a href={APPS_URL} target="_blank" rel="noreferrer" style={{ color: "var(--busy)", fontWeight: 650, textDecoration: "underline", display: "inline-block", padding: "6px 0" }}>Descárgala para Android</a></span></p>
          </form>
        )}

        {mode === "forgot" && (
          <form onSubmit={(e) => { e.preventDefault(); run(async () => { await api("forgot", { body: { email } }); setMode("reset"); setNote("Si ese correo tiene cuenta, te llegó un código."); }); }} className="fm-form">
            <Field label="Tu correo" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
            <button className="fm-btn" disabled={busy}>{busy ? "Enviando…" : "Enviarme un código"}</button>
            <button type="button" className="fm-link" onClick={() => setMode("login")}>Volver</button>
          </form>
        )}

        {mode === "reset" && (
          <form onSubmit={(e) => { e.preventDefault(); run(async () => done(await api("reset", { body: { email, code: otp, password } }))); }} className="fm-form">
            <input className="fm-input fm-otp" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))} placeholder="000000" aria-label="Código de 6 números" />
            <Field label="Nueva contraseña" type="password" autoComplete="new-password" minLength={8} required value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Mínimo 8 caracteres" />
            <button className="fm-btn" disabled={busy || otp.length !== 6 || password.length < 8}>{busy ? "Guardando…" : "Guardar y entrar"}</button>
            <button type="button" className="fm-link" onClick={() => setMode("login")}>Volver</button>
          </form>
        )}
      </div>
    </main>
  );
}

// ── Live map ───────────────────────────────────────────────────────────────

/** The GPS alone says where the bus stopped, never that the child got on or arrived. */
const stopWord = (r: LiveRun) => r.stop && !r.stop.confirmed && r.stop.status === (r.leg === "to_school" ? "onboard" : "dropped")
  ? "El bus paró en casa" : STOP_WORD[r.stop?.status ?? ""] ?? "En ruta";

function LiveMap({ run }: { run: LiveRun }) {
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
  return <div ref={el} className="fm-map" role="img" aria-label="Mapa con la posición del bus" />;
}

function LiveView({ child, token, onClose }: { child: Child; token: string; onClose: () => void }) {
  const [runs, setRuns] = useState<LiveRun[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pick, setPick] = useState(0);
  useEffect(() => {
    let off = false;
    const load = () => api(`live?student_id=${child.id}`, { token }).then((d) => { if (!off) { setRuns(d.runs); setError(null); } }).catch((e) => !off && setError(e.message));
    load();
    const t = setInterval(() => document.visibilityState === "visible" && load(), 5000);
    return () => { off = true; clearInterval(t); };
  }, [child.id, token]);
  const run = runs?.[Math.min(pick, (runs?.length ?? 1) - 1)];

  return (
    <div className="fm-live">
      <header className="fm-live-head">
        <button className="fm-icon-btn" onClick={onClose} aria-label="Volver"><Icon name="arrow" size={20} /></button>
        <div style={{ minWidth: 0 }}>
          <div className="fm-eyebrow">{run ? `${run.route} · ${run.leg_label}` : "Bus de"}</div>
          <div className="fm-live-title">{first(child.name)}</div>
        </div>
      </header>
      {error && <div className="fm-error" role="alert" style={{ margin: 14 }}>{error}</div>}
      {runs && runs.length === 0 && (
        <div className="fm-empty">
          <div className="fm-tile"><Icon name="bus" size={26} /></div>
          <strong>El bus no está en ruta ahora</strong>
          <span>Aparece aquí cuando el conductor empiece un recorrido de {first(child.name)}.</span>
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
              <><strong>{run.riding && run.stop ? stopWord(run) : "Bus en ruta"}</strong><span>Este bus no está mostrando su ubicación. Te avisamos de cada cambio.</span></>
            ) : !run.bus.fresh ? (
              <><strong>Actualizando…</strong><span>Última ubicación {ago(run.bus.updated_at)}. Puede ser una zona sin señal.</span></>
            ) : run.eta_min != null ? (
              <><div className="fm-eta-num">{run.eta_min}<small> min</small></div><span>{run.leg === "to_school" ? "para llegar a tu casa" : `para que ${first(child.name)} llegue a casa`} · {run.distance_m! < 1000 ? `${run.distance_m} m` : `${(run.distance_m! / 1000).toFixed(1)} km`}</span></>
            ) : run.riding && run.stop ? (
              <><strong>{stopWord(run)}</strong><span>{run.status === "boarding" ? "Subiendo al bus en el colegio." : run.leg === "to_school" && run.stop.status === "onboard" && run.stop.confirmed ? "Rumbo al colegio." : "Te avisamos de cada cambio."}</span></>
            ) : (
              <><strong>Bus en ruta</strong><span>Hoy {first(child.name)} no viaja en este recorrido; ves el bus porque es una de sus rutas.</span></>
            )}
            <div className="fm-eta-meta">
              {run.plate && <span className="fm-plate">{run.plate}</span>}
              {run.driver && <span><Icon name="driver" size={14} /> {run.driver}</span>}
              {run.bus && <span className="fm-dim">{run.bus.fresh ? "En vivo" : "Sin señal"}</span>}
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
        await api("push_on", { token, body: { endpoint: j.endpoint, p256dh: j.keys?.p256dh, auth: j.keys?.auth } });
        return setState("on");
      }
      setState("off");
    })().catch(() => setState("off"));
  }, [token]);
  const turnOn = async () => {
    if ((await Notification.requestPermission()) !== "granted") { setState("blocked"); throw new Error("El navegador no dio permiso para los avisos."); }
    const { key } = await api("push_key", { token });
    const reg = await navigator.serviceWorker.ready;
    const raw = Uint8Array.from(atob(key.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
    await (await reg.pushManager.getSubscription())?.unsubscribe();
    const j = (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: raw })).toJSON();
    await api("push_on", { token, body: { endpoint: j.endpoint, p256dh: j.keys?.p256dh, auth: j.keys?.auth } });
    setState("on");
  };
  const turnOff = async () => {
    await api("push_off", { token, body: {} });
    const reg = await navigator.serviceWorker.getRegistration("/familia");
    await (await reg?.pushManager.getSubscription())?.unsubscribe();
    setState("off");
  };
  return { state, turnOn, turnOff };
}

function PushCard({ push, say }: { push: ReturnType<typeof usePush>; say: (m: string) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (push.state === "loading" || push.state === "on") return null;
  const text: Record<string, [string, string]> = {
    off: ["Recibe los avisos con el teléfono guardado", "Cuando el bus esté cerca, al subir y al llegar, aunque esta página esté cerrada."],
    blocked: ["Los avisos están bloqueados en este navegador", "Ábrelos en los ajustes del sitio (el candado junto a la dirección) y vuelve a entrar."],
    install: ["En iPhone, primero agrega esta página al inicio", "Toca Compartir y luego “Agregar a inicio”. Ábrela desde ahí para activar los avisos."],
    https: ["Con esta página cerrada no te llegan avisos", "La empresa todavía no activa la conexión segura (https). Deja la página abierta mientras esperas el bus."],
    no: ["Este navegador no puede avisarte con la página cerrada", "Ábrela en Chrome, Firefox o Edge, o deja la página abierta mientras esperas el bus."],
  };
  const [title, sub] = text[push.state];
  return (
    <section className="fm-push" aria-label="Avisos con la página cerrada">
      <Icon name="bell" size={20} />
      <div><strong>{title}</strong><p>{sub}</p>{error && <p role="alert" style={{ color: "#9b2c2c" }}>{error}</p>}
        {push.state === "off" && <button className="fm-btn" disabled={busy} onClick={async () => {
          setBusy(true); setError(null);
          try { await push.turnOn(); say("Avisos activados en este teléfono."); } catch (e: any) { setError(e.message || "No se pudo activar. Inténtalo de nuevo."); }
          setBusy(false);
        }}>{busy ? "Activando…" : "Activar avisos"}</button>}
      </div>
    </section>
  );
}

// ── Sheets: absence, history, profile ──────────────────────────────────────

function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  return (
    <div className="fm-backdrop" onClick={onClose}>
      <div className="fm-panel" role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <div className="fm-panel-head"><h2>{title}</h2><button className="fm-icon-btn light" onClick={onClose} aria-label="Cerrar"><Icon name="close" size={18} /></button></div>
        {children}
      </div>
    </div>
  );
}

function nextDays(today: string, n: number) {
  const out: { date: string; label: string }[] = [];
  const d = new Date(`${today}T12:00:00Z`);
  for (let i = 0; out.length < n && i < 14; i++) {
    const x = new Date(d.getTime() + i * 86400000);
    if (i > 1 && (x.getUTCDay() === 0 || x.getUTCDay() === 6)) continue;
    const date = x.toISOString().slice(0, 10);
    out.push({ date, label: i === 0 ? "Hoy" : i === 1 ? "Mañana" : x.toLocaleDateString("es-EC", { weekday: "short", day: "numeric", timeZone: "UTC" }) });
  }
  return out;
}

function AbsenceSheet({ child, today, token, onClose, onDone }: { child: Child; today: string; token: string; onClose: () => void; onDone: (msg: string) => void }) {
  const days = nextDays(today, 6);
  const [date, setDate] = useState(today);
  const [shift, setShift] = useState<"am" | "pm" | "both">("both");
  const [reason, setReason] = useState<string>("sick");
  const [note, setNote] = useState("");
  const [list, setList] = useState<any[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { api(`absences?student_id=${child.id}`, { token }).then((d) => setList(d.absences)).catch(() => {}); }, [child.id, token]);
  const SH = { am: "Ida", pm: "Regreso", both: "Todo el día" };
  return (
    <Sheet title={`${first(child.name)} no viaja`} onClose={onClose}>
      <div className="fm-group"><span className="fm-label">¿Qué día?</span>
        <div className="fm-chips">{days.map((d) => <button key={d.date} className={`fm-chip${date === d.date ? " on" : ""}`} aria-pressed={date === d.date} onClick={() => setDate(d.date)}>{d.label}</button>)}</div>
      </div>
      <div className="fm-group"><span className="fm-label">¿Qué viaje?</span>
        <div className="fm-chips">{(["both", "am", "pm"] as const).map((s) => <button key={s} className={`fm-chip${shift === s ? " on" : ""}`} aria-pressed={shift === s} onClick={() => setShift(s)}>{SH[s]}</button>)}</div>
      </div>
      <div className="fm-group"><span className="fm-label">Motivo (opcional)</span>
        <div className="fm-chips">{[["sick", "Enfermedad"], ["travel", "Viaje"], ["other", "Otro motivo"]].map(([k, l]) => <button key={k} className={`fm-chip${reason === k ? " on" : ""}`} aria-pressed={reason === k} onClick={() => setReason(k)}>{l}</button>)}</div>
        <input className="fm-input" style={{ marginTop: 10 }} placeholder="Nota para la empresa (opcional)" value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} />
      </div>
      {error && <div className="fm-error" role="alert">{error}</div>}
      <button className="fm-btn" disabled={busy} onClick={async () => {
        setBusy(true); setError(null);
        try {
          const d = await api("absence", { token, body: { student_id: child.id, date, shift, reason, note } });
          setList(d.absences);
          onDone(`Listo: ${first(child.name)} no viaja ${days.find((x) => x.date === date)?.label.toLowerCase()} (${SH[shift].toLowerCase()}).`);
        } catch (e: any) { setError(e.message); }
        setBusy(false);
      }}>{busy ? "Enviando…" : "Avisar a la empresa"}</button>
      {list.length > 0 && (
        <div className="fm-group" style={{ marginTop: 18 }}><span className="fm-label">Avisos enviados</span>
          {list.map((a) => (
            <div key={a.id} className="fm-line">
              <span><strong>{a.service_date === today ? "Hoy" : new Date(`${a.service_date}T12:00:00Z`).toLocaleDateString("es-EC", { weekday: "long", day: "numeric", month: "short", timeZone: "UTC" })}</strong> · {SH[a.shift as "am"]}</span>
              <button className="fm-link" onClick={async () => { const d = await api("absence_cancel", { token, body: { id: a.id } }); setList(d.absences); onDone("Aviso cancelado: viaja como siempre."); }}>Cancelar</button>
            </div>
          ))}
        </div>
      )}
    </Sheet>
  );
}

function HistorySheet({ child, token, onClose }: { child: Child; token: string; onClose: () => void }) {
  const [d, setD] = useState<any>(null);
  useEffect(() => { api(`history?student_id=${child.id}`, { token }).then(setD).catch(() => setD({ history: [], plan: [] })); }, [child.id, token]);
  const DAYS = ["D", "L", "M", "M", "J", "V", "S"];
  return (
    <Sheet title={`Viajes de ${first(child.name)}`} onClose={onClose}>
      {!d ? <p className="fm-p">Cargando…</p> : (
        <>
          <div className="fm-group"><span className="fm-label">Sus rutas</span>
            {d.plan.length === 0 && <p className="fm-p">Todavía no está en ninguna ruta.</p>}
            {d.plan.map((p: any, i: number) => (
              <div key={i} className="fm-line"><span><strong>{p.route}</strong> · {p.leg_label}</span>
                <span className="fm-days">{[1, 2, 3, 4, 5, 6, 0].map((x) => <i key={x} className={p.days.includes(x) ? "on" : ""}>{DAYS[x]}</i>)}</span></div>
            ))}
          </div>
          <div className="fm-group"><span className="fm-label">Últimos 30 días</span>
            {d.history.length === 0 && <p className="fm-p">Aún no hay viajes registrados.</p>}
            {d.history.map((h: any, i: number) => (
              <div key={i} className="fm-line">
                <span><strong>{new Date(`${h.date}T12:00:00Z`).toLocaleDateString("es-EC", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" })}</strong> · {h.leg_label}</span>
                <span className={`fm-tag ${h.status === "onboard" && h.leg === "from_school" && h.run_status === "completed" ? "no_show" : ["dropped", "onboard"].includes(h.status) && h.by === "gps" ? "approaching" : h.status}`}>{(h.status === "dropped" || (h.status === "onboard" && h.leg === "to_school")) && h.by === "gps" ? `Paró en casa ${hm(h.dropped_at ?? h.boarded_at)}` : h.status === "onboard" && h.leg === "to_school" ? `Subió ${hm(h.boarded_at)}` : h.status === "onboard" ? (h.run_status === "completed" ? "Entrega sin confirmar" : `Subió ${hm(h.boarded_at)}`) : h.status === "dropped" ? `Llegó ${hm(h.dropped_at)}` : STOP_WORD[h.status] ?? h.status}</span>
              </div>
            ))}
          </div>
        </>
      )}
    </Sheet>
  );
}

function ProfileSheet({ push, home, token, onClose, onSaved, onLogout }: { push: ReturnType<typeof usePush>; home: Home; token: string; onClose: () => void; onSaved: (h: Home, msg: string) => void; onLogout: () => void }) {
  const [name, setName] = useState(home.parent.name);
  const [phone, setPhone] = useState(home.parent.phone ?? "");
  const [busy, setBusy] = useState(false);
  return (
    <Sheet title="Tu cuenta" onClose={onClose}>
      <div className="fm-form">
        <div className="fm-kv"><span>Correo</span><strong>{home.parent.email}</strong></div>
        <Field label="Tu nombre" value={name} onChange={(e) => setName(e.target.value)} />
        <Field label="Teléfono" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
        <button className="fm-btn ghost" disabled={busy} onClick={async () => { setBusy(true); try { onSaved(await api("profile", { token, body: { name, phone } }), "Datos guardados."); } catch {} setBusy(false); }}>Guardar</button>
      </div>
      <div className="fm-group" style={{ marginTop: 18 }}><span className="fm-label">Avisos</span>
        {home.children.map((c) => (
          <label key={c.id} className="fm-line">
            <span>Avisos de <strong>{first(c.name)}</strong></span>
            <input type="checkbox" className="fm-switch" checked={c.notify} onChange={async (e) => onSaved(await api("notify", { token, body: { student_id: c.id, on: e.target.checked } }), e.target.checked ? `Recibirás los avisos de ${first(c.name)}.` : `Ya no recibirás avisos de ${first(c.name)}.`)} />
          </label>
        ))}
        {(push.state === "on" || push.state === "off") && (
          <label className="fm-line"><span>Avisos en este teléfono con la página cerrada</span>
            <input type="checkbox" className="fm-switch" checked={push.state === "on"} onChange={(e) => { (e.target.checked ? push.turnOn() : push.turnOff()).catch(() => {}); }} />
          </label>
        )}
        <p className="fm-small">Aunque apagues los avisos de un niño, si algo no cuadra alguien de la familia siempre lo recibe.</p>
        <p className="fm-small">Los cambios de dirección o de notas médicas los hace la empresa: {home.company.contact ?? "llámales"}.</p>
      </div>
      <p className="fm-small" style={{ marginTop: 14 }}><span>¿Prefieres una app? <a href={APPS_URL} target="_blank" rel="noreferrer" style={{ color: "var(--busy)", fontWeight: 650, textDecoration: "underline", display: "inline-block", padding: "6px 0" }}>Descárgala para Android</a></span></p>
      <button className="fm-btn danger" onClick={onLogout} style={{ marginTop: 10 }}><Icon name="logout" size={17} /> Salir de este navegador</button>
    </Sheet>
  );
}

// ── Home ───────────────────────────────────────────────────────────────────

/** The bus stopped at home but nobody said the child got off: only the family can tell. */
function ArrivedAsk({ c, leg, token, company, onAnswer }: { c: Child; leg: Leg; token: string; company: Home["company"]; onAnswer: (h: Home, m: string) => void }) {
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
      const h = await api<Home>("confirm", { token, body: { student_id: c.id, run_id: leg.run_id, arrived } });
      if (arrived) onAnswer(h, `Gracias: ${n} está en casa.`); else setSent(true);
    } catch (e: any) { setError(e.message); }
    setBusy(false);
  };
  if (alarm) return (
    <div className="fm-ask stop" role="alert">
      <strong>Llama ahora a la oficina.</strong>
      <p>{sent ? "Tu aviso ya les llegó." : error ? "Tu aviso no salió: no hay conexión." : "Enviando tu aviso…"}</p>
      {tel ? <a className="fm-btn urgent" href={`tel:${tel}`}><Icon name="phone" size={17} /> Llamar · {company.contact}</a> : <p>Llama a {company.name}.</p>}
      <a className="fm-btn ghost" href="tel:911">Emergencia: 911</a>
    </div>
  );
  return (
    <div className="fm-ask">
      <strong>¿{n} ya está en casa?</strong>
      {error && <p role="alert" style={{ color: "#9b2c2c" }}>{error}</p>}
      <div className="fm-actions-row">
        <button className="fm-btn go" disabled={busy} onClick={() => answer(true)}><Icon name="check" size={17} stroke={2.6} /> Sí, llegó</button>
        <button className="fm-btn danger" disabled={busy} onClick={() => answer(false)}>No ha llegado</button>
      </div>
    </div>
  );
}

function ChildCard({ c, token, onAnswer, onLive, onAbsence, onHistory, idx, company }: { c: Child; token: string; onAnswer: (h: Home, m: string) => void; idx: number; onLive: () => void; onAbsence: () => void; onHistory: () => void; company: Home["company"] }) {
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
                {l.absent ? "No viaja" : l.leg === "to_school" && l.run_status === "completed" && (["pending", "approaching"].includes(l.stop_status ?? "") || (l.stop_status === "onboard" && !l.confirmed)) ? "Sin confirmar" : (l.stop_status === "dropped" || l.stop_status === "onboard") && !l.confirmed ? "Paró en casa" : l.stop_status === "onboard" && l.leg === "to_school" && l.run_status === "completed" ? "Llegó" : l.stop_status === "onboard" && l.run_status === "completed" ? "Sin confirmar" : l.stop_status ? STOP_WORD[l.stop_status] : l.run_status === "completed" ? "Terminó" : l.run_status ? "En ruta" : "Pendiente"}
              </span>
            </li>
          ))}
        </ol>
      )}
      <div className="fm-actions">
        {tel && <a className="fm-btn urgent" href={`tel:${tel}`}><Icon name="phone" size={17} /> Llamar a la oficina · {company.contact}</a>}
        <button className={`fm-btn${live ? "" : " ghost"}`} onClick={onLive}><Icon name="map" size={17} /> {live ? "Ver el bus en vivo" : "Ver el bus"}</button>
        <div className="fm-actions-row">
          <button className="fm-btn ghost" onClick={onAbsence}><Icon name="calendar" size={16} /> No viaja</button>
          <button className="fm-btn ghost" onClick={onHistory}><Icon name="clock" size={16} /> Viajes</button>
        </div>
      </div>
    </article>
  );
}

function App({ token, onLogout }: { token: string; onLogout: () => void }) {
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
      const [h, a] = await Promise.all([api<Home>("home", { token }), api<{ alerts: Alert[] }>("alerts", { token })]);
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
  }, [token, onLogout]);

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
        {error ? <div className="fm-error" role="alert" style={{ margin: 18 }}>{error} <button className="fm-link" onClick={load}>Reintentar</button></div>
          : <div className="fm-skeleton" aria-busy="true"><div /><div /></div>}
      </main>
    );
  }

  if (view?.kind === "live" && view.child) return <LiveView child={view.child} token={token} onClose={() => { setView(null); load(); }} />;

  return (
    <main className="fm-app">
      <header className="fm-top">
        <div className="fm-brand"><BusMark size={30} /><span>{home.company.name}</span></div>
        <button className="fm-icon-btn" onClick={() => setView({ kind: "profile" })} aria-label="Tu cuenta"><Icon name="settings" size={20} /></button>
        <div className="fm-hello">Hola, {first(home.parent.name)}</div>
      </header>

      {banner && (
        <button className="fm-banner" role="status" onClick={() => setBanner(null)}>
          <Icon name="bell" size={18} /><span><strong>{banner.title}</strong>{banner.body}</span>
        </button>
      )}
      {error && <div className="fm-note" role="status" style={{ margin: "12px 18px 0" }}>Sin conexión: mostramos lo último que vimos. {error}</div>}

      {home.children.length > 0 && <PushCard push={push} say={say} />}

      <section className="fm-list">
        {home.children.length === 0 && (
          <div className="fm-empty"><div className="fm-tile"><Icon name="student" size={26} /></div><strong>Aún no hay niños en tu cuenta</strong><span>Pide a {home.company.name} que te asigne a tus hijos{home.company.contact ? ` (${home.company.contact})` : ""}.</span></div>
        )}
        {home.children.map((c, i) => (
          <ChildCard key={c.id} c={c} idx={i} company={home.company} token={token} onAnswer={(h, m) => { setHome(h); say(m); }}
            onLive={() => setView({ kind: "live", child: c })}
            onAbsence={() => setView({ kind: "absence", child: c })}
            onHistory={() => setView({ kind: "history", child: c })} />
        ))}
      </section>

      <section className="fm-feed" aria-label="Avisos">
        <div className="fm-feed-head">
          <h2>Avisos {unread > 0 && <span className="fm-badge">{unread}</span>}</h2>
          {unread > 0 && <button className="fm-link" onClick={markSeen}>Marcar como vistos</button>}
        </div>
        {alerts.length === 0 && <p className="fm-p fm-dim">Aquí verás cuando el bus esté cerca, al subir y al llegar a casa.</p>}
        {alerts.slice(0, 15).map((a) => (
          <div key={a.id} className={`fm-alert ${a.kind}${a.created_at > seen ? " new" : ""}`}>
            <span className="fm-alert-dot" aria-hidden />
            <div><strong>{a.title}</strong><p>{a.body}</p><time dateTime={a.created_at}>{ago(a.created_at)}</time></div>
          </div>
        ))}
      </section>

      {home.company.contact && <a className="fm-call" href={`tel:${home.company.contact.replace(/[^\d+]/g, "")}`}><Icon name="phone" size={16} /> Llamar a {home.company.name}</a>}

      {view?.kind === "absence" && view.child && <AbsenceSheet child={view.child} today={home.today} token={token} onClose={() => setView(null)} onDone={(m) => { say(m); load(); }} />}
      {view?.kind === "history" && view.child && <HistorySheet child={view.child} token={token} onClose={() => setView(null)} />}
      {view?.kind === "profile" && <ProfileSheet push={push} home={home} token={token} onClose={() => setView(null)} onSaved={(h, m) => { setHome((x) => ({ ...x!, ...h })); say(m); }} onLogout={async () => { await api("logout", { token, body: {} }).catch(() => {}); onLogout(); }} />}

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
