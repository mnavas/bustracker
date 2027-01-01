import { officeTx } from "@/lib/lang";
import type { Tx } from "@/lib/i18n";
import Link from "next/link";
import { createAdminClient } from "@/lib/supabase/admin";
import { Avatar, Icon } from "@/components/brand";
import AutoRefresh from "@/components/dashboard/AutoRefresh";
import { SubmitButton } from "@/components/forms";
import { reopenRun, resolveIncident } from "@/lib/actions";
import { noService } from "@/lib/app/core";
import { DAY_SHORT, LEG_LABEL, timeLabel, todayIn } from "@/lib/format";
import { localMinutes, MARKED, outcome, type Leg, type StopRow } from "@/lib/reports";

export const dynamic = "force-dynamic";

const DAY_LONG = (tx: Tx) => [tx("domingo", "Sunday"), tx("lunes", "Monday"), tx("martes", "Tuesday"), tx("miércoles", "Wednesday"), tx("jueves", "Thursday"), tx("viernes", "Friday"), tx("sábado", "Saturday")];
const LATE_MIN = 10;
const RUN_CHIP = (tx: Tx): Record<string, [string, string]> => ({
  boarding: [tx("Subiendo en el colegio", "Boarding at school"), "yellow"], active: [tx("En camino", "On the road"), "go"], completed: [tx("Terminado", "Ended"), ""], cancelled: [tx("Cancelado", "Cancelled"), "stop"], planned: [tx("Previsto", "Planned"), ""],
});
const INCIDENT_WORD = (tx: Tx): Record<string, string> => ({
  breakdown: tx("Avería", "Breakdown"), accident: tx("Percance", "Accident"), traffic_delay: tx("Tráfico", "Traffic"), road_closure: tx("Vía cerrada", "Road closed"), medical: tx("Situación médica", "Medical situation"), other: tx("Novedad", "Notice"),
});
type Tone = "" | "go" | "yellow" | "busy" | "stop";
const TONE: Record<Tone, React.CSSProperties> = {
  "": {}, go: { background: "var(--go-soft)", borderColor: "var(--go)" }, yellow: { background: "var(--accent-soft)", borderColor: "var(--accent)" },
  busy: { background: "var(--busy-soft)", borderColor: "var(--busy)" }, stop: { background: "var(--stop-soft)", borderColor: "var(--stop)" },
};

/** What the office needs to know about one child right now. */
function childState(tx: Tx, leg: Leg, run: string, s: StopRow): { text: string; tone: Tone } {
  const by = s.marked_by ? MARKED(tx)[s.marked_by]?.toLowerCase() : "";
  const o = outcome(leg, run, s);
  if (o === "absent") return { text: tx("La familia avisó que no va", "The family said they won't ride"), tone: "" };
  if (o === "missed") return { text: tx("No viajó", "Didn't ride"), tone: "" };
  if (o === "confirmed") return { text: `${leg === "to_school" ? tx("Subió", "Got on") : tx("En casa", "Home")} (${by})`, tone: "go" };
  if (o === "gps") return { text: tx(`${leg === "to_school" ? tx("¿Subió?", "Got on?") : tx("¿En casa?", "Home?")} Solo GPS`, `${leg === "to_school" ? tx("¿Subió?", "Got on?") : tx("¿En casa?", "Home?")} GPS only`), tone: "yellow" };
  if (o === "open") return { text: tx("Sin confirmar", "Not confirmed"), tone: "stop" };
  if (s.status === "onboard") return { text: tx("En el bus", "On the bus"), tone: "busy" };
  if (s.status === "approaching") return { text: tx("El bus está cerca", "The bus is near"), tone: "yellow" };
  return { text: tx("Esperando", "Waiting"), tone: "" };
}

