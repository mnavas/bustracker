/* Shows the bus alerts when the parent page is closed. Nothing else: no caching. */
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("push", (e) => {
  let d = {};
  const en = (self.navigator.language || "es").startsWith("en");
  try { d = e.data.json(); } catch { /* shown with the default text */ }
  e.waitUntil(self.registration.showNotification(d.title || (en ? "School bus alert" : "Aviso del bus escolar"), {
    body: d.body || (en ? "Open the page to see it." : "Abre la página para verlo."), tag: d.tag, renotify: !!d.tag, icon: "/icon-192.png", badge: "/icon-192.png",
    vibrate: [120, 60, 120],
  }));
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((w) => {
    const open = w.find((c) => new URL(c.url).pathname.startsWith("/familia"));
    return open ? open.focus() : self.clients.openWindow("/familia");
  }));
});
