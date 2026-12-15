/* Terminal: símbolos, velas en vivo, indicadores, dibujos, ticket rápido, posiciones y pendientes. */
window.V = window.V || {};
(() => {
  "use strict";
  const el = id => document.getElementById(id);
  const SHIFT = -5 * 3600; // hora del servidor (MT5) -> hora de Argentina
  const ACC = { "10k": "Challenge 10k", fp: "Fondeada 5k" };
  const IDS = ["10k", "fp"];
  const TFS = ["M1", "M3", "M5", "M15", "M30", "H1", "H4", "D1", "W1"];
  const leer = (k, def) => { try { const v = localStorage.getItem(k); return v == null ? def : JSON.parse(v); } catch { return def; } };
  const guardar = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
  const formatos = new Map();
  const nf = n => {
    if (!formatos.has(n)) formatos.set(n, new Intl.NumberFormat("es-AR", { minimumFractionDigits: n, maximumFractionDigits: n }));
    return formatos.get(n);
  };
  const safe = v => String(v ?? "").replaceAll(String.fromCharCode(36), "USD");
  const usd = (v, firmado = false) => Number.isFinite(v) ? (firmado && v > 0 ? "+" : "") + nf(2).format(v) + " USD" : "-";
  const dom = (tag, text, cls = "") => { const n = document.createElement(tag); if (text != null) n.textContent = safe(text); if (cls) n.className = cls; return n; };
  const dormir = ms => new Promise(r => setTimeout(r, ms));
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  function toast(msg, mal = false) {
    const t = dom("div", msg, "toast" + (mal ? " bad" : ""));
    const avisos = el("avisos");
    if (avisos.children.length >= 2) avisos.firstElementChild.remove();
    avisos.append(t);
    setTimeout(() => t.remove(), mal ? 6500 : 3500);
  }

  /* ---------- Modales (hojas) dentro del propio documento: funcionan también en pantalla completa ---------- */
  const pila = [];
  function modal({ titulo, clase = "", cuerpo, pie, alCerrar }) {
    const capa = el("capa-modal");
    const scrim = dom("div", null, "scrim");
    const hoja = dom("section", null, "hoja " + clase);
    hoja.setAttribute("role", "dialog"); hoja.setAttribute("aria-modal", "true"); hoja.setAttribute("aria-label", titulo);
    const cab = dom("header", null, "hoja-cab");
    const x = dom("button", null, "icon"); x.setAttribute("aria-label", "Cerrar");
    x.innerHTML = '<svg><use href="#i-close"/></svg>';
    cab.append(dom("h2", titulo), x);
    hoja.append(cab, cuerpo);
    if (pie) hoja.append(pie);
    scrim.append(hoja);
    capa.append(scrim); capa.hidden = false;
    const previo = document.activeElement;
    const api = {
      el: hoja,
      cerrar() {
        if (!scrim.isConnected || api.enviando) return;
        scrim.remove(); pila.splice(pila.indexOf(api), 1);
        capa.hidden = !capa.children.length;
        alCerrar?.(); previo?.focus?.();
      }
    };
    x.onclick = api.cerrar;
    hoja.addEventListener("keydown", e => {
      if (e.key !== "Tab" || pila.at(-1) !== api) return;
      const controles = [...hoja.querySelectorAll('button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled),[tabindex="0"]')]
        .filter(n => n.getClientRects().length);
      const borde = e.shiftKey ? controles[0] : controles.at(-1);
      if (document.activeElement === borde) {
        e.preventDefault();
        (e.shiftKey ? controles.at(-1) : controles[0])?.focus();
      }
    });
    scrim.addEventListener("pointerdown", e => { if (e.target === scrim) api.cerrar(); });
    pila.push(api);
    x.focus({ preventScroll: true });
    return api;
  }

  function confirmar({ titulo, filas, validar, okTexto = "Confirmar", onOk }) {
    if (pila.some(m => m.confirm)) return;
    const cuerpo = dom("div", null, "hoja-cuerpo");
    const lista = dom("div", null, "resumen");
    for (const [k, v] of filas) { const r = dom("div"); r.append(dom("span", k), dom("b", v)); lista.append(r); }
    const err = dom("p", null, "validation"); err.hidden = true;
    cuerpo.append(lista, err);
    const pie = dom("footer", null, "hoja-pie");
    const volver = dom("button", "Volver", "sec"), ok = dom("button", okTexto, "primary");
    pie.append(volver, ok);
    const m = modal({ titulo, clase: "chica", cuerpo, pie });
    m.confirm = async () => {
      if (ok.disabled) return;
      const e = validar?.();
      if (e) { err.textContent = e; err.hidden = false; ok.disabled = true; return; }
      m.enviando = true; ok.disabled = true; volver.disabled = true; ok.textContent = "Enviando…";
      try { await onOk(); } finally { m.enviando = false; m.cerrar(); }
    };
    volver.onclick = m.cerrar; ok.onclick = m.confirm;
    ok.focus();
    return m;
  }

  V.util = { el, safe, usd, nf, dom, toast, modal, confirmar, leer, guardar, clamp, dormir, SHIFT, ACC, IDS, TFS };

  /* ---------- Estado ---------- */
  const habil = new Set();
  const sel = { "10k": true, fp: false, ...leer("vector_cuentas", {}) };
  const requested = new URLSearchParams(location.search).get("cuenta");
  if (requested === "fp") { sel["10k"] = false; sel.fp = true; }
  if (requested === "10k") { sel["10k"] = true; sel.fp = false; }
  const rk = leer("vector_riesgo", { "10k": { modo: "pct", pct: 0.5, usd: 50 }, fp: { modo: "pct", pct: 0.5, usd: 25 } });
  for (const id of IDS) rk[id] = { modo: "pct", pct: 0.5, usd: 50, ...rk[id] };
  const selected = () => IDS.filter(id => sel[id] && habil.has(id));
  const procesadas = new Map();
  const destinos = () => selected().filter(id => !procesadas.has(id));
  const feed = () => selected()[0] || IDS.find(id => habil.has(id));

  const accounts = {}, pendings = {}, freshness = {}, pendingFresh = {};
  let graph = null, ind = null, extras = null;
  let simbolos = [], porSim = new Map(), quotes = {};
  let sim = leer("vector_sim", ""), tf = leer("vector_tf", "M15");
  if (!TFS.includes(tf)) tf = "M15";
  let favoritos = leer("vector_fav", ["EURUSD", "XAUUSD", "BTCUSD"]);
  let indCfg = { ...JSON.parse(JSON.stringify(V.IND_DEF)), ...leer("vector_ind", {}) };
  // 15/12: vuelve a prender una vez EMA 200 + nube y Predictive Ranges (en el celu del usuario habían quedado apagados).
  if (!leer("vector_ind_v2", false)) { for (const k of ["nube", "pr"]) indCfg[k] = { ...indCfg[k], on: true }; guardar("vector_ind", indCfg); guardar("vector_ind_v2", true); }
  let bars = [], dig = 5, precision = 5, bid = NaN, ask = NaN, hover = null;
  let draft = null, sending = false, polling = false, marketStamp = 0, lastError = "", lastFeed = "";
  let positions = [], tab = "posiciones", tokenV = 0, viejo = false, lastNotice = "";
  let lectura = null, catalogoCuenta = "", proximaListaCuentas = 0;
  const plazosViejos = ["M3", "M5", "M15", "H1", "H4", "D1"];
  const cotizacionVigente = () => bars.length > 0 && !lastError && Date.now() - marketStamp < 16000;
  const equity = id => Number(accounts[id]?.patrimonio ?? accounts[id]?.equity ?? accounts[id]?.saldo);
  const ready = id => Number.isFinite(equity(id)) && equity(id) > 0 && Date.now() - freshness[id] < 12000;
  const last = () => bars.at(-1)?.[4];
  const rounded = n => Number(n.toFixed(precision));
  const px = (n, d = precision) => Number.isFinite(n) ? n.toLocaleString("es-AR", { minimumFractionDigits: d, maximumFractionDigits: d, useGrouping: false }) : "-";
  const direction = s => s === "compra" ? 1 : -1;
  const entry = () => draft?.market ? last() : draft?.entrada;
  const snapshot = () => draft ? { ...draft, entrada: entry() } : null;
  const info = s => porSim.get(s) || { sim: s, desc: s, grupo: "" };

  /* ---------- Riesgo por cuenta ---------- */
  function pctDe(id) {
    const r = rk[id];
    if (r.modo === "usd") {
      const eq = equity(id);
      return eq > 0 && r.usd > 0 ? Math.min(1, Math.round(r.usd / eq * 1e4) / 100) : NaN;
    }
    return r.pct;
  }
  const riesgoUSD = id => ready(id) && pctDe(id) > 0 ? equity(id) * pctDe(id) / 100 : NaN;
  const totalRiesgoUSD = () => {
    const ids = destinos();
    return ids.length && ids.every(id => Number.isFinite(riesgoUSD(id))) ? ids.reduce((v, id) => v + riesgoUSD(id), 0) : null;
  };

  /* ---------- Validación ---------- */
  function validateLevels(side, ref, sl, tp) {
    const s = direction(side);
    if (!(ref > 0)) return "Ingresá un precio de entrada.";
    if (!(sl > 0 && (ref - sl) * s > 0)) return "El stop loss debe quedar " + (s > 0 ? "debajo" : "encima") + " del precio de referencia.";
    if (!Number.isFinite(tp) || tp < 0 || (tp > 0 && (tp - ref) * s <= 0)) return "El objetivo debe quedar " + (s > 0 ? "encima" : "debajo") + " del precio de referencia.";
    return "";
  }
  function orderError() {
    if (!draft) return "Elegí Comprar o Vender.";
    const ids = destinos();
    if (!ids.length && procesadas.size) return "Revisá el resultado por cuenta antes de abrir otra orden.";
    if (!ids.length) return "Elegí una cuenta de destino.";
    if (!ids.every(ready)) return "Esperá el estado actualizado de las cuentas.";
    if (!cotizacionVigente()) return "Esperá una cotización actualizada.";
    if (!draft.market && (draft.entrada - last()) * direction(draft.lado) > 0) {
      return draft.lado === "compra" ? "Para comprar por encima del precio actual, usá una orden a mercado."
        : "Para vender por debajo del precio actual, usá una orden a mercado.";
    }
    for (const id of ids) {
      const p = pctDe(id);
      if (!(p >= 0.1 && p <= 1)) return "El riesgo de " + ACC[id] + " debe estar entre 0,1 y 1 %.";
    }
    return validateLevels(draft.lado, entry(), draft.sl, draft.tp);
  }

  /* ---------- Borrador / ticket ---------- */
  // Beneficio/riesgo fijo: el objetivo sigue al stop solo (por defecto 1:1,55; se guarda la última elección).
  let rb = leer("vector_rb", 1.55), rbLock = rb;
  function aplicarRb() {
    if (!draft || !rbLock || !(draft.sl > 0)) return;
    const e = entry(); if (e > 0 && e !== draft.sl) draft.tp = rounded(e + (e - draft.sl) * rbLock);
  }
  let prOn = leer("vector_pr", true);
  function newDraft(side, pr = prOn) {
    if (!cotizacionVigente() || sending) return;
    const sample = bars.slice(-24);
    const extent = Math.max(...sample.map(b => b[2])) - Math.min(...sample.map(b => b[3]));
    const distance = Math.max(extent * 0.23, 12 * 10 ** -precision);
    const s = direction(side);
    procesadas.clear(); el("resultados").replaceChildren();
    draft = { lado: side, market: true, entrada: last(), sl: rounded(last() - s * distance), tp: rounded(last() + s * distance * 2) };
    // Stop automático estilo Valentín (pedido 15/12): un poco por encima de la zona roja R1-R2 (venta) o por debajo de la verde S1-S2 (compra)
    // de Predictive Ranges 200/6, margen = 10 % del tramo R1-R2 (en TradingView 15/12: R2 1,07373 -> stop ~1,07378). El objetivo lo pone 1:1 / 1:1,55.
    try {
      const pr = V.ind.predictivos(bars, 200, 6), i = bars.length - 1, extra = Math.abs(pr.r2[i] - pr.r1[i]) * 0.1;
      const sl = side === "venta" ? pr.r2[i] + extra : pr.s2[i] - extra;
      if (Number.isFinite(sl) && (last() - sl) * s > 0) draft.sl = rounded(sl);
    } catch {}
    // Estrategia PR (pedido 15/12): entrada pendiente en la línea punteada R1 (venta) o S1 (compra); el stop se corre con la entrada y el objetivo sigue 1:1 / 1:1,55.
    if (pr) try {
      const p = V.ind.predictivos(bars, 200, 6), i = bars.length - 1, e = side === "venta" ? p.r1[i] : p.s1[i];
      if (Number.isFinite(e)) {
        draft.market = false; draft.entrada = rounded(e);
      }
    } catch {}
    rbLock = rb; aplicarRb();
    drawTicket();
    if (matchMedia("(min-width:900px)").matches) el("sl").focus({ preventScroll: true });
  }
  function cancelDraft() {
    if (sending) return;
    draft = null; procesadas.clear();
    el("resultados").replaceChildren();
    drawTicket();
  }
  function moveDraft(field, value, final = true, shift = false) {
    if (!draft || sending) return;
    if (field === "entrada") {
      const prev = entry();
      draft.market = final && Number.isFinite(value) && Math.abs(value - last()) < 0.51 * 10 ** -precision;
      draft.entrada = value;
      if (shift && value > 0 && prev > 0) {
        const delta = value - prev;
        if (draft.sl > 0) draft.sl = rounded(draft.sl + delta);
        if (draft.tp > 0) draft.tp = rounded(draft.tp + delta);
      }
    } else draft[field] = value;
    if (field === "tp") rbLock = null;
    if (field === "sl") aplicarRb();
    drawTicket();
  }

  const cu = {};
  function construirCuentas() {
    for (const id of IDS) {
      const row = dom("div", null, "cta"); row.dataset.id = id;
      row.innerHTML = '<label class="cta-sel"><input type="checkbox"><span class="cta-n"></span><small class="cta-eq">-</small></label>' +
        '<div class="cta-r"><div class="pctbox"><input type="number" inputmode="decimal" step="any" min="0"><button type="button" class="unidad" title="Cambiar entre porcentaje del patrimonio y dólares"></button></div>' +
        '<span class="chips-r"><button type="button" data-v="0.25">0,25</button><button type="button" data-v="0.5">0,5</button><button type="button" data-v="1">1</button></span></div>' +
        '<p class="cta-est"></p>';
      const o = { row, chk: row.querySelector("input[type=checkbox]"), inp: row.querySelector(".pctbox input"), unit: row.querySelector(".unidad"), eq: row.querySelector(".cta-eq"), est: row.querySelector(".cta-est") };
      row.querySelector(".cta-n").textContent = ACC[id];
      o.inp.setAttribute("aria-label", "Riesgo de " + ACC[id]);
      o.chk.setAttribute("aria-label", ACC[id]);
      o.chk.onchange = () => {
        const antes = feed();
        sel[id] = o.chk.checked; guardar("vector_cuentas", sel);
        if (feed() !== antes) actualizarMercado();
        drawAccounts();
      };
      o.inp.oninput = () => {
        const v = o.inp.valueAsNumber;
        if (rk[id].modo === "usd") rk[id].usd = v; else rk[id].pct = v;
        guardar("vector_riesgo", rk); drawTicket();
      };
      o.unit.onclick = () => {
        const r = rk[id], eq = equity(id);
        if (r.modo === "pct") { r.modo = "usd"; if (eq > 0) r.usd = Math.round(eq * r.pct) / 100; }
        else { r.modo = "pct"; if (eq > 0) r.pct = clamp(Math.round(r.usd / eq * 1e4) / 100, 0.1, 1); }
        guardar("vector_riesgo", rk); o.inp.value = ""; drawTicket();
      };
      row.querySelectorAll(".chips-r button").forEach(b => b.onclick = () => {
        rk[id].modo = "pct"; rk[id].pct = Number(b.dataset.v); guardar("vector_riesgo", rk); o.inp.value = ""; drawTicket();
      });
      cu[id] = o;
      el("cuentas").append(row);
    }
  }
  function drawCuentas() {
    for (const id of IDS) {
      const o = cu[id], r = rk[id], on = habil.has(id);
      const resuelta = !!draft && procesadas.has(id);
      o.chk.checked = !!sel[id] && on && !resuelta; o.chk.disabled = !on || sending || resuelta;
      o.row.classList.toggle("off", !o.chk.checked);
      o.eq.textContent = on ? (ready(id) ? usd(equity(id)) : "-") : "no habilitada";
      o.unit.textContent = r.modo === "usd" ? "USD" : "%";
      o.inp.step = r.modo === "usd" ? "1" : "0.05";
      o.inp.disabled = sending || !on || resuelta;
      o.unit.disabled = sending || !on || resuelta;
      if (document.activeElement !== o.inp) { const v = r.modo === "usd" ? r.usd : r.pct; o.inp.value = Number.isFinite(v) ? String(v) : ""; }
      o.row.querySelectorAll(".chips-r button").forEach(b => { b.disabled = sending || !on || resuelta; b.setAttribute("aria-pressed", String(r.modo === "pct" && r.pct === Number(b.dataset.v))); });
      const plan = snapshot(), rUSD = riesgoUSD(id), p = pctDe(id);
      const dist = plan ? Math.abs(plan.entrada - plan.sl) : 0;
      const ratio = plan && plan.tp > 0 && dist ? Math.abs(plan.tp - plan.entrada) / dist : NaN;
      let txt = "";
      if (o.chk.checked && Number.isFinite(rUSD)) {
        txt = "Riesgo " + usd(rUSD) + (r.modo === "usd" ? " (" + nf(2).format(p) + " %" + (r.usd / equity(id) * 100 > 1 ? ", tope 1 %" : "") + ")" : "") +
          (Number.isFinite(ratio) ? " · Objetivo " + usd(rUSD * ratio, true) : " · sin objetivo");
      }
      o.est.textContent = resuelta ? procesadas.get(id) : txt;
    }
  }
  function drawTicket() {
    const plan = snapshot(), budget = totalRiesgoUSD();
    el("ticket").hidden = !draft;
    document.body.classList.toggle("con-orden", !!draft);
    for (const [btn, lado] of [["comprar", "compra"], ["vender", "venta"], ["t-compra", "compra"], ["t-venta", "venta"]]) {
      el(btn).setAttribute("aria-pressed", String(plan?.lado === lado));
      el(btn).disabled = !cotizacionVigente() || sending;
    }
    el("t-ico").innerHTML = V.icono(info(sim));
    el("t-sim").textContent = sim;
    el("tipo").textContent = plan && !plan.market ? "Pendiente" : "A mercado";
    for (const field of ["entrada", "sl", "tp"]) {
      const input = el(field); input.disabled = !plan || sending;
      if (input !== document.activeElement) input.value = plan && plan[field] > 0 ? plan[field].toFixed(precision) : "";
    }
    el("mercado").disabled = !plan || sending;
    const dist = plan ? Math.abs(plan.entrada - plan.sl) : 0;
    const ratio = plan?.sl > 0 && plan.tp > 0 && dist ? Math.abs((plan.tp - plan.entrada) / (plan.entrada - plan.sl)) : NaN;
    el("ratio").textContent = Number.isFinite(ratio) ? nf(2).format(ratio) + " : 1" : "-";
    el("chips-r").querySelectorAll("button").forEach(b => { b.disabled = !plan || sending; b.setAttribute("aria-pressed", String(Number(b.dataset.r) === (draft ? rbLock : rb))); });
    drawCuentas();
    const err = draft ? orderError() : "";
    el("errororden").hidden = !err; el("errororden").textContent = err;
    const n = destinos().length;
    if (!sending) {
      el("confirmar").textContent = plan ? (plan.lado === "compra" ? "Confirmar compra" : "Confirmar venta") + (n ? " · " + n + (n > 1 ? " cuentas" : " cuenta") : "") : "Confirmar";
      el("confirmar").disabled = !!err || !graph;
    }
    el("confirmar").classList.toggle("sell", plan?.lado === "venta");
    graph?.niveles({ borrador: plan, posiciones: agrupar(positions.filter(p => p.sim === sim)), pendientes: agruparPend(allPending().filter(p => p.sim === sim)), riesgoUSD: budget });
  }

  async function enviar() {
    if (sending || !draft) return;
    const err = orderError();
    if (err) { toast(err, true); return; }
    const plan = snapshot(), ids = destinos(), simbolo = sim;
    const base = { accion: plan.market ? "abrir" : "poner", sim: simbolo, lado: plan.lado, sl: plan.sl, tp: plan.tp };
    if (!plan.market) { base.entrada = plan.entrada; base.tipo = "limite"; }
    sending = true;
    const lista = el("resultados"); lista.replaceChildren();
    const filas = {};
    for (const id of ids) { filas[id] = dom("li", null, "pend"); filas[id].append(dom("b", ACC[id]), dom("span", "Enviando…")); lista.append(filas[id]); }
    el("confirmar").textContent = "Enviando…"; el("confirmar").disabled = true;
    drawTicket();
    let fallas = 0;
    await Promise.all(ids.map(async id => {
      const body = { ...base, riesgo: pctDe(id) };
      try {
        const data = await panelApi.post(plan.market ? "api/operar" : "api/pendiente", id, body);
        procesadas.set(id, "Enviada");
        filas[id].className = "ok"; filas[id].lastChild.textContent = data.mensaje || "Listo";
        toast(ACC[id] + " · " + (data.mensaje || "Listo"));
      } catch (e) {
        if (e.sinConfirmar) procesadas.set(id, "Sin confirmación. Revisá la actividad.");
        fallas++; filas[id].className = "mal"; filas[id].lastChild.textContent = e.message;
        toast(ACC[id] + " · " + e.message, true);
      }
    }));
    if (!fallas) { await dormir(900); draft = null; procesadas.clear(); lista.replaceChildren(); }
    sending = false;
    el("confirmar").textContent = "Confirmar";
    drawTicket(); poll();
  }

  /* ---------- Cuentas, posiciones y pendientes ---------- */
  function normalize(id, raw) {
    const s = String(raw.lado ?? raw.side).toLowerCase();
    const lado = /^(compra|buy|long)$/.test(s) ? "compra" : /^(venta|sell|short)$/.test(s) ? "venta" : null;
    const simb = raw.sim ?? raw.symbol, entrada = Number(raw.precio ?? raw.entry);
    const sl = Number(raw.sl || 0), tp = Number(raw.tp || 0), actual = Number(raw.actual ?? raw.current);
    const ganancia = Number(raw.gan ?? raw.profit), lotes = Number(raw.lote ?? raw.lots);
    const manual = /^manual/i.test(raw.bot || "") || (!raw.bot && Number(raw.magic) === 0 && raw.magic != null);
    const key = JSON.stringify([id, simb, raw.ticket ?? raw.desde ?? entrada, raw.bot || ""]);
    let usdPorPunto = null;
    // Primero el riesgo en dólares que da la MT5 (sirve para el yen); el nocional viene en la moneda cotizada y fallaba en USDJPY.
    if (Number(raw.riesgo) > 0 && sl > 0 && sl !== entrada) usdPorPunto = Math.abs(raw.riesgo / (entrada - sl));
    else if (Number(raw.nocional) > 0 && entrada > 0 && !/JPY$/.test(simb)) usdPorPunto = raw.nocional / entrada;
    else if (actual > 0 && actual !== entrada && ganancia) usdPorPunto = Math.abs(ganancia / (actual - entrada));
    return { id, key, sim: simb, entrada, sl, tp, actual, lado, ganancia, lotes, manual, bot: raw.bot, usdPorPunto, cuentaNombre: ACC[id], editable: false };
  }
  const allPending = () => Object.entries(pendings).flatMap(([id, orders]) => orders.map(p => ({ ...p, account: id })));
  function setSigned(node, value, prefix = "") {
    node.textContent = prefix + usd(value, true);
    node.classList.toggle("pos", value > 0); node.classList.toggle("neg", value < 0);
  }
  /* Aviso de objetivo (TP) tocado: sonido de monedas + notificación (pedido 15/12). Solo suena si la posición desapareció estando pegada al objetivo. */
  let audioCtx = null, vistas = new Map();
  const desbloquearAudio = () => { try { audioCtx ??= new (window.AudioContext || window.webkitAudioContext)(); audioCtx.resume?.(); if ("Notification" in window && Notification.permission === "default") Notification.requestPermission(); } catch {} };
  addEventListener("pointerdown", desbloquearAudio, { once: true }); addEventListener("keydown", desbloquearAudio, { once: true });
  function sonidoMonedas() {
    if (!audioCtx) return;
    const t0 = audioCtx.currentTime;
    [[1318.5, 0], [1760, 0.09], [1318.5, 0.2], [1976, 0.29], [2637, 0.4]].forEach(([f, d]) => {
      const o = audioCtx.createOscillator(), g = audioCtx.createGain();
      o.type = "square"; o.frequency.setValueAtTime(f, t0 + d);
      g.gain.setValueAtTime(0.0001, t0 + d); g.gain.exponentialRampToValueAtTime(0.16, t0 + d + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t0 + d + 0.28);
      o.connect(g).connect(audioCtx.destination); o.start(t0 + d); o.stop(t0 + d + 0.3);
    });
  }
  function revisarObjetivos(nuevas) {
    const ahora = new Map(nuevas.map(p => [p.key + "|" + nuevas.filter(q => q.key === p.key).indexOf(p), p]));
    const tocadas = [];
    for (const [k, p] of vistas) {
      if (ahora.has(k) || !(Date.now() - freshness[p.id] < 8000) || !(p.tp > 0)) continue;
      const rec = Math.abs(p.tp - p.entrada);
      if (rec > 0 && Math.abs(p.tp - p.actual) <= rec * 0.2 && p.ganancia > 0) tocadas.push(p);
    }
    if (vistas.size) for (const p of tocadas) {
      const msg = "Objetivo tocado · " + p.sim + " · " + ACC[p.id] + " · " + usd(p.ganancia, true);
      toast(msg); sonidoMonedas();
      try { if ("Notification" in window && Notification.permission === "granted") new Notification("Objetivo tocado", { body: p.sim + " " + ACC[p.id] + " " + usd(p.ganancia, true), tag: "tp-" + p.key }); } catch {}
    }
    vistas = ahora;
  }
  function drawAccounts() {
    positions = Object.entries(accounts).flatMap(([id, d]) => (d.posiciones ?? d.positions ?? []).map(p => normalize(id, p)));
    revisarObjetivos(positions);
    for (const p of positions) {
      p.editable = p.manual && !!p.lado && ready(p.id) && habil.has(p.id) &&
        positions.filter(q => q.id === p.id && q.sim === p.sim && q.manual).length === 1;
    }
    const ids = selected(), have = ids.length && ids.every(ready);
    el("capital").textContent = usd(have ? ids.reduce((v, id) => v + equity(id), 0) : NaN);
    setSigned(el("pnl"), have ? positions.filter(p => ids.includes(p.id)).reduce((v, p) => v + p.ganancia, 0) : NaN);
    const cuenta = accounts[feed()];
    el("modo").hidden = !cuenta;
    el("modo").textContent = !cuenta ? "" : cuenta.simulado === true && ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname) ? "Simulador" : "Cuenta del panel";
    drawStatus();
    drawActivity(); drawTicket();
    if (vista === "inicio") V.inicio.pintar(accounts, ready);
  }
  function drawStatus() {
    const online = vista === "terminal" ? ready(feed()) && cotizacionVigente() : IDS.every(id => ready(id) && accounts[id]?.conectado !== false);
    el("estado").className = "status" + (online ? " on" : "");
    el("estado").textContent = online ? "Conectado" : vista === "terminal" && lastError || "Sin actualizar";
  }
  async function leerCuentas() {
    let list;
    try {
      list = await panelApi.get("api/cuentas_manual");
      if (!Array.isArray(list)) throw Error("No se pudo leer la lista de cuentas.");
    } catch (e) {
      if (e.status === 404) list = ["10k"];
      else { proximaListaCuentas = Date.now() + 2000; toastOnce(e.message); return; }
    }
    habil.clear();
    for (const id of IDS) {
      if (list.includes(id)) habil.add(id);
      else { delete pendings[id]; delete pendingFresh[id]; }
    }
    proximaListaCuentas = Date.now() + 30000;
    if (!habil.size) {
      ++tokenV; lectura = null; catalogoCuenta = ""; lastFeed = ""; simbolos = []; porSim.clear();
      limpiarMercado("No hay cuentas habilitadas.", true);
    } else if (feed() !== lastFeed && vista === "terminal") actualizarMercado();
  }
  async function leerActividad() {
      if (Date.now() >= proximaListaCuentas) await leerCuentas();
      await Promise.all(IDS.map(async id => {
        await Promise.all([
          (async () => {
            try {
              const d = await panelApi.get("estado.json", id);
              if (d.sin_datos || (d.cuenta && d.cuenta !== id) || !Array.isArray(d.posiciones ?? d.positions)) throw Error("Sin estado de cuenta.");
              accounts[id] = d; freshness[id] = Date.now();
            } catch (e) { freshness[id] = 0; if (e.status === 403) proximaListaCuentas = 0; if (id === feed()) toastOnce(e.message); }
          })(),
          (async () => {
            if (!habil.has(id)) return;
            try {
              const p = await panelApi.get("api/pendientes", id), orders = Array.isArray(p) ? p : p.pendientes;
              if (!Array.isArray(orders)) throw Error("Pendientes sin actualizar.");
              pendings[id] = orders.filter(o => (o.cuenta || "10k") === id); pendingFresh[id] = Date.now();
            } catch { pendingFresh[id] = 0; }
          })()
        ]);
      }));
      drawAccounts();
  }
  function poll() {
    if (document.hidden) return;
    if (!polling) polling = leerActividad().finally(() => { polling = null; });
    return polling;
  }
  async function actualizarCuentas() {
    await polling;
    return poll();
  }
  function toastOnce(msg) { if (lastNotice !== msg) { toast(msg, true); lastNotice = msg; } }

  function drawActivity() {
    const orders = allPending(), pending = tab === "pendientes";
    el("actividad").dataset.view = tab;
    el("n-pos").textContent = positions.length; el("n-pend").textContent = orders.length;
    const enabled = IDS.filter(id => habil.has(id));
    setSigned(el("total"), IDS.every(ready) ? positions.reduce((v, p) => v + p.ganancia, 0) : NaN);
    const headers = pending ? ["Símbolo", "Cuenta", "Lado", "Entrada", "Salida por pérdida", "Objetivo", "Riesgo", ""] : ["Símbolo", "Cuenta", "Lado", "Lotes", "Entrada", "Resultado", ""];
    const head = document.createElement("tr"); head.append(...headers.map(h => dom("th", h)));
    el("thead").replaceChildren(head);
    const rows = (pending ? orders : positions).map(p => {
      const tr = document.createElement("tr"), action = dom("button", null, "assetbtn");
      const icon = dom("span", null, "ico-wrap"); icon.innerHTML = V.icono(info(p.sim));
      action.append(icon, document.createTextNode(safe(p.sim)));
      action.onclick = () => { setVista("terminal"); setSim(p.sim); };
      const first = dom("td"); first.append(action);
      const cell = dom("td"), buy = p.lado === "compra"; cell.append(dom("span", buy ? "Compra" : "Venta", "chip" + (buy ? "" : " sell")));
      const accountCell = dom("td", ACC[p.account ?? p.id]);
      if (!pending) accountCell.append(dom("small", p.manual ? "Manual" : p.bot || "Origen desconocido", "pos-origen"));
      tr.append(first, accountCell, cell);
      const d = porSim.get(p.sim)?.dig ?? Math.min(8, String(p.entrada).split(".")[1]?.length || 2);
      if (pending) tr.append(dom("td", px(p.entrada, d)), dom("td", px(p.sl, d)), dom("td", p.tp ? px(p.tp, d) : "-"), dom("td", nf(2).format(p.riesgo) + " %"));
      else { const gain = dom("td"); setSigned(gain, p.ganancia); tr.append(dom("td", nf(2).format(p.lotes)), dom("td", px(p.entrada, d)), gain); }
      const lastCell = dom("td");
      if (pending || p.editable) {
        const b = dom("button", pending ? "Cancelar" : "Cerrar", "rowbtn");
        b.setAttribute("aria-label", (pending ? "Cancelar pendiente" : "Cerrar posición") + " de " + p.sim + " en " + ACC[p.account ?? p.id]);
        b.onclick = () => pending ? cancelOrder(p) : positionAction(p.key);
        lastCell.append(b);
      } else if (p.manual) lastCell.textContent = "Solo lectura";
      tr.append(lastCell); [...tr.children].forEach((td, i) => td.dataset.label = headers[i]);
      return tr;
    });
    const pendingMissing = pending && enabled.some(id => !(Date.now() - pendingFresh[id] < 12000));
    el("tbody").replaceChildren(...rows); el("vacio").hidden = !!rows.length && !pendingMissing;
    el("vacio").textContent = pendingMissing ? "Pendientes sin actualizar." : (pending ? enabled : IDS).every(ready) ? (pending ? "No hay órdenes pendientes." : "No hay posiciones abiertas.") : "Esperando el estado de la cuenta.";
  }

  // La misma operación en varias cuentas (mismo lado, stop y objetivo) se dibuja como UNA sola línea, como en TradingView.
  const grupos = new Map();
  function agrupar(list) {
    grupos.clear();
    const m = new Map();
    for (const p of list) {
      const k = [p.lado, p.sl, p.tp, p.editable].join("|");
      const g = m.get(k);
      if (!g) { m.set(k, { ...p, miembros: [p] }); continue; }
      g.miembros.push(p);
      g.entrada = (g.entrada * g.lotes + p.entrada * p.lotes) / (g.lotes + p.lotes);
      g.lotes += p.lotes; g.ganancia += p.ganancia;
      g.usdPorPunto = Number.isFinite(g.usdPorPunto) && Number.isFinite(p.usdPorPunto) ? g.usdPorPunto + p.usdPorPunto : null;
    }
    return [...m.values()].map(g => {
      if (g.miembros.length < 2) return g.miembros[0];
      g.key = "g:" + g.miembros.map(x => x.key).join(";"); grupos.set(g.key, g); return g;
    });
  }
  function positionAction(key, field, value) {
    const g = grupos.get(key);
    if (g) {   // acción sobre todas las cuentas del grupo
      const ms = g.miembros.filter(x => x.editable && ready(x.id)); if (!ms.length) return;
      const body = field ? { accion: "modificar", sim: g.sim, sl: g.sl, tp: g.tp, [field]: value } : { accion: "cerrar", sim: g.sim };
      const err = field ? validateLevels(g.lado, g.actual || (g.sim === sim ? last() : 0), body.sl, body.tp) : ""; if (err) { toast(err, true); return; }
      const filas = [["Cuentas", ms.map(x => ACC[x.id]).join(" + ")], ["Símbolo", g.sim], ["Lado", g.lado === "compra" ? "Compra" : "Venta"]];
      if (field) filas.push(["Stop loss", px(body.sl)], ["Objetivo", body.tp ? px(body.tp) : "Sin objetivo"]); else filas.push(["Resultado actual", usd(g.ganancia, true)]);
      confirmar({ titulo: field ? "Modificar posición" : "Cerrar posición", filas, onOk: () => Promise.all(ms.map(x => enviarUno(x.id, "api/operar", body))) });
      return;
    }
    const p = positions.find(x => x.key === key);
    if (!p?.editable) return;
    const edit = !!field, body = edit ? { accion: "modificar", sim: p.sim, sl: p.sl, tp: p.tp, [field]: value } : { accion: "cerrar", sim: p.sim };
    const validate = () => {
      const now = positions.find(x => x.key === key);
      if (!now?.editable || !ready(p.id)) return "La posición cambió. Revisá la actividad.";
      if (edit && (p.sl !== now.sl || p.tp !== now.tp)) return "Los niveles cambiaron. Volvé a revisarlos.";
      return edit ? validateLevels(p.lado, now.actual || (p.sim === sim ? last() : 0), body.sl, body.tp) : "";
    };
    const err = validate(); if (err) { toast(err, true); return; }
    const filas = [["Cuenta", ACC[p.id]], ["Símbolo", p.sim], ["Lado", p.lado === "compra" ? "Compra" : "Venta"]];
    if (edit) filas.push(["Stop loss", px(body.sl)], ["Objetivo", body.tp ? px(body.tp) : "Sin objetivo"]);
    else filas.push(["Resultado actual", usd(p.ganancia, true)]);
    confirmar({ titulo: edit ? "Modificar posición" : "Cerrar posición", filas, validar: validate, onOk: () => enviarUno(p.id, "api/operar", body) });
  }
  /* ---------- Operar desde el gráfico (pendientes como en TradingView) ---------- */
  // Las pendientes iguales de varias cuentas se dibujan como UNA línea.
  const gruposPend = new Map();
  function agruparPend(list) {
    gruposPend.clear(); const m = new Map();
    for (const p of list) {
      const k = [p.lado, p.entrada, p.sl, p.tp].join("|"), g = m.get(k) ?? { key: k, lado: p.lado, entrada: Number(p.entrada), sl: p.sl, tp: p.tp, miembros: [], cuentas: [] };
      g.miembros.push(p); g.cuentas.push(ACC[p.account]); m.set(k, g);
    }
    return [...m.values()].map(g => {
      const arriba = g.entrada > (last() || 0), tipo = (g.lado === "compra") === arriba ? "stop" : "límite";
      gruposPend.set(g.key, g);
      return { ...g, cuentaNombre: g.cuentas.join(" + "), etiqueta: (g.lado === "compra" ? "Compra " : "Venta ") + tipo + " · " + g.cuentas.map(c => c.replace(/^(Challenge|Fondeada) /, "")).join(" + ") };
    });
  }
  function cancelarPend(g) {
    const miembros = gruposPend.get(g.key)?.miembros || g.miembros || [];
    if (!miembros.length) return;
    confirmar({
      titulo: "Cancelar pendiente", filas: [["Orden", g.etiqueta], ["Símbolo", sim], ["Entrada", String(g.entrada)], ["Cuentas", g.cuentaNombre]],
      validar: () => miembros.every(p => ready(p.account) && Date.now() - pendingFresh[p.account] < 12000 && allPending().some(o => o.id === p.id && o.account === p.account)) ? "" : "Revisá el estado actualizado de la pendiente.",
      onOk: () => Promise.all(miembros.map(p => enviarUno(p.account, "api/pendiente", { accion: "cancelar", id: p.id })))
    });
  }
  function draftEn(side, precio) {
    if (!cotizacionVigente() || sending) return;
    newDraft(side, false);
    if (!draft) return;
    const s = direction(side), sample = bars.slice(-24);
    const extent = Math.max(...sample.map(b => b[2])) - Math.min(...sample.map(b => b[3]));
    const distance = Math.max(extent * 0.23, 12 * 10 ** -precision);
    draft.market = false; draft.entrada = rounded(precio);
    // stop: el de Predictive Ranges si queda del lado correcto de la entrada; si no, una distancia normal
    if (!((precio - draft.sl) * s > 0) || Math.abs(precio - draft.sl) > distance * 6) draft.sl = rounded(precio - s * distance);
    rbLock = rb; aplicarRb(); drawTicket();
  }
  let menuP = null;
  function cerrarMenuP() { menuP?.remove(); menuP = null; }
  function menuPrecio(precio, x, y) {
    if (!cotizacionVigente() || sending || !habil.size) return;
    cerrarMenuP();
    const arriba = precio > last(), d = porSim.get(sim)?.dig ?? precision;
    const opciones = arriba ? [["venta", "límite", "Vender"], ["compra", "stop", "Comprar"]] : [["compra", "límite", "Comprar"], ["venta", "stop", "Vender"]];
    menuP = dom("div", null, "menu-precio"); menuP.setAttribute("role", "menu");
    menuP.append(dom("small", "En " + px(precio, d)));
    for (const [lado, tipo, verbo] of opciones) {
      const b = dom("button", verbo + " " + tipo, "mp-" + lado); b.type = "button"; b.setAttribute("role", "menuitem");
      b.onclick = e => { e.stopPropagation(); cerrarMenuP(); draftEn(lado, precio); };
      menuP.append(b);
    }
    document.body.append(menuP);
    const r = menuP.getBoundingClientRect();
    menuP.style.left = Math.max(8, Math.min(innerWidth - r.width - 8, x - r.width / 2)) + "px";
    menuP.style.top = Math.max(8, Math.min(innerHeight - r.height - 8, y - r.height - 14)) + "px";
    setTimeout(() => addEventListener("pointerdown", e => { if (!e.target.closest?.(".menu-precio")) cerrarMenuP(); }, { once: true, capture: true }), 60);
  }

  function cancelOrder(p) {
    confirmar({
      titulo: "Cancelar pendiente", filas: [["Cuenta", ACC[p.account]], ["Símbolo", p.sim], ["Entrada", String(p.entrada)]],
      validar: () => ready(p.account) && Date.now() - pendingFresh[p.account] < 12000 && allPending().some(o => o.id === p.id && o.account === p.account) ? "" : "Revisá el estado actualizado de la pendiente.",
      onOk: () => enviarUno(p.account, "api/pendiente", { accion: "cancelar", id: p.id })
    });
  }
  async function enviarUno(id, ruta, body) {
    try { const data = await panelApi.post(ruta, id, body); toast(ACC[id] + " · " + (data.mensaje || "Listo")); }
    catch (e) { toast(ACC[id] + " · " + e.message, true); }
    await poll();
  }

  /* ---------- Velas ---------- */
  function deriveDaily() {
    if (!bars.length) return NaN;
    const l = bars.at(-1);
    if (tf === "W1") return NaN;
    if (tf === "D1") return (l[4] - l[1]) / l[1] * 100;
    const dia = Math.floor(l[0] / 86400);
    let i = bars.length - 1;
    while (i > 0 && Math.floor(bars[i - 1][0] / 86400) === dia) i--;
    return (l[4] - bars[i][1]) / bars[i][1] * 100;
  }
  function drawOHLC() {
    const bar = hover || bars.at(-1);
    const box = el("ohlc"); box.replaceChildren();
    if (!bar) return;
    [["A", 1], ["Máx", 2], ["Mín", 3], ["C", 4]].forEach(([l, i]) => { const s = dom("span", l + " "); s.append(dom("b", px(bar[i]))); box.append(s); });
    const dif = bar[4] - bar[1];
    const s = dom("span", null, dif >= 0 ? "pos" : "neg"); s.textContent = (dif >= 0 ? "+" : "") + px(dif) + " (" + (dif >= 0 ? "+" : "") + nf(2).format(dif / bar[1] * 100) + " %)"; box.append(s);
  }
  function drawQuote() {
    const l = last(), b = Number.isFinite(bid) ? bid : l, a = Number.isFinite(ask) ? ask : l;
    el("px-bid").textContent = px(b); el("px-ask").textContent = px(a);
    el("spread").textContent = Number.isFinite(a - b) && a - b >= 0 ? px(a - b) : "-";
    const ch = deriveDaily();
    if (Number.isFinite(l)) quotes[sim] = { px: l, chg: ch };
    el("sym-nombre").textContent = sim || "-";
    const buy = el("comprar"), sell = el("vender");
    buy.disabled = sell.disabled = !cotizacionVigente() || sending;
  }
  function estadoMercado(mensaje) {
    lastError = mensaje; marketStamp = 0;
    el("chartmsg").hidden = false; el("chartmsg").textContent = mensaje;
    for (const id of ["px-bid", "px-ask", "spread"]) el(id).textContent = "-";
    drawStatus(); drawTicket();
  }
  function limpiarMercado(mensaje, descartar) {
    if (descartar) { draft = null; el("resultados").replaceChildren(); }
    bars = []; hover = null; bid = ask = NaN;
    graph?.velas(bars, precision, true); drawOHLC();
    estadoMercado(mensaje);
  }
  function aplicarVelas(d, reset) {
    const f = [];
    for (const r of d.v) {
      if (!Array.isArray(r) || !Number.isFinite(r[0]) || r[0] <= 0 ||
          ![r[1], r[2], r[3], r[4]].every(v => Number.isFinite(v) && v > 0)) continue;
      const t = r[0] + SHIFT;
      if (f.length && t <= f.at(-1)[0]) continue;
      f.push([t, r[1], r[2], r[3], r[4], Number.isFinite(r[5]) ? r[5] : 0]);
    }
    if (!f.length) throw Error("Sin velas para este símbolo.");
    if (d.parcial && !reset && bars.length) {
      let k = bars.length;
      while (k > 0 && bars[k - 1][0] >= f[0][0]) k--;
      bars = bars.slice(0, k).concat(f).slice(-20000);   // como TradingView con el gráfico abierto: la primera vela queda fija (no se desliza) y los Predictive Ranges no cambian solos
    } else bars = f;
    dig = d.dig;
    bid = d.bid > 0 ? Number(d.bid) : NaN; ask = d.ask > 0 ? Number(d.ask) : NaN;
    const decimals = bars.slice(-40).flatMap(b => b.slice(1, 5)).map(v => String(v).split(".")[1]?.length || 0);
    precision = Math.min(10, Math.max(Number.isInteger(dig) ? dig : 0, ...decimals));
    graph.velas(bars, precision, reset);
  }
  async function actualizarMercado(reiniciar = false) {
    const id = feed();
    if (!graph || !id || document.hidden || vista !== "terminal") return;
    if (!reiniciar && lectura?.id === id && lectura.s === sim && lectura.f === tf) return;
    const token = ++tokenV, reset = reiniciar || lastFeed !== id;
    lectura = { id, s: sim, f: tf };
    if (reset) {
      lastFeed = id;
      limpiarMercado("Cargando velas…", reiniciar);
    }
    try {
      if (catalogoCuenta !== id) {
        const lista = await cargarSimbolos(id);
        if (token !== tokenV) return;
        if (!lista.length) throw Error("Sin símbolos disponibles. Reintentando…");
        simbolos = lista; porSim = new Map(lista.map(s => [s.sim, s])); catalogoCuenta = id;
        if (!porSim.has(sim)) { sim = porSim.has("EURUSD") ? "EURUSD" : lista[0].sim; draft = null; }
        lectura.s = sim;
      }
      const s = sim;
      if (reset || !bars.length) {
        el("sym-nombre").textContent = s; el("sym-ico").innerHTML = V.icono(info(s));
        if (reset) extras?.cargar(s);
      }
      let d;
      if (!viejo) {
        try {
          const params = { sim: s, tf };
          if (!reset && bars.length > 300) params.desde = bars.at(-1)[0] - SHIFT;
          d = await panelApi.get("api/velas", id, params);
        } catch (e) {
          if (token !== tokenV) return;
          if (e.status !== 404) throw e;
          viejo = true;
          if (!plazosViejos.includes(tf)) tf = "M15";
          syncTf();
        }
        if (token !== tokenV) return;
        if (d?.cargando) { estadoMercado("Cargando velas…"); return; }
        if (d?.error) throw Error("No se pudo pedir este símbolo.");
      }
      if (viejo) {
        const all = await panelApi.get("velas_" + tf + ".json", id);
        if (token !== tokenV) return;
        d = all[s] || Object.entries(all).find(([k]) => k.split(":")[0] === s)?.[1];
        if (!d?.v?.length) throw Error("Este símbolo no tiene velas en el intervalo elegido.");
      }
      if (d.sim && d.sim !== s || d.tf && d.tf !== tf) throw Error("La cotización no corresponde al gráfico.");
      if (!Array.isArray(d.v) || !d.v.length) { limpiarMercado("Sin velas para este símbolo.", false); return; }
      aplicarVelas(d, reset);
      lastError = ""; marketStamp = Date.now();
      el("chartmsg").hidden = true;
      drawOHLC(); drawQuote(); drawStatus(); drawTicket();
    } catch (e) {
      if (token !== tokenV) return;
      estadoMercado(safe(e.message));
    } finally { if (token === tokenV) lectura = null; }
  }
  async function bucleVelas() {
    for (;;) {
      await actualizarMercado();
      await dormir(viejo ? 4000 : 1000);
    }
  }

  async function cargarSimbolos(id) {
    try {
      const l = await panelApi.get("api/simbolos", id);
      const lista = Array.isArray(l) && l.filter(s => s?.sim);
      if (lista.length) return lista;
    } catch (e) { if (e.status !== 404) throw e; }
    const all = await panelApi.get("velas_M15.json", id);
    return Object.entries(all).filter(([, v]) => v?.v?.length).map(([k, v]) => {
          const s = k.split(":")[0];
          const grupo = /^(BTC|ETH|SOL|XRP|LTC|ADA|DOGE)/.test(s) ? "Cripto" : /^(XAU|XAG)/.test(s) ? "Metales" : /OIL|NGAS/.test(s) ? "Energía" : /\d/.test(s) ? "Índices" : "Forex";
          return { sim: s, desc: s, dig: v.dig, grupo, base: s.slice(0, 3), cot: s.slice(3) };
    });
  }

  function setSim(s) {
    if (!s || (porSim.size && !porSim.has(s))) return;
    if (draft && sending) return;
    sim = s; guardar("vector_sim", s);
    el("sym-nombre").textContent = s; el("sym-ico").innerHTML = V.icono(info(s));
    actualizarMercado(true);
  }
  function setTf(t) {
    if (sending || t === tf || (viejo && !plazosViejos.includes(t))) { syncTf(); return; }
    tf = t; guardar("vector_tf", t);
    syncTf(); actualizarMercado(true);
  }
  function syncTf() {
    for (const b of el("plazos").children) {
      b.setAttribute("aria-pressed", String(b.dataset.tf === tf)); b.disabled = viejo && !plazosViejos.includes(b.dataset.tf);
    }
    for (const o of el("tfsel").options) o.disabled = viejo && !plazosViejos.includes(o.value);
    el("tfsel").value = tf;
  }

  /* ---------- Selector de símbolos ---------- */
  function selector() {
    const GRUPOS = ["Forex", "Cripto", "Índices", "Metales", "Energía", "Acciones", "Otros"];
    const presentes = GRUPOS.filter(g => simbolos.some(s => (GRUPOS.includes(s.grupo) ? s.grupo : "Otros") === g));
    let pest = favoritos.length ? "★" : "Todos", texto = "";
    const cuerpo = dom("div", null, "hoja-cuerpo selector");
    const caja = dom("label", null, "buscar");
    caja.innerHTML = '<svg><use href="#i-search"/></svg>';
    const q = dom("input"); q.type = "search"; q.placeholder = "Buscar símbolo (ej. GER40, oro, bitcoin)"; q.autocomplete = "off"; q.setAttribute("aria-label", "Buscar símbolo");
    caja.append(q);
    const tabs = dom("div", null, "ptabs"); tabs.setAttribute("role", "tablist");
    const lista = dom("ul", null, "plista"); lista.setAttribute("role", "listbox");
    cuerpo.append(caja, tabs, lista);
    const m = modal({ titulo: "Símbolos", clase: "full selector-hoja", cuerpo });
    const etiquetas = ["★", "Todos", ...presentes];
    function filas() {
      const t = texto.trim().toLowerCase();
      let l = simbolos;
      if (pest === "★") l = l.filter(s => favoritos.includes(s.sim)).sort((a, b) => favoritos.indexOf(a.sim) - favoritos.indexOf(b.sim));
      else if (pest !== "Todos") l = l.filter(s => (GRUPOS.includes(s.grupo) ? s.grupo : "Otros") === pest);
      if (t) l = l.filter(s => (s.sim + " " + (s.desc || "") + " " + (s.grupo || "")).toLowerCase().includes(t));
      return l.slice(0, 250);
    }
    function pintar() {
      tabs.replaceChildren(...etiquetas.map(e => {
        const b = dom("button", e === "★" ? "Favoritos" : e); b.setAttribute("role", "tab"); b.setAttribute("aria-pressed", String(e === pest));
        b.onclick = () => { pest = e; pintar(); }; return b;
      }));
      const l = filas();
      lista.replaceChildren(...l.map(s => {
        const li = dom("li"); li.setAttribute("role", "option"); li.dataset.sim = s.sim;
        const fav = dom("button", null, "estrella"); fav.setAttribute("aria-label", (favoritos.includes(s.sim) ? "Quitar de" : "Agregar a") + " favoritos: " + s.sim);
        fav.setAttribute("aria-pressed", String(favoritos.includes(s.sim))); fav.innerHTML = '<svg><use href="#i-star"/></svg>';
        fav.onclick = e => { e.stopPropagation(); favoritos = favoritos.includes(s.sim) ? favoritos.filter(x => x !== s.sim) : [...favoritos, s.sim]; guardar("vector_fav", favoritos); pintar(); };
        const ico = dom("span", null, "ico-wrap"); ico.innerHTML = V.icono(s);
        const nom = dom("span", null, "pnom"); nom.append(dom("b", s.sim), dom("small", s.desc || s.grupo || ""));
        const pr = dom("span", null, "pprecio"), qt = quotes[s.sim];
        if (qt) { pr.append(dom("b", px(qt.px, s.dig ?? 2))); const c = dom("small", Number.isFinite(qt.chg) ? (qt.chg >= 0 ? "+" : "") + nf(2).format(qt.chg) + " %" : "", qt.chg >= 0 ? "pos" : "neg"); pr.append(c); }
        li.append(fav, ico, nom, pr);
        if (pest === "★" && !texto.trim() && favoritos.length > 1) {   // 15/12: arrastrar para ordenar (agarradera a la derecha)
          const asa = dom("span", null, "asa-fav"); asa.setAttribute("role", "button"); asa.setAttribute("aria-label", "Arrastrar para mover " + s.sim); asa.innerHTML = "<i></i><i></i><i></i>";
          asa.onclick = e => e.stopPropagation();
          asa.onpointerdown = e => {
            e.preventDefault(); e.stopPropagation(); asa.setPointerCapture(e.pointerId); li.classList.add("arrastrando");
            const mover = ev => {
              const cajas = [...lista.children].filter(x => x !== li);
              const tras = cajas.find(x => { const r = x.getBoundingClientRect(); return ev.clientY < r.top + r.height / 2; });
              if (tras) { if (li.nextSibling !== tras) lista.insertBefore(li, tras); } else lista.append(li);
              const b = lista.parentElement; const r = b.getBoundingClientRect();
              if (ev.clientY > r.bottom - 50) b.scrollTop += 12; else if (ev.clientY < r.top + 50) b.scrollTop -= 12;
            };
            const fin = () => {
              asa.removeEventListener("pointermove", mover); asa.removeEventListener("pointerup", fin); asa.removeEventListener("pointercancel", fin);
              li.classList.remove("arrastrando");
              const orden = [...lista.children].map(x => x.dataset.sim).filter(Boolean);
              favoritos = [...orden, ...favoritos.filter(x => !orden.includes(x))]; guardar("vector_fav", favoritos);
            };
            asa.addEventListener("pointermove", mover); asa.addEventListener("pointerup", fin); asa.addEventListener("pointercancel", fin);
          };
          li.append(asa);
        }
        li.onclick = () => { m.cerrar(); setSim(s.sim); };
        if (s.sim === sim) li.setAttribute("aria-selected", "true");
        return li;
      }));
      if (!l.length) lista.append(dom("li", pest === "★" ? "Todavía no tenés favoritos. Tocá la estrella de un símbolo." : "No hay símbolos que coincidan con la búsqueda.", "vacio-li"));
    }
    q.oninput = () => { texto = q.value; if (texto && pest === "★") pest = "Todos"; pintar(); };
    q.onkeydown = e => { if (e.key === "Enter") { const s = filas()[0]; if (s) { m.cerrar(); setSim(s.sim); } } };
    pintar();
    q.focus();
  }

  /* ---------- Indicadores ---------- */
  function guardarInd() { guardar("vector_ind", indCfg); }
  function leyenda() {
    const chips = el("chips"); chips.replaceChildren();
    for (const def of V.CATALOGO) {
      if (!indCfg[def.id]?.on) continue;
      const c = dom("span", null, "chip-ind");
      const detalle = def.params.map(p => indCfg[def.id][p.k]).join(" ");
      const ojo = dom("button", null, "mini"); ojo.setAttribute("aria-label", "Ocultar " + def.nombre); ojo.title = "Ocultar"; ojo.innerHTML = '<svg><use href="#i-eye"/></svg>';
      ojo.onclick = () => { indCfg[def.id].on = false; guardarInd(); ind.cambio(indCfg, def.id); leyenda(); };
      const nom = dom("button", def.nombre + (detalle ? " " + detalle : ""), "nombre"); nom.title = "Ajustar"; nom.onclick = () => panelIndicadores();
      c.append(ojo, nom); chips.append(c);
    }
    const n = extras?.cantidad() || 0;
    if (n) {
      const c = dom("span", null, "chip-ind"); c.id = "n-dib";
      const b = dom("button", "Dibujos " + n + " · borrar todos", "nombre"); b.onclick = () => extras.borrarTodo();
      c.append(b); chips.append(c);
    }
  }
  function panelIndicadores() {
    if (pila.some(m => m.ind)) return;
    const cuerpo = dom("div", null, "hoja-cuerpo ind-lista");
    const m = modal({ titulo: "Indicadores", clase: "media", cuerpo }); m.ind = true;
    let grupo = "", estiloAbierto = "";
    function pintar() {
      cuerpo.replaceChildren();
      grupo = "";
      for (const def of V.CATALOGO) {
        if (def.grupo !== grupo) { grupo = def.grupo; cuerpo.append(dom("h3", grupo)); }
        const c = indCfg[def.id], fila = dom("div", null, "ind-fila" + (c.on ? " on" : ""));
        const ojo = dom("button", null, "ojo"); ojo.setAttribute("aria-pressed", String(c.on)); ojo.setAttribute("aria-label", (c.on ? "Ocultar " : "Mostrar ") + def.nombre);
        ojo.innerHTML = '<svg><use href="#i-' + (c.on ? "eye" : "eyeoff") + '"/></svg>';
        ojo.onclick = () => { c.on = !c.on; guardarInd(); ind.cambio(indCfg, def.id); leyenda(); pintar(); };
        const t = dom("div", null, "ind-t"); t.append(dom("b", def.nombre), dom("small", def.ayuda));
        fila.append(ojo, t);
        if (c.on && def.params.length) {
          const ps = dom("div", null, "ind-p");
          for (const p of def.params) {
            const l = dom("label", p.etq + " "); const i = dom("input"); i.type = "number"; i.min = p.min; i.max = p.max; i.step = p.step || 1; i.value = c[p.k]; i.inputMode = "decimal";
            i.setAttribute("aria-label", def.nombre + " " + p.etq);
            i.onchange = () => { const v = Number(i.value); if (!(v >= p.min && v <= p.max)) { i.value = c[p.k]; return; } c[p.k] = v; guardarInd(); ind.cambio(indCfg, def.id); leyenda(); };
            l.append(i); ps.append(l);
          }
          fila.append(ps);
        }
        if (c.on && V.ESTILO[def.id]) {
          const abierto = estiloAbierto === def.id, bt = dom("button", abierto ? "Ocultar estilo" : "Estilo: color, opacidad…", "sec estilo-bt");
          bt.type = "button"; bt.onclick = () => { estiloAbierto = abierto ? "" : def.id; pintar(); };
          fila.append(bt);
          if (abierto) {
            const caja = dom("div", null, "estilo-caja"), guardarEst = (k, v) => { c.est = { ...(c.est || {}), [k]: v }; guardarInd(); ind.cambio(indCfg, def.id); leyenda(); };
            for (const it of V.ESTILO[def.id]) {
              const l = dom("label", null, "estilo-fila"), val = c.est?.[it.k] ?? it.def;
              l.append(dom("span", it.etq));
              const i = dom("input"); i.setAttribute("aria-label", def.nombre + " " + it.etq);
              if (it.tipo === "color") { i.type = "color"; i.value = val; i.onchange = () => guardarEst(it.k, i.value); l.append(i); }
              else {
                i.type = "range"; const v = dom("b", it.tipo === "op" ? Math.round(val * 100) + " %" : String(val));
                if (it.tipo === "op") { i.min = 0; i.max = 100; i.step = 1; i.value = Math.round(val * 100); i.oninput = () => v.textContent = i.value + " %"; i.onchange = () => guardarEst(it.k, Number(i.value) / 100); }
                else { i.min = 1; i.max = 4; i.step = 0.5; i.value = val; i.oninput = () => v.textContent = i.value; i.onchange = () => guardarEst(it.k, Number(i.value)); }
                l.append(i, v);
              }
              caja.append(l);
            }
            const rs = dom("button", "Restaurar estilo", "sec"); rs.type = "button"; rs.onclick = () => { delete c.est; guardarInd(); ind.cambio(indCfg, def.id); leyenda(); pintar(); };
            caja.append(rs); fila.append(caja);
          }
        }
        cuerpo.append(fila);
      }
      const reset = dom("button", "Restaurar valores iniciales", "sec"); reset.onclick = () => { indCfg = JSON.parse(JSON.stringify(V.IND_DEF)); guardarInd(); ind.aplicar(indCfg); leyenda(); pintar(); };
      cuerpo.append(reset);
    }
    pintar();
  }

  /* ---------- Pantalla completa ---------- */
  let fsActivo = false, fsApi = false;
  function pantalla(on) {
    if (on === fsActivo) return;
    const g = el("grafcol");
    if (on) {
      const pedir = g.requestFullscreen || g.webkitRequestFullscreen;
      if (pedir && document.fullscreenEnabled !== false) {
        try { const p = pedir.call(g); fsApi = true; p?.catch?.(() => { fsApi = false; g.classList.add("fallback"); }); }
        catch { fsApi = false; g.classList.add("fallback"); }
      } else g.classList.add("fallback");
    } else {
      g.classList.remove("fallback");
      if (document.fullscreenElement) document.exitFullscreen?.();
      fsApi = false;
    }
    fsActivo = on;
    // En pantalla completa solo se ve el elemento elegido: las hojas y los avisos viajan con él.
    for (const id of ["capa-modal", "avisos"]) (on ? g : document.body).append(el(id));
    document.body.classList.toggle("fs", on);
    el("btn-pantalla").setAttribute("aria-pressed", String(on));
    el("pantalla-ico").innerHTML = '<use href="#i-' + (on ? "shrink" : "expand") + '"/>';
    el("btn-pantalla").setAttribute("aria-label", on ? "Salir de pantalla completa" : "Pantalla completa");
    requestAnimationFrame(() => graph?.redibujar());
  }
  document.addEventListener("fullscreenchange", () => { if (fsActivo && fsApi && !document.fullscreenElement) pantalla(false); });

  /* ---------- Navegación ---------- */
  let vista = "inicio";
  function setVista(v) {
    vista = v; document.body.dataset.vista = v;
    el("vista-inicio").hidden = v !== "inicio";
    el("vista-terminal").hidden = !(v === "terminal" || v === "posiciones");
    el("vista-diario").hidden = v !== "diario";
    for (const b of el("tabbar").children) {
      if (b.dataset.vista === v) b.setAttribute("aria-current", "page");
      else b.removeAttribute("aria-current");
    }
    drawStatus();
    if (v === "inicio") V.inicio.pintar(accounts, ready);
    if (v === "diario") V.diario?.mostrar();
    else {
      requestAnimationFrame(() => graph?.redibujar());
      if (v === "terminal") actualizarMercado();
    }
    if (fsActivo) pantalla(false);
  }
  V.setVista = setVista;

  /* ---------- Teclado ---------- */
  document.addEventListener("keydown", e => {
    const t = e.target, escribe = t.matches?.("input,textarea,select,[contenteditable]");
    if (e.key === "Escape") {
      if (pila.length) { pila.at(-1).cerrar(); return; }
      if (vista !== "terminal") return;
      if (draft && !sending) { cancelDraft(); return; }
      if (extras && extras.herr !== "cursor") { extras.herramienta("cursor"); return; }
      if (fsActivo) pantalla(false);
      return;
    }
    if (e.key === "Enter") {
      const m = pila.at(-1);
      if (m?.confirm && (t.tagName !== "BUTTON" || t.classList.contains("primary"))) { e.preventDefault(); m.confirm(); return; }
      if (pila.length) return;
      if (vista === "terminal" && draft && !el("confirmar").disabled && !(t.tagName === "BUTTON" && t.id !== "confirmar") && t.tagName !== "TEXTAREA") { e.preventDefault(); enviar(); }
      return;
    }
    if (escribe || e.ctrlKey || e.metaKey || e.altKey || pila.length || vista !== "terminal") return;
    if (e.key === "b" || e.key === "B") { e.preventDefault(); newDraft("compra"); }
    else if (e.key === "s" || e.key === "S") { e.preventDefault(); newDraft("venta"); }
  });

  /* ---------- Inicio ---------- */
  function conectar() {
    for (const tfx of TFS) { const b = dom("button", tfx); b.dataset.tf = tfx; b.onclick = () => setTf(tfx); el("plazos").append(b); el("tfsel").append(new Option(tfx, tfx)); }
    el("tfsel").onchange = e => setTf(e.target.value);
    syncTf();
    el("btn-simbolo").onclick = selector;
    el("btn-ind").onclick = panelIndicadores;
    el("btn-pantalla").onclick = () => pantalla(!fsActivo);
    el("ajustar").onclick = () => graph?.ajustar();
    el("pr-entrada").onclick = () => { prOn = !prOn; guardar("vector_pr", prOn); el("pr-entrada").setAttribute("aria-pressed", String(prOn)); if (draft) newDraft(draft.lado); };
    el("pr-entrada").setAttribute("aria-pressed", String(prOn));
  el("comprar").onclick = () => newDraft("compra"); el("vender").onclick = () => newDraft("venta");
    el("t-compra").onclick = () => newDraft("compra"); el("t-venta").onclick = () => newDraft("venta");
    el("t-cerrar").onclick = cancelDraft;
    el("mercado").onclick = () => moveDraft("entrada", last());
    el("confirmar").onclick = enviar;
    for (const field of ["entrada", "sl", "tp"]) {
      const update = e => moveDraft(field, e.target.valueAsNumber || (field === "tp" ? 0 : NaN));
      if (field === "entrada") el(field).onchange = update; else el(field).oninput = update;
      el(field).onblur = () => requestAnimationFrame(drawTicket);
    }
    el("chips-r").querySelectorAll("button").forEach(b => b.onclick = () => {
      if (!draft) return;
      rb = rbLock = Number(b.dataset.r); guardar("vector_rb", rb); aplicarRb(); drawTicket();
    });
    for (const [id, h] of [["d-h", "h"], ["d-t", "t"], ["d-b", "borrar"]]) el(id).onclick = () => extras.herramienta(extras.herr === h ? "cursor" : h);
    const ses = leer("vector_ses", false);
    el("btn-ses").setAttribute("aria-pressed", String(ses));
    el("btn-ses").onclick = () => { const on = el("btn-ses").getAttribute("aria-pressed") !== "true"; el("btn-ses").setAttribute("aria-pressed", String(on)); guardar("vector_ses", on); extras.sesiones(on); };
    for (const b of document.querySelectorAll("[data-tab]")) b.onclick = () => {
      tab = b.dataset.tab; document.querySelectorAll("[data-tab]").forEach(n => n.setAttribute("aria-pressed", String(n === b))); drawActivity();
    };
    el("tabbar").querySelectorAll("[data-vista]").forEach(b => b.onclick = () => setVista(b.dataset.vista));
    const clock = () => { el("hora").textContent = new Date().toLocaleTimeString("es-AR", { timeZone: "America/Argentina/Buenos_Aires", hour12: false }); };
    clock(); setInterval(clock, 1000);
    construirCuentas();
  }

  async function iniciar() {
    conectar();
    const hacer = async () => {
      graph = V.crearGrafico(el("chart"), {
        moverBorrador: (f, v, fin) => moveDraft(f, v, fin, true), moverPosicion: positionAction, cerrar: positionAction, menuPrecio, cancelarPend,
        vela: b => { hover = b ? [b[0], b[1], b[2], b[3], b[4]] : null; drawOHLC(); }
      });
      ind = V.ponerIndicadores(graph);
      extras = V.ponerExtras(graph, {
        onHerramienta: h => { for (const [id, k] of [["d-h", "h"], ["d-t", "t"], ["d-b", "borrar"]]) el(id).setAttribute("aria-pressed", String(h === k)); },
        onCambio: () => leyenda()
      });
      ind.aplicar(indCfg);
      extras.sesiones(leer("vector_ses", false));
      leyenda();
    };
    try { await hacer(); } catch (e) { toast("No se pudo cargar el gráfico.", true); console.error(e); }
    drawCuentas();
    drawTicket();
    poll();
    setInterval(poll, 2000);
    document.addEventListener("visibilitychange", () => { if (!document.hidden) { poll(); actualizarMercado(); } });
    bucleVelas();
  }
  V.terminal = { iniciar, setSim, info, ACC, getHabil: () => habil, feed, actualizarCuentas };
  V.debug = { ind: () => ind?.diag(), barras: () => graph?.barras.length || 0, sim: () => sim, tf: () => tf, rango: () => graph?.chart.timeScale().getVisibleLogicalRange(), auto: () => graph?.chart.priceScale("right").options().autoScale };
})();
