"use client";
/* eslint-disable @typescript-eslint/no-explicit-any */
import { useTx } from "@/components/lang";
import { useEffect, useRef } from "react";
import { addTiles, loadLeaflet } from "@/lib/leaflet";

/** Where a run went. */
export default function TrailMap({ points }: { points: { lat: number; lng: number }[] }) {
  const tx = useTx();
  const el = useRef<HTMLDivElement>(null);
  const key = `${points.length}|${points[0]?.lat}|${points[points.length - 1]?.lng}`;
  useEffect(() => {
    let map: any, off = false;
    (async () => {
      const L = await loadLeaflet();
      if (off || !el.current) return;
      const line = points.map((p) => [p.lat, p.lng]);
      map = L.map(el.current, { scrollWheelZoom: false }).setView(line[0], 14);
      addTiles(L, map);
      L.polyline(line, { color: "#4d63d6", weight: 5, opacity: 0.85 }).addTo(map);
      L.circleMarker(line[0], { radius: 8, color: "#fff", weight: 3, fillColor: "#18925c", fillOpacity: 1 }).addTo(map).bindTooltip(tx("Salió", "Left"));
      L.circleMarker(line[line.length - 1], { radius: 8, color: "#fff", weight: 3, fillColor: "#b42318", fillOpacity: 1 }).addTo(map).bindTooltip(tx("Terminó", "Ended"));
      map.fitBounds(L.latLngBounds(line), { padding: [30, 30], maxZoom: 16 });
    })();
    return () => { off = true; map?.remove(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return <div ref={el} style={{ height: 380, borderRadius: 14, overflow: "hidden", border: "1px solid var(--border)" }} role="img" aria-label={tx("Mapa del trayecto", "Map of the trail")} />;
}
