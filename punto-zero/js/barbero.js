// Panel del barbero: Hoy, Clientes, Eventos y Horarios.
const $ = (s) => document.querySelector(s);
const esc = (t = '') => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const q = new URLSearchParams(location.search);
const WA = '<svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm5.3 14.2c-.2.6-1.3 1.2-1.8 1.2-.5.1-1 .2-3.3-.7-2.8-1.1-4.6-4-4.7-4.2-.1-.2-1.1-1.5-1.1-2.8 0-1.3.7-2 .9-2.3.3-.3.6-.3.8-.3h.6c.2 0 .4 0 .6.5l.9 2.1c.1.2.1.4 0 .5l-.4.6-.4.4c-.1.2-.3.3-.1.6.2.3.8 1.3 1.7 2.1 1.2 1 2.1 1.4 2.4 1.5.3.1.5.1.7-.1l1-1.2c.2-.3.4-.2.7-.1l2 1c.3.1.5.2.5.3.1.2.1.7-.1 1.3Z"/></svg>';
const st = { periodo: q.get('periodo') || 'mes', tab: q.get('tab') || 'hoy', dia: PZ.dia0(), ficha: q.get('ficha'), buscar: '', bloqueoDia: true };
const wa = (tel, texto = '') => `https://wa.me/549${tel.replace(/\D/g, '').replace(/^(54)?9?0?/, '')}${texto ? '?text=' + encodeURIComponent(texto) : ''}`;
const nombreServ = (ids) => ids.map((s) => PZ.servicio(s).nombre).join(' + ');
const mmdd = (s) => { const [m, d] = s.split('-').map(Number); return new Date(2000, m - 1, d).toLocaleDateString('es-AR', { day: 'numeric', month: 'long' }); };
const LINK_RESERVA = location.href.replace(/barbero\.html.*$/, '');

function toast(t) { $('#capa').innerHTML = `<div class="toast" role="status">${t}</div>`; setTimeout(() => { $('#capa').innerHTML = ''; }, 1800); }
function cabecera(extra = '') {
  return `<header class="cabecera"><img src="img/logo.png" alt="" width="58" height="58"><div class="marca">Punto Zero Barbershop<small>Panel del barbero</small></div>${extra}</header>`;
}

const TABS = [['hoy', '✂️', 'Turnos'], ['clientes', '👥', 'Clientes'], ['finanzas', '💰', 'Finanzas'], ['eventos', '🎁', 'Eventos'], ['horarios', '🕒', 'Horarios']];
function tabs() {
  const pronto = PZ.eventos(7).length;
  $('#tabs').hidden = false;
  $('#tabs').innerHTML = `<div class="dentro">${TABS.map(([id, ico, txt]) => `<button class="tab" data-t="${id}" ${st.tab === id ? 'aria-current="page"' : ''}>
    <span class="ico" aria-hidden="true">${ico}</span>${txt}${id === 'eventos' && pronto ? `<span class="globo">${pronto}</span>` : ''}</button>`).join('')}</div>`;
  $('#tabs').onclick = (e) => { const b = e.target.closest('.tab'); if (b) { st.tab = b.dataset.t; st.ficha = null; render(); window.scrollTo({ top: 0 }); } };
}

