"use client";

/* The companion's page: the list of children on this bus, one big button each.
   Taps are kept on the phone and sent again until they arrive, with the time they
   were made: buses go through places without signal. */

import { LangButton, useTx } from "@/components/lang";
import type { Tx } from "@/lib/i18n";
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

const LEG = (tx: Tx) => ({ to_school: tx("Ida al colegio", "To school"), from_school: tx("Regreso a casa", "Going home") });
const first = (n: string) => n.split(" ")[0];
const hm = (tx: Tx, iso: string | null) => (iso ? new Date(iso).toLocaleTimeString(tx("es-EC", "en-US"), { hour: "numeric", minute: "2-digit" }) : "");
const read = <T,>(k: string, d: T): T => { try { return JSON.parse(localStorage.getItem(k) ?? "") as T; } catch { return d; } };

class ApiErr extends Error { constructor(public code: string, m: string) { super(m); } }
async function api<T>(tx: Tx, path: string, token: string | null, body?: object): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api/companion/${path}`, {
      method: body ? "POST" : "GET", signal: AbortSignal.timeout(12000),
      headers: { "Content-Type": "application/json", "Accept-Language": tx("es", "en"), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch { throw new ApiErr("offline", tx("Sin señal. Inténtalo de nuevo.", "No signal. Try again.")); }
  const d = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiErr(res.status >= 500 ? "offline" : d.error ?? "server", d.message ?? tx("Algo falló. Inténtalo de nuevo.", "Something failed. Try again."));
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
  const tx = useTx();
  const [code, setCode] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <main className="fm-gate">
      <div className="fm-gate-stage">
        <LangButton className="fm-lang" />
        <div className="fm-brand"><BusMark size={34} /><span>BusTracker</span></div>
        <div className="fm-road" aria-hidden><span /><span /><span /></div>
        <h1 className="fm-gate-title">{tx("La lista del acompañante", "The companion's list")}</h1>
        <p className="fm-gate-sub">{tx("Marca quién sube y quién baja. Las familias y la oficina lo ven al momento.", "Mark who gets on and off. The families and the office see it right away.")}</p>
      </div>
      <form className="fm-sheet fm-form" onSubmit={async (e) => {
        e.preventDefault(); setBusy(true); setError(null);
        try { onToken((await api<{ token: string }>(tx, "pair", null, { code })).token); } catch (x) { setError((x as Error).message); }
        setBusy(false);
      }}>
        {error && <div className="fm-error" role="alert">{error}</div>}
        <label className="fm-field"><span>{tx("El código que te dio la oficina", "The code the office gave you")}</span>
          <input className="fm-input" style={{ fontFamily: "var(--font-mono)", letterSpacing: 3, textTransform: "uppercase" }} autoComplete="off" autoCapitalize="characters" value={code} onChange={(e) => setCode(e.target.value)} placeholder="K7Q2-M9XD" maxLength={11} /></label>
        <button className="fm-btn" disabled={busy || code.replace(/[^a-z0-9]/gi, "").length !== 8}>{busy ? tx("Entrando…", "Signing in…") : tx("Entrar", "Sign in")}</button>
        <p className="fm-small"><Icon name="shield" size={14} />{tx(" Este teléfono no comparte su ubicación.", " This phone doesn't share its location.")}</p>
      </form>
    </main>
  );
}

const WORD = (tx: Tx): Record<string, string> => ({ pending: tx("Falta", "Left to mark"), approaching: tx("Falta", "Left to mark"), onboard: tx("En el bus", "On the bus"), dropped: tx("En casa", "Home"), absent: tx("No viaja hoy", "Not riding today"), no_show: tx("No está", "Not here"), skipped: tx("Sin parada", "No stop") });

function Child({ s, run, tap }: { s: Stop; run: Run; tap: (what: string, s: Stop) => void }) {
  const tx = useTx();
  const gps = s.marked_by === "gps";
  const toSchool = run.leg === "to_school", ended = run.status === "completed";
  const waiting = s.status === "pending" || s.status === "approaching";
  // Same question for both ways: has a person seen this step?
  const next: [string, string] | null = s.status === "absent" ? null
    : toSchool ? (waiting || (gps && s.status === "onboard") ? ["done", tx("Subió", "Got on")] : null)
    : waiting ? ["board", tx("Subió", "Got on")]
    : s.status === "onboard" || (gps && s.status === "dropped") ? (run.status === "boarding" ? null : ["done", tx("Bajó", "Got off")]) : null;
  // "No pude dejarlo": still on the bus. "Sin confirmar": the run ended and nobody saw this child.
  const kept = !toSchool && s.status === "no_show" && !!s.boarded_at, open = ended && (!!next || kept);
  const settled = !next && (s.status === "onboard" || s.status === "dropped");
  return (
    <li className={`cp-row ${settled ? "ok" : open || s.status === "no_show" || s.status === "skipped" ? "bad" : s.status === "absent" ? "off" : gps ? "ask" : ""}`} data-testid={`kid-${s.seq}`}>
      <div className="cp-who">
        <span className="fm-avatar" style={{ width: 44, height: 44, borderRadius: 14 }}>{s.name.split(" ").map((p) => p[0]).slice(0, 2).join("")}</span>
        <div style={{ minWidth: 0 }}><strong>{s.name}</strong><small>{gps && !ended ? tx("El bus paró en su casa: confirma tú", "The bus stopped at their home: you confirm") : s.address ?? ""}</small></div>
        <span className={`fm-tag ${open || kept ? "no_show" : s.status}`}>{open ? tx("Sin confirmar", "Not confirmed") : kept ? tx("Sigue en el bus", "Still on the bus") : gps && next ? "¿?" : WORD(tx)[s.status]}{settled ? ` ${hm(tx, s.dropped_at ?? s.boarded_at)}` : ""}</span>
      </div>
      {s.care_notes && <div className="cp-care">♥ {s.care_notes}</div>}
      {!ended && next && (
        <div className="fm-actions-row">
          <button className="fm-btn go" onClick={() => tap(next[0], s)}><Icon name="check" size={18} stroke={2.8} /> {next[1]}</button>
          {!(s.status === "onboard" && !toSchool) || gps
            ? <button className="fm-btn ghost" onClick={() => tap("no_show", s)}>{toSchool ? tx("No salió", "Didn't come out") : waiting ? tx("No está", "Not here") : tx("No bajó", "Didn't get off")}</button>
            : <button className="fm-btn ghost" onClick={() => tap("no_show", s)}>{tx("No pude dejarlo", "Couldn't drop off")}</button>}
        </div>
      )}
      {!ended && !next && s.status !== "absent" && <button className="fm-link" style={{ justifySelf: "start", padding: "2px 0", minHeight: 32 }} onClick={() => tap("undo", s)}>{tx("Corregir", "Change")}</button>}
    </li>
  );
}

function RunView({ id, token, me, onBack, onOut }: { id: string; token: string; me: Me | null; onBack: () => void; onOut: () => void }) {
  const tx = useTx();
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
        try { const d = await api<{ run: Run }>(tx, t.path, token, t.body); if (d.run.id === id) keep(d.run); setError(null); }
        catch (e) {
          if ((e as ApiErr).code === "offline" || (e as ApiErr).code === "unauthorized") throw e;
          setError((e as Error).message);   // refused for good: say so and go on with the rest
        }
        save(q.current.slice(1));
      }
      keep((await api<{ run: Run }>(tx, `run?id=${id}`, token)).run);
    } catch (e) { if ((e as ApiErr).code === "unauthorized") onOut(); }
    busy.current = false;
  }, [id, token, onOut, tx]);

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
        <button className="fm-icon-btn" style={{ transform: "rotate(180deg)", justifySelf: "start" }} onClick={onBack} aria-label={tx("Volver", "Back")}><Icon name="arrow" size={20} /></button>
        <span className="fm-plate" style={{ justifySelf: "end" }}>{run.plate ?? "BUS"}</span>
        <div className="fm-hello">{run.route}<div style={{ font: "500 14px var(--font-body)", color: "var(--street-muted)", letterSpacing: 0, marginTop: 4 }}>{LEG(tx)[run.leg]} · {run.school.name}</div></div>
        <div className="cp-count" style={{ gridColumn: "1 / -1", marginTop: 12 }} data-testid="count">{seen.length}/{going.length} <small>{run.leg === "to_school" || boarding ? tx("subieron, visto por una persona", "got on, seen by a person") : tx("en casa, visto por una persona", "home, seen by a person")}</small></div>
      </header>
      {error && <div className="fm-error" role="alert" style={{ margin: "12px 16px 0" }}>{error}</div>}
      {sent && <div className="fm-note" role="status" style={{ margin: "12px 16px 0" }}>{sent === "medical" ? tx("Aviso guardado. La nota la lee solo la oficina.", "Notice saved. Only the office reads the note.") : tx("Aviso guardado: va a la oficina y a las familias.", "Notice saved: it goes to the office and the families.")}</div>}
      {ended && <div className="fm-note" role="status" style={{ margin: "12px 16px 0" }}>{tx("Recorrido terminado.", "Run ended.")}{queue.length > 0 && tx(" Falta enviar tus marcas: no cierres la página.", " Your marks still have to be sent: don't close the page.")}</div>}
      <ol className="fm-list" style={{ listStyle: "none", margin: 0 }}>{run.stops.map((s) => <Child key={s.student_id} s={s} run={run} tap={tap} />)}</ol>
      {!ended && (
        <div className="cp-foot">
          {boarding && <button className="fm-btn" onClick={() => {
            if (open.length && !confirm(tx(`${open.length === 1 ? tx(`${first(open[0].name)} queda`, `${first(open[0].name)} stays`) : tx(`${open.length} estudiantes quedan`, `${open.length} students stay`)} como “no subió”. Se avisa a su familia. ¿Salir?`, `${open.length === 1 ? tx(`${first(open[0].name)} queda`, `${first(open[0].name)} stays`) : tx(`${open.length} estudiantes quedan`, `${open.length} students stay`)} as “didn't get on”. Their family is told. Leave?`))) return;
            push({ path: "board", body: { run_id: id, present: run.stops.filter((s) => s.status === "onboard").map((s) => s.student_id) } });
          }}><Icon name="play" size={18} />{tx(" Salir con ", " Leave with ")}{run.stops.filter((s) => s.status === "onboard").length}</button>}
          {!boarding && <div className="cp-sync" style={{ color: "var(--street-ink)" }}>{tx("Dentro del bus ahora: ", "On the bus now: ")}<strong>{inside}</strong></div>}
          <button className="fm-btn ghost" onClick={() => setReport(true)}><Icon name="bell" size={17} />{tx(" Avisar una novedad", " Send a notice")}</button>
          {!boarding && <button className="fm-link" style={{ color: "var(--street-ink)" }} onClick={() => setEnding(true)}>{tx("Terminar el recorrido", "End the run")}</button>}
          <div className="cp-sync" role="status" aria-live="polite" data-testid="sync">{queue.length ? tx(`Sin señal: ${queue.length} ${queue.length === 1 ? tx("marca guardada, se envía sola", "mark saved, it sends itself") : tx("marcas guardadas, se envían solas", "marks saved, they send themselves")}`, `No signal: ${queue.length} ${queue.length === 1 ? tx("marca guardada, se envía sola", "mark saved, it sends itself") : tx("marcas guardadas, se envían solas", "marks saved, they send themselves")}`) : ""}</div>
        </div>
      )}
      {ending && (
        <div className="fm-backdrop" onClick={() => setEnding(false)}>
          <div className="fm-panel" role="dialog" aria-modal="true" aria-label={tx("Terminar el recorrido", "End the run")} onClick={(e) => e.stopPropagation()}>
            <div className="fm-panel-head"><h2>{tx("Revisa el bus antes de terminar", "Check the bus before you end")}</h2></div>
            <p style={{ margin: "0 0 14px", lineHeight: 1.5 }}>{tx("Camina hasta el último asiento y mira debajo de los asientos. Un estudiante dormido no se oye.", "Walk to the last seat and look under the seats. A sleeping student makes no noise.")}</p>
            {doubt.length > 0 && <div className="fm-error" role="alert" style={{ marginBottom: 14 }} data-testid="doubt"><strong>{doubt.map((s) => s.name).join(", ")}</strong>: {run.leg === "from_school" ? tx("nadie ha marcado que bajó en casa.", "nobody marked that they got off at home.") : tx("nadie ha marcado si subió.", "nobody marked whether they got on.")}{tx(" Si terminas así, se avisa a su familia y a la oficina.", " If you end like this, their family and the office are told.")}</div>}
            <button className={`fm-btn${doubt.length ? " urgent" : " go"}`} onClick={() => { setEnding(false); push({ path: "end", body: { run_id: id } }); }}>{tx("Revisé: no queda ningún estudiante", "I checked: no student is left")}</button>
            <button className="fm-btn ghost" style={{ marginTop: 10 }} onClick={() => setEnding(false)}>{tx("Seguir el recorrido", "Keep going")}</button>
          </div>
        </div>
      )}
      {report && (
        <div className="fm-backdrop" onClick={() => setReport(false)}>
          <div className="fm-panel" role="dialog" aria-modal="true" aria-label={tx("Avisar una novedad", "Send a notice")} onClick={(e) => e.stopPropagation()}>
            <div className="fm-panel-head"><h2>{tx("Avisar una novedad", "Send a notice")}</h2><button className="fm-icon-btn light" onClick={() => setReport(false)} aria-label={tx("Cerrar", "Close")}><Icon name="close" size={18} /></button></div>
            <div className="fm-group"><div className="fm-chips">{[["traffic_delay", tx("Tráfico", "Traffic")], ["breakdown", tx("Avería", "Breakdown")], ["accident", tx("Percance", "Accident")], ["medical", tx("Un estudiante se siente mal", "A student feels unwell")], ["other", tx("Otro", "Other")]].map(([k, l]) => <button key={k} className={`fm-chip${kind === k ? " on" : ""}`} aria-pressed={kind === k} onClick={() => setKind(k)}>{l}</button>)}</div></div>
            {(kind === "accident" || kind === "medical") && <a className="fm-btn urgent" style={{ marginBottom: 12 }} href="tel:911"><Icon name="phone" size={17} />{tx(" Primero, llama al 911", " First, call 911")}</a>}
            <input className="fm-input" placeholder={kind === "medical" ? tx("Quién y qué pasó (solo lo lee la oficina)", "Who and what happened (only the office reads it)") : tx("Qué pasó (lo leen la oficina y las familias)", "What happened (the office and the families read it)")} maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} style={{ marginBottom: 12 }} />
            <button className="fm-btn" onClick={() => { push({ path: "incident", body: { run_id: id, kind, note } }); setReport(false); setNote(""); setSent(kind); setTimeout(() => setSent(""), 5000); }}>{tx("Enviar aviso", "Send notice")}</button>
            {me?.company.contact && <a className="fm-call" href={`tel:${me.company.contact.replace(/[^\d+]/g, "")}`}><Icon name="phone" size={16} />{tx(" Llamar a la oficina", " Call the office")}</a>}
          </div>
        </div>
      )}
    </main>
  );
}

