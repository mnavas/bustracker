import { createAdminClient } from "@/lib/supabase/admin";
import { saveSchool } from "@/lib/actions";
import { Icon } from "@/components/brand";
import { SubmitButton } from "@/components/forms";
import MapPicker from "@/components/maps/MapPicker";

export const dynamic = "force-dynamic";

type School = { id: string; name: string; address: string | null; contact: string | null };

function SchoolForm({ school, pin }: { school?: School; pin?: { lat: number; lng: number } }) {
  return (
    <form action={saveSchool} style={{ display: "grid", gap: 14 }}>
      {school && <input type="hidden" name="id" value={school.id} />}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(200px,1fr))", gap: 12 }}>
        <label className="bt-field"><span>Name *</span><input className="bt-input" name="name" required defaultValue={school?.name ?? ""} placeholder="Colegio San José" /></label>
        <label className="bt-field"><span>Address</span><input className="bt-input" name="address" defaultValue={school?.address ?? ""} placeholder="Av. Principal 100" /></label>
        <label className="bt-field"><span>Contact</span><input className="bt-input" name="contact" defaultValue={school?.contact ?? ""} placeholder="Front office phone" /></label>
      </div>
      <div className="bt-field">
        <span>Where is it?</span>
        <MapPicker prefix="loc" kind="school" lat={pin?.lat} lng={pin?.lng} height={260} />
      </div>
      <div><SubmitButton icon="check" pending="Saving…" done="School saved">{school ? "Save school" : "Add school"}</SubmitButton></div>
    </form>
  );
}

export default async function SchoolsPage() {
  const supa = createAdminClient();
  const [{ data: schools }, { data: pins }, { data: students }, { data: routes }] = await Promise.all([
    supa.from("school").select("id, name, address, contact").order("name"),
    supa.from("school_geo").select("id, lat, lng"),
    supa.from("student").select("school_id").eq("status", "active"),
    supa.from("route").select("school_id").eq("active", true),
  ]);
  const list = (schools ?? []) as School[];
  const pinOf = new Map((pins ?? []).map((p) => [p.id, p]));
  const count = (rows: { school_id: string | null }[] | null, id: string) => (rows ?? []).filter((r) => r.school_id === id).length;

  return (
    <section>
      <div className="bt-page-head bt-in">
        <div>
          <h1 className="bt-h1">Schools</h1>
          <p>The schools your routes serve. Each needs a pin: it&apos;s where the morning run ends and the afternoon run starts.</p>
        </div>
      </div>

      <details className="bt-add bt-in bt-in-1" open={list.length === 0} style={{ marginBottom: 16 }}>
        <summary><span className="bt-btn"><Icon name="plus" size={17} /> Add a school</span></summary>
        <div className="bt-add-body bt-card bt-card-pad" style={{ marginTop: 12 }}><SchoolForm /></div>
      </details>

      <div style={{ display: "grid", gap: 12 }}>
        {list.map((sc, i) => {
          const pin = pinOf.get(sc.id);
          return (
            <details key={sc.id} className={`bt-card bt-in bt-in-${Math.min(i + 2, 5)} bt-expand`}>
              <summary className="bt-card-pad" style={{ display: "flex", alignItems: "center", gap: 14, cursor: "pointer", listStyle: "none" }}>
                <span className="bt-tile ink"><Icon name="school" size={20} /></span>
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span style={{ display: "block", fontWeight: 700, fontSize: 15.5 }}>{sc.name}</span>
                  <span className="bt-muted" style={{ fontSize: 13 }}>{[sc.address, sc.contact].filter(Boolean).join(" · ") || "No address yet"}</span>
                </span>
                <span className="bt-chip">{count(students, sc.id)} students</span>
                <span className="bt-chip">{count(routes, sc.id)} routes</span>
                {pin ? <span className="bt-chip go"><Icon name="pin" size={12} /> Pinned</span> : <span className="bt-chip stop">No pin</span>}
                <span className="bt-btn-ghost">Edit</span>
              </summary>
              <div style={{ padding: "0 22px 22px" }}>
                <SchoolForm school={sc} pin={pin} />
              </div>
            </details>
          );
        })}
      </div>
    </section>
  );
}
