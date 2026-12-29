"use client";

import { Icon } from "@/components/brand";

/** Shown when a page or a save fails: the message in plain words, and a way back. */
export default function DashboardError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const msg = error.message?.startsWith("No se pudo") ? error.message : "Algo falló en el servidor.";
  return (
    <section className="bt-card bt-card-pad bt-in" style={{ maxWidth: 560, margin: "40px auto", textAlign: "center", padding: "34px 28px" }}>
      <div className="bt-tile stop" style={{ margin: "0 auto 12px" }}><Icon name="signal" /></div>
      <h1 className="bt-h2" style={{ fontSize: 20 }}>No se pudo</h1>
      <p className="bt-muted" style={{ fontSize: 14.5, lineHeight: 1.55 }}>{msg}</p>
      <p className="bt-muted" style={{ fontSize: 12.5 }}>
        Si sigue pasando, revisa el servidor con <code>./bustracker status</code>.
      </p>
      <button className="bt-btn" onClick={reset} style={{ marginTop: 8 }}>Intentar de nuevo</button>
    </section>
  );
}
