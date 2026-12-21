import Link from "next/link";
import { createAdminClient } from "@/lib/supabase/admin";
import { createBus, createPerson, revokeDevice, setBusDriver, toggleStatus } from "@/lib/actions";
import { DriverPairing } from "@/components/dashboard/PhoneCodes";
import { Avatar, Icon } from "@/components/brand";
import { SubmitButton } from "@/components/forms";

export const dynamic = "force-dynamic";

type Tab = "buses" | "drivers" | "monitors";
type Person = { id: string; name: string; phone: string | null; licence_no?: string | null; status: string };
type Bus = { id: string; plate: string; make: string | null; model: string | null; color: string | null; capacity: number | null; status: string; current_driver_id: string | null };

function StatusButton({ table, id, status }: { table: string; id: string; status: string }) {
  return (
    <form action={toggleStatus}>
      <input type="hidden" name="table" value={table} />
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="status" value={status} />
      {status === "active" ? (
        <SubmitButton ghost className="danger" icon="pause" pending="…" done="">Suspend</SubmitButton>
      ) : (
        <SubmitButton ghost className="good" icon="play" pending="…" done="">Reactivate</SubmitButton>
      )}
    </form>
  );
}

export default async function FleetPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab: t } = await searchParams;
  const tab: Tab = t === "drivers" || t === "monitors" ? t : "buses";
  const supa = createAdminClient();
  const [{ data: buses }, { data: drivers }, { data: monitors }, { data: routes }, { data: phones }] = await Promise.all([
    supa.from("bus").select("*").order("plate"),
    supa.from("driver").select("*").order("name"),
    supa.from("monitor").select("*").order("name"),
    supa.from("route").select("name, default_bus_id, default_driver_id, default_monitor_id").eq("active", true),
    supa.from("device").select("id, driver_id, bus_id, label, paired_at, last_seen_at").eq("kind", "driver").eq("revoked", false),
  ]);
  // Rendered per request on the server, so reading the clock here is fine.
  // eslint-disable-next-line react-hooks/purity
  const now = Date.now();
  const ago = (iso: string | null) => {
    if (!iso) return "not used yet";
    const m = Math.round((now - new Date(iso).getTime()) / 60000);
    return m < 2 ? "online now" : m < 60 ? `seen ${m} min ago` : m < 1440 ? `seen ${Math.round(m / 60)} h ago` : `seen ${Math.round(m / 1440)} d ago`;
  };
  const busList = (buses ?? []) as Bus[];
  const driverList = (drivers ?? []) as Person[];
  const monitorList = (monitors ?? []) as Person[];
  const routesOf = (key: "default_bus_id" | "default_driver_id" | "default_monitor_id", id: string) =>
    (routes ?? []).filter((r) => r[key] === id).map((r) => r.name);
  const activeDrivers = driverList.filter((d) => d.status === "active");

  const tabs: { id: Tab; label: string; icon: "bus" | "driver" | "monitor"; n: number }[] = [
    { id: "buses", label: "Buses", icon: "bus", n: busList.length },
    { id: "drivers", label: "Drivers", icon: "driver", n: driverList.length },
    { id: "monitors", label: "Monitors", icon: "monitor", n: monitorList.length },
  ];

  return (
    <section>
      <div className="bt-page-head bt-in">
        <div>
          <h1 className="bt-h1">Buses &amp; staff</h1>
          <p>Your vehicles, the drivers who drive them, and the monitors who ride along with the children.</p>
        </div>
      </div>

      <nav className="bt-tabs bt-in bt-in-1">
        {tabs.map((x) => (
          <Link key={x.id} href={`/dashboard/fleet?tab=${x.id}`} className={`bt-tab${tab === x.id ? " active" : ""}`}>
            <Icon name={x.icon} size={16} /> {x.label} <span className="bt-count">{x.n}</span>
          </Link>
        ))}
      </nav>

      {tab === "buses" && (
        <>
          <details className="bt-add bt-in bt-in-2" open={busList.length === 0} style={{ marginBottom: 16 }}>
            <summary><span className="bt-btn"><Icon name="plus" size={17} /> Add a bus</span></summary>
            <div className="bt-add-body bt-card bt-card-pad" style={{ marginTop: 12 }}>
              <form action={createBus} style={{ display: "grid", gap: 14 }}>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(150px,1fr))", gap: 12 }}>
                  <label className="bt-field"><span>Plate *</span><input className="bt-input mono" name="plate" required placeholder="GAB-1234" style={{ textTransform: "uppercase" }} /></label>
                  <label className="bt-field"><span>Make</span><input className="bt-input" name="make" placeholder="Toyota" /></label>
                  <label className="bt-field"><span>Model</span><input className="bt-input" name="model" placeholder="Hiace" /></label>
                  <label className="bt-field"><span>Colour</span><input className="bt-input" name="color" placeholder="White" /></label>
                  <label className="bt-field"><span>Seats</span><input className="bt-input mono" name="capacity" type="number" min={1} placeholder="18" /></label>
                </div>
                <label className="bt-field" style={{ maxWidth: 320 }}>
                  <span>Usual driver</span>
                  <select className="bt-input" name="driver_id" defaultValue="">
                    <option value="">— None yet —</option>
                    {activeDrivers.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                  </select>
                </label>
                <div><SubmitButton icon="plus" pending="Adding…" done="Bus added">Add bus</SubmitButton></div>
              </form>
            </div>
          </details>
          {busList.length > 0 && (
            <div className="bt-card bt-in bt-in-3" style={{ overflow: "hidden" }}>
              <div className="bt-list">
                {busList.map((b) => {
                  const rs = routesOf("default_bus_id", b.id);
                  return (
                    <div key={b.id} className={`bt-row${b.status !== "active" ? " dim" : ""}`} style={{ gridTemplateColumns: "auto minmax(0,1.2fr) minmax(0,1fr) auto auto" }}>
                      <span className="bt-tile yellow" style={{ width: 44, height: 44 }}><Icon name="bus" size={21} /></span>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                          <span className="bt-plate">{b.plate}</span>
                          <span style={{ fontWeight: 600, fontSize: 14 }}>{[b.make, b.model].filter(Boolean).join(" ") || "—"}</span>
                        </div>
                        <div className="bt-muted" style={{ fontSize: 12.5, marginTop: 5 }}>
                          {[b.capacity && `${b.capacity} seats`, b.color, rs.length && `Routes: ${rs.join(", ")}`].filter(Boolean).join(" · ") || "\u00a0"}
                        </div>
                      </div>
                      <form action={setBusDriver} style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <input type="hidden" name="id" value={b.id} />
                        <Icon name="driver" size={15} />
                        <select className="bt-input bt-select-inline" name="driver_id" defaultValue={b.current_driver_id ?? ""} aria-label="Driver">
                          <option value="">No driver</option>
                          {driverList.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                        </select>
                        <SubmitButton ghost pending="…" done="✓">Set</SubmitButton>
                      </form>
                      {b.status === "active" ? <span className="bt-chip go">In service</span> : <span className="bt-chip stop">Suspended</span>}
                      <StatusButton table="bus" id={b.id} status={b.status} />
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </>
      )}

      {(tab === "drivers" || tab === "monitors") && (() => {
        const isDriver = tab === "drivers";
        const list = isDriver ? driverList : monitorList;
        const noun = isDriver ? "driver" : "monitor";
        return (
          <>
            <details className="bt-add bt-in bt-in-2" open={list.length === 0} style={{ marginBottom: 16 }}>
              <summary><span className="bt-btn"><Icon name="plus" size={17} /> Add a {noun}</span></summary>
              <div className="bt-add-body bt-card bt-card-pad" style={{ marginTop: 12 }}>
                <form action={createPerson} style={{ display: "grid", gap: 14 }}>
                  <input type="hidden" name="kind" value={noun} />
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(180px,1fr))", gap: 12 }}>
                    <label className="bt-field"><span>Full name *</span><input className="bt-input" name="name" required placeholder={isDriver ? "Carlos Ruiz" : "Rosa Vera"} /></label>
                    {isDriver && <label className="bt-field"><span>Licence no.</span><input className="bt-input mono" name="licence_no" placeholder="EC-123456" /></label>}
                    <label className="bt-field"><span>Phone</span><input className="bt-input" name="phone" type="tel" placeholder="0990 000 001" /></label>
                  </div>
                  {!isDriver && <small className="bt-muted" style={{ fontSize: 12.5 }}>A monitor rides along to look after the children. Optional.</small>}
                  <div><SubmitButton icon="plus" pending="Adding…" done={`${isDriver ? "Driver" : "Monitor"} added`}>Add {noun}</SubmitButton></div>
                </form>
              </div>
            </details>
            {isDriver && (
              <div className="bt-card bt-card-pad bt-in bt-in-2" style={{ marginBottom: 16 }}>
                <div style={{ display: "flex", gap: 12, alignItems: "center", marginBottom: 14 }}>
                  <div className="bt-tile yellow"><Icon name="phone" /></div>
                  <div>
                    <h2 className="bt-h2" style={{ margin: 0 }}>Link a driver&apos;s phone</h2>
                    <div className="bt-muted" style={{ fontSize: 13.5 }}>The driver app shares the bus&apos;s position during a run and lists that run&apos;s children. A new phone replaces the old one.</div>
                  </div>
                </div>
                <DriverPairing
                  drivers={activeDrivers.map((d) => ({ id: d.id, name: d.name, busId: busList.find((b) => b.current_driver_id === d.id)?.id ?? null }))}
                  buses={busList.filter((b) => b.status === "active").map((b) => ({ id: b.id, plate: b.plate }))}
                />
              </div>
            )}
            {list.length > 0 && (
              <div className="bt-card bt-in bt-in-3" style={{ overflow: "hidden" }}>
                <div className="bt-list">
                  {list.map((p) => {
                    const rs = routesOf(isDriver ? "default_driver_id" : "default_monitor_id", p.id);
                    const bus = isDriver ? busList.find((b) => b.current_driver_id === p.id) : null;
                    return (
                      <div key={p.id} className={`bt-row${p.status !== "active" ? " dim" : ""}`} style={{ gridTemplateColumns: "auto minmax(0,1.2fr) minmax(0,1fr) auto auto" }}>
                        <Avatar name={p.name} size={42} />
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontWeight: 650, fontSize: 15 }}>{p.name}</div>
                          <div className="bt-muted" style={{ fontSize: 12.5, marginTop: 3 }}>
                            {[p.licence_no, p.phone].filter(Boolean).join(" · ") || "No phone on file"}
                          </div>
                        </div>
                        <div style={{ fontSize: 13, display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                          {bus && <span className="bt-plate">{bus.plate}</span>}
                          <span className="bt-muted">{rs.length ? rs.join(", ") : "No route yet"}</span>
                          {isDriver && (phones ?? []).filter((ph) => ph.driver_id === p.id).map((ph) => (
                            <form key={ph.id} action={revokeDevice} style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                              <input type="hidden" name="id" value={ph.id} />
                              <span className="bt-chip busy" title={ph.label ?? "Phone"}><Icon name="phone" size={12} /> App · {ago(ph.last_seen_at)}</span>
                              <button type="submit" className="bt-btn-ghost danger" style={{ padding: "4px 8px", fontSize: 12 }} title="Sign this phone out">Sign out</button>
                            </form>
                          ))}
                        </div>
                        {p.status === "active" ? <span className="bt-chip go">Active</span> : <span className="bt-chip stop">Suspended</span>}
                        <StatusButton table={noun} id={p.id} status={p.status} />
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </>
        );
      })()}
    </section>
  );
}
