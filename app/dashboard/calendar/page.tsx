import { officeTx } from "@/lib/lang";
import type { Tx } from "@/lib/i18n";
import { createAdminClient } from "@/lib/supabase/admin";
import { addNoService, removeNoService } from "@/lib/actions";
import { Icon } from "@/components/brand";
import { SubmitButton } from "@/components/forms";
import { todayIn } from "@/lib/format";
import { addDays } from "@/lib/reports";

export const dynamic = "force-dynamic";

const long = (tx: Tx, d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString(tx("es-EC", "en-US"), { weekday: "short", day: "numeric", month: "long", timeZone: "UTC" });

export default async function CalendarPage() {
  const tx = await officeTx();
  const supa = createAdminClient();
  const [{ data: c }, { data: schools }] = await Promise.all([
    supa.from("company").select("timezone").limit(1).maybeSingle(),
    supa.from("school").select("id, name").order("name"),
  ]);
  const today = todayIn(c?.timezone || "America/Guayaquil").date;
  const { data: days } = await supa.from("school_calendar").select("id, school_id, service_date, reason").eq("is_service", false).gte("service_date", today).order("service_date");
  const name = new Map((schools ?? []).map((s) => [s.id, s.name]));

  // Days in a row with the same reason read as one holiday
  const blocks: { ids: string[]; from: string; to: string; school: string | null; reason: string | null }[] = [];
  for (const d of days ?? []) {
    const b = blocks.find((x) => x.school === d.school_id && x.reason === d.reason && addDays(x.to, 1) === d.service_date);
    if (b) { b.to = d.service_date; b.ids.push(d.id); } else blocks.push({ ids: [d.id], from: d.service_date, to: d.service_date, school: d.school_id, reason: d.reason });
  }

  return (
    <section>
      <div className="bt-page-head bt-in">
        <div>
          <h1 className="bt-h1">{tx("Días sin bus", "Days without buses")}</h1>
          <p>{tx("Feriados, vacaciones, suspensión de clases. Ese día los recorridos no salen en los teléfonos y las familias ven el motivo.", "Holidays, vacations, cancelled classes. On that day the runs don't show on the phones, and families see the reason.")}</p>
        </div>
      </div>
      <form action={addNoService} className="bt-card bt-card-pad bt-in bt-in-1" style={{ display: "grid", gap: 14, marginBottom: 16 }}>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(170px,1fr))", gap: 12 }}>
          <label className="bt-field"><span>{tx("Desde *", "From *")}</span><input className="bt-input mono" type="date" name="from" required min={today} defaultValue={today} /></label>
          <label className="bt-field"><span>{tx("Hasta ", "To ")}<small>{tx("(vacío: un solo día)", "(empty: a single day)")}</small></span><input className="bt-input mono" type="date" name="to" min={today} /></label>
          <label className="bt-field"><span>{tx("Colegio", "School")}</span>
            <select className="bt-input" name="school_id" defaultValue=""><option value="">{tx("Todos", "All")}</option>{(schools ?? []).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
          </label>
          <label className="bt-field"><span>{tx("Motivo ", "Reason ")}<small>{tx("(lo ven las familias)", "(families see it)")}</small></span><input className="bt-input" name="reason" maxLength={80} placeholder={tx("Feriado de Carnaval", "Carnival holiday")} /></label>
        </div>
        <div><SubmitButton icon="plus" pending={tx("Guardando…", "Saving…")} done={tx("Guardado", "Saved")}>{tx("Agregar", "Add")}</SubmitButton></div>
      </form>
      {blocks.length === 0 ? (
        <div className="bt-card bt-card-pad bt-in bt-in-2 bt-muted" style={{ textAlign: "center", padding: "30px 22px" }}>{tx("No hay días marcados: los recorridos siguen el horario de cada ruta.", "No days marked: runs follow each route's schedule.")}</div>
      ) : (
        <div className="bt-card bt-in bt-in-2" style={{ overflow: "hidden" }}><div className="bt-list">
          {blocks.map((b) => (
            <div key={b.ids[0]} className="bt-row" style={{ gridTemplateColumns: "auto minmax(0,1fr) auto" }}>
              <span className="bt-tile yellow"><Icon name="calendar" size={18} /></span>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 650 }}>{b.reason ?? tx("Sin servicio", "No service")}</div>
                <div className="bt-muted" style={{ fontSize: 13 }}>{long(tx, b.from)}{b.to !== b.from ? tx(` a ${long(tx, b.to)} (${b.ids.length} días)`, ` to ${long(tx, b.to)} (${b.ids.length} days)`) : ""} · {b.school ? name.get(b.school) : tx("Todos los colegios", "All schools")}</div>
              </div>
              <form action={removeNoService}>{b.ids.map((i) => <input key={i} type="hidden" name="id" value={i} />)}<SubmitButton ghost className="danger" pending="…" done="">{tx("Quitar", "Remove")}</SubmitButton></form>
            </div>
          ))}
        </div></div>
      )}
    </section>
  );
}
