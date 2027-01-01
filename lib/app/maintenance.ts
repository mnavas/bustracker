/* What nobody has to remember: started by instrumentation.ts, every 10 minutes.
     - deletes bus trails older than Settings → Privacidad says
     - closes runs nobody ended, and tells the office which children were left open */

import { company, db, localNow } from "@/lib/app/core";
import { makeTx } from "@/lib/i18n";
import { companyLang } from "@/lib/lang";

export async function purgeTrails(now = Date.now()) {
  const c = await company() as unknown as { trail_retention_days?: number };
  const days = Math.max(1, c.trail_retention_days ?? 30);
  const cut = new Date(now - days * 86400_000).toISOString();
  const supa = db();
  await supa.from("route_point").delete().lt("at", cut);
  // Where a bus last was, and where each child got on or off, are positions too
  await supa.from("bus_position").delete().lt("updated_at", cut);
  await supa.from("geofence_event").delete().lt("at", cut);
}

/** Yesterday's open runs, and today's with 6 hours on and no signal for 2. */
export async function closeForgotten(now = Date.now()) {
  const supa = db();
  const c = await company();
  const tx = makeTx((await companyLang()) ?? "es");
  const { data: open } = await supa.from("run").select("id, bus_id, service_date, started_at, driver_id, created_at").in("status", ["boarding", "active"]);
  for (const r of open ?? []) {
    const started = new Date(r.started_at ?? r.created_at).getTime();
    if (r.service_date >= localNow(c.timezone).date) {
      if (now - started < 6 * 3600_000) continue;
      const { data: last } = await supa.from("route_point").select("at").eq("run_id", r.id).order("at", { ascending: false }).limit(1).maybeSingle();
      if (last && now - new Date(last.at).getTime() < 2 * 3600_000) continue;
    } else if (now - started < 6 * 3600_000) continue;   // a trip past midnight is still a trip
    const { data: took } = await supa.from("run").update({ status: "completed", ended_at: new Date(now).toISOString(), auto_closed: true }).eq("id", r.id).in("status", ["boarding", "active"]).select("id");
    if (!took?.length) continue;
    if (r.bus_id) await supa.from("bus_position").update({ on_run: false }).eq("bus_id", r.bus_id).eq("run_id", r.id);
    const { data: stops } = await supa.from("run_stop").select("status, student:student_id(name)").eq("run_id", r.id).in("status", ["pending", "approaching", "onboard"]);
    const names = (stops ?? []).map((s) => (s.student as unknown as { name: string } | null)?.name).filter(Boolean).join(", ");
    // Hours later an alert to the families would only scare them; the office decides whom to call.
    await supa.from("incident").insert({
      run_id: r.id, driver_id: r.driver_id, kind: "other",
      note: tx(`Nadie terminó este recorrido; el sistema lo cerró.${names ? ` Quedaron sin confirmar: ${names}. Llama a las familias.` : ""}`,
        `Nobody ended this run; the system closed it.${names ? ` Left unconfirmed: ${names}. Call the families.` : ""}`),
    });
  }
}

let started = false;
export function startMaintenance() {
  if (started) return;
  started = true;
  const tick = () => { purgeTrails().catch((e) => console.error("purge:", e.message)); closeForgotten().catch((e) => console.error("close runs:", e.message)); };
  setTimeout(tick, 20_000).unref?.();
  setInterval(tick, 10 * 60_000).unref?.();
}
