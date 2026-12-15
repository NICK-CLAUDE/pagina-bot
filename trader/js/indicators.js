/* Cálculo de indicadores. Barras: [hora, apertura, máximo, mínimo, cierre, volumen]. */
window.V = window.V || {};
(() => {
  "use strict";
  const [T, O, H, L, C, VOL] = [0, 1, 2, 3, 4, 5];

  // Cada indicador conserva sus series por índice. En una cotización nueva sólo
  // se recalcula desde la vela modificada, usando el valor previo ya cerrado.
  function serie(n, fn, memo, clave) {
    const arr = memo ? (memo.series[clave] ??= []) : [];
    const desde = memo?.desde || 0;
    arr.length = n;
    for (let i = desde; i < n; i++) arr[i] = fn(i, arr[i - 1]);
    return arr;
  }
  function suavizar(src, len, factor, memo, clave) {
    return serie(src.length, (i, previo) => {
      if (src[i] == null || i < len - 1) return null;
      if (previo != null) return previo + factor * (src[i] - previo);
      let suma = 0;
      for (let j = i - len + 1; j <= i; j++) {
        if (src[j] == null) return null;
        suma += src[j];
      }
      return suma / len;
    }, memo, clave);
  }
  const ema = (src, len, memo, clave = "ema") => suavizar(src, len, 2 / (len + 1), memo, clave);
  const rma = (src, len, memo, clave = "rma") => suavizar(src, len, 1 / len, memo, clave);
  function sma(src, len, memo) {
    return serie(src.length, i => {
      if (i < len - 1) return null;
      let suma = 0;
      for (let j = i - len + 1; j <= i; j++) suma += src[j];
      return suma / len;
    }, memo, "sma");
  }
  const tr = (b, memo) => serie(b.length, i => i
    ? Math.max(b[i][H] - b[i][L], Math.abs(b[i][H] - b[i-1][C]), Math.abs(b[i][L] - b[i-1][C]))
    : b[i][H] - b[i][L], memo, "tr");
  const atr = (b, len, memo) => rma(tr(b, memo), len, memo, "atr");

  function rsi(c, len, memo) {
    const g = serie(c.length, i => i ? Math.max(0, c[i] - c[i-1]) : 0, memo, "g");
    const p = serie(c.length, i => i ? Math.max(0, c[i-1] - c[i]) : 0, memo, "p");
    const ag = rma(g, len, memo, "ag"), ap = rma(p, len, memo, "ap");
    return serie(c.length, i => ag[i] == null ? null : ap[i] === 0 ? 100 : 100 - 100 / (1 + ag[i] / ap[i]), memo, "rsi");
  }
  function macd(c, rapida, lenta, senal, memo) {
    const a = ema(c, rapida, memo, "rapida"), b = ema(c, lenta, memo, "lenta");
    const m = serie(c.length, i => a[i] != null && b[i] != null ? a[i] - b[i] : null, memo, "macd");
    const s = ema(m, senal, memo, "senal");
    return { macd: m, senal: s, hist: serie(c.length, i => s[i] == null ? null : m[i] - s[i], memo, "hist") };
  }
  function bollinger(c, len, mult, memo) {
    const basis = sma(c, len, memo);
    const ancho = serie(c.length, i => {
      if (i < len - 1) return null;
      let v = 0;
      for (let j = i - len + 1; j <= i; j++) v += (c[j] - basis[i]) ** 2;
      return mult * Math.sqrt(v / len);
    }, memo, "ancho");
    return { basis, up: serie(c.length, i => ancho[i] == null ? null : basis[i] + ancho[i], memo, "up"),
      lo: serie(c.length, i => ancho[i] == null ? null : basis[i] - ancho[i], memo, "lo") };
  }
  function vwap(b, memo) {
    const vol = i => b[i][VOL] > 0 ? b[i][VOL] : 1;
    const mismoDia = i => i && Math.floor(b[i][T] / 86400) === Math.floor(b[i-1][T] / 86400);
    const v = serie(b.length, (i, prev) => (mismoDia(i) ? prev : 0) + vol(i), memo, "volumen");
    const pv = serie(b.length, (i, prev) => (mismoDia(i) ? prev : 0) + (b[i][H] + b[i][L] + b[i][C]) / 3 * vol(i), memo, "pv");
    return serie(b.length, i => pv[i] / v[i], memo, "vwap");
  }
  function supertrend(b, periodo, mult, memo) {
    const a = atr(b, periodo, memo);
    function banda(inferior) {
      return serie(b.length, (i, prev) => {
        if (a[i] == null) return null;
        const v = (b[i][H] + b[i][L]) / 2 + (inferior ? -1 : 1) * mult * a[i];
        if (prev == null) return v;
        return inferior ? (b[i-1][C] < prev ? v : Math.max(v, prev)) : (b[i-1][C] > prev ? v : Math.min(v, prev));
      }, memo, inferior ? "inferior" : "superior");
    }
    const inf = banda(true), sup = banda(false);
    const dir = serie(b.length, (i, prev) => {
      if (a[i] == null) return null;
      if (prev == null) return 1;
      if (prev === -1 && b[i][C] > sup[i]) return 1;
      if (prev === 1 && b[i][C] < inf[i]) return -1;
      return prev;
    }, memo, "dir");
    return { dir, linea: serie(b.length, i => dir[i] === 1 ? inf[i] : sup[i], memo, "st") };
  }

  /* Predictive Ranges (LuxAlgo): el promedio salta un ATR*mult cuando el cierre se aleja más que eso. */
  function predictivos(b, largo, mult, memo) {
    const a = atr(b, largo, memo);
    const avg = serie(b.length, (i, prev) => {
      if (a[i] == null) return null;
      const base = prev ?? b[0][C], paso = a[i] * mult, delta = b[i][C] - base;
      return Math.abs(delta) > paso ? base + Math.sign(delta) * paso : base;
    }, memo, "avg");
    const hold = serie(b.length, (i, prev) => {
      if (avg[i] == null) return 0;
      return avg[i] === (avg[i-1] ?? b[0][C]) ? prev || 0 : a[i] * mult;
    }, memo, "hold");
    const nivel = (factor, nombre) => serie(b.length, i => avg[i] == null ? null : avg[i] + factor * hold[i], memo, nombre);
    return { avg, r1: nivel(.5, "r1"), r2: nivel(1, "r2"), s1: nivel(-.5, "s1"), s2: nivel(-1, "s2") };
  }

  V.ind = { serie, ema, sma, rma, tr, atr, rsi, macd, bollinger, vwap, supertrend, predictivos,
    cierres: (b, memo) => serie(b.length, i => b[i][C], memo, "cierres"),
    ohlc4: (b, memo) => serie(b.length, i => (b[i][O] + b[i][H] + b[i][L] + b[i][C]) / 4, memo, "ohlc4") };
})();
