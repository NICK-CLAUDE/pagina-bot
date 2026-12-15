/* Arranque de la app y service worker (solo guarda la cáscara, nunca datos). */
(() => {
  "use strict";
  V.diario.init();
  V.terminal.iniciar().catch(e => { console.error(e); V.util.toast("No se pudo iniciar la terminal: " + e.message, true); });
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname);
  if ("serviceWorker" in navigator && (location.protocol === "https:" || local)) {
    navigator.serviceWorker.register("sw.js").catch(() => {});
  }
})();
