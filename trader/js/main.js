/* Arranque de la app y service worker (solo guarda la cáscara, nunca datos). */
(() => {
  "use strict";
  V.diario.init();
  // Menú lateral (escritorio): se pliega a solo íconos y recuerda el estado; "Operar" lleva al gráfico.
  const plegar = document.getElementById("btn-plegar"), guardar = v => { try { localStorage.setItem("vector_menu_plegado", v ? "1" : "0"); } catch {} };
  const plegado = (() => { try { return localStorage.getItem("vector_menu_plegado") === "1"; } catch { return false; } })();
  const aplicar = v => { document.body.classList.toggle("rail-min", v); plegar.setAttribute("aria-pressed", String(v)); plegar.setAttribute("aria-label", v ? "Mostrar menú" : "Ocultar menú"); plegar.querySelector("span").textContent = v ? "Mostrar" : "Ocultar"; };
  aplicar(plegado);
  plegar.onclick = () => { const v = !document.body.classList.contains("rail-min"); aplicar(v); guardar(v); setTimeout(() => window.dispatchEvent(new Event("resize")), 220); };
  document.getElementById("btn-operar").onclick = () => document.querySelector("#tabbar [data-vista=terminal]").click();
  V.terminal.iniciar().catch(e => { console.error(e); V.util.toast("No se pudo iniciar la terminal: " + e.message, true); });
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname);
  if ("serviceWorker" in navigator && (location.protocol === "https:" || local)) {
    navigator.serviceWorker.register("sw.js").catch(() => {});
  }
  // Aviso de versión nueva: compara version.txt (lo escribe publicar_pagina.sh) al abrir la app y al volver a ella.
  let ver = null, avisado = false;
  const actualizar = async () => {
    try {
      const urls = ["./", "index.html", "style.css", "inicio.css", "manifest.json", "sw.js", ...[...document.scripts].map(s => s.src).filter(Boolean)];
      await Promise.all(urls.map(u => fetch(u, { cache: "reload" }).catch(() => {})));
      const reg = await navigator.serviceWorker?.getRegistration();
      if (reg) await reg.unregister();
      if (window.caches && reg) await caches.delete("vector-shell-v4:" + reg.scope);
    } finally { location.reload(); }
  };
  const revisar = async () => {
    if (avisado) return;
    try {
      const r = await fetch("version.txt", { cache: "no-store" }); if (!r.ok) return;
      const v = (await r.text()).trim();
      ver = localStorage.getItem("vector_ver");
      if (!ver) { localStorage.setItem("vector_ver", v); return; }
      if (v !== ver) {
        avisado = true;
        const d = document.createElement("div"); d.className = "aviso-upd"; d.setAttribute("role", "alert");
        d.innerHTML = '<span>Versión nueva lista</span><button>Actualizar</button>';
        d.querySelector("button").onclick = e => { e.target.disabled = true; e.target.textContent = "Actualizando…"; localStorage.setItem("vector_ver", v); actualizar(); };
        document.body.append(d);
      }
    } catch {}
  };
  revisar();
  document.addEventListener("visibilitychange", () => { if (!document.hidden) revisar(); });
})();
