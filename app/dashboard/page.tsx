import Link from "next/link";
import { createAdminClient } from "@/lib/supabase/admin";
import { Icon, type IconName } from "@/components/brand";
import { LEG_LABEL, timeLabel, todayIn } from "@/lib/format";

export const dynamic = "force-dynamic";

type Leg = "to_school" | "from_school";

export default async function OverviewPage() {
  const supa = createAdminClient();
  const [company, buses, drivers, students, homes, guardians, schoolPins, routes, schedules, stops, positions] = await Promise.all([
    supa.from("company").select("name, timezone, position_stale_s").limit(1).maybeSingle(),
    supa.from("bus").select("id, status, plate"),
    supa.from("driver").select("id, status"),
    supa.from("student").select("id, status"),
    supa.from("student_geo").select("id"),
    supa.from("student_guardian").select("student_id"),
    supa.from("school_geo").select("id"),
    supa.from("route").select("id, name, direction, is_academy, active, default_bus_id, school_id"),
    supa.from("route_schedule").select("route_id, days_of_week, am_departure_time, pm_departure_time, active"),
    supa.from("route_stop").select("route_id, student_id, leg, days_of_week, active"),
    supa.rpc("bus_positions"),
  ]);

  const tz = company.data?.timezone || "America/Guayaquil";
  const { dow, hour } = todayIn(tz);
  const greeting = hour < 12 ? "Buenos días" : hour < 19 ? "Buenas tardes" : "Buenas noches";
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
    { done: !!company.data?.name && company.data.name !== "My Transport Company", label: "Pon el nombre de tu empresa", hint: "Las familias lo ven en su página.", href: "/dashboard/settings", icon: "settings" },
    { done: (schoolPins.data?.length ?? 0) > 0, label: "Agrega un colegio y márcalo en el mapa", hint: "Donde empiezan o terminan las rutas.", href: "/dashboard/schools", icon: "school" },
    { done: (buses.data?.length ?? 0) > 0 && (drivers.data?.length ?? 0) > 0, label: "Agrega buses y conductores", hint: "Placa, asientos y quién lo maneja.", href: "/dashboard/fleet", icon: "bus" },
    { done: activeStudents.length > 0 && noHome === 0, label: "Agrega a los niños y marca sus casas", hint: "El bus para donde está la marca.", href: "/dashboard/students", icon: "home" },
    { done: activeStudents.length > 0 && noGuardian === 0, label: "Agrega a los familiares de cada niño", hint: "Quiénes reciben los avisos.", href: "/dashboard/students", icon: "users" },
    { done: (stops.data?.length ?? 0) > 0, label: "Arma una ruta", hint: "Elige a los niños y el orden de paradas.", href: "/dashboard/routes", icon: "route" },
  ];
  const stepsDone = steps.filter((s) => s.done).length;

  const stats: { label: string; value: string; sub: string; icon: IconName; tone: string; href: string }[] = [
    { label: "Buses en ruta", value: String(onRun.length), sub: `${live.length} con señal, ${(buses.data ?? []).filter((b) => b.status === "active").length} en servicio`, icon: "bus", tone: "yellow", href: "/dashboard/map" },
    { label: "Recorridos hoy", value: String(today.length), sub: today.length ? `el primero a las ${timeLabel(today[0].time) ?? "—"}` : "nada programado hoy", icon: "calendar", tone: "busy", href: "/dashboard/runs" },
    { label: "Viajan hoy", value: String(ridingToday.size), sub: `de ${activeStudents.length} niños`, icon: "student", tone: "go", href: "/dashboard/runs" },
    { label: "Por completar", value: String(noHome + noGuardian), sub: noHome + noGuardian === 0 ? "todos los niños están completos" : `${noHome} sin casa en el mapa · ${noGuardian} sin familiar`, icon: "shield", tone: noHome + noGuardian ? "stop" : "go", href: "/dashboard/students?filter=incomplete" },
  ];

  return (
    <section>
      <div className="bt-page-head bt-in">
        <div>
          <div className="bt-eyebrow">{company.data?.name ?? "Tu empresa"}</div>
          <h1 className="bt-h1" style={{ marginTop: 6 }}>{greeting} 👋</h1>
          <p>
            {today.length === 0
              ? "Hoy no hay recorridos programados."
              : `${today.length} recorrido${today.length === 1 ? "" : "s"} hoy, con ${ridingToday.size} niño${ridingToday.size === 1 ? "" : "s"}.`}
          </p>
        </div>
        <Link href="/dashboard/map" className="bt-btn"><Icon name="map" size={17} /> Ver el mapa en vivo</Link>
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
            <h2 className="bt-h2">Recorridos de hoy</h2>
            <Link href="/dashboard/runs" className="bt-muted" style={{ fontSize: 13 }}>Ver el día →</Link>
          </div>
          {today.length === 0 ? (
            <div style={{ padding: "22px 22px 30px", textAlign: "center" }}>
              <div className="bt-tile yellow" style={{ margin: "0 auto 10px" }}><Icon name="calendar" /></div>
              <div style={{ fontWeight: 650 }}>Hoy no hay recorridos</div>
              <div className="bt-muted" style={{ fontSize: 13.5, marginTop: 4 }}>Salen de los días y horas de cada ruta.</div>
            </div>
          ) : (
            <div className="bt-list">
              {today.slice(0, 8).map((t) => (
                <Link key={t.routeId + t.leg} href={`/dashboard/routes/${t.routeId}`} className="bt-row bt-linkrow" style={{ gridTemplateColumns: "72px minmax(0,1fr) auto auto" }}>
                  <span className="bt-num" style={{ fontSize: 15 }}>{timeLabel(t.time) ?? "—"}</span>
                  <span style={{ minWidth: 0 }}>
                    <span style={{ display: "block", fontWeight: 650 }}>{t.route}{t.academy && <span className="bt-chip" style={{ marginLeft: 8 }}>Academia</span>}</span>
                    <span className="bt-muted" style={{ fontSize: 12.5 }}>{LEG_LABEL[t.leg]} · {t.riders} niño{t.riders === 1 ? "" : "s"}</span>
                  </span>
                  {t.plate ? <span className="bt-plate">{t.plate}</span> : <span className="bt-chip stop">Sin bus</span>}
                  <span className={`bt-chip ${t.leg === "to_school" ? "yellow" : "busy"}`}>{t.leg === "to_school" ? "Ida" : "Regreso"}</span>
                </Link>
              ))}
            </div>
          )}
        </div>

        {stepsDone < steps.length && (
          <div className="bt-card bt-in bt-in-4" style={{ overflow: "hidden" }}>
            <div className="bt-card-pad" style={{ paddingBottom: 6 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
                <h2 className="bt-h2">Pon los buses en marcha</h2>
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
