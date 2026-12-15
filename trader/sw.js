/* Service worker mínimo: guarda solo la cáscara de la app (archivos estáticos) para abrirla rápido y sin red.
   Nunca guarda datos de la API: esas rutas pasan siempre directo a la red. */
const CACHE = "vector-shell-v4:" + self.registration.scope;
const SHELL = ["./", "index.html", "style.css", "inicio.css", "manifest.json", "lib/lightweight-charts.js", "js/api.js", "js/icons.js", "js/indicators.js",
  "js/chart.js", "js/chart-ind.js", "js/chart-extra.js", "js/terminal.js", "js/inicio.js", "js/journal.js", "js/main.js", "icons/icon.svg", "icons/icon-192.png", "icons/icon-512.png", "icons/apple-touch-icon.png"];
const archivos = new Set(SHELL.map(p => new URL(p, self.registration.scope).href));

self.addEventListener("install", e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener("activate", e => {
  e.waitUntil(caches.delete("vector-shell-v2").then(() => self.clients.claim()));
});
self.addEventListener("fetch", e => {
  const req = e.request, url = new URL(req.url);
  url.search = "";
  if (req.method !== "GET" || !archivos.has(url.href)) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    let res;
    try { res = await fetch(req); }
    catch (err) { return await cache.match(url.href) || Promise.reject(err); }
    if (res.ok && !res.redirected) e.waitUntil(cache.put(url.href, res.clone()));
    return res;
  })());
});
