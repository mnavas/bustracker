import QRCode from "qrcode";
import { createAdminClient } from "@/lib/supabase/admin";
import { updateCompany } from "@/lib/actions";
import { Icon, type IconName } from "@/components/brand";
import { SubmitButton } from "@/components/forms";
import { APPS_URL } from "@/lib/apps";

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
  quiet_hours_start: string | null; quiet_hours_end: string | null; trail_retention_days: number;
};

export default async function SettingsPage() {
  const { data } = await createAdminClient().from("company").select("*").limit(1).maybeSingle();
  const c = (data ?? {}) as Partial<Company>;
  const appsQr = await QRCode.toDataURL(APPS_URL, { width: 264, margin: 2 });

  return (
    <section>
      <div className="bt-page-head bt-in">
        <div>
          <h1 className="bt-h1">Ajustes</h1>
          <p>Cómo trabaja tu empresa y cuándo se avisa a las familias.</p>
        </div>
      </div>

      {UNREACHABLE && (
        <div role="alert" className="bt-in" style={{ display: "flex", gap: 10, background: "var(--stop-soft)", color: "#8f2a2a", borderRadius: 12, padding: "12px 14px", fontSize: 13.5, lineHeight: 1.5, marginBottom: 16 }}>
          <span style={{ marginTop: 2 }}><Icon name="signal" size={16} /></span>
          <span>
            <strong>Los teléfonos no pueden abrir esta dirección</strong> (<code>{APP_URL}</code>): solo funciona en esta computadora. Conductores, acompañantes y
            familias no podrán entrar. En el servidor, usa <code>./bustracker hostname</code> para ver la dirección de tu red, o{" "}
            <code>./bustracker https tu-dominio.com</code> para entrar desde internet.
          </span>
        </div>
      )}

      <form action={updateCompany} className="bt-card bt-in bt-in-1" style={{ overflow: "hidden" }}>
        <Group icon="settings" title="Tu empresa" hint="Las familias ven este nombre.">
          <div className="bt-2col">
            <label className="bt-field"><span>Nombre de la empresa</span><input className="bt-input" name="name" defaultValue={c.name ?? ""} required /></label>
            <label className="bt-field"><span>Teléfono de la oficina</span><input className="bt-input" name="contact" defaultValue={c.contact ?? ""} placeholder="El que las familias pueden llamar" /></label>
            <label className="bt-field">
              <span>Zona horaria</span>
              <input className="bt-input mono" name="timezone" defaultValue={c.timezone ?? "America/Guayaquil"} list="tz" />
              <datalist id="tz">
                {["America/Guayaquil", "America/Bogota", "America/Lima", "America/Mexico_City", "America/Santiago", "America/Argentina/Buenos_Aires", "Europe/Madrid"].map((z) => <option key={z} value={z} />)}
              </datalist>
              <small>Decide qué día es “hoy” en los horarios.</small>
            </label>
          </div>
        </Group>

        <Group icon="bell" title="Avisos a las familias" hint="Qué se cuenta a cada familia, solo de sus propios niños. Los avisos de seguridad (no subió, entrega sin confirmar) se envían siempre.">
          <Toggle name="notify_on_run_start" checked={c.notify_on_run_start ?? true} label="El bus salió" hint="Cuando empieza un recorrido en el que viaja su niño." />
          <Toggle name="notify_on_approach" checked={c.notify_on_approach ?? true} label="El bus está cerca" hint="Unos minutos antes de llegar a su casa." />
          <Toggle name="notify_on_board" checked={c.notify_on_board ?? true} label="Su niño subió" hint="Cuando el conductor o el acompañante lo confirma, o el bus para en su casa." />
          <Toggle name="notify_on_drop" checked={c.notify_on_drop ?? true} label="Su niño llegó" hint="Al colegio en la mañana, a casa en la tarde." />
          <div className="bt-2col" style={{ maxWidth: 420 }}>
            <label className="bt-field"><span>Silencio desde</span><input className="bt-input mono" type="time" name="quiet_hours_start" defaultValue={c.quiet_hours_start?.slice(0, 5) ?? ""} /></label>
            <label className="bt-field"><span>hasta</span><input className="bt-input mono" type="time" name="quiet_hours_end" defaultValue={c.quiet_hours_end?.slice(0, 5) ?? ""} /></label>
          </div>
          <small className="bt-muted" style={{ fontSize: 12.5, marginTop: -6 }}>En estas horas no se envía “el bus salió” ni “el bus está cerca”. Vacío: sin silencio.</small>
        </Group>

        <Group icon="home" title="Cerca de casa" hint="A qué distancia de la casa se avisa y se anota la parada.">
          <div className="bt-2col">
            <Num name="approach_radius_m" label="“Está cerca” a menos de" unit="metros" value={c.approach_radius_m ?? 800} hint="Distancia que dispara el aviso." min={100} />
            <Num name="approach_eta_min" label="o a unos" unit="minutos" value={c.approach_eta_min ?? 5} hint="Lo que pase primero." min={1} />
            <Num name="arrival_radius_m" label="“Paró en la casa” a menos de" unit="metros" value={c.arrival_radius_m ?? 60} hint="Lo bastante cerca para contar como parada." min={10} />
            <Num name="arrival_dwell_s" label="durante al menos" unit="segundos" value={c.arrival_dwell_s ?? 15} hint="Para que pasar de largo no cuente." min={0} />
          </div>
        </Group>

        <Group icon="shield" title="Privacidad" hint="Los datos de los niños se quedan en tu servidor. Aquí decides cuánto se guardan.">
          <div className="bt-2col">
            <Num name="trail_retention_days" label="Guardar los trayectos" unit="días" value={c.trail_retention_days ?? 30} hint="Los trayectos GPS más antiguos se borran solos. El registro de quién subió y bajó se conserva." min={1} />
            <Num name="position_stale_s" label="“Sin señal” después de" unit="segundos" value={c.position_stale_s ?? 120} hint="El bus sale en gris si no reporta en este tiempo." min={30} />
          </div>
        </Group>

        <div style={{ padding: "16px 22px", background: "var(--field)", borderTop: "1px solid var(--border)" }}>
          <SubmitButton icon="check" pending="Guardando…" done="Guardado">Guardar</SubmitButton>
        </div>
      </form>

      {/* The phone apps: one page to download both, always the newest version */}
      <div id="apps" className="bt-card bt-card-pad bt-in bt-in-2" style={{ marginTop: 18 }}>
        <div style={{ display: "flex", gap: 22, flexWrap: "wrap", alignItems: "center" }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={appsQr} alt="QR para descargar las apps" width={132} height={132} style={{ display: "block", borderRadius: 10, border: "1px solid var(--border)" }} />
          <div style={{ flex: "1 1 300px", display: "grid", gap: 14 }}>
            <div>
              <h2 className="bt-h2" style={{ margin: 0 }}>Apps para el teléfono</h2>
              <p className="bt-muted" style={{ margin: "4px 0 0", fontSize: 14, lineHeight: 1.5 }}>Escanea este código con el teléfono, o abre la página. Son gratis y para Android; no están en Google Play.</p>
            </div>
            <div style={{ display: "flex", gap: 18, flexWrap: "wrap" }}>
              <div style={{ flex: "1 1 240px" }}>
                <div style={{ fontWeight: 700, fontSize: 15 }}>BusTracker Conductor</div>
                <div className="bt-muted" style={{ fontSize: 13.5, lineHeight: 1.5, marginTop: 2 }}>La necesita el conductor para el mapa en vivo. Después, vincula su teléfono en Buses y personal → Conductores.</div>
              </div>
              <div style={{ flex: "1 1 240px" }}>
                <div style={{ fontWeight: 700, fontSize: 15 }}>BusTracker Familia</div>
                <div className="bt-muted" style={{ fontSize: 13.5, lineHeight: 1.5, marginTop: 2 }}>Opcional: las familias también pueden usar la página web de su invitación.</div>
              </div>
            </div>
            <div><a className="bt-btn-ghost" href={APPS_URL} target="_blank" rel="noreferrer">Descargar las apps</a></div>
          </div>
        </div>
      </div>
    </section>
  );
}
