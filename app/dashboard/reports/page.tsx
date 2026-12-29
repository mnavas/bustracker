import Link from "next/link";
import { Icon } from "@/components/brand";
import { LEG_LABEL } from "@/lib/format";
import { confirmedShare, ON_TIME_MIN, type Outcome } from "@/lib/reports";
import { reportData } from "@/lib/report-data";

export const dynamic = "force-dynamic";

export default async function ReportsPage({ searchParams }: { searchParams: Promise<{ from?: string; to?: string; route?: string }> }) {
  const d = await reportData(await searchParams);
  const sum: Record<Outcome, number> = { confirmed: 0, gps: 0, open: 0, missed: 0, absent: 0, waiting: 0 };
  for (const r of d.rows) for (const k of Object.keys(sum) as Outcome[]) sum[k] += r.tally[k];
  const timed = d.rows.filter((r) => r.late !== null), onTime = timed.filter((r) => r.late! <= ON_TIME_MIN).length;
  const share = confirmedShare(sum);
  const at = (iso: string | null) => (iso ? new Date(iso).toLocaleTimeString("es-EC", { timeZone: d.tz, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }) : "—");
  const q = new URLSearchParams({ from: d.from, to: d.to, ...(d.route ? { route: d.route } : {}) }).toString();

  return (
    <section>
      <div className="bt-page-head bt-in">
        <div><h1 className="bt-h1">Reportes</h1><p>Cada recorrido y cada niño: a qué hora, y quién lo vio subir y bajar.</p></div>
        <a className="bt-btn-ghost" href={`/dashboard/reports/csv?${q}`}><Icon name="down" size={16} /> Descargar para Excel</a>
      </div>
      <form className="bt-card bt-card-pad bt-in bt-in-1" style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "end", marginBottom: 16 }}>
        <label className="bt-field"><span>Desde</span><input className="bt-input mono" type="date" name="from" defaultValue={d.from} /></label>
        <label className="bt-field"><span>Hasta</span><input className="bt-input mono" type="date" name="to" defaultValue={d.to} /></label>
        <label className="bt-field" style={{ minWidth: 200 }}><span>Ruta</span><select className="bt-input" name="route" defaultValue={d.route}><option value="">Todas</option>{d.routes.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select></label>
        <button className="bt-btn">Ver</button>
      </form>
      <div className="bt-stats bt-in bt-in-2" style={{ marginBottom: 16 }}>
        {[
          ["Recorridos", String(d.rows.length), `${d.rows.filter((r) => r.auto_closed).length} que nadie terminó`],
          ["Salidas a tiempo", timed.length ? `${Math.round((onTime / timed.length) * 100)} %` : "—", timed.length ? `${onTime} de ${timed.length}, hasta ${ON_TIME_MIN} min tarde` : "sin horario para comparar"],
          ["Vistos por una persona", share === null ? "—" : `${share} %`, `${sum.gps} solo según el GPS`],
          ["Sin confirmar", String(sum.open), sum.open ? "revisa cada caso abajo" : "ningún niño quedó en duda"],
        ].map(([l, v, s]) => (
          <div key={l} className="bt-card bt-card-pad"><span style={{ fontSize: 13.5, fontWeight: 650 }}>{l}</span><div className="bt-num bt-display" style={{ fontSize: 34, margin: "8px 0 6px", lineHeight: 1 }}>{v}</div><div className="bt-muted" style={{ fontSize: 12.5 }}>{s}</div></div>
        ))}
      </div>
      <div className="bt-card bt-in bt-in-3" style={{ overflowX: "auto" }}>
        {d.rows.length === 0 ? <div className="bt-muted" style={{ padding: 30, textAlign: "center" }}>No hubo recorridos en estas fechas.</div> : (
          <table className="bt-table">
            <thead><tr><th>Día</th><th>Ruta</th><th>Salida</th><th>Bus</th><th>Confirmados</th><th>Solo GPS</th><th>Sin confirmar</th><th>No viajaron</th><th></th></tr></thead>
            <tbody>{d.rows.map((r) => (
              <tr key={r.id}>
                <td className="mono">{r.date}</td>
                <td><strong>{r.route}</strong><br /><span className="bt-muted">{LEG_LABEL[r.leg]}</span></td>
                <td className="mono">{at(r.started_at)}{r.late !== null && r.late > ON_TIME_MIN && <><br /><span className="bt-chip stop">{r.late} min tarde</span></>}</td>
                <td>{r.plate ?? "—"}<br /><span className="bt-muted">{r.driver ?? ""}</span></td>
                <td>{r.tally.confirmed}</td><td>{r.tally.gps || ""}</td>
                <td>{r.tally.open ? <span className="bt-chip stop">{r.tally.open}</span> : ""}</td>
                <td>{r.tally.missed + r.tally.absent || ""}</td>
                <td><Link href={`/dashboard/reports/${r.id}`} className="bt-btn-ghost">Registro</Link></td>
              </tr>))}</tbody>
          </table>
        )}
      </div>
    </section>
  );
}
