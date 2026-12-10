// ?reloj=HH:MM adelanta o atrasa la hora de la app (solo para demos y capturas). Toda la app usa ahora().
const RELOJ_OFF = (() => {
  const r = new URLSearchParams(location.search).get('reloj'); if (!r) return 0;
  const f = new Date(); const [h, m] = r.split(':').map(Number); f.setHours(h, m, 0, 0); return f - Date.now();
})();
const ahora = () => new Date(Date.now() + RELOJ_OFF);

// Datos de la barbería. MODO DEMO: se guardan en este navegador (localStorage).
// Para producción se reemplaza este archivo por llamadas a Supabase (ver supabase/esquema.sql); las funciones públicas quedan iguales.
const PZ = (() => {
  const KEY = 'pz-v2'; // cambiar la versión recarga los datos de ejemplo
  const TOLERANCIA_MIN = 10; // pasados 10 min del horario, pierde el turno
  const PASO_MIN = 15; // grilla base de horarios (además se ofrecen los horarios pegados a otros turnos)

  const SERVICIOS = [
    { id: 'clasico', tipo: 'corte', nombre: 'Corte clásico', detalle: 'Tijera y máquina', precio: 12000, min: 30 },
    { id: 'fade', tipo: 'corte', nombre: 'Degradé / fade', detalle: 'Desvanecido a navaja', precio: 14000, min: 45 },
    { id: 'barba', tipo: 'corte', nombre: 'Corte + barba', detalle: 'Perfilado con toalla caliente', precio: 18000, min: 50 },
    { id: 'solobarba', tipo: 'corte', nombre: 'Solo barba', detalle: 'Perfilado y navaja', precio: 8000, min: 20 },
    { id: 'cejas', tipo: 'extra', nombre: 'Cejas', detalle: 'Perfilado', precio: 1000, min: 10 },
    { id: 'diseno', tipo: 'extra', nombre: 'Diseños', detalle: 'Líneas y dibujos a navaja', precio: 3000, min: 15 },
    { id: 'color', tipo: 'extra', nombre: 'Color', detalle: 'Tintura o decoloración', precio: 25000, min: 60 },
    { id: 'skin', tipo: 'extra', nombre: 'Limpieza facial', detalle: 'Skincare con mascarilla', precio: 15000, min: 30 },
  ];
  // 0 = domingo. Horario de ejemplo: martes a sábado, 10 a 13 y 15 a 20.
  const HORARIO = { 2: [['10:00', '13:00'], ['15:00', '20:00']], 3: [['10:00', '13:00'], ['15:00', '20:00']], 4: [['10:00', '13:00'], ['15:00', '20:00']], 5: [['10:00', '13:00'], ['15:00', '20:00']], 6: [['10:00', '14:00'], ['15:00', '20:00']] };

  let db = null;
  // ---- nube (Supabase REST, tabla pz_datos). Sin config.js o con ?demo, todo sigue en localStorage. ----
  const NUBE = typeof PZ_NUBE !== 'undefined' && PZ_NUBE && typeof fetch === 'function' && !new URLSearchParams(location.search).has('demo') ? PZ_NUBE : null;
  const COLS = ['clientes', 'turnos', 'bloqueos', 'gastos'];
  const H = () => ({ apikey: NUBE.clave, 'Content-Type': 'application/json' });
  const URL_T = () => NUBE.url + '/rest/v1/pz_datos';
  const aFilas = (d) => [
    ...['servicios', 'horario', 'barberia'].map((k) => ({ coleccion: 'config', id: k, datos: d[k] })),
    ...COLS.flatMap((c) => (d[c] || []).map((e) => ({ coleccion: c, id: String(e.id), datos: e }))),
  ];
  const deFilas = (rows) => {
    const d = { servicios: null, horario: {}, barberia: {}, clientes: [], turnos: [], bloqueos: [], gastos: [] };
    for (const r of rows) { if (r.coleccion === 'config') d[r.id] = r.datos; else if (d[r.coleccion]) d[r.coleccion].push(r.datos); }
    return d;
  };
  const claves = (d) => new Map(aFilas(d).map((f) => [f.coleccion + '/' + f.id, { f, j: JSON.stringify(f.datos) }]));
  let foto = new Map(); // última foto sincronizada con la nube (clave -> {f, j})
  let base = false, enCurso = null, pendiente = false;
  const ok = async (r) => { if (!r.ok) throw new Error('nube ' + r.status + ' ' + (await r.text())); return r; };
  async function bajar() {
    const rows = [];
    for (let o = 0; ; o += 1000) {
      const r = await ok(await fetch(URL_T() + '?select=coleccion,id,datos&order=coleccion,id', { headers: { ...H(), 'Range-Unit': 'items', Range: o + '-' + (o + 999) } }));
      const p = await r.json(); rows.push(...p); if (p.length < 1000) break;
    }
    return rows;
  }
  async function subir(filas) {
    const t = new Date().toISOString();
    for (let i = 0; i < filas.length; i += 200) {
      await ok(await fetch(URL_T() + '?on_conflict=coleccion,id', { method: 'POST', headers: { ...H(), Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify(filas.slice(i, i + 200).map((f) => ({ ...f, actualizado: t }))) }));
    }
  }
  // Manda a la nube solo lo nuevo, cambiado o borrado desde la última foto. Una sola a la vez; si falla, reintenta en el próximo guardar.
  async function sincronizar() {
    if (!NUBE || !base) return;
    if (enCurso) { pendiente = true; return enCurso; }
    enCurso = (async () => {
      do {
        pendiente = false;
        try {
          const act = claves(db); const subs = []; const dels = [];
          for (const [k, v] of act) { const a = foto.get(k); if (!a || a.j !== v.j) subs.push(v.f); }
          for (const [k, v] of foto) if (!act.has(k)) dels.push(v.f);
          await subir(subs);
          for (const f of dels) await ok(await fetch(URL_T() + '?coleccion=eq.' + encodeURIComponent(f.coleccion) + '&id=eq.' + encodeURIComponent(f.id), { method: 'DELETE', headers: H() }));
          foto = act;
        } catch (e) { console.warn('Sin nube, se reintenta:', e.message); pendiente = false; }
      } while (pendiente);
      enCurso = null;
    })();
    return enCurso;
  }
  // Baja todo de la nube y reemplaza db. Primero manda lo pendiente; si no pudo, no pisa lo local. Resuelve true si algo cambió.
  async function refrescar() {
    if (!NUBE) return false;
    await sincronizar();
    if (enCurso || pendiente) await enCurso;
    if (base && [...claves(db)].some(([k, v]) => !foto.has(k) || foto.get(k).j !== v.j)) return false;
    const rows = await bajar();
    if (!rows.length) { if (!base) { db = semilla(); localStorage.setItem(KEY, JSON.stringify(db)); await subir(aFilas(db)); foto = claves(db); base = true; return true; } return false; }
    const antes = JSON.stringify(db); const n = deFilas(rows);
    if (!n.servicios) throw new Error('faltan servicios en la nube');
    db = n; foto = claves(db); base = true;
    localStorage.setItem(KEY, JSON.stringify(db));
    return JSON.stringify(db) !== antes;
  }
  const guardar = () => { localStorage.setItem(KEY, JSON.stringify(db)); sincronizar(); };
  const cargar = () => {
    try { db = JSON.parse(localStorage.getItem(KEY)); } catch { db = null; }
    if (!db || !db.servicios) { db = semilla(); localStorage.setItem(KEY, JSON.stringify(db)); }
    return db;
  };
  const id = () => Math.random().toString(36).slice(2, 10);

  // ---- fechas ----
  const dia0 = (d = ahora()) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
  const sumarDias = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
  const conHora = (d, hhmm) => { const [h, m] = hhmm.split(':').map(Number); const x = dia0(d); x.setHours(h, m); return x; };
  const mismoDia = (a, b) => dia0(a).getTime() === dia0(b).getTime();
  const hora = (d) => new Date(d).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', hour12: false });
  const fechaLarga = (d) => { const s = new Date(d).toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'long' }); return s[0].toUpperCase() + s.slice(1); };
  const pesos = (n) => '$' + n.toLocaleString('es-AR');
  // Próxima vez que cae una fecha de cumpleaños ('MM-DD') desde hoy.
  const proximoAniv = (mmdd) => {
    const [m, d] = mmdd.split('-').map(Number);
    const hoy = dia0(); let f = new Date(hoy.getFullYear(), m - 1, d);
    if (f < hoy) f = new Date(hoy.getFullYear() + 1, m - 1, d);
    return f;
  };
  const diasHasta = (f) => Math.round((dia0(f) - dia0()) / 86400000);

  // ---- servicios ----
  const servicio = (sid) => db.servicios.find((s) => s.id === sid);
  const total = (ids) => ids.reduce((t, s) => t + servicio(s).precio, 0);
  const duracion = (ids) => ids.reduce((t, s) => t + servicio(s).min, 0);
  const setPrecio = (sid, precio) => { servicio(sid).precio = precio; guardar(); };
  // Horario semanal: { 0..6: [['10:00','13:00'], ['15:00','20:00']] } (día sin franjas = cerrado).
  const setHorario = (h) => { db.horario = h; guardar(); };
  // Turnos pagados que vienen y quedarían fuera de un horario nuevo (para avisar antes de guardar).
  const fueraDeHorario = (h) => db.turnos.filter((t) => t.estado === 'pagado' && new Date(t.inicio) > ahora() && !(h[new Date(t.inicio).getDay()] || []).some(([a, b]) => new Date(t.inicio) >= conHora(t.inicio, a) && new Date(t.fin) <= conHora(t.inicio, b)));

  // ---- agenda ----
  const ocupados = (fecha) => [
    ...db.turnos.filter((t) => t.estado !== 'cancelado' && mismoDia(t.inicio, fecha)).map((t) => [new Date(t.inicio), new Date(t.fin)]),
    ...db.bloqueos.filter((b) => new Date(b.inicio) < sumarDias(dia0(fecha), 1) && new Date(b.fin) > dia0(fecha)).map((b) => [new Date(b.inicio), new Date(b.fin)]),
  ];
  const abierto = (fecha) => !!db.horario[new Date(fecha).getDay()];
  // Horarios libres para un turno de `minutos` en `fecha`, sin dejar baches: se ofrece un horario solo si
  // el hueco que queda antes y después es 0 o alcanza para el servicio más corto (si no, ese rato se perdería).
  // Además de la grilla de 15 min se ofrecen los horarios pegados a otros turnos (justo al terminar el anterior
  // o terminando justo cuando empieza el siguiente), así la agenda queda corrida.
  const minimoUtil = () => Math.min(...db.servicios.filter((s) => s.tipo === 'corte').map((s) => s.min));
  const libres = (fecha, minutos) => {
    const franjas = db.horario[new Date(fecha).getDay()] || [];
    const ocu = ocupados(fecha); const ya = ahora().getTime(); const MIN = minimoUtil() * 60000; const dur = minutos * 60000;
    const res = []; const flojos = [];
    for (const [a, b] of franjas) {
      const A = conHora(fecha, a).getTime(); const B = conHora(fecha, b).getTime();
      const enFranja = ocu.map(([x, y]) => [x.getTime(), y.getTime()]).filter(([x, y]) => y > A && x < B);
      const cand = new Set();
      for (let t = A; t + dur <= B; t += PASO_MIN * 60000) cand.add(t);
      cand.add(B - dur);
      for (const [x, y] of enFranja) { cand.add(y); cand.add(x - dur); }
      for (const t of [...cand].sort((p, q) => p - q)) {
        const fin = t + dur;
        if (t < A || fin > B || t <= ya || enFranja.some(([x, y]) => t < y && fin > x)) continue;
        const antes = Math.max(A, ...enFranja.filter(([, y]) => y <= t).map(([, y]) => y), ya > A ? Math.ceil(ya / 9e5) * 9e5 : A);
        const despues = Math.min(B, ...enFranja.filter(([x]) => x >= fin).map(([x]) => x));
        const hueco = (g) => g <= 0 || g >= MIN;
        (hueco(t - antes) && hueco(despues - fin) ? res : flojos).push({ inicio: new Date(t), libre: true });
      }
    }
    return res.length ? res : flojos; // si no hay ninguno sin bache, se ofrece igual lo que entre
  };
  const turnosDelDia = (fecha) => db.turnos.filter((t) => t.estado !== 'cancelado' && mismoDia(t.inicio, fecha)).sort((a, b) => new Date(a.inicio) - new Date(b.inicio));
  const bloqueosFuturos = () => db.bloqueos.filter((b) => new Date(b.fin) > ahora()).sort((a, b) => new Date(a.inicio) - new Date(b.inicio));
  const bloquear = (inicio, fin, motivo) => { db.bloqueos.push({ id: id(), inicio: inicio.toISOString(), fin: fin.toISOString(), motivo }); guardar(); };
  const desbloquear = (bid) => { db.bloqueos = db.bloqueos.filter((b) => b.id !== bid); guardar(); };

  // ---- clientes ----
  const telNorm = (t) => t.replace(/\D/g, '').replace(/^(54)?9?0?/, '');
  const clientePorTel = (tel) => db.clientes.find((c) => telNorm(c.tel) === telNorm(tel));
  const cliente = (cid) => db.clientes.find((c) => c.id === cid);
  const guardarCliente = (datos) => {
    let c = clientePorTel(datos.tel);
    if (c) Object.assign(c, Object.fromEntries(Object.entries(datos).filter(([, v]) => v)));
    else { c = { id: id(), alta: ahora().toISOString(), ...datos }; db.clientes.push(c); }
    guardar(); return c;
  };
  const editarCliente = (cid, datos) => { Object.assign(cliente(cid), datos); guardar(); };
  const turnosDe = (cid) => db.turnos.filter((t) => t.clienteId === cid && t.estado !== 'cancelado').sort((a, b) => new Date(b.inicio) - new Date(a.inicio));
  const resumen = (cid) => {
    const ts = turnosDe(cid); const hoy = ahora();
    const vino = ts.filter((t) => t.estado === 'vino');
    const cuenta = {}; vino.forEach((t) => { const c = t.servicios.find((s) => servicio(s).tipo === 'corte'); if (c) cuenta[c] = (cuenta[c] || 0) + 1; });
    const fav = Object.entries(cuenta).sort((a, b) => b[1] - a[1])[0];
    return {
      mes: vino.filter((t) => new Date(t.inicio).getMonth() === hoy.getMonth() && new Date(t.inicio).getFullYear() === hoy.getFullYear()).length,
      anio: vino.filter((t) => new Date(t.inicio).getFullYear() === hoy.getFullYear()).length,
      total: vino.length,
      faltas: ts.filter((t) => t.estado === 'no_vino').length,
      habitual: fav ? servicio(fav[0]).nombre : '—',
      ultimo: vino[0] ? new Date(vino[0].inicio) : null,
      proximo: ts.filter((t) => new Date(t.inicio) > hoy && t.estado === 'pagado').at(-1) || null,
    };
  };
  // Totales de la barbería: clientes y cortes hechos este mes y este año.
  const totales = () => {
    const hoy = ahora(); const vino = db.turnos.filter((t) => t.estado === 'vino');
    const mes = vino.filter((t) => new Date(t.inicio).getMonth() === hoy.getMonth() && new Date(t.inicio).getFullYear() === hoy.getFullYear());
    return { clientes: db.clientes.length, mes: mes.length, anio: vino.filter((t) => new Date(t.inicio).getFullYear() === hoy.getFullYear()).length,
      nuevosMes: db.clientes.filter((c) => new Date(c.alta).getMonth() === hoy.getMonth() && new Date(c.alta).getFullYear() === hoy.getFullYear()).length };
  };
  // ---- finanzas ----
  // Ingreso = turnos ya hechos del período (vino o no vino: si no vino, la plata queda). Los gastos los carga el barbero.
  const finanzas = (desde, hasta) => {
    const enRango = (f) => new Date(f) >= desde && new Date(f) < hasta;
    const hechos = db.turnos.filter((t) => (t.estado === 'vino' || t.estado === 'no_vino') && enRango(t.inicio));
    const ingresos = hechos.reduce((s, t) => s + t.total, 0);
    const gastos = (db.gastos || []).filter((g) => enRango(g.fecha + 'T12:00'));
    const totalGastos = gastos.reduce((s, g) => s + g.monto, 0);
    const porServicio = {};
    hechos.forEach((t) => t.servicios.forEach((sid) => { porServicio[sid] = (porServicio[sid] || 0) + servicio(sid).precio; }));
    const faltas = hechos.filter((t) => t.estado === 'no_vino');
    return {
      ingresos, totalGastos, ganancia: ingresos - totalGastos, cortes: hechos.length, promedio: hechos.length ? Math.round(ingresos / hechos.length) : 0,
      faltas: faltas.length, faltasPlata: faltas.reduce((s, t) => s + t.total, 0), gastos: gastos.sort((a, b) => b.fecha.localeCompare(a.fecha)),
      porServicio: Object.entries(porServicio).map(([sid, monto]) => ({ servicio: servicio(sid), monto })).sort((a, b) => b.monto - a.monto),
    };
  };
  // Plata ya cobrada de turnos que todavía no pasaron.
  const adelantado = () => db.turnos.filter((t) => t.estado === 'pagado' && new Date(t.inicio) > ahora()).reduce((s, t) => s + t.total, 0);
  // Ingresos de los últimos `n` meses (el último es el actual).
  const ingresosPorMes = (n = 12) => {
    const hoy = ahora(); const res = [];
    for (let i = n - 1; i >= 0; i--) {
      const ini = new Date(hoy.getFullYear(), hoy.getMonth() - i, 1); const fin = new Date(hoy.getFullYear(), hoy.getMonth() - i + 1, 1);
      res.push({ mes: ini, ingresos: finanzas(ini, fin).ingresos });
    }
    return res;
  };
  const agregarGasto = (fecha, concepto, monto) => { db.gastos = db.gastos || []; db.gastos.push({ id: id(), fecha, concepto, monto }); guardar(); };
  const borrarGasto = (gid) => { db.gastos = db.gastos.filter((g) => g.id !== gid); guardar(); };

  // Cumpleaños y casamientos de los próximos `dias` días.
  const eventos = (dias = 30) => {
    const res = [];
    for (const c of db.clientes) {
      if (c.cumple) { const f = proximoAniv(c.cumple); if (diasHasta(f) <= dias) res.push({ cliente: c, tipo: 'Cumpleaños', fecha: f, dias: diasHasta(f) }); }
      if (c.casamiento) { const f = dia0(new Date(c.casamiento + 'T00:00')); const n = diasHasta(f); if (n >= 0 && n <= dias) res.push({ cliente: c, tipo: 'Casamiento', fecha: f, dias: n }); }
    }
    return res.sort((a, b) => a.dias - b.dias);
  };

  // ---- turnos ----
  const crearTurno = ({ cliente: c, servicios, inicio }) => {
    const fin = new Date(new Date(inicio).getTime() + duracion(servicios) * 60000);
    const t = { id: id(), clienteId: c.id, servicios, inicio: new Date(inicio).toISOString(), fin: fin.toISOString(), total: total(servicios), estado: 'pagado', pago: 'online', creado: ahora().toISOString() };
    db.turnos.push(t); guardar(); return t;
  };
  const marcar = (tid, estado) => { db.turnos.find((t) => t.id === tid).estado = estado; guardar(); };
  const turno = (tid) => db.turnos.find((t) => t.id === tid);

  // ---- datos de ejemplo ----
  function semilla() {
    let s = 7; const rnd = () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
    const pick = (a) => a[Math.floor(rnd() * a.length)];
    const nombres = [['Matías', 'Fernández'], ['Lucas', 'Benítez'], ['Juan Cruz', 'Gómez'], ['Franco', 'Sosa'], ['Tomás', 'Ríos'], ['Nicolás', 'Acosta'], ['Agustín', 'Medina'], ['Facundo', 'Romero'], ['Thiago', 'Herrera'], ['Gonzalo', 'Pereyra'], ['Ezequiel', 'Molina'], ['Santiago', 'Castro'], ['Bruno', 'Ortiz'], ['Joaquín', 'Silva'], ['Ramiro', 'Luna'], ['Diego', 'Torres'], ['Maximiliano', 'Vera'], ['Ignacio', 'Ruiz'], ['Leandro', 'Díaz'], ['Brian', 'Cabrera'], ['Kevin', 'Godoy'], ['Emiliano', 'Rojas'], ['Federico', 'Núñez'], ['Alan', 'Ponce']];
    // más clientes de ejemplo (combinaciones de nombres y apellidos) para que la agenda y las finanzas se vean reales
    const extraN = ['Martín', 'Lautaro', 'Valentín', 'Mateo', 'Benjamín', 'Julián', 'Sebastián', 'Hernán', 'Cristian', 'Pablo', 'Rodrigo', 'Marcos'];
    const extraA = ['Gutiérrez', 'Morales', 'Suárez', 'Aguirre', 'Giménez', 'Paz', 'Navarro', 'Ojeda'];
    for (let i = 0; nombres.length < 90; i++) nombres.push([extraN[i % extraN.length], extraA[Math.floor(i / extraN.length) % extraA.length]]);
    const servicios = SERVICIOS.map((x) => ({ ...x }));
    const dur = (ids) => ids.reduce((t, i) => t + servicios.find((x) => x.id === i).min, 0);
    const tot = (ids) => ids.reduce((t, i) => t + servicios.find((x) => x.id === i).precio, 0);
    const hoy = dia0();
    const mmdd = (d) => String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    const clientes = nombres.map(([n, a], i) => ({
      id: 'c' + i, nombre: n, apellido: a, tel: '11 ' + (40000000 + Math.floor(rnd() * 9999999)).toString().replace(/(\d{4})(\d{4})/, '$1-$2'),
      cumple: i < 3 ? null : mmdd(new Date(2000, Math.floor(rnd() * 12), 1 + Math.floor(rnd() * 28))), casamiento: null, notas: '',
      alta: sumarDias(hoy, -400 + i * 9).toISOString(),
    }));
    clientes[0].cumple = mmdd(sumarDias(hoy, 3)); clientes[0].notas = 'Le gusta el degradé bien marcado.';
    clientes[1].casamiento = sumarDias(hoy, 6).toISOString().slice(0, 10); clientes[1].cumple = mmdd(sumarDias(hoy, 140));
    clientes[2].cumple = mmdd(sumarDias(hoy, 12));
    const turnos = [];
    // historial: cada cliente viene cada 2 a 6 semanas, con su corte favorito casi siempre
    clientes.forEach((c, i) => {
      const fav = pick(['clasico', 'fade', 'fade', 'barba', 'clasico']);
      const cada = i === 0 ? 14 : 14 + Math.floor(rnd() * 30);
      for (let d = -390 + Math.floor(rnd() * cada); d < -1; d += cada + Math.floor(rnd() * 6) - 3) {
        const f = sumarDias(hoy, d); const franjas = HORARIO[f.getDay()]; if (!franjas) continue;
        const ids = [rnd() < 0.85 ? fav : pick(['clasico', 'fade', 'barba'])]; if (rnd() < 0.2) ids.push(pick(['cejas', 'diseno', 'skin']));
        const ini = conHora(f, pick(['10:00', '11:00', '12:00', '15:30', '17:00', '18:30']));
        turnos.push({ id: 't' + turnos.length, clienteId: c.id, servicios: ids, inicio: ini.toISOString(), fin: new Date(ini.getTime() + dur(ids) * 60000).toISOString(), total: tot(ids), estado: rnd() < 0.04 ? 'no_vino' : 'vino', pago: 'online', creado: ini.toISOString() });
      }
    });
    // agenda de hoy y los próximos días (sin superposiciones)
    const agenda = [
      [0, '10:00', 0, ['fade']], [0, '10:45', 3, ['barba']], [0, '11:35', 5, ['clasico', 'cejas']], [0, '15:00', 8, ['fade', 'diseno']], [0, '16:00', 11, ['clasico']], [0, '18:30', 2, ['barba', 'skin']],
      [1, '10:30', 6, ['fade']], [1, '15:00', 9, ['clasico', 'color']], [1, '18:00', 14, ['fade']], [2, '11:00', 1, ['barba']], [2, '16:00', 17, ['clasico']], [3, '10:00', 4, ['fade', 'cejas']],
    ];
    for (const [dd, h, ci, ids] of agenda) {
      let f = sumarDias(hoy, dd); while (!HORARIO[f.getDay()]) f = sumarDias(f, 1);
      const ini = conHora(f, h); const ya = ini.getTime() + 45 * 60000 < ahora().getTime();
      turnos.push({ id: 't' + turnos.length, clienteId: 'c' + ci, servicios: ids, inicio: ini.toISOString(), fin: new Date(ini.getTime() + dur(ids) * 60000).toISOString(), total: tot(ids), estado: ya ? 'vino' : 'pagado', pago: 'online', creado: sumarDias(ini, -2).toISOString() });
    }
    let fb = sumarDias(hoy, 2); while (!HORARIO[fb.getDay()]) fb = sumarDias(fb, 1);
    const bloqueos = [{ id: 'b0', inicio: conHora(fb, '15:00').toISOString(), fin: conHora(fb, '16:00').toISOString(), motivo: 'Turno médico' }];
    // gastos de ejemplo de los últimos 3 meses
    const gastos = [];
    for (let i = 0; i < 3; i++) {
      const m = new Date(hoy.getFullYear(), hoy.getMonth() - i, 1); const f = (d) => { const x = new Date(m.getFullYear(), m.getMonth(), d); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`; };
      gastos.push({ id: 'g' + i + 'a', fecha: f(1), concepto: 'Alquiler del local', monto: 180000 }, { id: 'g' + i + 'b', fecha: f(5), concepto: 'Productos (geles, ceras, navajas)', monto: 45000 + i * 5000 }, { id: 'g' + i + 'c', fecha: f(10), concepto: 'Luz e internet', monto: 32000 });
    }
    return { servicios, horario: HORARIO, clientes, turnos, bloqueos, gastos, barberia: { nombre: 'Punto Zero', direccion: '12 de Octubre, al lado de El Pollito Pío: casa marrón de 3 pisos, puerta de la derecha. Puerto Deseado', whatsapp: '' } };
  }

  cargar();
  const listo = NUBE ? refrescar().catch((e) => { console.warn('Sin nube, uso la copia local:', e.message); }) : Promise.resolve();
  return {
    listo, refrescar, TOLERANCIA_MIN, get db() { return db; }, reiniciar: () => { localStorage.removeItem(KEY); cargar(); },
    dia0, sumarDias, conHora, mismoDia, hora, fechaLarga, pesos, diasHasta,
    servicio, total, duracion, setPrecio, setHorario, fueraDeHorario, abierto, libres, turnosDelDia, bloqueosFuturos, bloquear, desbloquear,
    clientePorTel, cliente, guardarCliente, editarCliente, turnosDe, resumen, totales, eventos, finanzas, adelantado, ingresosPorMes, agregarGasto, borrarGasto, crearTurno, marcar, turno,
  };
})();
