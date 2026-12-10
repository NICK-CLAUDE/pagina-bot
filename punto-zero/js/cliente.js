// Reserva del cliente: servicio → día y hora → datos → reglas y pago → confirmado.
const $ = (s) => document.querySelector(s);
const esc = (t = '') => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const cortes = () => PZ.db.servicios.filter((s) => s.tipo === 'corte');
const extras = () => PZ.db.servicios.filter((s) => s.tipo === 'extra');

// Datos del barbero y fotos. Las fotos son de ejemplo (Pexels, uso libre): reemplazar los archivos de img/ por las reales.
const BARBERO = { nombre: 'Punto Zero', rol: 'Barbero profesional', whatsapp: '' }; // whatsapp: '549...' muestra "Ayuda por WhatsApp"
const FOTOS = { clasico: 'Tijera y máquina', fade: 'Degradé a máquina', barba: 'Barba con tijera', solobarba: 'Perfilado a navaja', diseno: 'Diseños y líneas' };
const FLECHA = '<span class="flecha" aria-hidden="true">→</span>';
const chip = (dato) => `<div class="chip"><img src="img/barbero-cara.webp" alt=""><div><small>${dato}</small><b>${esc(BARBERO.nombre)}</b></div></div>`;

const st = { paso: 0, corte: null, extras: [], dia: null, hora: null, datos: { nombre: '', apellido: '', tel: '', cumple: '', casamiento: '' }, acepto: false, turno: null };
// Datos que ya se saben: el teléfono llega en el link (?tel=) y lo demás queda guardado en el celu del cliente.
const TEL_LINK = (new URLSearchParams(location.search).get('tel') || '').replace(/[^\d+]/g, '');
try { Object.assign(st.datos, JSON.parse(localStorage.getItem('pz_yo')) || {}); } catch { /* sin datos guardados */ }
if (TEL_LINK) {
  if (st.datos.tel && st.datos.tel.replace(/\D/g, '') !== TEL_LINK.replace(/\D/g, '')) Object.assign(st.datos, { nombre: '', apellido: '', cumple: '' });
  st.datos.tel = TEL_LINK;
}
const elegidos = () => (st.corte ? [st.corte, ...st.extras] : []);

function primerDiaAbierto() {
  for (let i = 0; i < 21; i++) { const d = PZ.sumarDias(PZ.dia0(), i); if (PZ.abierto(d) && PZ.libres(d, PZ.duracion(elegidos())).some((h) => h.libre)) return d; }
  return null;
}

function ir(paso) { st.paso = paso; render(); window.scrollTo({ top: 0 }); }

function pie(boton, habilitado, accion, conTotal = true) {
  const tot = elegidos().length ? PZ.pesos(PZ.total(elegidos())) : '—';
  $('#pie').innerHTML = `<div class="dentro">
    ${st.paso > 0 && st.paso < 5 ? '<button class="btn sec" id="atras" aria-label="Volver">‹</button>' : ''}
    <button class="btn" id="seguir" ${habilitado ? '' : 'disabled'}><span>${boton}${conTotal && elegidos().length ? ' · ' + tot : ''}</span>${FLECHA}</button></div>`;
  $('#seguir').onclick = accion;
  if ($('#atras')) $('#atras').onclick = () => ir(st.paso - 1);
}

