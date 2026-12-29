import Link from "next/link";
import { createAdminClient } from "@/lib/supabase/admin";
import ImportRoster from "@/components/dashboard/ImportRoster";

export const dynamic = "force-dynamic";

export default async function ImportPage() {
  const { data: schools } = await createAdminClient().from("school").select("id, name").order("name");
  return (
    <section>
      <Link href="/dashboard/students" className="bt-muted" style={{ fontSize: 13, textDecoration: "none" }}>← Todos los niños</Link>
      <div className="bt-page-head bt-in" style={{ marginTop: 10 }}>
        <div>
          <h1 className="bt-h1">Importar una lista</h1>
          <p>Copia las celdas de Excel o Google Sheets, con la fila de títulos, y pégalas aquí. Nada se guarda hasta que lo revises.</p>
        </div>
      </div>
      {(schools ?? []).length ? <ImportRoster schools={schools ?? []} /> : <div className="bt-card bt-card-pad">Primero <Link href="/dashboard/schools">agrega el colegio</Link> de esta lista.</div>}
    </section>
  );
}
