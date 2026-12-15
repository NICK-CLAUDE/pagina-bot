/* Íconos de símbolos, todos locales y en SVG: banderas, criptos, metales, energía y chapa con letras. */
window.V = window.V || {};
(() => {
  "use strict";
  const rect = (x, y, w, h, f) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${f}"/>`;
  const circ = (x, y, r, f, extra = "") => `<circle cx="${x}" cy="${y}" r="${r}" fill="${f}" ${extra}/>`;
  const jack = (w, h) => `<g><rect width="${w}" height="${h}" fill="#012169"/><path d="M0 0L${w} ${h}M${w} 0L0 ${h}" stroke="#fff" stroke-width="${h * .2}"/><path d="M0 0L${w} ${h}M${w} 0L0 ${h}" stroke="#c8102e" stroke-width="${h * .08}"/><path d="M${w / 2} 0V${h}M0 ${h / 2}H${w}" stroke="#fff" stroke-width="${h * .3}"/><path d="M${w / 2} 0V${h}M0 ${h / 2}H${w}" stroke="#c8102e" stroke-width="${h * .17}"/></g>`;
  const FLAGS = {
    US: () => {
      let s = rect(0, 0, 30, 20, "#fff");
      for (let i = 0; i < 7; i++) s += rect(0, i * 3.077, 30, 1.538, "#b22234");
      s += rect(0, 0, 13, 10.77, "#3c3b6e");
      for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) s += circ(2 + c * 3 + (r % 2) * 1.2, 2 + r * 3, .6, "#fff");
      return s;
    },
    GB: () => jack(30, 20),
    EU: () => {
      let s = rect(0, 0, 30, 20, "#003399");
      for (let i = 0; i < 12; i++) s += circ(15 + 6 * Math.sin(i * Math.PI / 6), 10 - 6 * Math.cos(i * Math.PI / 6), 1, "#ffcc00");
      return s;
    },
    CH: () => rect(0, 0, 30, 20, "#d52b1e") + rect(12.5, 4, 5, 12, "#fff") + rect(9, 7.5, 12, 5, "#fff"),
    JP: () => rect(0, 0, 30, 20, "#fff") + circ(15, 10, 6, "#bc002d"),
    CA: () => rect(0, 0, 30, 20, "#d52b1e") + rect(7.5, 0, 15, 20, "#fff") +
      `<polygon points="15,3.5 16.6,7.5 19.5,6.5 18,11.5 20.2,12 15.8,15 15.8,18 14.2,18 14.2,15 9.8,12 12,11.5 10.5,6.5 13.4,7.5" fill="#d52b1e"/>`,
    AU: () => rect(0, 0, 30, 20, "#00247d") + `<g>${jack(15, 10)}</g>` +
      [[7.5, 15.5, 1.8], [22, 4, 1.1], [25.5, 9, 1.1], [22, 16, 1.1], [19, 9, 1.1]].map(([x, y, r]) => circ(x, y, r, "#fff")).join(""),
    NZ: () => rect(0, 0, 30, 20, "#00247d") + `<g>${jack(15, 10)}</g>` +
      [[22, 5], [26.5, 9.5], [22, 15.5], [18.5, 9.5]].map(([x, y]) => circ(x, y, 1.3, "#cc142b", 'stroke="#fff" stroke-width=".5"')).join(""),
    IN: () => rect(0, 0, 30, 6.67, "#ff9933") + rect(0, 6.67, 30, 6.67, "#fff") + rect(0, 13.33, 30, 6.67, "#138808") +
      circ(15, 10, 2.3, "none", 'stroke="#000080" stroke-width=".8"'),
    DE: () => rect(0, 0, 30, 6.67, "#000") + rect(0, 6.67, 30, 6.67, "#dd0000") + rect(0, 13.33, 30, 6.67, "#ffce00"),
    FR: () => rect(0, 0, 10, 20, "#0055a4") + rect(10, 0, 10, 20, "#fff") + rect(20, 0, 10, 20, "#ef4135"),
    HK: () => rect(0, 0, 30, 20, "#de2910") + circ(15, 10, 4.5, "#fff") + circ(15, 10, 1.5, "#de2910"),
    CN: () => rect(0, 0, 30, 20, "#de2910") + circ(6, 6, 3.2, "#ffde00") + [[11, 3], [13, 6], [13, 10], [11, 13]].map(([x, y]) => circ(x, y, 1, "#ffde00")).join("")
  };
  const CCY = { EUR: "EU", GBP: "GB", USD: "US", CHF: "CH", JPY: "JP", CAD: "CA", AUD: "AU", NZD: "NZ", INR: "IN", CNH: "CN", CNY: "CN", HKD: "HK" };
  const IDX = [[/^(DJI|US30|US500|SPX|NDX|US100|USTEC|US2000|NAS|SP500|WS30)/, "US"], [/^(GER|DE\d|DAX)/, "DE"], [/^(FTSE|UK100)/, "GB"],
    [/^(JP|NIKKEI|NK)/, "JP"], [/^(FRA|CAC|FR40)/, "FR"], [/^AUS/, "AU"], [/^(HK|HSI)/, "HK"], [/^(STX|EU50|EUSTX|SX5)/, "EU"], [/^(CN|CHINA)/, "CN"]];
  const COINS = {
    BTC: ["#f7931a", `<path d="M9 7v10M9 7h4a2.2 2.2 0 0 1 0 4.4H9m0 0h4.6a2.3 2.3 0 0 1 0 4.6H9M10.6 5.2v1.8M13 5.2v1.8M10.6 17v1.8M13 17v1.8" stroke="#fff" stroke-width="1.5" fill="none" stroke-linecap="round"/>`],
    ETH: ["#627eea", `<polygon points="12,4.5 17.2,12.2 12,15.2 6.8,12.2" fill="#fff" opacity=".95"/><polygon points="12,16.3 17.2,13.3 12,19.8 6.8,13.3" fill="#fff" opacity=".7"/>`],
    SOL: ["#15161c", `<path d="M7 8h11l-2 2.2H5zM7 13.9h11l-2 2.2H5zM5 11h11l2 2.2H7z" fill="#14f195"/>`],
    XRP: ["#23292f", `<path d="M7 7.5l3.3 3.2a2.4 2.4 0 0 0 3.4 0L17 7.5M7 16.5l3.3-3.2a2.4 2.4 0 0 1 3.4 0L17 16.5" stroke="#fff" stroke-width="1.6" fill="none" stroke-linecap="round"/>`],
    LTC: ["#345d9d", `<path d="M10.5 6l-2 9.5 8-.5M7.5 12.2l7-2" stroke="#fff" stroke-width="1.7" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`],
    ADA: ["#0033ad", circ(12, 12, 1.4, "#fff") + [0, 1, 2, 3, 4, 5].map(i => circ(12 + 5.4 * Math.sin(i * Math.PI / 3), 12 - 5.4 * Math.cos(i * Math.PI / 3), .9, "#fff")).join("")],
    DOGE: ["#c2a633", `<path d="M8.5 7h3a5 5 0 0 1 0 10h-3zM7 12h7.5" stroke="#fff" stroke-width="1.6" fill="none" stroke-linecap="round"/>`],
    BNB: ["#f3ba2f", [[12, 12], [12, 6.8], [7, 12], [17, 12], [12, 17.2]].map(([x, y]) => `<path d="M${x} ${y - 2}l2 2-2 2-2-2z" fill="#1c1c1c"/>`).join("")],
    DOT: ["#e6007a", circ(12, 12, 2.2, "#fff") + [0, 1, 2, 3, 4, 5].map(i => circ(12 + 6.2 * Math.sin(i * Math.PI / 3), 12 - 6.2 * Math.cos(i * Math.PI / 3), 1.3, "#fff")).join("")]
  };
  const hue = s => { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) % 360; return h; };
  const redondo = (fondo, dentro) => `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="12" fill="${fondo}"/>${dentro}</svg>`;
  const chapa = txt => {
    const t = txt.slice(0, 3).toUpperCase();
    return redondo(`hsl(${hue(txt)} 32% 30%)`, `<text x="12" y="15.3" text-anchor="middle" font-size="${t.length > 2 ? 8 : 10}" font-weight="700" fill="#e8edf6" font-family="Inter,Segoe UI,sans-serif">${t}</text>`);
  };
  const bandera = pais => FLAGS[pais]
    ? `<svg viewBox="0 0 30 20" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${FLAGS[pais]()}</svg>` : null;
  const metal = s => /XAG|SILVER/.test(s)
    ? redondo("#c4ccd8", `<path d="M5 16.5l2-5h10l2 5zM8.6 11.5l1.4-4h4l1.4 4" fill="#5d6776"/>`)
    : /XPT|XPD|PLAT|PALL/.test(s) ? redondo("#9db3c8", `<path d="M5 16.5l2-5h10l2 5zM8.6 11.5l1.4-4h4l1.4 4" fill="#44566a"/>`)
    : redondo("#f2c14e", `<path d="M5 16.5l2-5h10l2 5zM8.6 11.5l1.4-4h4l1.4 4" fill="#7a5600"/>`);
  const energia = s => /GAS|NG/.test(s)
    ? redondo("#18283a", `<path d="M12 4.5c.8 3 4.2 4.600 4.200 8.600a4.200 4.200 0 0 1-8.400 0c0-2 .9-3.200 2-4.200 0 1.400.5 2.200 1.100 2.200 0-2.100-.1-4.200 1.100-6.600z" fill="#3da5ff"/>`)
    : redondo("#26201c", `<path d="M12 4c3 4.200 5 6.700 5 9.400a5 5 0 0 1-10 0C7 10.700 9 8.200 12 4z" fill="#f08c2e"/><path d="M9.500 14a2.500 2.500 0 0 0 2 2.600" stroke="#fff" stroke-width="1.100" fill="none" stroke-linecap="round" opacity=".7"/>`);

  function html(simbolo) {
    const sim = String(simbolo.sim || simbolo).toUpperCase(), g = simbolo.grupo || "";
    const base = sim.replace(/(USDT|USD|EUR)$/, "");
    if (g === "Cripto" || COINS[base] && /USD/.test(sim)) {
      const c = COINS[base];
      return `<span class="ico">${c ? redondo(c[0], c[1]) : chapa(base || sim)}</span>`;
    }
    if (g === "Metales" || /^(XAU|XAG|XPT|XPD|GOLD|SILVER)/.test(sim)) return `<span class="ico">${metal(sim)}</span>`;
    if (g === "Energía" || /(OIL|NGAS|XTI|XBR|XNG|BRENT|WTI)/.test(sim)) return `<span class="ico">${energia(sim)}</span>`;
    if (g === "Índices") {
      const p = IDX.find(([re]) => re.test(sim));
      return `<span class="ico">${(p && bandera(p[1])) || chapa(sim)}</span>`;
    }
    if (/^[A-Z]{6}$/.test(sim) && (g === "Forex" || g === "")) {
      const a = bandera(CCY[sim.slice(0, 3)]) || chapa(sim.slice(0, 3)), b = bandera(CCY[sim.slice(3)]) || chapa(sim.slice(3));
      return `<span class="ico par"><span class="ico quote">${b}</span><span class="ico base">${a}</span></span>`;
    }
    return `<span class="ico">${chapa(sim)}</span>`;
  }
  const cache = new Map();
  V.icono = s => {
    const k = (s.sim || s) + "|" + (s.grupo || "");
    if (!cache.has(k)) cache.set(k, html(s));
    return cache.get(k);
  };
})();
