/* A notice from the bus: kept for the office, told to the families still on this run. */
import { getTx } from "@/lib/lang";
import type { Tx } from "@/lib/i18n";
import { alert } from "@/lib/app/notify";
import { db, wkt } from "@/lib/app/core";

const TEXT = (tx: Tx): Record<string, string> => ({
  breakdown: tx("El bus tuvo una avería", "The bus broke down"), accident: tx("El bus tuvo un percance", "The bus had an accident"), traffic_delay: tx("El bus va con retraso por tráfico", "The bus is late because of traffic"),
  road_closure: tx("El bus toma otro camino por un cierre de vía", "The bus is taking another way: a road is closed"), medical: tx("Hubo una situación médica en el bus", "There was a medical situation on the bus"), other: tx("Aviso del bus", "Notice from the bus"),
});

export async function reportIncident(runId: string, driverId: string | null, rawKind: string, rawNote: unknown, at: { lat: number; lng: number } | null) {
  const tx = await getTx();
  const kind = rawKind in TEXT(tx) ? rawKind : "other";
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
    text: (_, tx) => ({ title: TEXT(tx)[kind], body: kind === "medical"
      // One child's health is not news for the other families: the note stays with the office
      ? tx("La empresa está al tanto. Si se trata de tu hijo o hija, te llamará.", "The company knows. If it's about your child, they'll call you.")
      : note ? tx(`Nota del bus: ${note}`, `Note from the bus: ${note}`) : tx("La empresa está al tanto. Te avisamos de cualquier cambio.", "The company knows. We'll tell you about any change.") }),
  });
}
