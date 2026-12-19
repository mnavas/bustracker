"use client";

import { Icon } from "@/components/brand";

/** Shown when a page or a save fails: the message in plain words, and a way back. */
export default function DashboardError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const msg = error.message?.startsWith("Couldn't") ? error.message : "Something went wrong on the server.";
  return (
    <section className="bt-card bt-card-pad bt-in" style={{ maxWidth: 560, margin: "40px auto", textAlign: "center", padding: "34px 28px" }}>
      <div className="bt-tile stop" style={{ margin: "0 auto 12px" }}><Icon name="signal" /></div>
      <h1 className="bt-h2" style={{ fontSize: 20 }}>That didn&apos;t work</h1>
      <p className="bt-muted" style={{ fontSize: 14.5, lineHeight: 1.55 }}>{msg}</p>
      <p className="bt-muted" style={{ fontSize: 12.5 }}>
        If it keeps happening, check the server with <code>./bustracker status</code>.
      </p>
      <button className="bt-btn" onClick={reset} style={{ marginTop: 8 }}>Try again</button>
    </section>
  );
}
