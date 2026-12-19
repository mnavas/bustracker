"use client";
/* eslint-disable @typescript-eslint/no-explicit-any */

import { useEffect, useRef } from "react";
import { addTiles, DEFAULT_CENTER, loadLeaflet, pinIcon, esc } from "@/lib/leaflet";

export interface MapStop {
  seq: number;
  name: string;
  lat: number;
  lng: number;
}

/** A route on the map: the school, and each leg's stops in order joined by a line. */
export default function RouteMap({
  school,
  legs,
  height = 380,
}: {
  school: { name: string; lat: number; lng: number } | null;
  legs: { leg: "to_school" | "from_school"; stops: MapStop[] }[];
  height?: number;
}) {
  const el = useRef<HTMLDivElement>(null);
  const key = JSON.stringify({ school, legs });

  useEffect(() => {
    let map: any;
    let cancelled = false;
    let ro: ResizeObserver | undefined;
    (async () => {
      const L = await loadLeaflet();
      if (cancelled || !el.current) return;
      map = L.map(el.current, { scrollWheelZoom: false }).setView(school ? [school.lat, school.lng] : DEFAULT_CENTER, 13);
      addTiles(L, map);
      // Redraw when the map is revealed (e.g. inside a panel that opens) or resized.
      ro = new ResizeObserver(() => map?.invalidateSize());
      ro.observe(el.current);
      const pts: [number, number][] = [];
      for (const { leg, stops } of legs) {
        const color = leg === "to_school" ? "#dda500" : "#4d63d6";
        const path: [number, number][] = stops.map((s) => [s.lat, s.lng]);
        // to school: homes in order, then school; from school: school, then homes in order
        const line = school
          ? leg === "to_school" ? [...path, [school.lat, school.lng]] : [[school.lat, school.lng], ...path]
          : path;
        if (line.length > 1) L.polyline(line, { color, weight: 4, opacity: 0.8, dashArray: leg === "from_school" ? "8 8" : undefined }).addTo(map);
        for (const s of stops) {
          L.marker([s.lat, s.lng], { icon: pinIcon(L, String(s.seq), leg === "to_school" ? "am" : "pm") })
            .addTo(map)
            .bindTooltip(`${s.seq}. ${esc(s.name)}`, { direction: "top", offset: [0, -14] });
          pts.push([s.lat, s.lng]);
        }
      }
      if (school) {
        L.marker([school.lat, school.lng], { icon: pinIcon(L, "▲", "school") }).addTo(map).bindTooltip(esc(school.name), { direction: "top", offset: [0, -14] });
        pts.push([school.lat, school.lng]);
      }
      if (pts.length > 1) map.fitBounds(L.latLngBounds(pts), { padding: [40, 40], maxZoom: 16 });
    })();
    return () => {
      cancelled = true;
      ro?.disconnect();
      map?.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return <div ref={el} style={{ height, borderRadius: 14, overflow: "hidden", border: "1px solid var(--border)" }} />;
}
