"use client";

/* The companion's page: the list of children on this bus, one big button each.
   Taps are kept on the phone and sent again until they arrive, with the time they
   were made: buses go through places without signal. */

import { useCallback, useEffect, useRef, useState } from "react";
import { BusMark, Icon } from "@/components/brand";

const TOKEN = "bt.companion.token.v1", QUEUE = "bt.companion.queue.v1", CACHE = "bt.companion.run.v1";
type Stop = { student_id: string; seq: number; status: string; name: string; care_notes: string | null; address: string | null; boarded_at: string | null; dropped_at: string | null; marked_by: string | null };
type Run = { id: string; leg: "to_school" | "from_school"; status: string; route: string; plate: string | null; school: { name: string }; stops: Stop[] };
type DayRun = { route_id: string; route: string; leg: string; school: string; time: string | null; students: number; run: { id: string; status: string } | null };
type Me = { company: { name: string; contact: string | null }; name: string; date: string; runs: DayRun[] };
type Tap = { path: "mark" | "board" | "incident" | "end"; body: Record<string, unknown> };
/** A tap keeps the time it was made, however late it reaches the server. */
const stamped = (t: Tap): Tap => ({ ...t, body: { ...t.body, at: Date.now() } });

const LEG = { to_school: "Ida al colegio", from_school: "Regreso a casa" };
const first = (n: string) => n.split(" ")[0];
const hm = (iso: string | null) => (iso ? new Date(iso).toLocaleTimeString("es-EC", { hour: "numeric", minute: "2-digit" }) : "");
const read = <T,>(k: string, d: T): T => { try { return JSON.parse(localStorage.getItem(k) ?? "") as T; } catch { return d; } };

