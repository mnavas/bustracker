import { officeTx } from "@/lib/lang";
import Link from "next/link";
import { createAdminClient } from "@/lib/supabase/admin";
import { Icon } from "@/components/brand";
import RouteForm from "@/components/dashboard/RouteForm";
import { daysLabel, DIRECTION_LABEL, timeLabel } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function RoutesPage() {
  const tx = await officeTx();
  const supa = createAdminClient();
  const [{ data: routes }, { data: schedules }, { data: stops }, { data: schools }, { data: buses }, { data: drivers }, { data: monitors }] = await Promise.all([
    supa.from("route").select("*").order("active", { ascending: false }).order("name"),
    supa.from("route_schedule").select("route_id, days_of_week, am_departure_time, pm_departure_time"),
    supa.from("route_stop").select("route_id, leg, student_id").eq("active", true),
    supa.from("school").select("id, name").order("name"),
    supa.from("bus").select("id, plate").eq("status", "active").order("plate"),
    supa.from("driver").select("id, name").eq("status", "active").order("name"),
    supa.from("monitor").select("id, name").eq("status", "active").order("name"),
  ]);
  const list = routes ?? [];
  const schoolName = new Map((schools ?? []).map((s) => [s.id, s.name]));
  const plate = new Map((buses ?? []).map((b) => [b.id, b.plate]));
  const driverName = new Map((drivers ?? []).map((d) => [d.id, d.name]));
  const sched = (id: string) => (schedules ?? []).find((s) => s.route_id === id);
  const riders = (id: string, leg: string) => (stops ?? []).filter((s) => s.route_id === id && s.leg === leg).length;

  return (
    <section>
      <div className="bt-page-head bt-in">
        <div>
          <h1 className="bt-h1">{tx("Rutas", "Routes")}</h1>
          <p>{tx("Cada ruta va a un colegio. Abre una para elegir a los estudiantes y el orden de las paradas.", "Each route goes to one school. Open one to choose the students and the order of the stops.")}</p>
        </div>
      </div>

      {(schools ?? []).length === 0 ? (
        <div className="bt-card bt-card-pad bt-in" style={{ display: "flex", gap: 12, alignItems: "center" }}>
          <span className="bt-tile yellow"><Icon name="school" /></span>
          <span style={{ flex: 1 }}>{tx("Una ruta necesita un colegio. Agrégalo primero.", "A route needs a school. Add it first.")}</span>
          <Link href="/dashboard/schools" className="bt-btn">{tx("Agregar un colegio", "Add a school")}</Link>
        </div>
      ) : (
        <details className="bt-add bt-in bt-in-1" open={list.length === 0} style={{ marginBottom: 16 }}>
          <summary><span className="bt-btn"><Icon name="plus" size={17} />{tx(" Nueva ruta", " New route")}</span></summary>
          <div className="bt-add-body bt-card bt-card-pad" style={{ marginTop: 12 }}>
            <RouteForm
              schools={schools ?? []}
              buses={(buses ?? []).map((b) => ({ id: b.id, name: b.plate }))}
              drivers={drivers ?? []}
              monitors={monitors ?? []}
            />
          </div>
        </details>
      )}

      <div className="bt-route-grid">
        {list.map((r, i) => {
          const s = sched(r.id);
          const am = riders(r.id, "to_school"), pm = riders(r.id, "from_school");
          return (
            <Link key={r.id} href={`/dashboard/routes/${r.id}`} className={`bt-card bt-lift bt-in bt-in-${Math.min(i + 2, 5)}`} style={{ textDecoration: "none", overflow: "hidden", opacity: r.active ? 1 : 0.6 }}>
              <div className="bt-route-line" style={{ margin: "0 22px", height: 10, backgroundPosition: "0 100%" }} />
              <div className="bt-card-pad" style={{ paddingTop: 12 }}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 10, alignItems: "flex-start" }}>
                  <div>
                    <div className="bt-display" style={{ fontSize: 19 }}>{r.name}</div>
                    <div className="bt-muted" style={{ fontSize: 13, marginTop: 2 }}>{schoolName.get(r.school_id) ?? "—"}</div>
                  </div>
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap", justifyContent: "flex-end" }}>
                    {!r.active && <span className="bt-chip stop">{tx("En pausa", "Paused")}</span>}
                    {r.is_academy && <span className="bt-chip busy">{tx("Academia", "After-school")}</span>}
                    <span className="bt-chip">{DIRECTION_LABEL(tx)[r.direction as keyof typeof DIRECTION_LABEL]}</span>
                  </div>
                </div>
                <div style={{ display: "flex", gap: 18, marginTop: 16, flexWrap: "wrap" }}>
                  {r.direction !== "from_school" && (
                    <div>
                      <div className="bt-eyebrow">{tx("Ida", "To school")}</div>
                      <div className="bt-num" style={{ fontSize: 18, marginTop: 3 }}>{timeLabel(s?.am_departure_time) ?? "—"}</div>
                      <div className="bt-muted" style={{ fontSize: 12.5 }}>{am}{tx(" estudiante", " student")}{am === 1 ? "" : "s"}</div>
                    </div>
                  )}
                  {r.direction !== "to_school" && (
                    <div>
                      <div className="bt-eyebrow">{tx("Regreso", "Going home")}</div>
                      <div className="bt-num" style={{ fontSize: 18, marginTop: 3 }}>{timeLabel(s?.pm_departure_time) ?? "—"}</div>
                      <div className="bt-muted" style={{ fontSize: 12.5 }}>{pm}{tx(" estudiante", " student")}{pm === 1 ? "" : "s"}</div>
                    </div>
                  )}
                  <div>
                    <div className="bt-eyebrow">{tx("Días", "Days")}</div>
                    <div style={{ fontSize: 14.5, fontWeight: 650, marginTop: 5 }}>{daysLabel(tx, s?.days_of_week)}</div>
                  </div>
                </div>
                <div style={{ display: "flex", gap: 10, alignItems: "center", marginTop: 16, paddingTop: 14, borderTop: "1px solid var(--border)", fontSize: 13 }}>
                  {r.default_bus_id && plate.get(r.default_bus_id) ? <span className="bt-plate">{plate.get(r.default_bus_id)}</span> : <span className="bt-chip stop">{tx("Sin bus", "No bus")}</span>}
                  <span className="bt-muted">{r.default_driver_id ? driverName.get(r.default_driver_id) ?? tx("Conductor", "Driver") : tx("Sin conductor", "No driver")}</span>
                  <span className="bt-muted" style={{ marginLeft: "auto" }}><Icon name="arrow" size={16} /></span>
                </div>
              </div>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
