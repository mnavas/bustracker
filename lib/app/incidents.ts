/* A notice from the bus: kept for the office, told to the families still on this run. */
import { alert } from "@/lib/app/notify";
import { db, wkt } from "@/lib/app/core";

const TEXT: Record<string, string> = {
  breakdown: "El bus tuvo una avería", accident: "El bus tuvo un percance", traffic_delay: "El bus va con retraso por tráfico",
  road_closure: "El bus toma otro camino por un cierre de vía", medical: "Hubo una situación médica en el bus", other: "Aviso del bus",
};

export async function reportIncident(runId: string, driverId: string | null, rawKind: string, rawNote: unknown, at: { lat: number; lng: number } | null) {
  const kind = rawKind in TEXT ? rawKind : "other";
  const note = typeof rawNote === "string" ? rawNote.trim().slice(0, 500) : "";
  // The phone resends when an answer got lost on the way: the same notice counts once
  let same = db().from("incident").select("id").eq("run_id", runId).eq("kind", kind).gt("created_at", new Date(Date.now() - 180_000).toISOString());
  same = note ? same.eq("note", note) : same.is("note", null);
  if ((await same.limit(1)).data?.length) return;
  const { error } = await db().from("incident").insert({ run_id: runId, driver_id: driverId, kind, note: note || null, geog: at ? wkt(at) : null });
  if (error) throw new Error(error.message);
  const { data: kids } = await db().from("run_stop").select("student_id, status").eq("run_id", runId);
  const affected = (kids ?? []).filter((k) => ["pending", "approaching", "onboard"].includes(k.status)).map((k) => k.student_id);
  await alert(kind === "traffic_delay" || kind === "road_closure" ? "run_delayed" : "incident", {
    runId, studentIds: affected,
    text: () => ({ title: TEXT[kind], body: kind === "medical"
      // One child's health is not news for the other families: the note stays with the office
      ? "La empresa está al tanto. Si se trata de tu hijo o hija, te llamará."
      : note ? `Nota del bus: ${note}` : "La empresa está al tanto. Te avisamos de cualquier cambio." }),
  });
}
