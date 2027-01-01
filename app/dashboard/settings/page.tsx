import { officeLang, officeTx } from "@/lib/lang";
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
  const tx = await officeTx(), lang = await officeLang();
  const { data } = await createAdminClient().from("company").select("*").limit(1).maybeSingle();
  const c = (data ?? {}) as Partial<Company>;
  const appsQr = await QRCode.toDataURL(APPS_URL, { width: 264, margin: 2 });

  return (
    <section>
      <div className="bt-page-head bt-in">
        <div>
          <h1 className="bt-h1">{tx("Ajustes", "Settings")}</h1>
          <p>{tx("Cómo trabaja tu empresa y cuándo se avisa a las familias.", "How your company works and when families are told.")}</p>
        </div>
      </div>

      {UNREACHABLE && (
        <div role="alert" className="bt-in" style={{ display: "flex", gap: 10, background: "var(--stop-soft)", color: "#8f2a2a", borderRadius: 12, padding: "12px 14px", fontSize: 13.5, lineHeight: 1.5, marginBottom: 16 }}>
          <span style={{ marginTop: 2 }}><Icon name="signal" size={16} /></span>
          <span>
            <strong>{tx("Los teléfonos no pueden abrir esta dirección", "Phones can't open this address")}</strong> (<code>{APP_URL}</code>{tx("): solo funciona en esta computadora. Conductores, acompañantes y familias no podrán entrar. En el servidor, usa ", "): it only works on this computer. Drivers, companions and families won't be able to get in. On the server, use ")}<code>./bustracker hostname</code>{tx(" para ver la dirección de tu red, o", " to see your network address, or")}{" "}
            <code>./bustracker https tu-dominio.com</code>{tx(" para entrar desde internet.", " to get in from the internet.")}
          </span>
        </div>
      )}

      <form action={updateCompany} className="bt-card bt-in bt-in-1" style={{ overflow: "hidden" }}>
        <Group icon="settings" title={tx("Tu empresa", "Your company")} hint={tx("Las familias ven este nombre.", "Families see this name.")}>
          <div className="bt-2col">
            <label className="bt-field"><span>{tx("Nombre de la empresa", "Company name")}</span><input className="bt-input" name="name" defaultValue={c.name ?? ""} required /></label>
            <label className="bt-field"><span>{tx("Teléfono de la oficina", "Office phone")}</span><input className="bt-input" name="contact" defaultValue={c.contact ?? ""} placeholder={tx("El que las familias pueden llamar", "The one families can call")} /></label>
            <label className="bt-field">
              <span>{tx("Idioma", "Language")}</span>
              <select className="bt-input" name="language" defaultValue={lang}><option value="es">Español</option><option value="en">English</option></select>
              <small>{tx("El de este panel. Cada familia, conductor y acompañante lee en el idioma de su teléfono.", "For this dashboard. Each family, driver and companion reads in their phone's language.")}</small>
            </label>
            <label className="bt-field">
              <span>{tx("Zona horaria", "Time zone")}</span>
              <input className="bt-input mono" name="timezone" defaultValue={c.timezone ?? "America/Guayaquil"} list="tz" />
              <datalist id="tz">
                {["America/Guayaquil", "America/Bogota", "America/Lima", "America/Mexico_City", "America/Santiago", "America/Argentina/Buenos_Aires", "Europe/Madrid"].map((z) => <option key={z} value={z} />)}
              </datalist>
              <small>{tx("Decide qué día es “hoy” en los horarios.", "Decides which day is “today” in the schedules.")}</small>
            </label>
          </div>
        </Group>

        <Group icon="bell" title={tx("Avisos a las familias", "Alerts to families")} hint={tx("Qué se cuenta a cada familia, solo de sus propios hijos. Los avisos de seguridad (no subió, entrega sin confirmar) se envían siempre.", "What each family is told, only about their own children. Safety alerts (didn't get on, drop-off not confirmed) are always sent.")}>
          <Toggle name="notify_on_run_start" checked={c.notify_on_run_start ?? true} label={tx("El bus salió", "The bus left")} hint={tx("Cuando empieza un recorrido en el que viaja su hijo o hija.", "When a run their child rides on starts.")} />
          <Toggle name="notify_on_approach" checked={c.notify_on_approach ?? true} label={tx("El bus está cerca", "The bus is near")} hint={tx("Unos minutos antes de llegar a su casa.", "A few minutes before it reaches their home.")} />
          <Toggle name="notify_on_board" checked={c.notify_on_board ?? true} label={tx("Subió al bus", "Got on the bus")} hint={tx("Cuando el conductor o el acompañante lo confirma, o el bus para en su casa.", "When the driver or the companion confirms it, or the bus stops at their home.")} />
          <Toggle name="notify_on_drop" checked={c.notify_on_drop ?? true} label={tx("Llegó", "Arrived")} hint={tx("Al colegio en la mañana, a casa en la tarde.", "At school in the morning, home in the afternoon.")} />
          <div className="bt-2col" style={{ maxWidth: 420 }}>
            <label className="bt-field"><span>{tx("Silencio desde", "Quiet from")}</span><input className="bt-input mono" type="time" name="quiet_hours_start" defaultValue={c.quiet_hours_start?.slice(0, 5) ?? ""} /></label>
            <label className="bt-field"><span>{tx("hasta", "to")}</span><input className="bt-input mono" type="time" name="quiet_hours_end" defaultValue={c.quiet_hours_end?.slice(0, 5) ?? ""} /></label>
          </div>
          <small className="bt-muted" style={{ fontSize: 12.5, marginTop: -6 }}>{tx("En estas horas no se envía “el bus salió” ni “el bus está cerca”. Vacío: sin silencio.", "During these hours “the bus left” and “the bus is near” aren't sent. Empty: never quiet.")}</small>
        </Group>

        <Group icon="home" title={tx("Cerca de casa", "Near home")} hint={tx("A qué distancia de la casa se avisa y se anota la parada.", "How far from the home to send the alert and record the stop.")}>
          <div className="bt-2col">
            <Num name="approach_radius_m" label={tx("“Está cerca” a menos de", "“It's near” within")} unit={tx("metros", "metres")} value={c.approach_radius_m ?? 800} hint={tx("Distancia que dispara el aviso.", "Distance that sends the alert.")} min={100} />
            <Num name="approach_eta_min" label={tx("o a unos", "or about")} unit={tx("minutos", "minutes")} value={c.approach_eta_min ?? 5} hint={tx("Lo que pase primero.", "Whichever happens first.")} min={1} />
            <Num name="arrival_radius_m" label={tx("“Paró en la casa” a menos de", "“Stopped at the home” within")} unit={tx("metros", "metres")} value={c.arrival_radius_m ?? 60} hint={tx("Lo bastante cerca para contar como parada.", "Close enough to count as a stop.")} min={10} />
            <Num name="arrival_dwell_s" label={tx("durante al menos", "for at least")} unit={tx("segundos", "seconds")} value={c.arrival_dwell_s ?? 15} hint={tx("Para que pasar de largo no cuente.", "So that driving past doesn't count.")} min={0} />
          </div>
        </Group>

        <Group icon="shield" title={tx("Privacidad", "Privacy")} hint={tx("Los datos de los estudiantes se quedan en tu servidor. Aquí decides cuánto se guardan.", "The students' data stays on your server. Here you decide how much is kept.")}>
          <div className="bt-2col">
            <Num name="trail_retention_days" label={tx("Guardar los trayectos", "Keep the trails")} unit={tx("días", "days")} value={c.trail_retention_days ?? 30} hint={tx("Los trayectos GPS más antiguos se borran solos. El registro de quién subió y bajó se conserva.", "Older GPS trails are deleted by themselves. The record of who got on and off is kept.")} min={1} />
            <Num name="position_stale_s" label={tx("“Sin señal” después de", "“No signal” after")} unit={tx("segundos", "seconds")} value={c.position_stale_s ?? 120} hint={tx("El bus sale en gris si no reporta en este tiempo.", "The bus turns grey if it doesn't report in this time.")} min={30} />
          </div>
        </Group>

        <div style={{ padding: "16px 22px", background: "var(--field)", borderTop: "1px solid var(--border)" }}>
          <SubmitButton icon="check" pending={tx("Guardando…", "Saving…")} done={tx("Guardado", "Saved")}>{tx("Guardar", "Save")}</SubmitButton>
        </div>
      </form>

      {/* The phone apps: one page to download both, always the newest version */}
      <div id="apps" className="bt-card bt-card-pad bt-in bt-in-2" style={{ marginTop: 18 }}>
        <div style={{ display: "flex", gap: 22, flexWrap: "wrap", alignItems: "center" }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={appsQr} alt={tx("QR para descargar las apps", "QR to download the apps")} width={132} height={132} style={{ display: "block", borderRadius: 10, border: "1px solid var(--border)" }} />
          <div style={{ flex: "1 1 300px", display: "grid", gap: 14 }}>
            <div>
              <h2 className="bt-h2" style={{ margin: 0 }}>{tx("Apps para el teléfono", "Phone apps")}</h2>
              <p className="bt-muted" style={{ margin: "4px 0 0", fontSize: 14, lineHeight: 1.5 }}>{tx("Escanea este código con el teléfono, o abre la página. Son gratis y para Android; no están en Google Play.", "Scan this code with the phone, or open the page. They're free and for Android; they aren't on Google Play.")}</p>
            </div>
            <div style={{ display: "flex", gap: 18, flexWrap: "wrap" }}>
              <div style={{ flex: "1 1 240px" }}>
                <div style={{ fontWeight: 700, fontSize: 15 }}>BusTracker Conductor</div>
                <div className="bt-muted" style={{ fontSize: 13.5, lineHeight: 1.5, marginTop: 2 }}>{tx("La necesita el conductor para el mapa en vivo. Después, vincula su teléfono en Buses y personal → Conductores.", "The driver needs it for the live map. Then link their phone in Buses and staff → Drivers.")}</div>
              </div>
              <div style={{ flex: "1 1 240px" }}>
                <div style={{ fontWeight: 700, fontSize: 15 }}>BusTracker Familia</div>
                <div className="bt-muted" style={{ fontSize: 13.5, lineHeight: 1.5, marginTop: 2 }}>{tx("Opcional: las familias también pueden usar la página web de su invitación.", "Optional: families can also use the web page in their invitation.")}</div>
              </div>
            </div>
            <div><a className="bt-btn-ghost" href={APPS_URL} target="_blank" rel="noreferrer">{tx("Descargar las apps", "Download the apps")}</a></div>
          </div>
        </div>
      </div>
    </section>
  );
}
