"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { importRoster, type ImportResult } from "@/lib/actions";
import { blocked, COLUMNS, parseRoster } from "@/lib/roster";
import { Icon } from "@/components/brand";

const EXAMPLE = "Estudiante\tGrado\tDirección\tCoordenadas\tRepresentante\tTeléfono\tCorreo";

export default function ImportRoster({ schools }: { schools: { id: string; name: string }[] }) {
  const [text, setText] = useState("");
  const [school, setSchool] = useState(schools.length === 1 ? schools[0].id : "");
  const [busy, setBusy] = useState(false);
  const [r, setR] = useState<ImportResult | null>(null);
  const { rows, error } = useMemo(() => (text.trim() ? parseRoster(text) : { rows: [], error: null }), [text]);
  const good = rows.filter((x) => !blocked(x));

  if (r && !r.error) return (
    <div className="bt-card bt-card-pad bt-in" role="status">
      <h2 className="bt-h2">{r.added === 1 ? "Entró 1 niño" : `Entraron ${r.added} niños`} y {r.guardians} {r.guardians === 1 ? "familiar nuevo" : "familiares nuevos"}</h2>
      {r.noPin > 0 && <p style={{ fontSize: 14.5 }}>A <strong>{r.noPin}</strong> les falta la casa en el mapa: sin ella no hay aviso de “el bus está cerca”. <Link href="/dashboard/students?filter=incomplete">Completar ahora</Link></p>}
      {r.skipped.length > 0 && <><p style={{ fontWeight: 650, marginBottom: 4 }}>No entraron:</p><ul style={{ margin: 0, paddingLeft: 18, fontSize: 14 }}>{r.skipped.map((x) => <li key={x}>{x}</li>)}</ul></>}
      <div style={{ marginTop: 16, display: "flex", gap: 8 }}><Link href="/dashboard/routes" className="bt-btn">Ponerles en una ruta</Link><button className="bt-btn-ghost" onClick={() => { setR(null); setText(""); }}>Importar otra lista</button></div>
    </div>
  );

  return (
    <div className="bt-card bt-card-pad bt-in bt-in-1" style={{ display: "grid", gap: 14 }}>
      <label className="bt-field" style={{ maxWidth: 360 }}><span>Colegio de esta lista *</span>
        <select className="bt-input" value={school} onChange={(e) => setSchool(e.target.value)}><option value="">Elige…</option>{schools.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
      </label>
      <label className="bt-field"><span>La lista</span>
        <textarea className="bt-input mono" rows={8} style={{ fontSize: 13, whiteSpace: "pre", overflowX: "auto" }} value={text} onChange={(e) => { setText(e.target.value); setR(null); }} placeholder={EXAMPLE} />
        <small>Columnas que entiende: {COLUMNS}. Solo “Estudiante” es obligatoria. Coordenadas como las copia Google Maps: -2.1700, -79.9000.</small>
      </label>
      {(error || r?.error) && <div role="alert" style={{ color: "#8f2a2a", background: "var(--stop-soft)", padding: "10px 12px", borderRadius: 10, fontSize: 14 }}>{error ?? r?.error}</div>}
      {rows.length > 0 && (
        <>
          <div style={{ overflowX: "auto", border: "1px solid var(--border)", borderRadius: 12 }}>
            <table className="bt-table"><thead><tr><th>Niño</th><th>Grado</th><th>Casa</th><th>Representante</th><th>Correo</th><th>Revisar</th></tr></thead>
              <tbody>{rows.slice(0, 60).map((x) => (
                <tr key={x.line} style={{ opacity: blocked(x) ? 0.5 : 1 }}>
                  <td><strong>{x.student || "(sin nombre)"}</strong></td><td>{x.grade}</td><td>{x.lat != null ? "En el mapa" : x.address ? "Falta marcarla" : "Falta"}</td><td>{x.guardian}</td><td>{x.email}</td>
                  <td>{x.problems.length ? <span className="bt-chip stop">{x.problems.join(", ")}</span> : <span className="bt-chip go"><Icon name="check" size={12} /> Bien</span>}</td>
                </tr>))}</tbody></table>
          </div>
          {rows.length > 60 && <small className="bt-muted">Se muestran 60 de {rows.length} filas; entran todas.</small>}
          <div><button className="bt-btn" disabled={busy || !school || !good.length} onClick={async () => {
            setBusy(true);
            try { setR(await importRoster(text, school)); } catch { setR({ added: 0, guardians: 0, skipped: [], noPin: 0, error: "No se pudo importar. Mira en Niños cuáles entraron y vuelve a pegar la lista: los que ya están no se repiten." }); }
            setBusy(false);
          }}>{busy ? "Importando…" : school ? `Importar ${good.length} ${good.length === 1 ? "niño" : "niños"}` : "Elige el colegio"}</button></div>
        </>
      )}
    </div>
  );
}
