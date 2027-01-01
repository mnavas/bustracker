"use client";

import { useTx } from "@/components/lang";
import type { Tx } from "@/lib/i18n";
import { useMemo, useState } from "react";
import Link from "next/link";
import { importRoster, type ImportResult } from "@/lib/actions";
import { blocked, COLUMNS, parseRoster } from "@/lib/roster";
import { Icon } from "@/components/brand";

const example = (tx: Tx) => tx("Estudiante\tGrado\tDirección\tCoordenadas\tRepresentante\tTeléfono\tCorreo", "Student\tGrade\tAddress\tCoordinates\tGuardian\tPhone\tEmail");

export default function ImportRoster({ schools }: { schools: { id: string; name: string }[] }) {
  const tx = useTx();
  const [text, setText] = useState("");
  const [school, setSchool] = useState(schools.length === 1 ? schools[0].id : "");
  const [busy, setBusy] = useState(false);
  const [r, setR] = useState<ImportResult | null>(null);
  const { rows, error } = useMemo(() => (text.trim() ? parseRoster(tx, text) : { rows: [], error: null }), [text, tx]);
  const good = rows.filter((x) => !blocked(x));

  if (r && !r.error) return (
    <div className="bt-card bt-card-pad bt-in" role="status">
      <h2 className="bt-h2">{r.added === 1 ? tx("Entró 1 estudiante", "1 student added") : tx(`Entraron ${r.added} estudiantes`, `${r.added} students added`)} y {r.guardians} {r.guardians === 1 ? tx("familiar nuevo", "new family member") : tx("familiares nuevos", "new family members")}</h2>
      {r.noPin > 0 && <p style={{ fontSize: 14.5 }}>A <strong>{r.noPin}</strong>{tx(" les falta la casa en el mapa: sin ella no hay aviso de “el bus está cerca”. ", " have no home on the map: without it there's no “the bus is near” alert. ")}<Link href="/dashboard/students?filter=incomplete">{tx("Completar ahora", "Complete them now")}</Link></p>}
      {r.skipped.length > 0 && <><p style={{ fontWeight: 650, marginBottom: 4 }}>{tx("No entraron:", "Not added:")}</p><ul style={{ margin: 0, paddingLeft: 18, fontSize: 14 }}>{r.skipped.map((x) => <li key={x}>{x}</li>)}</ul></>}
      <div style={{ marginTop: 16, display: "flex", gap: 8 }}><Link href="/dashboard/routes" className="bt-btn">{tx("Ponerles en una ruta", "Put them on a route")}</Link><button className="bt-btn-ghost" onClick={() => { setR(null); setText(""); }}>{tx("Importar otra lista", "Import another list")}</button></div>
    </div>
  );

  return (
    <div className="bt-card bt-card-pad bt-in bt-in-1" style={{ display: "grid", gap: 14 }}>
      <label className="bt-field" style={{ maxWidth: 360 }}><span>{tx("Colegio de esta lista *", "School for this list *")}</span>
        <select className="bt-input" value={school} onChange={(e) => setSchool(e.target.value)}><option value="">{tx("Elige…", "Choose…")}</option>{schools.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
      </label>
      <label className="bt-field"><span>{tx("La lista", "The list")}</span>
        <textarea className="bt-input mono" rows={8} style={{ fontSize: 13, whiteSpace: "pre", overflowX: "auto" }} value={text} onChange={(e) => { setText(e.target.value); setR(null); }} placeholder={example(tx)} />
        <small>{tx("Columnas que entiende: ", "Columns it understands: ")}{COLUMNS(tx)}{tx(". Solo “Estudiante” es obligatoria. Coordenadas como las copia Google Maps: -2.1700, -79.9000.", ". Only “Student” is required. Coordinates as Google Maps copies them: -2.1700, -79.9000.")}</small>
      </label>
      {(error || r?.error) && <div role="alert" style={{ color: "#8f2a2a", background: "var(--stop-soft)", padding: "10px 12px", borderRadius: 10, fontSize: 14 }}>{error ?? r?.error}</div>}
      {rows.length > 0 && (
        <>
          <div style={{ overflowX: "auto", border: "1px solid var(--border)", borderRadius: 12 }}>
            <table className="bt-table"><thead><tr><th>{tx("Estudiante", "Student")}</th><th>{tx("Grado", "Grade")}</th><th>{tx("Casa", "Home")}</th><th>{tx("Representante", "Guardian")}</th><th>{tx("Correo", "Email")}</th><th>{tx("Revisar", "Check")}</th></tr></thead>
              <tbody>{rows.slice(0, 60).map((x) => (
                <tr key={x.line} style={{ opacity: blocked(x) ? 0.5 : 1 }}>
                  <td><strong>{x.student || tx("(sin nombre)", "(no name)")}</strong></td><td>{x.grade}</td><td>{x.lat != null ? tx("En el mapa", "On the map") : x.address ? tx("Falta marcarla", "Not marked yet") : tx("Falta", "Left to mark")}</td><td>{x.guardian}</td><td>{x.email}</td>
                  <td>{x.problems.length ? <span className="bt-chip stop">{x.problems.join(", ")}</span> : <span className="bt-chip go"><Icon name="check" size={12} />{tx(" Bien", " Good")}</span>}</td>
                </tr>))}</tbody></table>
          </div>
          {rows.length > 60 && <small className="bt-muted">{tx("Se muestran 60 de ", "Showing 60 of ")}{rows.length}{tx(" filas; entran todas.", " rows; all of them go in.")}</small>}
          <div><button className="bt-btn" disabled={busy || !school || !good.length} onClick={async () => {
            setBusy(true);
            try { setR(await importRoster(text, school)); } catch { setR({ added: 0, guardians: 0, skipped: [], noPin: 0, error: tx("No se pudo importar. Mira en Estudiantes cuáles entraron y vuelve a pegar la lista: los que ya están no se repiten.", "The import didn't work. Look in Students to see who went in and paste the list again: those already there aren't repeated.") }); }
            setBusy(false);
          }}>{busy ? tx("Importando…", "Importing…") : school ? tx(`Importar ${good.length} ${good.length === 1 ? tx("estudiante", "student") : tx("estudiantes", "students")}`, `Import ${good.length} ${good.length === 1 ? tx("estudiante", "student") : tx("estudiantes", "students")}`) : tx("Elige el colegio", "Choose the school")}</button></div>
        </>
      )}
    </div>
  );
}
