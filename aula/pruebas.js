// 📝 Exámenes en línea (ProfeTok): el alumno los rinde desde casa.
//   - Banco de preguntas por examen; se muestran N al azar y en orden mezclado (preguntas aleatorias).
//   - Temporizador por examen.  - Corrección automática (opción múltiple, V/F y respuesta corta).
//   - Preguntas abiertas: las califica el docente a mano.  - Queda el historial de intentos del alumno.
//   El docente arma; cada alumno ve SOLO los exámenes de SU aula (su grado). Nada va a una IA externa.
function crear({ db, q, q1, run, limpio, hoy, alumnosVisibles, aulaDe, esStaff, avisar = () => {} }) {
  db.exec(`
  create table if not exists qz_examenes (id integer primary key, colegio_id integer, aula_id integer, curso_id integer, docente_id integer,
    titulo text, descripcion text, minutos integer default 0, n_mostrar integer default 0, mezclar integer default 1,
    nota_max integer default 20, intentos_max integer default 1, publicado integer default 0, creado text default (datetime('now')));
  create table if not exists qz_preguntas (id integer primary key, examen_id integer, tipo text default 'opcion', enunciado text,
    opciones text, correcta text, puntos integer default 1, orden integer default 0);
  create table if not exists qz_intentos (id integer primary key, examen_id integer, alumno_id integer, inicio text, fin text,
    estado text default 'en_curso', puntaje real default 0, total real default 0, nota real, orden text, creado text default (datetime('now')));
  create table if not exists qz_respuestas (intento_id integer, pregunta_id integer, respuesta text, correcta integer, puntos real default 0,
    primary key (intento_id, pregunta_id));
  create index if not exists qz_ex_aula on qz_examenes(aula_id);
  create index if not exists qz_pr_ex on qz_preguntas(examen_id);
  create index if not exists qz_in_ex on qz_intentos(examen_id, alumno_id);`);

  const TIPOS = ['opcion', 'vf', 'corta', 'abierta'];
  const J = (s, d) => { try { return JSON.parse(s); } catch (e) { return d; } };
  const ahora = () => new Date().toISOString().slice(0, 19).replace('T', ' ');
  // normaliza para comparar respuestas cortas (sin tildes, minúsculas, sin signos ni espacios de más)
  const norm = s => String(s == null ? '' : s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w\s]/g, '').replace(/\s+/g, ' ').trim();
  const baraja = a => { const r = a.slice(); for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; } return r; };

  // alumno de la familia que pertenece a esa aula (maneja varios hijos: cada uno su aula/grado)
  const alumnoEnAula = (u, aulaId) => { if (esStaff(u)) return null; const s = [...alumnosVisibles(u)]; return s.find(id => q1('select 1 from alumnos where id=? and aula_id=?', id, +aulaId)) || null; };
  const misAulas = u => { const s = [...alumnosVisibles(u)]; if (!s.length) return []; return q(`select distinct aula_id from alumnos where id in (${s.map(() => '?').join(',')})`, ...s).map(r => r.aula_id); };
  const examen = id => q1('select * from qz_examenes where id=?', +id);
  const preguntasDe = id => q('select * from qz_preguntas where examen_id=? order by orden, id', +id).map(p => ({ ...p, opciones: J(p.opciones, []) }));
  const totalDe = ids => { if (!ids.length) return 0; const r = q1(`select sum(puntos) t from qz_preguntas where id in (${ids.map(() => '?').join(',')})`, ...ids); return r.t || 0; };

  const API = {};

  // ---------- Docente / director: armar exámenes ----------
  API['GET /api/prueba/gestion'] = async ({ u, url }) => {
    if (!esStaff(u)) throw 403; const a = aulaDe(u, url.searchParams.get('aula')); if (!a) throw 403;
    const cursos = q('select id, nombre from cursos where aula_id=? order by id', a.id);
    const examenes = q('select * from qz_examenes where aula_id=? order by id desc', a.id).map(e => ({
      ...e, curso: e.curso_id ? (q1('select nombre from cursos where id=?', e.curso_id) || {}).nombre : '',
      nPreg: q1('select count(*) n from qz_preguntas where examen_id=?', e.id).n,
      nIntentos: q1("select count(*) n from qz_intentos where examen_id=? and estado!='en_curso'", e.id).n,
      pendientes: q1("select count(*) n from qz_intentos where examen_id=? and estado='entregado'", e.id).n }));
    return { aula: { id: a.id, nombre: a.nombre }, cursos, examenes };
  };
  API['GET /api/prueba/examen'] = async ({ u, url }) => {
    const e = examen(url.searchParams.get('id')); if (!e) throw 404;
    if (!esStaff(u) || !aulaDe(u, e.aula_id)) throw 403;                        // detalle con respuestas: solo staff del aula
    return { examen: e, preguntas: preguntasDe(e.id) };
  };
  API['POST /api/prueba/examen'] = async ({ u, b }) => {
    if (!esStaff(u)) throw 403; const a = aulaDe(u, b.aula_id); if (!a) throw 'Elige un aula tuya';
    const curso_id = b.curso_id && q1('select 1 from cursos where id=? and aula_id=?', +b.curso_id, a.id) ? +b.curso_id : null;
    const base = [limpio(b.titulo, 120) || 'Examen', limpio(b.descripcion, 600), Math.max(0, Math.min(300, +b.minutos || 0)),
      Math.max(0, Math.min(200, +b.n_mostrar || 0)), b.mezclar ? 1 : 0, Math.max(1, Math.min(100, +b.nota_max || 20)),
      Math.max(1, Math.min(10, +b.intentos_max || 1)), b.publicado ? 1 : 0];
    if (b.id) { const e = examen(b.id); if (!e || !aulaDe(u, e.aula_id)) throw 403;
      run('update qz_examenes set titulo=?, descripcion=?, minutos=?, n_mostrar=?, mezclar=?, nota_max=?, intentos_max=?, publicado=?, curso_id=? where id=?', ...base, curso_id, e.id); return { id: e.id }; }
    return { id: run('insert into qz_examenes(colegio_id, aula_id, curso_id, docente_id, titulo, descripcion, minutos, n_mostrar, mezclar, nota_max, intentos_max, publicado) values(?,?,?,?,?,?,?,?,?,?,?,?)', a.colegio_id, a.id, curso_id, u.id, ...base).lastInsertRowid };
  };
  API['POST /api/prueba/examen-borrar'] = async ({ u, b }) => {
    const e = examen(b.id); if (!e || !esStaff(u) || !aulaDe(u, e.aula_id)) throw 403;
    const ids = q('select id from qz_intentos where examen_id=?', e.id).map(x => x.id);
    if (ids.length) run(`delete from qz_respuestas where intento_id in (${ids.map(() => '?').join(',')})`, ...ids);
    run('delete from qz_intentos where examen_id=?', e.id); run('delete from qz_preguntas where examen_id=?', e.id); run('delete from qz_examenes where id=?', e.id);
    return { ok: 1 };
  };
  API['POST /api/prueba/pregunta'] = async ({ u, b }) => {
    const e = examen(b.examen_id); if (!e || !esStaff(u) || !aulaDe(u, e.aula_id)) throw 403;
    const tipo = TIPOS.includes(b.tipo) ? b.tipo : 'opcion';
    let opciones = [], correcta = '';
    if (tipo === 'opcion') { opciones = (Array.isArray(b.opciones) ? b.opciones : []).map(o => limpio(o, 200)).filter(Boolean).slice(0, 8); const ci = Math.max(0, Math.min(opciones.length - 1, +b.correcta || 0)); correcta = opciones[ci] || ''; if (opciones.length < 2) throw 'Pon al menos 2 alternativas'; if (!correcta) throw 'Marca la alternativa correcta'; }
    else if (tipo === 'vf') { correcta = /^v/i.test(b.correcta) ? 'V' : 'F'; }
    else if (tipo === 'corta') { correcta = limpio(b.correcta, 200); if (!correcta) throw 'Escribe la respuesta correcta'; }
    const enun = limpio(b.enunciado, 600); if (!enun) throw 'Escribe la pregunta';
    const puntos = Math.max(1, Math.min(20, +b.puntos || 1));
    if (b.id) { const p = q1('select * from qz_preguntas where id=? and examen_id=?', +b.id, e.id); if (!p) throw 404;
      run('update qz_preguntas set tipo=?, enunciado=?, opciones=?, correcta=?, puntos=? where id=?', tipo, enun, JSON.stringify(opciones), correcta, puntos, p.id); return { id: p.id }; }
    const orden = (q1('select max(orden) m from qz_preguntas where examen_id=?', e.id).m || 0) + 1;
    return { id: run('insert into qz_preguntas(examen_id, tipo, enunciado, opciones, correcta, puntos, orden) values(?,?,?,?,?,?,?)', e.id, tipo, enun, JSON.stringify(opciones), correcta, puntos, orden).lastInsertRowid };
  };
  API['POST /api/prueba/pregunta-borrar'] = async ({ u, b }) => {
    const p = q1('select * from qz_preguntas where id=?', +b.id); if (!p) throw 404; const e = examen(p.examen_id); if (!e || !esStaff(u) || !aulaDe(u, e.aula_id)) throw 403;
    run('delete from qz_preguntas where id=?', p.id); return { ok: 1 };
  };
  // resultados de todos los alumnos (para el docente)
  API['GET /api/prueba/resultados'] = async ({ u, url }) => {
    const e = examen(url.searchParams.get('examen')); if (!e || !esStaff(u) || !aulaDe(u, e.aula_id)) throw 403;
    const intentos = q(`select i.*, a.nombres, a.apellidos from qz_intentos i join alumnos a on a.id=i.alumno_id where i.examen_id=? and i.estado!='en_curso' order by i.nota desc, i.fin`, e.id)
      .map(i => ({ id: i.id, alumno: `${(i.nombres || '').split(' ')[0]} ${(i.apellidos || '').split(' ')[0]}`.trim(), estado: i.estado, puntaje: i.puntaje, total: i.total, nota: i.nota, fin: i.fin }));
    return { examen: { id: e.id, titulo: e.titulo, nota_max: e.nota_max }, intentos };
  };
  // calificar a mano una respuesta abierta (y recalcular la nota del intento)
  API['POST /api/prueba/calificar'] = async ({ u, b }) => {
    const it = q1('select * from qz_intentos where id=?', +b.intento_id); if (!it) throw 404; const e = examen(it.examen_id); if (!e || !esStaff(u) || !aulaDe(u, e.aula_id)) throw 403;
    const p = q1('select * from qz_preguntas where id=?', +b.pregunta_id); if (!p || p.examen_id !== e.id) throw 404;
    const pts = Math.max(0, Math.min(p.puntos, +b.puntos || 0));
    run('update qz_respuestas set correcta=?, puntos=? where intento_id=? and pregunta_id=?', pts > 0 ? 1 : 0, pts, it.id, p.id);
    return recalcular(it.id);
  };

  function recalcular(intentoId) {
    const it = q1('select * from qz_intentos where id=?', intentoId), e = examen(it.examen_id);
    const puntaje = q1('select coalesce(sum(puntos),0) s from qz_respuestas where intento_id=?', intentoId).s;
    const ids = J(it.orden, []); const total = totalDe(ids);
    const pend = q1(`select count(*) n from qz_respuestas r join qz_preguntas p on p.id=r.pregunta_id where r.intento_id=? and p.tipo='abierta' and r.correcta is null`, intentoId).n;
    const nota = total > 0 ? Math.round(puntaje / total * e.nota_max * 100) / 100 : 0;
    const estado = pend > 0 ? 'entregado' : 'calificado';
    run('update qz_intentos set puntaje=?, total=?, nota=?, estado=? where id=?', puntaje, total, nota, estado, intentoId);
    return { puntaje, total, nota, estado, pendientes: pend };
  }

  // ---------- Alumno / familia: rendir ----------
  API['GET /api/prueba/mios'] = async ({ u }) => {
    if (esStaff(u)) throw 403; const aulas = misAulas(u); if (!aulas.length) return { examenes: [] };
    const es = q(`select e.*, c.nombre curso, x.nombre aula from qz_examenes e left join cursos c on c.id=e.curso_id join aulas x on x.id=e.aula_id where e.publicado=1 and e.aula_id in (${aulas.map(() => '?').join(',')}) order by e.id desc`, ...aulas);
    return { examenes: es.map(e => {
      const alId = alumnoEnAula(u, e.aula_id);
      const intentos = alId ? q("select id, estado, nota, fin from qz_intentos where examen_id=? and alumno_id=? and estado!='en_curso' order by id desc", e.id, alId) : [];
      const enCurso = alId ? q1("select id from qz_intentos where examen_id=? and alumno_id=? and estado='en_curso' order by id desc", e.id, alId) : null;
      const mejor = intentos.length ? Math.max(...intentos.map(i => i.nota ?? 0)) : null;
      const ultimo = intentos.length ? intentos[0].id : null;
      const nPreg = q1('select count(*) n from qz_preguntas where examen_id=?', e.id).n;
      const mostrar = e.n_mostrar && e.n_mostrar < nPreg ? e.n_mostrar : nPreg;
      return { id: e.id, titulo: e.titulo, descripcion: e.descripcion, curso: e.curso, aula: e.aula, minutos: e.minutos, nota_max: e.nota_max,
        nPreguntas: mostrar, intentos_max: e.intentos_max, usados: intentos.length, mejor, ultimo, enCurso: enCurso ? enCurso.id : null,
        puede: nPreg > 0 && intentos.length < e.intentos_max }; }) };
  };
  API['POST /api/prueba/empezar'] = async ({ u, b }) => {
    const e = examen(b.examen_id); if (!e || !e.publicado) throw 404;
    const alId = alumnoEnAula(u, e.aula_id); if (!alId) throw 403;
    const yaEnCurso = q1("select * from qz_intentos where examen_id=? and alumno_id=? and estado='en_curso' order by id desc", e.id, alId);
    if (yaEnCurso) return { intento_id: yaEnCurso.id };
    const usados = q1("select count(*) n from qz_intentos where examen_id=? and alumno_id=? and estado!='en_curso'", e.id, alId).n;
    if (usados >= e.intentos_max) throw 'Ya usaste todos tus intentos en este examen';
    let ids = q('select id from qz_preguntas where examen_id=? order by orden, id', e.id).map(r => r.id);
    if (!ids.length) throw 'Este examen aún no tiene preguntas';
    if (e.mezclar) ids = baraja(ids);
    if (e.n_mostrar && e.n_mostrar < ids.length) ids = ids.slice(0, e.n_mostrar);
    const id = run('insert into qz_intentos(examen_id, alumno_id, inicio, estado, orden) values(?,?,?,?,?)', e.id, alId, ahora(), 'en_curso', JSON.stringify(ids)).lastInsertRowid;
    return { intento_id: id };
  };
  // segundos restantes del temporizador (0 si no tiene límite)
  function restante(e, it) { if (!e.minutos) return null; const fin = new Date(it.inicio.replace(' ', 'T') + 'Z').getTime() + e.minutos * 60000; return Math.max(0, Math.round((fin - Date.now()) / 1000)); }
  API['GET /api/prueba/rendir'] = async ({ u, url }) => {
    const it = q1('select * from qz_intentos where id=?', +url.searchParams.get('intento')); if (!it) throw 404; const e = examen(it.examen_id);
    const alId = alumnoEnAula(u, e.aula_id); if (!alId || it.alumno_id !== alId) throw 403;
    const ids = J(it.orden, []); const mapa = Object.fromEntries(preguntasDe(e.id).map(p => [p.id, p]));
    const resp = Object.fromEntries(q('select pregunta_id, respuesta from qz_respuestas where intento_id=?', it.id).map(r => [r.pregunta_id, r.respuesta]));
    const preguntas = ids.map(id => mapa[id]).filter(Boolean).map(p => ({ id: p.id, tipo: p.tipo, enunciado: p.enunciado, opciones: p.tipo === 'opcion' ? p.opciones : (p.tipo === 'vf' ? ['V', 'F'] : []), puntos: p.puntos, respuesta: resp[p.id] ?? null }));
    return { examen: { id: e.id, titulo: e.titulo, minutos: e.minutos, nota_max: e.nota_max }, intento: { id: it.id, estado: it.estado }, segundos: restante(e, it), preguntas };
  };
  API['POST /api/prueba/responder'] = async ({ u, b }) => {
    const it = q1('select * from qz_intentos where id=?', +b.intento_id); if (!it) throw 404; const e = examen(it.examen_id);
    const alId = alumnoEnAula(u, e.aula_id); if (!alId || it.alumno_id !== alId) throw 403;
    if (it.estado !== 'en_curso') throw 'Este intento ya fue entregado';
    const ids = J(it.orden, []); if (!ids.includes(+b.pregunta_id)) throw 404;
    const r = limpio(b.respuesta, 600);
    run(`insert into qz_respuestas(intento_id, pregunta_id, respuesta) values(?,?,?) on conflict(intento_id, pregunta_id) do update set respuesta=excluded.respuesta`, it.id, +b.pregunta_id, r);
    return { ok: 1, segundos: restante(e, it) };
  };
  API['POST /api/prueba/entregar'] = async ({ u, b }) => {
    const it = q1('select * from qz_intentos where id=?', +b.intento_id); if (!it) throw 404; const e = examen(it.examen_id);
    const alId = alumnoEnAula(u, e.aula_id); if (!alId || it.alumno_id !== alId) throw 403;
    if (it.estado !== 'en_curso') return resultadoDe(it, e, alId);
    const ids = J(it.orden, []); const mapa = Object.fromEntries(preguntasDe(e.id).map(p => [p.id, p]));
    const resp = Object.fromEntries(q('select pregunta_id, respuesta from qz_respuestas where intento_id=?', it.id).map(r => [r.pregunta_id, r.respuesta]));
    for (const id of ids) { const p = mapa[id]; if (!p) continue; const rsp = resp[id] ?? '';
      let ok = null, pts = 0;
      if (p.tipo === 'opcion' || p.tipo === 'vf') { ok = norm(rsp) === norm(p.correcta) && rsp !== '' ? 1 : 0; pts = ok ? p.puntos : 0; }
      else if (p.tipo === 'corta') { ok = rsp !== '' && norm(rsp) === norm(p.correcta) ? 1 : 0; pts = ok ? p.puntos : 0; }
      else { ok = null; pts = 0; }                                             // abierta: la califica el docente
      run(`insert into qz_respuestas(intento_id, pregunta_id, respuesta, correcta, puntos) values(?,?,?,?,?) on conflict(intento_id, pregunta_id) do update set respuesta=excluded.respuesta, correcta=excluded.correcta, puntos=excluded.puntos`, it.id, id, rsp, ok, pts);
    }
    run("update qz_intentos set fin=? where id=?", ahora(), it.id);
    recalcular(it.id);                                                          // el docente ve las abiertas pendientes en su panel
    return resultadoDe(q1('select * from qz_intentos where id=?', it.id), e, alId);
  };
  function resultadoDe(it, e, alId) {
    const mapa = Object.fromEntries(preguntasDe(e.id).map(p => [p.id, p]));
    const resp = Object.fromEntries(q('select * from qz_respuestas where intento_id=?', it.id).map(r => [r.pregunta_id, r]));
    const ids = J(it.orden, []);
    const detalle = ids.map(id => { const p = mapa[id]; if (!p) return null; const r = resp[id] || {};
      return { enunciado: p.enunciado, tipo: p.tipo, tuya: r.respuesta ?? '', correcta: p.tipo === 'abierta' ? '' : p.correcta, bien: r.correcta, puntos: r.puntos || 0, maxPuntos: p.puntos }; }).filter(Boolean);
    const historial = q("select id, nota, fin, estado from qz_intentos where examen_id=? and alumno_id=? and estado!='en_curso' order by id desc", e.id, alId);
    return { examen: { id: e.id, titulo: e.titulo, nota_max: e.nota_max }, intento: { id: it.id, estado: it.estado, puntaje: it.puntaje, total: it.total, nota: it.nota }, detalle, historial };
  }
  API['GET /api/prueba/resultado'] = async ({ u, url }) => {
    const it = q1('select * from qz_intentos where id=?', +url.searchParams.get('intento')); if (!it) throw 404; const e = examen(it.examen_id);
    if (esStaff(u)) { if (!aulaDe(u, e.aula_id)) throw 403; return resultadoDe(it, e, it.alumno_id); }
    const alId = alumnoEnAula(u, e.aula_id); if (!alId || it.alumno_id !== alId) throw 403;
    if (it.estado === 'en_curso') throw 'Este examen aún no lo entregas';
    return resultadoDe(it, e, alId);
  };
  return { API };
}
module.exports = { crear };
