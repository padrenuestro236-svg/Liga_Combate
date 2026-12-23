// Liga Combate — cache sencilla. Sube CACHE a v2, v3... cada vez que publiques cambios.
const CACHE = "liga-v53";
const BASE = ["./", "./index.html", "./app.js", "./manager.js", "./motor.js",
              "./manifest.json", "./icon-192.png", "./icon-512.png", "./icon-180.png", "./octagono.webp"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(BASE)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", e => {
  e.waitUntil(caches.keys()
    .then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// La red manda; la cache solo salva si no hay cobertura.
// Nunca se cachean las llamadas a Supabase: los datos han de ser frescos.
self.addEventListener("fetch", e => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET") return;
  if (url.origin !== location.origin) return;
  e.respondWith(
    fetch(e.request)
      .then(r => {
        const copia = r.clone();
        caches.open(CACHE).then(c => c.put(e.request, copia)).catch(() => {});
        return r;
      })
      .catch(() => caches.match(e.request).then(r => r || caches.match("./index.html")))
  );
});

// ---------------------------------------------------------------------
//  Los avisos. Llegan aunque la app esté cerrada: el navegador despierta
//  esto solo para enseñarlos. En el iPhone hace falta tener la app
//  añadida a la pantalla de inicio, si no, iOS no los deja pasar.
// ---------------------------------------------------------------------
self.addEventListener("push", e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (x) { d = { cuerpo: e.data && e.data.text() }; }
  const titulo = d.titulo || "Liga Combate";
  e.waitUntil(self.registration.showNotification(titulo, {
    body: d.cuerpo || "",
    icon: "./icon-192.png",
    badge: "./icon-192.png",
    tag: d.tag || "liga",
    renotify: false,
    data: { ir: d.ir || "./" }
  }));
});

// Al tocarlo: si la app ya está abierta, la traemos al frente; si no, se abre.
self.addEventListener("notificationclick", e => {
  e.notification.close();
  const ir = (e.notification.data && e.notification.data.ir) || "./";
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(ls => {
    for (const c of ls) if ("focus" in c) return c.focus();
    if (self.clients.openWindow) return self.clients.openWindow(ir);
  }));
});
