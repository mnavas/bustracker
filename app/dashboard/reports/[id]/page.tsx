import { officeTx } from "@/lib/lang";
import Link from "next/link";
import { notFound } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { PrintButton } from "@/components/forms";
import TrailMap from "@/components/maps/TrailMap";
import { LEG_LABEL } from "@/lib/format";
import { MARKED, OUTCOME, outcome, type Leg } from "@/lib/reports";

export const dynamic = "force-dynamic";

/** The record of one run, to print or save as PDF for the school. */
export default async function RunRecord({ params }: { params: Promise<{ id: string }> }) {
  const tx = await officeTx();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const supa = createAdminClient();
  const { data: r } = await supa.from("run").select("id, leg, status, service_date, started_at, ended_at, auto_closed, bus:bus_id(plate), driver:driver_id(name, phone), route:route_id(name, monitor:default_monitor_id(name), school:school_id(name))").eq("id", id).maybeSingle();
  if (!r) notFound();
  const [{ data: c }, { data: stops }, { data: incidents }, { data: trail }] = await Promise.all([
    supa.from("company").select("name, contact, timezone, trail_retention_days").limit(1).maybeSingle(),
    supa.from("run_stop").select("student_id, seq, status, marked_by, boarded_at, dropped_at, student:student_id(name, grade)").eq("run_id", id).order("seq"),
    supa.from("incident").select("id, kind, note, created_at, resolved_at").eq("run_id", id).order("created_at"),
    supa.rpc("run_trail", { p_run: id }),
  ]);
  const tz = c?.timezone || "America/Guayaquil", leg = r.leg as Leg;
  const at = (iso: string | null) => (iso ? new Date(iso).toLocaleTimeString(tx("es-EC", "en-US"), { timeZone: tz, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }) : "—");
  const route = r.route as unknown as { name: string; monitor: { name: string } | null; school: { name: string } | null } | null;
  const driver = r.driver as unknown as { name: string } | null, bus = r.bus as unknown as { plate: string } | null;
  const pts = (trail ?? []) as { lat: number; lng: number }[];
  const KIND: Record<string, string> = { breakdown: tx("Avería", "Breakdown"), accident: tx("Percance", "Accident"), traffic_delay: tx("Tráfico", "Traffic"), road_closure: tx("Vía cerrada", "Road closed"), medical: tx("Situación médica", "Medical situation"), other: tx("Novedad", "Notice") };

  return (
    <section>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }} className="bt-no-print">
        <Link href="/dashboard/reports" className="bt-muted" style={{ fontSize: 13, textDecoration: "none" }}>{tx("← Reportes", "← Reports")}</Link>
        <PrintButton label={tx("Imprimir o guardar en PDF", "Print or save as PDF")} />
      </div>
      <div className="bt-print bt-card bt-card-pad">
        <div className="bt-eyebrow">{c?.name}</div>
        <h1 className="bt-h1" style={{ margin: "6px 0 4px" }}>{tx("Registro del recorrido", "Run record")}</h1>
        <p style={{ margin: 0, fontSize: 15 }}><strong>{route?.name}</strong> · {LEG_LABEL(tx)[leg]} · {route?.school?.name} · {new Date(`${r.service_date}T12:00:00Z`).toLocaleDateString(tx("es-EC", "en-US"), { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })}</p>
        <div style={{ display: "flex", gap: "6px 26px", flexWrap: "wrap", margin: "14px 0 18px", fontSize: 14 }}>
          {[["Bus", bus?.plate], [tx("Conductor", "Driver"), driver?.name], [tx("Acompañante de la ruta", "Route companion"), route?.monitor?.name], [tx("Salió", "Left"), at(r.started_at)], [tx("Terminó", "Ended"), r.auto_closed ? tx(`${at(r.ended_at)} (lo cerró el sistema)`, `${at(r.ended_at)} (closed by the system)`) : at(r.ended_at)]].map(([k, v]) => <span key={k as string}><span className="bt-muted">{k}: </span><strong>{v ?? "—"}</strong></span>)}
        </div>
        <div style={{ overflowX: "auto" }}><table className="bt-table">
          <thead><tr><th>#</th><th>{tx("Estudiante", "Student")}</th><th>{tx("Grado", "Grade")}</th><th>{tx("Subió", "Got on")}</th>{leg === "from_school" && <th>{tx("Bajó en casa", "Got off at home")}</th>}<th>{tx("Resultado", "Result")}</th><th>{tx("Lo marcó", "Marked by")}</th></tr></thead>
          <tbody>{(stops ?? []).map((s) => {
            const st = s.student as unknown as { name: string; grade: string | null } | null, o = OUTCOME(tx)[outcome(leg, r.status, s)];
            return <tr key={s.student_id}><td>{s.seq}</td><td><strong>{st?.name}</strong></td><td>{st?.grade}</td><td className="mono">{at(s.boarded_at)}</td>{leg === "from_school" && <td className="mono">{at(s.dropped_at)}</td>}<td><span className={`bt-chip ${o.tone}`}>{o.label}</span></td><td>{s.marked_by ? MARKED(tx)[s.marked_by] : "—"}</td></tr>;
          })}</tbody></table></div>
        <p className="bt-muted" style={{ fontSize: 12.5, margin: "12px 0 0", lineHeight: 1.5 }}>{tx("“Confirmado” significa que lo marcó una persona. “Solo GPS” significa que el bus paró en la casa, pero nadie confirmó que el estudiante subió o bajó.", "“Confirmed” means a person marked it. “GPS only” means the bus stopped at the home, but nobody confirmed the student got on or off.")}</p>
        {(incidents ?? []).length > 0 && <><h2 className="bt-h2" style={{ marginTop: 22 }}>{tx("Novedades", "Notices")}</h2><ul style={{ paddingLeft: 18, fontSize: 14, lineHeight: 1.6 }}>{incidents!.map((i) => <li key={i.id}><span className="mono">{at(i.created_at)}</span> · <strong>{KIND[i.kind] ?? tx("Novedad", "Notice")}</strong>{i.note ? `: ${i.note}` : ""}{i.resolved_at ? tx(` (resuelto ${at(i.resolved_at)})`, ` (settled ${at(i.resolved_at)})`) : ""}</li>)}</ul></>}
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 40, marginTop: 54, fontSize: 13 }} className="bt-sign"><div>{tx("Conductor", "Driver")}</div><div>{tx("Acompañante", "Companion")}</div></div>
      </div>
      <div className="bt-card bt-card-pad bt-no-print" style={{ marginTop: 16 }}>
        <h2 className="bt-h2" style={{ marginBottom: 10 }}>{tx("Por dónde fue", "Where it went")}</h2>
        {pts.length > 1 ? <TrailMap points={pts} /> : <p className="bt-muted" style={{ fontSize: 14, margin: 0 }}>{tx("No hay trayecto guardado. Solo lo envía la app del conductor. Los trayectos se borran a los ", "No trail saved. Only the driver's app sends it. Trails are deleted after ")}{c?.trail_retention_days ?? 30}{tx(" días; la lista de arriba se conserva.", " days; the list above is kept.")}</p>}
      </div>
    </section>
  );
}
