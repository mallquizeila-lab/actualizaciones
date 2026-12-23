// 🎓 Multi-especialidad (CETPRO / institutos): Especialidad → Módulo → Curso, con avance por alumno.
// Cada alumno cursa UNA especialidad (ej. Computación); dentro avanza por módulos y cursos.
// Estado por (alumno, curso): 'pendiente' | 'en_proceso' | 'completado' (check verde). Costo S/ 0 (sin IA).
// La secretaria puede INSCRIBIR (asignar la especialidad del alumno); el contenido pedagógico
// (catálogo y marcar avance) lo gestiona el docente/director, no la secretaria.
function crear({ db, q, q1, run, limpio, aulaDe, veAlumno, esStaff, avisar = () => null }) {
  db.exec(`
  create table if not exists esp_especialidad (
    id integer primary key, colegio_id integer, nombre text, descripcion text,
    orden integer default 0, estado text default 'publicado', creador_id integer,
    activo integer default 1, creado text default (datetime('now')), actualizado text default (datetime('now')));
  create table if not exists esp_modulo (
    id integer primary key, colegio_id integer, especialidad_id integer, nombre text,
    orden integer default 0, estado text default 'publicado', activo integer default 1,
    creado text default (datetime('now')));
  create table if not exists esp_curso (
    id integer primary key, colegio_id integer, modulo_id integer, nombre text,
    orden integer default 0, estado text default 'publicado', activo integer default 1,
    creado text default (datetime('now')));
  create table if not exists esp_progreso (
    alumno_id integer, curso_id integer, estado text default 'pendiente',
    inicio text, fin text, actualizado text default (datetime('now')),
    primary key (alumno_id, curso_id));
  create index if not exists esp_mod_esp on esp_modulo(especialidad_id);
  create index if not exists esp_cur_mod on esp_curso(modulo_id);
  create index if not exists esp_prog_al on esp_progreso(alumno_id);
  create table if not exists horario (
    id integer primary key, colegio_id integer, aula_id integer, dia integer,
    ini text, fin text, curso text, nota text, creado text default (datetime('now')));
  create index if not exists hor_aula on horario(aula_id);`);
  try { db.exec('alter table alumnos add column especialidad_id integer'); } catch (e) {} // 🎓 la especialidad que cursa el alumno

  const API = {};
  const GESTIONA = u => ['docente', 'director', 'dueno'].includes(u.rol); // gestiona catálogo y marca avance
  const ES_STAFF = u => esStaff(u); // incluye secretaria (puede inscribir)
  const ESTADOS = ['pendiente', 'en_proceso', 'completado'];
  const nom = (t, n = 80) => limpio(t, n);
  // 🔔 avisa al docente del grupo + a la dirección (sin avisar al propio autor de la acción)
  const avisarGrupo = (u, aula, texto) => {
    try {
      const dest = new Set();
      if (aula && aula.docente_id) dest.add(aula.docente_id);
      for (const d of q("select id from usuarios where colegio_id=? and rol='director' and activo=1", u.colegio_id)) dest.add(d.id);
      for (const id of dest) avisar(u.colegio_id, u.id, id, texto);
    } catch (e) {}
  };
  const nombreAlumno = id => { const a = q1('select nombres, apellidos from alumnos where id=?', id); return a ? ((a.apellidos || '') + ' ' + (a.nombres || '')).trim() : 'el alumno'; };

  // Catálogo completo del colegio (especialidades → módulos → cursos), solo lo activo.
  const catalogo = cid => {
    const esp = q('select id, nombre, descripcion, orden, estado from esp_especialidad where colegio_id=? and activo=1 order by orden, id', cid);
    const mods = q('select id, especialidad_id, nombre, orden, estado from esp_modulo where colegio_id=? and activo=1 order by orden, id', cid);
    const curs = q('select id, modulo_id, nombre, orden, estado from esp_curso where colegio_id=? and activo=1 order by orden, id', cid);
    return esp.map(e => ({ ...e, modulos: mods.filter(m => m.especialidad_id === e.id).map(m => ({ ...m, cursos: curs.filter(c => c.modulo_id === m.id) })) }));
  };

  // ¿este curso pertenece al colegio del usuario?
  const cursoDeColegio = (cid, cursoId) => q1('select c.id from esp_curso c where c.id=? and c.colegio_id=?', +cursoId, cid);
  // ¿este alumno es del colegio del usuario? (y, para docente, de un aula suya)
  const puedeAlumno = (u, alId) => { const al = q1('select id, colegio_id from alumnos where id=?', +alId); if (!al || al.colegio_id !== u.colegio_id) return false; return veAlumno(u, al.id); };

  // ---- catálogo (lectura) ----
  API['GET /api/especialidades'] = async ({ u }) => {
    if (!ES_STAFF(u) || !u.colegio_id) throw 403;
    return { especialidades: catalogo(u.colegio_id), gestiona: GESTIONA(u) };
  };

  // ---- CRUD especialidad ----
  API['POST /api/especialidad'] = async ({ u, b }) => {
    if (!GESTIONA(u) || !u.colegio_id) throw 403;
    if (b.id) { const e = q1('select id from esp_especialidad where id=? and colegio_id=?', +b.id, u.colegio_id); if (!e) throw 404;
      if (b.archivar) { run('update esp_especialidad set activo=0 where id=?', e.id); return { ok: 1, archivada: true }; } // borrado lógico (conserva historial)
      run("update esp_especialidad set nombre=coalesce(nullif(?,''),nombre), descripcion=?, orden=?, estado=?, actualizado=datetime('now') where id=?",
        nom(b.nombre), limpio(b.descripcion, 300), Number.isFinite(+b.orden) ? +b.orden : 0, ['borrador', 'publicado', 'archivado'].includes(b.estado) ? b.estado : 'publicado', e.id);
      return { id: e.id }; }
    const nombre = nom(b.nombre); if (!nombre) throw 'Escribe el nombre de la especialidad';
    if (q1('select 1 from esp_especialidad where colegio_id=? and activo=1 and lower(nombre)=lower(?)', u.colegio_id, nombre)) throw 'Ya tienes una especialidad con ese nombre';
    const orden = (q1('select max(orden) m from esp_especialidad where colegio_id=? and activo=1', u.colegio_id).m || 0) + 1;
    return { id: run('insert into esp_especialidad(colegio_id, nombre, descripcion, orden, estado, creador_id) values(?,?,?,?,?,?)', u.colegio_id, nombre, limpio(b.descripcion, 300), orden, 'publicado', u.id).lastInsertRowid };
  };

  // ---- CRUD módulo ----
  API['POST /api/modulo'] = async ({ u, b }) => {
    if (!GESTIONA(u) || !u.colegio_id) throw 403;
    if (b.id) { const m = q1('select id from esp_modulo where id=? and colegio_id=?', +b.id, u.colegio_id); if (!m) throw 404;
      if (b.archivar) { run('update esp_modulo set activo=0 where id=?', m.id); return { ok: 1, archivado: true }; }
      run("update esp_modulo set nombre=coalesce(nullif(?,''),nombre), orden=?, estado=? where id=?", nom(b.nombre), Number.isFinite(+b.orden) ? +b.orden : 0, ['borrador', 'publicado', 'archivado'].includes(b.estado) ? b.estado : 'publicado', m.id);
      return { id: m.id }; }
    const esp = q1('select id from esp_especialidad where id=? and colegio_id=? and activo=1', +b.especialidad_id, u.colegio_id); if (!esp) throw 'Especialidad no válida';
    const nombre = nom(b.nombre); if (!nombre) throw 'Escribe el nombre del módulo';
    const orden = (q1('select max(orden) m from esp_modulo where especialidad_id=? and activo=1', esp.id).m || 0) + 1;
    return { id: run('insert into esp_modulo(colegio_id, especialidad_id, nombre, orden, estado) values(?,?,?,?,?)', u.colegio_id, esp.id, nombre, orden, 'publicado').lastInsertRowid };
  };

  // ---- CRUD curso ----
  API['POST /api/curso-esp'] = async ({ u, b }) => {
    if (!GESTIONA(u) || !u.colegio_id) throw 403;
    if (b.id) { const c = q1('select id from esp_curso where id=? and colegio_id=?', +b.id, u.colegio_id); if (!c) throw 404;
      if (b.archivar) { run('update esp_curso set activo=0 where id=?', c.id); return { ok: 1, archivado: true }; }
      if (b.modulo_id) { const m = q1('select id from esp_modulo where id=? and colegio_id=? and activo=1', +b.modulo_id, u.colegio_id); if (!m) throw 'Módulo no válido'; run('update esp_curso set modulo_id=? where id=?', m.id, c.id); } // mover de módulo
      run("update esp_curso set nombre=coalesce(nullif(?,''),nombre), orden=?, estado=? where id=?", nom(b.nombre), Number.isFinite(+b.orden) ? +b.orden : 0, ['borrador', 'publicado', 'archivado'].includes(b.estado) ? b.estado : 'publicado', c.id);
      return { id: c.id }; }
    const m = q1('select id from esp_modulo where id=? and colegio_id=? and activo=1', +b.modulo_id, u.colegio_id); if (!m) throw 'Módulo no válido';
    const nombre = nom(b.nombre); if (!nombre) throw 'Escribe el nombre del curso';
    const orden = (q1('select max(orden) m from esp_curso where modulo_id=? and activo=1', m.id).m || 0) + 1;
    return { id: run('insert into esp_curso(colegio_id, modulo_id, nombre, orden, estado) values(?,?,?,?,?)', u.colegio_id, m.id, nombre, orden, 'publicado').lastInsertRowid };
  };

  // ---- sembrar el ejemplo de Computación (editable después) ----
  const SEMILLA = {
    Computación: {
      'Ofimática': ['Windows', 'Word', 'Excel', 'Access', 'PowerPoint'],
      'Diseño Gráfico': ['CorelDRAW', 'Illustrator', 'Photoshop', 'InDesign'],
      'Ensamblaje de PCs': ['Reparación (software)', 'Reparación (hardware)', 'Redes', 'Diagnóstico'],
    },
  };
  API['POST /api/esp-seed'] = async ({ u, b }) => {
    if (!GESTIONA(u) || !u.colegio_id) throw 403;
    const nombreEsp = Object.keys(SEMILLA)[0];
    if (q1('select 1 from esp_especialidad where colegio_id=? and activo=1 and lower(nombre)=lower(?)', u.colegio_id, nombreEsp)) throw 'Ya tienes la especialidad «' + nombreEsp + '». Puedes editarla a mano.';
    const eid = run('insert into esp_especialidad(colegio_id, nombre, descripcion, orden, estado, creador_id) values(?,?,?,?,?,?)', u.colegio_id, nombreEsp, 'Especialidad de ejemplo (puedes editarla).', 1, 'publicado', u.id).lastInsertRowid;
    let om = 0;
    for (const [mod, cursos] of Object.entries(SEMILLA[nombreEsp])) {
      const mid = run('insert into esp_modulo(colegio_id, especialidad_id, nombre, orden, estado) values(?,?,?,?,?)', u.colegio_id, eid, mod, ++om, 'publicado').lastInsertRowid;
      let oc = 0;
      for (const c of cursos) run('insert into esp_curso(colegio_id, modulo_id, nombre, orden, estado) values(?,?,?,?,?)', u.colegio_id, mid, c, ++oc, 'publicado');
    }
    return { id: eid, creado: true };
  };

  // ---- matriz de avance (vista docente) ----
  API['GET /api/esp-avance'] = async ({ u, url }) => {
    if (!ES_STAFF(u) || !u.colegio_id) throw 403;
    const a = aulaDe(u, url.searchParams.get('aula')); if (!a) throw 403;
    const cat = catalogo(u.colegio_id);
    const alumnos = q('select id, nombres, apellidos, especialidad_id from alumnos where aula_id=? order by apellidos, nombres', a.id);
    // especialidad seleccionada: la del filtro, si no la más común en el aula, si no la primera del catálogo
    let espId = +url.searchParams.get('especialidad') || 0;
    if (!cat.find(e => e.id === espId)) {
      const conteo = {}; for (const al of alumnos) if (al.especialidad_id) conteo[al.especialidad_id] = (conteo[al.especialidad_id] || 0) + 1;
      espId = +Object.entries(conteo).sort((x, y) => y[1] - x[1])[0]?.[0] || cat[0]?.id || 0;
    }
    const esp = cat.find(e => e.id === espId) || null;
    const cursoIds = esp ? esp.modulos.flatMap(m => m.cursos.map(c => c.id)) : [];
    const prog = {};
    if (alumnos.length && cursoIds.length) {
      const alIds = alumnos.map(a => a.id);
      const filas = q(`select alumno_id, curso_id, estado from esp_progreso where alumno_id in (${alIds.map(() => '?').join(',')}) and curso_id in (${cursoIds.map(() => '?').join(',')})`, ...alIds, ...cursoIds);
      for (const f of filas) (prog[f.alumno_id] = prog[f.alumno_id] || {})[f.curso_id] = f.estado;
    }
    return {
      aula: { id: a.id, nombre: a.nombre },
      especialidades: cat.map(e => ({ id: e.id, nombre: e.nombre })),
      especialidad: esp && { id: esp.id, nombre: esp.nombre, modulos: esp.modulos.map(m => ({ id: m.id, nombre: m.nombre, cursos: m.cursos.map(c => ({ id: c.id, nombre: c.nombre })) })) },
      alumnos: alumnos.map(al => ({ id: al.id, nombre: al.nombres, apellidos: al.apellidos || '', especialidad_id: al.especialidad_id || null, progreso: prog[al.id] || {} })),
      gestiona: GESTIONA(u),
    };
  };

  // ---- inscribir alumno en una especialidad (secretaria/docente/director) ----
  API['POST /api/alumno-especialidad'] = async ({ u, b }) => {
    if (!ES_STAFF(u) || !u.colegio_id) throw 403;
    if (!puedeAlumno(u, b.alumno_id)) throw 403;
    let eid = null;
    if (b.especialidad_id) { const e = q1('select id from esp_especialidad where id=? and colegio_id=? and activo=1', +b.especialidad_id, u.colegio_id); if (!e) throw 'Especialidad no válida'; eid = e.id; }
    run('update alumnos set especialidad_id=? where id=?', eid, +b.alumno_id);
    return { ok: 1, especialidad_id: eid };
  };

  // ---- marcar avance de un (alumno, curso) ----
  API['POST /api/progreso'] = async ({ u, b }) => {
    if (!GESTIONA(u) || !u.colegio_id) throw 403;
    if (!puedeAlumno(u, b.alumno_id)) throw 403;
    if (!cursoDeColegio(u.colegio_id, b.curso_id)) throw 'Curso no válido';
    const estado = ESTADOS.includes(b.estado) ? b.estado : 'pendiente';
    const ahora = new Date().toISOString();
    const prev = q1('select inicio from esp_progreso where alumno_id=? and curso_id=?', +b.alumno_id, +b.curso_id);
    const inicio = estado === 'pendiente' ? null : (prev?.inicio || ahora);
    const fin = estado === 'completado' ? ahora : null;
    run('insert into esp_progreso(alumno_id, curso_id, estado, inicio, fin, actualizado) values(?,?,?,?,?,?) on conflict(alumno_id, curso_id) do update set estado=excluded.estado, inicio=excluded.inicio, fin=excluded.fin, actualizado=excluded.actualizado',
      +b.alumno_id, +b.curso_id, estado, inicio, fin, ahora);
    return { ok: 1, estado };
  };

  // ---- avance del propio alumno (lo ve la familia, el alumno y el staff) ----
  // Devuelve su especialidad con módulos → cursos, el estado de cada curso y el % de avance.
  API['GET /api/mi-avance'] = async ({ u, url }) => {
    const al = q1('select id, colegio_id, especialidad_id, nombres, apellidos from alumnos where id=?', +url.searchParams.get('alumno'));
    if (!al) throw 404;
    if (!veAlumno(u, al.id)) throw 403; // familia/alumno: solo su hijo(a); staff según sus reglas
    if (!al.especialidad_id) return { especialidad: null };
    const esp = catalogo(al.colegio_id).find(e => e.id === al.especialidad_id);
    if (!esp) return { especialidad: null };
    const cursoIds = esp.modulos.flatMap(m => m.cursos.map(c => c.id));
    const prog = {};
    if (cursoIds.length) { const filas = q(`select curso_id, estado from esp_progreso where alumno_id=? and curso_id in (${cursoIds.map(() => '?').join(',')})`, al.id, ...cursoIds); for (const f of filas) prog[f.curso_id] = f.estado; }
    const modulos = esp.modulos.map(m => {
      const cursos = m.cursos.map(c => ({ id: c.id, nombre: c.nombre, estado: prog[c.id] || 'pendiente' }));
      const total = cursos.length, completados = cursos.filter(c => c.estado === 'completado').length, en_proceso = cursos.filter(c => c.estado === 'en_proceso').length;
      return { id: m.id, nombre: m.nombre, cursos, total, completados, en_proceso, pct: total ? Math.round(completados / total * 100) : 0 };
    });
    const total = cursoIds.length, completados = modulos.reduce((s, m) => s + m.completados, 0);
    return { especialidad: { id: esp.id, nombre: esp.nombre, modulos, total, completados, pct: total ? Math.round(completados / total * 100) : 0 } };
  };

  // ===== Centro de matrícula (secretaría/director, institutos): alumnos por carrera → turno → docente =====
  const MATRICULA = u => ['director', 'secretaria', 'dueno'].includes(u.rol); // quienes matriculan y mueven alumnos
  const TURNOS = ['mañana', 'tarde', 'noche'];

  // Datos del hub: catálogo de carreras (especialidades), grupos (aulas con su docente) y todos los alumnos del colegio.
  API['GET /api/matricula'] = async ({ u }) => {
    if (!MATRICULA(u) || !u.colegio_id) throw 403;
    const docs = {}; for (const d of q("select id, nombre from usuarios where colegio_id=? and rol='docente' and activo=1", u.colegio_id)) docs[d.id] = d.nombre;
    const nomDoc = a => (a.docente_nombre && a.docente_nombre.trim()) || docs[a.docente_id] || '';
    const aulas = q('select id, nombre, docente_id, docente_nombre from aulas where colegio_id=? and (vacacional is null or vacacional=0) order by nombre', u.colegio_id)
      .map(a => ({ id: a.id, nombre: a.nombre, docente: nomDoc(a) }));
    const alumnos = q('select al.id, al.nombres, al.apellidos, al.turno, al.especialidad_id, al.codigo_inst, al.aula_id, a.docente_id, a.docente_nombre from alumnos al left join aulas a on a.id=al.aula_id where al.colegio_id=? order by al.apellidos, al.nombres', u.colegio_id)
      .map(al => ({ id: al.id, nombres: al.nombres, apellidos: al.apellidos || '', turno: al.turno || '', especialidad_id: al.especialidad_id || null, codigo: al.codigo_inst || '', aula_id: al.aula_id || null, docente: nomDoc(al) }));
    return { especialidades: catalogo(u.colegio_id).map(e => ({ id: e.id, nombre: e.nombre })), aulas, alumnos, turnos: TURNOS };
  };

  // Mover un alumno a otro grupo (aula) = asignarle su docente.
  API['POST /api/matricular'] = async ({ u, b }) => {
    if (!MATRICULA(u) || !u.colegio_id) throw 403;
    const al = q1('select id, colegio_id, aula_id from alumnos where id=?', +b.alumno_id); if (!al || al.colegio_id !== u.colegio_id) throw 403;
    const au = q1('select id, nombre, docente_id from aulas where id=? and colegio_id=?', +b.aula_id, u.colegio_id); if (!au) throw 'Grupo no válido';
    const previo = al.aula_id || null;
    run('update alumnos set aula_id=? where id=?', au.id, al.id);
    if (au.id !== previo) avisarGrupo(u, au, `📥 ${u.nombre} matriculó a ${nombreAlumno(al.id)} en el grupo «${au.nombre}».`); // 🔔 aviso al docente + dirección
    return { ok: 1, aula_id: au.id };
  };

  // Cambiar el turno del alumno (mañana/tarde/noche o sin turno).
  API['POST /api/alumno-turno'] = async ({ u, b }) => {
    if (!MATRICULA(u) || !u.colegio_id) throw 403;
    const al = q1('select id, colegio_id from alumnos where id=?', +b.alumno_id); if (!al || al.colegio_id !== u.colegio_id) throw 403;
    const t = TURNOS.includes(b.turno) ? b.turno : null;
    run('update alumnos set turno=? where id=?', t, al.id);
    return { ok: 1, turno: t || '' };
  };

  // ===== Horario de clases por grupo (día → hora → curso) =====
  // Lo arma la secretaría/docente/director; lo ve el alumno y la familia (solo lectura).
  const horBloques = aid => q('select id, dia, ini, fin, curso, nota from horario where aula_id=? order by dia, ini', aid);

  API['GET /api/horario'] = async ({ u, url }) => {
    let aid = +url.searchParams.get('aula') || 0;
    if (aid) { if (!aulaDe(u, aid)) throw 403; }
    else { // por alumno: familia/alumno ven el horario del aula de su hijo(a)
      const al = q1('select id, aula_id from alumnos where id=?', +url.searchParams.get('alumno')); if (!al) throw 404;
      if (!veAlumno(u, al.id)) throw 403; aid = al.aula_id || 0;
    }
    return { aula_id: aid, bloques: aid ? horBloques(aid) : [], gestiona: !!(esStaff(u) && aulaDe(u, aid)) };
  };

  API['POST /api/horario'] = async ({ u, b }) => {
    if (!esStaff(u) || !u.colegio_id) throw 403;
    const a = aulaDe(u, b.aula_id); if (!a) throw 403;
    if (b.borrar) { run('delete from horario where id=? and aula_id=?', +b.borrar, a.id); avisarGrupo(u, a, `🕘 ${u.nombre} quitó una clase del horario del grupo «${a.nombre}».`); return { ok: 1, borrado: true }; }
    const dia = [1, 2, 3, 4, 5, 6, 7].includes(+b.dia) ? +b.dia : 1;
    const hhmm = s => /^\d{1,2}:\d{2}$/.test(s || '') ? s : '';
    const curso = limpio(b.curso, 60); if (!curso) throw 'Escribe el curso o la actividad';
    const nota = limpio(b.nota, 80);
    const avisoHor = () => avisarGrupo(u, a, `🕘 ${u.nombre} actualizó el horario del grupo «${a.nombre}».`); // 🔔 docente + dirección
    if (b.id) { const h = q1('select id from horario where id=? and aula_id=?', +b.id, a.id); if (!h) throw 404;
      run('update horario set dia=?, ini=?, fin=?, curso=?, nota=? where id=?', dia, hhmm(b.ini), hhmm(b.fin), curso, nota, h.id); avisoHor(); return { id: h.id }; }
    const nuevo = run('insert into horario(colegio_id, aula_id, dia, ini, fin, curso, nota) values(?,?,?,?,?,?,?)', u.colegio_id, a.id, dia, hhmm(b.ini), hhmm(b.fin), curso, nota).lastInsertRowid;
    avisoHor(); return { id: nuevo };
  };

  return { API, catalogo };
}
module.exports = { crear };
