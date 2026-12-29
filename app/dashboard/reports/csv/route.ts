import { getAdmin } from "@/lib/auth";
import { LEG_LABEL } from "@/lib/format";
import { csv, MARKED, OUTCOME, outcome } from "@/lib/reports";
import { reportData } from "@/lib/report-data";

export const dynamic = "force-dynamic";

/** One line per child and run. The layout's check doesn't cover route handlers: ask here. */
export async function GET(req: Request) {
  if (!(await getAdmin())) return new Response("Entra con tu cuenta.", { status: 401 });
  const q = new URL(req.url).searchParams;
  const d = await reportData({ from: q.get("from") ?? undefined, to: q.get("to") ?? undefined, route: q.get("route") ?? undefined });
  const at = (iso: string | null) => (iso ? new Date(iso).toLocaleTimeString("es-EC", { timeZone: d.tz, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }) : "");
  const rows: unknown[][] = [["Fecha", "Colegio", "Ruta", "Viaje", "Bus", "Conductor", "Hora prevista", "Salió", "Terminó", "Niño", "Grado", "Subió", "Bajó en casa", "Resultado", "Lo marcó"]];
  for (const r of [...d.rows].reverse()) for (const s of r.children) {
    rows.push([r.date, r.school, r.route, LEG_LABEL[r.leg], r.plate, r.driver, r.planned, at(r.started_at), at(r.ended_at), s.name, s.grade, at(s.boarded_at), at(s.dropped_at), OUTCOME[outcome(r.leg, r.status, s)].label, s.marked_by ? MARKED[s.marked_by] : ""]);
  }
  return new Response(csv(rows), { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="recorridos_${d.from}_${d.to}.csv"`, "Cache-Control": "no-store" } });
}
