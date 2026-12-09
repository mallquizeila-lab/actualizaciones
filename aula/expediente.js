// 🗂️ Expediente integral del alumno («gemelo digital»): reúne en una línea de tiempo lo que ProfeTok YA guarda
// (notas, asistencia, bitácora, riesgo) + un SEGUIMIENTO socioemocional que escribe el docente/tutor.
// Ley 29733: el seguimiento es dato sensible de menores. Se guarda CIFRADO (AES-256-GCM), solo lo ven docente/director/dueño
// (NO la secretaria, NO las familias) y nunca sale hacia ninguna IA ni a terceros. Cada acción queda en auditoría.
const crypto = require('crypto');
function crear({ db, q, q1, run, limpio, veAlumno, audit = () => {}, getS, E, riesgo }) {
  db.exec(`create table if not exists seguimiento (
    id integer primary key,
    alumno_id integer,
    autor_id integer,
    fecha text,
    categoria text,
    nota_cifrada text,
    plan_cifrado text,
    creado text default (datetime('now'))
  );
  create index if not exists seg_al on seguimiento(alumno_id);`);

  // 🔐 Clave de cifrado: preferimos AULA_EXP_KEY del entorno (fuera de la base = protege contra robo del archivo .db).
  // Si no está, derivamos de un secreto propio del servidor (sigue cifrado en reposo; menos fuerte si roban TODO el servidor).
  let _key = null;
  const clave = () => {
    if (_key) return _key;
    const base = String(E.AULA_EXP_KEY || '').trim() || (getS && getS('exp_secreto')) || (() => { const s = crypto.randomBytes(32).toString('hex'); try { getS && run('insert into ajustes(k,v) values(?,?) on conflict(k) do update set v=excluded.v', 'exp_secreto', JSON.stringify(s)); } catch (e) {} return s; })();
    _key = crypto.scryptSync(String(base), 'profetok-expediente-v1', 32);
    return _key;
  };
  const cifrar = (txt) => {
    txt = String(txt || ''); if (!txt) return '';
    const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', clave(), iv);
    const e = Buffer.concat([c.update(txt, 'utf8'), c.final()]);
    return Buffer.concat([iv, c.getAuthTag(), e]).toString('base64');
  };
  const descifrar = (b64) => {
    if (!b64) return '';
    try { const raw = Buffer.from(b64, 'base64'); const iv = raw.subarray(0, 12), tag = raw.subarray(12, 28), e = raw.subarray(28);
      const d = crypto.createDecipheriv('aes-256-gcm', clave(), iv); d.setAuthTag(tag); return Buffer.concat([d.update(e), d.final()]).toString('utf8');
    } catch (err) { return '⚠️ (no se pudo descifrar: cambió la clave del servidor)'; }
  };

  const CATS = ['emocional', 'familiar', 'conducta', 'salud', 'apoyo', 'logro'];
  const puede = u => ['docente', 'director', 'dueno'].includes(u.rol); // la secretaria NO ve el seguimiento socioemocional
  const API = {};

  // Expediente completo: resumen + línea de tiempo unificada + seguimiento (descifrado)
  API['GET /api/expediente'] = async ({ u, url }) => {
    const aid = +url.searchParams.get('alumno'); if (!puede(u) || !veAlumno(u, aid)) throw 403;
    const al = q1('select id, nombres, apellidos, aula_id from alumnos where id=?', aid); if (!al) throw 404;
    audit(u.id, 'ver expediente', 'alumno ' + aid);
    const r = riesgo(aid);
    const linea = [];
    for (const n of q("select e.titulo, e.fecha, c.nombre curso, n.valor from notas n join evaluaciones e on e.id=n.evaluacion_id left join cursos c on c.id=e.curso_id where n.alumno_id=? and n.valor is not null and n.valor<>'' order by e.fecha desc limit 40", aid))
      linea.push({ tipo: 'nota', fecha: n.fecha, icono: '📊', texto: `${n.curso || 'Curso'}: ${n.titulo} → ${n.valor}` });
    for (const f of q("select fecha, estado from asistencia where alumno_id=? and estado in ('F','T','J') order by fecha desc limit 40", aid))
      linea.push({ tipo: 'asistencia', fecha: f.fecha, icono: f.estado === 'F' ? '🔴' : f.estado === 'T' ? '🟡' : '🔵', texto: { F: 'Falta', T: 'Tardanza', J: 'Falta justificada' }[f.estado] });
    for (const i of q('select fecha, tipo, descripcion from incidencias where alumno_id=? order by fecha desc limit 40', aid))
      linea.push({ tipo: 'bitacora', fecha: i.fecha, icono: i.tipo === 'logro' ? '🌟' : i.tipo === 'conducta' ? '⚠️' : '📒', texto: `${i.tipo}: ${i.descripcion}` });
    const seg = q('select s.id, s.fecha, s.categoria, s.nota_cifrada, s.plan_cifrado, u.nombre autor from seguimiento s left join usuarios u on u.id=s.autor_id where s.alumno_id=? order by s.fecha desc, s.id desc', aid)
      .map(s => ({ id: s.id, fecha: s.fecha, categoria: s.categoria, nota: descifrar(s.nota_cifrada), plan: descifrar(s.plan_cifrado), autor: s.autor || '' }));
    for (const s of seg) linea.push({ tipo: 'seguimiento', fecha: s.fecha, icono: { emocional: '💗', familiar: '🏠', conducta: '⚠️', salud: '🩺', apoyo: '🤝', logro: '🌟' }[s.categoria] || '📝', texto: `${s.categoria}: ${s.nota}` });
    linea.sort((a, b) => String(b.fecha || '').localeCompare(String(a.fecha || '')));
    return {
      alumno: { id: al.id, nombres: al.nombres, apellidos: al.apellidos, aula_id: al.aula_id },
      riesgo: r, categorias: CATS, seguimiento: seg, timeline: linea.slice(0, 120)
    };
  };

  // Nueva nota de seguimiento socioemocional (cifrada)
  API['POST /api/seguimiento'] = async ({ u, b }) => {
    const aid = +b.alumno_id; if (!puede(u) || !veAlumno(u, aid)) throw 403;
    const categoria = CATS.includes(b.categoria) ? b.categoria : 'apoyo';
    const nota = limpio(b.nota, 2000), plan = limpio(b.plan, 2000);
    if (!nota && !plan) throw 'Escribe la observación o el plan de apoyo';
    const fecha = /^\d{4}-\d{2}-\d{2}$/.test(b.fecha || '') ? b.fecha : new Date().toISOString().slice(0, 10);
    if (b.id) {
      const r = q1('select id from seguimiento where id=? and alumno_id=?', +b.id, aid); if (!r) throw 404;
      run('update seguimiento set categoria=?, nota_cifrada=?, plan_cifrado=?, fecha=? where id=?', categoria, cifrar(nota), cifrar(plan), fecha, r.id);
      audit(u.id, 'editar seguimiento', 'alumno ' + aid); return { id: r.id };
    }
    const id = run('insert into seguimiento(alumno_id, autor_id, fecha, categoria, nota_cifrada, plan_cifrado) values(?,?,?,?,?,?)', aid, u.id, fecha, categoria, cifrar(nota), cifrar(plan)).lastInsertRowid;
    audit(u.id, 'nuevo seguimiento', 'alumno ' + aid); return { id };
  };

  API['POST /api/seguimiento-borrar'] = async ({ u, b }) => {
    const r = q1('select * from seguimiento where id=?', +b.id); if (!r) throw 404; if (!puede(u) || !veAlumno(u, r.alumno_id)) throw 403;
    run('delete from seguimiento where id=?', r.id); audit(u.id, 'borrar seguimiento', 'alumno ' + r.alumno_id); return { ok: 1 };
  };

  return { API };
}
module.exports = { crear };
