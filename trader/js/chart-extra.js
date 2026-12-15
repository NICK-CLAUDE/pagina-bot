/* Sesiones de mercado sombreadas y dibujos (línea horizontal y de tendencia) guardados por símbolo. */
window.V = window.V || {};
(() => {
  "use strict";
  const SESIONES = [
    { n: "Asia", ini: 21 * 60, dur: 9 * 60, color: "126,87,194", texto: "#c2abee" },
    { n: "Londres", ini: 5 * 60, dur: 8.5 * 60, color: "46,123,214", texto: "#9bc5fa" },
    { n: "Nueva York", ini: 11.5 * 60, dur: 6.5 * 60, color: "0,172,193", texto: "#80d2dd" }
  ];
  const BANDA = 15 * 60;

  class Primitiva {
    constructor(g, dibujar) { this.g = g; this.f = dibujar; }
    attached(p) { this.req = p.requestUpdate; }
    detached() {}
    updateAllViews() {}
    paneViews() { return [{ zOrder: () => "bottom", renderer: () => ({ draw: t => this.f(t) }) }]; }
  }
  class PrimitivaTop extends Primitiva {
    paneViews() { return [{ zOrder: () => "top", renderer: () => ({ draw: t => this.f(t) }) }]; }
  }

  V.ponerExtras = function (g, op = {}) {
    let sesionesOn = false, sim = "", lista = [], herr = "cursor", pendiente = null, cursor = null;
    const clave = () => "vector_dib_" + sim;
    const cabecera = document.createElement("div");
    cabecera.className = "graf-sesiones";
    cabecera.hidden = true;
    cabecera.setAttribute("aria-label", "Sesiones de mercado");
    g.host.append(cabecera);
    function mostrarCabecera() {
      const mostrar = sesionesOn && g.barras.length > 0 && g.paso < 86400;
      cabecera.hidden = !mostrar;
      g.host.toggleAttribute("data-sesiones", mostrar);
    }
    g.alDatos(mostrarCabecera);
    const sesPrim = new Primitiva(g, target => {
      if (cabecera.hidden) return;
      target.useMediaCoordinateSpace(({ context: c, mediaSize }) => {
        const w = mediaSize.width, alto = mediaSize.height * (g.paneles?.[0]?.y0 ?? 1);
        const tmin = g.xToTime(0), tmax = g.xToTime(w);
        if (tmin == null || tmax == null) return;
        const d0 = Math.floor(tmin / 86400) - 1, d1 = Math.floor(tmax / 86400);
        const nombres = [];
        for (let d = d0; d <= d1; d++) for (const s of SESIONES) {
          const a = d * 86400 + s.ini * 60, b = a + s.dur * 60;
          const xa = g.timeToX(a), xb = g.timeToX(b);
          if (xa == null || xb == null || xb < 0 || xa > w) continue;
          const x0 = Math.max(0, xa), x1 = Math.min(w, xb);
          c.fillStyle = `rgba(${s.color},.085)`;
          c.fillRect(x0, 0, x1 - x0, alto);
          nombres.push({ x0, x1, s });
        }
        for (let d = d0; d <= d1; d++) for (const s of SESIONES) for (const t of [d * 86400 + s.ini * 60, d * 86400 + s.ini * 60 + s.dur * 60]) {
          const xa = g.timeToX(t - BANDA), xb = g.timeToX(t + BANDA);
          if (xa == null || xb == null || xb < 0 || xa > w) continue;
          c.fillStyle = "rgba(255,152,0,.17)";
          c.fillRect(xa, 0, Math.max(1, xb - xa), alto);
        }
        // La cabecera queda fuera del lienzo: nunca tapa velas, incluso con escala manual.
        let derecha = 0, i = 0;
        c.font = "600 11px 'Segoe UI', system-ui, sans-serif";
        for (const { x0, x1, s } of nombres.sort((a, b) => a.x0 - b.x0 || a.x1 - b.x1)) {
          const x = Math.ceil(Math.max(x0, derecha) + 5);
          const fin = x + Math.ceil(c.measureText(s.n).width);
          if (fin + 4 > x1) continue;
          let et = cabecera.children[i++];
          if (!et) { et = document.createElement("span"); cabecera.append(et); }
          if (et.textContent !== s.n) {
            et.textContent = s.n;
            et.style.color = s.texto;
            et.title = s.n + " · Las franjas naranjas indican cuándo evitar operar.";
          }
          et.style.left = x + "px";
          derecha = fin + 4;
        }
        while (cabecera.children.length > i) cabecera.lastChild.remove();
      });
    });
    g.serie.attachPrimitive(sesPrim);

    const lineasH = new Map();
    const trendPrim = new PrimitivaTop(g, target => {
      const trazos = lista.filter(l => l.tipo === "t");
      if (!trazos.length && !pendiente) return;
      target.useMediaCoordinateSpace(({ context: c }) => {
        const pto = (t, p) => { const x = g.timeToX(t), y = g.serie.priceToCoordinate(p); return x == null || y == null ? null : [x, y]; };
        const dibujar = (a, b, punteada) => {
          if (!a || !b) return;
          c.beginPath(); c.setLineDash(punteada ? [5, 4] : []); c.strokeStyle = "#f5a623"; c.lineWidth = 1.6;
          c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.stroke(); c.setLineDash([]);
          if (!punteada) for (const q of [a, b]) { c.beginPath(); c.arc(q[0], q[1], 3.5, 0, 7); c.fillStyle = "#0b0e11"; c.fill(); c.stroke(); }
        };
        for (const l of trazos) dibujar(pto(l.t1, l.p1), pto(l.t2, l.p2));
        if (pendiente && cursor) dibujar(pto(pendiente.t1, pendiente.p1), pto(cursor.t, cursor.p), true);
      });
    });
    g.serie.attachPrimitive(trendPrim);

    function pintar() {
      for (const l of lineasH.values()) g.serie.removePriceLine(l);
      lineasH.clear();
      for (const l of lista) if (l.tipo === "h") {
        lineasH.set(l.id, g.serie.createPriceLine({ price: l.p, color: "#f5a623", lineWidth: 1, lineStyle: LightweightCharts.LineStyle.Dashed, axisLabelVisible: true, title: "" }));
      }
      trendPrim.req?.();
      op.onCambio?.(lista.length);
    }
    function guardar() { try { localStorage.setItem(clave(), JSON.stringify(lista)); } catch {} pintar(); }
    function herramienta(h) {
      herr = h; pendiente = null; cursor = null;
      g.host.dataset.herramienta = h;
      trendPrim.req?.();
      op.onHerramienta?.(h);
    }
    const dSeg = (px, py, a, b) => {
      const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy;
      const t = l2 ? Math.max(0, Math.min(1, ((px - a[0]) * dx + (py - a[1]) * dy) / l2)) : 0;
      return Math.hypot(px - a[0] - t * dx, py - a[1] - t * dy);
    };
    g.chart.subscribeClick(e => {
      if (herr === "cursor" || !e.point) return;
      const { x, y } = e.point, p = g.serie.coordinateToPrice(y), t = g.xToTime(x);
      if (p == null) return;
      const redondo = Number(p.toFixed(g.cifras));
      if (herr === "h") { lista.push({ id: Date.now() + Math.random(), tipo: "h", p: redondo }); guardar(); herramienta("cursor"); }
      else if (herr === "t" && t != null) {
        if (!pendiente) { pendiente = { t1: Math.round(t), p1: redondo }; cursor = { t, p: redondo }; trendPrim.req?.(); }
        else { lista.push({ id: Date.now() + Math.random(), tipo: "t", t1: pendiente.t1, p1: pendiente.p1, t2: Math.round(t), p2: redondo }); guardar(); herramienta("cursor"); }
      } else if (herr === "borrar") {
        let mejor = null, dist = 14;
        for (const l of lista) {
          let d = Infinity;
          if (l.tipo === "h") { const yy = g.serie.priceToCoordinate(l.p); if (yy != null) d = Math.abs(yy - y); }
          else { const xa = g.timeToX(l.t1), xb = g.timeToX(l.t2), ya = g.serie.priceToCoordinate(l.p1), yb = g.serie.priceToCoordinate(l.p2); if ([xa, xb, ya, yb].every(v => v != null)) d = dSeg(x, y, [xa, ya], [xb, yb]); }
          if (d < dist) { dist = d; mejor = l; }
        }
        if (mejor) { lista = lista.filter(l => l !== mejor); guardar(); }
      }
    });
    g.chart.subscribeCrosshairMove(e => {
      if (!pendiente || !e.point) return;
      cursor = { t: g.xToTime(e.point.x), p: g.serie.coordinateToPrice(e.point.y) };
      trendPrim.req?.();
    });

    return {
      herramienta,
      get herr() { return herr; },
      sesiones(on) { sesionesOn = on; mostrarCabecera(); sesPrim.req?.(); },
      cargar(s) {
        sim = s; pendiente = null;
        try { lista = JSON.parse(localStorage.getItem(clave()) || "[]").filter(l => l && (l.tipo === "h" || l.tipo === "t")); } catch { lista = []; }
        pintar();
      },
      borrarTodo() { lista = []; guardar(); },
      cantidad: () => lista.length
    };
  };
})();
