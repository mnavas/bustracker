import { getTx } from "@/lib/lang";
import type { Metadata } from "next";
import { BusMark } from "@/components/brand";
import { APPS_URL } from "@/lib/apps";

export async function generateMetadata(): Promise<Metadata> {
  const tx = await getTx();
  return { title: tx("Conductor · BusTracker", "Driver · BusTracker") };
}

/** Where a driver's pairing QR lands if it's opened with the phone camera instead of the app. */
export default async function ConductorPage({ searchParams }: { searchParams: Promise<{ code?: string }> }) {
  const tx = await getTx();
  const { code } = await searchParams;
  return (
    <main className="fm-gate">
      <div className="fm-gate-stage">
        <div className="fm-brand"><BusMark size={34} /><span>BusTracker</span></div>
        <div className="fm-road" aria-hidden><span /><span /><span /></div>
        <h1 className="fm-gate-title">{tx("Este código es para la app del conductor", "This code is for the driver's app")}</h1>
        <p className="fm-gate-sub">{tx("Abre ", "Open ")}<strong>BusTracker Conductor</strong>{tx(" y toca “Escanear el código”, o escríbelo a mano.", " and tap “Scan the code”, or type it in.")}</p>
      </div>
      <div className="fm-sheet">
        {code && <div className="fm-kv"><span>{tx("Tu código", "Your code")}</span><strong className="mono" style={{ fontSize: 22, letterSpacing: 1 }}>{code}</strong></div>}
        <a className="fm-btn" href={APPS_URL} target="_blank" rel="noreferrer" style={{ textDecoration: "none", margin: "16px 0" }}>{tx("Descargar la app para Android", "Download the app for Android")}</a>
        <p className="fm-small">{tx("¿Eres padre o madre? Usa el enlace de invitación que te dio la empresa.", "Are you a parent? Use the invitation link the company gave you.")}</p>
      </div>
    </main>
  );
}
