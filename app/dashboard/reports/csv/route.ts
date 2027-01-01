import { officeTx } from "@/lib/lang";
import { getAdmin } from "@/lib/auth";
import { LEG_LABEL } from "@/lib/format";
import { csv, MARKED, OUTCOME, outcome } from "@/lib/reports";
import { reportData } from "@/lib/report-data";

export const dynamic = "force-dynamic";

/** One line per child and run. The layout's check doesn't cover route handlers: ask here. */
export async function GET(req: Request) {
  const tx = await officeTx();
  if (!(await getAdmin())) return new Response(tx("Entra con tu cuenta.", "Sign in with your account."), { status: 401 });
  const q = new URL(req.url).searchParams;
  const d = await reportData({ from: q.get("from") ?? undefined, to: q.get("to") ?? undefined, route: q.get("route") ?? undefined });
  const at = (iso: string | null) => (iso ? new Date(iso).toLocaleTimeString(tx("es-EC", "en-US"), { timeZone: d.tz, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }) : "");
  const rows: unknown[][] = [[tx("Fecha", "Date"), tx("Colegio", "School"), tx("Ruta", "Route"), tx("Viaje", "Trip"), "Bus", tx("Conductor", "Driver"), tx("Hora prevista", "Planned time"), tx("Salió", "Left"), tx("Terminó", "Ended"), tx("Estudiante", "Student"), tx("Grado", "Grade"), tx("Subió", "Got on"), tx("Bajó en casa", "Got off at home"), tx("Resultado", "Result"), tx("Lo marcó", "Marked by")]];
  for (const r of [...d.rows].reverse()) for (const s of r.children) {
    rows.push([r.date, r.school, r.route, LEG_LABEL(tx)[r.leg], r.plate, r.driver, r.planned, at(r.started_at), at(r.ended_at), s.name, s.grade, at(s.boarded_at), at(s.dropped_at), OUTCOME(tx)[outcome(r.leg, r.status, s)].label, s.marked_by ? MARKED(tx)[s.marked_by] : ""]);
  }
  return new Response(csv(rows), { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="recorridos_${d.from}_${d.to}.csv"`, "Cache-Control": "no-store" } });
}
