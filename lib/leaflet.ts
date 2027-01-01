"use client";
/* eslint-disable @typescript-eslint/no-explicit-any */

/** Load Leaflet (and its CSS, from the CDN) on demand, in the browser only. */
export async function loadLeaflet(): Promise<any> {
  if (!document.getElementById("leaflet-css")) {
    const link = document.createElement("link");
    link.id = "leaflet-css";
    link.rel = "stylesheet";
    link.href = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css";
    document.head.appendChild(link);
  }
  return (await import("leaflet")).default;
}

/** OpenStreetMap tiles, softened so our markers lead. */
export function addTiles(L: any, map: any) {
  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    attribution: "© OpenStreetMap",
    maxZoom: 19,
    className: "bt-tiles",
    // OpenStreetMap blocks maps that don't say which site asks. Only the server's address is sent,
    // never the page: invitation codes travel in the link (next.config.ts hides it everywhere else).
    referrerPolicy: "strict-origin-when-cross-origin",
  }).addTo(map);
}

/** Where to look when there's nothing to show yet (Guayaquil). */
export const DEFAULT_CENTER: [number, number] = [-2.17, -79.9];

export function pinIcon(L: any, html: string, cls = "") {
  return L.divIcon({ html: `<div class="bt-pin ${cls}">${html}</div>`, className: "", iconSize: [0, 0] });
}

/** Leaflet popups and tooltips take HTML: escape any name before putting it in one. */
export const esc = (t: string) => String(t).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
