import { officeTx } from "@/lib/lang";
import { saveRoute } from "@/lib/actions";
import { SubmitButton } from "@/components/forms";
import DayPicker from "@/components/DayPicker";
import { DIRECTION_LABEL } from "@/lib/format";

type Opt = { id: string; name: string };
export type RouteValues = {
  id: string; name: string; school_id: string; direction: "round" | "to_school" | "from_school"; is_academy: boolean;
  default_bus_id: string | null; default_driver_id: string | null; default_monitor_id: string | null;
};

/** Create or edit a route and its schedule. Direction is fixed once students are on it. */
export default async function RouteForm({
  route, schedule, schools, buses, drivers, monitors, lockDirection = false,
}: {
  route?: RouteValues;
  schedule?: { days_of_week: number[]; am_departure_time: string | null; pm_departure_time: string | null } | null;
  schools: Opt[]; buses: Opt[]; drivers: Opt[]; monitors: Opt[];
  lockDirection?: boolean;
}) {
  const tx = await officeTx();
  const dir = route?.direction ?? "round";
  return (
    <form action={saveRoute} style={{ display: "grid", gap: 16 }}>
      {route && <input type="hidden" name="id" value={route.id} />}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(190px,1fr))", gap: 12 }}>
        <label className="bt-field"><span>{tx("Nombre de la ruta *", "Route name *")}</span><input className="bt-input" name="name" required defaultValue={route?.name ?? ""} placeholder={tx("Ruta A, norte", "Route A, north")} /></label>
        <label className="bt-field">
          <span>{tx("Colegio *", "School *")}</span>
          <select className="bt-input" name="school_id" required defaultValue={route?.school_id ?? schools[0]?.id ?? ""}>
            {schools.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </label>
      </div>

      <div className="bt-field">
        <span>{tx("¿Qué viajes hace?", "Which trips does it make?")}</span>
        {lockDirection ? (
          <div className="bt-muted" style={{ fontWeight: 500, fontSize: 13.5 }}>
            {DIRECTION_LABEL(tx)[dir]} <small>{tx("(no se cambia mientras tenga estudiantes)", "(can't change while it has students)")}</small>
            <input type="hidden" name="direction" value={dir} />
          </div>
        ) : (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(170px,1fr))", gap: 8 }}>
            {([
              ["round", tx("Ida y regreso", "Both ways"), tx("En la mañana al colegio, en la tarde a casa", "To school in the morning, home in the afternoon")],
              ["to_school", tx("Solo ida", "To school only"), tx("Solo en la mañana", "Mornings only")],
              ["from_school", tx("Solo regreso", "Going home only"), tx("Solo en la tarde", "Afternoons only")],
            ] as const).map(([v, l, h]) => (
              <label key={v} className="bt-radio-card">
                <input type="radio" name="direction" value={v} defaultChecked={dir === v} />
                <span><span style={{ display: "block", fontWeight: 650, fontSize: 14 }}>{l}</span><span className="bt-muted" style={{ fontSize: 12.5 }}>{h}</span></span>
              </label>
            ))}
          </div>
        )}
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1.4fr) repeat(2, minmax(120px, .6fr))", gap: 12, alignItems: "end" }} className="bt-sched">
        <div className="bt-field">
          <span>{tx("Días", "Days")}</span>
          <DayPicker value={schedule?.days_of_week ?? [1, 2, 3, 4, 5]} />
        </div>
        <label className="bt-field"><span>{tx("Salida en la mañana", "Morning departure")}</span><input className="bt-input mono" type="time" name="am_time" defaultValue={schedule?.am_departure_time?.slice(0, 5) ?? "06:30"} /></label>
        <label className="bt-field"><span>{tx("Salida del colegio", "Departure from school")}</span><input className="bt-input mono" type="time" name="pm_time" defaultValue={schedule?.pm_departure_time?.slice(0, 5) ?? "13:30"} /></label>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(170px,1fr))", gap: 12 }}>
        {([["bus_id", "Bus", buses, route?.default_bus_id], ["driver_id", tx("Conductor", "Driver"), drivers, route?.default_driver_id], ["monitor_id", tx("Acompañante", "Companion"), monitors, route?.default_monitor_id]] as const).map(([name, label, opts, val]) => (
          <label key={name} className="bt-field">
            <span>{label}</span>
            <select className="bt-input" name={name} defaultValue={val ?? ""}>
              <option value="">{tx("Ninguno", "None")}</option>
              {opts.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
            </select>
          </label>
        ))}
      </div>

      <label style={{ display: "flex", gap: 10, alignItems: "flex-start", cursor: "pointer" }}>
        <input type="checkbox" name="is_academy" defaultChecked={route?.is_academy ?? false} style={{ marginTop: 2 }} />
        <span>
          <span style={{ display: "block", fontWeight: 600, fontSize: 14 }}>{tx("Ruta de academia", "After-school route")}</span>
          <span className="bt-muted" style={{ fontSize: 12.5 }}>{tx("Para actividades de la tarde, con su propio horario, aparte de las rutas normales.", "For afternoon activities, with their own schedule, apart from the regular routes.")}</span>
        </span>
      </label>

      <div><SubmitButton icon="check" pending={tx("Guardando…", "Saving…")} done={tx("Guardado", "Saved")}>{route ? tx("Guardar", "Save") : tx("Crear ruta", "Create route")}</SubmitButton></div>
    </form>
  );
}
