import { officeTx } from "@/lib/lang";
import Link from "next/link";
import { createAdminClient } from "@/lib/supabase/admin";
import ImportRoster from "@/components/dashboard/ImportRoster";

export const dynamic = "force-dynamic";

export default async function ImportPage() {
  const tx = await officeTx();
  const { data: schools } = await createAdminClient().from("school").select("id, name").order("name");
  return (
    <section>
      <Link href="/dashboard/students" className="bt-muted" style={{ fontSize: 13, textDecoration: "none" }}>{tx("← Todos los estudiantes", "← All students")}</Link>
      <div className="bt-page-head bt-in" style={{ marginTop: 10 }}>
        <div>
          <h1 className="bt-h1">{tx("Importar una lista", "Import a list")}</h1>
          <p>{tx("Copia las celdas de Excel o Google Sheets, con la fila de títulos, y pégalas aquí. Nada se guarda hasta que lo revises.", "Copy the cells from Excel or Google Sheets, with the header row, and paste them here. Nothing is saved until you've checked it.")}</p>
        </div>
      </div>
      {(schools ?? []).length ? <ImportRoster schools={schools ?? []} /> : <div className="bt-card bt-card-pad">{tx("Primero ", "First ")}<Link href="/dashboard/schools">{tx("agrega el colegio", "add the school")}</Link>{tx(" de esta lista.", " for this list.")}</div>}
    </section>
  );
}
