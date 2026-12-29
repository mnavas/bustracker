import Link from "next/link";
import { notFound } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { addGuardian, removeGuardian, revokeGuardianAccess, saveStudent, setStudentActive, updateGuardianLink } from "@/lib/actions";
import { GuardianInvite } from "@/components/dashboard/PhoneCodes";
import { mailReady } from "@/lib/app/accounts";
import { Avatar, Icon } from "@/components/brand";
import { SubmitButton } from "@/components/forms";
import MapPicker from "@/components/maps/MapPicker";
import { daysLabel, LEG_LABEL, RELATIONSHIP_LABEL } from "@/lib/format";

export const dynamic = "force-dynamic";

type Student = {
  id: string; name: string; school_id: string | null; grade: string | null; classroom: string | null;
  home_address: string | null; care_notes: string | null; status: string; photo_url: string | null;
};

function GuardianToggle({ studentId, guardianId, field, value, label }: { studentId: string; guardianId: string; field: string; value: boolean; label: string }) {
  return (
    <form action={updateGuardianLink}>
      <input type="hidden" name="student_id" value={studentId} />
      <input type="hidden" name="guardian_id" value={guardianId} />
      <input type="hidden" name="field" value={field} />
      <input type="hidden" name="value" value={value ? "0" : "1"} />
      <button type="submit" className={`bt-chip ${value ? "go" : ""}`} style={{ border: 0, cursor: "pointer" }} title={value ? `Desactivar: ${label}` : `Activar: ${label}`}>
        {value && <Icon name="check" size={12} stroke={2.6} />} {label}
      </button>
    </form>
  );
}