export default async function TodayPage({ searchParams }: { searchParams: Promise<{ day?: string }> }) {
  const tx = await officeTx();
  const { day } = await searchParams;
  const supa = createAdminClient();
  const [company, routes, schedules, stops, buses, drivers, monitors] = await Promise.all([
    supa.from("company").select("timezone").limit(1).maybeSingle(),
    supa.from("route").select("id, name, direction, is_academy, school_id, default_bus_id, default_driver_id, default_monitor_id, school:school_id(name)").eq("active", true),
    supa.from("route_schedule").select("route_id, days_of_week, am_departure_time, pm_departure_time, active"),
    supa.from("route_stop").select("route_id, leg, seq, days_of_week, student:student_id(id, name, status, photo_url)").eq("active", true).order("seq"),
    supa.from("bus").select("id, plate"),
    supa.from("driver").select("id, name, phone"),
    supa.from("monitor").select("id, name"),
  ]);
  const tz = company.data?.timezone || "America/Guayaquil";
  const today = todayIn(tz);
  const [liveRuns, liveStops, incidents, absences, closedFor] = await Promise.all([
    supa.from("run").select("id, route_id, leg, status, started_at, ended_at, auto_closed").eq("service_date", today.date),
    supa.from("run_stop").select("run_id, student_id, seq, status, marked_by, boarded_at, dropped_at, student:student_id(name, photo_url), run!inner(service_date)").eq("run.service_date", today.date).order("seq"),
    supa.from("incident").select("id, run_id, kind, note, created_at, resolved_at, run!inner(service_date)").eq("run.service_date", today.date).order("created_at"),
    supa.from("absence").select("student_id, shift").eq("service_date", today.date),
    noService(today.date),
  ]);
  const dow = day !== undefined && /^[0-6]$/.test(day) ? Number(day) : today.dow;
  const isToday = dow === today.dow;
  const nowMin = localMinutes(new Date().toISOString(), tz);
  const at = (iso: string | null) => (iso ? new Date(iso).toLocaleTimeString(tx("es-EC", "en-US"), { timeZone: tz, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }) : "");
  const absent = (sid: string, leg: Leg) => isToday && (absences.data ?? []).some((a) => a.student_id === sid && (a.shift === "both" || a.shift === (leg === "to_school" ? "am" : "pm")));

  type Rider = { id: string; name: string; photo: string | null; text: string; tone: Tone; off: boolean };
  const runs = (routes.data ?? []).flatMap((r) => {
    const sched = (schedules.data ?? []).find((x) => x.route_id === r.id && x.active);
    const planned: Leg[] = sched && (sched.days_of_week ?? []).includes(dow) ? (r.direction === "round" ? ["to_school", "from_school"] : [r.direction as Leg]) : [];
    return (["to_school", "from_school"] as Leg[]).flatMap((leg) => {
      const live = isToday ? (liveRuns.data ?? []).find((x) => x.route_id === r.id && x.leg === leg) : undefined;
      // A run that did start is always shown, even if the timetable changed since
      if (!live && !planned.includes(leg)) return [];
      // Once it started, the run's own list is what counts, not the route's
      const riders: Rider[] = live
        ? (liveStops.data ?? []).filter((s) => s.run_id === live.id).map((s) => {
            const st = s.student as unknown as { name: string; photo_url: string | null } | null;
            return { id: s.student_id, name: st?.name ?? "", photo: st?.photo_url ?? null, off: s.status === "absent", ...childState(tx, leg, live.status, s) };
          })
        : (stops.data ?? []).filter((s) => s.route_id === r.id && s.leg === leg && (s.days_of_week ?? []).includes(dow))
            .map((s) => s.student as unknown as { id: string; name: string; status: string; photo_url: string | null } | null)
            .filter((st): st is NonNullable<typeof st> => st?.status === "active")
            .map((st) => ({ id: st.id, name: st.name, photo: st.photo_url, off: absent(st.id, leg), text: absent(st.id, leg) ? tx("La familia avisó que no va", "The family said they won't ride") : "", tone: "" as Tone }));
      const time = timeLabel(leg === "to_school" ? sched?.am_departure_time : sched?.pm_departure_time);
      const holiday = isToday && !live ? closedFor(r.school_id) : null;
      const late = isToday && !live && !holiday && time ? nowMin - (Number(time.slice(0, 2)) * 60 + Number(time.slice(3))) : 0;
      return [{
        key: r.id + leg, routeId: r.id, route: r.name, school: (r.school as unknown as { name: string } | null)?.name ?? "", leg, academy: r.is_academy, time, live, riders, holiday, late,
        incidents: live ? (incidents.data ?? []).filter((i) => i.run_id === live.id) : [],
        open: live?.status === "completed" ? riders.filter((x) => x.tone === "stop").length : 0,
        plate: (buses.data ?? []).find((b) => b.id === r.default_bus_id)?.plate,
        driver: (drivers.data ?? []).find((d) => d.id === r.default_driver_id),
        monitor: (monitors.data ?? []).find((m) => m.id === r.default_monitor_id)?.name,
      }];
    });
  }).sort((a, b) => (a.time ?? "99").localeCompare(b.time ?? "99"));

  const going = runs.filter((r) => !r.holiday);
  const riding = new Set(going.flatMap((r) => r.riders.filter((x) => !x.off).map((x) => x.id))).size;
  const doubt = runs.reduce((n, r) => n + r.open, 0);
  const pendingNews = runs.reduce((n, r) => n + r.incidents.filter((i) => !i.resolved_at).length, 0);
  const lateRuns = runs.filter((r) => r.late > LATE_MIN).length;

  return (
    <section>
      {isToday && <AutoRefresh />}
      <div className="bt-page-head bt-in">
        <div>
          <h1 className="bt-h1">{isToday ? tx("Hoy", "Today") : tx(`Cada ${DAY_LONG(tx)[dow]}`, `Every ${DAY_LONG(tx)[dow]}`)}</h1>
          <p>
            {going.length === 0 ? tx("No hay recorridos este día.", "No runs on this day.") : `${going.length} ${going.length === 1 ? tx("recorrido", "run") : tx("recorridos", "runs")}, ${riding} ${riding === 1 ? tx("estudiante", "student") : tx("estudiantes", "students")}.`}
            {isToday && going.length > 0 ? tx(" Se actualiza sola.", " It refreshes by itself.") : ""}
          </p>
        </div>
      </div>

      <nav className="bt-tabs bt-in bt-in-1" aria-label={tx("Día de la semana", "Day of the week")}>
        {[1, 2, 3, 4, 5, 6, 0].map((d) => (
          <Link key={d} href={d === today.dow ? "/dashboard/runs" : `/dashboard/runs?day=${d}`} className={`bt-tab${d === dow ? " active" : ""}`}>
            {DAY_SHORT(tx)[d]}{d === today.dow && <span className="bt-count">{tx("hoy", "today")}</span>}
          </Link>
        ))}
      </nav>

      {isToday && (doubt > 0 || pendingNews > 0 || lateRuns > 0) && (
        <div role="alert" className="bt-alert">
          <Icon name="bell" size={18} />
          <div>
            {doubt > 0 && <div><strong>{doubt === 1 ? tx("Un estudiante quedó sin confirmar.", "One student was left unconfirmed.") : tx(`${doubt} estudiantes quedaron sin confirmar.`, `${doubt} students were left unconfirmed.`)}</strong>{tx(" Llama a la familia o al conductor ahora.", " Call the family or the driver now.")}</div>}
            {lateRuns > 0 && <div><strong>{lateRuns === 1 ? tx("Un recorrido no ha salido.", "One run hasn't left.") : tx(`${lateRuns} recorridos no han salido.`, `${lateRuns} runs haven't left.`)}</strong>{tx(" O nadie lo empezó en su teléfono.", " Or nobody started it on their phone.")}</div>}
            {pendingNews > 0 && <div><strong>{pendingNews === 1 ? tx("Una novedad por atender.", "One notice to settle.") : tx(`${pendingNews} novedades por atender.`, `${pendingNews} notices to settle.`)}</strong></div>}
          </div>
        </div>
      )}

      {runs.length === 0 ? (
        <div className="bt-card bt-card-pad bt-in bt-in-2" style={{ textAlign: "center", padding: "36px 22px" }}>
          <div className="bt-tile yellow" style={{ margin: "0 auto 10px" }}><Icon name="calendar" /></div>
          <div style={{ fontWeight: 650 }}>{tx("Nada previsto", "Nothing planned")}</div>
          <div className="bt-muted" style={{ fontSize: 13.5, marginTop: 4 }}>{tx("Los días y las horas de salida de cada ruta deciden sus recorridos. ", "Each route's days and departure times decide its runs. ")}<Link href="/dashboard/routes">{tx("Ver las rutas", "See the routes")}</Link></div>
        </div>
      ) : (
        <div className="bt-run-grid">
          {runs.map((r, i) => (
            <div key={r.key} className={`bt-card bt-in bt-in-${Math.min(i + 2, 5)}`} style={{ overflow: "hidden", opacity: r.holiday ? 0.65 : 1 }}>
              <div className="bt-card-pad" style={{ display: "flex", gap: 14, alignItems: "flex-start", paddingBottom: 12 }}>
                <div className="bt-num bt-display" style={{ fontSize: 21, minWidth: 64 }}>{r.time ?? "—"}</div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <Link href={`/dashboard/routes/${r.routeId}`} className="bt-display" style={{ fontSize: 17, textDecoration: "none" }}>{r.route}</Link>
                  <div className="bt-muted" style={{ fontSize: 13, marginTop: 2 }}>{LEG_LABEL(tx)[r.leg]} · {r.school}</div>
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 10, alignItems: "center" }}>
                    {r.plate ? <span className="bt-plate">{r.plate}</span> : <span className="bt-chip stop">{tx("Sin bus", "No bus")}</span>}
                    {r.driver ? <span className="bt-chip"><Icon name="driver" size={12} /> {r.driver.name}</span> : <span className="bt-chip stop">{tx("Sin conductor", "No driver")}</span>}
                    {r.monitor && <span className="bt-chip"><Icon name="monitor" size={12} /> {r.monitor}</span>}
                    {r.academy && <span className="bt-chip busy">{tx("Academia", "After-school")}</span>}
                  </div>
                </div>
                <div style={{ textAlign: "right" }}>
                  {r.live ? <span className={`bt-chip ${RUN_CHIP(tx)[r.live.status]?.[1] ?? ""}`}>{RUN_CHIP(tx)[r.live.status]?.[0] ?? r.live.status}</span>
                    : r.holiday ? <span className="bt-chip">{tx("Sin servicio", "No service")}</span>
                    : r.late > LATE_MIN ? <span className="bt-chip stop">{tx("No ha salido", "Hasn't left")}</span> : null}
                  {r.live && <div className="bt-muted mono" style={{ fontSize: 12, marginTop: 6 }}>{at(r.live.started_at)}{r.live.ended_at ? `–${at(r.live.ended_at)}` : ""}</div>}
                </div>
              </div>
              <div style={{ padding: "0 22px 18px" }}>
                {r.holiday && <div style={{ fontSize: 13.5, marginBottom: 10 }}>{r.holiday}. <Link href="/dashboard/calendar">{tx("Días sin bus", "Days without buses")}</Link></div>}
                {r.late > LATE_MIN && <div className="bt-note stop">{tx("Debía salir hace ", "Should have left ")}{r.late < 90 ? tx(`${r.late} min`, `${r.late} min ago`) : `${Math.floor(r.late / 60)} h`}.{r.driver?.phone && <> <a href={`tel:${r.driver.phone.replace(/[^\d+]/g, "")}`}>{tx("Llamar a ", "Call ")}{r.driver.name.split(" ")[0]}</a></>}</div>}
                {r.live?.auto_closed && <div className="bt-note stop">{tx("El conductor no terminó este recorrido: lo cerró el sistema. Nadie confirmó que revisó el bus.", "The driver didn't end this run: the system closed it. Nobody confirmed they checked the bus.")}</div>}
                {r.riders.length === 0 ? (
                  <div className="bt-muted" style={{ fontSize: 13 }}>{tx("Ningún estudiante va en este recorrido.", "No student is on this run.")}</div>
                ) : (
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                    {r.riders.map((st, k) => (
                      <Link key={st.id} href={`/dashboard/students/${st.id}`} className="bt-rider" style={{ opacity: st.off ? 0.55 : 1, ...TONE[st.tone] }}>
                        <span className="bt-num" style={{ fontSize: 11, color: "var(--muted)" }}>{k + 1}</span>
                        <Avatar name={st.name} src={st.photo} size={22} />
                        <span>
                          <span style={{ textDecoration: st.off ? "line-through" : "none" }}>{st.name}</span>
                          {st.text && <small style={{ display: "block", fontSize: 11.5, lineHeight: 1.25 }}>{st.text}</small>}
                        </span>
                      </Link>
                    ))}
                  </div>
                )}
                {r.incidents.map((inc) => (
                  <div key={inc.id} className={`bt-note${inc.resolved_at ? "" : " stop"}`} style={{ marginTop: 10, display: "flex", gap: 10, alignItems: "center" }}>
                    <span style={{ flex: 1 }}><span className="mono">{at(inc.created_at)}</span> <strong>{INCIDENT_WORD(tx)[inc.kind] ?? tx("Novedad", "Notice")}</strong>{inc.note ? `: ${inc.note}` : ""}{inc.resolved_at ? tx(` · Resuelto ${at(inc.resolved_at)}`, ` · Settled ${at(inc.resolved_at)}`) : ""}</span>
                    {!inc.resolved_at && <form action={resolveIncident}><input type="hidden" name="id" value={inc.id} /><SubmitButton ghost pending="…" done="">{tx("Resuelto", "Settled")}</SubmitButton></form>}
                  </div>
                ))}
                {r.live && (
                  <div style={{ display: "flex", gap: 8, marginTop: 12, alignItems: "center" }}>
                    <Link href={`/dashboard/reports/${r.live.id}`} className="bt-btn-ghost">{tx("Ver el registro", "See the record")}</Link>
                    {r.live.status === "completed" && <form action={reopenRun}><input type="hidden" name="id" value={r.live.id} /><SubmitButton ghost pending="…" done="">{tx("Reabrir", "Reopen")}</SubmitButton></form>}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