const vistas = {
  0() {
    $('#vista').innerHTML = `<div class="portada">
      <div class="fondo-letras" aria-hidden="true">ZERO</div>
      <img class="barbero" src="img/barbero.webp" alt="Foto del barbero">
      <div class="vertical">${esc(BARBERO.nombre)}</div>
      <p class="rol">${esc(BARBERO.rol)}</p>
      <span class="ejemplo">Foto de ejemplo</span>
      <h1>Tu corte, sin esperas</h1></div>`;
    $('#pie').innerHTML = `<div class="dentro columna"><button class="btn" id="seguir"><span>Agendar turno</span>${FLECHA}</button>
      ${BARBERO.whatsapp ? `<a class="ayuda" href="https://wa.me/${BARBERO.whatsapp}">Ayuda por WhatsApp</a>` : ''}</div>`;
    $('#seguir').onclick = () => barrer('¡Vamos!', () => ir(1));
  },
  1() {
    const op = (s, check) => {
      const sel = check ? st.extras.includes(s.id) : st.corte === s.id;
      return `<button class="opcion ${check ? 'check' : ''}" data-id="${s.id}" aria-pressed="${sel}">
      <i class="marca-sel"></i><div><b>${esc(s.nombre)}</b><span>${esc(s.detalle)}</span></div><div class="precio">${PZ.pesos(s.precio)}<small>${s.min} min</small></div>
      ${sel && FOTOS[s.id] ? `<figure><img src="img/fotos/${s.id}.webp" alt=""><figcaption>${FOTOS[s.id]}</figcaption></figure>` : ''}</button>`;
    };
    $('#vista').innerHTML = `${chip('Tu barbero')}<h1>Elegí tu servicio</h1>
      <div class="lista" id="cortes">${cortes().map((s) => op(s, false)).join('')}</div>
      <h2>Extras</h2><div class="lista" id="extras">${extras().map((s) => op(s, true)).join('')}</div>`;
    $('#cortes').onclick = (e) => { const b = e.target.closest('.opcion'); if (b) { st.corte = b.dataset.id; st.hora = null; render(); } };
    $('#extras').onclick = (e) => {
      const b = e.target.closest('.opcion'); if (!b) return;
      const i = st.extras.indexOf(b.dataset.id); i < 0 ? st.extras.push(b.dataset.id) : st.extras.splice(i, 1); st.hora = null; render();
    };
    pie('Continuar', !!st.corte, () => { st.dia = st.dia || primerDiaAbierto(); ir(2); });
  },
  2() {
    const min = PZ.duracion(elegidos());
    const dias = Array.from({ length: 14 }, (_, i) => PZ.sumarDias(PZ.dia0(), i));
    const horas = st.dia ? PZ.libres(st.dia, min) : [];
    $('#vista').innerHTML = `${chip(elegidos().map((s) => esc(PZ.servicio(s).nombre)).join(' + ') + ' · ' + min + ' min')}<h1>¿Cuándo venís?</h1>
      <div class="dias" id="dias">${dias.map((d) => {
        const ok = PZ.abierto(d);
        return `<button class="dia" data-d="${d.toISOString()}" ${ok ? '' : 'disabled'} aria-pressed="${st.dia && PZ.mismoDia(d, st.dia)}">
          <small>${PZ.diasHasta(d) === 0 ? 'Hoy' : d.toLocaleDateString('es-AR', { weekday: 'short' }).replace('.', '')}</small><b>${d.getDate()}</b><small>${ok ? d.toLocaleDateString('es-AR', { month: 'short' }).replace('.', '') : 'cerrado'}</small></button>`;
      }).join('')}</div>
      <h2>Horarios ${st.dia ? 'del ' + PZ.fechaLarga(st.dia).split(',')[0] + ' ' + st.dia.getDate() : ''}</h2>
      ${horas.length ? `<div id="horas">${[['Mañana', (h) => h.inicio.getHours() < 14], ['Tarde', (h) => h.inicio.getHours() >= 14]].map(([nombre, f]) => {
        const hs = horas.filter(f); if (!hs.length) return '';
        return `<p class="franja">${nombre}</p><div class="horas">${hs.map((h) => `<button class="hora" data-h="${h.inicio.toISOString()}" aria-pressed="${st.hora === h.inicio.toISOString()}">${PZ.hora(h.inicio)}</button>`).join('')}</div>`;
      }).join('')}</div>`
        : '<p class="vacio">No quedan horarios libres este día. Probá con otro.</p>'}`;
    $('#dias').onclick = (e) => { const b = e.target.closest('.dia'); if (b && !b.disabled) { st.dia = new Date(b.dataset.d); st.hora = null; render(); } };
    if ($('#horas')) $('#horas').onclick = (e) => { const b = e.target.closest('.hora'); if (b && !b.disabled) { st.hora = b.dataset.h; render(); } };
    const sel = $('.dia[aria-pressed="true"]'); if (sel) sel.scrollIntoView({ inline: 'nearest', block: 'nearest' });
    pie('Continuar', !!st.hora, () => ir(3));
  },
  3() {
    const d = st.datos;
    const conocido = d.tel.replace(/\D/g, '').length >= 8 && PZ.clientePorTel(d.tel);
    $('#vista').innerHTML = `<h1>Tus datos</h1><p class="sub">${TEL_LINK ? 'Solo faltan estos datos.' : 'Para confirmarte el turno por WhatsApp.'}</p>
      ${conocido ? `<p class="aviso-ok">¡Hola de nuevo, ${esc(conocido.nombre)}! Ya tenemos tus datos.</p>` : ''}
      ${TEL_LINK ? `<p class="aviso-ok">✓ Tu WhatsApp: ${esc(d.tel)}</p>` : `<div class="campo"><label for="tel">Celular (WhatsApp)</label><input id="tel" type="tel" inputmode="tel" autocomplete="tel" placeholder="297 412-3456" value="${esc(d.tel)}"></div>`}
      <div class="campo"><label for="nombre">Nombre</label><input id="nombre" autocomplete="given-name" value="${esc(d.nombre)}"></div>
      <div class="campo"><label for="apellido">Apellido</label><input id="apellido" autocomplete="family-name" value="${esc(d.apellido)}"></div>
      <div class="campo"><label for="cumple">Fecha de cumpleaños <small>(hay regalo)</small></label><input id="cumple" type="date" value="${esc(d.cumple)}"></div>`;
    const valido = () => d.nombre.trim() && d.apellido.trim() && d.cumple && d.tel.replace(/\D/g, '').length >= 8;
    $('#vista').oninput = (e) => {
      d[e.target.id] = e.target.value;
      if (e.target.id === 'tel') {
        const c = d.tel.replace(/\D/g, '').length >= 8 && PZ.clientePorTel(d.tel);
        if (c && !d.nombre) { d.nombre = c.nombre; d.apellido = c.apellido; render(); $('#tel').focus(); return; }
      }
      $('#seguir').disabled = !valido();
    };
    pie('Continuar', valido(), () => ir(4));
  },
  4() {
    const ini = new Date(st.hora);
    const llegar = new Date(ini.getTime() - 5 * 60000); const limite = new Date(ini.getTime() + PZ.TOLERANCIA_MIN * 60000);
    $('#vista').innerHTML = `<h1>Revisá tu turno</h1><p class="sub">Se paga el 100 % ahora para reservar el horario.</p>
      <div class="ficha"><div class="arriba"><small>Tu barbero</small><b>${esc(BARBERO.nombre)}</b><img src="img/barbero.webp" alt=""><div class="reloj">${PZ.hora(ini)}<span>hs</span></div></div>
        <div class="linea"><span>Día</span><span>${PZ.fechaLarga(ini)}</span></div>
        ${elegidos().map((s) => `<div class="linea"><span>${esc(PZ.servicio(s).nombre)}</span><span>${PZ.pesos(PZ.servicio(s).precio)}</span></div>`).join('')}
        <div class="linea total"><span>Total</span><span>${PZ.pesos(PZ.total(elegidos()))}</span></div></div>
      <h2>Reglas del turno</h2>
      <div class="reglas"><ul>
        <li>Llegá <b>5 minutos antes</b> (a las ${PZ.hora(llegar)}).</li>
        <li>Si llegás <b>más de 10 minutos tarde</b> (después de las ${PZ.hora(limite)}), <b>perdés el turno y lo pagado</b>.</li>
        <li><b>No hay devolución</b> del dinero.</li></ul></div>
      <label class="acepto"><input type="checkbox" id="acepto" ${st.acepto ? 'checked' : ''}><span>Leí y acepto las reglas del turno.</span></label>`;
    $('#acepto').onchange = (e) => { st.acepto = e.target.checked; $('#seguir').disabled = !st.acepto; };
    pie(`Pagar ${PZ.pesos(PZ.total(elegidos()))}`, st.acepto, abrirPago, false);
  },
  5() {
    const t = st.turno; const ini = new Date(t.inicio);
    $('#vista').innerHTML = `<div class="centro"><div class="sello" aria-hidden="true">✓</div><h1>¡Listo, ${esc(st.datos.nombre.trim())}!</h1><p class="sub">Tu turno quedó reservado. Pagaste ${PZ.pesos(t.total)}.</p></div>
      <div class="mini"><img src="img/barbero-cara.webp" alt=""><div><b>${PZ.hora(ini)} hs</b><span>${PZ.fechaLarga(ini)}</span><span>${t.servicios.map((s) => esc(PZ.servicio(s).nombre)).join(' + ')}</span></div></div>
      <div class="recordatorio"><span class="ico" aria-hidden="true"><svg width="34" height="34" viewBox="0 0 24 24" fill="#1E9E5A"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm5.3 14.2c-.2.6-1.3 1.2-1.8 1.2-.5.1-1 .2-3.3-.7-2.8-1.1-4.6-4-4.7-4.2-.1-.2-1.1-1.5-1.1-2.8 0-1.3.7-2 .9-2.3.3-.3.6-.3.8-.3h.6c.2 0 .4 0 .6.5l.9 2.1c.1.2.1.4 0 .5l-.4.6-.4.4c-.1.2-.3.3-.1.6.2.3.8 1.3 1.7 2.1 1.2 1 2.1 1.4 2.4 1.5.3.1.5.1.7-.1l1-1.2c.2-.3.4-.2.7-.1l2 1c.3.1.5.2.5.3.1.2.1.7-.1 1.3Z"/></svg></span><div>Te mandamos un <b>WhatsApp 1 hora antes</b> para recordarte. Llegá a las ${PZ.hora(new Date(ini.getTime() - 5 * 60000))}.</div></div>`;
    $('#pie').innerHTML = `<div class="dentro"><button class="btn sec" id="cal" style="flex:1">Agendar</button><button class="btn" id="otro">Listo</button></div>`;
    $('#cal').onclick = () => agendar(t);
    $('#otro').onclick = () => { Object.assign(st, { paso: 0, corte: null, extras: [], dia: null, hora: null, acepto: false, turno: null }); render(); };
  },
};

