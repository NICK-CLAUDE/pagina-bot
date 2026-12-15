/* Service worker mínimo: guarda solo la cáscara de la app (archivos estáticos) para abrirla rápido y sin red.
   Nunca guarda datos de la API: esas rutas pasan siempre directo a la red. */
const CACHE = "vector-shell-v2";
const SHELL = ["./", "index.html", "style.css", "manifest.json", "lib/lightweight-charts.js", "js/api.js", "js/icons.js", "js/indicators.js",
  "js/chart.js", "js/chart-ind.js", "js/chart-extra.js", "js/terminal.js", "js/journal.js", "js/main.js", "icons/icon.svg", "icons/icon-192.png", "icons/apple-touch-icon.png"];
const esShell = url => url.origin === self.location.origin && !/\/(api\/|estado\.json|velas_)/.test(url.pathname);

self.addEventListener("install", e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).catch(() => {}).then(() => self.skipWaiting())); });
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== "GET" || !esShell(url)) return;
  // Primero la red (así siempre ves la última versión); sin red, la copia guardada.
  e.respondWith(fetch(req.mode === "navigate" ? req.url : req, { cache: "no-cache" }).then(res => {
    if (res.ok) { const copia = res.clone(); caches.open(CACHE).then(c => c.put(req, copia)); }
    return res;
  }).catch(() => caches.match(req).then(r => r || caches.match("index.html"))));
});
