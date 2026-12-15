/* Gráfico principal: velas, niveles de órdenes arrastrables y ganchos para indicadores, sesiones y dibujos.
   Las barras llegan como [hora, apertura, máximo, mínimo, cierre, volumen] ya en hora de Argentina. */
window.V = window.V || {};
V.crearGrafico = function crearGrafico(host, callbacks) {
  "use strict";
  const superficie = document.createElement("div");
  const capa = document.createElement("div");
  superficie.className = "graf-superficie";
  capa.className = "graf-capa";
  host.append(superficie, capa);

  const grafico = LightweightCharts.createChart(superficie, {
    autoSize: true,
    layout: { background: { color: "#0b0e11" }, textColor: "#848e9c", fontSize: 11, fontFamily: 'Inter, "Segoe UI", system-ui, sans-serif' },
    grid: { vertLines: { color: "#151a21" }, horzLines: { color: "#151a21" } },
    rightPriceScale: { borderColor: "#252c37", minimumWidth: 62, scaleMargins: { top: 0.1, bottom: 0.1 } },
    timeScale: { borderColor: "#252c37", timeVisible: true, secondsVisible: false, rightOffset: 7, minBarSpacing: 1.5 },
    localization: { locale: "es-AR", dateFormat: "dd MMM yyyy" },
    crosshair: {
      mode: LightweightCharts.CrosshairMode.Normal,
      vertLine: { color: "#5d6674", labelBackgroundColor: "#2f3743" },
      horzLine: { color: "#5d6674", labelBackgroundColor: "#2f3743" }
    },
    handleScroll: { mouseWheel: true, pressedMouseMove: true, horzTouchDrag: true, vertTouchDrag: true },
    handleScale: { mouseWheel: true, pinch: true, axisPressedMouseMove: { time: true, price: true }, axisDoubleClickReset: { time: true, price: true } },
    kineticScroll: { touch: true, mouse: false }
  });
  // Dedo como en TradingView: si arrastrás en vertical se suelta la escala automática y el gráfico se mueve libre (el botón Ajustar la vuelve).
  let y0 = null;
  superficie.addEventListener("touchstart", e => { y0 = e.touches.length === 1 ? e.touches[0].clientY : null; }, { passive: true });
  superficie.addEventListener("touchmove", e => {
    if (y0 !== null && e.touches.length === 1 && Math.abs(e.touches[0].clientY - y0) > 12) {
      const ps = grafico.priceScale("right"); if (ps.options().autoScale) ps.applyOptions({ autoScale: false }); y0 = null;
    }
  }, { passive: true, capture: true });
  const dedo = () => matchMedia("(pointer:coarse)").matches;
  let extremos = [];
  const serie = grafico.addCandlestickSeries({
    upColor: "#2ebd85", downColor: "#f6465d", wickUpColor: "#2ebd85", wickDownColor: "#f6465d",
    borderVisible: false, priceLineVisible: true, lastValueVisible: true,
    priceLineStyle: LightweightCharts.LineStyle.Dashed,
    autoscaleInfoProvider: original => {
      const info = original();
      if (!info || !info.priceRange || !extremos.length) return info;
      const { minValue, maxValue } = info.priceRange;
      return { ...info, priceRange: { minValue: Math.min(minValue, ...extremos), maxValue: Math.max(maxValue, ...extremos) } };
    }
  });
  const monto = new Intl.NumberFormat("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const unidades = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 3 });
  const dinero = valor => Number.isFinite(valor) ? (valor > 0 ? "+" : "") + monto.format(valor) + " USD" : "- USD";
  let datos = { borrador: null, posiciones: [], riesgoUSD: null };
  let cifras = 2, arrastre = null, frame = 0, barras = [], tiempos = [], paso = 900;
  const lineas = new Map(), ganchosDatos = [], ganchosDibujo = [];
  const zonas = ["sl", "tp"].map(campo => {
    const zona = document.createElement("div");
    zona.className = "graf-zona " + campo;
    zona.hidden = true;
    capa.append(zona);
    return { campo, zona };
  });
  const precioTexto = precio => precio.toLocaleString("es-AR", { minimumFractionDigits: cifras, maximumFractionDigits: cifras, useGrouping: false });

  function solicitarDibujo() { if (!frame) frame = requestAnimationFrame(dibujar); }
  // La primitiva sigue también el zoom manual de la escala vertical y el redimensionado.
  serie.attachPrimitive({ updateAllViews: solicitarDibujo, paneViews: () => [] });
  grafico.timeScale().subscribeVisibleLogicalRangeChange(solicitarDibujo);
  grafico.subscribeCrosshairMove(e => {
    const v = e.seriesData.get(serie);
    callbacks.vela?.(v && v.open != null ? [v.time, v.open, v.high, v.low, v.close] : null, e);
  });

  function ajustar() {
    if (!barras.length) return;
    const visibles = Math.max(30, Math.floor((host.clientWidth - 65) / 8));
    grafico.priceScale("right").applyOptions({ autoScale: true });
    grafico.timeScale().setVisibleLogicalRange({
      from: Math.max(-1, barras.length - visibles), to: barras.length + (host.clientWidth < 600 ? 4 : 8)
    });
    solicitarDibujo();
  }

  const valida = b => Array.isArray(b) && b.length >= 5 && b.slice(0, 5).every(Number.isFinite);
  const punto = b => ({ time: b[0], open: b[1], high: b[2], low: b[3], close: b[4] });
  /* Si solo cambió la última vela (o se sumó una), se actualiza solo eso; si no, se cargan todas. */
  function velas(entrada, dig, reiniciar) {
    if (reiniciar && arrastre) terminarArrastre(false);
    const precision = Math.min(10, Math.max(0, Number.isInteger(dig) ? dig : 2));
    if (precision !== cifras || !barras.length) {
      cifras = precision;
      serie.applyOptions({ priceFormat: { type: "price", precision, minMove: 10 ** -precision } });
    }
    const primeraVez = !barras.length;
    const j = barras.length - 1;
    if (!reiniciar && !primeraVez && entrada[0]?.[0] === tiempos[0] &&
        entrada[j]?.[0] === tiempos[j] && (j === 0 || entrada[j - 1]?.[0] === tiempos[j - 1])) {
      let desde = Infinity;
      for (let i = j; i < entrada.length; i++) {
        const b = entrada[i];
        if (!valida(b) || (i > j && b[0] <= tiempos.at(-1))) continue;
        if (i === j && b.every((v, k) => v === barras[j][k])) continue;
        const indice = i === j ? j : barras.length;
        barras[indice] = b;
        tiempos[indice] = b[0];
        desde = Math.min(desde, indice);
        serie.update(punto(b));
      }
      if (desde < barras.length) ganchosDatos.forEach(f => f({ completo: false, desde }));
    } else {
      barras = [];
      for (const b of entrada) if (valida(b) && (!barras.length || b[0] > barras.at(-1)[0])) barras.push(b);
      tiempos = barras.map(b => b[0]);
      serie.setData(barras.map(punto));
      if (reiniciar || primeraVez) ajustar();
      ganchosDatos.forEach(f => f({ completo: true, desde: 0 }));
    }
    paso = tiempos.length > 1 ? Math.max(60, tiempos.at(-1) - tiempos.at(-2)) : 900;
    solicitarDibujo();
  }

  function actualizarExtremos() {
    const valores = (dedo() && datos.borrador ? [datos.borrador] : [datos.borrador, ...datos.posiciones]).filter(Boolean)
      .flatMap(p => [p.entrada, p.sl, p.tp]).filter(v => Number.isFinite(v) && v > 0);
    const nuevos = valores.length ? [Math.min(...valores), Math.max(...valores)] : [];
    if (nuevos.join() === extremos.join()) return;
    extremos = nuevos;
    grafico.priceScale("right").applyOptions({ autoScale: true });
  }
  function niveles(nuevos) {
    datos = nuevos;
    if (!arrastre) actualizarExtremos();
    solicitarDibujo();
  }

  function nuevaLinea(id) {
    const linea = document.createElement("div"), asidero = document.createElement("div");
    const etiqueta = document.createElement("div"), texto = document.createElement("span");
    const cierre = document.createElement("button");
    linea.dataset.nivel = id;
    asidero.className = "graf-asidero";
    etiqueta.className = "graf-etiqueta";
    texto.className = "graf-texto";
    cierre.className = "graf-cerrar";
    cierre.type = "button";
    cierre.textContent = "×";
    cierre.addEventListener("click", e => {
      e.stopPropagation();
      const item = lineas.get(id)?.item;
      if (item?.pend) callbacks.cancelarPend?.(item.pend);
      else if (item?.posicion.editable) callbacks.cerrar(item.posicion.key);
    });
    etiqueta.append(texto, cierre);
    linea.append(asidero, etiqueta);
    capa.append(linea);
    return { linea, etiqueta, texto, cierre };
  }

  function descriptores() {
    const items = [];
    // En el celu, con una orden armándose, solo se ven sus líneas (las otras tapaban todo).
    const fuentes = (dedo() && datos.borrador ? [] : datos.posiciones).map(p => ({ posicion: p, esBorrador: false }));
    if (datos.borrador) fuentes.push({ posicion: datos.borrador, esBorrador: true });
    for (const { posicion, esBorrador } of fuentes) {
      const signo = posicion.lado === "compra" ? 1 : -1;
      const distancia = Math.abs(posicion.entrada - posicion.sl);
      const ratio = distancia ? Math.abs(posicion.tp - posicion.entrada) / distancia : null;
      for (const campo of ["entrada", "sl", "tp"]) {
        const id = JSON.stringify([esBorrador ? null : posicion.key, campo]);
        const precio = arrastre?.id === id ? arrastre.precio : posicion[campo];
        if (!(precio > 0) || !Number.isFinite(precio)) continue;
        const y = serie.priceToCoordinate(precio);
        if (y == null) continue;
        let titulo, importe;
        if (campo === "entrada") {
          titulo = esBorrador ? "Entrada" : unidades.format(posicion.lotes) + " lotes";
          importe = esBorrador ? precioTexto(precio) : dinero(posicion.ganancia);
        } else {
          titulo = campo === "sl" ? "SL" : "TP";
          const factor = esBorrador
            ? (Number.isFinite(datos.riesgoUSD) && distancia ? datos.riesgoUSD / distancia : null)
            : posicion.usdPorPunto;
          importe = dinero(Number.isFinite(factor) ? (precio - posicion.entrada) * signo * factor : null);
          if (esBorrador && campo === "tp" && Number.isFinite(ratio)) importe += " · " + unidades.format(ratio) + ":1";
        }
        const movible = esBorrador || (posicion.editable && campo !== "entrada");
        const etiqueta = titulo + (campo === "entrada" && !esBorrador ? " | " : " · ") + importe;
        items.push({ id, esBorrador, campo, posicion, movible, etiqueta, y, precio });
      }
    }
    // Órdenes pendientes (límite/stop): una línea por orden, con × para cancelarla (como TradingView).
    if (!(dedo() && datos.borrador)) for (const p of datos.pendientes || []) {
      if (!(p.entrada > 0)) continue;
      const y = serie.priceToCoordinate(p.entrada);
      if (y == null) continue;
      items.push({ id: JSON.stringify(["pend", p.key, "entrada"]), esBorrador: false, campo: "pend", posicion: { lado: p.lado, cuentaNombre: p.cuentaNombre, editable: false }, movible: false, pend: p, etiqueta: p.etiqueta, y, precio: p.entrada });
    }
    return items;
  }

  function dibujar() {
    frame = 0;
    const alto = grafico.paneSize().height;
    capa.style.right = grafico.priceScale("right").width() + "px";
    capa.style.bottom = grafico.timeScale().height() + "px";
    const items = barras.length ? descriptores() : [];
    const visibles = items.filter(o => o.y >= 0 && o.y <= alto);
    const ids = new Set(visibles.map(o => o.id));
    for (const [id, ref] of lineas) if (!ids.has(id)) { ref.linea.remove(); lineas.delete(id); }
    const entrada = items.find(o => o.esBorrador && o.campo === "entrada");
    for (const { campo, zona } of zonas) {
      const limite = items.find(o => o.esBorrador && o.campo === campo);
      zona.hidden = !entrada || !limite;
      if (!zona.hidden) {
        zona.style.top = Math.min(entrada.y, limite.y) + "px";
        zona.style.height = Math.abs(entrada.y - limite.y) + "px";
      }
    }
    // Las etiquetas cercanas se escalonan, pero la línea queda en el precio exacto.
    for (const borrador of [false, true]) {
      const grupo = visibles.filter(o => o.esBorrador === borrador).sort((a, b) => a.y - b.y);
      const sep = Math.min(22, (alto - 20) / Math.max(1, grupo.length - 1));
      let ultimo = 10 - sep;
      grupo.forEach((o, i) => {
        const ref = lineas.get(o.id) || nuevaLinea(o.id);
        lineas.set(o.id, ref);
        ref.item = o;
        const yEtiqueta = Math.min(alto - 10 - (grupo.length - i - 1) * sep, Math.max(o.y, ultimo + sep));
        ultimo = yEtiqueta;
        ref.linea.className = ["graf-nivel", o.campo, borrador ? "borrador" : "", o.movible ? "movible" : ""].join(" ");
        ref.linea.style.top = o.y + "px";
        ref.etiqueta.style.top = yEtiqueta - o.y + "px";
        ref.etiqueta.tabIndex = o.movible ? 0 : -1;
        const detalle = [o.posicion.cuentaNombre, o.etiqueta, precioTexto(o.precio)].filter(Boolean).join(" · ");
        ref.etiqueta.title = detalle + (o.movible ? " · Arrastrá para mover" : "");
        if (ref.texto.textContent !== o.etiqueta) ref.texto.textContent = o.etiqueta;
        ref.cierre.hidden = o.pend ? false : borrador || !o.posicion.editable || o.campo !== "entrada";
        ref.cierre.setAttribute("aria-label", (o.pend ? "Cancelar pendiente de " : "Cerrar posición de ") + (o.posicion.cuentaNombre || "la cuenta"));
      });
    }
    ganchosDibujo.forEach(f => f(alto));
  }

  function lineaDelEvento(e) {
    if (e.target.closest(".graf-cerrar")) return null;
    return lineas.get(e.target.closest("[data-nivel]")?.dataset.nivel)?.item;
  }
  capa.addEventListener("pointerdown", e => {
    const item = lineaDelEvento(e);
    if (!item?.movible || e.button !== 0 || arrastre) return;
    e.preventDefault();
    // Al abrir con B/S, el campo Stop conserva el foco. Dárselo al nivel permite
    // que el ticket muestre el precio que se arrastra sin pisar texto en edición.
    lineas.get(item.id).etiqueta.focus({ preventScroll: true });
    arrastre = { ...item, inicial: item.precio, yInicial: e.clientY, alto: capa.clientHeight, pointerId: e.pointerId, movido: false };
    capa.setPointerCapture(e.pointerId);
  });
  window.addEventListener("pointermove", e => {
    if (!arrastre || e.pointerId !== arrastre.pointerId) return;
    const delta = e.clientY - arrastre.yInicial;
    if (Math.abs(delta) < 2 && !arrastre.movido) return;
    const y = Math.max(0, Math.min(arrastre.alto - 1, arrastre.y + delta));
    const valor = serie.coordinateToPrice(y);
    if (valor == null || valor <= 0) return;
    arrastre.precio = Number(valor.toFixed(cifras));
    arrastre.movido = true;
    if (arrastre.esBorrador) callbacks.moverBorrador(arrastre.campo, arrastre.precio, false);
    solicitarDibujo();
  }, true);
  function terminarArrastre(guardar) {
    if (!arrastre) return;
    const p = arrastre;
    arrastre = null;
    if (capa.hasPointerCapture(p.pointerId)) capa.releasePointerCapture(p.pointerId);
    if (p.movido) {
      if (p.esBorrador) callbacks.moverBorrador(p.campo, guardar ? p.precio : p.inicial, true);
      else if (guardar && p.precio !== p.inicial) callbacks.moverPosicion(p.posicion.key, p.campo, p.precio);
    }
    actualizarExtremos();
    solicitarDibujo();
  }
  window.addEventListener("pointerup", e => { if (e.pointerId === arrastre?.pointerId) terminarArrastre(true); }, true);
  window.addEventListener("pointercancel", e => { if (e.pointerId === arrastre?.pointerId) terminarArrastre(false); }, true);
  capa.addEventListener("lostpointercapture", e => { if (e.pointerId === arrastre?.pointerId) terminarArrastre(false); });
  capa.addEventListener("keydown", e => {
    const o = lineaDelEvento(e);
    if (!o?.movible || !["ArrowUp", "ArrowDown"].includes(e.key)) return;
    e.preventDefault();
    const sp = (e.key === "ArrowUp" ? 1 : -1) * (e.shiftKey ? 10 : 1) * 10 ** -cifras;
    const precio = Number((o.precio + sp).toFixed(cifras));
    if (precio <= 0) return;
    if (o.esBorrador) callbacks.moverBorrador(o.campo, precio, true);
    else callbacks.moverPosicion(o.posicion.key, o.campo, precio);
  });

  /* Operar desde el gráfico como en TradingView: mantener apretado (celu) o botón derecho (compu) sobre un precio. */
  let ultimoToque = "mouse";
  const precioDe = e => { const v = serie.coordinateToPrice(e.clientY - host.getBoundingClientRect().top); return v == null || v <= 0 ? null : Number(v.toFixed(cifras)); };
  let espera = null, origen = null;
  const cancelarEspera = () => { clearTimeout(espera); espera = null; };
  host.addEventListener("pointerdown", e => {
    ultimoToque = e.pointerType;
    if (e.pointerType === "mouse" || e.target.closest("[data-nivel]") || !callbacks.menuPrecio) return;
    cancelarEspera(); origen = { x: e.clientX, y: e.clientY, id: e.pointerId };
    espera = setTimeout(() => { espera = null; const p = precioDe(e); if (p) { if (navigator.vibrate) navigator.vibrate(15); callbacks.menuPrecio(p, e.clientX, e.clientY); } }, 480);
  }, true);
  host.addEventListener("pointermove", e => { if (espera && (Math.abs(e.clientX - origen.x) > 8 || Math.abs(e.clientY - origen.y) > 8)) cancelarEspera(); }, true);
  host.addEventListener("pointerup", cancelarEspera, true); host.addEventListener("pointercancel", cancelarEspera, true);
  host.addEventListener("pointerdown", e => { if (e.isPrimary === false) cancelarEspera(); }, true);
  host.addEventListener("contextmenu", e => {
    e.preventDefault();
    if (ultimoToque !== "mouse" || e.target.closest("[data-nivel]")) return;
    const p = precioDe(e); if (p) callbacks.menuPrecio?.(p, e.clientX, e.clientY);
  });

  /* Hora -> posición horizontal (interpola entre velas y extrapola a los lados). */
  function timeToX(t) {
    const n = tiempos.length;
    if (!n) return null;
    let idx;
    if (t <= tiempos[0]) idx = (t - tiempos[0]) / paso;
    else if (t >= tiempos[n - 1]) idx = n - 1 + (t - tiempos[n - 1]) / paso;
    else {
      let lo = 0, hi = n - 1;
      while (hi - lo > 1) { const m = (lo + hi) >> 1; if (tiempos[m] <= t) lo = m; else hi = m; }
      idx = lo + (t - tiempos[lo]) / (tiempos[hi] - tiempos[lo]);
    }
    return grafico.timeScale().logicalToCoordinate(idx);
  }
  function xToTime(x) {
    const n = tiempos.length, l = grafico.timeScale().coordinateToLogical(x);
    if (!n || l == null) return null;
    if (l <= 0) return tiempos[0] + l * paso;
    if (l >= n - 1) return tiempos[n - 1] + (l - (n - 1)) * paso;
    const i = Math.floor(l);
    return tiempos[i] + (l - i) * (tiempos[i + 1] - tiempos[i]);
  }

  return {
    chart: grafico, serie, host, capa, velas, niveles, ajustar, timeToX, xToTime, redibujar: solicitarDibujo,
    get barras() { return barras; }, get paso() { return paso; }, get cifras() { return cifras; },
    alDatos: f => ganchosDatos.push(f), alDibujar: f => ganchosDibujo.push(f)
  };
};
