// 👨‍👩‍👧 Familia ↔ docente: «Enterado» en los comunicados, justificar faltas desde el celular, mensajes y pedidos de reunión,
// y la lista de familias conectadas (con sus correos) para el docente.
// Cada familia solo ve y escribe sobre su propio hijo; cada docente solo ve a las familias de sus aulas.
function crear({ db, q, q1, run, aulaDe, veAlumno, esStaff, limpio, hoy, avisar, avisarYa = () => {}, pushUsuario }) {
  db.exec(`create table if not exists justificaciones (id integer primary key, alumno_id integer, padre_id integer, fecha text, motivo text, estado text default 'pendiente', creado text default (datetime('now')), revisado text);
  create table if not exists mensajes (id integer primary key, alumno_id integer, padre_id integer, docente_id integer, tipo text, texto text, respuesta text, creado text default (datetime('now')), respondido text, leido_docente text);
  create index if not exists ju_al on justificaciones(alumno_id, estado); create index if not exists me_doc on mensajes(docente_id, id); create index if not exists me_pa on mensajes(padre_id, id);`);
  try { db.exec("alter table mensajes add column de text default 'padre'"); } catch (e) {} // quién inició el mensaje: 'padre' (lo habitual) o 'docente' (cuando la docente escribe a la familia desde la ficha)
  const aulaDeAlumno = id => q1('select x.* from alumnos a join aulas x on x.id=a.aula_id where a.id=?', +id);
  // 👩‍🏫 Docentes del alumno: el tutor del aula + los docentes de área asignados por cobertura. El padre elige a cuál escribir.
  const docentesDeAula = au => {
    if (!au) return []; const out = [], vistos = new Set();
    const add = id => { if (!id || vistos.has(id)) return; vistos.add(id); const d = q1("select id, nombre, especialidad from usuarios where id=? and activo=1 and rol='docente'", id); if (d) out.push({ id: d.id, nombre: d.nombre, especialidad: d.especialidad || '', tutor: id === au.docente_id }); };
    add(au.docente_id);
    for (const r of q('select usuario_id from cobertura where aula_id=?', au.id)) add(r.usuario_id);
    return out;
  };
  const pila = n => String(n || '').trim().split(/\s+/)[0] || '';
  const esPadre = u => ['padre', 'alumno'].includes(u.rol);
  const avisarDocente = (did, titulo, cuerpo) => pushUsuario(did, { title: titulo, body: cuerpo, url: '/#/inicio', icon: '/icono-192.png', tag: 'profetok-docente', vibrate: [120, 80, 120, 80, 320] }).catch(() => {});
  // 💼 ¿Este usuario debe ver los mensajes «para Secretaría»? Solo la secretaria; la dirección solo si no hay secretaria; el docente solo si no hay ni secretaria ni dirección (respaldo para que nunca se pierdan).
  const veSecretaria = u => {
    if (u.rol === 'secretaria') return true;
    const haySec = q1("select count(*) n from usuarios where colegio_id=? and rol='secretaria' and activo=1", u.colegio_id).n;
    if (u.rol === 'director') return !haySec;
    const hayDir = q1("select count(*) n from usuarios where colegio_id=? and rol='director' and activo=1", u.colegio_id).n;
    return !haySec && !hayDir;
  };
  const API = {};

  // --- comunicados: «Enterado» ---
  API['POST /api/comunicado-leido'] = async ({ u, b }) => {
    const c = q1('select * from comunicados where id=?', +b.id); if (!c) throw 404;
    const mio = q1('select 1 from familia f join alumnos a on a.id=f.alumno_id where f.padre_id=? and (a.aula_id=? or (? is null and a.colegio_id=?))', u.id, c.aula_id, c.aula_id, c.colegio_id); if (!mio) throw 403;
    run('insert or ignore into leidos(comunicado_id, usuario_id) values(?,?)', c.id, u.id); return { ok: 1 };
  };
  API['GET /api/comunicados'] = async ({ u, url }) => {
    const a = aulaDe(u, url.searchParams.get('aula')); if (!a) throw 403;
    const fam = q("select distinct u.id, u.nombre from familia f join usuarios u on u.id=f.padre_id join alumnos al on al.id=f.alumno_id where al.aula_id=? and u.rol='padre'", a.id);
    return { familias: fam.length, comunicados: q('select * from comunicados where aula_id=? order by id desc limit 30', a.id).map(c => { const l = new Set(q('select usuario_id from leidos where comunicado_id=?', c.id).map(x => x.usuario_id)); return { ...c, leidos: fam.filter(f => l.has(f.id)).length, faltan: fam.filter(f => !l.has(f.id)).map(f => f.nombre) }; }) };
  };
  // --- familias conectadas del aula (para escribirles) ---
  API['GET /api/familias'] = async ({ u, url }) => {
    const a = aulaDe(u, url.searchParams.get('aula')); if (!a) throw 403;
    return { familias: q("select u.id, u.nombre, u.email, u.telefono, f.parentesco, al.nombres || ' ' || coalesce(al.apellidos,'') alumno, coalesce(u.no_correo,0) no_correo from familia f join usuarios u on u.id=f.padre_id join alumnos al on al.id=f.alumno_id where al.aula_id=? and u.rol='padre' and u.activo=1 order by al.apellidos, al.nombres", a.id),
      sinFamilia: q('select al.id, al.nombres, al.apellidos from alumnos al where al.aula_id=? and not exists (select 1 from familia f join usuarios u on u.id=f.padre_id where f.alumno_id=al.id and u.rol=\'padre\') order by al.apellidos', a.id) };
  };
  // --- justificar faltas ---
  API['POST /api/justificar'] = async ({ u, b }) => {
    if (!esPadre(u) || !veAlumno(u, b.alumno_id)) throw 403; const fecha = /^\d{4}-\d{2}-\d{2}$/.test(b.fecha || '') ? b.fecha : null; if (!fecha) throw 'Elige la fecha';
    const dif = (new Date(fecha + 'T12:00:00') - new Date(hoy() + 'T12:00:00')) / 864e5; if (dif > 30 || dif < -60) throw 'Elige una fecha cercana (hasta 30 días antes o 2 meses atrás)';
    const motivo = limpio(b.motivo, 500); if (motivo.length < 4) throw 'Cuéntale a la docente el motivo';
    if (q1("select 1 from justificaciones where alumno_id=? and fecha=? and estado='pendiente'", +b.alumno_id, fecha)) throw 'Ya enviaste una justificación para ese día';
    const id = run('insert into justificaciones(alumno_id, padre_id, fecha, motivo) values(?,?,?,?)', +b.alumno_id, u.id, fecha, motivo).lastInsertRowid;
    const au = aulaDeAlumno(b.alumno_id), al = q1('select nombres from alumnos where id=?', +b.alumno_id); if (au?.docente_id) avisarDocente(au.docente_id, `📝 Justificación de ${pila(al.nombres)}`, fecha > hoy() ? `La familia avisa que faltará el ${fecha}: ${motivo.slice(0, 80)}` : `La familia justificó la falta del ${fecha}: ${motivo.slice(0, 80)}`);
    return { id };
  };
  API['POST /api/justificacion'] = async ({ u, b }) => {
    const j = q1('select * from justificaciones where id=?', +b.id); if (!j || !esStaff(u) || !veAlumno(u, j.alumno_id)) throw 403;
    const ok = !!b.aprobar; run("update justificaciones set estado=?, revisado=datetime('now') where id=?", ok ? 'aprobada' : 'rechazada', j.id);
    if (ok) { const au = aulaDeAlumno(j.alumno_id); run("insert into asistencia(aula_id, alumno_id, fecha, estado) values(?,?,?,'J') on conflict(alumno_id, fecha) do update set estado='J'", au.id, j.alumno_id, j.fecha); }
    avisar('justificacion', j.alumno_id, { aprobada: ok, fecha: j.fecha }, 'just|' + j.id); return { ok: 1 };
  };
  // --- mensajes y pedidos de reunión ---
  API['POST /api/mensaje'] = async ({ u, b }) => {
    if (!esPadre(u) || !veAlumno(u, b.alumno_id)) throw 403; const texto = limpio(b.texto, 1500); if (texto.length < 3) throw 'Escribe tu mensaje';
    const au = aulaDeAlumno(b.alumno_id); if (!au?.docente_id) throw 'El aula aún no tiene docente asignado';
    if (q1("select count(*) n from mensajes where padre_id=? and creado>datetime('now','-1 day')", u.id).n >= 10) throw 'Enviaste muchos mensajes hoy. Espera la respuesta de la docente 🙂';
    const tipo = ['reunion', 'secretaria'].includes(b.tipo) ? b.tipo : 'mensaje';
    // 👩‍🏫 ¿a qué docente? el padre puede elegir entre los docentes del alumno; si no elige o no es válido, va al tutor del aula.
    const docs = docentesDeAula(au), elegido = docs.find(d => d.id === +b.docente_id); const destDoc = (tipo !== 'secretaria' && elegido) ? elegido.id : au.docente_id;
    const id = run('insert into mensajes(alumno_id, padre_id, docente_id, tipo, texto) values(?,?,?,?,?)', +b.alumno_id, u.id, destDoc, tipo, texto).lastInsertRowid;
    const al = q1('select nombres from alumnos where id=?', +b.alumno_id);
    if (tipo === 'secretaria') { // va SOLO a la secretaría; si no hay, a la dirección; si tampoco, al docente (para que nunca se pierda)
      const secs = q("select id from usuarios where colegio_id=? and rol='secretaria' and activo=1", au.colegio_id);
      const dest = secs.length ? secs : q("select id from usuarios where colegio_id=? and rol='director' and activo=1", au.colegio_id);
      if (dest.length) dest.forEach(s => avisarDocente(s.id, `💼 Mensaje para Secretaría · ${pila(al.nombres)}`, texto.slice(0, 120)));
      else avisarDocente(au.docente_id, `💼 Mensaje para Secretaría · ${pila(al.nombres)}`, texto.slice(0, 120));
    } else avisarDocente(destDoc, tipo === 'reunion' ? `📅 Pedido de reunión · ${pila(al.nombres)}` : `💬 Mensaje de la familia de ${pila(al.nombres)}`, texto.slice(0, 120));
    return { id };
  };
  API['POST /api/mensaje-responder'] = async ({ u, b }) => {
    const m = q1('select * from mensajes where id=?', +b.id); if (!m || !esStaff(u) || !veAlumno(u, m.alumno_id)) throw 403; const r = limpio(b.texto, 1500); if (r.length < 2) throw 'Escribe tu respuesta';
    run("update mensajes set respuesta=?, respondido=datetime('now'), leido_docente=coalesce(leido_docente, datetime('now')) where id=?", r, m.id);
    avisarYa('respuesta', m.alumno_id, { padre: m.padre_id }, 'resp|' + m.id + '|' + Date.now(), m.padre_id); return { ok: 1 }; // suena al instante en el celular del padre (como un chat)
  };
  // ✓ marcar como leído: silencia el parpadeo de una familia sin tener que responder (ej. un «hola» o algo ya resuelto por WhatsApp)
  API['POST /api/mensaje-leido'] = async ({ u, b }) => {
    if (!esStaff(u)) throw 403;
    if (b.id) { const m = q1('select alumno_id from mensajes where id=?', +b.id); if (!m || !veAlumno(u, m.alumno_id)) throw 403; run("update mensajes set leido_docente=coalesce(leido_docente, datetime('now')) where id=?", +b.id); return { ok: 1 }; }
    const aid = +b.alumno_id, pid = +b.padre_id; if (!aid || !veAlumno(u, aid)) throw 403; // toda la conversación de esa familia (padre+alumno)
    run("update mensajes set leido_docente=coalesce(leido_docente, datetime('now')) where alumno_id=? and padre_id=? and respuesta is null", aid, pid); return { ok: 1 };
  };
  // ✍️ el docente (o secretaría/dirección) INICIA la conversación con la familia desde la ficha del alumno
  API['POST /api/mensaje-docente'] = async ({ u, b }) => {
    if (!esStaff(u) || !veAlumno(u, b.alumno_id)) throw 403; const texto = limpio(b.texto, 1500); if (texto.length < 2) throw 'Escribe tu mensaje';
    const padres = q("select u.id from familia f join usuarios u on u.id=f.padre_id where f.alumno_id=? and u.rol='padre' and u.activo=1", +b.alumno_id);
    if (!padres.length) throw 'Este alumno aún no tiene una familia vinculada';
    const id = run("insert into mensajes(alumno_id, padre_id, docente_id, tipo, texto, de, respondido) values(?,?,?,?,?, 'docente', datetime('now'))", +b.alumno_id, null, u.id, 'mensaje', texto).lastInsertRowid;
    for (const p of padres) avisarYa('mensajedoc', +b.alumno_id, {}, 'docmsg|' + id + '|' + p.id, p.id); // al instante a cada apoderado
    return { id };
  };
  // conversación del alumno para el docente (ambos lados del canal)
  API['GET /api/mensajes-alumno'] = async ({ u, url }) => {
    const aid = +url.searchParams.get('alumno'); if (!esStaff(u) || !veAlumno(u, aid)) throw 403;
    return { mensajes: q("select id, tipo, texto, respuesta, creado, respondido, coalesce(de,'padre') de from mensajes where alumno_id=? order by id desc limit 40", aid),
      familia: q("select u.id, u.nombre from familia f join usuarios u on u.id=f.padre_id where f.alumno_id=? and u.rol='padre' and u.activo=1", aid) };
  };
  // bandeja del docente: justificaciones pendientes y mensajes
  API['GET /api/bandeja'] = async ({ u }) => {
    if (!esStaff(u)) throw 403; const verTodo = u.rol === 'director' || u.rol === 'secretaria';
    const aulas = q(verTodo ? 'select id from aulas where colegio_id=?' : 'select id from aulas where docente_id=?', verTodo ? u.colegio_id : u.id).map(a => a.id);
    const enA = aulas.length ? `(${aulas.join(',')})` : '(0)';
    // Los mensajes «para Secretaría» los ve SOLO la secretaria; la dirección solo si no hay secretaria; el docente solo si no hay ni secretaria ni dirección.
    const filtroSec = veSecretaria(u) ? '' : " and coalesce(m.tipo,'mensaje') <> 'secretaria'";
    const just = q(`select j.*, a.nombres, a.apellidos, p.nombre padre from justificaciones j join alumnos a on a.id=j.alumno_id join usuarios p on p.id=j.padre_id where a.aula_id in ${enA} and j.estado='pendiente' order by j.id desc limit 50`);
    // Dirección/secretaría: todos los mensajes de sus aulas. Docente: SOLO los dirigidos a él (como tutor o como docente de área por cobertura).
    const msj = verTodo
      ? q(`select m.*, a.nombres, a.apellidos, au.nombre aula, p.nombre padre, p.telefono from mensajes m join alumnos a on a.id=m.alumno_id left join aulas au on au.id=a.aula_id join usuarios p on p.id=m.padre_id where a.aula_id in ${enA}${filtroSec} order by (m.respuesta is null) desc, m.id desc limit 50`)
      : q(`select m.*, a.nombres, a.apellidos, au.nombre aula, p.nombre padre, p.telefono from mensajes m join alumnos a on a.id=m.alumno_id left join aulas au on au.id=a.aula_id join usuarios p on p.id=m.padre_id where m.docente_id=?${filtroSec} order by (m.respuesta is null) desc, m.id desc limit 50`, u.id);
    return { justificaciones: just, mensajes: msj, pendientes: just.length + msj.filter(m => !m.respuesta && !m.leido_docente).length };
  };
  // lo que ve la familia en la ficha de su hijo
  API['GET /api/familia-extra'] = async ({ u, url }) => {
    const aid = +url.searchParams.get('alumno'); if (!veAlumno(u, aid)) throw 403;
    const auX = aulaDeAlumno(aid); const tieneSec = auX ? q1("select count(*) n from usuarios where colegio_id=? and rol='secretaria' and activo=1", auX.colegio_id).n : 0;
    return { secretaria: tieneSec > 0, docentes: docentesDeAula(auX), leidos: q('select comunicado_id from leidos where usuario_id=?', u.id).map(x => x.comunicado_id),
      faltas: q("select s.fecha, s.estado, (select estado from justificaciones j where j.alumno_id=s.alumno_id and j.fecha=s.fecha order by id desc limit 1) just from asistencia s where s.alumno_id=? and s.estado in ('F','J') and s.fecha>=date('now','-30 days') order by s.fecha desc", aid),
      // Canal privado docente ↔ apoderado (hablan del alumno): cada apoderado ve solo SU conversación; el historial queda guardado, no se borra en el uso normal.
      mensajes: esPadre(u) ? q("select m.id, m.tipo, m.texto, m.respuesta, m.creado, m.respondido, coalesce(m.de,'padre') de, d.nombre docenteNombre, d.especialidad docenteEsp from mensajes m left join usuarios d on d.id=m.docente_id where m.alumno_id=? and (m.padre_id=? or (coalesce(m.de,'padre')='docente' and m.padre_id is null)) order by m.id desc limit 40", aid, u.id) : [] };
  };
  return { API };
}
module.exports = { crear };
