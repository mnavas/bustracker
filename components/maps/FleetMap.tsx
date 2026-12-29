"use client";
/* eslint-disable @typescript-eslint/no-explicit-any */

import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/brand";
import { addTiles, loadLeaflet, esc } from "@/lib/leaflet";

interface Pos {
  bus_id: string;
  plate: string;
  lat: number;
  lng: number;
  speed: number | null;
  on_run: boolean;
  route_name: string | null;
  leg: string | null;
  updated_at: string;
}
interface SchoolPt { id: string; name: string; lat: number; lng: number }

/** "Sin señal" after this long without a report (Settings → Privacy); updated from the API. */
let STALE_MS = 120_000;
const POLL_MS = 4000;

function state(p: Pos): "run" | "idle" | "stale" {
  if (Date.now() - new Date(p.updated_at).getTime() > STALE_MS) return "stale";
  return p.on_run ? "run" : "idle";
}
function ago(iso: string) {
  const s = Math.round((Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return `hace ${s} s`;
  const m = Math.round(s / 60);
  return m < 60 ? `hace ${m} min` : `hace ${Math.round(m / 60)} h`;
}
const LABEL = { run: "En ruta", idle: "Fuera de ruta", stale: "Sin señal" } as const;
const CHIP = { run: "yellow", idle: "", stale: "" } as const;
const LEG = { to_school: "ida al colegio", from_school: "regreso a casa" } as Record<string, string>;

export default function FleetMap() {
  const mapEl = useRef<HTMLDivElement>(null);
  const mapRef = useRef<any>(null);
  const markers = useRef<Record<string, any>>({});
  const LRef = useRef<any>(null);
  const fitted = useRef(false);
  const [list, setList] = useState<Pos[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [, tick] = useState(0);

  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setInterval> | undefined;

    (async () => {
      const L = await loadLeaflet();
      if (cancelled || !mapEl.current) return;
      LRef.current = L;

      if (!mapRef.current) {
        mapRef.current = L.map(mapEl.current, { zoomControl: false }).setView([-2.17, -79.9], 13);
        L.control.zoom({ position: "bottomright" }).addTo(mapRef.current);
        addTiles(L, mapRef.current);
      }
      let schoolsDrawn = false;
      const drawSchools = (schools: SchoolPt[]) => {
        if (schoolsDrawn) return;
        schoolsDrawn = true;
        for (const sc of schools) {
          L.marker([sc.lat, sc.lng], { icon: L.divIcon({ html: '<div class="bt-pin school">▲</div>', className: "", iconSize: [0, 0] }) })
            .addTo(mapRef.current)
            .bindTooltip(sc.name, { direction: "top", offset: [0, -16] });
        }
      };

      const render = (positions: Pos[]) => {
        const map = mapRef.current;
        const seen = new Set<string>();
        for (const p of positions) {
          seen.add(p.bus_id);
          const st = state(p);
          const html = `<div class="bt-pin bus ${st === "idle" ? "idle" : ""} ${st === "stale" ? "stale" : ""}"><span class="bt-dot" style="color:${st === "run" ? "#18925c" : "#8f99b8"}"></span>${esc(p.plate)}</div>`;
          const icon = L.divIcon({ html, className: "", iconSize: [0, 0] });
          const popup = `<b style="font-family:var(--font-mono)">${esc(p.plate)}</b><br>${p.on_run && p.route_name ? `${esc(p.route_name)}, ${LEG[p.leg ?? ""] ?? ""}` : LABEL[st]}${p.speed ? ` · ${Math.round(Number(p.speed))} km/h` : ""}<br><span style="color:#66708a">Visto ${ago(p.updated_at)}</span>`;
          if (markers.current[p.bus_id]) {
            markers.current[p.bus_id].setLatLng([p.lat, p.lng]).setIcon(icon).setPopupContent(popup);
          } else {
            markers.current[p.bus_id] = L.marker([p.lat, p.lng], { icon }).addTo(map).bindPopup(popup);
          }
        }
        for (const id of Object.keys(markers.current)) {
          if (!seen.has(id)) {
            map.removeLayer(markers.current[id]);
            delete markers.current[id];
          }
        }
        // First time we see buses, frame them all.
        if (!fitted.current && positions.length > 0) {
          fitted.current = true;
          const b = L.latLngBounds(positions.map((p) => [p.lat, p.lng]));
          map.fitBounds(b, { padding: [60, 60], maxZoom: 15 });
        }
        setList(positions);
      };

      const poll = async () => {
        try {
          const res = await fetch("/api/fleet/positions", { cache: "no-store" });
          if (res.status === 401) {
            setError("Tu sesión terminó. Recarga la página y vuelve a entrar.");
            return;
          }
          if (!res.ok) {
            setError("No se pudo cargar la posición de los buses. Reintentando…");
            return;
          }
          const { positions, schools, staleSeconds } = await res.json();
          if (staleSeconds) STALE_MS = staleSeconds * 1000;
          setError(null);
          if (!cancelled) {
            drawSchools(schools as SchoolPt[]);
            render(positions as Pos[]);
          }
        } catch {
          setError("Sin conexión con el servidor. Reintentando…");
        }
      };

      await poll();
      timer = setInterval(poll, POLL_MS);
    })();

    const clock = setInterval(() => tick((n) => n + 1), 5000);
    return () => {
      cancelled = true;
      if (timer) clearInterval(timer);
      clearInterval(clock);
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
      markers.current = {};
    };
  }, []);

  function focus(p: Pos) {
    mapRef.current?.flyTo([p.lat, p.lng], 16, { duration: 0.8 });
    markers.current[p.bus_id]?.openPopup();
  }
  function fitAll() {
    const ps = list ?? [];
    if (!mapRef.current || ps.length === 0) return;
    const L = LRef.current;
    if (L) mapRef.current.fitBounds(L.latLngBounds(ps.map((p) => [p.lat, p.lng])), { padding: [60, 60], maxZoom: 15 });
  }

  const order = { run: 0, idle: 1, stale: 2 };
  const sorted = [...(list ?? [])].sort((a, b) => order[state(a)] - order[state(b)] || a.plate.localeCompare(b.plate));
  const counts = { run: 0, idle: 0, stale: 0 };
  for (const p of list ?? []) counts[state(p)]++;

  return (
    <div className="bt-map-wrap">
      <div className="bt-map-frame">
        <div ref={mapEl} style={{ position: "absolute", inset: 0 }} />
        <div className="bt-map-legend">
          <span><span className="bt-dot" style={{ color: "#f6b900" }} /> En ruta {counts.run}</span>
          <span><span className="bt-dot" style={{ color: "#fff" }} /> Parados {counts.idle}</span>
          <span><span className="bt-dot" style={{ color: "#8f99b8" }} /> Sin señal {counts.stale}</span>
          <span><span style={{ color: "#f6b900", fontSize: 11 }}>▲</span> Colegio</span>
        </div>
        {error && <div className="bt-map-error" role="alert">{error}</div>}
      </div>

      <aside className="bt-map-side bt-stage">
        <div style={{ position: "relative", zIndex: 1, display: "flex", alignItems: "center", justifyContent: "space-between", padding: "16px 16px 10px" }}>
          <div>
            <div className="bt-eyebrow" style={{ color: "var(--street-muted)" }}>Buses con señal</div>
            <div className="bt-meter" style={{ fontSize: 30, color: "var(--accent)", lineHeight: 1.1 }}>{list ? list.length : "–"}</div>
          </div>
          <button type="button" onClick={fitAll} className="bt-toggle" title="Ver todos los buses">
            <Icon name="overview" size={14} /> Ver todos
          </button>
        </div>
        <div style={{ position: "relative", zIndex: 1, overflowY: "auto", padding: "0 8px 12px", flex: 1 }}>
          {list === null ? (
            <div style={{ padding: 16, color: "var(--street-muted)", fontSize: 13 }}>Cargando…</div>
          ) : list.length === 0 ? (
            <div style={{ padding: "20px 12px", color: "var(--street-muted)", fontSize: 13.5, lineHeight: 1.5 }}>
              <div style={{ color: "var(--accent)", marginBottom: 8 }}><Icon name="bus" size={26} /></div>
              Ningún bus ha reportado todavía. Aparecen aquí cuando un conductor empieza un recorrido en su app.
            </div>
          ) : (
            sorted.map((p) => {
              const st = state(p);
              return (
                <button key={p.bus_id} type="button" onClick={() => focus(p)} className="bt-map-item">
                  <span className="bt-plate" style={{ transform: "scale(.92)", transformOrigin: "left" }}>{p.plate}</span>
                  <span style={{ marginLeft: "auto", textAlign: "right" }}>
                    <span className={`bt-chip ${CHIP[st]}`} style={st !== "run" ? { background: "#1f2b52", color: "#8f99b8" } : undefined}>
                      {LABEL[st]}
                    </span>
                    <span style={{ display: "block", fontSize: 11.5, color: "var(--street-muted)", marginTop: 4 }}>
                      {p.on_run && p.route_name ? `${p.route_name} · ` : ""}{p.speed ? `${Math.round(Number(p.speed))} km/h · ` : ""}{ago(p.updated_at)}
                    </span>
                  </span>
                </button>
              );
            })
          )}
        </div>
        <div style={{ position: "relative", zIndex: 1, padding: "10px 16px 14px", fontSize: 11.5, color: "var(--street-muted)", borderTop: "1px solid var(--asphalt-line)" }}>
          <span className="bt-dot live" style={{ display: "inline-block", color: "#4fd197", marginRight: 7, verticalAlign: "middle" }} />
          En vivo · cada {POLL_MS / 1000} s
        </div>
      </aside>
    </div>
  );
}