function Today({ token, onOut }: { token: string; onOut: () => void }) {
  const tx = useTx();
  const [me, setMe] = useState<Me | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [runId, setRunId] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const load = useCallback(() => api<Me>(tx, "me", token).then((d) => { setMe(d); setError(null); }).catch((e: ApiErr) => { if (e.code === "unauthorized") onOut(); else setError(e.message); }), [token, onOut, tx]);
  useEffect(() => { load(); const t = setInterval(load, 10000); return () => clearInterval(t); }, [load]);
  if (runId) return <RunView id={runId} token={token} me={me} onBack={() => { setRunId(null); load(); }} onOut={onOut} />;
  const cached = read<Run | null>(CACHE, null);
  return (
    <main className="fm-app">
      <header className="fm-top">
        <div className="fm-brand"><BusMark size={30} /><span>{me?.company.name ?? "BusTracker"}</span></div>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}><LangButton className="fm-lang" />
        <button className="fm-icon-btn" aria-label={tx("Salir", "Sign out")} onClick={async () => { if (confirm(tx("¿Salir en este teléfono? Necesitarás otro código para volver.", "Sign out on this phone? You'll need another code to come back."))) { await api(tx, "logout", token, {}).catch(() => {}); onOut(); } }}><Icon name="logout" size={19} /></button></div>
        <div className="fm-hello">{tx("Hola", "Hello")}{me ? `, ${first(me.name)}` : ""}</div>
      </header>
      {error && <div className="fm-note" role="status" style={{ margin: "14px 16px 0" }}>{error}{!me && cached && <button className="fm-link" onClick={() => setRunId(cached.id)}>{tx("Abrir la última lista (", "Open the last list (")}{cached.route})</button>}</div>}
      <section className="fm-list">
        {me?.runs.length === 0 && <div className="fm-empty"><div className="fm-tile"><Icon name="calendar" size={26} /></div><strong>{tx("Hoy no tienes recorridos", "You have no runs today")}</strong><span>{tx("La oficina decide en qué rutas acompañas.", "The office decides which routes you ride on.")}</span></div>}
        {me?.runs.map((r) => {
          const live = r.run && ["boarding", "active"].includes(r.run.status);
          return (
            <article key={r.route_id + r.leg} className="fm-card">
              <div style={{ display: "flex", gap: 14, alignItems: "baseline" }}><span className="fm-time" style={{ fontSize: 22 }}>{r.time ?? "—"}</span><div><h2 className="fm-name">{r.route}</h2><div className="fm-dim">{LEG(tx)[r.leg as "to_school"]} · {r.students}{tx(" estudiantes · ", " students · ")}{r.school}</div></div></div>
              <div className="fm-actions">{r.run
                ? <button className={`fm-btn${live ? "" : " ghost"}`} onClick={() => setRunId(r.run!.id)}>{live ? tx("Abrir la lista", "Open the list") : tx("Ver el registro", "See the record")}</button>
                : <button className="fm-btn" disabled={starting} onClick={async () => {
                    setStarting(true);
                    try { setRunId((await api<{ run: Run }>(tx, "start", token, { route_id: r.route_id, leg: r.leg })).run.id); } catch (e) { setError((e as Error).message); }
                    setStarting(false);
                  }}><Icon name="play" size={18} />{tx(" Empezar", " Start")}</button>}</div>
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
