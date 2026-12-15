/* Indicadores sobre el gráfico: superpuestos, rellenos y osciladores en paneles debajo del precio. */
window.V = window.V || {};
(() => {
  "use strict";
  const LW = LightweightCharts;
  const VERDE = "#2ebd85", ROJO = "#f6465d";
  const rgba = (c, a) => c.replace(")", `,${a})`).replace("rgb(", "rgba(");

  V.CATALOGO = [
    { id: "nube", nombre: "EMA 200 + nube", grupo: "Mis estrategias", ayuda: "Línea EMA 200 y una nube entre el precio medio y esa línea: verde si el precio está arriba, roja si está abajo.", params: [{ k: "len", etq: "Largo", min: 2, max: 500 }] },
    { id: "pr", nombre: "Predictive Ranges", grupo: "Mis estrategias", ayuda: "Niveles R2, R1, medio, S1 y S2 que se mueven por escalones cuando el precio se aleja mucho (LuxAlgo).", params: [{ k: "len", etq: "Largo", min: 2, max: 500 }, { k: "mult", etq: "Multiplicador", min: 0.5, max: 20, step: 0.5 }] },
    { id: "ema", nombre: "EMA", grupo: "Sobre el precio", ayuda: "Media móvil exponencial.", params: [{ k: "len", etq: "Largo", min: 2, max: 500 }] },
    { id: "sma", nombre: "SMA", grupo: "Sobre el precio", ayuda: "Media móvil simple.", params: [{ k: "len", etq: "Largo", min: 2, max: 500 }] },
    { id: "bb", nombre: "Bandas de Bollinger", grupo: "Sobre el precio", ayuda: "Banda alrededor de la media que mide cuánto se mueve el precio.", params: [{ k: "len", etq: "Largo", min: 2, max: 200 }, { k: "mult", etq: "Desvíos", min: 0.5, max: 5, step: 0.5 }] },
    { id: "vwap", nombre: "VWAP", grupo: "Sobre el precio", ayuda: "Precio medio del día ponderado por volumen (se reinicia cada día).", params: [] },
    { id: "st", nombre: "Supertrend", grupo: "Sobre el precio", ayuda: "Línea que acompaña la tendencia: verde debajo del precio si sube, roja arriba si baja.", params: [{ k: "len", etq: "Largo", min: 2, max: 100 }, { k: "mult", etq: "Multiplicador", min: 0.5, max: 10, step: 0.5 }] },
    { id: "vol", nombre: "Volumen", grupo: "Panel inferior", ayuda: "Cantidad de operaciones por vela.", params: [] },
    { id: "rsi", nombre: "RSI", grupo: "Panel inferior", ayuda: "Mide si el precio subió o bajó demasiado rápido (30 y 70 son los extremos).", params: [{ k: "len", etq: "Largo", min: 2, max: 100 }] },
    { id: "macd", nombre: "MACD", grupo: "Panel inferior", ayuda: "Compara dos medias para ver el impulso.", params: [{ k: "f", etq: "Rápida", min: 2, max: 100 }, { k: "s", etq: "Lenta", min: 3, max: 200 }, { k: "g", etq: "Señal", min: 2, max: 100 }] },
    { id: "atr", nombre: "ATR", grupo: "Panel inferior", ayuda: "Cuánto se mueve el precio en promedio por vela.", params: [{ k: "len", etq: "Largo", min: 2, max: 100 }] }
  ];
  V.IND_DEF = {
    nube: { on: true, len: 200 }, pr: { on: true, len: 200, mult: 6 }, ema: { on: false, len: 50 }, sma: { on: false, len: 20 },
    bb: { on: false, len: 20, mult: 2 }, vwap: { on: false }, st: { on: false, len: 10, mult: 3 }, vol: { on: false },
    rsi: { on: false, len: 14 }, macd: { on: false, f: 12, s: 26, g: 9 }, atr: { on: false, len: 14 }
  };
  /* Estilo que se puede cambiar desde Indicadores (tipo: color | op = opacidad | ancho = grosor). */
  const COL = (k, etq, def) => ({ k, etq, tipo: "color", def }), OP = (def, etq = "Opacidad") => ({ k: "op", etq, tipo: "op", def }), AN = (def) => ({ k: "ancho", etq: "Grosor", tipo: "ancho", def });
  V.ESTILO = {
    nube: [COL("up", "Color arriba", "#2ebd85"), COL("dn", "Color abajo", "#f6465d"), OP(0.13, "Opacidad de la nube"), AN(2)],
    pr: [COL("r", "Resistencias R1 / R2", "#f23645"), COL("s", "Soportes S1 / S2", "#089981"), COL("avg", "Línea del medio", "#8fa0bd"), OP(0.09, "Opacidad de las zonas"), AN(1.5)],
    ema: [COL("color", "Color", "#f5a623"), AN(1.5)], sma: [COL("color", "Color", "#5b9cf6"), AN(1.5)],
    bb: [COL("color", "Bandas", "#5b9cf6"), COL("med", "Media", "#e0a030"), OP(0.08, "Opacidad del relleno"), AN(1)],
    vwap: [COL("color", "Color", "#ff7ab6"), AN(1.5)],
    st: [COL("up", "Color subiendo", "#2ebd85"), COL("dn", "Color bajando", "#f6465d"), AN(2)],
    vol: [COL("up", "Vela alcista", "#2ebd85"), COL("dn", "Vela bajista", "#f6465d"), OP(0.55)],
    rsi: [COL("color", "Color", "#b28cff"), AN(1.5)],
    macd: [COL("m", "Línea MACD", "#5b9cf6"), COL("s", "Señal", "#e0a030"), COL("up", "Histograma +", "#2ebd85"), COL("dn", "Histograma −", "#f6465d"), OP(0.7, "Opacidad del histograma"), AN(1.5)],
    atr: [COL("color", "Color", "#4dd0e1"), AN(1.5)]
  };  const OSC = ["vol", "rsi", "macd", "atr"];

  class Relleno {
    constructor(g) { this.g = g; this.items = new Map(); this.p = null; }
    attached(p) { this.p = p.requestUpdate; this.req = p.requestUpdate; }
    detached() {}
    updateAllViews() {}
    paneViews() { return [{ zOrder: () => "bottom", renderer: () => ({ draw: t => this.draw(t) }) }]; }
    poner(id, item) { if (item) this.items.set(id, item); else this.items.delete(id); this.req?.(); }
    draw(target) {
      const g = this.g, ts = g.chart.timeScale(), s = g.serie, r = ts.getVisibleLogicalRange(), n = g.barras.length;
      if (!r || !n || !this.items.size) return;
      const i0 = Math.max(0, Math.floor(r.from) - 1), i1 = Math.min(n - 1, Math.ceil(r.to) + 1);
      target.useMediaCoordinateSpace(({ context: c }) => {
        for (const it of this.items.values()) {
          const trazos = new Map();
          const add = (col, pts) => {
            let p = trazos.get(col);
            if (!p) { p = new Path2D(); trazos.set(col, p); }
            p.moveTo(pts[0][0], pts[0][1]);
            for (let k = 1; k < pts.length; k++) p.lineTo(pts[k][0], pts[k][1]);
            p.closePath();
          };
          let prev = null;
          for (let i = i0; i <= i1; i++) {
            const A = it.a[i], B = it.b[i];
            const x = A == null || B == null ? null : ts.logicalToCoordinate(i);
            const ya = x == null ? null : s.priceToCoordinate(A), yb = x == null ? null : s.priceToCoordinate(B);
            if (ya == null || yb == null) { prev = null; continue; }
            const cur = { x, ya, yb, d: A - B };
            if (prev) {
              const dn = it.dn || it.up;
              if ((prev.d >= 0) === (cur.d >= 0)) add(prev.d >= 0 ? it.up : dn, [[prev.x, prev.ya], [cur.x, cur.ya], [cur.x, cur.yb], [prev.x, prev.yb]]);
              else {
                const t = prev.d / (prev.d - cur.d), xc = prev.x + (cur.x - prev.x) * t, yc = prev.ya + (cur.ya - prev.ya) * t;
                add(prev.d >= 0 ? it.up : dn, [[prev.x, prev.ya], [xc, yc], [prev.x, prev.yb]]);
                add(cur.d >= 0 ? it.up : dn, [[xc, yc], [cur.x, cur.ya], [cur.x, cur.yb]]);
              }
            }
            prev = cur;
          }
          for (const [col, p] of trazos) { c.fillStyle = col; c.fill(p); }
        }
      });
    }
  }

  V.ponerIndicadores = function (g) {
    const rel = new Relleno(g);
    g.serie.attachPrimitive(rel);
    const vivos = new Map(); // id -> { series: {nombre: serie}, panel }
    let cfg = JSON.parse(JSON.stringify(V.IND_DEF));
    const etiquetas = document.createElement("div");
    etiquetas.className = "panel-etiquetas";
    g.capa.append(etiquetas);
    const nf = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 3 });

    const linea = (extra = {}) => g.chart.addLineSeries({ lineWidth: 1.5, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false, ...extra });
    const osc = (id, ext = {}) => ({ priceScaleId: "osc_" + id, priceLineVisible: false, lastValueVisible: false, ...ext });
    const puntos = (b, arr, col, desde) => {
      const out = [];
      for (let i = desde; i < b.length; i++) {
        const v = arr[i];
        out.push(v == null ? { time: b[i][0] } : col ? { time: b[i][0], value: v, color: col[i] } : { time: b[i][0], value: v });
      }
      return out;
    };

    /* Estilo editable (color, opacidad, grosor): cfg[id].est[clave] pisa el valor por defecto de V.ESTILO. */
    const E = (c, id, k) => c?.est?.[k] ?? V.ESTILO[id].find(x => x.k === k).def;
    const ha = (hex, a) => { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; };

    /* Cada indicador define cómo se crea y cómo se calcula. */
    const DEF = {
      nube: {
        crear: c => ({ ema: linea({ lineWidth: E(c, "nube", "ancho") }) }),
        calc: (b, c) => {
          const ema = V.ind.ema(V.ind.cierres(b), c.len), o4 = V.ind.ohlc4(b), up = E(c, "nube", "up"), dn = E(c, "nube", "dn"), op = E(c, "nube", "op");
          rel.poner("nube", { a: o4, b: ema, up: ha(up, op), dn: ha(dn, op) });
          return { ema: { arr: ema, col: ema.map((e, i) => e == null ? null : o4[i] >= e ? up : dn) } };
        }
      },
      pr: {
        crear: c => {
          const r = E(c, "pr", "r"), s = E(c, "pr", "s"), w = E(c, "pr", "ancho");
          return {
            r2: linea({ color: ha(r, .9), lineWidth: w }), r1: linea({ color: ha(r, .7), lineWidth: w, lineStyle: LW.LineStyle.Dashed }),
            avg: linea({ color: E(c, "pr", "avg"), lineWidth: w, lineStyle: LW.LineStyle.Dotted }),
            s1: linea({ color: ha(s, .75), lineWidth: w, lineStyle: LW.LineStyle.Dashed }), s2: linea({ color: ha(s, .95), lineWidth: w })
          };
        },
        calc: (b, c) => {
          const r = V.ind.predictivos(b, c.len, c.mult), op = E(c, "pr", "op");
          rel.poner("pr_r", { a: r.r2, b: r.r1, up: ha(E(c, "pr", "r"), op) });
          rel.poner("pr_s", { a: r.s1, b: r.s2, up: ha(E(c, "pr", "s"), op) });
          return { r2: { arr: r.r2 }, r1: { arr: r.r1 }, avg: { arr: r.avg }, s1: { arr: r.s1 }, s2: { arr: r.s2 } };
        },
        limpiar: () => { rel.poner("pr_r"); rel.poner("pr_s"); },
        paso: true
      },
      ema: { crear: c => ({ l: linea({ color: E(c, "ema", "color"), lineWidth: E(c, "ema", "ancho") }) }), calc: (b, c) => ({ l: { arr: V.ind.ema(V.ind.cierres(b), c.len) } }) },
      sma: { crear: c => ({ l: linea({ color: E(c, "sma", "color"), lineWidth: E(c, "sma", "ancho") }) }), calc: (b, c) => ({ l: { arr: V.ind.sma(V.ind.cierres(b), c.len) } }) },
      bb: {
        crear: c => { const w = E(c, "bb", "ancho"), col = E(c, "bb", "color"); return { up: linea({ color: col, lineWidth: w }), m: linea({ color: E(c, "bb", "med"), lineWidth: w, lineStyle: LW.LineStyle.Dashed }), lo: linea({ color: col, lineWidth: w }) }; },
        calc: (b, c) => {
          const r = V.ind.bollinger(V.ind.cierres(b), c.len, c.mult);
          rel.poner("bb", { a: r.up, b: r.lo, up: ha(E(c, "bb", "color"), E(c, "bb", "op")) });
          return { up: { arr: r.up }, m: { arr: r.basis }, lo: { arr: r.lo } };
        },
        limpiar: () => rel.poner("bb")
      },
      vwap: { crear: c => ({ l: linea({ color: E(c, "vwap", "color"), lineWidth: E(c, "vwap", "ancho") }) }), calc: b => ({ l: { arr: V.ind.vwap(b) } }) },
      st: {
        crear: c => ({ l: linea({ lineWidth: E(c, "st", "ancho") }) }),
        calc: (b, c) => {
          const r = V.ind.supertrend(b, c.len, c.mult), up = E(c, "st", "up"), dn = E(c, "st", "dn");
          return { l: { arr: r.linea, col: r.dir.map(d => d === 1 ? up : dn) } };
        }
      },
      vol: {
        panel: "Volumen",
        crear: () => ({ h: g.chart.addHistogramSeries(osc("vol", { priceFormat: { type: "volume" } })) }),
        calc: (b, c) => { const up = ha(E(c, "vol", "up"), E(c, "vol", "op")), dn = ha(E(c, "vol", "dn"), E(c, "vol", "op")); return { h: { arr: b.map(x => x[5] || 0), col: b.map(x => x[4] >= x[1] ? up : dn) } }; },
        valor: b => nf.format(b.at(-1)?.[5] || 0)
      },
      rsi: {
        panel: c => "RSI " + c.len,
        crear: c => {
          const s = g.chart.addLineSeries(osc("rsi", { color: E(c, "rsi", "color"), lineWidth: E(c, "rsi", "ancho"), crosshairMarkerVisible: false, autoscaleInfoProvider: () => ({ priceRange: { minValue: 0, maxValue: 100 } }) }));
          [30, 70].forEach(p => s.createPriceLine({ price: p, color: "#4a5265", lineWidth: 1, lineStyle: LW.LineStyle.Dashed, axisLabelVisible: false }));
          return { l: s };
        },
        calc: (b, c) => ({ l: { arr: V.ind.rsi(V.ind.cierres(b), c.len) } }),
        valor: (b, c, r) => nf.format(Math.round((r.l.arr.at(-1) ?? 0) * 10) / 10)
      },
      macd: {
        panel: c => `MACD ${c.f} ${c.s} ${c.g}`,
        crear: c => ({
          h: g.chart.addHistogramSeries(osc("macd")),
          m: g.chart.addLineSeries(osc("macd", { color: E(c, "macd", "m"), lineWidth: E(c, "macd", "ancho"), crosshairMarkerVisible: false })),
          s: g.chart.addLineSeries(osc("macd", { color: E(c, "macd", "s"), lineWidth: E(c, "macd", "ancho"), crosshairMarkerVisible: false }))
        }),
        calc: (b, c) => {
          const r = V.ind.macd(V.ind.cierres(b), c.f, c.s, c.g), up = ha(E(c, "macd", "up"), E(c, "macd", "op")), dn = ha(E(c, "macd", "dn"), E(c, "macd", "op"));
          return { h: { arr: r.hist, col: r.hist.map(v => v == null ? null : v >= 0 ? up : dn) }, m: { arr: r.macd }, s: { arr: r.senal } };
        },
        valor: (b, c, r) => nf.format(Math.round((r.m.arr.at(-1) ?? 0) * 1e4) / 1e4)
      },
      atr: {
        panel: c => "ATR " + c.len,
        crear: c => ({ l: g.chart.addLineSeries(osc("atr", { color: E(c, "atr", "color"), lineWidth: E(c, "atr", "ancho"), crosshairMarkerVisible: false })) }),
        calc: (b, c) => ({ l: { arr: V.ind.atr(b, c.len) } }),
        valor: (b, c, r) => nf.format(Math.round((r.l.arr.at(-1) ?? 0) * 1e5) / 1e5)
      }
    };
    function crear(id) {
      const d = DEF[id], series = d.crear(cfg[id]);
      if (d.paso) for (const s of Object.values(series)) s.applyOptions({ lineType: LW.LineType.WithSteps });
      vivos.set(id, { series, ultimo: null });
    }
    function quitar(id) {
      const v = vivos.get(id);
      if (!v) return;
      for (const s of Object.values(v.series)) g.chart.removeSeries(s);
      DEF[id].limpiar?.();
      if (id === "nube") rel.poner("nube");
      vivos.delete(id);
    }

    function disposicion() {
      const act = OSC.filter(id => vivos.has(id)), n = act.length;
      const f = n ? Math.min(0.5, 0.25 * n) : 0, h = n ? f / n : 0;
      g.chart.priceScale("right").applyOptions({ scaleMargins: { top: 0.1, bottom: n ? f + 0.03 : 0.1 } });
      act.forEach((id, i) => {
        const m = { top: 1 - f + i * h + 0.025, bottom: f - (i + 1) * h + 0.005 };
        for (const s of Object.values(vivos.get(id).series)) s.priceScale().applyOptions({ scaleMargins: m });
      });
      g.paneles = act.map((id, i) => ({ id, y0: 1 - f + i * h }));
      etiquetar();
    }
    function etiquetar() {
      const alto = g.capa.clientHeight;
      const act = g.paneles || [];
      while (etiquetas.children.length > act.length) etiquetas.lastChild.remove();
      act.forEach((p, i) => {
        let el = etiquetas.children[i];
        if (!el) { el = document.createElement("div"); el.className = "panel-etq"; etiquetas.append(el); }
        const d = DEF[p.id], c = cfg[p.id], v = vivos.get(p.id);
        const nombre = typeof d.panel === "function" ? d.panel(c) : d.panel;
        const txt = nombre + (v.ultimo != null ? " · " + v.ultimo : "");
        if (el.textContent !== txt) el.textContent = txt;
        el.style.top = Math.round(alto * p.y0) + "px";
      });
    }
    g.alDibujar(etiquetar);

    function recalcular(completo, desde) {
      const b = g.barras;
      for (const [id, v] of vivos) {
        if (!b.length) continue;
        const d = DEF[id], res = d.calc(b, cfg[id]);
        for (const [nombre, s] of Object.entries(v.series)) {
          const r = res[nombre];
          const pts = puntos(b, r.arr, r.col, completo ? 0 : desde);
          if (completo) s.setData(pts); else pts.forEach(p => s.update(p));
        }
        v.res = res;
        if (d.valor) v.ultimo = d.valor(b, cfg[id], res);
      }
      etiquetar();
    }
    g.alDatos(({ completo, desde }) => recalcular(completo, desde));

    function aplicar(nueva) {
      cfg = nueva;
      for (const id of Object.keys(DEF)) {
        const quiere = !!cfg[id]?.on, tiene = vivos.has(id);
        if (tiene && !quiere) quitar(id);
        else if (quiere && !tiene) crear(id);
      }
      disposicion();
      recalcular(true, 0);
      g.redibujar();
    }
    /* Un cambio de parámetros recrea ese indicador (más simple que mutar series). */
    function cambio(nueva, id) {
      if (id && vivos.has(id)) quitar(id);
      aplicar(nueva);
    }
    const validos = a => (a || []).filter(x => x != null).length;
    /* Para las pruebas automáticas: qué indicadores están vivos y cuántos puntos calculados tienen. */
    const diag = () => ({
      vivos: [...vivos.keys()], rellenos: [...rel.items.keys()],
      puntos: Object.fromEntries([...vivos].map(([id, v]) => [id, Object.fromEntries(Object.entries(v.res || {}).map(([k, r]) => [k, validos(r.arr)]))]))
    });
    return { aplicar, cambio, diag, activos: () => [...vivos.keys()] };
  };
})();
