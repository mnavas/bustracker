import { officeTx } from "@/lib/lang";
import Link from "next/link";
import { createAdminClient } from "@/lib/supabase/admin";
import { Avatar, Icon } from "@/components/brand";

export const dynamic = "force-dynamic";

export default async function StudentsPage({ searchParams }: { searchParams: Promise<{ q?: string; filter?: string }> }) {
  const tx = await officeTx();
  const { q = "", filter } = await searchParams;
  const supa = createAdminClient();
  let query = supa.from("student").select("id, name, grade, classroom, status, school_id, photo_url").order("name");
  if (q.trim()) query = query.ilike("name", `%${q.trim().replace(/[%_]/g, "")}%`);
  const [{ data: students }, { data: schools }, { data: homes }, { data: links }, { data: stops }, { data: routes }] = await Promise.all([
    query,
    supa.from("school").select("id, name"),
    supa.from("student_geo").select("id"),
    supa.from("student_guardian").select("student_id"),
    supa.from("route_stop").select("student_id, route_id").eq("active", true),
    supa.from("route").select("id, name"),
  ]);
  const schoolName = new Map((schools ?? []).map((s) => [s.id, s.name]));
  const routeName = new Map((routes ?? []).map((r) => [r.id, r.name]));
  const hasHome = new Set((homes ?? []).map((h) => h.id));
  const guardiansOf = (id: string) => (links ?? []).filter((l) => l.student_id === id).length;
  const routesOf = (id: string) => [...new Set((stops ?? []).filter((s) => s.student_id === id).map((s) => routeName.get(s.route_id) ?? tx("Ruta", "Route")))];

  let list = students ?? [];
  const incomplete = (st: { id: string }) => !hasHome.has(st.id) || guardiansOf(st.id) === 0;
  if (filter === "incomplete") list = list.filter((s) => s.status === "active" && incomplete(s));
  const active = list.filter((s) => s.status === "active");
  const inactive = list.filter((s) => s.status !== "active");
  const total = (students ?? []).filter((s) => s.status === "active").length;
  const missing = (students ?? []).filter((s) => s.status === "active" && incomplete(s)).length;

  return (
    <section>
      <div className="bt-page-head bt-in">
        <div>
          <h1 className="bt-h1">{tx("Estudiantes", "Students")}</h1>
          <p>
            {total} {total === 1 ? tx("viaja", "rides") : tx("viajan", "ride")}{tx(" contigo", " with you")}{missing ? tx(`; ${missing} sin casa en el mapa o sin familiar`, `; ${missing} with no home on the map or no family`) : ""}{tx(". El bus para donde marques la casa, y los familiares reciben los avisos.", ". The bus stops where you mark the home, and the family gets the alerts.")}
          </p>
        </div>
        <span style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <Link href="/dashboard/students/import" className="bt-btn-ghost"><Icon name="up" size={16} />{tx(" Importar de Excel", " Import from Excel")}</Link>
          <Link href="/dashboard/students/new" className="bt-btn"><Icon name="plus" size={17} />{tx(" Agregar un estudiante", " Add a student")}</Link>
        </span>
      </div>

      <div className="bt-in bt-in-1" style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 14, alignItems: "center" }}>
        <form className="bt-search" style={{ flex: "1 1 260px", maxWidth: 380 }}>
          <Icon name="search" size={16} />
          <input className="bt-input" name="q" defaultValue={q} placeholder={tx("Buscar por nombre", "Search by name")} />
          {filter && <input type="hidden" name="filter" value={filter} />}
        </form>
        <nav className="bt-tabs" style={{ marginBottom: 0 }}>
          <Link href={`/dashboard/students${q ? `?q=${encodeURIComponent(q)}` : ""}`} className={`bt-tab${filter !== "incomplete" ? " active" : ""}`}>{tx("Todos", "All")}</Link>
          <Link href={`/dashboard/students?filter=incomplete${q ? `&q=${encodeURIComponent(q)}` : ""}`} className={`bt-tab${filter === "incomplete" ? " active" : ""}`}>
            {tx("Por completar ", "To complete ")}<span className="bt-count">{missing}</span>
          </Link>
        </nav>
      </div>

      {list.length === 0 ? (
        <div className="bt-card bt-card-pad bt-in bt-in-2" style={{ textAlign: "center", padding: "36px 22px" }}>
          <div className="bt-tile yellow" style={{ margin: "0 auto 10px" }}><Icon name="student" /></div>
          <div style={{ fontWeight: 650 }}>{q || filter ? tx("Ningún estudiante coincide", "No student matches") : tx("Todavía no hay estudiantes", "No students yet")}</div>
          <div className="bt-muted" style={{ fontSize: 13.5, marginTop: 4 }}>
            {q || filter ? tx("Prueba con otro nombre o quita el filtro.", "Try another name or remove the filter.") : tx("Agrega el primero, o importa tu lista desde Excel.", "Add the first one, or import your list from Excel.")}
          </div>
        </div>
      ) : (
        <div className="bt-card bt-in bt-in-2" style={{ overflow: "hidden" }}>
          <div className="bt-list">
            {[...active, ...inactive].map((st) => {
              const g = guardiansOf(st.id);
              const rs = routesOf(st.id);
              return (
                <Link key={st.id} href={`/dashboard/students/${st.id}`} className={`bt-row bt-linkrow${st.status !== "active" ? " dim" : ""}`} style={{ gridTemplateColumns: "auto minmax(0,1.3fr) minmax(0,1fr) auto auto" }}>
                  <Avatar name={st.name} src={st.photo_url} size={40} />
                  <span style={{ minWidth: 0 }}>
                    <span style={{ display: "block", fontWeight: 650, fontSize: 15 }}>{st.name}</span>
                    <span className="bt-muted" style={{ fontSize: 12.5 }}>
                      {[st.school_id && schoolName.get(st.school_id), st.grade, st.classroom].filter(Boolean).join(" · ") || tx("Sin colegio", "No school")}
                    </span>
                  </span>
                  <span style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                    {rs.length ? rs.map((r) => <span key={r} className="bt-chip yellow">{r}</span>) : <span className="bt-muted" style={{ fontSize: 12.5 }}>{tx("Sin ruta", "No route")}</span>}
                  </span>
                  <span style={{ display: "flex", gap: 6 }}>
                    {st.status !== "active" ? (
                      <span className="bt-chip">{tx("Ya no viaja", "No longer rides")}</span>
                    ) : (
                      <>
                        <span className={`bt-chip ${hasHome.has(st.id) ? "go" : "stop"}`} title={hasHome.has(st.id) ? tx("Casa en el mapa", "Home on the map") : tx("Sin casa en el mapa", "No home on the map")}>
                          <Icon name="home" size={12} /> {hasHome.has(st.id) ? tx("Casa", "Home") : tx("Sin casa", "No home")}
                        </span>
                        <span className={`bt-chip ${g ? "go" : "stop"}`}><Icon name="users" size={12} /> {g}</span>
                      </>
                    )}
                  </span>
                  <span className="bt-muted"><Icon name="arrow" size={16} /></span>
                </Link>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
