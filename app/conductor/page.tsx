import type { Metadata } from "next";
import { BusMark } from "@/components/brand";
import { APPS_URL } from "@/lib/apps";

export const metadata: Metadata = { title: "Conductor · BusTracker" };

/** Where a driver's pairing QR lands if it's opened with the phone camera instead of the app. */
export default async function ConductorPage({ searchParams }: { searchParams: Promise<{ code?: string }> }) {
  const { code } = await searchParams;
  return (
    <main className="fm-gate">
      <div className="fm-gate-stage">
        <div className="fm-brand"><BusMark size={34} /><span>BusTracker</span></div>
        <div className="fm-road" aria-hidden><span /><span /><span /></div>
        <h1 className="fm-gate-title">Este código es para la app del conductor</h1>
        <p className="fm-gate-sub">Abre <strong>BusTracker Conductor</strong> y toca “Escanear el código”, o escríbelo a mano.</p>
      </div>
      <div className="fm-sheet">
        {code && <div className="fm-kv"><span>Tu código</span><strong className="mono" style={{ fontSize: 22, letterSpacing: 1 }}>{code}</strong></div>}
        <a className="fm-btn" href={APPS_URL} target="_blank" rel="noreferrer" style={{ textDecoration: "none", margin: "16px 0" }}>Descargar la app para Android</a>
        <p className="fm-small">¿Eres padre o madre? Usa el enlace de invitación que te dio la empresa.</p>
      </div>
    </main>
  );
}
