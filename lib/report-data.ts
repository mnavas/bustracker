/* Reads the runs of a period for the reports page and its CSV. */
import { officeTx } from "@/lib/lang";
import { createAdminClient } from "@/lib/supabase/admin";
import { todayIn } from "@/lib/format";
import { addDays, day, lateBy, tally, type Leg, type StopRow } from "@/lib/reports";

export type Child = StopRow & { student_id: string; seq: number; name: string; grade: string | null };
export async function reportData(q: { from?: string; to?: string; route?: string }) {
  const supa = createAdminClient();
  const { data: c } = await supa.from("company").select("name, timezone").limit(1).maybeSingle();
  const tz = c?.timezone || "America/Guayaquil", today = todayIn(tz).date;
  const to = day(q.to) ?? today;
  let from = day(q.from) ?? addDays(to, -6);
  if (from > to) from = to;
  if (from < addDays(to, -92)) from = addDays(to, -92);
  const { data: routes } = await supa.from("route").select("id, name, school:school_id(name)").order("name");
  const route = (routes ?? []).some((r) => r.id === q.route) ? q.route! : "";
  const { data: scheds } = await supa.from("route_schedule").select("route_id, am_departure_time, pm_departure_time");
  // The API hands back at most 1,000 rows at a time: ask until there are no more.
  const runs = await all((a, b) => {
    let r = supa.from("run").select("id, route_id, leg, status, service_date, started_at, ended_at, auto_closed, bus:bus_id(plate), driver:driver_id(name)").gte("service_date", from).lte("service_date", to);
    if (route) r = r.eq("route_id", route);
    return r.order("service_date", { ascending: false }).order("started_at", { ascending: false }).order("id").range(a, b);
  });
  const stops: Record<string, unknown>[] = [];
  for (let i = 0; i < runs.length; i += 60) {
    const ids = runs.slice(i, i + 60).map((r) => r.id as string);
    stops.push(...await all((a, b) => supa.from("run_stop").select("id, run_id, student_id, seq, status, marked_by, boarded_at, dropped_at, student:student_id(name, grade)").in("run_id", ids).order("run_id").order("seq").order("id").range(a, b)));
  }
  const byRun = new Map<string, Child[]>();
  for (const s of stops) {
    const st = s.student as { name: string; grade: string | null } | null;
    const l = byRun.get(s.run_id as string) ?? [];
    l.push({ ...(s as unknown as Child), name: st?.name ?? "", grade: st?.grade ?? null });
    byRun.set(s.run_id as string, l);
  }
  const rows = runs.map((r) => {
    const rt = (routes ?? []).find((x) => x.id === r.route_id), sc = (scheds ?? []).find((x) => x.route_id === r.route_id);
    const leg = r.leg as Leg, planned = (leg === "to_school" ? sc?.am_departure_time : sc?.pm_departure_time)?.slice(0, 5) ?? null;
    const children = byRun.get(r.id as string) ?? [];
    return {
      id: r.id as string, date: r.service_date as string, leg, status: r.status as string, started_at: r.started_at as string | null, ended_at: r.ended_at as string | null, auto_closed: !!r.auto_closed,
      route: rt?.name ?? "", school: (rt?.school as unknown as { name: string } | null)?.name ?? "", plate: (r.bus as { plate: string } | null)?.plate ?? null, driver: (r.driver as { name: string } | null)?.name ?? null,
      planned, late: lateBy(r.started_at as string | null, planned, tz), children, tally: tally(leg, r.status as string, children),
    };
  });
  return { company: c?.name ?? "", tz, from, to, route, routes: (routes ?? []).map((r) => ({ id: r.id, name: r.name })), rows };
}

type Page = PromiseLike<{ data: unknown[] | null; error: { message: string } | null }>;
async function all(page: (from: number, to: number) => Page): Promise<Record<string, unknown>[]> {
  const tx = await officeTx();
  const out: Record<string, unknown>[] = [];
  for (let i = 0; ; i += 1000) {
    const { data, error } = await page(i, i + 999);
    if (error) throw new Error(tx(`No se pudo leer el reporte: ${error.message}`, `The report couldn't be read: ${error.message}`));
    out.push(...(data as Record<string, unknown>[] ?? []));
    if ((data ?? []).length < 1000) return out;
  }
}