const vistas = {
  hoy() {
    const ts = PZ.turnosDelDia(st.dia); const now = ahora().getTime(); const esHoy = PZ.diasHasta(st.dia) === 0;
    const cobrado = ts.filter((t) => t.estado !== 'cancelado').reduce((s, t) => s + t.total, 0);
    const quedan = ts.filter((t) => t.estado === 'pagado' && new Date(t.fin) > now).length;
    const bloq = PZ.db.bloqueos.filter((b) => PZ.mismoDia(b.inicio, st.dia));
    const titulo = esHoy ? 'Hoy ' + st.dia.toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric' }) : PZ.diasHasta(st.dia) === 1 ? 'Mañana ' + st.dia.getDate() : st.dia.toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric' });
    const tarjeta = (t) => {
      const c = PZ.cliente(t.clienteId); const ini = new Date(t.inicio); const lim = ini.getTime() + PZ.TOLERANCIA_MIN * 60000;
      const pendiente = t.estado === 'pagado';
      const tarde = pendiente && now > lim; const enCurso = pendiente && !tarde && now >= ini.getTime() - 15 * 60000;
      const n = PZ.resumen(c.id).total;
      let estado = '<span class="estado">Pagado</span>';
      if (t.estado === 'vino') estado = '<span class="estado ok">✓ Vino</span>';
      if (t.estado === 'no_vino') estado = '<span class="estado mal">No vino, perdió el turno</span>';
      if (enCurso) estado = `<span class="estado ya">Le toca ahora, tolerancia hasta las ${PZ.hora(lim)}</span>`;
      if (tarde) estado = '<span class="estado mal">Pasaron 10 minutos: perdió el turno</span>';
      return `<article class="turno ${enCurso ? 'ahora' : ''} ${tarde ? 'tarde' : ''} ${pendiente ? '' : 'hecho'}">
        <div class="cuerpo"><div class="h">${PZ.hora(ini)}<small>${Math.round((new Date(t.fin) - ini) / 60000)} min</small></div>
        <div><div class="quien">${esc(c.nombre)} ${esc(c.apellido)}</div><div class="que">${esc(nombreServ(t.servicios))} · ${PZ.pesos(t.total)}</div>
        ${n ? `<div class="nota">Viene por ${n + 1}.ª vez${c.notas ? '. ' + esc(c.notas) : ''}</div>` : '<div class="nota">Cliente nuevo</div>'}${estado}</div></div>
        ${pendiente ? `<div class="botones"><button class="btn ok" data-m="vino" data-id="${t.id}">Vino</button><button class="btn sec" style="flex:1" data-m="no_vino" data-id="${t.id}">No vino</button>
        <a class="btn campana ${now >= ini.getTime() - 90 * 60000 ? 'ya' : ''}" href="${wa(c.tel, `¡Hola ${c.nombre}! 💈 Te recuerdo tu turno ${esHoy ? 'hoy' : 'el ' + ini.toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric' })} a las ${PZ.hora(ini)} en Punto Zero Barbershop, 12 de Octubre 815. ¡Te espero!`)}" target="_blank" rel="noopener" aria-label="Recordarle el turno a ${esc(c.nombre)}">🔔</a></div>` : ''}</article>`;
    };
    $('#app').innerHTML = cabecera() + `<div class="nav-dia"><button class="redondo" id="ant" aria-label="Día anterior">‹</button><h1>${titulo}</h1><button class="redondo" id="sig" aria-label="Día siguiente">›</button></div>
      <div class="cifras"><div class="cifra"><b>${ts.length}</b><span>turnos</span></div><div class="cifra"><b>${quedan}</b><span>por atender</span></div><div class="cifra"><b>$${(cobrado / 1000).toLocaleString('es-AR')} mil</b><span>cobrados</span></div></div>
      ${bloq.map((b) => `<div class="bloqueo" style="margin-top:12px"><div><b>Bloqueado de ${PZ.hora(b.inicio)} a ${PZ.hora(b.fin)}</b><span>${esc(b.motivo || 'Sin turnos')}</span></div></div>`).join('')}
      ${ts.length ? [...ts].sort((a, b) => (a.estado !== 'pagado') - (b.estado !== 'pagado')).map(tarjeta).join('') : `<p class="vacio" style="margin-top:14px">${PZ.abierto(st.dia) ? 'No hay turnos este día.' : 'Este día la barbería está cerrada.'}</p>`}`;
    $('#ant').onclick = () => { st.dia = PZ.sumarDias(st.dia, -1); render(); };
    $('#sig').onclick = () => { st.dia = PZ.sumarDias(st.dia, 1); render(); };
    $('#app').onclick = (e) => {
      const b = e.target.closest('[data-m]'); if (!b) return;
      if (b.dataset.m === 'no_vino' && !confirm('¿Marcar que no vino? Pierde el turno y lo que pagó.')) return;
      PZ.marcar(b.dataset.id, b.dataset.m); toast(b.dataset.m === 'vino' ? '✓ Anotado' : 'Anotado: no vino'); render();
    };
  },

  clientes() {
    if (st.ficha) return ficha(PZ.cliente(st.ficha));
    const lista = PZ.db.clientes.map((c) => ({ c, r: PZ.resumen(c.id) }))
      .filter(({ c }) => !st.buscar || `${c.nombre} ${c.apellido} ${c.tel}`.toLowerCase().includes(st.buscar.toLowerCase()))
      .sort((a, b) => (b.r.ultimo || 0) - (a.r.ultimo || 0));
    const tot = PZ.totales();
    $('#app').innerHTML = cabecera() + `<h1>Clientes</h1><p class="sub">${tot.nuevosMes ? `${tot.nuevosMes} ${tot.nuevosMes === 1 ? 'cliente nuevo' : 'clientes nuevos'} este mes. ` : ''}Tocá uno para ver su ficha.</p>
      <div class="cifras" style="padding-top:0"><div class="cifra"><b>${tot.clientes}</b><span>clientes</span></div><div class="cifra"><b>${tot.mes}</b><span>cortes del mes</span></div><div class="cifra"><b>${tot.anio}</b><span>cortes del año</span></div></div>
      <div class="buscar"><input id="buscar" type="search" placeholder="Buscar por nombre o teléfono…" value="${esc(st.buscar)}" aria-label="Buscar cliente"></div>
      <div id="lista">${lista.map(({ c, r }) => `<button class="persona" data-c="${c.id}"><span class="inicial">${esc(c.nombre[0])}</span>
        <div><b>${esc(c.nombre)} ${esc(c.apellido)}</b><span>${esc(c.tel)} · ${esc(r.habitual)}</span></div>
        <div class="n">${r.anio}<small>este año</small></div></button>`).join('') || '<p class="vacio">No hay clientes con ese nombre.</p>'}</div>`;
    $('#buscar').oninput = (e) => { st.buscar = e.target.value; const pos = e.target.selectionStart; render(); $('#buscar').focus(); $('#buscar').setSelectionRange(pos, pos); };
    $('#lista').onclick = (e) => { const b = e.target.closest('.persona'); if (b) { st.ficha = b.dataset.c; render(); window.scrollTo({ top: 0 }); } };
  },

  eventos() {
    const ev = PZ.eventos(30);
    const msg = (e) => e.tipo === 'Cumpleaños'
      ? `¡Hola ${e.cliente.nombre}! Se viene tu cumpleaños 🎂 En Punto Zero Barbershop te regalamos el corte para que llegues impecable. Reservá acá: ${LINK_RESERVA}`
      : `¡Hola ${e.cliente.nombre}! Se acerca tu casamiento 💍 En Punto Zero Barbershop te preparamos un servicio especial para ese día. Reservá acá: ${LINK_RESERVA}`;
    $('#app').innerHTML = cabecera() + `<h1>Eventos</h1><p class="sub">Cumpleaños y casamientos del próximo mes. Mandá el regalo 3 días antes.</p>
      ${ev.map((e) => `<article class="evento ${e.dias <= 7 ? 'pronto' : ''}"><div class="top"><span class="em" aria-hidden="true">${e.tipo === 'Cumpleaños' ? '🎂' : '💍'}</span>
        <div><b>${esc(e.cliente.nombre)} ${esc(e.cliente.apellido)}</b><span>${e.tipo}, ${e.fecha.toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'long' })}</span></div>
        <div class="cuando">${e.dias === 0 ? 'Hoy' : e.dias}<small>${e.dias === 0 ? '' : e.dias === 1 ? 'día' : 'días'}</small></div></div>
        ${e.dias <= 3 ? `<p class="tip">Es el momento: ${e.tipo === 'Cumpleaños' ? 'corte de regalo' : 'servicio especial'} antes del ${e.fecha.getDate()}.</p>` : ''}
        <a class="btn wsp" href="${wa(e.cliente.tel, msg(e))}" target="_blank" rel="noopener">${WA} ${e.tipo === 'Cumpleaños' ? 'Mandar el regalo' : 'Ofrecer el servicio'}</a></article>`).join('') || '<p class="vacio">No hay cumpleaños ni casamientos en los próximos 30 días.</p>'}`;
  },

  finanzas() {
    const hoy = ahora(); const y = hoy.getFullYear(); const m = hoy.getMonth();
    const PER = { mes: ['Este mes', new Date(y, m, 1), new Date(y, m + 1, 1)], pasado: ['Mes pasado', new Date(y, m - 1, 1), new Date(y, m, 1)], anio: ['Este año', new Date(y, 0, 1), new Date(y + 1, 0, 1)] };
    const [, desde, hasta] = PER[st.periodo]; const f = PZ.finanzas(desde, hasta);
    const meses = PZ.ingresosPorMes(12); const max = Math.max(...meses.map((x) => x.ingresos), 1);
    const nomMes = (d, largo) => d.toLocaleDateString('es-AR', { month: largo ? 'long' : 'short' }).replace('.', '');
    const may = (t) => t[0].toUpperCase() + t.slice(1);
    // Gráfico de barras: una serie, un color; el mes actual más oscuro. Tocar o pasar por una barra muestra el valor.
    const W = 350, Hc = 170, base = 140, IZQ = 58, ancho = (W - IZQ) / 12; // IZQ: columna de los montos, fuera de las barras
    const tope = Math.ceil(max / 500000) * 500000;
    const barras = meses.map((x, i) => {
      const h = Math.max(2, (x.ingresos / tope) * (base - 10)); const bx = IZQ + i * ancho + 3; const bw = ancho - 6; const by = base - h;
      return `<g class="barra" data-i="${i}" tabindex="0" role="img" aria-label="${nomMes(x.mes, true)}: ${PZ.pesos(x.ingresos)}">
        <rect x="${IZQ + i * ancho}" y="0" width="${ancho}" height="${Hc}" fill="transparent"/>
        <path d="M${bx},${base} V${by + 4} Q${bx},${by} ${bx + 4},${by} H${bx + bw - 4} Q${bx + bw},${by} ${bx + bw},${by + 4} V${base} Z" fill="${i === 11 ? '#2E5AA8' : '#A9BDE3'}"/>
        <text x="${IZQ + i * ancho + ancho / 2}" y="${base + 18}" text-anchor="middle" class="eje">${nomMes(x.mes).slice(0, 3)}</text></g>`;
    }).join('');
    const corto = (v) => (v >= 1e6 ? `$${(v / 1e6).toLocaleString('es-AR')} M` : `$${Math.round(v / 1000)} mil`);
    const guia = [0, tope / 2, tope].map((v) => { const gy = base - (v / tope) * (base - 10); return `${v ? `<line x1="${IZQ}" x2="${W}" y1="${gy}" y2="${gy}" class="guia"/>` : ''}<text x="${IZQ - 8}" y="${gy + 4}" text-anchor="end" class="eje">${v ? corto(v) : '$0'}</text>`; }).join('');
    const maxServ = Math.max(...f.porServicio.map((x) => x.monto), 1);
    const hoyISO = new Date(hoy.getTime() - hoy.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
    $('#app').innerHTML = cabecera() + `<h1>Finanzas</h1><p class="sub">Lo que entró, lo que gastaste y lo que te quedó.</p>
      <div class="segmentado" role="tablist">${Object.entries(PER).map(([k, [t]]) => `<button role="tab" data-p="${k}" aria-selected="${st.periodo === k}">${t}</button>`).join('')}</div>
      <div class="ganancia"><span>Te quedó${st.periodo === 'anio' ? ' en el año' : ''}</span><b>${PZ.pesos(f.ganancia)}</b><small>${PZ.pesos(f.ingresos)} de ingresos menos ${PZ.pesos(f.totalGastos)} de gastos</small></div>
      <div class="cifras"><div class="cifra"><b>${f.cortes}</b><span>turnos hechos</span></div><div class="cifra"><b>${PZ.pesos(f.promedio)}</b><span>promedio por turno</span></div><div class="cifra"><b>${PZ.pesos(PZ.adelantado())}</b><span>ya cobrado de turnos que vienen</span></div></div>
      ${f.faltas ? `<p class="nota-fin">${f.faltas} ${f.faltas === 1 ? 'cliente no vino' : 'clientes no vinieron'}: te quedaste con ${PZ.pesos(f.faltasPlata)} (ya está en los ingresos).</p>` : ''}
      <h2>Ingresos por mes</h2>
      <div class="grafico"><p class="lectura" id="lectura" aria-live="polite">${may(nomMes(meses[11].mes, true))}: <b>${PZ.pesos(meses[11].ingresos)}</b></p>
        <svg viewBox="0 -6 ${W} ${Hc + 6}" width="100%" id="barras">${guia}<line x1="${IZQ}" x2="${W}" y1="${base}" y2="${base}" class="base"/>${barras}</svg>
        <details><summary>Ver como tabla</summary><div class="datos">${meses.map((x) => `<div><span>${may(nomMes(x.mes, true))} ${x.mes.getFullYear()}</span><b>${PZ.pesos(x.ingresos)}</b></div>`).join('')}</div></details></div>
      <h2>Qué te deja más plata</h2>
      <div class="por-servicio">${f.porServicio.map((x) => `<div><span>${esc(x.servicio.nombre)}</span><b>${PZ.pesos(x.monto)}</b><i style="width:${(x.monto / maxServ) * 100}%"></i></div>`).join('') || '<p class="vacio">Todavía no hay turnos en este período.</p>'}</div>
      <h2>Gastos</h2>
      <div class="campo"><label for="gc">Concepto</label><input id="gc" placeholder="Ej.: productos, alquiler, luz…" autocomplete="off"></div>
      <div class="fila"><div class="campo" style="padding-right:6px"><label for="gm">Monto</label><input id="gm" type="number" inputmode="numeric" min="0" step="1000" placeholder="$"></div>
        <div class="campo" style="padding-left:6px"><label for="gf">Fecha</label><input id="gf" type="date" value="${hoyISO}"></div></div>
      <div style="padding:0 20px 14px"><button class="btn" id="gagregar" style="width:100%">Agregar gasto</button></div>
      <div id="glista">${f.gastos.map((g) => `<div class="bloqueo gasto"><div><b>${esc(g.concepto)}</b><span>${new Date(g.fecha + 'T12:00').toLocaleDateString('es-AR', { day: 'numeric', month: 'long' })}</span></div><strong>${PZ.pesos(g.monto)}</strong><button class="btn sec chico" data-g="${g.id}" aria-label="Quitar gasto ${esc(g.concepto)}">Quitar</button></div>`).join('') || '<p class="vacio">No cargaste gastos en este período.</p>'}</div>`;
    document.querySelector('.segmentado').onclick = (e) => { const b = e.target.closest('[data-p]'); if (b) { st.periodo = b.dataset.p; render(); } };
    const leer = (e) => {
      const g = e.target.closest('.barra'); if (!g) return; const x = meses[+g.dataset.i];
      $('#lectura').innerHTML = `${may(nomMes(x.mes, true))} ${x.mes.getFullYear()}: <b>${PZ.pesos(x.ingresos)}</b>`;
      document.querySelectorAll('.barra').forEach((b) => b.classList.toggle('activa', b === g));
    };
    ['pointerover', 'click', 'focusin'].forEach((ev) => $('#barras').addEventListener(ev, leer));
    $('#gagregar').onclick = () => {
      const c = $('#gc').value.trim(); const mto = Math.round(+$('#gm').value || 0); const fe = $('#gf').value;
      if (!c || mto <= 0 || !fe) return toast('Completá concepto, monto y fecha');
      PZ.agregarGasto(fe, c, mto); toast('✓ Gasto agregado'); render();
    };
    $('#glista').onclick = (e) => { const b = e.target.closest('[data-g]'); if (b && confirm('¿Quitar este gasto?')) { PZ.borrarGasto(b.dataset.g); toast('Gasto quitado'); render(); } };
  },

  horarios() {
    const horas = []; for (let h = 8; h <= 22; h++) for (const m of ['00', '30']) horas.push(`${String(h).padStart(2, '0')}:${m}`);
    const sel = (id, v) => `<select id="${id}">${horas.map((h) => `<option ${h === v ? 'selected' : ''}>${h}</option>`).join('')}</select>`;
    const selH = (id, v) => `<select id="${id}" aria-label="Hora">${[...new Set([...horas, v])].sort().map((h) => `<option ${h === v ? 'selected' : ''}>${h}</option>`).join('')}</select>`;
    const hoyISO = new Date(ahora().getTime() - ahora().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
    const DIAS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
    $('#app').innerHTML = cabecera() + `<h1>Horarios</h1><p class="sub">Bloqueá un día o unas horas, y abajo cambiá tus días de trabajo y los precios.</p>
      <div class="campo"><label for="bdia">Día</label><input id="bdia" type="date" min="${hoyISO}" value="${hoyISO}"></div>
      <div class="dos"><button class="opcion" id="todo" aria-pressed="${st.bloqueoDia}"><b>Todo el día</b></button><button class="opcion" id="horas" aria-pressed="${!st.bloqueoDia}"><b>Unas horas</b></button></div>
      ${st.bloqueoDia ? '' : `<div class="fila"><div class="campo" style="padding-right:6px"><label for="desde">Desde</label>${sel('desde', '15:00')}</div><div class="campo" style="padding-left:6px"><label for="hasta">Hasta</label>${sel('hasta', '17:00')}</div></div>`}
      <div class="campo"><label for="motivo">Motivo <small>(solo lo ves vos)</small></label><input id="motivo" placeholder="Ej.: turno médico"></div>
      <div style="padding:0 20px"><button class="btn rojo" id="bloquear" style="width:100%">Bloquear</button></div>
      <h2>Bloqueos que vienen</h2>
      <div id="bloqs">${PZ.bloqueosFuturos().map((b) => {
        const todo = new Date(b.fin) - new Date(b.inicio) >= 86400000 - 60000;
        return `<div class="bloqueo"><div><b>${PZ.fechaLarga(b.inicio)}</b><span>${todo ? 'Todo el día' : `De ${PZ.hora(b.inicio)} a ${PZ.hora(b.fin)}`}${b.motivo ? '. ' + esc(b.motivo) : ''}</span></div><button class="btn sec chico" data-b="${b.id}">Quitar</button></div>`;
      }).join('') || '<p class="vacio">No hay nada bloqueado.</p>'}</div>
      <h2>Precios</h2>
      ${PZ.db.servicios.map((s) => `<div class="precio-fila"><label for="p-${s.id}">${esc(s.nombre)}</label><input id="p-${s.id}" data-s="${s.id}" type="number" inputmode="numeric" min="0" step="500" value="${s.precio}"></div>`).join('')}
      <div style="padding:6px 20px 0"><button class="btn" id="precios" style="width:100%">Guardar precios</button></div>
      <h2>Días de trabajo</h2><p class="sub">Tocá un día para abrirlo o cerrarlo y elegí el horario de mañana y de tarde.</p>
      <div id="semana">${[2, 3, 4, 5, 6, 0, 1].map((d) => {
        const fr = PZ.db.horario[d] || []; const m = fr[0] || ['10:00', '13:00']; const t = fr[1] || ['15:00', '20:00'];
        const franja = (k, nombre, on, [a, b]) => `<div class="franja-dia"><label class="chk"><input type="checkbox" id="${k}-${d}" ${on ? 'checked' : ''}> ${nombre}</label>
          <span class="rango">${selH(`${k}1-${d}`, a)}<span>a</span>${selH(`${k}2-${d}`, b)}</span></div>`;
        return `<div class="dia-trabajo ${fr.length ? '' : 'cerrado'}" data-d="${d}"><label class="dia-cab"><b>${DIAS[d]}</b><span class="interruptor"><input type="checkbox" id="ab-${d}" ${fr.length ? 'checked' : ''} aria-label="${DIAS[d]} abierto"><i></i></span><em>${fr.length ? 'Abierto' : 'Cerrado'}</em></label>
          <div class="franjas">${franja('m', 'Mañana', !!fr[0], m)}${franja('t', 'Tarde', !!fr[1], t)}</div></div>`;
      }).join('')}</div>
      <div style="padding:6px 20px 0"><button class="btn" id="guardar-horario" style="width:100%">Guardar horarios</button></div>`;
    $('#semana').onchange = (e) => {
      const caja = e.target.closest('.dia-trabajo'); if (!caja || !e.target.id.startsWith('ab-')) return;
      caja.classList.toggle('cerrado', !e.target.checked); caja.querySelector('em').textContent = e.target.checked ? 'Abierto' : 'Cerrado';
    };
    $('#guardar-horario').onclick = () => {
      const h = {}; const v = (id) => $('#' + id).value;
      for (let d = 0; d < 7; d++) {
        if (!$('#ab-' + d).checked) continue;
        const fr = [];
        for (const k of ['m', 't']) if ($(`#${k}-${d}`).checked) {
          if (v(`${k}2-${d}`) <= v(`${k}1-${d}`)) return toast(`${DIAS[d]}: el "hasta" tiene que ser después del "desde"`);
          fr.push([v(`${k}1-${d}`), v(`${k}2-${d}`)]);
        }
        if (fr.length === 2 && fr[1][0] < fr[0][1]) return toast(`${DIAS[d]}: la tarde tiene que empezar después de la mañana`);
        if (fr.length) h[d] = fr;
      }
      const fuera = PZ.fueraDeHorario(h);
      if (fuera.length && !confirm(`Hay ${fuera.length} turno(s) ya pagado(s) que quedan fuera del horario nuevo. Esos turnos se mantienen; avisales por WhatsApp si hace falta. ¿Guardar igual?`)) return;
      PZ.setHorario(h); toast('✓ Horarios guardados'); render();
    };
    $('#todo').onclick = () => { st.bloqueoDia = true; render(); };
    $('#horas').onclick = () => { st.bloqueoDia = false; render(); };
    $('#bloquear').onclick = () => {
      const d = $('#bdia').value; if (!d) return;
      const base = new Date(d + 'T00:00');
      const ini = st.bloqueoDia ? base : PZ.conHora(base, $('#desde').value); const fin = st.bloqueoDia ? PZ.sumarDias(base, 1) : PZ.conHora(base, $('#hasta').value);
      if (fin <= ini) return toast('El "hasta" tiene que ser después del "desde"');
      const choca = PZ.turnosDelDia(base).filter((t) => t.estado === 'pagado' && new Date(t.inicio) < fin && new Date(t.fin) > ini);
      if (choca.length && !confirm(`Ya hay ${choca.length} turno(s) pagado(s) en ese horario. Avisales por WhatsApp. ¿Bloquear igual?`)) return;
      PZ.bloquear(ini, fin, $('#motivo').value.trim()); toast('✓ Bloqueado'); render();
    };
    $('#bloqs').onclick = (e) => { const b = e.target.closest('[data-b]'); if (b && confirm("¿Quitar este bloqueo? Ese horario vuelve a estar disponible para turnos.")) { PZ.desbloquear(b.dataset.b); toast('Bloqueo quitado'); render(); } };
    $('#precios').onclick = () => { document.querySelectorAll('[data-s]').forEach((i) => PZ.setPrecio(i.dataset.s, Math.max(0, Math.round(+i.value || 0)))); toast('✓ Precios guardados'); };
  },
};

function ficha(c) {
  const r = PZ.resumen(c.id); const ts = PZ.turnosDe(c.id);
  $('#app').innerHTML = cabecera() + `<div class="volver"><button class="link" id="volver">‹ Todos los clientes</button></div>
    <div class="ficha-cab"><div class="inicial">${esc(c.nombre[0])}</div><h1>${esc(c.nombre)} ${esc(c.apellido)}</h1><span class="sub">${esc(c.tel)}</span>
      <div class="acciones"><a class="btn wsp" href="${wa(c.tel)}" target="_blank" rel="noopener">${WA} WhatsApp</a><a class="btn sec" style="flex:1" href="tel:${c.tel.replace(/\D/g, '')}">📞 Llamar</a></div></div>
    <div class="cifras"><div class="cifra"><b>${r.mes}</b><span>este mes</span></div><div class="cifra"><b>${r.anio}</b><span>este año</span></div><div class="cifra"><b>${r.total}</b><span>en total</span></div></div>
    <h2>Datos</h2>
    <div class="datos"><div><span>Corte habitual</span><b>${esc(r.habitual)}</b></div>
      <div><span>Último corte</span><b>${r.ultimo ? r.ultimo.toLocaleDateString('es-AR', { day: 'numeric', month: 'long' }) : 'Todavía no vino'}</b></div>
      <div><span>Próximo turno</span><b>${r.proximo ? PZ.fechaLarga(r.proximo.inicio) + ', ' + PZ.hora(r.proximo.inicio) : 'No tiene'}</b></div>
      <div><span>Faltó</span><b>${r.faltas ? r.faltas + (r.faltas === 1 ? ' vez' : ' veces') : 'Nunca'}</b></div>
      <div><span>Cliente desde</span><b>${new Date(c.alta).toLocaleDateString('es-AR', { month: 'long', year: 'numeric' })}</b></div></div>
    <h2>Fechas especiales</h2>
    <div class="fila"><div class="campo" style="padding-right:6px"><label for="fc">Cumpleaños</label><input id="fc" type="date" value="${c.cumple ? '2000-' + c.cumple : ''}"></div>
      <div class="campo" style="padding-left:6px"><label for="fm">Casamiento</label><input id="fm" type="date" value="${c.casamiento || ''}"></div></div>
    <div class="campo"><label for="fn">Notas</label><textarea id="fn" placeholder="Ej.: le gusta el degradé bajo">${esc(c.notas || '')}</textarea></div>
    <div style="padding:0 20px"><button class="btn" id="guardar" style="width:100%">Guardar</button></div>
    <h2>Historial</h2>
    <div class="historial">${ts.slice(0, 30).map((t) => `<div><span>${new Date(t.inicio).toLocaleDateString('es-AR', { day: 'numeric', month: 'short', year: '2-digit' })}<br><small>${esc(nombreServ(t.servicios))}</small></span>
      <span class="${t.estado === 'no_vino' ? 'mal' : ''}">${t.estado === 'no_vino' ? 'No vino' : t.estado === 'pagado' ? 'Reservado' : PZ.pesos(t.total)}</span></div>`).join('') || '<p class="vacio">Sin turnos todavía.</p>'}</div>`;
  $('#volver').onclick = () => { st.ficha = null; render(); };
  $('#guardar').onclick = () => { PZ.editarCliente(c.id, { cumple: $('#fc').value ? $('#fc').value.slice(5) : null, casamiento: $('#fm').value || null, notas: $('#fn').value.trim() }); toast('✓ Guardado'); };
  document.title = `${c.nombre} ${c.apellido} · Punto Zero Barbershop`;
}

function render() { tabs(); vistas[st.tab](); if (!st.ficha) document.title = 'Punto Zero Barbershop · Panel'; }

// Entrada con clave. MODO DEMO: la clave es 1234 (en producción, usuario y contraseña de Supabase).
function entrar() {
  $('#app').innerHTML = `<div class="pin"><img src="img/logo.png" alt="Punto Zero Barbershop"><h1 style="margin:0">Panel del barbero</h1>
    <form id="f"><label for="clave" class="sub" style="display:block;margin:10px 0 0">Ingresá tu clave</label><input id="clave" type="password" inputmode="numeric" autocomplete="current-password" maxlength="8">
    <button class="btn">Entrar</button><p class="sub" style="margin-top:12px">Clave de prueba: 1234</p></form></div>`;
  $('#f').onsubmit = (e) => { e.preventDefault(); if ($('#clave').value === '1234') { sessionStorage.setItem('pz-adm', '1'); render(); } else { toast('Clave incorrecta'); $('#clave').value = ''; } };
  $('#clave').focus();
}
const logueado = () => q.has('demo') || sessionStorage.getItem('pz-adm');
function aviso(t) {
  const c = PZ.cliente(t.clienteId); const f = new Date(t.inicio);
  const d = document.createElement('div'); d.setAttribute('role', 'alert');
  d.style.cssText = 'position:fixed;top:0;left:0;right:0;z-index:99;background:#111;color:#fff;padding:14px 16px;display:flex;gap:12px;align-items:center;justify-content:space-between;font-weight:600';
  d.innerHTML = `<span>💈 Nuevo turno: ${esc(c ? c.nombre + ' ' + c.apellido : 'cliente')} · ${f.toLocaleDateString('es-AR', { weekday: 'short', day: 'numeric', month: 'numeric' })} ${PZ.hora(f)}</span><button style="background:#fff;color:#111;border:0;border-radius:8px;padding:8px 12px;font-weight:700">Cerrar</button>`;
  d.querySelector('button').onclick = () => d.remove(); document.body.append(d);
  if (navigator.vibrate) navigator.vibrate([200, 100, 200]);
  try { const a = new (window.AudioContext || window.webkitAudioContext)(); const o = a.createOscillator(); const g = a.createGain(); o.connect(g); g.connect(a.destination); o.frequency.value = 880; g.gain.setValueAtTime(0.2, a.currentTime); g.gain.exponentialRampToValueAtTime(0.001, a.currentTime + 0.5); o.start(); o.stop(a.currentTime + 0.5); } catch {}
}
// Cada 15 s baja lo de la nube; si apareció un turno pagado nuevo, avisa. No re-renderiza si hay un campo con foco.
setInterval(async () => {
  if (!logueado() || document.hidden) return;
  const vistos = new Set(PZ.db.turnos.map((t) => t.id));
  let cambio; try { cambio = await PZ.refrescar(); } catch { return; }
  PZ.db.turnos.filter((t) => t.estado === 'pagado' && !vistos.has(t.id)).forEach(aviso);
  const a = document.activeElement;
  if (cambio && !(a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName))) render();
}, 15000);
PZ.listo.then(() => { if (logueado()) render(); else entrar(); });
