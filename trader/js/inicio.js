/* Resumen de cuentas y control individual de los bots. */
(() => {
  "use strict";
  const { el, dom, nf, usd, modal, toast, IDS, ACC, SHIFT } = V.util;
  const raiz = el("vista-inicio");
  const resumenes = dom("div", null, "inicio-resumenes");
  const avisos = dom("section", null, "inicio-avisos");
  const grupos = dom("div", null, "inicio-grupos");
  const fecha = dom("time");
  const fechaAR = new Intl.DateTimeFormat("es-AR", { day: "numeric", month: "long", timeZone: "America/Argentina/Buenos_Aires" });
  const cab = dom("header", null, "inicio-cab");
  cab.append(dom("h1", "Mis cuentas"), fecha);
  const seccionBots = dom("section", null, "inicio-bots");
  seccionBots.append(dom("h2", "Bots"), grupos);
  const pestanas = dom("div", null, "inicio-pestanas"); pestanas.setAttribute("role", "tablist"); pestanas.setAttribute("aria-label", "Cuenta");
  const guardada = (() => { try { return localStorage.getItem("vector_inicio_cuenta"); } catch { return null; } })();
  let sel = ["fp", "10k"].includes(guardada) ? guardada : "fp";
  for (const id of ["fp", "10k"]) {
    const b = dom("button", ACC[id], "inicio-pestana"); b.type = "button"; b.dataset.pestana = id; b.setAttribute("role", "tab");
    b.onclick = () => { sel = id; try { localStorage.setItem("vector_inicio_cuenta", id); } catch {} pintar(cuentas, vigente); };
    pestanas.append(b);
  }
  const interior = dom("div", null, "inicio-interior");
  interior.append(cab, pestanas, avisos, resumenes, seccionBots);
  raiz.replaceChildren(interior);

  let cuentas = {}, vigente = () => false;
  const listas = new Map(), enviados = new Map();
  const conocido = Number.isFinite;
  const signo = v => v > 0 ? "pos" : v < 0 ? "neg" : "";
  const porcentaje = (v, conSigno = false) => conocido(v)
    ? (conSigno && v > 0 ? "+" : "") + nf(conSigno || !Number.isInteger(v) ? 2 : 0).format(v) + " %" : "—";
  const dinero = (v, firmado = false) => conocido(v) ? usd(v, firmado) : "—";
  const nombreActual = n => n === "Williams Nasdaq" ? "Williams Ruptura" : n;
  const nombres = d => [...new Set((d?.bots || []).map(b => nombreActual(b?.nombre)).filter(n => typeof n === "string" && n))];
  const pausado = (d, n) => (d?.control?.[n] ?? (n === "Williams Ruptura" ? d?.control?.["Williams Nasdaq"] : undefined)) === "pausado";
  const llave = (id, n) => JSON.stringify([id, n]);

  const NS = "http://www.w3.org/2000/svg";
  const horaDe = (d, t) => {
    if (!conocido(t) || t <= 0) return "";
    const f = new Date((t + (conocido(d.off) ? -d.off - 10800 : SHIFT)) * 1000);
    return f.toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit", timeZone: "UTC" });
  };
  const pctUsado = (v, lim) => conocido(v) && lim > 0 ? Math.max(0, Math.min(100, 100 * v / lim)) : 0;

  function estadoLinea(d, id, m) {
    const meta = m.tieneMeta;
    if (d.conectado === false) return ["rojo", "Sin conexión con la plataforma"];
    if (d.algo_terminal === false || d.algo_cuenta === false) return ["rojo", "Operaciones automáticas apagadas"];
    if (m.pt >= d.freno_total) return ["rojo", "Freno total alcanzado: los bots pararon"];
    if (m.pd >= d.freno_diario) return ["rojo", "Freno diario alcanzado: los bots reanudan mañana"];
    if (m.pd >= d.freno_diario * .6 || m.pt >= d.freno_total * .6) return ["amb", "Cerca de un freno de pérdida"];
    if (meta && d.total_pct >= d.meta_pct) return ["verde", "Objetivo cumplido"];
    if (meta) {
      const falta = Math.max(0, d.meta_pct - d.total_pct);
      return ["verde", "Todo normal · " + porcentaje(falta) + " (" + dinero(d.capital * falta / 100) + ") para el objetivo"];
    }
    return ["verde", "Todo normal"];
  }

  function curvaSvg(d) {
    const v = (Array.isArray(d.curva) ? d.curva : []).map(x => Array.isArray(x) ? x[1] : x).filter(conocido);
    const caja = dom("div", null, "inicio-curva");
    if (v.length < 2) { caja.append(dom("p", "Todavía no hay operaciones cerradas para dibujar la curva.", "inicio-sin")); return caja; }
    const W = 600, H = 170, ref = d.capital > 0 ? d.capital : v[0];
    let mn = Math.min(...v, ref), mx = Math.max(...v, ref);
    const margen = (mx - mn) * .1 || 1; mn -= margen; mx += margen;
    const X = i => W * i / (v.length - 1), Y = y => H * (1 - (y - mn) / (mx - mn));
    const pts = v.map((y, i) => X(i).toFixed(1) + "," + Y(y).toFixed(1)).join(" ");
    const color = v[v.length - 1] < ref ? "var(--red)" : "var(--green)";
    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`); svg.setAttribute("preserveAspectRatio", "none");
    svg.setAttribute("role", "img"); svg.setAttribute("aria-label", "Curva del patrimonio");
    svg.style.color = color;
    svg.innerHTML = `<defs><linearGradient id="inicio-grad" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="currentColor" stop-opacity=".28"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/></linearGradient></defs>` +
      `<polygon points="0,${H} ${pts} ${W},${H}" fill="url(#inicio-grad)"/>` +
      `<line x1="0" x2="${W}" y1="${Y(ref).toFixed(1)}" y2="${Y(ref).toFixed(1)}" class="ref" vector-effect="non-scaling-stroke"/>` +
      `<polyline points="${pts}" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>`;
    caja.append(svg);
    return caja;
  }

  function dato(titulo, valor, clase, sub) {
    const c = dom("div"); c.append(dom("span", titulo), dom("b", valor, clase));
    if (sub) c.append(dom("small", sub, clase));
    return c;
  }

  function objetivo(titulo, valor, sub, pct, estado, freno) {
    const f = dom("div", null, "inicio-obj " + estado);
    const cab = dom("div", null, "inicio-obj-cab");
    const v = dom("b", valor); if (sub) v.append(dom("small", " / " + sub));
    cab.append(dom("span", titulo), v);
    f.append(cab);
    if (pct != null) {
      const pista = dom("div", null, "inicio-pista"), barra = dom("i");
      barra.style.width = pct + "%"; pista.append(barra);
      if (freno != null) { const u = dom("u"); u.style.left = freno + "%"; pista.append(u); }
      pista.setAttribute("role", "progressbar"); pista.setAttribute("aria-label", titulo);
      pista.setAttribute("aria-valuemin", "0"); pista.setAttribute("aria-valuemax", "100"); pista.setAttribute("aria-valuenow", String(Math.round(pct)));
      f.append(pista);
    }
    return f;
  }

  function tarjeta(id) {
    const d = cuentas[id], card = dom("article", null, "inicio-cuenta");
    card.dataset.cuenta = id;
    if (!d) {
      card.append(dom("p", "Sin datos de la cuenta " + ACC[id] + ".", "inicio-sin inicio-vacio"));
      return card;
    }
    const capital = d.capital > 0 ? d.capital : NaN;
    const ref = d.ref_dia > 0 ? d.ref_dia : capital;
    const flotante = conocido(d.flotante) ? d.flotante : conocido(d.patrimonio) && conocido(d.saldo) ? d.patrimonio - d.saldo : NaN;
    const totalUsd = conocido(d.total_usd) ? d.total_usd : conocido(d.patrimonio) ? d.patrimonio - capital : NaN;
    const perdidaDia = Math.max(0, ref - d.patrimonio);
    const perdidaTot = Math.max(0, capital - Math.min(d.saldo, d.patrimonio));
    const m = {
      pd: 100 * perdidaDia / capital, pt: 100 * perdidaTot / capital,
      tieneMeta: !d.fondeada && id !== "fp" && d.meta_pct > 0
    };

    // --- Patrimonio y curva
    const hero = dom("section", null, "inicio-hero");
    const [nivel, texto] = estadoLinea(d, id, m);
    const estado = dom("p", null, "inicio-estado " + nivel);
    estado.append(dom("i"), dom("span", vigente(id) ? texto : "Sin actualizar · " + texto));
    const quien = dom("h2", ACC[id], "inicio-quien");
    const montos = dom("div", null, "inicio-patrimonio-bloque");
    const monto = dom("strong", conocido(d.patrimonio) ? nf(2).format(d.patrimonio) : "—", "inicio-patrimonio");
    if (conocido(d.patrimonio)) monto.append(dom("small", " USD"));
    montos.append(dom("span", "Patrimonio"), monto);
    const delta = dom("p", null, "inicio-delta " + signo(totalUsd));
    delta.textContent = dinero(totalUsd, true) + " (" + porcentaje(d.total_pct, true) + ") desde el inicio";
    const datos = dom("div", null, "inicio-datos");
    datos.append(
      dato("Saldo", dinero(d.saldo), "", conocido(d.saldo) && capital > 0 ? porcentaje(100 * (d.saldo - capital) / capital, true) + " cerrado" : ""),
      dato("Resultado abierto", dinero(flotante, true), signo(flotante)),
      dato("Hoy", dinero(d.hoy_usd, true), signo(d.hoy_usd), porcentaje(d.hoy_pct, true)));
    hero.append(quien, estado, montos, delta, curvaSvg(d), datos);

    // --- Operaciones
    const ops = dom("section", null, "inicio-ops inicio-caja");
    const abiertas = Array.isArray(d.posiciones) ? d.posiciones : [], cerradas = Array.isArray(d.cerradas_hoy) ? d.cerradas_hoy : [];
    const cab = dom("div", null, "inicio-caja-cab");
    const chips = dom("span", null, "inicio-chips");
    chips.append(dom("em", abiertas.length + (abiertas.length === 1 ? " abierta" : " abiertas"), "vivo"), dom("em", cerradas.length + (cerradas.length === 1 ? " cerrada hoy" : " cerradas hoy")));
    cab.append(dom("h2", "Posiciones"), chips);
    ops.append(cab);
    if (!abiertas.length) ops.append(dom("p", "No hay operaciones abiertas ahora.", "inicio-sin inicio-vacio"));
    for (const p of abiertas) {
      const fila = dom("div", null, "inicio-pos");
      const arriba = dom("div", null, "inicio-pos-a");
      arriba.append(dom("b", p.sim || p.simbolo || "—"), dom("span", p.lado === "compra" ? "Compra" : "Venta", "inicio-lado " + (p.lado === "compra" ? "compra" : "venta")));
      const gan = dom("b", dinero(p.gan, true), "inicio-pos-g " + signo(p.gan));
      const desde = horaDe(d, p.desde);
      const info = [nombreActual(p.bot) || "Manual", p.riesgo_ini > 0 ? "riesgo " + dinero(p.riesgo_ini) : conocido(p.lote) ? p.lote + " lotes" : "", desde ? "desde " + desde : ""].filter(Boolean).join(" · ");
      fila.append(arriba, gan, dom("small", info, "inicio-pos-b"));
      ops.append(fila);
    }

    // --- Objetivos
    const obj = dom("section", null, "inicio-obj-caja inicio-caja");
    const objCab = dom("div", null, "inicio-caja-cab");
    objCab.append(dom("h2", d.fondeada ? "Límites" : "Objetivos"));
    obj.append(objCab);
    const nivelBarra = (v, freno) => v >= freno ? "rojo" : v >= freno * .6 ? "amb" : "ok";
    if (m.tieneMeta) {
      const hecho = Math.max(0, d.total_pct);
      obj.append(objetivo("Objetivo de ganancia", porcentaje(hecho), porcentaje(d.meta_pct), pctUsado(hecho, d.meta_pct), hecho >= d.meta_pct ? "ok" : "corre"));
    }
    obj.append(
      objetivo("Pérdida diaria límite", dinero(perdidaDia), dinero(capital * d.lim_diario / 100), pctUsado(m.pd, d.lim_diario), nivelBarra(m.pd, d.freno_diario), pctUsado(d.freno_diario, d.lim_diario)),
      objetivo("Pérdida máxima total", dinero(perdidaTot), dinero(capital * d.lim_total / 100), pctUsado(m.pt, d.lim_total), nivelBarra(m.pt, d.freno_total), pctUsado(d.freno_total, d.lim_total)));
    if (conocido(d.dias_operados)) {
      const minimos = m.tieneMeta && d.dias_minimos > 0;
      obj.append(objetivo(minimos ? "Días mínimos de operación" : "Días operados", String(d.dias_operados), minimos ? String(d.dias_minimos) : "", null, minimos && d.dias_operados < d.dias_minimos ? "corre" : "ok"));
    }
    obj.append(dom("p", "La marca en cada barra es el freno de los bots, antes del límite de la firma.", "inicio-ley"));
    card.append(hero, ops, obj);
    return card;
  }
  function advertencias(d) {
    const mensajes = [];
    if (d.conectado === false) mensajes.push("La plataforma perdió la conexión.");
    if (d.algo_terminal === false || d.algo_cuenta === false) mensajes.push("Las operaciones automáticas están desactivadas.");
    for (const [plazo, resultado, freno] of [["diario", d.hoy_pct, d.freno_diario], ["total", d.total_pct, d.freno_total]]) {
      if (!conocido(resultado) || !(freno > 0)) continue;
      if (-resultado >= freno) mensajes.push("La pérdida alcanzó el freno " + plazo + " de los bots.");
      else if (-resultado >= freno * .6) mensajes.push("La pérdida superó el 60 % del freno " + plazo + " de los bots.");
    }
    for (const item of [d.advertencias, d.extra_avisos].flatMap(x => Array.isArray(x) ? x : [])) {
      const texto = Array.isArray(item) ? item.slice(1).filter(Boolean).join(" · ") : typeof item === "string" ? item : item?.texto || item?.mensaje;
      if (texto) mensajes.push(texto);
    }
    for (const n of d.noticias || []) {
      if (!n.n || !conocido(n.t) || !conocido(d.actualizado) || n.t < d.actualizado - 300 || n.t > d.actualizado + 7200) continue;
      const hora = new Date((n.t + (conocido(d.off) ? -d.off - 10800 : SHIFT)) * 1000);
      mensajes.push(n.n + " · " + hora.toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit", timeZone: "UTC" }) + " (Argentina)");
    }
    return mensajes;
  }

  function pintarAvisos() {
    const unicos = new Map();
    for (const id of IDS) if (cuentas[id] && vigente(id)) {
      for (const mensaje of new Set(advertencias(cuentas[id]))) {
        if (!unicos.has(mensaje)) unicos.set(mensaje, []);
        unicos.get(mensaje).push(id);
      }
    }
    avisos.hidden = !unicos.size;
    const lista = dom("ul");
    for (const [mensaje, ids] of unicos) {
      const li = dom("li", mensaje);
      if (ids.length === 1) li.append(dom("small", ACC[ids[0]]));
      lista.append(li);
    }
    avisos.replaceChildren(dom("h2", "Avisos"), lista);
  }

  function confirmarCambio(id, n) {
    const d = cuentas[id];
    if (!d || !vigente(id) || !nombres(d).includes(n) || enviados.has(llave(id, n))) return;
    const reanudar = pausado(d, n);
    const accion = reanudar ? "reanudar" : "pausar";
    const verbo = reanudar ? "Reanudar" : "Pausar";
    const cuerpo = dom("div", null, "hoja-cuerpo inicio-confirmacion");
    cuerpo.append(dom("b", ACC[id]), dom("p", reanudar ? "El bot podrá volver a abrir operaciones." : "El bot dejará de abrir operaciones. Las posiciones abiertas siguen como están."));
    const requierePin = !!d.pin_requerido;
    let pin;
    if (requierePin) {
      const label = dom("label", "PIN del panel"); pin = dom("input");
      pin.type = "password"; pin.autocomplete = "off";
      label.append(pin); cuerpo.append(label);
    }
    const error = dom("p", null, "validation"); error.setAttribute("role", "alert"); error.hidden = true; cuerpo.append(error);
    const pie = dom("footer", null, "hoja-pie");
    const cancelar = dom("button", "Cancelar", "sec"), aceptar = dom("button", verbo, "primary");
    pie.append(cancelar, aceptar);
    const m = modal({ titulo: verbo + " " + n, clase: "chica", cuerpo, pie, alCerrar: () => { if (pin) pin.value = ""; } });
    cancelar.onclick = m.cerrar;
    m.confirm = async () => {
      if (m.enviando || aceptar.disabled) return;
      const actual = cuentas[id];
      if (!actual || !vigente(id) || !nombres(actual).includes(n) || pausado(actual, n) !== reanudar || !!actual.pin_requerido !== requierePin) {
        error.textContent = "El estado cambió. Cerrá y revisá la cuenta."; error.hidden = false; aceptar.disabled = true; return;
      }
      if (requierePin && !pin.value) { error.textContent = "Ingresá el PIN del panel."; error.hidden = false; pin.focus(); return; }
      const pedido = { accion, bot: n, bots: [n], cerrar: false };
      if (pin) { pedido.pin = pin.value; pin.value = ""; }
      m.enviando = true; aceptar.disabled = cancelar.disabled = true; error.hidden = true;
      try {
        await panelApi.post("control", id, pedido);
        // Un sondeo iniciado antes del POST puede traer todavía el estado anterior.
        enviados.set(llave(id, n), { pausa: !reanudar, hasta: Date.now() + 12000 });
        pintarBots(id);
        m.enviando = false; m.cerrar();
        toast(reanudar ? "Reanudación solicitada." : "Pausa solicitada.");
        V.terminal.actualizarCuentas();
      } catch (e) {
        error.textContent = e.status === 403 ? "El PIN es incorrecto." : e.status === 429 ? "Esperá 15 minutos antes de volver a ingresar el PIN." :
          e.sinConfirmar ? "Sin confirmación del servidor. Revisá el estado del bot." : e.message;
        error.hidden = false;
        aceptar.disabled = !!e.sinConfirmar || e.status === 429;
      } finally { m.enviando = false; cancelar.disabled = false; }
    };
    aceptar.onclick = m.confirm;
  }

  function pintarBots(id) {
    const d = cuentas[id], bots = nombres(d);
    if (!listas.has(id)) {
      const grupo = dom("section", null, "inicio-grupo");
      grupo.dataset.cuenta = id;
      const lista = dom("div"), sin = dom("p", null, "inicio-sin");
      grupo.append(dom("h3", ACC[id]), lista, sin); grupos.append(grupo);
      listas.set(id, { lista, sin, filas: new Map() });
    }
    const { lista, sin, filas } = listas.get(id);
    sin.hidden = !!bots.length;
    sin.textContent = d && vigente(id) ? "Sin bots en esta cuenta." : "Sin datos de los bots.";
    for (const [n, fila] of filas) if (!bots.includes(n)) { fila.el.remove(); filas.delete(n); }
    for (const n of bots) {
      if (!filas.has(n)) {
        const fila = dom("div", null, "inicio-bot"), detalle = dom("div"), estado = dom("small");
        detalle.append(dom("b", n), estado);
        const boton = dom("button", null, "inicio-interruptor"); boton.type = "button";
        boton.setAttribute("role", "switch"); boton.dataset.bot = n;
        boton.onclick = () => confirmarCambio(id, n);
        boton.append(dom("i")); fila.append(detalle, boton); lista.append(fila);
        filas.set(n, { el: fila, estado, boton });
      }
      const { estado, boton } = filas.get(n);
      const k = llave(id, n), pausa = pausado(d, n), enviado = enviados.get(k);
      if (enviado && (pausa === enviado.pausa || Date.now() >= enviado.hasta)) enviados.delete(k);
      const esperando = enviados.has(k), solicitado = esperando ? enviado.pausa : pausa;
      const visto = d.pausa_bots?.[n] ?? (n === "Williams Ruptura" ? d.pausa_bots?.["Williams Nasdaq"] : undefined);
      const pendiente = esperando || (visto != null ? solicitado !== (visto > 0) : solicitado);
      let texto = solicitado ? "Pausado" : "Activo";
      if (pendiente) texto = solicitado ? "Pausa solicitada" : "Reanudación solicitada";
      else if (!solicitado && (d.algo_terminal === false || d.algo_cuenta === false)) texto = "Automatización apagada";
      if (!vigente(id)) texto = "Sin actualizar";
      else if (d.conectado === false) texto += " · Sin conexión";
      estado.textContent = texto;
      boton.setAttribute("aria-checked", String(!solicitado));
      boton.setAttribute("aria-label", (solicitado ? "Reanudar " : "Pausar ") + n + " en " + ACC[id]);
      boton.disabled = !vigente(id) || esperando;
    }
  }

  function pintar(datos, ready) {
    cuentas = datos; vigente = ready;
    fecha.textContent = fechaAR.format(Date.now());
    resumenes.replaceChildren(tarjeta(sel));
    for (const b of pestanas.children) { const on = b.dataset.pestana === sel; b.setAttribute("aria-selected", String(on)); b.tabIndex = on ? 0 : -1; }
    pintarAvisos();
    IDS.forEach(pintarBots);
  }
  V.inicio = { pintar };
  pintar({}, () => false);
})();
