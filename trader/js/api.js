/* Acceso al panel: túnel de GitHub Pages, clave y rutas permitidas. */
(() => {
  "use strict";
  const enPages = /(^|\.)github\.io$/i.test(location.hostname);
  const archivo = "https://api.github.com/repos/NICK-CLAUDE/pagina-bot/contents/panel/tunel.txt";
  const copia = "https://nick-claude.github.io/pagina-bot/panel/tunel.txt";
  const leer = nombre => { try { return localStorage.getItem(nombre) || ""; } catch { return ""; } };
  const guardar = (nombre, valor) => { try { localStorage.setItem(nombre, valor); } catch {} };
  const RUTAS = /^(?:control|bots\.json|estado\.json|velas_(?:M3|M5|M15|H1|H4|D1)\.json|api\/(?:cuentas_manual|pendientes|operar|pendiente|simbolos|velas|journal|journal_nota)|api\/journal_img\/[^/?#]+)$/;

  function tunelValido(valor) {
    const url = valor.trim().replace(/\/$/, "");
    return /^https:\/\/[a-z0-9-]+\.trycloudflare\.com$/.test(url) ? url + "/" : "";
  }

  let base = enPages ? tunelValido(leer("panel_base")) : "";
  let clave = leer("panel_clave");
  const fragmento = new URLSearchParams(location.hash.slice(1));
  if (/^[\w-]+$/.test(fragmento.get("k") || "")) {
    clave = fragmento.get("k");
    guardar("panel_clave", clave);
    fragmento.delete("k");
    const resto = fragmento.toString();
    history.replaceState(null, "", location.pathname + location.search + (resto ? "#" + resto : ""));
  }

  let busqueda;
  let ultimaBusqueda = -Infinity;

  async function descubrir() {
    // Estos dos archivos son públicos y nunca reciben la clave del panel.
    for (const url of [archivo, copia + "?x=" + Date.now()]) {
      try {
        const res = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(9000) });
        if (!res.ok) continue;
        const texto = url === archivo ? atob((await res.json()).content) : await res.text();
        const nueva = tunelValido(texto);
        if (nueva && nueva !== base) { base = nueva; guardar("panel_base", base); return; }
      } catch {}
    }
  }

  function buscarTunel() {
    if (!enPages || busqueda || Date.now() - ultimaBusqueda < 90000) return busqueda;
    ultimaBusqueda = Date.now();
    busqueda = descubrir().finally(() => { busqueda = null; });
    return busqueda;
  }

  function error(mensaje, status = 0, sinConfirmar = false) {
    return Object.assign(new Error(mensaje), { status, sinConfirmar });
  }

  async function pedir(ruta, cuenta, cuerpo, params, blob) {
    const escribe = cuerpo !== undefined;
    if (!RUTAS.test(ruta)) throw error("La ruta del panel es inválida.");
    if (cuenta !== undefined && cuenta !== "10k" && cuenta !== "fp") throw error("Elegí una cuenta habilitada.");
    if (enPages && !base) await buscarTunel();
    if (enPages && !base) throw error("No se pudo encontrar el túnel del panel.");

    const q = new URLSearchParams(params || {});
    if (cuenta) q.set("cuenta", cuenta);
    const qs = q.toString();
    const destino = ruta + (qs ? "?" + qs : "");
    const cabeceras = { "X-Clave": clave };
    if (escribe) cabeceras["Content-Type"] = "application/json";

    const consultar = () => fetch((base || "/") + destino, {
      method: escribe ? "POST" : "GET", headers: cabeceras, cache: "no-store", redirect: "error",
      body: escribe ? JSON.stringify(cuerpo) : undefined,
      signal: AbortSignal.timeout(escribe ? 25000 : 9000)
    });

    const anterior = base;
    let res;
    try { res = await consultar(); } catch {}
    if (enPages && !escribe && (!res || res.status >= 500)) {
      await buscarTunel();
      if (base !== anterior) { try { res = await consultar(); } catch { res = null; } }
    }
    const sinRespuesta = ruta === "control" ? "Sin confirmación. Revisá el estado del bot antes de repetir." : escribe
      ? "Sin confirmación del servidor. Revisá las posiciones y pendientes antes de repetir."
      : "No se pudo comunicar con la PC.";
    if (!res) throw error(sinRespuesta, 0, escribe);
    if (blob) {
      if (!res.ok) throw error("El servidor respondió " + res.status + ".", res.status);
      return res.blob();
    }
    let datos;
    try { datos = await res.json(); } catch {}
    if (!res.ok || datos?.ok === false) {
      const motivo = res.status === 401 ? "Abrí el enlace del panel con acceso."
        : res.status === 404 ? "El servidor todavía no tiene esta función." : "El servidor respondió " + res.status + ".";
      const incierta = escribe && res.status >= 500;
      throw error(incierta ? sinRespuesta : datos?.mensaje || motivo, res.status, incierta);
    }
    if (datos == null || (escribe && datos.ok !== true)) {
      throw error(escribe ? sinRespuesta : "La respuesta del panel es inválida.", res.status, escribe);
    }
    return datos;
  }

  window.panelApi = {
    get: (ruta, cuenta, params) => pedir(ruta, cuenta, undefined, params),
    post: (ruta, cuenta, cuerpo) => pedir(ruta, cuenta, cuerpo),
    blob: ruta => pedir(ruta, undefined, undefined, undefined, true)
  };
})();
