import { createAdminClient } from "@/lib/supabase/admin";
import { updateCompany } from "@/lib/actions";
import { Icon, type IconName } from "@/components/brand";
import { SubmitButton } from "@/components/forms";

export const dynamic = "force-dynamic";

const APP_URL = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
/** Phones can't open these: they mean "this computer". */
const UNREACHABLE = /\/\/(localhost|127\.)/.test(APP_URL);

function Group({ icon, title, hint, children }: { icon: IconName; title: string; hint: string; children: React.ReactNode }) {
  return (
    <div className="bt-settings-group">
      <div style={{ display: "flex", gap: 12, alignItems: "flex-start" }}>
        <span className="bt-tile yellow" style={{ width: 34, height: 34, borderRadius: 10 }}><Icon name={icon} size={17} /></span>
        <div>
          <div style={{ fontWeight: 700, fontSize: 15 }}>{title}</div>
          <div className="bt-muted" style={{ fontSize: 13, lineHeight: 1.45, marginTop: 2 }}>{hint}</div>
        </div>
      </div>
      <div style={{ display: "grid", gap: 14 }}>{children}</div>
    </div>
  );
}

function Toggle({ name, checked, label, hint }: { name: string; checked: boolean; label: string; hint: string }) {
  return (
    <label style={{ display: "flex", gap: 12, alignItems: "flex-start", cursor: "pointer" }}>
      <input type="checkbox" name={name} defaultChecked={checked} style={{ marginTop: 2 }} />
      <span>
        <span style={{ display: "block", fontWeight: 600, fontSize: 14 }}>{label}</span>
        <span className="bt-muted" style={{ display: "block", fontSize: 12.5, marginTop: 2, lineHeight: 1.45 }}>{hint}</span>
      </span>
    </label>
  );
}

function Num({ name, label, unit, value, hint, min = 0 }: { name: string; label: string; unit: string; value: number; hint: string; min?: number }) {
  return (
    <label className="bt-field">
      <span>{label} <small>{unit}</small></span>
      <input className="bt-input mono" name={name} type="number" min={min} defaultValue={value} />
      <small>{hint}</small>
    </label>
  );
}

type Company = {
  name: string; contact: string | null; timezone: string;
  approach_radius_m: number; approach_eta_min: number; arrival_radius_m: number; arrival_dwell_s: number; position_stale_s: number;
  notify_on_approach: boolean; notify_on_board: boolean; notify_on_drop: boolean; notify_on_run_start: boolean;
  quiet_hours_start: string | null; quiet_hours_end: string | null; require_guardian_accounts: boolean; trail_retention_days: number;
};

