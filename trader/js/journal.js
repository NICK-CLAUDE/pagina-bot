/* Diario: calendario de resultados, estadísticas, lista de operaciones y ficha de cada una con sus notas. */
window.V = window.V || {};
(() => {
  "use strict";
  const U = () => V.util;
  const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
  const DIAS = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];
  const EMOCIONES = ["calma", "ansiedad", "miedo", "euforia", "fomo", "enojo"];
  const ERRORES = ["Entré tarde", "Moví el stop", "Sin plan", "Sobreoperé", "Horario prohibido"];
  const SUB = [["calendario", "Calendario", "i-cal"], ["stats", "Estadísticas", "i-bars"], ["lista", "Operaciones", "i-list"]];
  const CUENTAS = [["todas", "Ambas"], ["10k", "Challenge 10k"], ["fp", "Fondeada 5k"]];
  const PASOS = { M3: 180, M15: 900, H1: 3600, H4: 14400, D1: 86400 };

  let raiz, datos = { trades: [] }, cargado = false, errorCarga = "", cargando = false, ultimaLectura = null;
  let sub = "lista", filtro = { cuenta: "todas", sim: "", res: "", setup: "", tag: "", desde: "", hasta: "" };
  let mes = null, diaSel = "", timer = 0, revisionNotas = 0;
  const hoy = () => new Date(Date.now() - 3 * 3600 * 1000); // hoy en Argentina (UTC-3), leer con getUTC*
  const activo = () => document.body.dataset.vista === "diario";

  /* ---------- Datos ---------- */
  const art = ts => new Date((ts + U().SHIFT) * 1000);
  const pad = n => String(n).padStart(2, "0");
  const clave = d => d.getUTCFullYear() + "-" + pad(d.getUTCMonth() + 1) + "-" + pad(d.getUTCDate());
  function preparar(t) {
    const lado = /^(compra|buy|long)$/i.test(t.lado) ? 1 : -1;
    const slI = t.sli > 0 ? t.sli : t.sl, riesgo = slI > 0 ? Math.abs(t.pa - slI) : 0;
    const r = riesgo > 0 ? (t.pc - t.pa) * lado / riesgo : null;
    const d = art(t.ci);
    return { ...t, _lado: lado, _R: r, _dia: clave(d), _dow: (d.getUTCDay() + 6) % 7, _hora: d.getUTCHours(), _ab: art(t.ab), _setup: t.nota?.setup || "", _tags: t.nota?.etiquetas || [], _emo: t.nota?.emocion || "" };
  }
  async function cargar() {
    if (cargando) return;
    cargando = true;
    const revision = revisionNotas;
    try {
      const d = await panelApi.get("api/journal");
      if (revision !== revisionNotas) return;
      if (!Array.isArray(d?.trades)) throw Error("El diario todavía no está disponible.");
      const lectura = JSON.stringify(d.trades);
      if (ultimaLectura === lectura && !errorCarga) return;
      ultimaLectura = lectura;
      datos = { trades: d.trades.map(preparar).sort((a, b) => b.ci - a.ci) };
      errorCarga = ""; cargado = true;
    } catch (e) { errorCarga = e.message; }
    finally { cargando = false; }
    if (activo()) pintar();
  }
  const deCuenta = t => filtro.cuenta === "todas" || t.cuenta === filtro.cuenta;
  const filtrar = () => datos.trades.filter(t =>
    deCuenta(t) && (!filtro.sim || t.sim === filtro.sim) &&
    (!filtro.res || (filtro.res === "g" ? t.neto > 0 : filtro.res === "p" ? t.neto < 0 : t.neto === 0)) && (!filtro.setup || t._setup === filtro.setup) &&
    (!filtro.tag || t._tags.includes(filtro.tag)) &&
    (!filtro.desde || t._dia >= filtro.desde) && (!filtro.hasta || t._dia <= filtro.hasta));
  const suma = l => l.reduce((v, t) => v + t.neto, 0);
  const usd = (v, f = true) => U().usd(v, f);
  const cls = v => v > 0 ? "pos" : v < 0 ? "neg" : "";
  const nf2 = U().nf(2), nf0 = U().nf(0);
  const corto = v => (v > 0 ? "+" : "") + (Math.abs(v) >= 1000 ? nf0 : nf2).format(v);
  const pantallaChica = matchMedia("(max-width:899px)");
  function importeCalendario(v) {
    if (!pantallaChica.matches) return corto(v);
    const n = Math.sign(v) * Math.round(Math.abs(v));
    return (n > 0 ? "+" : "") + n;
  }

  /* ---------- Utilidades de interfaz ---------- */
  const dom = (...a) => U().dom(...a);
  function tip() {
    let t = document.getElementById("tip");
    if (!t) { t = dom("div", null, "tip"); t.id = "tip"; t.hidden = true; document.body.append(t); }
    return t;
  }
  function ponerTips(host) {
    const t = tip();
    const mostrar = (e, el) => {
      t.textContent = el.dataset.tip; t.hidden = false;
      const r = t.getBoundingClientRect(), x = Math.min(innerWidth - r.width - 8, Math.max(8, e.clientX + 12)), y = e.clientY - r.height - 12;
      t.style.left = x + "px"; t.style.top = (y < 8 ? e.clientY + 18 : y) + "px";
    };
    host.addEventListener("pointermove", e => { const el = e.target.closest("[data-tip]"); if (el) mostrar(e, el); else t.hidden = true; });
    host.addEventListener("pointerleave", () => { t.hidden = true; });
    host.addEventListener("pointerdown", e => { const el = e.target.closest("[data-tip]"); if (el && e.pointerType === "touch") { mostrar(e, el); setTimeout(() => { t.hidden = true; }, 2500); } });
  }
  const svgEl = (tag, attrs = {}, txt) => {
    const e = document.createElementNS("http://www.w3.org/2000/svg", tag);
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
    if (txt != null) e.textContent = txt;
    return e;
  };
  function segmentado(opciones, actual, alElegir, etiqueta) {
    const g = dom("div", null, "seg"); g.setAttribute("role", "group"); g.setAttribute("aria-label", etiqueta);
    for (const [v, txt] of opciones) { const b = dom("button", txt); b.setAttribute("aria-pressed", String(v === actual)); b.onclick = () => alElegir(v); g.append(b); }
    return g;
  }

  /* ---------- Estructura ---------- */
  function init() {
    raiz = document.getElementById("vista-diario");
    ponerTips(raiz);
    pantallaChica.addEventListener("change", () => { if (activo() && sub === "calendario") pintar(); });
    let ancho = 0;
    new ResizeObserver(() => {
      const w = raiz.clientWidth;
      if (w && w !== ancho) { const cambio = ancho; ancho = w; if (cambio && activo() && sub === "stats") pintarStats(raiz.querySelector(".d-cuerpo")); }
    }).observe(raiz);
  }
  function mostrar() {
    if (!mes) { const h = hoy(); mes = { y: h.getUTCFullYear(), m: h.getUTCMonth() }; }
    pintar();
    cargar();
    clearInterval(timer); timer = setInterval(() => { if (activo() && !document.hidden) cargar(); }, 30000);
  }
  function pintar() {
    const cab = dom("div", null, "d-cab");
    cab.append(segmentado(SUB.map(([v, t]) => [v, t]), sub, v => { sub = v; pintar(); }, "Vista del diario"), segmentado(CUENTAS, filtro.cuenta, v => { filtro.cuenta = v; pintar(); }, "Cuenta"));
    const cuerpo = dom("div", null, "d-cuerpo");
    raiz.replaceChildren(cab, ...(sub === "calendario" ? [] : [barraFiltros()]), cuerpo);
    if (errorCarga) {
      const aviso = dom("div", null, "diario-aviso"), boton = dom("button", "Reintentar", "sec");
      aviso.setAttribute("role", "status");
      aviso.append(dom("span", (cargado ? "Últimos datos guardados en pantalla. " : "") + errorCarga), boton);
      boton.onclick = () => { boton.disabled = true; boton.textContent = "Cargando…"; cargar(); };
      raiz.insertBefore(aviso, cuerpo);
    }
    if (!cargado) { if (!errorCarga) cuerpo.append(dom("p", "Cargando diario…", "empty")); return; }
    if (!datos.trades.length) {
      cuerpo.append(vacioDiario()); return;
    }
    if (sub === "calendario") pintarCalendario(cuerpo);
    else if (sub === "stats") pintarStats(cuerpo);
    else pintarLista(cuerpo);
  }
  function vacioDiario() {
    const v = dom("div", null, "empty grande");
    v.append(dom("b", "Todavía no hay operaciones en el diario."), dom("p", "Cuando cierres una operación manual, vas a ver el resultado y vas a poder agregar tus notas."));
    return v;
  }
  function barraFiltros() {
    const d = dom("details", null, "filtros"); d.open = matchMedia("(min-width:900px)").matches;
    const cuentaLista = datos.trades.filter(deCuenta);
    const uniq = f => [...new Set(cuentaLista.flatMap(f).filter(Boolean))].sort();
    const activos = Object.entries(filtro).filter(([k, v]) => k !== "cuenta" && v).length;
    d.append(dom("summary", "Filtros" + (activos ? " (" + activos + ")" : "")));
    const fila = dom("div", null, "filtros-fila");
    const sel = (k, etq, opciones) => {
      const l = dom("label", etq + " "); const s = document.createElement("select");
      s.append(new Option("Todos", ""));
      for (const o of opciones) s.append(Array.isArray(o) ? new Option(o[1], o[0]) : new Option(o, o));
      s.value = filtro[k]; s.onchange = () => { filtro[k] = s.value; pintar(); document.querySelector(".filtros")?.setAttribute("open", ""); };
      l.append(s); return l;
    };
    fila.append(sel("sim", "Símbolo", uniq(t => [t.sim])), sel("res", "Resultado", [["g", "Ganadas"], ["p", "Perdidas"], ["e", "Sin cambio"]]), sel("setup", "Setup", uniq(t => [t._setup])), sel("tag", "Etiqueta", uniq(t => t._tags)));
    for (const [k, etq] of [["desde", "Desde"], ["hasta", "Hasta"]]) {
      const l = dom("label", etq + " "), i = document.createElement("input"); i.type = "date"; i.value = filtro[k];
      i.onchange = () => { filtro[k] = i.value; pintar(); document.querySelector(".filtros")?.setAttribute("open", ""); };
      l.append(i); fila.append(l);
    }
    if (activos) { const b = dom("button", "Limpiar filtros", "sec"); b.onclick = () => { filtro = { ...filtro, sim: "", res: "", setup: "", tag: "", desde: "", hasta: "" }; pintar(); }; fila.append(b); }
    d.append(fila);
    return d;
  }

  /* ---------- Calendario ---------- */
  function pintarCalendario(host) {
    const lista = datos.trades.filter(deCuenta);
    const porDia = new Map();
    for (const t of lista) { if (!porDia.has(t._dia)) porDia.set(t._dia, []); porDia.get(t._dia).push(t); }
    const { y, m } = mes;
    const delMes = lista.filter(t => t._dia.startsWith(y + "-" + pad(m + 1)));
    const total = suma(delMes), ganDias = [...porDia].filter(([k, l]) => k.startsWith(y + "-" + pad(m + 1)) && suma(l) > 0).length;
    const diasOp = [...porDia].filter(([k]) => k.startsWith(y + "-" + pad(m + 1))).length;

    const nav = dom("div", null, "cal-nav");
    const mv = d => { const x = new Date(Date.UTC(y, m + d, 1)); mes = { y: x.getUTCFullYear(), m: x.getUTCMonth() }; diaSel = ""; pintar(); };
    const ant = dom("button", null, "icon"); ant.setAttribute("aria-label", "Mes anterior"); ant.innerHTML = '<svg><use href="#i-left"/></svg>'; ant.onclick = () => mv(-1);
    const sig = dom("button", null, "icon"); sig.setAttribute("aria-label", "Mes siguiente"); sig.innerHTML = '<svg><use href="#i-right"/></svg>'; sig.onclick = () => mv(1);
    const tit = dom("h2", MESES[m][0].toUpperCase() + MESES[m].slice(1) + " " + y);
    const resumen = dom("p", null, "cal-res");
    resumen.append(dom("b", usd(total), cls(total)), document.createTextNode(` · ${delMes.length} operaciones · ${diasOp ? ganDias + " de " + diasOp + " días en verde" : "sin operaciones este mes"}`));
    const hoyBtn = dom("button", "Hoy", "sec"); hoyBtn.onclick = () => { const h = hoy(); mes = { y: h.getUTCFullYear(), m: h.getUTCMonth() }; diaSel = clave(h); pintar(); };
    nav.append(ant, tit, sig, resumen, hoyBtn);

    const primero = new Date(Date.UTC(y, m, 1)), off = (primero.getUTCDay() + 6) % 7, nd = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
    const semanas = Math.ceil((off + nd) / 7);
    const totalesDia = new Map([...porDia].map(([k, l]) => [k, suma(l)]));
    const max = Math.max(1, ...[...totalesDia].filter(([k]) => k.startsWith(y + "-" + pad(m + 1))).map(([, v]) => Math.abs(v)));
    const grid = dom("div", null, "cal-grid"); grid.setAttribute("role", "group"); grid.setAttribute("aria-label", tit.textContent);
    for (const n of DIAS) grid.append(dom("div", n, "cal-dn"));
    grid.append(dom("div", "Semana", "cal-dn sem"));
    const hk = clave(hoy());
    for (let s = 0; s < semanas; s++) {
      let tsem = 0, nsem = 0;
      for (let d = 0; d < 7; d++) {
        const n = s * 7 + d - off + 1;
        if (n < 1 || n > nd) { grid.append(dom("div", null, "cal-c vacia")); continue; }
        const k = y + "-" + pad(m + 1) + "-" + pad(n), ls = porDia.get(k) || [], v = totalesDia.get(k) || 0;
        tsem += v; nsem += ls.length;
        const c = dom("button", null, "cal-c" + (k === hk ? " hoy" : "") + (k === diaSel ? " sel" : "") + (ls.length ? "" : " sin"));
        c.setAttribute("aria-pressed", String(k === diaSel));
        if (k === hk) c.setAttribute("aria-current", "date");
        c.append(dom("span", String(n), "n"));
        if (ls.length) {
          const a = 0.16 + 0.42 * Math.sqrt(Math.min(1, Math.abs(v) / max));
          c.style.background = v === 0 ? "rgba(120,130,150,.2)" : v > 0 ? `rgba(46,189,133,${a})` : `rgba(246,70,93,${a})`;
          c.append(dom("b", importeCalendario(v), "p"), dom("small", ls.length + (ls.length === 1 ? " op." : " ops."), "o"));
          const g = ls.filter(t => t.neto > 0).length;
          c.dataset.tip = `${n} de ${MESES[m]}: ${usd(v)} · ${ls.length} operaciones · ${g} ganadas, ${ls.filter(t => t.neto < 0).length} perdidas`;
        }
        c.setAttribute("aria-label", `${n} de ${MESES[m]}` + (ls.length ? `: ${usd(v)}, ${ls.length} operaciones` : ": sin operaciones"));
        c.onclick = () => { diaSel = diaSel === k ? "" : k; pintar(); document.querySelector(".d-dia")?.scrollIntoView({ block: "nearest" }); };
        grid.append(c);
      }
      const w = dom("div", null, "cal-c semana" + (nsem ? "" : " sin"));
      w.append(dom("span", "Sem. " + (s + 1), "n"));
      if (nsem) { w.append(dom("b", importeCalendario(tsem), "p " + cls(tsem)), dom("small", nsem + (nsem === 1 ? " op." : " ops."), "o")); w.dataset.tip = `Semana ${s + 1}: ${usd(tsem)} · ${nsem} operaciones`; }
      grid.append(w);
    }
    const leyenda = dom("p", "USD por día de cierre, en hora argentina. El verde indica ganancia y el rojo, pérdida. La intensidad refleja el importe.", "leyenda");
    host.append(nav, grid, leyenda);
    const detalle = dom("section", null, "d-dia");
    if (diaSel && porDia.has(diaSel)) {
      const l = porDia.get(diaSel);
      detalle.append(dom("h3", `Operaciones del ${Number(diaSel.slice(8))} de ${MESES[Number(diaSel.slice(5, 7)) - 1]} · ${usd(suma(l))}`));
      detalle.append(filas(l));
    } else detalle.append(dom("p", diaSel ? "Ese día no hubo operaciones." : "Tocá un día para ver sus operaciones.", "pista"));
    host.append(detalle);
  }

  /* ---------- Lista ---------- */
  const fechaLarga = new Intl.DateTimeFormat("es-AR", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  const hora = ts => { const d = art(ts); return pad(d.getUTCHours()) + ":" + pad(d.getUTCMinutes()); };
  const motivo = t => ({ TP: "Objetivo tocado", SL: "Stop tocado", MANUAL: "Cierre manual" }[String(t.motivo).toUpperCase()] || t.motivo || "Motivo sin registrar");
  function precio(t, p) {
    if (!Number.isFinite(p)) return "—";
    const dig = V.terminal.info(t.sim).dig ?? Math.max(...[t.pa, t.pc].map(v => String(v).split(".")[1]?.length || 0));
    return U().nf(dig).format(p);
  }
  function filas(lista) {
    const ul = dom("ul", null, "op-lista");
    for (const t of lista) {
      const li = dom("li"), b = dom("button", null, "op-fila");
      b.dataset.id = t.id;
      const ico = dom("span", null, "ico-wrap"); ico.innerHTML = V.icono({ sim: t.sim, grupo: V.terminal.info(t.sim).grupo });
      const fecha = dom("span", hora(t.ci) + " · " + (U().ACC[t.cuenta] || t.cuenta), "op-fecha");
      const sim = dom("span", null, "op-sim"); sim.append(ico, dom("b", t.sim), dom("span", t._lado > 0 ? "Compra" : "Venta", "chip" + (t._lado > 0 ? "" : " sell")));
      const neto = dom("b", usd(t.neto), "op-neto " + cls(t.neto));
      const precios = dom("span", null, "op-precios");
      for (const [etiqueta, valor] of [["Entrada", t.pa], ["Salida", t.pc]]) {
        const item = dom("span", etiqueta + " ");
        item.append(dom("b", precio(t, valor)));
        precios.append(item);
      }
      const nota = dom("span", null, "op-nota");
      if (t._setup) nota.append(dom("span", t._setup, "etq"));
      for (const x of t._tags.slice(0, 2)) nota.append(dom("span", x, "etq tag"));
      if (t.nota?.calificacion) nota.append(dom("span", "★".repeat(t.nota.calificacion), "est"));
      const cierre = dom("span", motivo(t), "op-cierre");
      if (t._R != null) cierre.append(" · ", dom("span", nf2.format(t._R) + " R"));
      b.append(sim, neto, fecha, dom("span", nf2.format(t.lote) + " lotes", "op-lote"), precios, cierre);
      if (nota.childNodes.length) b.append(nota);
      b.onclick = () => ficha(t);
      li.append(b); ul.append(li);
    }
    return ul;
  }
  function pintarLista(host) {
    const l = filtrar();
    const fecha = hoy(), dia = clave(fecha);
    fecha.setUTCDate(fecha.getUTCDate() - (fecha.getUTCDay() + 6) % 7);
    const lunes = clave(fecha), resumen = dom("dl", null, "op-totales");
    for (const [titulo, inicio] of [["Hoy", dia], ["Esta semana", lunes]]) {
      const total = suma(l.filter(t => t._dia >= inicio && t._dia <= dia));
      const item = dom("div");
      item.append(dom("dt", titulo), dom("dd", usd(total), cls(total)));
      resumen.append(item);
    }
    host.append(resumen, dom("h2", "Historial de operaciones", "op-titulo"));
    if (!l.length) { host.append(dom("p", "Ninguna operación coincide con los filtros.", "empty")); return; }
    for (const { k, ls, v } of grupos(l, t => t._dia, (a, b) => b.k.localeCompare(a.k))) {
      const dia = dom("section", null, "op-dia"), titulo = dom("h3");
      const fecha = dom("time", fechaLarga.format(art(ls[0].ci)));
      fecha.dateTime = k;
      titulo.append(fecha, dom("span", usd(v), cls(v)));
      dia.append(titulo, filas(ls)); host.append(dia);
    }
  }

  /* ---------- Estadísticas ---------- */
  function rachas(l) {
    const o = [...l].sort((a, b) => a.ci - b.ci); let g = 0, p = 0, mg = 0, mp = 0;
    for (const t of o) {
      g = t.neto > 0 ? g + 1 : 0;
      p = t.neto < 0 ? p + 1 : 0;
      mg = Math.max(mg, g); mp = Math.max(mp, p);
    }
    return [mg, mp];
  }
  function grupos(l, f, orden) {
    const m = new Map();
    for (const t of l) { const k = f(t); if (k == null || k === "") continue; if (!m.has(k)) m.set(k, []); m.get(k).push(t); }
    const r = [...m].map(([k, ls]) => ({ k, ls, v: suma(ls) }));
    return orden ? r.sort(orden) : r.sort((a, b) => b.v - a.v);
  }
  function barrasH(titulo, ayuda, items, ico) {
    const sec = dom("section", null, "graf-card");
    sec.append(dom("h3", titulo), dom("p", ayuda, "pista"));
    if (!items.length) { sec.append(dom("p", "Sin datos todavía.", "pista")); return sec; }
    const max = Math.max(...items.map(i => Math.abs(i.v)), 1);
    const caja = dom("div", null, "hbars");
    for (const it of items) {
      const fila = dom("div", null, "hb"), lab = dom("span", null, "hb-l");
      if (ico) { const w = dom("span", null, "ico-wrap"); w.innerHTML = V.icono({ sim: it.k, grupo: V.terminal.info(it.k).grupo }); lab.append(w); }
      lab.append(document.createTextNode(U().safe(it.etq || it.k)));
      const pista = dom("span", null, "hb-pista"), barra = dom("i", null, it.v >= 0 ? "g" : "p");
      barra.style.width = Math.max(1.5, Math.abs(it.v) / max * 50) + "%";
      pista.append(barra);
      const g = it.ls.filter(t => t.neto > 0).length;
      fila.dataset.tip = `${it.etq || it.k}: ${usd(it.v)} · ${it.ls.length} operaciones · ${Math.round(g / it.ls.length * 100)} % ganadoras`;
      fila.append(lab, pista, dom("b", corto(it.v), "hb-v " + cls(it.v)));
      caja.append(fila);
    }
    sec.append(caja);
    return sec;
  }
  function pintarStats(host) {
    if (!host) return;
    host.replaceChildren();
    const l = filtrar();
    if (!l.length) { host.append(dom("p", "Ninguna operación coincide con los filtros.", "empty")); return; }
    const gan = l.filter(t => t.neto > 0), per = l.filter(t => t.neto < 0), empates = l.length - gan.length - per.length;
    const bruto = suma(gan), perdida = -suma(per);
    const wr = gan.length / l.length, avgG = gan.length ? bruto / gan.length : 0, avgP = per.length ? perdida / per.length : 0;
    const esp = l.length ? suma(l) / l.length : 0, conR = l.filter(t => t._R != null), rProm = conR.length ? conR.reduce((v, t) => v + t._R, 0) / conR.length : null;
    const [rg, rp] = rachas(l), mejor = l.reduce((a, b) => b.neto > a.neto ? b : a), peor = l.reduce((a, b) => b.neto < a.neto ? b : a);
    const kpis = [
      ["Resultado neto", usd(suma(l)), "Todo lo ganado menos lo perdido", cls(suma(l))],
      ["Operaciones", String(l.length), `${gan.length} ganadas · ${per.length} perdidas` + (empates ? ` · ${empates} sin cambio` : ""), ""],
      ["% ganadoras", Math.round(wr * 100) + " %", "De cada 100 operaciones, cuántas terminan en verde", ""],
      ["Factor de ganancia", perdida > 0 ? nf2.format(bruto / perdida) : "sin pérdidas", "Profit factor: lo que ganás por cada 1 USD que perdés", bruto > perdida ? "pos" : "neg"],
      ["Ganancia promedio", usd(avgG), "Promedio de las operaciones ganadoras", "pos"],
      ["Pérdida promedio", usd(-avgP), "Promedio de las operaciones perdedoras", "neg"],
      ["Esperanza por operación", usd(esp), "Lo que en promedio deja cada operación", cls(esp)],
      ["R promedio", rProm == null ? "-" : (rProm > 0 ? "+" : "") + nf2.format(rProm) + " R", "R = cuántas veces el riesgo inicial ganaste o perdiste", cls(rProm)],
      ["Mejor operación", usd(mejor.neto), `${mejor.sim} · ${mejor._dia}`, cls(mejor.neto)],
      ["Peor operación", usd(peor.neto), `${peor.sim} · ${peor._dia}`, cls(peor.neto)],
      ["Racha ganadora", rg + " seguidas", "La más larga de operaciones ganadas", ""],
      ["Racha perdedora", rp + " seguidas", "La más larga de operaciones perdidas", ""]
    ];
    const dl = dom("dl", null, "kpis");
    for (const [k, v, a, c] of kpis) { const d = dom("div"); d.append(dom("dt", k), dom("dd", v, c), dom("small", a)); dl.append(d); }
    host.append(dl);
    const leyenda = dom("p", null, "leyenda"); leyenda.innerHTML = '<i class="sw g"></i> Ganancia <i class="sw p"></i> Pérdida';
    host.append(leyenda);

    host.append(curva(l));
    const rejilla = dom("div", null, "graf-rejilla");
    rejilla.append(barrasH("Por símbolo", "Cuánto dejó cada instrumento.", grupos(l, t => t.sim).map(g => ({ ...g })), true));
    rejilla.append(barrasH("Por día de la semana", "Qué días te convienen.", grupos(l, t => DIAS[t._dow], (a, b) => DIAS.indexOf(a.k) - DIAS.indexOf(b.k))));
    rejilla.append(horas(l));
    rejilla.append(barrasH("Por setup", "Qué tipo de entrada funciona. Se anota en la ficha de cada operación.", grupos(l, t => t._setup || "Sin setup")));
    rejilla.append(barrasH("Por emoción", "Cómo te sentías al operar.", grupos(l, t => t._emo ? t._emo[0].toUpperCase() + t._emo.slice(1) : "Sin anotar")));
    host.append(rejilla);
  }
  function curva(l) {
    const sec = dom("section", null, "graf-card ancha");
    sec.append(dom("h3", "Curva de resultado"), dom("p", "Resultado acumulado de las operaciones, de la más vieja a la más nueva.", "pista"));
    const o = [...l].sort((a, b) => a.ci - b.ci); let acc = 0;
    const pts = o.map((t, i) => ({ i, y: (acc += t.neto), t }));
    const host = dom("div", null, "curva");
    sec.append(host);
    requestAnimationFrame(() => {
      const W = Math.max(280, host.clientWidth || 600), H = W < 500 ? 190 : 240, m = { l: 52, r: 12, t: 12, b: 24 };
      const ys = [0, ...pts.map(p => p.y)], lo = Math.min(...ys), hi = Math.max(...ys), span = hi - lo || 1;
      const X = i => m.l + (i + 1) / pts.length * (W - m.l - m.r), Y = v => m.t + (1 - (v - lo) / span) * (H - m.t - m.b);
      const s = svgEl("svg", { viewBox: `0 0 ${W} ${H}`, width: W, height: H, role: "img", "aria-label": "Curva de resultado acumulado" });
      for (let k = 0; k <= 4; k++) {
        const v = lo + span * k / 4, y = Y(v);
        s.append(svgEl("line", { x1: m.l, x2: W - m.r, y1: y, y2: y, class: "grid" }), svgEl("text", { x: m.l - 6, y: y + 4, "text-anchor": "end", class: "eje" }, U().nf(0).format(v)));
      }
      s.append(svgEl("line", { x1: m.l, x2: W - m.r, y1: Y(0), y2: Y(0), class: "cero" }));
      s.append(svgEl("polyline", { points: [`${m.l},${Y(0)}`, ...pts.map(p => `${X(p.i).toFixed(1)},${Y(p.y).toFixed(1)}`)].join(" "), class: "linea" }));
      const paso = Math.max(1, Math.ceil(pts.length / 120));
      for (const p of pts) if (p.i % paso === 0 || p.i === pts.length - 1) {
        const c = svgEl("circle", { cx: X(p.i), cy: Y(p.y), r: 4, class: "pt", "data-tip": `Operación ${p.i + 1} (${p.t._dia}, ${p.t.sim}): ${usd(p.t.neto)} · acumulado ${usd(p.y)}` });
        s.append(c);
      }
      s.append(svgEl("text", { x: m.l, y: H - 6, class: "eje" }, pts[0].t._dia), svgEl("text", { x: W - m.r, y: H - 6, "text-anchor": "end", class: "eje" }, pts.at(-1).t._dia));
      host.replaceChildren(s);
    });
    return sec;
  }
  function horas(l) {
    const sec = dom("section", null, "graf-card");
    sec.append(dom("h3", "Por hora del día"), dom("p", "Hora de cierre, en hora de Argentina.", "pista"));
    const porH = Array.from({ length: 24 }, (_, h) => ({ h, ls: l.filter(t => t._hora === h) })).map(x => ({ ...x, v: suma(x.ls) }));
    const max = Math.max(1, ...porH.map(x => Math.abs(x.v)));
    const W = 320, H = 150, base = 78, ancho = W / 24;
    const s = svgEl("svg", { viewBox: `0 0 ${W} ${H}`, class: "horas", role: "img", "aria-label": "Resultado por hora" });
    s.append(svgEl("line", { x1: 0, x2: W, y1: base, y2: base, class: "cero" }));
    for (const x of porH) {
      if (x.ls.length) {
        const alto = Math.max(2, Math.abs(x.v) / max * 62), y = x.v >= 0 ? base - alto : base;
        s.append(svgEl("rect", { x: x.h * ancho + 1.5, y, width: ancho - 3, height: alto, class: x.v >= 0 ? "g" : "p", "data-tip": `${pad(x.h)}:00 hs: ${usd(x.v)} · ${x.ls.length} operaciones` }));
      }
      if (x.h % 3 === 0) s.append(svgEl("text", { x: x.h * ancho + ancho / 2, y: H - 6, "text-anchor": "middle", class: "eje" }, pad(x.h)));
    }
    sec.append(s);
    return sec;
  }

  /* ---------- Ficha de una operación ---------- */
  function duracion(seg) {
    if (seg < 3600) return Math.max(1, Math.round(seg / 60)) + " min";
    if (seg < 86400) return Math.floor(seg / 3600) + " h " + Math.round(seg % 3600 / 60) + " min";
    return Math.floor(seg / 86400) + " d " + Math.round(seg % 86400 / 3600) + " h";
  }
  async function reducir(file) {
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise((ok, mal) => { const i = new Image(); i.onload = () => ok(i); i.onerror = mal; i.src = url; });
      let esc = Math.min(1, 1600 / Math.max(img.width, img.height)), q = 0.85;
      for (let n = 0; n < 8; n++) {
        const c = document.createElement("canvas"); c.width = Math.round(img.width * esc); c.height = Math.round(img.height * esc);
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        const d = c.toDataURL("image/jpeg", q);
        if ((d.length - 23) * 0.75 <= 1.4e6) return d;
        q -= 0.1; esc *= 0.85;
      }
      throw Error("La imagen es demasiado grande.");
    } finally { URL.revokeObjectURL(url); }
  }
  function ficha(t) {
    const cuerpo = dom("div", null, "hoja-cuerpo ficha");
    const cabecera = dom("div", null, "f-res");
    const icoW = dom("span", null, "ico-wrap"); icoW.innerHTML = V.icono({ sim: t.sim, grupo: V.terminal.info(t.sim).grupo });
    const datosR = [
      ["Resultado", usd(t.neto), cls(t.neto)], ["R", t._R == null ? "-" : (t._R > 0 ? "+" : "") + nf2.format(t._R), cls(t._R)],
      ["Duración", duracion(t.ci - t.ab), ""], ["Lote", nf2.format(t.lote), ""], ["Cuenta", U().ACC[t.cuenta] || t.cuenta, ""]
    ];
    cabecera.append(dom("span", null, "f-titulo"));
    cabecera.firstChild.append(icoW, dom("b", t.sim), dom("span", t._lado > 0 ? "Compra" : "Venta", "chip" + (t._lado > 0 ? "" : " sell")), dom("small", motivo(t)));
    const kv = dom("dl", null, "f-kv");
    for (const [k, v, c] of datosR) { const d = dom("div"); d.append(dom("dt", k), dom("dd", v, c)); kv.append(d); }
    const grafHost = dom("div", null, "f-graf"), grafMsg = dom("p", "Cargando velas…", "f-msg");
    const dur = t.ci - t.ab;
    const tf = dur < 10800 ? "M3" : dur <= 86400 ? "M15" : "H1";
    const tituloGraf = dom("h3", tf + " · Hora argentina", "f-intervalo");
    const ejecuciones = dom("div", null, "f-ejecuciones");
    for (const [etiqueta, ts, p] of [["Entrada", t.ab, t.pa], ["Salida", t.ci, t.pc]]) {
      const item = dom("div"), fecha = art(ts);
      item.append(dom("span", etiqueta), dom("b", precio(t, p)), dom("small", pad(fecha.getUTCDate()) + "/" + pad(fecha.getUTCMonth() + 1) + " · " + hora(ts)));
      ejecuciones.append(item);
    }
    grafHost.append(grafMsg);
    const nota = Object.assign({ nota: "", setup: "", etiquetas: [], emocion: "", calificacion: 0, errores: [] }, t.nota || {});
    const est = { ...nota, etiquetas: [...nota.etiquetas], errores: [...nota.errores], captura: undefined };
    const form = dom("form", null, "f-form"); form.noValidate = true;
    const campo = (etq, nodo, ayuda) => { const g = dom("div", null, "f-campo"); const l = dom("span", etq, "f-etq"); g.append(l, nodo); if (ayuda) g.append(dom("small", ayuda)); return g; };

    const setupI = document.createElement("input"); setupI.maxLength = 80; setupI.value = est.setup; setupI.setAttribute("list", "lista-setups"); setupI.setAttribute("aria-label", "Setup");
    setupI.placeholder = "Ej. ruptura de rango, rebote en soporte"; setupI.oninput = () => { est.setup = setupI.value; };
    const dl = document.createElement("datalist"); dl.id = "lista-setups";
    for (const s of new Set(datos.trades.map(x => x._setup).filter(Boolean))) dl.append(new Option(s, s));

    const etqBox = dom("div", null, "tags");
    const etqI = document.createElement("input"); etqI.maxLength = 30; etqI.placeholder = "Escribí y apretá Enter"; etqI.setAttribute("aria-label", "Agregar etiqueta");
    const pintarTags = () => {
      etqBox.replaceChildren(...est.etiquetas.map(x => { const c = dom("button", x + " ×", "tagchip"); c.type = "button"; c.setAttribute("aria-label", "Quitar etiqueta " + x); c.onclick = () => { est.etiquetas = est.etiquetas.filter(e => e !== x); pintarTags(); }; return c; }), etqI);
    };
    const addTag = () => { const v = etqI.value.trim().replace(/,$/, "").slice(0, 30); if (v && !est.etiquetas.includes(v) && est.etiquetas.length < 10) est.etiquetas.push(v); etqI.value = ""; pintarTags(); };
    etqI.onkeydown = e => { if (e.key === "Enter" || e.key === ",") { e.preventDefault(); e.stopPropagation(); addTag(); etqI.focus(); } };
    etqI.onblur = () => { if (etqI.value.trim()) addTag(); };
    pintarTags();

    const emoBox = dom("div", null, "seg emo"); emoBox.setAttribute("role", "group"); emoBox.setAttribute("aria-label", "Emoción");
    const pintarEmo = () => emoBox.replaceChildren(...EMOCIONES.map(e => { const b = dom("button", e[0].toUpperCase() + e.slice(1)); b.type = "button"; b.setAttribute("aria-pressed", String(est.emocion === e)); b.onclick = () => { est.emocion = est.emocion === e ? "" : e; pintarEmo(); }; return b; }));
    pintarEmo();

    const estBox = dom("div", null, "estrellas"); estBox.setAttribute("role", "group"); estBox.setAttribute("aria-label", "Calificación de 0 a 5");
    const pintarEst = () => estBox.replaceChildren(...[1, 2, 3, 4, 5].map(n => { const b = dom("button"); b.type = "button"; b.innerHTML = '<svg><use href="#i-star"/></svg>'; b.setAttribute("aria-label", n + (n === 1 ? " estrella" : " estrellas")); b.setAttribute("aria-pressed", String(est.calificacion >= n)); b.onclick = () => { est.calificacion = est.calificacion === n ? 0 : n; pintarEst(); }; return b; }));
    pintarEst();

    const errBox = dom("div", null, "checks");
    for (const e of ERRORES) {
      const l = dom("label"), i = document.createElement("input"); i.type = "checkbox"; i.checked = est.errores.includes(e);
      i.onchange = () => { est.errores = i.checked ? [...est.errores, e] : est.errores.filter(x => x !== e); };
      l.append(i, document.createTextNode(" " + e)); errBox.append(l);
    }
    const txt = document.createElement("textarea"); txt.rows = 4; txt.maxLength = 4000; txt.value = est.nota; txt.placeholder = "¿Qué viste? ¿Qué pensabas? ¿Qué harías distinto?"; txt.setAttribute("aria-label", "Notas"); txt.oninput = () => { est.nota = txt.value; };
    const archivo = document.createElement("input"); archivo.type = "file"; archivo.accept = "image/*"; archivo.setAttribute("aria-label", "Subir captura");
    const prev = dom("img", null, "f-captura"); prev.alt = "Captura de la operación"; prev.hidden = true;
    const capMsg = dom("small", "");
    let capturaPendiente = null, urlGuardada = null;
    archivo.onchange = async () => {
      const f = archivo.files?.[0]; if (!f) return;
      const intento = reducir(f); capturaPendiente = intento;
      guardar.disabled = true; capMsg.textContent = "Preparando captura…";
      try {
        const imagen = await intento;
        if (capturaPendiente !== intento || !prev.isConnected) return;
        est.captura = imagen; prev.src = imagen; prev.hidden = false; capMsg.textContent = "Se guardará junto con las notas.";
      } catch (e) {
        if (capturaPendiente === intento) capMsg.textContent = e.message || "No se pudo leer la imagen.";
      } finally {
        if (capturaPendiente === intento) { guardar.disabled = false; capturaPendiente = null; }
      }
    };
    if (t.nota?.captura) panelApi.blob("api/journal_img/" + encodeURIComponent(t.id)).then(b => {
      if (!prev.isConnected || est.captura) return;
      urlGuardada = URL.createObjectURL(b); prev.src = urlGuardada; prev.hidden = false;
    }).catch(() => { if (!est.captura && !capturaPendiente) capMsg.textContent = "No se pudo cargar la captura guardada."; });
    const capBox = dom("div", null, "captura"); capBox.append(archivo, prev, capMsg);

    const msg = dom("p", null, "validation"); msg.hidden = true;
    const guardar = dom("button", "Guardar notas", "primary"); guardar.type = "submit";
    form.append(campo("Setup", setupI, "El tipo de entrada: así después ves cuál te funciona."), dl, campo("Etiquetas", etqBox), campo("Emoción al operar", emoBox), campo("Calificación de la operación", estBox, "0 = no la calificás. 5 = salió como la planeaste."), campo("Errores", errBox), campo("Notas", txt), campo("Captura de pantalla", capBox), msg, guardar);
    form.onsubmit = async e => {
      e.preventDefault();
      if (guardar.disabled) return;
      msg.hidden = true; guardar.disabled = true; guardar.textContent = "Guardando…";
      const body = { id: t.id, nota: est.nota, setup: est.setup.trim(), etiquetas: est.etiquetas, emocion: est.emocion, calificacion: est.calificacion, errores: est.errores };
      if (est.captura) body.captura = est.captura;
      try {
        await panelApi.post("api/journal_nota", undefined, body);
        revisionNotas++; ultimaLectura = null;
        const actual = datos.trades.find(fila => fila.id === t.id) || t;
        actual.nota = { nota: body.nota, setup: body.setup, etiquetas: body.etiquetas, emocion: body.emocion, calificacion: body.calificacion, errores: body.errores, captura: est.captura ? "guardada" : t.nota?.captura };
        actual._setup = body.setup; actual._tags = body.etiquetas; actual._emo = body.emocion;
        U().toast("Notas guardadas."); m.cerrar(); pintar();
      } catch (er) { msg.textContent = er.message; msg.hidden = false; guardar.disabled = false; guardar.textContent = "Guardar notas"; }
    };
    cuerpo.append(cabecera, tituloGraf, grafHost, ejecuciones, kv, form);
    let grafico = null;
    const m = U().modal({ titulo: "Operación " + t.sim, clase: "full ficha-hoja", cuerpo, alCerrar: () => { grafico?.remove(); if (urlGuardada) URL.revokeObjectURL(urlGuardada); } });
    cargarMini(t, grafHost, grafMsg, tf, tituloGraf).then(g => { grafico = g; });
  }
  async function cargarMini(t, host, msg, tf, titulo) {
    const paso = PASOS[tf];
    const inicio = Math.floor(t.ab / paso) * paso, fin = Math.floor(t.ci / paso) * paso;
    const margen = 12 * paso, desde = inicio - margen;
    let d;
    for (let n = 0; n < 8 && host.isConnected; n++) {
      try { d = await panelApi.get("api/velas", t.cuenta, { sim: t.sim, tf, desde }); }
      catch (e) { msg.textContent = "No se pudieron cargar las velas. " + e.message; return; }
      if (!host.isConnected) return;
      if (!d?.cargando) break;
      await U().dormir(700);
    }
    if (!host.isConnected) return;
    const velas = [], shift = U().SHIFT;
    for (const r of d?.v || []) {
      if (!Array.isArray(r) || r.length < 5 || !r.slice(0, 5).every(Number.isFinite) || r[0] < desde || r[0] > fin + margen) continue;
      const time = r[0] + shift;
      if (!velas.length || time > velas.at(-1).time) velas.push({ time, open: r[1], high: r[2], low: r[3], close: r[4] });
    }
    const entrada = inicio + shift, salida = fin + shift;
    if (![entrada, salida].every(time => velas.some(b => b.time === time))) {
      // Algunos servidores sólo conservan las últimas velas de cada intervalo.
      if (d?.v?.[0]?.[0] > inicio) {
        const mayor = Object.keys(PASOS).find(k => PASOS[k] > paso);
        if (mayor) return cargarMini(t, host, msg, mayor, titulo);
      }
      msg.textContent = "El servidor no tiene velas de " + tf + " para toda esta operación."; return;
    }
    titulo.textContent = tf + " · Hora argentina";
    const color = nombre => getComputedStyle(host).getPropertyValue("--" + nombre).trim();
    const verde = color("green"), rojo = color("red");
    const resultado = t.neto > 0 ? verde : t.neto < 0 ? rojo : color("sub");
    msg.remove();
    const g = LightweightCharts.createChart(host, {
      autoSize: true, layout: { background: { color: color("bar") }, textColor: color("sub"), fontSize: 11 },
      grid: { vertLines: { color: color("panel2") }, horzLines: { color: color("line2") } },
      timeScale: { timeVisible: true, secondsVisible: false, minBarSpacing: .01, borderColor: color("line") },
      rightPriceScale: { borderColor: color("line"), scaleMargins: { top: .18, bottom: .18 } }, localization: { locale: "es-AR" }
    });
    const dig = d.dig ?? V.terminal.info(t.sim).dig ?? 2;
    const stop = t.sl || t.sli, niveles = [t.pa, t.pc, stop, t.tp].filter(p => p > 0);
    const s = g.addCandlestickSeries({
      upColor: verde, downColor: rojo, wickUpColor: verde, wickDownColor: rojo, borderVisible: false,
      priceFormat: { type: "price", precision: dig, minMove: 10 ** -dig }, lastValueVisible: false, priceLineVisible: false,
      autoscaleInfoProvider: original => {
        const info = original();
        if (info?.priceRange) {
          info.priceRange.minValue = Math.min(info.priceRange.minValue, ...niveles);
          info.priceRange.maxValue = Math.max(info.priceRange.maxValue, ...niveles);
        }
        return info;
      }
    });
    s.setData(velas);
    s.setMarkers([
      { time: entrada, position: t._lado > 0 ? "belowBar" : "aboveBar", shape: t._lado > 0 ? "arrowUp" : "arrowDown", color: "#4f8cff", text: "Entrada" },
      { time: salida, position: t._lado > 0 ? "aboveBar" : "belowBar", shape: "circle", color: resultado, text: "Salida" }
    ]);
    for (const [price, color, title] of [[stop, rojo, "SL"], [t.tp, verde, "TP"]]) {
      if (price > 0) s.createPriceLine({ price, color, title, lineWidth: 1, lineStyle: LightweightCharts.LineStyle.Dashed });
    }
    // Dibujar en coordenadas del gráfico mantiene el tramo unido a las velas al mover o ampliar.
    const renderer = { draw(target) {
      target.useMediaCoordinateSpace(({ context }) => {
        const escala = g.timeScale(), x = escala.timeToCoordinate(entrada), xFin = escala.timeToCoordinate(salida);
        const y = s.priceToCoordinate(t.pa), yFin = s.priceToCoordinate(t.pc);
        if ([x, xFin, y, yFin].some(v => v == null)) return;
        const ancho = escala.options().barSpacing;
        context.fillStyle = resultado;
        context.globalAlpha = .26;
        context.fillRect(x - ancho / 2, Math.min(y, yFin), xFin - x + ancho, Math.max(2, Math.abs(yFin - y)));
      });
    } };
    s.attachPrimitive({ paneViews: () => [{ zOrder: () => "bottom", renderer: () => renderer }] });
    const escala = g.timeScale();
    escala.setVisibleLogicalRange({ from: -1, to: velas.length + 2 });
    return g;
  }

  V.diario = { init, mostrar };
})();