export default async function StudentPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ new?: string }> }) {
  const { id } = await params;
  const { new: isNew } = await searchParams;
  const creating = id === "new";
  const supa = createAdminClient();

  const [{ data: schools }, { data: schoolPins }] = await Promise.all([
    supa.from("school").select("id, name").order("name"),
    supa.from("school_geo").select("id, lat, lng"),
  ]);

  let st: Student | null = null;
  let home: { lat: number; lng: number } | null = null;
  let guardians: { guardian: { id: string; name: string; phone: string | null; email: string | null; auth_user_id: string | null; email_verified_at: string | null } | null; relationship: string | null; is_primary: boolean; notify: boolean; can_authorize_pickup: boolean }[] = [];
  const phonesOf = new Map<string, number>();
  const invitedUntil = new Map<string, string>();
  const mail = mailReady();
  let memberships: { id: string; leg: "to_school" | "from_school"; seq: number; days_of_week: number[]; route: { id: string; name: string; active: boolean } | null }[] = [];
  if (!creating) {
    const [s, h, g, m] = await Promise.all([
      supa.from("student").select("id, name, school_id, grade, classroom, home_address, care_notes, status, photo_url").eq("id", id).maybeSingle(),
      supa.from("student_geo").select("lat, lng").eq("id", id).maybeSingle(),
      supa.from("student_guardian").select("relationship, is_primary, notify, can_authorize_pickup, guardian(id, name, phone, email, auth_user_id, email_verified_at)").eq("student_id", id),
      supa.from("route_stop").select("id, leg, seq, days_of_week, route(id, name, active)").eq("student_id", id).order("leg"),
    ]);
    if (!s.data) notFound();
    st = s.data as Student;
    home = h.data;
    guardians = (g.data ?? []) as unknown as typeof guardians;
    guardians.sort((a, b) => Number(b.is_primary) - Number(a.is_primary));
    memberships = (m.data ?? []) as unknown as typeof memberships;
    const gids = guardians.map((x) => x.guardian?.id).filter(Boolean) as string[];
    if (gids.length) {
      const [d, inv] = await Promise.all([
        supa.from("device").select("guardian_id").eq("kind", "guardian").eq("revoked", false).in("guardian_id", gids),
        supa.from("guardian_invite").select("guardian_id, expires_at").is("used_at", null).gt("expires_at", new Date().toISOString()).in("guardian_id", gids),
      ]);
      for (const x of d.data ?? []) phonesOf.set(x.guardian_id, (phonesOf.get(x.guardian_id) ?? 0) + 1);
      for (const x of inv.data ?? []) invitedUntil.set(x.guardian_id, x.expires_at);
    }
  }
  const pinOf = new Map((schoolPins ?? []).map((p) => [p.id, [p.lat, p.lng] as [number, number]]));
  const center = (st?.school_id && pinOf.get(st.school_id)) || (schoolPins?.[0] ? [schoolPins[0].lat, schoolPins[0].lng] as [number, number] : null);

  return (
    <section>
      <Link href="/dashboard/students" className="bt-muted" style={{ fontSize: 13, textDecoration: "none" }}>← Todos los niños</Link>
      <div className="bt-page-head bt-in" style={{ marginTop: 10 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
          {st && <Avatar name={st.name} src={st.photo_url} size={52} />}
          <div>
            <h1 className="bt-h1">{st ? st.name : "Agregar un niño"}</h1>
            <p style={{ marginTop: 6 }}>
              {creating
                ? "Nombre y colegio, y luego marca la casa en el mapa: ahí parará el bus."
                : st!.status === "active" ? "Viaja contigo." : "Ya no viaja. Su historial se conserva."}
            </p>
          </div>
        </div>
        {st && (
          <form action={setStudentActive}>
            <input type="hidden" name="id" value={st.id} />
            <input type="hidden" name="active" value={st.status === "active" ? "0" : "1"} />
            {st.status === "active" ? (
              <SubmitButton ghost className="danger" icon="pause" pending="…" done="">Deja de viajar</SubmitButton>
            ) : (
              <SubmitButton ghost className="good" icon="play" pending="…" done="">Vuelve a viajar</SubmitButton>
            )}
          </form>
        )}
      </div>

      {isNew && (
        <div className="bt-in" role="status" style={{ display: "flex", gap: 10, alignItems: "center", background: "var(--go-soft)", color: "#11633f", borderRadius: 12, padding: "11px 14px", marginBottom: 16, fontSize: 14 }}>
          <Icon name="check" size={16} stroke={2.4} /> <span><strong>{st?.name} está en la lista.</strong> Ahora agrega a sus familiares y ponle en una ruta.</span>
        </div>
      )}

      <div className="bt-student-grid">
        <form action={saveStudent} className="bt-card bt-card-pad bt-in bt-in-1" style={{ display: "grid", gap: 16, alignContent: "start" }}>
          {st && <input type="hidden" name="id" value={st.id} />}
          <h2 className="bt-h2">Datos</h2>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(170px,1fr))", gap: 12 }}>
            <label className="bt-field"><span>Nombre completo *</span><input className="bt-input" name="name" required defaultValue={st?.name ?? ""} placeholder="Ana Pérez" /></label>
            <label className="bt-field">
              <span>Colegio</span>
              <select className="bt-input" name="school_id" defaultValue={st?.school_id ?? schools?.[0]?.id ?? ""}>
                <option value="">Ninguno</option>
                {(schools ?? []).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </label>
            <label className="bt-field"><span>Grado</span><input className="bt-input" name="grade" defaultValue={st?.grade ?? ""} placeholder="4" /></label>
            <label className="bt-field"><span>Paralelo</span><input className="bt-input" name="classroom" defaultValue={st?.classroom ?? ""} placeholder="B" /></label>
          </div>
          <label className="bt-field">
            <span>Dirección de la casa</span>
            <input className="bt-input" name="home_address" defaultValue={st?.home_address ?? ""} placeholder="Calle Los Ceibos 45" />
          </label>
          <div className="bt-field">
            <span>Casa en el mapa <small>(donde para el bus)</small></span>
            <MapPicker prefix="home" lat={home?.lat} lng={home?.lng} center={center} height={300} />
          </div>
          <label className="bt-field">
            <span><Icon name="heart" size={13} /> Cuidados <small>(alergias, salud, trato)</small></span>
            <textarea className="bt-input" name="care_notes" rows={3} defaultValue={st?.care_notes ?? ""} placeholder="Alergia al maní. Lleva su medicina en la mochila." />
            <small>Solo lo ven la oficina, el conductor y el acompañante de su recorrido. Nunca otras familias.</small>
          </label>
          <div><SubmitButton icon="check" pending="Guardando…" done="Guardado">{creating ? "Agregar" : "Guardar"}</SubmitButton></div>
        </form>

        {st && (
          <div style={{ display: "grid", gap: 16, alignContent: "start" }}>
            <div className="bt-card bt-in bt-in-2" style={{ overflow: "hidden" }}>
              <div className="bt-card-pad" style={{ paddingBottom: 10, display: "flex", alignItems: "center", gap: 10 }}>
                <span className="bt-tile sky" style={{ width: 34, height: 34, borderRadius: 10 }}><Icon name="users" size={17} /></span>
                <h2 className="bt-h2" style={{ flex: 1 }}>Familiares</h2>
                <span className="bt-muted" style={{ fontSize: 12.5 }}>Reciben los avisos</span>
              </div>
              {guardians.length === 0 && (
                <div style={{ margin: "0 22px 14px", background: "var(--stop-soft)", color: "#8f2a2a", borderRadius: 10, padding: "10px 12px", fontSize: 13.5 }}>
                  Sin familiares: nadie recibiría los avisos.
                </div>
              )}
              <div className="bt-list">
                {guardians.map((g) => g.guardian && (
                  <div key={g.guardian.id} className="bt-row" style={{ gridTemplateColumns: "auto minmax(0,1fr) auto", alignItems: "start" }}>
                    <Avatar name={g.guardian.name} size={36} />
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontWeight: 650 }}>
                        {g.guardian.name}{" "}
                        <span className="bt-muted" style={{ fontWeight: 500, fontSize: 13 }}>{g.relationship ? RELATIONSHIP_LABEL[g.relationship] : ""}</span>
                      </div>
                      <div className="bt-muted" style={{ fontSize: 12.5, marginTop: 2 }}>{[g.guardian.phone, g.guardian.email].filter(Boolean).join(" · ") || "Sin contacto"}</div>
                      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 8 }}>
                        <GuardianToggle studentId={st!.id} guardianId={g.guardian.id} field="is_primary" value={g.is_primary} label="Contacto principal" />
                        <GuardianToggle studentId={st!.id} guardianId={g.guardian.id} field="notify" value={g.notify} label="Recibe avisos" />
                        <GuardianToggle studentId={st!.id} guardianId={g.guardian.id} field="can_authorize_pickup" value={g.can_authorize_pickup} label="Puede retirarle" />
                        {(() => {
                          const n = phonesOf.get(g.guardian.id) ?? 0;
                          const joined = !!g.guardian.auth_user_id && !!g.guardian.email_verified_at;
                          const until = invitedUntil.get(g.guardian.id);
                          return joined
                            ? <span className="bt-chip go" title="Cuenta con correo confirmado"><Icon name="phone" size={12} /> Tiene cuenta{n ? ` · ${n} teléfono${n === 1 ? "" : "s"}` : " · sin sesión"}</span>
                            : until
                              ? <span className="bt-chip yellow"><Icon name="clock" size={12} /> Invitado · quedan {Math.max(1, Math.ceil((new Date(until).getTime() - Date.now()) / 86400000))} d</span>
                              : <span className="bt-chip"><Icon name="phone" size={12} /> Sin cuenta</span>;
                        })()}
                      </div>
                      <details style={{ marginTop: 10 }}>
                        <summary className="bt-linkrow" style={{ cursor: "pointer", fontSize: 13, color: "var(--busy)", listStyle: "none" }}>
                          {g.guardian.auth_user_id && g.guardian.email_verified_at ? "Su acceso…" : "Invitar…"}
                        </summary>
                        <div style={{ marginTop: 10, display: "grid", gap: 10 }}>
                          <GuardianInvite guardianId={g.guardian.id} name={g.guardian.name} email={g.guardian.email} mail={mail} />
                          {g.guardian.auth_user_id && g.guardian.email_verified_at && (
                            <span className="bt-muted" style={{ fontSize: 12.5 }}>Una invitación nueva le deja elegir otra contraseña.</span>
                          )}
                          {(phonesOf.get(g.guardian.id) ?? 0) > 0 && (
                            <form action={revokeGuardianAccess}>
                              <input type="hidden" name="guardian_id" value={g.guardian.id} />
                              <input type="hidden" name="student_id" value={st!.id} />
                              <SubmitButton ghost className="danger" icon="lock" pending="Cerrando…" done="Listo">Cerrar sesión en todos sus teléfonos</SubmitButton>
                            </form>
                          )}
                        </div>
                      </details>
                    </div>
                    <form action={removeGuardian}>
                      <input type="hidden" name="student_id" value={st!.id} />
                      <input type="hidden" name="guardian_id" value={g.guardian.id} />
                      <button type="submit" className="bt-btn-ghost danger" title="Quitar de este niño" aria-label={`Quitar a ${g.guardian.name}`} style={{ padding: 7 }}>
                        <Icon name="close" size={15} />
                      </button>
                    </form>
                  </div>
                ))}
              </div>
              <details className="bt-add" open={guardians.length === 0} style={{ padding: "6px 22px 20px" }}>
                <summary><span className="bt-btn-ghost"><Icon name="plus" size={15} /> Agregar un familiar</span></summary>
                <form action={addGuardian} className="bt-add-body" style={{ display: "grid", gap: 12, marginTop: 12 }}>
                  <input type="hidden" name="student_id" value={st.id} />
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(150px,1fr))", gap: 10 }}>
                    <label className="bt-field"><span>Nombre *</span><input className="bt-input" name="name" required placeholder="María Pérez" /></label>
                    <label className="bt-field">
                      <span>Parentesco</span>
                      <select className="bt-input" name="relationship" defaultValue="mother">
                        {Object.entries(RELATIONSHIP_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                      </select>
                    </label>
                    <label className="bt-field"><span>Teléfono</span><input className="bt-input" name="phone" type="tel" /></label>
                    <label className="bt-field"><span>Correo</span><input className="bt-input" name="email" type="email" /></label>
                  </div>
                  <label style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 13.5 }}>
                    <input type="checkbox" name="can_authorize_pickup" defaultChecked /> Puede retirar al niño
                  </label>
                  <div><SubmitButton icon="plus" pending="Agregando…" done="Agregado">Agregar</SubmitButton></div>
                </form>
              </details>
            </div>

            <div className="bt-card bt-in bt-in-3" style={{ overflow: "hidden" }}>
              <div className="bt-card-pad" style={{ paddingBottom: 10, display: "flex", alignItems: "center", gap: 10 }}>
                <span className="bt-tile yellow" style={{ width: 34, height: 34, borderRadius: 10 }}><Icon name="route" size={17} /></span>
                <h2 className="bt-h2" style={{ flex: 1 }}>Viajes</h2>
              </div>
              {memberships.length === 0 ? (
                <div className="bt-muted" style={{ padding: "0 22px 20px", fontSize: 13.5 }}>
                  Todavía no está en una ruta. Abre una <Link href="/dashboard/routes">ruta</Link> y agrega a {st.name.split(" ")[0]}.
                </div>
              ) : (
                <div className="bt-list">
                  {memberships.map((m) => (
                    <Link key={m.id} href={`/dashboard/routes/${m.route?.id}`} className="bt-row bt-linkrow" style={{ gridTemplateColumns: "auto minmax(0,1fr) auto" }}>
                      <span className={`bt-chip ${m.leg === "to_school" ? "yellow" : "busy"}`}>{m.leg === "to_school" ? "Ida" : "Regreso"}</span>
                      <span>
                        <span style={{ display: "block", fontWeight: 650 }}>{m.route?.name}</span>
                        <span className="bt-muted" style={{ fontSize: 12.5 }}>{LEG_LABEL[m.leg]} · parada {m.seq} · {daysLabel(m.days_of_week)}</span>
                      </span>
                      <span className="bt-muted"><Icon name="arrow" size={16} /></span>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
