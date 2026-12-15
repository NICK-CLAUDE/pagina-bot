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
  seccionBots.append(grupos);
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

  /* Estrategias (como el panel de bots): nombre, estado, mercados y riesgo, operación abierta y resultado acumulado. Solo lectura. */
  const catalogo = {};   // id -> { bots: {nombre: {mercados, riesgo}}, t }
  function pedirCatalogo(id) {
    const c = catalogo[id] ??= { bots: {}, t: 0, pidiendo: false };
    if (c.pidiendo || Date.now() - c.t < 300000) return;
    c.pidiendo = true;
    panelApi.get("bots.json", id).then(r => {
      for (const b of r.bots || []) {
        const g = b.graficos || [];
        c.bots[nombreActual(b.nombre)] = { mercados: [...new Set(g.flatMap(x => x.mercados || [x.sim]))], riesgos: g.map(x => ({ sim: x.sim, riesgo: x.riesgo })) };
      }
      c.t = Date.now(); c.pidiendo = false; if (cuentas[id]) pintarBots(id);
    }).catch(() => { c.t = Date.now() - 240000; c.pidiendo = false; });
  }
  const iniciales = n => n.split(/\s+/).map(p => p[0]).join("").slice(0, 2).toUpperCase();
  const svgNS = "http://www.w3.org/2000/svg";
  function spark(valores) {
    const v = (valores || []).filter(conocido);
    if (v.length < 2) return null;
    const min = Math.min(0, ...v), max = Math.max(0, ...v), W = 300, H = 56, y = x => H - 4 - (x - min) / ((max - min) || 1) * (H - 8);
    const pts = v.map((x, i) => [i / (v.length - 1) * W, y(x)]);
    const svg = document.createElementNS(svgNS, "svg"); svg.setAttribute("viewBox", `0 0 ${W} ${H}`); svg.setAttribute("preserveAspectRatio", "none"); svg.classList.add("est-spark", v.at(-1) >= 0 ? "pos" : "neg");
    const linea = pts.map((p, i) => (i ? "L" : "M") + p[0].toFixed(1) + " " + p[1].toFixed(1)).join(" ");
    const area = document.createElementNS(svgNS, "path"); area.setAttribute("d", linea + ` L${W} ${H} L0 ${H} Z`); area.setAttribute("class", "area");
    const l = document.createElementNS(svgNS, "path"); l.setAttribute("d", linea); l.setAttribute("class", "linea");
    svg.append(area, l); return svg;
  }
  const hora = t => conocido(t) ? new Date((t + SHIFT) * 1000).toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit", timeZone: "UTC" }) : "";
  function caja(titulo, valor) { const c = dom("div", null, "est-dato"); c.append(dom("span", titulo), dom("b", valor)); return c; }
  function pintarBots() {
    const id = sel, d = cuentas[id], bots = nombres(d);
    grupos.replaceChildren();
    pedirCatalogo(id);
    const encab = dom("h2", "Estrategias"); grupos.append(encab);
    if (!bots.length) { grupos.append(dom("p", d && vigente(id) ? "Sin estrategias en esta cuenta." : "Sin datos de las estrategias.", "inicio-sin")); return; }
    const info = catalogo[id]?.bots || {}, lista = dom("div", null, "est-lista"); grupos.append(lista);
    for (const n of bots) {
      const bd = (d.bots || []).find(b => nombreActual(b.nombre) === n) || {}, cat = info[n];
      const hist = (d.historial || []).filter(h => nombreActual(h.bot) === n);
      const gan = hist.filter(h => h.neto > 0), per = hist.filter(h => h.neto < 0);
      const sumG = gan.reduce((s, h) => s + h.neto, 0), sumP = -per.reduce((s, h) => s + h.neto, 0);
      const tarjeta = dom("article", null, "est-card"); tarjeta.dataset.bot = n;
      const cab3 = dom("header", null, "est-card-cab"), av = dom("span", iniciales(n), "est-av"), tit = dom("div", null, "est-medio");
      const p = pausado(d, n), chip = dom("span", null, "est-chip " + (p ? "pausa" : "on")); chip.append(dom("i"), document.createTextNode(p ? "Pausado" : "Activo"));
      const t1 = dom("div", null, "est-titulo"); t1.append(dom("b", n), chip); tit.append(t1);
      const riesgos = cat?.riesgos || [], mismos = riesgos.length && riesgos.every(r => r.riesgo === riesgos[0].riesgo);
      const sub = cat ? (mismos ? cat.mercados.join(" · ") + " · " + nf(2).format(riesgos[0].riesgo) + " % de riesgo" : riesgos.map(r => nf(2).format(r.riesgo) + " % " + r.sim).join(" · ") + " de riesgo") : "";
      if (sub) tit.append(dom("span", sub, "est-sub"));
      cab3.append(av, tit); tarjeta.append(cab3);
      const total = Number(bd.cerrado), pnl = dom("div", null, "est-pnl");
      pnl.append(dom("span", "Resultado acumulado"), dom("b", dinero(total, true), signo(total))); tarjeta.append(pnl);
      const sp = spark(bd.spark); if (sp) tarjeta.append(sp);
      const datos = dom("div", null, "est-datos");
      datos.append(caja("Operaciones", String(bd.ops ?? hist.length)), caja("Aciertos", hist.length ? Math.round(100 * gan.length / hist.length) + " %" : "—"), caja("Factor de ganancia", sumP > 0 ? nf(2).format(sumG / sumP) : sumG > 0 ? "∞" : "—"), caja("Abiertas", String(bd.abiertas ?? 0)));
      tarjeta.append(datos);
      for (const x of (d.posiciones || []).filter(x => nombreActual(x.bot) === n)) {
        const l = dom("div", null, "est-abierta"), g = Number(x.gan ?? x.profit);
        l.append(document.createTextNode("Abierta ahora: " + (x.sim ?? x.symbol) + " " + (x.lado ?? x.side) + " "), dom("b", dinero(g, true), signo(g))); tarjeta.append(l);
      }
      tarjeta.append(dom("h4", "Últimas operaciones"));
      const ult = [...hist].sort((a, b) => b.ci - a.ci).slice(0, 3);
      if (!ult.length) tarjeta.append(dom("p", "Todavía no cerró operaciones.", "inicio-sin"));
      for (const h of ult) {
        const f = dom("div", null, "est-op"), izq = dom("div"), compra = h.lado === "compra";
        const l1 = dom("div", null, "est-op-t"); l1.append(dom("b", h.sim), dom("span", compra ? "Compra" : "Venta", "est-lado " + (compra ? "c" : "v")));
        izq.append(l1, dom("small", hora(h.ci) + " (Argentina)"));
        f.append(izq, dom("b", dinero(h.neto, true), "est-neto " + signo(h.neto))); tarjeta.append(f);
      }
      lista.append(tarjeta);
    }
  }
  function pintar(datos, ready) {
    cuentas = datos; vigente = ready;
    fecha.textContent = fechaAR.format(Date.now());
    resumenes.replaceChildren(tarjeta(sel));
    for (const b of pestanas.children) { const on = b.dataset.pestana === sel; b.setAttribute("aria-selected", String(on)); b.tabIndex = on ? 0 : -1; }
    pintarAvisos();
    pintarBots();
  }
  V.inicio = { pintar };
  pintar({}, () => false);
})();
