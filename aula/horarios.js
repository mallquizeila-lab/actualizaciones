// 🗓️ Horarios (lado docente/director): cuadro de horas por aula y por docente, distribución de cursos,
// control de horas pedagógicas, reemplazos, calendario institucional y DETECCIÓN DE CRUCES en tiempo real
// (un docente no puede estar en dos aulas a la vez; un aula no puede tener dos clases en el mismo bloque).
// El director arma y edita; cada docente ve su propio horario. Nada de esto se manda a la IA.
function crear({ db, q, q1, run, limpio, hoy, aulaDe, esStaff }) {
  const API = {};
  db.exec(`
  create table if not exists hor_periodos (id integer primary key, colegio_id integer, nombre text, inicio text, fin text, orden integer default 0, recreo integer default 0);
  create table if not exists hor_clases (id integer primary key, colegio_id integer, aula_id integer, docente_id integer, curso_id integer, curso text, dia integer, periodo_id integer, creado text default (datetime('now')));
  create table if not exists hor_calendario (id integer primary key, colegio_id integer, fecha text, fecha_fin text, titulo text, tipo text default 'evento', detalle text, creado text default (datetime('now')));
  create table if not exists hor_reemplazo (id integer primary key, colegio_id integer, clase_id integer, fecha text, docente_id integer, motivo text, creado text default (datetime('now')));
  create index if not exists hor_cl_col on hor_clases(colegio_id, dia, periodo_id);
  create index if not exists hor_cal_col on hor_calendario(colegio_id, fecha);`);

  const DIAS = [{ n: 1, nom: 'Lunes' }, { n: 2, nom: 'Martes' }, { n: 3, nom: 'Miércoles' }, { n: 4, nom: 'Jueves' }, { n: 5, nom: 'Viernes' }, { n: 6, nom: 'Sábado' }];
  const TIPOS_CAL = ['feriado', 'evento', 'reunion', 'actividad', 'examen', 'vacaciones'];
  const esDir = u => ['director', 'dueno'].includes(u.rol);
  const colId = u => u.colegio_id;
  const reqDir = u => { if (!esDir(u) || !colId(u)) throw 'Solo la dirección puede editar el horario'; };
  const hhmm = s => { const m = /^(\d{1,2}):(\d{2})$/.exec(String(s || '').trim()); return m ? String(+m[1]).padStart(2, '0') + ':' + m[2] : ''; };
  const minutos = (a, b) => { const p = s => { const m = /^(\d{2}):(\d{2})$/.exec(s || ''); return m ? +m[1] * 60 + +m[2] : null; }; const x = p(a), y = p(b); return x != null && y != null && y > x ? y - x : 0; };

  // aula visible para este usuario (director: de su colegio; docente: la suya)
  const aulaOk = (u, aid) => { const a = q1('select * from aulas where id=?', +aid); if (!a) return null; if (u.rol === 'dueno') return a; if (a.colegio_id !== u.colegio_id) return null; if (esDir(u)) return a; return a.docente_id === u.id ? a : (aulaDe(u, aid) || null); };
  const docentesDe = u => q("select id, nombre from usuarios where colegio_id=? and rol in ('docente','director') and activo=1 order by nombre", colId(u));
  const periodos = u => q('select * from hor_periodos where colegio_id=? order by orden, inicio', colId(u));
  const nomDoc = id => q1('select nombre from usuarios where id=?', +id)?.nombre || '';
  const nomAula = id => q1('select nombre from aulas where id=?', +id)?.nombre || '';

  // ---- Cruces: ¿este bloque choca con otro ya puesto? ----
  function cruces(colegio_id, { dia, periodo_id, docente_id, aula_id, id = 0 }) {
    const out = [];
    if (docente_id) { const c = q1('select c.*, a.nombre aula from hor_clases c join aulas a on a.id=c.aula_id where c.colegio_id=? and c.dia=? and c.periodo_id=? and c.docente_id=? and c.id<>?', colegio_id, dia, periodo_id, docente_id, id); if (c) out.push({ tipo: 'docente', msg: `${nomDoc(docente_id)} ya tiene clase en «${c.aula}» a esa hora` }); }
    if (aula_id) { const c = q1('select c.*, u.nombre docente from hor_clases c left join usuarios u on u.id=c.docente_id where c.colegio_id=? and c.dia=? and c.periodo_id=? and c.aula_id=? and c.id<>?', colegio_id, dia, periodo_id, aula_id, id); if (c) out.push({ tipo: 'aula', msg: `«${nomAula(aula_id)}» ya tiene «${c.curso || 'clase'}»${c.docente ? ' con ' + c.docente : ''} a esa hora` }); }
    return out;
  }

  // ================= base =================
  API['GET /api/horario/base'] = async ({ u }) => {
    if (!esStaff(u)) throw 403;
    return { dias: DIAS, tiposCal: TIPOS_CAL, esDir: esDir(u), periodos: periodos(u),
      docentes: esDir(u) ? docentesDe(u) : [{ id: u.id, nombre: u.nombre }],
      aulas: esDir(u) ? q('select id, nombre, grado, seccion, docente_id from aulas where colegio_id=? order by grado, seccion', colId(u)) : q('select id, nombre, grado, seccion, docente_id from aulas where docente_id=? order by grado, seccion', u.id) };
  };

  // ---- periodos (bloques horarios) ----
  API['POST /api/horario/periodo'] = async ({ u, b }) => {
    reqDir(u);
    if (b.borrar) { run('delete from hor_periodos where id=? and colegio_id=?', +b.id, colId(u)); run('delete from hor_clases where periodo_id=? and colegio_id=?', +b.id, colId(u)); return { ok: 1 }; }
    const inicio = hhmm(b.inicio), fin = hhmm(b.fin); if (!inicio || !fin) throw 'Pon la hora de inicio y fin (ej. 08:00)';
    if (minutos(inicio, fin) <= 0) throw 'La hora de fin debe ser mayor que la de inicio';
    const nombre = limpio(b.nombre, 40) || (b.recreo ? 'Recreo' : inicio + '–' + fin), recreo = b.recreo ? 1 : 0;
    if (b.id) { run('update hor_periodos set nombre=?, inicio=?, fin=?, recreo=? where id=? and colegio_id=?', nombre, inicio, fin, recreo, +b.id, colId(u)); return { id: +b.id }; }
    return { id: run('insert into hor_periodos(colegio_id, nombre, inicio, fin, recreo, orden) values(?,?,?,?,?,?)', colId(u), nombre, inicio, fin, recreo, +b.orden || 0).lastInsertRowid };
  };
  // crea una grilla típica de un toque (opcional)
  API['POST /api/horario/periodos-rapido'] = async ({ u, b }) => {
    reqDir(u); if (q1('select count(*) n from hor_periodos where colegio_id=?', colId(u)).n) throw 'Ya tienes bloques creados';
    let t = (hhmm(b.inicio) || '08:00'), dur = Math.max(20, Math.min(90, +b.duracion || 45)), n = Math.max(1, Math.min(12, +b.cantidad || 6)), orden = 0;
    const suma = (hm, min) => { let [h, m] = hm.split(':').map(Number); m += min; h += Math.floor(m / 60); m %= 60; return String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0'); };
    for (let i = 0; i < n; i++) { const fin = suma(t, dur); run('insert into hor_periodos(colegio_id, nombre, inicio, fin, orden) values(?,?,?,?,?)', colId(u), `${i + 1}ª hora`, t, fin, orden++); t = fin;
      if (b.recreoTras && +b.recreoTras === i + 1) { const fr = suma(t, 20); run('insert into hor_periodos(colegio_id, nombre, inicio, fin, recreo, orden) values(?,?,?,?,1,?)', colId(u), 'Recreo', t, fr, orden++); t = fr; } }
    return { ok: 1, periodos: periodos(u) };
  };

  // ================= horario por aula / por docente =================
  function grilla(u, filtro) { // filtro = {aula_id} o {docente_id}
    const P = periodos(u).filter(p => !p.recreo);
    const where = filtro.aula_id ? 'aula_id=?' : 'docente_id=?', val = filtro.aula_id || filtro.docente_id;
    const clases = q(`select c.*, a.nombre aula, a.grado, a.seccion, u.nombre docente from hor_clases c left join aulas a on a.id=c.aula_id left join usuarios u on u.id=c.docente_id where c.colegio_id=? and c.${where}`, colId(u), val);
    const celda = {}; for (const c of clases) celda[c.dia + '-' + c.periodo_id] = c;
    // horas pedagógicas
    const minPorP = {}; for (const p of periodos(u)) minPorP[p.id] = minutos(p.inicio, p.fin);
    const totalMin = clases.reduce((s, c) => s + (minPorP[c.periodo_id] || 0), 0);
    const porCurso = {}; for (const c of clases) { const k = c.curso || c.aula || '—'; porCurso[k] = (porCurso[k] || 0) + (minPorP[c.periodo_id] || 0); }
    return { periodos: periodos(u), dias: DIAS, clases, celda, horas: { bloques: clases.length, minutos: totalMin, horas: Math.round(totalMin / 60 * 10) / 10, porCurso } };
  }
  API['GET /api/horario/aula'] = async ({ u, url }) => { const a = aulaOk(u, url.searchParams.get('aula')); if (!a) throw 403;
    return { aula: { id: a.id, nombre: a.nombre, grado: a.grado, seccion: a.seccion, docente_id: a.docente_id }, cursos: q('select id, nombre from cursos where aula_id=?', a.id), ...grilla(u, { aula_id: a.id }) }; };
  API['GET /api/horario/docente'] = async ({ u, url }) => {
    const id = +url.searchParams.get('docente') || u.id; if (!esDir(u) && id !== u.id) throw 403;
    if (!q1("select 1 from usuarios where id=? and colegio_id=? and rol in ('docente','director')", id, colId(u))) throw 404;
    return { docente: { id, nombre: nomDoc(id) }, ...grilla(u, { docente_id: id }) };
  };

  // ---- poner / quitar una clase (con cruces) ----
  API['POST /api/horario/clase'] = async ({ u, b }) => {
    reqDir(u);
    if (b.borrar) { run('delete from hor_clases where id=? and colegio_id=?', +b.id, colId(u)); return { ok: 1 }; }
    const a = aulaOk(u, b.aula_id); if (!a) throw 'Elige un aula de tu colegio';
    const dia = Math.max(1, Math.min(6, +b.dia || 0)); const per = q1('select * from hor_periodos where id=? and colegio_id=?', +b.periodo_id, colId(u)); if (!dia || !per) throw 'Elige el día y la hora';
    if (per.recreo) throw 'Ese bloque es un recreo';
    const docente_id = +b.docente_id || a.docente_id || null;
    const curso_id = b.curso_id ? (q1('select nombre from cursos where id=? and aula_id=?', +b.curso_id, a.id) ? +b.curso_id : null) : null;
    const curso = limpio(b.curso, 60) || (curso_id ? q1('select nombre from cursos where id=?', curso_id).nombre : '');
    const ch = cruces(colId(u), { dia, periodo_id: per.id, docente_id, aula_id: a.id, id: +b.id || 0 });
    if (ch.length && !b.force) return { cruce: true, cruces: ch };
    if (b.id) { run('update hor_clases set aula_id=?, docente_id=?, curso_id=?, curso=?, dia=?, periodo_id=? where id=? and colegio_id=?', a.id, docente_id, curso_id, curso, dia, per.id, +b.id, colId(u)); return { id: +b.id, cruces: ch }; }
    return { id: run('insert into hor_clases(colegio_id, aula_id, docente_id, curso_id, curso, dia, periodo_id) values(?,?,?,?,?,?,?)', colId(u), a.id, docente_id, curso_id, curso, dia, per.id).lastInsertRowid, cruces: ch };
  };

  // ---- TODOS los cruces del colegio (tablero del director) ----
  API['GET /api/horario/cruces'] = async ({ u }) => {
    if (!esDir(u)) throw 403; const P = {}; for (const p of periodos(u)) P[p.id] = p;
    const cl = q('select * from hor_clases where colegio_id=?', colId(u)); const lista = [];
    const key = (tipo, who, c) => `${tipo}|${who}|${c.dia}|${c.periodo_id}`; const vistos = new Set();
    for (const c of cl) {
      for (const [tipo, who] of [['docente', c.docente_id], ['aula', c.aula_id]]) {
        if (!who) continue; const k = key(tipo, who, c); if (vistos.has(k)) continue;
        const choca = cl.filter(x => x.dia === c.dia && x.periodo_id === c.periodo_id && (tipo === 'docente' ? x.docente_id === who : x.aula_id === who));
        if (choca.length > 1) { vistos.add(k); const p = P[c.periodo_id]; lista.push({ tipo, nombre: tipo === 'docente' ? nomDoc(who) : nomAula(who), dia: DIAS.find(d => d.n === c.dia)?.nom, hora: p ? `${p.inicio}–${p.fin}` : '', cuantas: choca.length, detalle: choca.map(x => `${nomAula(x.aula_id)}${x.curso ? ' · ' + x.curso : ''}`) }); }
      }
    }
    return { cruces: lista };
  };

  // ================= calendario institucional =================
  API['GET /api/horario/calendario'] = async ({ u, url }) => {
    if (!esStaff(u)) throw 403; const desde = /^\d{4}-\d{2}-\d{2}$/.test(url.searchParams.get('desde') || '') ? url.searchParams.get('desde') : hoy().slice(0, 8) + '01';
    return { eventos: q('select * from hor_calendario where colegio_id=? and (fecha>=? or (fecha_fin is not null and fecha_fin>=?)) order by fecha limit 300', colId(u), desde, desde) };
  };
  API['POST /api/horario/calendario'] = async ({ u, b }) => {
    reqDir(u);
    if (b.borrar) { run('delete from hor_calendario where id=? and colegio_id=?', +b.id, colId(u)); return { ok: 1 }; }
    const fecha = /^\d{4}-\d{2}-\d{2}$/.test(b.fecha || '') ? b.fecha : null; if (!fecha) throw 'Elige la fecha';
    const fecha_fin = /^\d{4}-\d{2}-\d{2}$/.test(b.fecha_fin || '') && b.fecha_fin >= fecha ? b.fecha_fin : null;
    const titulo = limpio(b.titulo, 100); if (titulo.length < 2) throw 'Escribe el título';
    const tipo = TIPOS_CAL.includes(b.tipo) ? b.tipo : 'evento';
    if (b.id) { run('update hor_calendario set fecha=?, fecha_fin=?, titulo=?, tipo=?, detalle=? where id=? and colegio_id=?', fecha, fecha_fin, titulo, tipo, limpio(b.detalle, 500), +b.id, colId(u)); return { id: +b.id }; }
    return { id: run('insert into hor_calendario(colegio_id, fecha, fecha_fin, titulo, tipo, detalle) values(?,?,?,?,?,?)', colId(u), fecha, fecha_fin, titulo, tipo, limpio(b.detalle, 500)).lastInsertRowid };
  };

  // ================= reemplazos de docentes =================
  // marca que, para una FECHA puntual, otro docente cubre una clase del horario (o toda su jornada de ese día)
  API['GET /api/horario/reemplazos'] = async ({ u, url }) => {
    if (!esStaff(u)) throw 403; const f = /^\d{4}-\d{2}-\d{2}$/.test(url.searchParams.get('fecha') || '') ? url.searchParams.get('fecha') : hoy();
    return { fecha: f, reemplazos: q('select r.*, u.nombre reemplazo, c.aula_id, c.periodo_id, c.curso, a.nombre aula from hor_reemplazo r left join usuarios u on u.id=r.docente_id left join hor_clases c on c.id=r.clase_id left join aulas a on a.id=c.aula_id where r.colegio_id=? and r.fecha=?', colId(u), f) };
  };
  API['POST /api/horario/reemplazo'] = async ({ u, b }) => {
    reqDir(u);
    if (b.borrar) { run('delete from hor_reemplazo where id=? and colegio_id=?', +b.id, colId(u)); return { ok: 1 }; }
    const fecha = /^\d{4}-\d{2}-\d{2}$/.test(b.fecha || '') ? b.fecha : null; if (!fecha) throw 'Elige la fecha';
    const docente_id = +b.docente_id; if (!q1("select 1 from usuarios where id=? and colegio_id=? and rol in ('docente','director')", docente_id, colId(u))) throw 'Elige al docente que reemplaza';
    // cubre una clase puntual, o TODA la jornada del día de un docente ausente
    if (b.clase_id) { const c = q1('select * from hor_clases where id=? and colegio_id=?', +b.clase_id, colId(u)); if (!c) throw 404;
      run('insert into hor_reemplazo(colegio_id, clase_id, fecha, docente_id, motivo) values(?,?,?,?,?)', colId(u), c.id, fecha, docente_id, limpio(b.motivo, 120)); return { ok: 1 }; }
    if (b.ausente_id) { const dia = new Date(fecha + 'T12:00:00').getDay() || 7; const cls = q('select id from hor_clases where colegio_id=? and docente_id=? and dia=?', colId(u), +b.ausente_id, dia === 7 ? 7 : dia);
      for (const c of cls) run('insert into hor_reemplazo(colegio_id, clase_id, fecha, docente_id, motivo) values(?,?,?,?,?)', colId(u), c.id, fecha, docente_id, limpio(b.motivo, 120) || 'Reemplazo de jornada'); return { ok: 1, clases: cls.length }; }
    throw 'Indica la clase o el docente ausente';
  };

  return { API };
}
module.exports = { crear };
