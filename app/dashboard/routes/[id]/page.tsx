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
  const schoolName = (schools ?? []).find((s) => s.id === route.school_id)?.name ?? "School";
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
      <Link href="/dashboard/routes" className="bt-muted" style={{ fontSize: 13, textDecoration: "none" }}>← All routes</Link>
      <div className="bt-page-head bt-in" style={{ marginTop: 10 }}>
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <h1 className="bt-h1">{route.name}</h1>
            {!route.active && <span className="bt-chip stop">Paused</span>}
            {route.is_academy && <span className="bt-chip busy">Academy</span>}
          </div>
          <p>
            {schoolName} · {DIRECTION_LABEL[route.direction as keyof typeof DIRECTION_LABEL]} · {daysLabel(routeDays)}
            {route.direction !== "from_school" && schedule?.am_departure_time ? ` · leaves ${timeLabel(schedule.am_departure_time)}` : ""}
            {route.direction !== "to_school" && schedule?.pm_departure_time ? ` · home run ${timeLabel(schedule.pm_departure_time)}` : ""}
          </p>
        </div>
        <form action={setRouteActive}>
          <input type="hidden" name="id" value={route.id} />
          <input type="hidden" name="active" value={route.active ? "0" : "1"} />
          {route.active ? (
            <SubmitButton ghost className="danger" icon="pause" pending="…" done="">Pause route</SubmitButton>
          ) : (
            <SubmitButton ghost className="good" icon="play" pending="…" done="">Resume route</SubmitButton>
          )}
        </form>
      </div>

      {isNew && (
        <div className="bt-in" role="status" style={{ display: "flex", gap: 10, alignItems: "center", background: "var(--go-soft)", color: "#11633f", borderRadius: 12, padding: "11px 14px", marginBottom: 16, fontSize: 14 }}>
          <Icon name="check" size={16} stroke={2.4} /> <span><strong>Route created.</strong> Now add its students below, in the order the bus reaches them.</span>
        </div>
      )}

      <div className="bt-route-detail">
        <div style={{ display: "grid", gap: 16, alignContent: "start" }}>
          {legs.map((leg, li) => {
            const legStops = stops.filter((s) => s.leg === leg);
            return (
              <div key={leg} className={`bt-card bt-in bt-in-${li + 1}`} style={{ overflow: "hidden" }}>
                <div className="bt-card-pad" style={{ display: "flex", alignItems: "center", gap: 10, paddingBottom: 12 }}>
                  <span className={`bt-chip ${leg === "to_school" ? "yellow" : "busy"}`}>{leg === "to_school" ? "AM" : "PM"}</span>
                  <h2 className="bt-h2" style={{ flex: 1 }}>{LEG_LABEL[leg]}</h2>
                  <span className="bt-muted" style={{ fontSize: 12.5 }}>
                    {leg === "to_school" ? "Pick-up order, ending at school" : "Starting at school, drop-off order"}
                  </span>
                </div>
                {legStops.length === 0 ? (
                  <div className="bt-muted" style={{ padding: "0 22px 20px", fontSize: 13.5 }}>No students on this run yet.</div>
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
                                <summary className="bt-chip" title="Change days">{daysLabel(s.days_of_week)}</summary>
                                <form action={setStopDays} className="bt-days-pop">
                                  <input type="hidden" name="id" value={s.id} />
                                  <input type="hidden" name="route_id" value={route.id} />
                                  <DayPicker value={s.days_of_week} allowed={routeDays} />
                                  <SubmitButton ghost pending="…" done="✓">Save days</SubmitButton>
                                </form>
                              </details>
                              {!pin && <span className="bt-chip stop"><Icon name="home" size={12} /> No home pin</span>}
                              {s.student?.status !== "active" && <span className="bt-chip">Not riding</span>}
                            </div>
                          </div>
                          <div className="bt-stop-actions">
                            {(["up", "down"] as const).map((dir) => (
                              <form key={dir} action={moveRouteStop}>
                                <input type="hidden" name="id" value={s.id} />
                                <input type="hidden" name="route_id" value={route.id} />
                                <input type="hidden" name="dir" value={dir} />
                                <button className="bt-btn-ghost" style={{ padding: 6 }} disabled={dir === "up" ? i === 0 : i === legStops.length - 1} aria-label={dir === "up" ? "Earlier" : "Later"} title={dir === "up" ? "Earlier" : "Later"}>
                                  <Icon name={dir} size={15} />
                                </button>
                              </form>
                            ))}
                            <form action={removeRouteStop}>
                              <input type="hidden" name="id" value={s.id} />
                              <input type="hidden" name="route_id" value={route.id} />
                              <button className="bt-btn-ghost danger" style={{ padding: 6 }} aria-label="Take off this run" title="Take off this run">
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
            <h2 className="bt-h2" style={{ marginBottom: 12 }}>Add a student</h2>
            {candidates.length === 0 ? (
              <div className="bt-muted" style={{ fontSize: 13.5 }}>
                Every student is already on this route. <Link href="/dashboard/students/new">Add a new student</Link>.
              </div>
            ) : (
              <form action={addRouteStop} style={{ display: "grid", gap: 14 }}>
                <input type="hidden" name="route_id" value={route.id} />
                <label className="bt-field">
                  <span>Student</span>
                  <select className="bt-input" name="student_id" required>
                    {candidates.map((st) => <option key={st.id} value={st.id}>{st.name}{st.school_id !== route.school_id ? " (other school)" : ""}</option>)}
                  </select>
                </label>
                {legs.length > 1 ? (
                  <div className="bt-field">
                    <span>Rides</span>
                    <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                      {legs.map((l) => (
                        <label key={l} className="bt-check-pill"><input type="checkbox" name="leg" value={l} defaultChecked /> {LEG_LABEL[l]}</label>
                      ))}
                    </div>
                  </div>
                ) : (
                  <input type="hidden" name="leg" value={legs[0]} />
                )}
                <div className="bt-field">
                  <span>On these days</span>
                  <DayPicker value={routeDays} allowed={routeDays} />
                  <small>Added at the end of the run. Use the arrows to move them into place.</small>
                </div>
                <div><SubmitButton icon="plus" pending="Adding…" done="Added">Add to route</SubmitButton></div>
              </form>
            )}
          </div>
        </div>

        <div style={{ display: "grid", gap: 16, alignContent: "start" }}>
          <div className="bt-card bt-in bt-in-2" style={{ padding: 10 }}>
            <RouteMap school={schoolPin ? { name: schoolName, ...schoolPin } : null} legs={mapLegs} height={420} />
            <div className="bt-muted" style={{ display: "flex", gap: 16, flexWrap: "wrap", fontSize: 12.5, padding: "10px 6px 2px" }}>
              <span><span className="bt-pin am bt-pin-static bt-pin-mini">1</span> Morning stop</span>
              {legs.includes("from_school") && <span><span className="bt-pin pm bt-pin-static bt-pin-mini">1</span> Afternoon stop</span>}
              <span><span className="bt-pin school bt-pin-static bt-pin-mini">▲</span> {schoolName}</span>
              {!schoolPin && <Link href="/dashboard/schools" style={{ color: "var(--stop)" }}>The school has no pin yet</Link>}
            </div>
          </div>
          <details className="bt-card bt-expand bt-in bt-in-3">
            <summary className="bt-card-pad" style={{ display: "flex", alignItems: "center", gap: 10, cursor: "pointer", listStyle: "none" }}>
              <Icon name="settings" size={17} /><span style={{ flex: 1, fontWeight: 700 }}>Route settings</span><span className="bt-btn-ghost">Edit</span>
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