export default async function SettingsPage() {
  const { data } = await createAdminClient().from("company").select("*").limit(1).maybeSingle();
  const c = (data ?? {}) as Partial<Company>;

  return (
    <section>
      <div className="bt-page-head bt-in">
        <div>
          <h1 className="bt-h1">Settings</h1>
          <p>How your company works, and when parents hear from you.</p>
        </div>
      </div>

      {UNREACHABLE && (
        <div role="alert" className="bt-in" style={{ display: "flex", gap: 10, background: "var(--stop-soft)", color: "#8f2a2a", borderRadius: 12, padding: "12px 14px", fontSize: 13.5, lineHeight: 1.5, marginBottom: 16 }}>
          <span style={{ marginTop: 2 }}><Icon name="signal" size={16} /></span>
          <span>
            <strong>Phones can&apos;t reach this server address</strong> (<code>{APP_URL}</code>): it only works on this computer, so the
            driver and parent apps won&apos;t connect. On the server, run <code>./bustracker hostname</code>, put the network address in{" "}
            <code>.env</code>, and run <code>./bustracker update</code>.
          </span>
        </div>
      )}

      <form action={updateCompany} className="bt-card bt-in bt-in-1" style={{ overflow: "hidden" }}>
        <Group icon="settings" title="Your company" hint="Parents see this name in their app.">
          <div className="bt-2col">
            <label className="bt-field"><span>Company name</span><input className="bt-input" name="name" defaultValue={c.name ?? ""} required /></label>
            <label className="bt-field"><span>Contact</span><input className="bt-input" name="contact" defaultValue={c.contact ?? ""} placeholder="Phone parents can call" /></label>
            <label className="bt-field">
              <span>Time zone</span>
              <input className="bt-input mono" name="timezone" defaultValue={c.timezone ?? "America/Guayaquil"} list="tz" />
              <datalist id="tz">
                {["America/Guayaquil", "America/Bogota", "America/Lima", "America/Mexico_City", "America/Santiago", "America/Argentina/Buenos_Aires", "Europe/Madrid"].map((z) => <option key={z} value={z} />)}
              </datalist>
              <small>Decides what &ldquo;today&rdquo; is for schedules.</small>
            </label>
          </div>
        </Group>

        <Group icon="bell" title="Alerts to parents" hint="What families are told about their own child. Sent by the parent app (v0.3).">
          <Toggle name="notify_on_run_start" checked={c.notify_on_run_start ?? true} label="The run has started" hint="When the bus sets off on a run their child rides." />
          <Toggle name="notify_on_approach" checked={c.notify_on_approach ?? true} label="The bus is getting close" hint="A heads-up a few minutes before it reaches their home." />
          <Toggle name="notify_on_board" checked={c.notify_on_board ?? true} label="Their child is on board" hint="When the bus leaves their stop with the child." />
          <Toggle name="notify_on_drop" checked={c.notify_on_drop ?? true} label="Their child was dropped off" hint="At school in the morning, at home in the afternoon." />
          <div className="bt-2col" style={{ maxWidth: 420 }}>
            <label className="bt-field"><span>Quiet from</span><input className="bt-input mono" type="time" name="quiet_hours_start" defaultValue={c.quiet_hours_start?.slice(0, 5) ?? ""} /></label>
            <label className="bt-field"><span>until</span><input className="bt-input mono" type="time" name="quiet_hours_end" defaultValue={c.quiet_hours_end?.slice(0, 5) ?? ""} /></label>
          </div>
          <small className="bt-muted" style={{ fontSize: 12.5, marginTop: -6 }}>No alerts during these hours. Leave empty for none.</small>
        </Group>

        <Group icon="home" title="Near home" hint="How close the bus must be to a child's home pin for each alert and for attendance.">
          <div className="bt-2col">
            <Num name="approach_radius_m" label="“Getting close” within" unit="metres" value={c.approach_radius_m ?? 800} hint="Distance that triggers the heads-up." min={100} />
            <Num name="approach_eta_min" label="or about" unit="minutes away" value={c.approach_eta_min ?? 5} hint="Whichever happens first." min={1} />
            <Num name="arrival_radius_m" label="“At the stop” within" unit="metres" value={c.arrival_radius_m ?? 60} hint="Close enough to count as at the home." min={10} />
            <Num name="arrival_dwell_s" label="for at least" unit="seconds" value={c.arrival_dwell_s ?? 15} hint="So driving past doesn't count as stopping." min={0} />
          </div>
        </Group>

        <Group icon="shield" title="Privacy" hint="Children's data stays on your server. These control what's kept and who can see it.">
          <Toggle
            name="require_guardian_accounts"
            checked={c.require_guardian_accounts ?? true}
            label="Parents need a verified account"
            hint="Recommended. Nobody sees a child's bus without signing in with the email you registered for them."
          />
          <div className="bt-2col">
            <Num name="trail_retention_days" label="Keep bus trails for" unit="days" value={c.trail_retention_days ?? 30} hint="Older GPS trails are deleted." min={1} />
            <Num name="position_stale_s" label="“No signal” after" unit="seconds" value={c.position_stale_s ?? 120} hint="A bus that hasn't reported this long shows as faded." min={30} />
          </div>
        </Group>

        <div style={{ padding: "16px 22px", background: "var(--field)", borderTop: "1px solid var(--border)" }}>
          <SubmitButton icon="check" done="Settings saved">Save settings</SubmitButton>
        </div>
      </form>
    </section>
  );
}
