// Liga Combate — cache sencilla. Sube CACHE a v2, v3... cada vez que publiques cambios.
const CACHE = "liga-v51";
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
