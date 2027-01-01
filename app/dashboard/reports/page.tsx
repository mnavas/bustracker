import { officeTx } from "@/lib/lang";
import Link from "next/link";
import { Icon } from "@/components/brand";
import { LEG_LABEL } from "@/lib/format";
import { confirmedShare, ON_TIME_MIN, type Outcome } from "@/lib/reports";
import { reportData } from "@/lib/report-data";

export const dynamic = "force-dynamic";

export default async function ReportsPage({ searchParams }: { searchParams: Promise<{ from?: string; to?: string; route?: string }> }) {
  const tx = await officeTx();
  const d = await reportData(await searchParams);
  const sum: Record<Outcome, number> = { confirmed: 0, gps: 0, open: 0, missed: 0, absent: 0, waiting: 0 };
  for (const r of d.rows) for (const k of Object.keys(sum) as Outcome[]) sum[k] += r.tally[k];
  const timed = d.rows.filter((r) => r.late !== null), onTime = timed.filter((r) => r.late! <= ON_TIME_MIN).length;
  const share = confirmedShare(sum);
  const at = (iso: string | null) => (iso ? new Date(iso).toLocaleTimeString(tx("es-EC", "en-US"), { timeZone: d.tz, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }) : "—");
  const q = new URLSearchParams({ from: d.from, to: d.to, ...(d.route ? { route: d.route } : {}) }).toString();

  return (
    <section>
      <div className="bt-page-head bt-in">
        <div><h1 className="bt-h1">{tx("Reportes", "Reports")}</h1><p>{tx("Cada recorrido y cada estudiante: a qué hora, y quién lo vio subir y bajar.", "Every run and every student: at what time, and who saw them get on and off.")}</p></div>
        <a className="bt-btn-ghost" href={`/dashboard/reports/csv?${q}`}><Icon name="down" size={16} />{tx(" Descargar para Excel", " Download for Excel")}</a>
      </div>
      <form className="bt-card bt-card-pad bt-in bt-in-1" style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "end", marginBottom: 16 }}>
        <label className="bt-field"><span>{tx("Desde", "From")}</span><input className="bt-input mono" type="date" name="from" defaultValue={d.from} /></label>
        <label className="bt-field"><span>{tx("Hasta", "To")}</span><input className="bt-input mono" type="date" name="to" defaultValue={d.to} /></label>
        <label className="bt-field" style={{ minWidth: 200 }}><span>{tx("Ruta", "Route")}</span><select className="bt-input" name="route" defaultValue={d.route}><option value="">{tx("Todas", "All")}</option>{d.routes.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select></label>
        <button className="bt-btn">{tx("Ver", "Show")}</button>
      </form>
      <div className="bt-stats bt-in bt-in-2" style={{ marginBottom: 16 }}>
        {[
          [tx("Recorridos", "Runs"), String(d.rows.length), tx(`${d.rows.filter((r) => r.auto_closed).length} que nadie terminó`, `${d.rows.filter((r) => r.auto_closed).length} that nobody ended`)],
          [tx("Salidas a tiempo", "Left on time"), timed.length ? `${Math.round((onTime / timed.length) * 100)} %` : "—", timed.length ? tx(`${onTime} de ${timed.length}, hasta ${ON_TIME_MIN} min tarde`, `${onTime} of ${timed.length}, up to ${ON_TIME_MIN} min late`) : tx("sin horario para comparar", "no schedule to compare with")],
          [tx("Vistos por una persona", "Seen by a person"), share === null ? "—" : `${share} %`, tx(`${sum.gps} solo según el GPS`, `${sum.gps} by GPS only`)],
          [tx("Sin confirmar", "Not confirmed"), String(sum.open), sum.open ? tx("revisa cada caso abajo", "check each case below") : tx("ningún estudiante quedó en duda", "no student left in doubt")],
        ].map(([l, v, s]) => (
          <div key={l} className="bt-card bt-card-pad"><span style={{ fontSize: 13.5, fontWeight: 650 }}>{l}</span><div className="bt-num bt-display" style={{ fontSize: 34, margin: "8px 0 6px", lineHeight: 1 }}>{v}</div><div className="bt-muted" style={{ fontSize: 12.5 }}>{s}</div></div>
        ))}
      </div>
      <div className="bt-card bt-in bt-in-3" style={{ overflowX: "auto" }}>
        {d.rows.length === 0 ? <div className="bt-muted" style={{ padding: 30, textAlign: "center" }}>{tx("No hubo recorridos en estas fechas.", "There were no runs on these dates.")}</div> : (
          <table className="bt-table">
            <thead><tr><th>{tx("Día", "Day")}</th><th>{tx("Ruta", "Route")}</th><th>{tx("Salida", "Departure")}</th><th>Bus</th><th>{tx("Confirmados", "Confirmed")}</th><th>{tx("Solo GPS", "GPS only")}</th><th>{tx("Sin confirmar", "Not confirmed")}</th><th>{tx("No viajaron", "Didn't ride")}</th><th></th></tr></thead>
            <tbody>{d.rows.map((r) => (
              <tr key={r.id}>
                <td className="mono">{r.date}</td>
                <td><strong>{r.route}</strong><br /><span className="bt-muted">{LEG_LABEL(tx)[r.leg]}</span></td>
                <td className="mono">{at(r.started_at)}{r.late !== null && r.late > ON_TIME_MIN && <><br /><span className="bt-chip stop">{r.late}{tx(" min tarde", " min late")}</span></>}</td>
                <td>{r.plate ?? "—"}<br /><span className="bt-muted">{r.driver ?? ""}</span></td>
                <td>{r.tally.confirmed}</td><td>{r.tally.gps || ""}</td>
                <td>{r.tally.open ? <span className="bt-chip stop">{r.tally.open}</span> : ""}</td>
                <td>{r.tally.missed + r.tally.absent || ""}</td>
                <td><Link href={`/dashboard/reports/${r.id}`} className="bt-btn-ghost">{tx("Registro", "Record")}</Link></td>
              </tr>))}</tbody>
          </table>
        )}
      </div>
    </section>
  );
}
