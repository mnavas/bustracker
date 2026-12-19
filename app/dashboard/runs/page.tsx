import Link from "next/link";
import { createAdminClient } from "@/lib/supabase/admin";
import { Avatar, Icon } from "@/components/brand";
import { DAY_SHORT, LEG_LABEL, timeLabel, todayIn } from "@/lib/format";

export const dynamic = "force-dynamic";

type Leg = "to_school" | "from_school";

export default async function TodayPage({ searchParams }: { searchParams: Promise<{ day?: string }> }) {
  const { day } = await searchParams;
  const supa = createAdminClient();
  const [company, routes, schedules, stops, buses, drivers, monitors, absences] = await Promise.all([
    supa.from("company").select("timezone").limit(1).maybeSingle(),
    supa.from("route").select("id, name, direction, is_academy, active, default_bus_id, default_driver_id, default_monitor_id, school:school_id(name)").eq("active", true),
    supa.from("route_schedule").select("route_id, days_of_week, am_departure_time, pm_departure_time, active"),
    supa.from("route_stop").select("route_id, leg, seq, days_of_week, active, student:student_id(id, name, status, photo_url)").eq("active", true).order("seq"),
    supa.from("bus").select("id, plate"),
    supa.from("driver").select("id, name"),
    supa.from("monitor").select("id, name"),
    supa.from("absence").select("student_id, shift, service_date"),
  ]);
  const tz = company.data?.timezone || "America/Guayaquil";
  const today = todayIn(tz);
  const dow = day !== undefined && /^[0-6]$/.test(day) ? Number(day) : today.dow;
  const isToday = dow === today.dow;
  const name = (rows: { id: string; name?: string; plate?: string }[] | null, id: string | null) =>
    id ? (rows ?? []).find((r) => r.id === id) : undefined;
  const absentToday = (sid: string, leg: Leg) =>
    isToday && (absences.data ?? []).some((a) => a.student_id === sid && a.service_date === today.date && (a.shift === "both" || a.shift === (leg === "to_school" ? "am" : "pm")));

  type Rider = { id: string; name: string; photo_url: string | null; absent: boolean };
  const runs: { routeId: string; route: string; school: string; leg: Leg; time: string | null; academy: boolean; plate?: string; driver?: string; monitor?: string; riders: Rider[] }[] = [];
  for (const r of routes.data ?? []) {
    const sched = (schedules.data ?? []).find((x) => x.route_id === r.id && x.active);
    if (!sched || !(sched.days_of_week ?? []).includes(dow)) continue;
    const legs: Leg[] = r.direction === "round" ? ["to_school", "from_school"] : [r.direction as Leg];
    for (const leg of legs) {
      const riders = (stops.data ?? [])
        .filter((s) => s.route_id === r.id && s.leg === leg && (s.days_of_week ?? []).includes(dow))
        .map((s) => s.student as unknown as { id: string; name: string; status: string; photo_url: string | null } | null)
        .filter((st): st is NonNullable<typeof st> => !!st && st.status === "active")
        .map((st) => ({ id: st.id, name: st.name, photo_url: st.photo_url, absent: absentToday(st.id, leg) }));
      runs.push({
        routeId: r.id, route: r.name, school: (r.school as unknown as { name: string } | null)?.name ?? "", leg, academy: r.is_academy,
        time: leg === "to_school" ? sched.am_departure_time : sched.pm_departure_time,
        plate: name(buses.data as { id: string; plate: string }[], r.default_bus_id)?.plate,
        driver: name(drivers.data, r.default_driver_id)?.name,
        monitor: name(monitors.data, r.default_monitor_id)?.name,
        riders,
      });
    }
  }
  runs.sort((a, b) => (a.time ?? "99").localeCompare(b.time ?? "99"));
  const riding = new Set(runs.flatMap((r) => r.riders.filter((x) => !x.absent).map((x) => x.id)));

  return (
    <section>
      <div className="bt-page-head bt-in">
        <div>
          <h1 className="bt-h1">{isToday ? "Today" : `Every ${["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][dow]}`}</h1>
          <p>
            {runs.length === 0 ? "No runs on this day." : `${runs.length} run${runs.length === 1 ? "" : "s"}, ${riding.size} student${riding.size === 1 ? "" : "s"} riding.`}{" "}
            Live progress (who&apos;s on board, who&apos;s been dropped off) arrives with the driver app in v0.2.
          </p>
        </div>
      </div>

      <nav className="bt-tabs bt-in bt-in-1">
        {[1, 2, 3, 4, 5, 6, 0].map((d) => (
          <Link key={d} href={d === today.dow ? "/dashboard/runs" : `/dashboard/runs?day=${d}`} className={`bt-tab${d === dow ? " active" : ""}`}>
            {DAY_SHORT[d]}{d === today.dow && <span className="bt-count">today</span>}
          </Link>
        ))}
      </nav>

      {runs.length === 0 ? (
        <div className="bt-card bt-card-pad bt-in bt-in-2" style={{ textAlign: "center", padding: "36px 22px" }}>
          <div className="bt-tile yellow" style={{ margin: "0 auto 10px" }}><Icon name="calendar" /></div>
          <div style={{ fontWeight: 650 }}>Nothing scheduled</div>
          <div className="bt-muted" style={{ fontSize: 13.5, marginTop: 4 }}>A route&apos;s days and departure times decide its runs. <Link href="/dashboard/routes">Open routes</Link>.</div>
        </div>
      ) : (
        <div className="bt-run-grid">
          {runs.map((r, i) => (
            <div key={r.routeId + r.leg} className={`bt-card bt-in bt-in-${Math.min(i + 2, 5)}`} style={{ overflow: "hidden" }}>
              <div className="bt-card-pad" style={{ display: "flex", gap: 14, alignItems: "flex-start", paddingBottom: 12 }}>
                <div style={{ textAlign: "center", minWidth: 70 }}>
                  <div className="bt-num bt-display" style={{ fontSize: 21 }}>{timeLabel(r.time)?.replace(/ (AM|PM)/, "") ?? "—"}</div>
                  <div className="bt-eyebrow">{timeLabel(r.time)?.slice(-2) ?? ""}</div>
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <Link href={`/dashboard/routes/${r.routeId}`} className="bt-display" style={{ fontSize: 17, textDecoration: "none" }}>{r.route}</Link>
                  <div className="bt-muted" style={{ fontSize: 13, marginTop: 2 }}>{LEG_LABEL[r.leg]} · {r.school}</div>
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 10, alignItems: "center" }}>
                    {r.plate ? <span className="bt-plate">{r.plate}</span> : <span className="bt-chip stop">No bus</span>}
                    {r.driver ? <span className="bt-chip"><Icon name="driver" size={12} /> {r.driver}</span> : <span className="bt-chip stop">No driver</span>}
                    {r.monitor && <span className="bt-chip"><Icon name="monitor" size={12} /> {r.monitor}</span>}
                    {r.academy && <span className="bt-chip busy">Academy</span>}
                  </div>
                </div>
                <span className={`bt-chip ${r.leg === "to_school" ? "yellow" : "busy"}`}>{r.leg === "to_school" ? "AM" : "PM"}</span>
              </div>
              <div style={{ padding: "0 22px 18px" }}>
                {r.riders.length === 0 ? (
                  <div className="bt-muted" style={{ fontSize: 13 }}>No students ride this run on this day.</div>
                ) : (
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                    {r.riders.map((st, k) => (
                      <Link key={st.id} href={`/dashboard/students/${st.id}`} className="bt-rider" style={{ opacity: st.absent ? 0.5 : 1 }} title={st.absent ? "Reported absent" : `Stop ${k + 1}`}>
                        <span className="bt-num" style={{ fontSize: 11, color: "var(--muted)" }}>{k + 1}</span>
                        <Avatar name={st.name} src={st.photo_url} size={22} />
                        <span style={{ textDecoration: st.absent ? "line-through" : "none" }}>{st.name.split(" ")[0]}</span>
                      </Link>
                    ))}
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