function abrirPago() {
  const tot = PZ.pesos(PZ.total(elegidos()));
  const metodo = (id, t, d) => `<button class="opcion" data-m="${id}" aria-pressed="false"><i class="marca-sel"></i><div><b>${t}</b><span>${d}</span></div><div></div></button>`;
  $('#capa').innerHTML = `<div class="velo" id="velo"><div class="hoja" role="dialog" aria-modal="true" aria-labelledby="tp">
    <span class="etiqueta-prueba">Modo prueba: no se cobra nada</span>
    <h3 id="tp">Pagar ${tot}</h3><p class="sub" style="margin:0">Elegí cómo pagar.</p>
    <div class="lista" id="metodos">${metodo('mp', 'Mercado Pago', 'Dinero en cuenta o tarjetas guardadas')}${metodo('credito', 'Tarjeta de crédito', 'Visa, Master, Naranja, Amex')}${metodo('debito', 'Tarjeta de débito', 'Cualquier banco')}</div>
    <button class="btn" id="pagar" style="width:100%" disabled>Pagar ${tot}</button>
    <div class="centro"><button class="link" id="cancelar">Cancelar</button></div></div></div>`;
  let elegido = null;
  $('#metodos').onclick = (e) => { const b = e.target.closest('.opcion'); if (!b) return; elegido = b.dataset.m; document.querySelectorAll('#metodos .opcion').forEach((x) => x.setAttribute('aria-pressed', x === b)); $('#pagar').disabled = false; };
  $('#cancelar').onclick = () => { $('#capa').innerHTML = ''; };
  $('#velo').onclick = (e) => { if (e.target.id === 'velo') $('#capa').innerHTML = ''; };
  $('#pagar').onclick = () => {
    $('#pagar').disabled = true; $('#pagar').textContent = 'Procesando…';
    setTimeout(() => confirmar(elegido), 900);
  };
  return elegido;
}

