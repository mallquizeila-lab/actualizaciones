// 🪪 Módulo «Carnets Institucionales»: la secretaría (o la dirección) administra, genera e imprime
// los carnets de TODA la institución desde un solo panel. Reutiliza alumnos/usuarios/porteria y su QR;
// solo agrega una tabla ligera de metadatos del carnet (estado, quién emitió/imprimió). Cada colegio ve lo suyo.
const crypto = require('crypto');
function crear({ db, q, q1, run, hoy, limpio, esStaff }) {
  db.exec('create table if not exists carnets (colegio_id integer, tipo text, persona_id integer, estado text default \'pendiente\', emitido_por integer, emitido_en text, impreso_en text, actualizado text, unique(colegio_id, tipo, persona_id))');
  const ROLN = { director: 'Director(a)', docente: 'Docente', secretaria: 'Secretaria' };
  // quién administra los carnets: secretaría/dirección (toda la institución) y el docente (SOLO los carnets de sus alumnos).
  const hayJefes = u => !!q1("select 1 from usuarios where colegio_id=? and rol in ('director','secretaria') and activo=1 and id<>?", u.colegio_id, u.id);
  const puede = u => esStaff(u) && u.colegio_id && (['secretaria', 'director', 'dueno'].includes(u.rol) || u.rol === 'docente');
  // 🎒 docente con dirección/secretaría en el colegio: su alcance se limita a los alumnos de SUS aulas (tutorías + coberturas). Un docente solo en el colegio administra todo, como antes.
  const scoped = u => u.rol === 'docente' && hayJefes(u);
  const misAulasSQL = u => `select id from aulas where docente_id=${+u.id} union select aula_id from cobertura where usuario_id=${+u.id}`;
  const guard = u => { if (!puede(u)) throw 'Este módulo lo administra la secretaría o la dirección'; };
  const estadoDe = (row, foto) => row?.estado === 'desactivado' ? 'desactivado' : row?.estado === 'emitido' ? 'emitido' : (foto ? 'listo' : 'pendiente');
  const API = {};

  // lista unificada de personas + estado de su carnet (con buscador y filtros)
  API['GET /api/carnets'] = async ({ u, url }) => {
    guard(u); const cid = u.colegio_id, P = url.searchParams;
    const tipo = (P.get('tipo') || 'todos').toLowerCase(), qy = limpio(P.get('q') || '', 40).toLowerCase(),
      grado = limpio(P.get('grado') || '', 20), seccion = limpio(P.get('seccion') || '', 10), est = (P.get('estado') || '').toLowerCase();
    const soloA = scoped(u); // docente: solo sus alumnos
    const meta = {}; for (const r of q('select tipo, persona_id, estado from carnets where colegio_id=?', cid)) meta[r.tipo + ':' + r.persona_id] = r;
    let out = [];
    if (tipo === 'todos' || tipo === 'alumno') {
      for (const a of q(`select a.id, a.nombres, a.apellidos, a.foto is not null as foto, a.codigo, x.id aulaId, x.grado, x.seccion, x.nivel, x.nombre aula from alumnos a join aulas x on x.id=a.aula_id where a.colegio_id=?${soloA ? ` and x.id in (${misAulasSQL(u)})` : ''} order by x.grado, x.seccion, a.apellidos, a.nombres`, cid))
        out.push({ tipo: 'alumno', id: a.id, nombre: ((a.nombres || '') + ' ' + (a.apellidos || '')).trim(), foto: !!a.foto, codigo: a.codigo || '', cargo: 'Alumno', aulaId: a.aulaId, grado: a.grado || '', seccion: a.seccion || '', nivel: a.nivel || '', aula: a.aula || '', estado: estadoDe(meta['alumno:' + a.id], a.foto) });
    }
    if (tipo !== 'alumno' && !soloA) {
      const roles = ['docente', 'director', 'secretaria'].includes(tipo) ? [tipo] : ['director', 'docente', 'secretaria'];
      for (const s of q(`select id, nombre, rol, carrera, foto is not null as foto, codigo from usuarios where colegio_id=? and rol in (${roles.map(() => '?').join(',')}) and activo=1 order by case rol when 'director' then 0 when 'secretaria' then 1 else 2 end, nombre`, cid, ...roles))
        out.push({ tipo: s.rol, id: s.id, nombre: s.nombre, foto: !!s.foto, codigo: s.codigo || '', cargo: ROLN[s.rol] || 'Personal', carrera: s.carrera || '', grado: '', seccion: '', nivel: '', estado: estadoDe(meta[s.rol + ':' + s.id], s.foto) });
    }
    if (qy) out = out.filter(p => p.nombre.toLowerCase().includes(qy));
    if (grado) out = out.filter(p => p.grado === grado);
    if (seccion) out = out.filter(p => p.seccion === seccion);
    if (est) out = out.filter(p => p.estado === est);
    return { total: out.length, lista: out.slice(0, 600) };
  };

  // tarjetas de resumen del panel
  API['GET /api/carnets/resumen'] = async ({ u }) => {
    guard(u); const cid = u.colegio_id, soloA = scoped(u);
    const fa = soloA ? ` and aula_id in (${misAulasSQL(u)})` : ''; // filtro de aulas del docente
    const inMisAlumnos = soloA ? ` and tipo='alumno' and persona_id in (select id from alumnos where colegio_id=${+cid} and aula_id in (${misAulasSQL(u)}))` : '';
    const nAl = q1('select count(*) n from alumnos where colegio_id=?' + fa, cid).n;
    const nAlF = q1('select count(*) n from alumnos where colegio_id=? and foto is not null' + fa, cid).n;
    const nSt = soloA ? 0 : q1("select count(*) n from usuarios where colegio_id=? and rol in ('director','docente','secretaria') and activo=1", cid).n;
    const nStF = soloA ? 0 : q1("select count(*) n from usuarios where colegio_id=? and rol in ('director','docente','secretaria') and activo=1 and foto is not null", cid).n;
    const desact = q1("select count(*) n from carnets where colegio_id=? and estado='desactivado'" + inMisAlumnos, cid).n;
    const emit = q1("select count(*) n from carnets where colegio_id=? and estado='emitido'" + inMisAlumnos, cid).n;
    const total = nAl + nSt, conFoto = nAlF + nStF;
    const grados = q(`select distinct x.grado g from aulas x where x.colegio_id=? and x.grado is not null and x.grado<>?${soloA ? ` and x.id in (${misAulasSQL(u)})` : ''} order by x.grado`, cid, '').map(r => r.g);
    const secciones = q(`select distinct x.seccion s from aulas x where x.colegio_id=? and x.seccion is not null and x.seccion<>?${soloA ? ` and x.id in (${misAulasSQL(u)})` : ''} order by x.seccion`, cid, '').map(r => r.s);
    const col = q1('select nombre, tipo, lema, logo is not null as logo, color from colegios where id=?', cid);
    return { total, alumnos: nAl, docentes: soloA ? 0 : q1("select count(*) n from usuarios where colegio_id=? and rol='docente' and activo=1", cid).n, personal: nSt, conFoto, sinFoto: total - conFoto, emitidos: emit, desactivados: desact, grados, secciones, colegio: col, soloAlumnos: soloA };
  };

  // ── Etapa 2: generar y editar el carnet desde el panel ──
  const ahora = () => new Date(Date.now() - 5 * 3600e3).toISOString().slice(0, 16).replace('T', ' ');
  // ubica a la persona (alumno o personal) dentro del colegio de quien administra
  const ubicar = (u, tipo, id) => {
    id = +id || 0;
    if (tipo === 'alumno') { const a = q1(`select id, codigo from alumnos where id=? and colegio_id=?${scoped(u) ? ` and aula_id in (${misAulasSQL(u)})` : ''}`, id, u.colegio_id); return a && { tabla: 'alumnos', pref: 'PT', id: a.id }; }
    if (!scoped(u) && ['docente', 'director', 'secretaria'].includes(tipo)) { const s = q1('select id, codigo from usuarios where id=? and colegio_id=? and rol=? and activo=1', id, u.colegio_id, tipo); return s && { tabla: 'usuarios', pref: 'PP', id: s.id }; }
    return null;
  };

  // 🔄 regenerar el QR: código nuevo al azar; el anterior deja de servir y el carnet impreso queda por reimprimir
  API['POST /api/carnets/qr'] = async ({ u, b }) => {
    guard(u); const tipo = String(b.tipo || '').toLowerCase(), p = ubicar(u, tipo, b.id); if (!p) throw 'No encontrado';
    let cod; for (let i = 0; i < 6; i++) { cod = p.pref + crypto.randomBytes(8).toString('base64url'); if (!q1(`select 1 from ${p.tabla} where colegio_id=? and codigo=? and id<>?`, u.colegio_id, cod, p.id)) break; }
    run(`update ${p.tabla} set codigo=? where id=?`, cod, p.id);
    run("update carnets set estado='pendiente', actualizado=? where colegio_id=? and tipo=? and persona_id=? and estado='emitido'", ahora(), u.colegio_id, tipo, p.id);
    return { ok: 1, codigo: cod };
  };

  // ⚡ Generar QR en masa: crea un código a cada alumno (y al personal, si administra todo) que AÚN NO tiene QR.
  // No toca a quienes ya tienen uno, así no invalida los carnets ya impresos. Ideal para habilitar la asistencia por QR de golpe.
  API['POST /api/carnets/qr-masivo'] = async ({ u }) => {
    guard(u); const cid = u.colegio_id, soloA = scoped(u);
    const nuevoCod = (pref, tabla) => { let cod; for (let i = 0; i < 8; i++) { cod = pref + crypto.randomBytes(8).toString('base64url'); if (!q1(`select 1 from ${tabla} where colegio_id=? and codigo=?`, cid, cod)) break; } return cod; };
    let n = 0;
    for (const a of q(`select id from alumnos where colegio_id=? and (codigo is null or codigo='')${soloA ? ` and aula_id in (${misAulasSQL(u)})` : ''}`, cid)) { run('update alumnos set codigo=? where id=?', nuevoCod('PT', 'alumnos'), a.id); n++; }
    if (!soloA) for (const s of q("select id from usuarios where colegio_id=? and rol in ('director','docente','secretaria') and activo=1 and (codigo is null or codigo='')", cid)) { run('update usuarios set codigo=? where id=?', nuevoCod('PP', 'usuarios'), s.id); n++; }
    return { ok: 1, generados: n };
  };

  // 🚫/✅/🖨️ estado del carnet: desactivado (baja), emitido (impreso/entregado) o activo (quita la marca)
  API['POST /api/carnets/estado'] = async ({ u, b }) => {
    guard(u); const tipo = String(b.tipo || '').toLowerCase(), p = ubicar(u, tipo, b.id); if (!p) throw 'No encontrado';
    const est = String(b.estado || '').toLowerCase();
    if (est === 'activo') { run('delete from carnets where colegio_id=? and tipo=? and persona_id=?', u.colegio_id, tipo, p.id); return { ok: 1, estado: 'activo' }; }
    if (!['desactivado', 'emitido'].includes(est)) throw 'Estado inválido';
    const n = ahora();
    run('insert into carnets(colegio_id, tipo, persona_id, estado, emitido_por, emitido_en, actualizado) values(?,?,?,?,?,?,?) on conflict(colegio_id, tipo, persona_id) do update set estado=excluded.estado, actualizado=excluded.actualizado, emitido_por=excluded.emitido_por, emitido_en=case when excluded.estado=? then excluded.emitido_en else carnets.emitido_en end',
      u.colegio_id, tipo, p.id, est, u.id, est === 'emitido' ? n : null, n, 'emitido');
    return { ok: 1, estado: est };
  };

  // ✏️ especialidad/cargo del personal que sale en el carnet (texto libre, p. ej. «Docente de Matemática»)
  API['POST /api/carnets/datos'] = async ({ u, b }) => {
    guard(u); const tipo = String(b.tipo || '').toLowerCase();
    if (tipo === 'alumno') throw 'El grado y la sección del alumno se cambian desde su aula';
    const p = ubicar(u, tipo, b.id); if (!p) throw 'No encontrado';
    run('update usuarios set carrera=? where id=?', limpio(b.carrera || '', 60), p.id);
    return { ok: 1 };
  };

  return { API };
}
module.exports = { crear };
