// 🚪 Portería con QR: en la puerta escanean el fotocheck del alumno y la asistencia se marca sola
// (presente o tardanza según la hora de entrada del colegio). La familia recibe AL INSTANTE «llegó a las 7:52 a. m.».
// También registra la salida («salió a las 1:05 p. m.»).
//  - El QR lleva un código al azar (no se puede adivinar) o el código del fotocheck que el colegio ya tenía (se vincula una sola vez).
//  - Solo el personal del colegio escanea, y solo a alumnos que puede ver (director: todo el colegio · docente: sus aulas).
const crypto = require('crypto');
function crear({ db, q, q1, run, hoy, limpio, alumnosVisibles, veAlumno, esStaff, aulaDe, avisarYa, guardarImagen, borrarArchivo }) {
  try { db.exec('alter table asistencia add column salida text'); } catch (e) {}
  try { db.exec("alter table colegios add column entrada text default '08:00'"); } catch (e) {}
  try { db.exec('alter table colegios add column tolerancia integer default 10'); } catch (e) {}
  db.exec('create unique index if not exists al_codigo on alumnos(colegio_id, codigo)');
  // 👤 asistencia del personal (docentes, director, secretaria): su propio carnet con QR
  try { db.exec('alter table usuarios add column codigo text'); } catch (e) {}
  try { db.exec('alter table usuarios add column foto text'); } catch (e) {} // 🪪 foto del personal para su carnet
  db.exec('create unique index if not exists us_codigo on usuarios(colegio_id, codigo)');
  db.exec('create table if not exists asist_personal (usuario_id integer, colegio_id integer, fecha text, estado text, hora text, salida text, unique(usuario_id, fecha))');
  const ROLN = { director: 'Director(a)', docente: 'Docente', secretaria: 'Secretaria', dueno: 'Administrador' };
  const horaLima = () => new Date(Date.now() - 5 * 3600e3).toISOString().slice(11, 16);
  const min = h => { const [a, b] = String(h || '08:00').split(':').map(Number); return a * 60 + b; };
  const staff = u => { if (!esStaff(u) || !u.colegio_id) throw 403; };
  const ficha = id => q1('select a.id, a.nombres, a.apellidos, a.foto is not null as foto, x.nombre aula, x.grado, x.seccion from alumnos a join aulas x on x.id=a.aula_id where a.id=?', id);
  // quién puede cambiar la hora de entrada: el director o el docente sin director (colegio de un solo docente)
  const ajusta = u => u.rol === 'director' || (u.rol === 'docente' && !q1("select 1 from usuarios where colegio_id=? and rol='director' and activo=1", u.colegio_id));
  const admin = u => ['director', 'secretaria', 'dueno'].includes(u.rol) || ajusta(u); // quién puede cambiar el logo del colegio
  const API = {};

  // 👤 marca entrada/salida del personal (sin aviso a familias)
  const marcarPersonal = (u, su, modo) => {
    const f = hoy(), h = horaLima(), r = q1('select estado, hora, salida from asist_personal where usuario_id=? and fecha=?', su.id, f),
      P = { id: su.id, nombre: su.nombre, rol: su.rol, rolN: ROLN[su.rol] || 'Personal' };
    if (modo === 'salida') {
      if (r?.salida) return { personal: P, modo: 'salida', repetido: true, hora: r.salida, estado: r.estado };
      if (r) run('update asist_personal set salida=? where usuario_id=? and fecha=?', h, su.id, f);
      else run("insert into asist_personal(usuario_id, colegio_id, fecha, estado, salida) values(?,?,?,'P',?)", su.id, u.colegio_id, f, h);
      return { personal: P, modo: 'salida', hora: h, estado: r?.estado || 'P' };
    }
    if (r?.hora && ['P', 'T'].includes(r.estado)) return { personal: P, modo: 'entrada', repetido: true, hora: r.hora, estado: r.estado };
    const c = q1('select entrada, tolerancia from colegios where id=?', u.colegio_id), estado = min(h) <= min(c.entrada) + (c.tolerancia ?? 10) ? 'P' : 'T';
    run('insert into asist_personal(usuario_id, colegio_id, fecha, estado, hora) values(?,?,?,?,?) on conflict(usuario_id, fecha) do update set estado=excluded.estado, hora=excluded.hora', su.id, u.colegio_id, f, estado, h);
    return { personal: P, modo: 'entrada', hora: h, estado };
  };

  API['POST /api/porteria/escanear'] = async ({ u, b }) => {
    staff(u); const cod = limpio(b.codigo, 120); if (!cod) throw 'Código vacío';
    const al = q1('select id from alumnos where colegio_id=? and codigo=?', u.colegio_id, cod);
    if (!al || !veAlumno(u, al.id)) {
      const su = q1("select id, nombre, rol from usuarios where colegio_id=? and codigo=? and activo=1", u.colegio_id, cod);
      if (su) return marcarPersonal(u, su, b.modo); // carnet del personal
      return { nuevo: true, codigo: cod }; // fotocheck aún no vinculado
    }
    const f = hoy(), h = horaLima(), r = q1('select estado, hora, salida from asistencia where alumno_id=? and fecha=?', al.id, f), A = ficha(al.id), aula = q1('select aula_id from alumnos where id=?', al.id).aula_id;
    if (b.modo === 'salida') {
      if (r?.salida) return { alumno: A, modo: 'salida', repetido: true, hora: r.salida, estado: r.estado };
      if (r) run('update asistencia set salida=? where alumno_id=? and fecha=?', h, al.id, f);
      else run("insert into asistencia(aula_id, alumno_id, fecha, estado, salida) values(?,?,?,'P',?)", aula, al.id, f, h); // salió sin marcar entrada: estuvo presente
      avisarYa('salida', al.id, { hora: h }, `salida|${al.id}|${f}`);
      return { alumno: A, modo: 'salida', hora: h, estado: r?.estado || 'P' };
    }
    if (r?.hora && ['P', 'T'].includes(r.estado)) return { alumno: A, modo: 'entrada', repetido: true, hora: r.hora, estado: r.estado };
    const c = q1('select entrada, tolerancia from colegios where id=?', u.colegio_id), estado = min(h) <= min(c.entrada) + (c.tolerancia ?? 10) ? 'P' : 'T';
    run('insert into asistencia(aula_id, alumno_id, fecha, estado, hora) values(?,?,?,?,?) on conflict(alumno_id, fecha) do update set estado=excluded.estado, hora=excluded.hora', aula, al.id, f, estado, h);
    avisarYa('entrada', al.id, { hora: h, tarde: estado === 'T' }, `entrada|${al.id}|${f}`);
    return { alumno: A, modo: 'entrada', hora: h, estado };
  };

  // resumen del día para la pantalla de portería
  API['GET /api/porteria/hoy'] = async ({ u }) => {
    staff(u); const vis = alumnosVisibles(u), ids = [...vis].join(',') || '0', c = q1('select entrada, tolerancia from colegios where id=?', u.colegio_id);
    const regs = q(`select s.alumno_id, s.estado, s.hora, s.salida from asistencia s where s.fecha=? and s.alumno_id in (${ids}) and (s.hora is not null or s.salida is not null) order by max(coalesce(s.hora,''), coalesce(s.salida,'')) desc`, hoy());
    const pers = q(`select p.usuario_id, p.estado, p.hora, p.salida, us.nombre, us.rol from asist_personal p join usuarios us on us.id=p.usuario_id where p.colegio_id=? and p.fecha=? and (p.hora is not null or p.salida is not null) order by max(coalesce(p.hora,''), coalesce(p.salida,'')) desc`, u.colegio_id, hoy());
    const totalPers = q1("select count(*) n from usuarios where colegio_id=? and rol in ('director','docente','secretaria') and activo=1", u.colegio_id).n;
    return { entrada: c.entrada || '08:00', tolerancia: c.tolerancia ?? 10, ajusta: ajusta(u), total: vis.size, llegaron: regs.filter(r => r.hora).length, salieron: regs.filter(r => r.salida).length,
      ultimos: regs.slice(0, 25).map(r => ({ ...r, alumno: ficha(r.alumno_id) })),
      totalPersonal: totalPers, personalLlegaron: pers.filter(r => r.hora).length,
      personal: pers.slice(0, 25).map(r => ({ usuario_id: r.usuario_id, estado: r.estado, hora: r.hora, salida: r.salida, nombre: r.nombre, rol: r.rol, rolN: ROLN[r.rol] || 'Personal' })) };
  };

  API['POST /api/porteria/config'] = async ({ u, b }) => {
    staff(u); if (!ajusta(u)) throw 'Solo la dirección cambia la hora de entrada';
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(b.entrada || '')) throw 'Escribe la hora así: 07:45'; const t = Math.max(0, Math.min(120, Math.round(+b.tolerancia || 0)));
    run('update colegios set entrada=?, tolerancia=? where id=?', b.entrada, t, u.colegio_id); return { ok: 1 };
  };

  // fotocheck que el colegio ya tenía: se escanea una vez y se le asigna al alumno
  API['GET /api/porteria/buscar'] = async ({ u, url }) => {
    staff(u); const t = limpio(url.searchParams.get('q'), 40); if (t.length < 2) return { alumnos: [] }; const ids = [...alumnosVisibles(u)].join(',') || '0';
    return { alumnos: q(`select id from alumnos where id in (${ids}) and (nombres || ' ' || coalesce(apellidos,'')) like ? limit 12`, `%${t}%`).map(r => ficha(r.id)) };
  };
  API['POST /api/porteria/vincular'] = async ({ u, b }) => {
    staff(u); const cod = limpio(b.codigo, 120); if (!cod || !veAlumno(u, b.alumno_id)) throw 403;
    const otro = q1('select nombres from alumnos where colegio_id=? and codigo=? and id<>?', u.colegio_id, cod, +b.alumno_id); if (otro) throw `Ese fotocheck ya es de ${otro.nombres}`;
    run('update alumnos set codigo=? where id=?', cod, +b.alumno_id); return { ok: 1 };
  };

  // fotochecks para imprimir: a quien no tiene código se le crea uno al azar
  API['GET /api/porteria/fotochecks'] = async ({ u, url }) => {
    staff(u); const a = aulaDe(u, url.searchParams.get('aula')); if (!a) throw 403;
    for (const s of q('select id from alumnos where aula_id=? and codigo is null', a.id)) run('update alumnos set codigo=? where id=?', 'PT' + crypto.randomBytes(8).toString('base64url'), s.id);
    const col = q1('select nombre, tipo, lema, logo is not null as logo, color from colegios where id=?', u.colegio_id);
    return { aula: { nombre: a.nombre, grado: a.grado, seccion: a.seccion, nivel: a.nivel }, colegio: col, puedeLogo: admin(u), alumnos: q('select id, nombres, apellidos, foto is not null as foto, codigo, codigo_inst from alumnos where aula_id=? order by apellidos, nombres', a.id) };
  };
  // 🪪 carnets del personal para imprimir: director/secretaria ven todo el equipo; cada docente, el suyo
  API['GET /api/porteria/fotochecks-personal'] = async ({ u }) => {
    staff(u); const todos = ['director', 'secretaria', 'dueno'].includes(u.rol);
    const cols = 'id, nombre, rol, carrera, codigo, foto is not null as foto';
    const lista = todos
      ? q(`select ${cols} from usuarios where colegio_id=? and rol in ('director','docente','secretaria') and activo=1 order by case rol when 'director' then 0 when 'secretaria' then 1 else 2 end, nombre`, u.colegio_id)
      : q(`select ${cols} from usuarios where id=?`, u.id);
    for (const s of lista.filter(s => !s.codigo)) { const cod = 'PP' + crypto.randomBytes(8).toString('base64url'); run('update usuarios set codigo=? where id=?', cod, s.id); s.codigo = cod; }
    const col = q1('select nombre, tipo, lema, logo is not null as logo, color from colegios where id=?', u.colegio_id);
    return { colegio: col, puedeLogo: admin(u), personal: lista.map(s => ({ ...s, rolN: ROLN[s.rol] || 'Personal' })) };
  };
  // 📸 foto del personal para su carnet (cada quien la suya; la dirección puede subir la de cualquiera)
  API['POST /api/porteria/foto-personal'] = async ({ u, b }) => {
    staff(u); const id = +b.usuario_id || u.id, t = q1('select id, colegio_id, foto from usuarios where id=? and activo=1', id);
    if (!t || t.colegio_id !== u.colegio_id) throw 403;
    if (id !== u.id && !['director', 'secretaria', 'dueno'].includes(u.rol)) throw 'Solo puedes cambiar tu propia foto';
    if (b.quitar) { if (t.foto) borrarArchivo(t.foto); run('update usuarios set foto=null where id=?', id); return { ok: 1 }; }
    if (!b.foto) throw 'Falta la foto'; const nf = guardarImagen(b.foto); if (t.foto) borrarArchivo(t.foto); run('update usuarios set foto=? where id=?', nf, id); return { ok: 1 };
  };
  // 🏫 logo del colegio/instituto para el carnet (lo cambia la dirección)
  API['POST /api/porteria/logo'] = async ({ u, b }) => {
    staff(u); if (!admin(u)) throw 'Solo la dirección cambia el logo del colegio';
    const c = q1('select logo from colegios where id=?', u.colegio_id);
    if (b.quitar) { if (c.logo) borrarArchivo(c.logo); run('update colegios set logo=null where id=?', u.colegio_id); return { ok: 1 }; }
    if (!b.foto) throw 'Falta la imagen'; const nf = guardarImagen(b.foto); if (c.logo) borrarArchivo(c.logo); run('update colegios set logo=? where id=?', nf, u.colegio_id); return { ok: 1 };
  };
  // 📸 foto del alumno tomada en la misma hoja de fotochecks
  API['POST /api/porteria/foto'] = async ({ u, b }) => {
    staff(u); if (!veAlumno(u, b.alumno_id)) throw 403; const al = q1('select foto from alumnos where id=?', +b.alumno_id);
    if (b.quitar) { if (al?.foto) borrarArchivo(al.foto); run('update alumnos set foto=null where id=?', +b.alumno_id); return { ok: 1 }; }
    if (!b.foto) throw 403;
    const nf = guardarImagen(b.foto); run('update alumnos set foto=? where id=?', nf, +b.alumno_id); if (al.foto) borrarArchivo(al.foto); return { ok: 1 };
  };
  return { API };
}
module.exports = { crear };
