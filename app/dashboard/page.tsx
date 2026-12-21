import Link from "next/link";
import { createAdminClient } from "@/lib/supabase/admin";
import { Icon, type IconName } from "@/components/brand";
import { LEG_LABEL, timeLabel, todayIn } from "@/lib/format";

export const dynamic = "force-dynamic";

type Leg = "to_school" | "from_school";

export default async function OverviewPage() {
  const supa = createAdminClient();
  const [company, buses, drivers, students, homes, guardians, schools, schoolPins, routes, schedules, stops, positions] = await Promise.all([
    supa.from("company").select("name, timezone, position_stale_s").limit(1).maybeSingle(),
    supa.from("bus").select("id, status, plate"),
    supa.from("driver").select("id, status"),
    supa.from("student").select("id, status"),
    supa.from("student_geo").select("id"),
    supa.from("student_guardian").select("student_id"),
    supa.from("school").select("id, name"),
    supa.from("school_geo").select("id"),
    supa.from("route").select("id, name, direction, is_academy, active, default_bus_id, school_id"),
    supa.from("route_schedule").select("route_id, days_of_week, am_departure_time, pm_departure_time, active"),
    supa.from("route_stop").select("route_id, student_id, leg, days_of_week, active"),
    supa.rpc("bus_positions"),
  ]);

  const tz = company.data?.timezone || "America/Guayaquil";
  const { dow, hour } = todayIn(tz);
  const greeting = hour < 12 ? "Good morning" : hour < 19 ? "Good afternoon" : "Good evening";
  const staleMs = (company.data?.position_stale_s ?? 120) * 1000;

  const activeStudents = (students.data ?? []).filter((s) => s.status === "active");
  const withHome = new Set((homes.data ?? []).map((h) => h.id));
  const withGuardian = new Set((guardians.data ?? []).map((g) => g.student_id));
  const noHome = activeStudents.filter((s) => !withHome.has(s.id)).length;
  const noGuardian = activeStudents.filter((s) => !withGuardian.has(s.id)).length;
  const activeRoutes = (routes.data ?? []).filter((r) => r.active);
  const busPlate = new Map((buses.data ?? []).map((b) => [b.id, b.plate as string]));

  // Today's legs: for each active route scheduled today, each leg it runs and who rides it.
  const today: { route: string; routeId: string; leg: Leg; time: string | null; riders: number; plate: string | null; academy: boolean }[] = [];
  const ridingToday = new Set<string>();
  for (const r of activeRoutes) {
    const sched = (schedules.data ?? []).find((x) => x.route_id === r.id && x.active);
    if (!sched || !(sched.days_of_week ?? []).includes(dow)) continue;
    const legs: Leg[] = r.direction === "round" ? ["to_school", "from_school"] : [r.direction as Leg];
    for (const leg of legs) {
      const riders = (stops.data ?? []).filter((s) => s.route_id === r.id && s.leg === leg && s.active && (s.days_of_week ?? []).includes(dow));
      riders.forEach((s) => ridingToday.add(s.student_id));
      today.push({
        route: r.name, routeId: r.id, leg, riders: riders.length, academy: r.is_academy,
        time: leg === "to_school" ? sched.am_departure_time : sched.pm_departure_time,
        plate: r.default_bus_id ? busPlate.get(r.default_bus_id) ?? null : null,
      });
    }
  }
  today.sort((a, b) => (a.time ?? "99").localeCompare(b.time ?? "99"));

  // Rendered per request on the server, so reading the clock here is fine.
  // eslint-disable-next-line react-hooks/purity
  const now = Date.now();
  const live = (positions.data ?? []).filter((p: { updated_at: string }) => now - new Date(p.updated_at).getTime() < staleMs);
  const onRun = live.filter((p: { on_run: boolean }) => p.on_run);

  const steps: { done: boolean; label: string; hint: string; href: string; icon: IconName }[] = [
    { done: !!company.data?.name && company.data.name !== "My Transport Company", label: "Name your company", hint: "Parents see it in their app.", href: "/dashboard/settings", icon: "settings" },
    { done: (schoolPins.data?.length ?? 0) > 0, label: "Add a school, with its pin", hint: "Where the routes start or end.", href: "/dashboard/schools", icon: "school" },
    { done: (buses.data?.length ?? 0) > 0 && (drivers.data?.length ?? 0) > 0, label: "Add buses and drivers", hint: "Plate, capacity, who drives it.", href: "/dashboard/fleet", icon: "bus" },
    { done: activeStudents.length > 0 && noHome === 0, label: "Add students and pin their homes", hint: "The home pin is where the bus stops.", href: "/dashboard/students", icon: "home" },
    { done: activeStudents.length > 0 && noGuardian === 0, label: "Add each student's guardians", hint: "Who gets the alerts.", href: "/dashboard/students", icon: "users" },
    { done: (stops.data?.length ?? 0) > 0, label: "Build a route", hint: "Pick the students and their order.", href: "/dashboard/routes", icon: "route" },
  ];
  const stepsDone = steps.filter((s) => s.done).length;

  const stats: { label: string; value: string; sub: string; icon: IconName; tone: string; href: string }[] = [
    { label: "Buses on a run", value: String(onRun.length), sub: `${live.length} reporting, ${(buses.data ?? []).filter((b) => b.status === "active").length} in service`, icon: "bus", tone: "yellow", href: "/dashboard/map" },
    { label: "Runs today", value: String(today.length), sub: today.length ? `first at ${timeLabel(today[0].time) ?? "—"}` : "nothing scheduled today", icon: "calendar", tone: "busy", href: "/dashboard/runs" },
    { label: "Riding today", value: String(ridingToday.size), sub: `of ${activeStudents.length} students`, icon: "student", tone: "go", href: "/dashboard/runs" },
    { label: "Need attention", value: String(noHome + noGuardian), sub: noHome + noGuardian === 0 ? "every student is set up" : `${noHome} without a home pin · ${noGuardian} without a guardian`, icon: "shield", tone: noHome + noGuardian ? "stop" : "go", href: "/dashboard/students?filter=incomplete" },
  ];

  return (
    <section>
      <div className="bt-page-head bt-in">
        <div>
          <div className="bt-eyebrow">{company.data?.name ?? "Your company"}</div>
          <h1 className="bt-h1" style={{ marginTop: 6 }}>{greeting} 👋</h1>
          <p>
            {today.length === 0
              ? "No runs are scheduled today."
              : `${today.length} run${today.length === 1 ? "" : "s"} today, carrying ${ridingToday.size} student${ridingToday.size === 1 ? "" : "s"}.`}
          </p>
        </div>
        <Link href="/dashboard/map" className="bt-btn"><Icon name="map" size={17} /> Open live map</Link>
      </div>

      <div className="bt-stats">
        {stats.map((s, i) => (
          <Link key={s.label} href={s.href} className={`bt-card bt-card-pad bt-lift bt-in bt-in-${i + 1}`} style={{ textDecoration: "none" }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <span style={{ fontSize: 13.5, fontWeight: 650, color: "#3f4760" }}>{s.label}</span>
              <span className={`bt-tile ${s.tone}`} style={{ width: 34, height: 34, borderRadius: 10 }}><Icon name={s.icon} size={17} /></span>
            </div>
            <div className="bt-num bt-display" style={{ fontSize: 36, marginTop: 10, lineHeight: 1 }}>{s.value}</div>
            <div className="bt-muted" style={{ fontSize: 12.5, marginTop: 8, lineHeight: 1.4 }}>{s.sub}</div>
          </Link>
        ))}
      </div>

      <div className="bt-overview-grid" style={{ display: "grid", gridTemplateColumns: stepsDone < steps.length ? "minmax(0,1.5fr) minmax(280px,1fr)" : "1fr", gap: 16, marginTop: 18 }}>
        <div className="bt-card bt-in bt-in-3" style={{ overflow: "hidden" }}>
          <div className="bt-card-pad" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", paddingBottom: 12 }}>
            <h2 className="bt-h2">Today&apos;s runs</h2>
            <Link href="/dashboard/runs" className="bt-muted" style={{ fontSize: 13 }}>See the day →</Link>
          </div>
          {today.length === 0 ? (
            <div style={{ padding: "22px 22px 30px", textAlign: "center" }}>
              <div className="bt-tile yellow" style={{ margin: "0 auto 10px" }}><Icon name="calendar" /></div>
              <div style={{ fontWeight: 650 }}>No runs today</div>
              <div className="bt-muted" style={{ fontSize: 13.5, marginTop: 4 }}>Runs come from each route&apos;s days and times.</div>
            </div>
          ) : (
            <div className="bt-list">
              {today.slice(0, 8).map((t) => (
                <Link key={t.routeId + t.leg} href={`/dashboard/routes/${t.routeId}`} className="bt-row bt-linkrow" style={{ gridTemplateColumns: "72px minmax(0,1fr) auto auto" }}>
                  <span className="bt-num" style={{ fontSize: 15 }}>{timeLabel(t.time) ?? "—"}</span>
                  <span style={{ minWidth: 0 }}>
                    <span style={{ display: "block", fontWeight: 650 }}>{t.route}{t.academy && <span className="bt-chip" style={{ marginLeft: 8 }}>Academy</span>}</span>
                    <span className="bt-muted" style={{ fontSize: 12.5 }}>{LEG_LABEL[t.leg]} · {t.riders} student{t.riders === 1 ? "" : "s"}</span>
                  </span>
                  {t.plate ? <span className="bt-plate">{t.plate}</span> : <span className="bt-chip stop">No bus</span>}
                  <span className={`bt-chip ${t.leg === "to_school" ? "yellow" : "busy"}`}>{t.leg === "to_school" ? "AM" : "PM"}</span>
                </Link>
              ))}
            </div>
          )}
        </div>

        {stepsDone < steps.length && (
          <div className="bt-card bt-in bt-in-4" style={{ overflow: "hidden" }}>
            <div className="bt-card-pad" style={{ paddingBottom: 6 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
                <h2 className="bt-h2">Get the buses rolling</h2>
                <span className="bt-num bt-muted" style={{ fontSize: 13 }}>{stepsDone}/{steps.length}</span>
              </div>
              <div style={{ height: 6, borderRadius: 99, background: "#ece9e1", marginTop: 12, overflow: "hidden" }}>
                <div style={{ width: `${(stepsDone / steps.length) * 100}%`, height: "100%", background: "var(--accent)", borderRadius: 99 }} />
              </div>
            </div>
            <div style={{ padding: "8px 10px 12px" }}>
              {steps.map((s) => (
                <Link key={s.label} href={s.href} className="bt-step" style={{ display: "flex", gap: 12, alignItems: "center", padding: "10px 12px", borderRadius: 11, textDecoration: "none", opacity: s.done ? 0.55 : 1 }}>
                  <span style={{ width: 24, height: 24, borderRadius: 99, display: "grid", placeItems: "center", flex: "none", background: s.done ? "var(--go)" : "transparent", color: "#fff", border: s.done ? "0" : "2px solid #d4cfc2" }}>
                    {s.done && <Icon name="check" size={14} stroke={3} />}
                  </span>
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <span style={{ display: "block", fontWeight: 650, fontSize: 14, textDecoration: s.done ? "line-through" : "none" }}>{s.label}</span>
                    {!s.done && <span className="bt-muted" style={{ display: "block", fontSize: 12.5, marginTop: 1 }}>{s.hint}</span>}
                  </span>
                  {!s.done && <span className="bt-muted"><Icon name="arrow" size={16} /></span>}
                </Link>
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
