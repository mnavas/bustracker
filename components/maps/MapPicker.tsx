"use client";
/* eslint-disable @typescript-eslint/no-explicit-any */

import { useTx } from "@/components/lang";
import { useEffect, useRef, useState } from "react";
import { addTiles, DEFAULT_CENTER, loadLeaflet, pinIcon } from "@/lib/leaflet";
import { Icon } from "@/components/brand";

/**
 * Click the map (or drag the pin) to set a location. Writes `<prefix>_lat` and
 * `<prefix>_lng` hidden inputs for the surrounding form. Addresses are never sent
 * to an outside geocoding service: home locations are children's data.
 */
export default function MapPicker({
  prefix,
  lat,
  lng,
  center,
  kind = "home",
  height = 300,
}: {
  prefix: string;
  lat?: number | null;
  lng?: number | null;
  center?: [number, number] | null;
  kind?: "home" | "school";
  height?: number;
}) {
  const tx = useTx();
  const el = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<[number, number] | null>(lat != null && lng != null ? [lat, lng] : null);

  useEffect(() => {
    let map: any;
    let cancelled = false;
    let ro: ResizeObserver | undefined;
    (async () => {
      const L = await loadLeaflet();
      if (cancelled || !el.current) return;
      const start = pos ?? center ?? DEFAULT_CENTER;
      map = L.map(el.current, { scrollWheelZoom: false }).setView(start, pos ? 16 : 13);
      addTiles(L, map);
      // Redraw when the map is revealed (e.g. inside a panel that opens) or resized.
      ro = new ResizeObserver(() => map?.invalidateSize());
      ro.observe(el.current);
      const icon = pinIcon(L, kind === "home" ? "⌂" : "▲", kind);
      let marker: any = pos ? L.marker(pos, { icon, draggable: true }).addTo(map) : null;
      const place = (ll: { lat: number; lng: number }) => {
        const p: [number, number] = [Number(ll.lat.toFixed(6)), Number(ll.lng.toFixed(6))];
        setPos(p);
        if (!marker) {
          marker = L.marker(p, { icon, draggable: true }).addTo(map);
          marker.on("dragend", () => place(marker.getLatLng()));
        } else marker.setLatLng(p);
      };
      if (marker) marker.on("dragend", () => place(marker.getLatLng()));
      map.on("click", (e: any) => place(e.latlng));
    })();
    return () => {
      cancelled = true;
      ro?.disconnect();
      map?.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div style={{ display: "grid", gap: 8 }}>
      <div ref={el} style={{ height, borderRadius: 14, overflow: "hidden", border: "1px solid var(--border)" }} />
      <input type="hidden" name={`${prefix}_lat`} value={pos ? pos[0] : ""} />
      <input type="hidden" name={`${prefix}_lng`} value={pos ? pos[1] : ""} />
      <div style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 12.5 }} className="bt-muted">
        <Icon name="pin" size={14} />
        {pos ? (
          <span>
            {tx("Marcado en ", "Marked at ")}<span className="mono">{pos[0]}, {pos[1]}</span>{tx(". Arrastra la marca para ajustarla.", ". Drag the mark to adjust it.")}
          </span>
        ) : (
          <span>{tx("Toca en el mapa ", "Tap on the map ")}{kind === "home" ? tx("donde debe parar el bus para este estudiante", "where the bus should stop for this student") : tx("donde está el colegio", "where the school is")}.</span>
        )}
      </div>
    </div>
  );
}
