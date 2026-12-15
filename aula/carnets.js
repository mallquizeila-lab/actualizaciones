// 🪪 Módulo «Carnets Institucionales»: la secretaría (o la dirección) administra, genera e imprime
// los carnets de TODA la institución desde un solo panel. Reutiliza alumnos/usuarios/porteria y su QR;
// solo agrega una tabla ligera de metadatos del carnet (estado, quién emitió/imprimió). Cada colegio ve lo suyo.
function crear({ db, q, q1, run, hoy, limpio, esStaff }) {
  db.exec('create table if not exists carnets (colegio_id integer, tipo text, persona_id integer, estado text default \'pendiente\', emitido_por integer, emitido_en text, impreso_en text, actualizado text, unique(colegio_id, tipo, persona_id))');
  const ROLN = { director: 'Director(a)', docente: 'Docente', secretaria: 'Secretaria' };
  // quién administra los carnets: secretaría y dirección (y un docente que es el único del colegio)
  const puede = u => esStaff(u) && u.colegio_id && (['secretaria', 'director', 'dueno'].includes(u.rol) ||
    (u.rol === 'docente' && !q1("select 1 from usuarios where colegio_id=? and rol in ('director','secretaria') and activo=1 and id<>?", u.colegio_id, u.id)));
  const guard = u => { if (!puede(u)) throw 'Este módulo lo administra la secretaría o la dirección'; };
  const estadoDe = (row, foto) => row?.estado === 'desactivado' ? 'desactivado' : row?.estado === 'emitido' ? 'emitido' : (foto ? 'listo' : 'pendiente');
  const API = {};

  // lista unificada de personas + estado de su carnet (con buscador y filtros)
  API['GET /api/carnets'] = async ({ u, url }) => {
    guard(u); const cid = u.colegio_id, P = url.searchParams;
    const tipo = (P.get('tipo') || 'todos').toLowerCase(), qy = limpio(P.get('q') || '', 40).toLowerCase(),
      grado = limpio(P.get('grado') || '', 20), seccion = limpio(P.get('seccion') || '', 10), est = (P.get('estado') || '').toLowerCase();
    const meta = {}; for (const r of q('select tipo, persona_id, estado from carnets where colegio_id=?', cid)) meta[r.tipo + ':' + r.persona_id] = r;
    let out = [];
    if (tipo === 'todos' || tipo === 'alumno') {
      for (const a of q('select a.id, a.nombres, a.apellidos, a.foto is not null as foto, a.codigo, x.id aulaId, x.grado, x.seccion, x.nivel, x.nombre aula from alumnos a join aulas x on x.id=a.aula_id where a.colegio_id=? order by x.grado, x.seccion, a.apellidos, a.nombres', cid))
        out.push({ tipo: 'alumno', id: a.id, nombre: ((a.nombres || '') + ' ' + (a.apellidos || '')).trim(), foto: !!a.foto, codigo: a.codigo || '', cargo: 'Alumno', aulaId: a.aulaId, grado: a.grado || '', seccion: a.seccion || '', nivel: a.nivel || '', aula: a.aula || '', estado: estadoDe(meta['alumno:' + a.id], a.foto) });
    }
    if (tipo !== 'alumno') {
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
    guard(u); const cid = u.colegio_id;
    const nAl = q1('select count(*) n from alumnos where colegio_id=?', cid).n;
    const nAlF = q1('select count(*) n from alumnos where colegio_id=? and foto is not null', cid).n;
    const nSt = q1("select count(*) n from usuarios where colegio_id=? and rol in ('director','docente','secretaria') and activo=1", cid).n;
    const nStF = q1("select count(*) n from usuarios where colegio_id=? and rol in ('director','docente','secretaria') and activo=1 and foto is not null", cid).n;
    const desact = q1("select count(*) n from carnets where colegio_id=? and estado='desactivado'", cid).n;
    const emit = q1("select count(*) n from carnets where colegio_id=? and estado='emitido'", cid).n;
    const total = nAl + nSt, conFoto = nAlF + nStF;
    const grados = q('select distinct x.grado g from aulas x where x.colegio_id=? and x.grado is not null and x.grado<>? order by x.grado', cid, '').map(r => r.g);
    const secciones = q('select distinct x.seccion s from aulas x where x.colegio_id=? and x.seccion is not null and x.seccion<>? order by x.seccion', cid, '').map(r => r.s);
    const col = q1('select nombre, tipo, lema, logo is not null as logo, color from colegios where id=?', cid);
    return { total, alumnos: nAl, docentes: q1("select count(*) n from usuarios where colegio_id=? and rol='docente' and activo=1", cid).n, personal: nSt, conFoto, sinFoto: total - conFoto, emitidos: emit, desactivados: desact, grados, secciones, colegio: col };
  };

  return { API };
}
module.exports = { crear };