class ApiErr extends Error { constructor(public code: string, m: string) { super(m); } }
async function api<T>(path: string, token: string | null, body?: object): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api/companion/${path}`, {
      method: body ? "POST" : "GET", signal: AbortSignal.timeout(12000),
      headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch { throw new ApiErr("offline", "Sin señal. Inténtalo de nuevo."); }
  const d = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiErr(res.status >= 500 ? "offline" : d.error ?? "server", d.message ?? "Algo falló. Inténtalo de nuevo.");
  return d as T;
}

/** What the list should show right after a tap, before the server answers. */
function apply(run: Run, tap: Tap): Run {
  if (tap.path === "board") {
    const present = tap.body.present as string[];
    return { ...run, status: "active", stops: run.stops.map((s) => (s.status === "pending" ? { ...s, status: present.includes(s.student_id) ? "onboard" : "no_show", marked_by: "monitor" } : s)) };
  }
  if (tap.path === "end") return { ...run, status: "completed" };
  if (tap.path !== "mark") return run;
  const at = new Date(Number(tap.body.at)).toISOString(), what = tap.body.do;
  return { ...run, stops: run.stops.map((s) => {
    if (s.student_id !== tap.body.student_id) return s;
    if (what === "board" || (what === "done" && run.leg === "to_school")) return { ...s, status: "onboard", boarded_at: s.boarded_at ?? at, marked_by: "monitor" };
    if (what === "done") return { ...s, status: "dropped", dropped_at: s.dropped_at ?? at, marked_by: "monitor" };
    if (what === "no_show") return { ...s, status: "no_show", marked_by: "monitor" };
    return run.leg === "from_school" && s.boarded_at && s.status !== "onboard" ? { ...s, status: "onboard", dropped_at: null, marked_by: "monitor" } : { ...s, status: "pending", boarded_at: null, dropped_at: null, marked_by: null };
  }) };
}

function Pair({ code: initial, onToken }: { code: string; onToken: (t: string) => void }) {
  const [code, setCode] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <main className="fm-gate">
      <div className="fm-gate-stage">
        <div className="fm-brand"><BusMark size={34} /><span>BusTracker</span></div>
        <div className="fm-road" aria-hidden><span /><span /><span /></div>
        <h1 className="fm-gate-title">La lista del acompañante</h1>
        <p className="fm-gate-sub">Marca quién sube y quién baja. Las familias y la oficina lo ven al momento.</p>
      </div>
      <form className="fm-sheet fm-form" onSubmit={async (e) => {
        e.preventDefault(); setBusy(true); setError(null);
        try { onToken((await api<{ token: string }>("pair", null, { code })).token); } catch (x) { setError((x as Error).message); }
        setBusy(false);
      }}>
        {error && <div className="fm-error" role="alert">{error}</div>}
        <label className="fm-field"><span>El código que te dio la oficina</span>
          <input className="fm-input" style={{ fontFamily: "var(--font-mono)", letterSpacing: 3, textTransform: "uppercase" }} autoComplete="off" autoCapitalize="characters" value={code} onChange={(e) => setCode(e.target.value)} placeholder="K7Q2-M9XD" maxLength={11} /></label>
        <button className="fm-btn" disabled={busy || code.replace(/[^a-z0-9]/gi, "").length !== 8}>{busy ? "Entrando…" : "Entrar"}</button>
        <p className="fm-small"><Icon name="shield" size={14} /> Este teléfono no comparte su ubicación.</p>
      </form>
    </main>
  );
}

const WORD: Record<string, string> = { pending: "Falta", approaching: "Falta", onboard: "En el bus", dropped: "En casa", absent: "No viaja hoy", no_show: "No está", skipped: "Sin parada" };

function Child({ s, run, tap }: { s: Stop; run: Run; tap: (what: string, s: Stop) => void }) {
  const gps = s.marked_by === "gps";
  const toSchool = run.leg === "to_school", ended = run.status === "completed";
  const waiting = s.status === "pending" || s.status === "approaching";
  // Same question for both ways: has a person seen this step?
  const next: [string, string] | null = s.status === "absent" ? null
    : toSchool ? (waiting || (gps && s.status === "onboard") ? ["done", "Subió"] : null)
    : waiting ? ["board", "Subió"]
    : s.status === "onboard" || (gps && s.status === "dropped") ? (run.status === "boarding" ? null : ["done", "Bajó"]) : null;
  // "No pude dejarlo": still on the bus. "Sin confirmar": the run ended and nobody saw this child.
  const kept = !toSchool && s.status === "no_show" && !!s.boarded_at, open = ended && (!!next || kept);
  const settled = !next && (s.status === "onboard" || s.status === "dropped");
  return (
    <li className={`cp-row ${settled ? "ok" : open || s.status === "no_show" || s.status === "skipped" ? "bad" : s.status === "absent" ? "off" : gps ? "ask" : ""}`} data-testid={`kid-${s.seq}`}>
      <div className="cp-who">
        <span className="fm-avatar" style={{ width: 44, height: 44, borderRadius: 14 }}>{s.name.split(" ").map((p) => p[0]).slice(0, 2).join("")}</span>
        <div style={{ minWidth: 0 }}><strong>{s.name}</strong><small>{gps && !ended ? "El bus paró en su casa: confirma tú" : s.address ?? ""}</small></div>
        <span className={`fm-tag ${open || kept ? "no_show" : s.status}`}>{open ? "Sin confirmar" : kept ? "Sigue en el bus" : gps && next ? "¿?" : WORD[s.status]}{settled ? ` ${hm(s.dropped_at ?? s.boarded_at)}` : ""}</span>
      </div>
      {s.care_notes && <div className="cp-care">♥ {s.care_notes}</div>}
      {!ended && next && (
        <div className="fm-actions-row">
          <button className="fm-btn go" onClick={() => tap(next[0], s)}><Icon name="check" size={18} stroke={2.8} /> {next[1]}</button>
          {!(s.status === "onboard" && !toSchool) || gps
            ? <button className="fm-btn ghost" onClick={() => tap("no_show", s)}>{toSchool ? "No salió" : waiting ? "No está" : "No bajó"}</button>
            : <button className="fm-btn ghost" onClick={() => tap("no_show", s)}>No pude dejarlo</button>}
        </div>
      )}
      {!ended && !next && s.status !== "absent" && <button className="fm-link" style={{ justifySelf: "start", padding: "2px 0", minHeight: 32 }} onClick={() => tap("undo", s)}>Corregir</button>}
    </li>
  );
}

function RunView({ id, token, me, onBack, onOut }: { id: string; token: string; me: Me | null; onBack: () => void; onOut: () => void }) {
  const [server, setServer] = useState<Run | null>(() => { const r = read<Run | null>(CACHE, null); return r?.id === id ? r : null; });
  const [queue, setQueue] = useState<Tap[]>(() => read<Tap[]>(QUEUE, []));
  const [error, setError] = useState<string | null>(null);
  const [report, setReport] = useState(false);
  const [note, setNote] = useState("");
  const [kind, setKind] = useState("traffic_delay");
  const [sent, setSent] = useState("");
  const [ending, setEnding] = useState(false);
  const q = useRef(queue), busy = useRef(false);

  const save = (l: Tap[]) => { q.current = l; localStorage.setItem(QUEUE, JSON.stringify(l)); setQueue(l); };
  const keep = (r: Run) => { localStorage.setItem(CACHE, JSON.stringify(r)); setServer(r); };

  const sync = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    try {
      while (q.current.length) {
        const t = q.current[0];
        try { const d = await api<{ run: Run }>(t.path, token, t.body); if (d.run.id === id) keep(d.run); setError(null); }
        catch (e) {
          if ((e as ApiErr).code === "offline" || (e as ApiErr).code === "unauthorized") throw e;
          setError((e as Error).message);   // refused for good: say so and go on with the rest
        }
        save(q.current.slice(1));
      }
      keep((await api<{ run: Run }>(`run?id=${id}`, token)).run);
    } catch (e) { if ((e as ApiErr).code === "unauthorized") onOut(); }
    busy.current = false;
  }, [id, token, onOut]);

  useEffect(() => {
    sync();
    const t = setInterval(sync, 5000);
    window.addEventListener("online", sync);
    return () => { clearInterval(t); window.removeEventListener("online", sync); };
  }, [sync]);

  if (!server) return <main className="fm-app"><div className="fm-skeleton" aria-busy="true"><div /><div /></div></main>;
  const run = queue.filter((t) => t.body.run_id === id).reduce(apply, server);
  const push = (t: Tap) => { save([...q.current, stamped(t)]); navigator.vibrate?.(30); sync(); };
  const tap = (what: string, s: Stop) => push({ path: "mark", body: { run_id: id, student_id: s.student_id, do: what } });
  const going = run.stops.filter((s) => s.status !== "absent");
  const seen = going.filter((s) => s.marked_by && s.marked_by !== "gps" && (run.leg === "to_school" || run.status === "boarding" ? s.status === "onboard" : s.status === "dropped"));
  const boarding = run.status === "boarding", ended = run.status === "completed";
  const open = going.filter((s) => s.status === "pending");
  // Not seen by a person where they should be: named before ending
  const doubt = going.filter((s) => run.leg === "from_school"
    ? (s.boarded_at || s.status === "pending") && !(s.status === "dropped" && s.marked_by !== "gps")
    : s.status === "pending" || s.status === "approaching" || (s.status === "onboard" && s.marked_by === "gps"));
  const inside = run.stops.filter((s) => s.boarded_at && !["dropped", "absent"].includes(s.status)).length;

  return (
    <main className="fm-app">
      <header className="fm-top">
        <button className="fm-icon-btn" style={{ transform: "rotate(180deg)", justifySelf: "start" }} onClick={onBack} aria-label="Volver"><Icon name="arrow" size={20} /></button>
        <span className="fm-plate" style={{ justifySelf: "end" }}>{run.plate ?? "BUS"}</span>
        <div className="fm-hello">{run.route}<div style={{ font: "500 14px var(--font-body)", color: "var(--street-muted)", letterSpacing: 0, marginTop: 4 }}>{LEG[run.leg]} · {run.school.name}</div></div>
        <div className="cp-count" style={{ gridColumn: "1 / -1", marginTop: 12 }} data-testid="count">{seen.length}/{going.length} <small>{run.leg === "to_school" || boarding ? "subieron, visto por una persona" : "en casa, visto por una persona"}</small></div>
      </header>
      {error && <div className="fm-error" role="alert" style={{ margin: "12px 16px 0" }}>{error}</div>}
      {sent && <div className="fm-note" role="status" style={{ margin: "12px 16px 0" }}>{sent === "medical" ? "Aviso guardado. La nota la lee solo la oficina." : "Aviso guardado: va a la oficina y a las familias."}</div>}
      {ended && <div className="fm-note" role="status" style={{ margin: "12px 16px 0" }}>Recorrido terminado.{queue.length > 0 && " Falta enviar tus marcas: no cierres la página."}</div>}
      <ol className="fm-list" style={{ listStyle: "none", margin: 0 }}>{run.stops.map((s) => <Child key={s.student_id} s={s} run={run} tap={tap} />)}</ol>
      {!ended && (
        <div className="cp-foot">
          {boarding && <button className="fm-btn" onClick={() => {
            if (open.length && !confirm(`${open.length === 1 ? `${first(open[0].name)} queda` : `${open.length} niños quedan`} como “no subió”. Se avisa a su familia. ¿Salir?`)) return;
            push({ path: "board", body: { run_id: id, present: run.stops.filter((s) => s.status === "onboard").map((s) => s.student_id) } });
          }}><Icon name="play" size={18} /> Salir con {run.stops.filter((s) => s.status === "onboard").length}</button>}
          {!boarding && <div className="cp-sync" style={{ color: "var(--street-ink)" }}>Dentro del bus ahora: <strong>{inside}</strong></div>}
          <button className="fm-btn ghost" onClick={() => setReport(true)}><Icon name="bell" size={17} /> Avisar una novedad</button>
          {!boarding && <button className="fm-link" style={{ color: "var(--street-ink)" }} onClick={() => setEnding(true)}>Terminar el recorrido</button>}
          <div className="cp-sync" role="status" aria-live="polite" data-testid="sync">{queue.length ? `Sin señal: ${queue.length} ${queue.length === 1 ? "marca guardada, se envía sola" : "marcas guardadas, se envían solas"}` : ""}</div>
        </div>
      )}
      {ending && (
        <div className="fm-backdrop" onClick={() => setEnding(false)}>
          <div className="fm-panel" role="dialog" aria-modal="true" aria-label="Terminar el recorrido" onClick={(e) => e.stopPropagation()}>
            <div className="fm-panel-head"><h2>Revisa el bus antes de terminar</h2></div>
            <p style={{ margin: "0 0 14px", lineHeight: 1.5 }}>Camina hasta el último asiento y mira debajo de los asientos. Un niño dormido no se oye.</p>
            {doubt.length > 0 && <div className="fm-error" role="alert" style={{ marginBottom: 14 }} data-testid="doubt"><strong>{doubt.map((s) => s.name).join(", ")}</strong>: {run.leg === "from_school" ? "nadie ha marcado que bajó en casa." : "nadie ha marcado si subió."} Si terminas así, se avisa a su familia y a la oficina.</div>}
            <button className={`fm-btn${doubt.length ? " urgent" : " go"}`} onClick={() => { setEnding(false); push({ path: "end", body: { run_id: id } }); }}>Revisé: no queda ningún niño</button>
            <button className="fm-btn ghost" style={{ marginTop: 10 }} onClick={() => setEnding(false)}>Seguir el recorrido</button>
          </div>
        </div>
      )}
      {report && (
        <div className="fm-backdrop" onClick={() => setReport(false)}>
          <div className="fm-panel" role="dialog" aria-modal="true" aria-label="Avisar una novedad" onClick={(e) => e.stopPropagation()}>
            <div className="fm-panel-head"><h2>Avisar una novedad</h2><button className="fm-icon-btn light" onClick={() => setReport(false)} aria-label="Cerrar"><Icon name="close" size={18} /></button></div>
            <div className="fm-group"><div className="fm-chips">{[["traffic_delay", "Tráfico"], ["breakdown", "Avería"], ["accident", "Percance"], ["medical", "Un niño se siente mal"], ["other", "Otro"]].map(([k, l]) => <button key={k} className={`fm-chip${kind === k ? " on" : ""}`} aria-pressed={kind === k} onClick={() => setKind(k)}>{l}</button>)}</div></div>
            {(kind === "accident" || kind === "medical") && <a className="fm-btn urgent" style={{ marginBottom: 12 }} href="tel:911"><Icon name="phone" size={17} /> Primero, llama al 911</a>}
            <input className="fm-input" placeholder={kind === "medical" ? "Quién y qué pasó (solo lo lee la oficina)" : "Qué pasó (lo leen la oficina y las familias)"} maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} style={{ marginBottom: 12 }} />
            <button className="fm-btn" onClick={() => { push({ path: "incident", body: { run_id: id, kind, note } }); setReport(false); setNote(""); setSent(kind); setTimeout(() => setSent(""), 5000); }}>Enviar aviso</button>
            {me?.company.contact && <a className="fm-call" href={`tel:${me.company.contact.replace(/[^\d+]/g, "")}`}><Icon name="phone" size={16} /> Llamar a la oficina</a>}
          </div>
        </div>
      )}
    </main>
  );
}

function Today({ token, onOut }: { token: string; onOut: () => void }) {
  const [me, setMe] = useState<Me | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [runId, setRunId] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const load = useCallback(() => api<Me>("me", token).then((d) => { setMe(d); setError(null); }).catch((e: ApiErr) => { if (e.code === "unauthorized") onOut(); else setError(e.message); }), [token, onOut]);
  useEffect(() => { load(); const t = setInterval(load, 10000); return () => clearInterval(t); }, [load]);
  if (runId) return <RunView id={runId} token={token} me={me} onBack={() => { setRunId(null); load(); }} onOut={onOut} />;
  const cached = read<Run | null>(CACHE, null);
  return (
    <main className="fm-app">
      <header className="fm-top">
        <div className="fm-brand"><BusMark size={30} /><span>{me?.company.name ?? "BusTracker"}</span></div>
        <button className="fm-icon-btn" aria-label="Salir" onClick={async () => { if (confirm("¿Salir en este teléfono? Necesitarás otro código para volver.")) { await api("logout", token, {}).catch(() => {}); onOut(); } }}><Icon name="logout" size={19} /></button>
        <div className="fm-hello">Hola{me ? `, ${first(me.name)}` : ""}</div>
      </header>
      {error && <div className="fm-note" role="status" style={{ margin: "14px 16px 0" }}>{error}{!me && cached && <button className="fm-link" onClick={() => setRunId(cached.id)}>Abrir la última lista ({cached.route})</button>}</div>}
      <section className="fm-list">
        {me?.runs.length === 0 && <div className="fm-empty"><div className="fm-tile"><Icon name="calendar" size={26} /></div><strong>Hoy no tienes recorridos</strong><span>La oficina decide en qué rutas acompañas.</span></div>}
        {me?.runs.map((r) => {
          const live = r.run && ["boarding", "active"].includes(r.run.status);
          return (
            <article key={r.route_id + r.leg} className="fm-card">
              <div style={{ display: "flex", gap: 14, alignItems: "baseline" }}><span className="fm-time" style={{ fontSize: 22 }}>{r.time ?? "—"}</span><div><h2 className="fm-name">{r.route}</h2><div className="fm-dim">{LEG[r.leg as "to_school"]} · {r.students} niños · {r.school}</div></div></div>
              <div className="fm-actions">{r.run
                ? <button className={`fm-btn${live ? "" : " ghost"}`} onClick={() => setRunId(r.run!.id)}>{live ? "Abrir la lista" : "Ver el registro"}</button>
                : <button className="fm-btn" disabled={starting} onClick={async () => {
                    setStarting(true);
                    try { setRunId((await api<{ run: Run }>("start", token, { route_id: r.route_id, leg: r.leg })).run.id); } catch (e) { setError((e as Error).message); }
                    setStarting(false);
                  }}><Icon name="play" size={18} /> Empezar</button>}</div>
            </article>
          );
        })}
      </section>
    </main>
  );
}

export default function CompanionApp() {
  const [token, setToken] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [ready, setReady] = useState(false);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the browser's storage, once, after hydration
    setCode(new URLSearchParams(location.search).get("code") ?? ""); setToken(localStorage.getItem(TOKEN)); setReady(true);
    // Opens without signal too (only possible over https)
    navigator.serviceWorker?.register("/lista-sw.js", { scope: "/acompanante" }).catch(() => {});
  }, []);
  // A signed-out phone keeps nothing about the children
  const out = useCallback(() => { [TOKEN, QUEUE, CACHE].forEach((k) => localStorage.removeItem(k)); setToken(null); }, []);
  if (!ready) return null;
  if (!token || code) return <Pair code={code} onToken={(t) => { out(); localStorage.setItem(TOKEN, t); history.replaceState(null, "", "/acompanante"); setCode(""); setToken(t); }} />;
  return <Today token={token} onOut={out} />;
}
