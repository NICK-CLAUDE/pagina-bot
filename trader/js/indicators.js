/* Cálculo de indicadores. Barras: [hora, apertura, máximo, mínimo, cierre, volumen]. null = sin valor todavía. */
window.V = window.V || {};
(() => {
  "use strict";
  const T = 0, O = 1, H = 2, L = 3, C = 4, VOL = 5;
  const vacio = n => new Array(n).fill(null);

  function ema(src, len) {
    const out = vacio(src.length), k = 2 / (len + 1);
    let prev = null, suma = 0, n = 0;
    for (let i = 0; i < src.length; i++) {
      const x = src[i];
      if (x == null) continue;
      if (prev == null) {
        suma += x; n++;
        if (n === len) { prev = suma / len; out[i] = prev; }
      } else { prev = x * k + prev * (1 - k); out[i] = prev; }
    }
    return out;
  }
  function sma(src, len) {
    const out = vacio(src.length);
    let suma = 0;
    for (let i = 0; i < src.length; i++) {
      suma += src[i];
      if (i >= len) suma -= src[i - len];
      if (i >= len - 1) out[i] = suma / len;
    }
    return out;
  }
  function rma(src, len) {
    const out = vacio(src.length);
    let prev = null, suma = 0, n = 0;
    for (let i = 0; i < src.length; i++) {
      const x = src[i];
      if (x == null) continue;
      if (prev == null) {
        suma += x; n++;
        if (n === len) { prev = suma / len; out[i] = prev; }
      } else { prev = (prev * (len - 1) + x) / len; out[i] = prev; }
    }
    return out;
  }
  function tr(b) {
    return b.map((x, i) => i ? Math.max(x[H] - x[L], Math.abs(x[H] - b[i - 1][C]), Math.abs(x[L] - b[i - 1][C])) : x[H] - x[L]);
  }
  const atr = (b, len) => rma(tr(b), len);

  function rsi(c, len) {
    const g = [0], p = [0];
    for (let i = 1; i < c.length; i++) { const d = c[i] - c[i - 1]; g.push(Math.max(d, 0)); p.push(Math.max(-d, 0)); }
    const ag = rma(g, len), ap = rma(p, len);
    return ag.map((x, i) => x == null ? null : ap[i] === 0 ? 100 : 100 - 100 / (1 + x / ap[i]));
  }

  function macd(c, rapida, lenta, senal) {
    const a = ema(c, rapida), b = ema(c, lenta);
    const m = a.map((x, i) => x != null && b[i] != null ? x - b[i] : null);
    const s = ema(m, senal);
    return { macd: m, senal: s, hist: m.map((x, i) => x != null && s[i] != null ? x - s[i] : null) };
  }

  function bollinger(c, len, mult) {
    const basis = sma(c, len), up = vacio(c.length), lo = vacio(c.length);
    for (let i = len - 1; i < c.length; i++) {
      let v = 0;
      for (let j = i - len + 1; j <= i; j++) v += (c[j] - basis[i]) ** 2;
      const sd = Math.sqrt(v / len);
      up[i] = basis[i] + mult * sd; lo[i] = basis[i] - mult * sd;
    }
    return { basis, up, lo };
  }

  function vwap(b) {
    const out = vacio(b.length);
    let dia = -1, pv = 0, v = 0;
    b.forEach((x, i) => {
      const d = Math.floor(x[T] / 86400);
      if (d !== dia) { dia = d; pv = 0; v = 0; }
      const vol = x[VOL] > 0 ? x[VOL] : 1;
      pv += (x[H] + x[L] + x[C]) / 3 * vol; v += vol;
      out[i] = pv / v;
    });
    return out;
  }

  function supertrend(b, periodo, mult) {
    const a = atr(b, periodo), linea = vacio(b.length), dir = vacio(b.length);
    let up = 0, dn = 0, d = 1;
    for (let i = 0; i < b.length; i++) {
      if (a[i] == null) continue;
      const hl2 = (b[i][H] + b[i][L]) / 2, u = hl2 + mult * a[i], l = hl2 - mult * a[i];
      if (linea[i - 1] == null) { up = l; dn = u; d = 1; }
      else {
        const pc = b[i - 1][C];
        up = (l > up || pc < up) ? l : up;
        dn = (u < dn || pc > dn) ? u : dn;
        if (d === -1 && b[i][C] > dn) d = 1; else if (d === 1 && b[i][C] < up) d = -1;
      }
      dir[i] = d; linea[i] = d === 1 ? up : dn;
    }
    return { linea, dir };
  }

  /* Predictive Ranges (LuxAlgo): el promedio salta un ATR*mult cuando el cierre se aleja más que eso. */
  function predictivos(b, largo, mult) {
    const n = b.length, a = atr(b, largo);
    const r = { avg: vacio(n), r1: vacio(n), r2: vacio(n), s1: vacio(n), s2: vacio(n) };
    let avg = n ? b[0][C] : 0, hold = 0;
    for (let i = 0; i < n; i++) {
      const at = (a[i] || 0) * mult, cierre = b[i][C], previo = avg;
      if (cierre - avg > at) avg += at; else if (avg - cierre > at) avg -= at;
      if (avg !== previo) hold = at;
      if (a[i] == null) continue;
      r.avg[i] = avg; r.r1[i] = avg + hold / 2; r.r2[i] = avg + hold; r.s1[i] = avg - hold / 2; r.s2[i] = avg - hold;
    }
    return r;
  }

  V.ind = { ema, sma, rma, tr, atr, rsi, macd, bollinger, vwap, supertrend, predictivos,
    cierres: b => b.map(x => x[C]), ohlc4: b => b.map(x => (x[O] + x[H] + x[L] + x[C]) / 4) };
})();
