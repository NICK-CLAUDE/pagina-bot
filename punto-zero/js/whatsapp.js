// DEMO del contestador de WhatsApp: todo simulado en el navegador (la versión real usa WhatsApp Cloud API).
const $ = (s) => document.querySelector(s);
const esc = (t = '') => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const DIR = '12 de Octubre 815 (al lado de El Pollito Pío, puerta de la derecha), Puerto Deseado';
const hhmm = () => new Date().toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', hour12: false });
let ultimo = null; // último turno confirmado

function burbuja(quien, html, botones = []) {
  const b = document.createElement('div'); b.className = 'b ' + quien;
  b.innerHTML = `${html}${botones.length ? `<div class="btns">${botones.map(([id, t]) => `<button data-a="${id}">${t}</button>`).join('')}</div>` : ''}<time>${hhmm()}</time>`;
  b.querySelectorAll('[data-a]').forEach((x) => { x.onclick = () => { b.querySelectorAll('[data-a]').forEach((y) => { y.disabled = true; }); accion(x.dataset.a); }; });
  $('#chat').append(b); $('#chat').scrollTop = 1e6;
  return b;
}

// El negocio "escribe…" un momento y después manda el mensaje.
function bot(html, botones, demora = 900) {
  return new Promise((ok) => {
    $('#estado').textContent = 'escribiendo…';
    setTimeout(() => { $('#estado').textContent = 'en línea'; burbuja('el', html, botones); ok(); }, demora);
  });
}

const menu = () => bot('¡Hola! 👋 Bienvenido a Punto Zero 💈\n¿En qué te ayudo?', [['turno', '📅 Sacar turno'], ['ubi', '📍 Ubicación'], ['barbero', '💬 Hablar con el barbero']]);

function accion(a) {
  if (a === 'turno') { burbuja('yo', '📅 Sacar turno'); abrirHoja(); }
  if (a === 'ubi') { burbuja('yo', '📍 Ubicación'); bot(`📍 ${DIR}\n<a href="https://maps.google.com/?q=12+de+Octubre+815,+Puerto+Deseado" target="_blank">🗺️ Ver en el mapa</a>\n🕘 Lunes a sábados de 9 a 20 h.`); }
  if (a === 'barbero') { burbuja('yo', '💬 Hablar con el barbero'); bot('Listo, ahora te contesta él en persona.'); }
}

function abrirHoja() {
  $('#marco').src = 'index.html?wa=1&tel=2974123456'; // número de ejemplo: así llega ya cargado
  $('#hoja').hidden = false;
}
function cerrarHoja() { $('#hoja').hidden = true; }
$('#cerrar').onclick = cerrarHoja;

window.addEventListener('message', (e) => {
  if (!e.data || e.data.tipo !== 'turno') return;
  confirmado(e.data.turno, e.data.nombre);
  setTimeout(cerrarHoja, 1500);
});

function confirmado(t, nombre) {
  ultimo = t;
  const serv = t.servicios.map((s) => PZ.servicio(s).nombre).join(' + ');
  return bot(`✅ Pago recibido: ${PZ.pesos(t.total ?? PZ.total(t.servicios))}\nListo ${esc(nombre)}, tu turno quedó confirmado para el ${PZ.fechaLarga(t.inicio).toLowerCase()} a las ${PZ.hora(new Date(t.inicio))} 👍\n💈 ${esc(serv)}\n📍 ${DIR}\nTe escribo 1 h antes para recordarte.`,
    [['ubi', '📍 Cómo llegar'], ['barbero', '💬 Hablar con el barbero']], 1800);
}

$('#form').onsubmit = (e) => {
  e.preventDefault();
  const t = $('#texto').value.trim(); if (!t) return;
  $('#texto').value = ''; burbuja('yo', esc(t)); menu();
};

// ?demo=1 menú · ?demo=2 turno confirmado · ?demo=3 hoja de reserva abierta (para capturas).
PZ.listo.then(function demo() {
  const n = new URLSearchParams(location.search).get('demo'); if (!n) return;
  burbuja('yo', 'Hola, quiero un turno');
  const quitar = () => { document.querySelectorAll('.b').forEach((b) => b.querySelector('time').textContent = '10:32'); };
  if (n === '1') { menu().then(quitar); return; }
  if (n === '3') { menu().then(() => { quitar(); abrirHoja(); }); return; }
  const ini = PZ.sumarDias(PZ.dia0(), 1); ini.setHours(17, 30, 0, 0);
  burbuja('el', '¡Hola! 👋 Bienvenido a Punto Zero 💈\n¿En qué te ayudo?');
  burbuja('yo', '📅 Sacar turno');
  confirmado({ id: 'demo', servicios: ['fade', 'cejas'], inicio: ini.toISOString() }, 'Martín').then(quitar);
});