async function confirmar(metodo) {
  // Se baja lo último de la nube y se revisa otra vez que el horario siga libre (otro cliente pudo tomarlo mientras tanto).
  try { await PZ.refrescar(); } catch (e) { console.warn('No se pudo refrescar:', e.message); }
  const ok = PZ.libres(st.dia, PZ.duracion(elegidos())).find((h) => h.inicio.toISOString() === st.hora && h.libre);
  $('#capa').innerHTML = '';
  if (!ok) { alert('Ese horario se acaba de ocupar. Elegí otro, no se te cobró nada.'); st.hora = null; ir(2); return; }
  const d = st.datos;
  const c = PZ.guardarCliente({ nombre: d.nombre.trim(), apellido: d.apellido.trim(), tel: d.tel.trim(), cumple: d.cumple ? d.cumple.slice(5) : null, casamiento: d.casamiento || null });
  st.turno = PZ.crearTurno({ cliente: c, servicios: elegidos(), inicio: st.hora });
  st.turno.pago = metodo;
  localStorage.setItem('pz_yo', JSON.stringify({ tel: d.tel, nombre: d.nombre, apellido: d.apellido, cumple: d.cumple }));
  if (window.parent !== window) window.parent.postMessage({ tipo: 'turno', turno: st.turno, nombre: d.nombre.trim() }, '*');
  barrer('¡Turno reservado!', () => ir(5));
}

