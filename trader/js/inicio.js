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
  const interior = dom("div", null, "inicio-interior");
  interior.append(cab, resumenes, avisos, seccionBots);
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

  function margenes(d) {
    const capital = d.capital > 0 ? d.capital : NaN;
    const referencia = d.ref_dia > 0 ? d.ref_dia : capital;
    const usadaDia = conocido(d.patrimonio) ? Math.max(0, referencia - d.patrimonio) : NaN;
    const usadaTotal = conocido(d.saldo) && conocido(d.patrimonio) ? Math.max(0, capital - Math.min(d.saldo, d.patrimonio)) : NaN;
    const queda = (limite, usada) => conocido(limite) ? Math.max(0, capital * limite / 100 - usada) : NaN;
    return [queda(d.lim_diario, usadaDia), queda(d.lim_total, usadaTotal)];
  }

  function tarjeta(id) {
    const d = cuentas[id], card = dom("article", null, "inicio-cuenta");
    card.dataset.cuenta = id;
    const encabezado = dom("header", null, "inicio-cuenta-cab");
    encabezado.append(dom("h2", ACC[id]));
    card.append(encabezado);
    if (!d) {
      card.append(dom("p", "Sin datos de la cuenta", "inicio-sin"));
      return card;
    }
    if (!vigente(id)) encabezado.append(dom("span", "Sin actualizar", "inicio-sin"));
    const montos = dom("div", null, "inicio-montos");
    const patrimonio = dom("div");
    const monto = dom("strong", conocido(d.patrimonio) ? nf(2).format(d.patrimonio) : "—", "inicio-patrimonio");
    if (conocido(d.patrimonio)) monto.append(dom("small", " USD"));
    patrimonio.append(dom("span", "Patrimonio"), monto);
    const hoy = dom("div", null, "inicio-hoy");
    hoy.append(dom("span", "Hoy"), dom("b", dinero(d.hoy_usd, true), signo(d.hoy_usd)), dom("small", porcentaje(d.hoy_pct, true), signo(d.hoy_pct)));
    montos.append(patrimonio, hoy);
    card.append(montos);

    const tabla = dom("table", null, "inicio-limites");
    tabla.setAttribute("aria-label", "Margen de pérdida disponible en " + ACC[id]);
    const head = tabla.createTHead().insertRow();
    for (const label of ["", "Diario", "Total"]) {
      const th = dom("th", label); th.scope = "col"; head.append(th);
    }
    const body = tabla.createTBody();
    function fila(etiqueta, diario, total) {
      const tr = body.insertRow(), titulo = dom("th", etiqueta);
      titulo.scope = "row";
      tr.append(titulo, dom("td", diario), dom("td", total));
    }
    const [dia, total] = margenes(d);
    fila("Margen disponible", dinero(dia), dinero(total));
    fila("Límite de la firma", porcentaje(d.lim_diario), porcentaje(d.lim_total));
    fila("Freno de bots", porcentaje(d.freno_diario), porcentaje(d.freno_total));
    card.append(tabla);
    const pie = dom("footer", null, "inicio-progreso");
    const tieneMeta = !d.fondeada && id !== "fp" && d.meta_pct > 0;
    const objetivo = dom("span", tieneMeta ? "Objetivo " : "Acumulado ");
    objetivo.append(dom("b", porcentaje(d.total_pct, true), signo(d.total_pct)));
    if (tieneMeta) objetivo.append(document.createTextNode(" de " + porcentaje(d.meta_pct)));
    pie.append(objetivo);
    if (conocido(d.dias_operados)) {
      const dias = dom("span", "Días operados ");
      dias.append(dom("b", String(d.dias_operados)));
      if (tieneMeta && d.dias_minimos > 0) dias.append(document.createTextNode(" de " + d.dias_minimos));
      pie.append(dias);
    }
    card.append(pie);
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
    resumenes.replaceChildren(...IDS.map(tarjeta));
    pintarAvisos();
    IDS.forEach(pintarBots);
  }
  V.inicio = { pintar };
  pintar({}, () => false);
})();
