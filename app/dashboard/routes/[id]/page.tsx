import { officeTx } from "@/lib/lang";
import Link from "next/link";
import { notFound } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { addRouteStop, moveRouteStop, removeRouteStop, setRouteActive, setStopDays } from "@/lib/actions";
import { Avatar, Icon } from "@/components/brand";
import { SubmitButton } from "@/components/forms";
import DayPicker from "@/components/DayPicker";
import RouteForm, { type RouteValues } from "@/components/dashboard/RouteForm";
import RouteMap, { type MapStop } from "@/components/maps/RouteMap";
import { daysLabel, DIRECTION_LABEL, LEG_LABEL, timeLabel } from "@/lib/format";

export const dynamic = "force-dynamic";

type Leg = "to_school" | "from_school";
type Stop = { id: string; leg: Leg; seq: number; days_of_week: number[]; student_id: string; student: { id: string; name: string; status: string; photo_url: string | null } | null };

export default async function RoutePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ new?: string }> }) {
  const tx = await officeTx();
  const { id } = await params;
  const { new: isNew } = await searchParams;
  const supa = createAdminClient();
  const { data: route } = await supa.from("route").select("*").eq("id", id).maybeSingle();
  if (!route) notFound();

  const [{ data: schedule }, { data: stopRows }, { data: stopPins }, { data: homes }, { data: schoolPin }, { data: schools }, { data: buses }, { data: drivers }, { data: monitors }, { data: students }] = await Promise.all([
    supa.from("route_schedule").select("days_of_week, am_departure_time, pm_departure_time").eq("route_id", id).limit(1).maybeSingle(),
    supa.from("route_stop").select("id, leg, seq, days_of_week, student_id, student(id, name, status, photo_url)").eq("route_id", id).order("seq").order("id"),
    supa.from("route_stop_geo").select("id, lat, lng"),
    supa.from("student_geo").select("id, lat, lng"),
    supa.from("school_geo").select("lat, lng").eq("id", route.school_id).maybeSingle(),
    supa.from("school").select("id, name").order("name"),
    supa.from("bus").select("id, plate").order("plate"),
    supa.from("driver").select("id, name").order("name"),
    supa.from("monitor").select("id, name").order("name"),
    supa.from("student").select("id, name, school_id").eq("status", "active").order("name"),
  ]);
  const stops = (stopRows ?? []) as unknown as Stop[];
  const stopPin = new Map((stopPins ?? []).map((p) => [p.id, p]));
  const homePin = new Map((homes ?? []).map((p) => [p.id, p]));
  const where = (s: Stop) => stopPin.get(s.id) ?? homePin.get(s.student_id) ?? null;
  const schoolName = (schools ?? []).find((s) => s.id === route.school_id)?.name ?? tx("Colegio", "School");
  const legs: Leg[] = route.direction === "round" ? ["to_school", "from_school"] : [route.direction as Leg];
  const routeDays: number[] = schedule?.days_of_week ?? [1, 2, 3, 4, 5];

  const mapLegs = legs.map((leg) => ({
    leg,
    stops: stops
      .filter((s) => s.leg === leg && where(s))
      .map((s): MapStop => ({ seq: s.seq, name: s.student?.name ?? "", lat: where(s)!.lat, lng: where(s)!.lng })),
  }));
  const onLeg = (leg: Leg) => new Set(stops.filter((s) => s.leg === leg).map((s) => s.student_id));
  // Students who aren't yet on every leg of this route; same school first.
  const candidates = (students ?? [])
    .filter((st) => legs.some((l) => !onLeg(l).has(st.id)))
    .sort((a, b) => Number(b.school_id === route.school_id) - Number(a.school_id === route.school_id) || a.name.localeCompare(b.name));

  return (
    <section>
      <Link href="/dashboard/routes" className="bt-muted" style={{ fontSize: 13, textDecoration: "none" }}>{tx("← Todas las rutas", "← All routes")}</Link>
      <div className="bt-page-head bt-in" style={{ marginTop: 10 }}>
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <h1 className="bt-h1">{route.name}</h1>
            {!route.active && <span className="bt-chip stop">{tx("En pausa", "Paused")}</span>}
            {route.is_academy && <span className="bt-chip busy">{tx("Academia", "After-school")}</span>}
          </div>
          <p>
            {schoolName} · {DIRECTION_LABEL(tx)[route.direction as keyof typeof DIRECTION_LABEL]} · {daysLabel(tx, routeDays)}
            {route.direction !== "from_school" && schedule?.am_departure_time ? tx(` · sale ${timeLabel(schedule.am_departure_time)}`, ` · leaves ${timeLabel(schedule.am_departure_time)}`) : ""}
            {route.direction !== "to_school" && schedule?.pm_departure_time ? tx(` · regreso ${timeLabel(schedule.pm_departure_time)}`, ` · going home ${timeLabel(schedule.pm_departure_time)}`) : ""}
          </p>
        </div>
        <form action={setRouteActive}>
          <input type="hidden" name="id" value={route.id} />
          <input type="hidden" name="active" value={route.active ? "0" : "1"} />
          {route.active ? (
            <SubmitButton ghost className="danger" icon="pause" pending="…" done="">{tx("Poner en pausa", "Pause")}</SubmitButton>
          ) : (
            <SubmitButton ghost className="good" icon="play" pending="…" done="">{tx("Reactivar", "Reactivate")}</SubmitButton>
          )}
        </form>
      </div>

      {isNew && (
        <div className="bt-in" role="status" style={{ display: "flex", gap: 10, alignItems: "center", background: "var(--go-soft)", color: "#11633f", borderRadius: 12, padding: "11px 14px", marginBottom: 16, fontSize: 14 }}>
          <Icon name="check" size={16} stroke={2.4} /> <span><strong>{tx("Ruta creada.", "Route created.")}</strong>{tx(" Ahora agrega a los estudiantes, en el orden en que pasa el bus.", " Now add the students, in the order the bus passes.")}</span>
        </div>
      )}

      <div className="bt-route-detail">
        <div style={{ display: "grid", gap: 16, alignContent: "start" }}>
          {legs.map((leg, li) => {
            const legStops = stops.filter((s) => s.leg === leg);
            return (
              <div key={leg} className={`bt-card bt-in bt-in-${li + 1}`} style={{ overflow: "hidden" }}>
                <div className="bt-card-pad" style={{ display: "flex", alignItems: "center", gap: 10, paddingBottom: 12 }}>
                  <span className={`bt-chip ${leg === "to_school" ? "yellow" : "busy"}`}>{leg === "to_school" ? tx("Ida", "To school") : tx("Regreso", "Going home")}</span>
                  <h2 className="bt-h2" style={{ flex: 1 }}>{LEG_LABEL(tx)[leg]}</h2>
                  <span className="bt-muted" style={{ fontSize: 12.5 }}>
                    {leg === "to_school" ? tx("Orden de recogida, hasta el colegio", "Pick-up order, to the school") : tx("Desde el colegio, orden de entrega", "From the school, drop-off order")}
                  </span>
                </div>
                {legStops.length === 0 ? (
                  <div className="bt-muted" style={{ padding: "0 22px 20px", fontSize: 13.5 }}>{tx("Todavía no hay estudiantes en este viaje.", "No students on this trip yet.")}</div>
                ) : (
                  <ol className="bt-stops">
                    {leg === "from_school" && <li className="bt-stop-school"><span className="bt-pin school bt-pin-static">▲</span> {schoolName}</li>}
                    {legStops.map((s, i) => {
                      const pin = where(s);
                      return (
                        <li key={s.id} className="bt-stop">
                          <span className={`bt-pin bt-pin-static ${leg === "to_school" ? "am" : "pm"}`}>{i + 1}</span>
                          <Avatar name={s.student?.name ?? "?"} src={s.student?.photo_url} size={34} />
                          <div style={{ minWidth: 0, flex: 1 }}>
                            <Link href={`/dashboard/students/${s.student_id}`} style={{ fontWeight: 650, textDecoration: "none" }}>{s.student?.name}</Link>
                            <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap", marginTop: 3 }}>
                              <details className="bt-days">
                                <summary className="bt-chip" title={tx("Cambiar los días", "Change the days")}>{daysLabel(tx, s.days_of_week)}</summary>
                                <form action={setStopDays} className="bt-days-pop">
                                  <input type="hidden" name="id" value={s.id} />
                                  <input type="hidden" name="route_id" value={route.id} />
                                  <DayPicker value={s.days_of_week} allowed={routeDays} />
                                  <SubmitButton ghost pending="…" done="✓">{tx("Guardar días", "Save days")}</SubmitButton>
                                </form>
                              </details>
                              {!pin && <span className="bt-chip stop"><Icon name="home" size={12} />{tx(" Sin casa en el mapa", " No home on the map")}</span>}
                              {s.student?.status !== "active" && <span className="bt-chip">{tx("Ya no viaja", "No longer rides")}</span>}
                            </div>
                          </div>
                          <div className="bt-stop-actions">
                            {(["up", "down"] as const).map((dir) => (
                              <form key={dir} action={moveRouteStop}>
                                <input type="hidden" name="id" value={s.id} />
                                <input type="hidden" name="route_id" value={route.id} />
                                <input type="hidden" name="dir" value={dir} />
                                <button className="bt-btn-ghost" style={{ padding: 6 }} disabled={dir === "up" ? i === 0 : i === legStops.length - 1} aria-label={dir === "up" ? tx("Antes", "Earlier") : tx("Después", "Later")} title={dir === "up" ? tx("Antes", "Earlier") : tx("Después", "Later")}>
                                  <Icon name={dir} size={15} />
                                </button>
                              </form>
                            ))}
                            <form action={removeRouteStop}>
                              <input type="hidden" name="id" value={s.id} />
                              <input type="hidden" name="route_id" value={route.id} />
                              <button className="bt-btn-ghost danger" style={{ padding: 6 }} aria-label={tx("Quitar de este viaje", "Remove from this trip")} title={tx("Quitar de este viaje", "Remove from this trip")}>
                                <Icon name="close" size={15} />
                              </button>
                            </form>
                          </div>
                        </li>
                      );
                    })}
                    {leg === "to_school" && <li className="bt-stop-school"><span className="bt-pin school bt-pin-static">▲</span> {schoolName}</li>}
                  </ol>
                )}
              </div>
            );
          })}

          <div className="bt-card bt-card-pad bt-in bt-in-3">
            <h2 className="bt-h2" style={{ marginBottom: 12 }}>{tx("Agregar un estudiante", "Add a student")}</h2>
            {candidates.length === 0 ? (
              <div className="bt-muted" style={{ fontSize: 13.5 }}>
                {tx("Todos los estudiantes ya están en esta ruta. ", "Every student is already on this route. ")}<Link href="/dashboard/students/new">{tx("Agregar un estudiante nuevo", "Add a new student")}</Link>.
              </div>
            ) : (
              <form action={addRouteStop} style={{ display: "grid", gap: 14 }}>
                <input type="hidden" name="route_id" value={route.id} />
                <label className="bt-field">
                  <span>{tx("Estudiante", "Student")}</span>
                  <select className="bt-input" name="student_id" required>
                    {candidates.map((st) => <option key={st.id} value={st.id}>{st.name}{st.school_id !== route.school_id ? tx(" (otro colegio)", " (another school)") : ""}</option>)}
                  </select>
                </label>
                {legs.length > 1 ? (
                  <div className="bt-field">
                    <span>{tx("Viajes", "Trips")}</span>
                    <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                      {legs.map((l) => (
                        <label key={l} className="bt-check-pill"><input type="checkbox" name="leg" value={l} defaultChecked /> {LEG_LABEL(tx)[l]}</label>
                      ))}
                    </div>
                  </div>
                ) : (
                  <input type="hidden" name="leg" value={legs[0]} />
                )}
                <div className="bt-field">
                  <span>{tx("Estos días", "These days")}</span>
                  <DayPicker value={routeDays} allowed={routeDays} />
                  <small>{tx("Queda al final del recorrido. Muévelo con las flechas.", "They go last on the run. Move them with the arrows.")}</small>
                </div>
                <div><SubmitButton icon="plus" pending={tx("Agregando…", "Adding…")} done={tx("Agregado", "Added")}>{tx("Agregar a la ruta", "Add to the route")}</SubmitButton></div>
              </form>
            )}
          </div>
        </div>

        <div style={{ display: "grid", gap: 16, alignContent: "start" }}>
          <div className="bt-card bt-in bt-in-2" style={{ padding: 10 }}>
            <RouteMap school={schoolPin ? { name: schoolName, ...schoolPin } : null} legs={mapLegs} height={420} />
            <div className="bt-muted" style={{ display: "flex", gap: 16, flexWrap: "wrap", fontSize: 12.5, padding: "10px 6px 2px" }}>
              <span><span className="bt-pin am bt-pin-static bt-pin-mini">1</span>{tx(" Parada de ida", " Stop going to school")}</span>
              {legs.includes("from_school") && <span><span className="bt-pin pm bt-pin-static bt-pin-mini">1</span>{tx(" Parada de regreso", " Stop going home")}</span>}
              <span><span className="bt-pin school bt-pin-static bt-pin-mini">▲</span> {schoolName}</span>
              {!schoolPin && <Link href="/dashboard/schools" style={{ color: "var(--stop)" }}>{tx("El colegio no está en el mapa", "The school isn't on the map")}</Link>}
            </div>
          </div>
          <details className="bt-card bt-expand bt-in bt-in-3">
            <summary className="bt-card-pad" style={{ display: "flex", alignItems: "center", gap: 10, cursor: "pointer", listStyle: "none" }}>
              <Icon name="settings" size={17} /><span style={{ flex: 1, fontWeight: 700 }}>{tx("Ajustes de la ruta", "Route settings")}</span><span className="bt-btn-ghost">{tx("Editar", "Edit")}</span>
            </summary>
            <div style={{ padding: "0 22px 22px" }}>
              <RouteForm
                route={route as RouteValues}
                schedule={schedule}
                schools={schools ?? []}
                buses={(buses ?? []).map((b) => ({ id: b.id, name: b.plate }))}
                drivers={drivers ?? []}
                monitors={monitors ?? []}
                lockDirection={stops.length > 0}
              />
            </div>
          </details>
        </div>
      </div>
    </section>
  );
}