function agendar(t) {
  const f = (d) => new Date(d).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'BEGIN:VEVENT', `DTSTART:${f(t.inicio)}`, `DTEND:${f(t.fin)}`, 'SUMMARY:Turno en Punto Zero Barbería',
    'DESCRIPTION:Llegá 5 minutos antes. Con más de 10 minutos de demora se pierde el turno.', 'BEGIN:VALARM', 'TRIGGER:-PT1H', 'ACTION:DISPLAY', 'DESCRIPTION:Turno en Punto Zero', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' })); a.download = 'turno-punto-zero.ics'; a.click();
}

// Cortina naranja entre pantallas, como en una app.
function barrer(texto, luego) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return luego();
  const c = document.createElement('div'); c.className = 'cortina'; c.innerHTML = `<span>${texto}</span>`; document.body.append(c);
  setTimeout(luego, 550); setTimeout(() => c.remove(), 1300);
}

let pasoVisto = null;
function render() {
  // La animación de entrada solo al cambiar de pantalla, no en cada toque.
  $('#vista').classList.remove('entra');
  if (pasoVisto !== st.paso) { pasoVisto = st.paso; void $('#vista').offsetWidth; $('#vista').classList.add('entra'); }
  document.body.classList.toggle('en-portada', st.paso === 0);
  $('#pasos').hidden = st.paso < 1 || st.paso > 4;
  $('#paso-n').textContent = `Paso ${st.paso}/4`;
  document.querySelectorAll('#pasos i').forEach((x, i) => x.classList.toggle('on', i < st.paso));
  vistas[st.paso]();
  document.title = st.paso === 5 ? 'Turno reservado · Punto Zero' : 'Punto Zero · Reservá tu turno';
}

// ?demo=N deja la reserva armada en el paso N (para capturas y para mostrar la app).
PZ.listo.then(function demo() {
  const n = new URLSearchParams(location.search).get('demo'); if (!n || n === '0') return render();
  st.corte = 'fade'; st.extras = ['cejas'];
  if (n === '1') { st.extras = ['cejas']; return render(); }
  st.dia = primerDiaAbierto();
  const hs = PZ.libres(st.dia, PZ.duracion(elegidos())).filter((h) => h.libre);
  if (+n >= 3 || n === 'pago' || n === '2h') st.hora = (hs[2] || hs[0]).inicio.toISOString();
  if (+n >= 3 || n === 'pago') st.datos = { nombre: 'Martín', apellido: 'Gutiérrez', tel: '11 3456-7890', cumple: '1994-03-15', casamiento: '' };
  if (+n >= 4 || n === 'pago') st.acepto = true;
  st.paso = n === 'pago' ? 4 : n === '2h' ? 2 : Math.min(+n, 5);
  if (st.paso === 5) { const c = PZ.guardarCliente({ ...st.datos, cumple: '03-15' }); st.turno = PZ.crearTurno({ cliente: c, servicios: elegidos(), inicio: st.hora }); }
  render();
  if (n === 'pago') { abrirPago(); document.querySelector('#metodos .opcion').click(); }
});
