// 🎓 ProfeTok: sistema para docentes, padres y alumnos (con membresías).
// - Cada colegio (o docente independiente) tiene sus aulas, alumnos, notas, asistencia, tareas e incidencias.
// - Cada padre entra con su correo y SOLO ve a sus hijos: el servidor lo revisa en cada consulta.
// - Las fotos de los alumnos y los logos son privados: se sirven solo a quien tiene permiso.
// - Sin servicios externos: base de datos SQLite incorporada en Node (22.5+).
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto'), zlib = require('zlib');
let DatabaseSync;
try { ({ DatabaseSync } = require('node:sqlite')); }
catch (e) { if (process.execArgv.includes('--experimental-sqlite')) throw e; process.exit(require('child_process').spawnSync(process.execPath, ['--experimental-sqlite', ...process.execArgv, __filename, ...process.argv.slice(2)], { stdio: 'inherit' }).status ?? 1); }
for (const f of ['.env', '.env.txt']) { const fp = path.join(__dirname, f); if (!fs.existsSync(fp)) continue; for (const l of fs.readFileSync(fp, 'utf8').split(/\r?\n/)) { const m = /^\s*([A-Z_][A-Z0-9_]*)\s*=\s*(.*?)\s*$/.exec(l); if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^["']|["']$/g, ''); } break; }

const E = process.env, PORT = +E.AULA_PORT || +E.PORT || 3400;
// 🔑 Cada usuario usa SUS propias claves de IA («🔌 Mis IA»). No hay IA compartida (para reactivarla: AULA_IA_COMPARTIDA=1).
if (E.AULA_IA_COMPARTIDA !== '1') { delete E.AULA_IA_TOKEN; delete E.AULA_OPEN_KEY; }
const DATA = E.AULA_DATA || path.join(__dirname, 'data'), PUB = path.join(__dirname, 'public'), ARCH = path.join(DATA, 'archivos');
fs.mkdirSync(ARCH, { recursive: true });
let db, q, q1, run;
if (E.AULA_PG || E.AULA_PG_HOST) {
  // 🗄️ Motor Postgres (Supabase). El esquema vive en aula/migracion; aquí db.exec es no-op. Puente síncrono: pg.js.
  const pg = require('./pg'); pg.iniciar();
  q = pg.q; q1 = pg.q1; run = pg.run;
  db = { exec: () => {}, prepare: () => { throw new Error('en modo Postgres usa q/q1/run'); } };
  console.log('[ProfeTok] Base de datos: Postgres');
} else {
  db = new DatabaseSync(path.join(DATA, 'aula.db'));
  db.exec('pragma journal_mode=wal; pragma foreign_keys=on;');
  q = (s, ...a) => db.prepare(s).all(...a); q1 = (s, ...a) => db.prepare(s).get(...a); run = (s, ...a) => db.prepare(s).run(...a);
}
const academico = require('./academico'); // 🎓 motor académico configurable por tipo de institución (FASE 4)
const ahora = () => new Date().toISOString(), hoy = () => new Date(Date.now() - 5 * 3600e3).toISOString().slice(0, 10); // fecha de Perú
const DIA = 864e5, PRUEBA_DIAS = +E.AULA_PRUEBA_DIAS || 15;

db.exec(`
create table if not exists colegios (id integer primary key, nombre text, logo text, color text default '#0ea5e9', lema text, plan text default 'prueba', vence text, whatsapp text, creado text default (datetime('now')));
create table if not exists usuarios (id integer primary key, email text unique, nombre text, hash text, rol text, colegio_id integer, telefono text, activo integer default 1, creado text default (datetime('now')), ultimo text);
create table if not exists sesiones (token text primary key, usuario_id integer, expira integer);
create table if not exists aulas (id integer primary key, colegio_id integer, docente_id integer, nombre text, nivel text, grado text, seccion text, escala text default 'letras', meet text, horario text, creado text default (datetime('now')));
create table if not exists cursos (id integer primary key, aula_id integer, nombre text, color text);
create table if not exists alumnos (id integer primary key, aula_id integer, colegio_id integer, nombres text, apellidos text, foto text, nacimiento text, dni text, notas_salud text, consentimiento integer default 0, codigo text, creado text default (datetime('now')));
create table if not exists familia (padre_id integer, alumno_id integer, parentesco text, primary key (padre_id, alumno_id));
create table if not exists invitaciones (token text primary key, alumno_id integer, rol text, creado integer, usado integer default 0);
create table if not exists evaluaciones (id integer primary key, curso_id integer, aula_id integer, titulo text, fecha text, tipo text default 'evaluación', bimestre integer default 1);
create table if not exists notas (evaluacion_id integer, alumno_id integer, valor text, comentario text, primary key (evaluacion_id, alumno_id));
create table if not exists asistencia (aula_id integer, alumno_id integer, fecha text, estado text, primary key (alumno_id, fecha));
create table if not exists tareas (id integer primary key, aula_id integer, curso_id integer, titulo text, descripcion text, entrega text, creado text default (datetime('now')));
create table if not exists entregas (tarea_id integer, alumno_id integer, estado text, primary key (tarea_id, alumno_id));
create table if not exists incidencias (id integer primary key, alumno_id integer, aula_id integer, docente_id integer, fecha text, tipo text, descripcion text, visible_padre integer default 1, creado text default (datetime('now')));
create table if not exists comunicados (id integer primary key, aula_id integer, colegio_id integer, autor_id integer, titulo text, texto text, creado text default (datetime('now')));
create table if not exists leidos (comunicado_id integer, usuario_id integer, primary key (comunicado_id, usuario_id));
create table if not exists pagos (id integer primary key, colegio_id integer, plan text, monto real, metodo text, operacion text, estado text default 'pendiente', creado text default (datetime('now')), revisado text);
create table if not exists auditoria (id integer primary key, usuario_id integer, accion text, detalle text, fecha text default (datetime('now')));
create table if not exists ajustes (k text primary key, v text);
create table if not exists riesgo_estado (alumno_id integer primary key, nivel text, puntos integer, avisado text);
create index if not exists al_aula on alumnos(aula_id); create index if not exists al_col on alumnos(colegio_id); create index if not exists no_al on notas(alumno_id); create index if not exists en_al on entregas(alumno_id); create index if not exists fa_al on familia(alumno_id); create index if not exists inc_aula on incidencias(aula_id, fecha); create index if not exists au_doc on aulas(docente_id); create index if not exists au_col on aulas(colegio_id); create index if not exists us_col on usuarios(colegio_id); create index if not exists ta_aula on tareas(aula_id); create index if not exists ev_curso on evaluaciones(curso_id); create index if not exists co_aula on comunicados(aula_id); create index if not exists ev_aula on evaluaciones(aula_id); create index if not exists as_aula on asistencia(aula_id, fecha); create index if not exists inc_al on incidencias(alumno_id);
`);
// 🏫/🎓 un colegio puede ser instituto (carreras técnicas): cambia solo las etiquetas y permite el rol secretaria
try { db.exec("alter table colegios add column tipo text default 'colegio'"); } catch (e) {}
try { db.exec("alter table usuarios add column carrera text"); } catch (e) {} // 🎓 en institutos: la carrera que enseña el docente
// 💰 cobranza: mensualidad por alumno (semáforo 🟢🟡🔴⚫)
try { db.exec("alter table alumnos add column pago_monto real default 0"); } catch (e) {}
try { db.exec("alter table alumnos add column pago_dia integer default 5"); } catch (e) {}
try { db.exec("alter table alumnos add column pago_vence text"); } catch (e) {}
try { db.exec("alter table alumnos add column pago_baja text"); } catch (e) {}
try { db.exec("alter table alumnos add column pago_color text"); } catch (e) {}
try { db.exec("create table if not exists mensualidades (id integer primary key, alumno_id integer, colegio_id integer, periodo text, monto real, metodo text, nota text, registrado_por integer, creado text default (datetime('now')))"); } catch (e) {}
// 📋 Catálogo de cursos del colegio: lista común que el staff arma; el docente los agrega a su aula (auto-servicio).
try { db.exec("create table if not exists cursos_colegio (id integer primary key, colegio_id integer, nombre text, activo integer default 1, creado text default (datetime('now')))"); } catch (e) {}
// 🎟️ Matrícula alumno↔curso (institutos/academias): si un curso NO tiene matrícula, lo llevan TODOS los del aula (como siempre); si tiene, solo los inscritos ven sus evaluaciones.
try { db.exec("create table if not exists matricula (curso_id integer, alumno_id integer, creado text default (datetime('now')), primary key (curso_id, alumno_id))"); } catch (e) {}
try { db.exec("create index if not exists mat_curso on matricula(curso_id)"); } catch (e) {}
// 🏁 Cohorte / ritmo del alumno dentro de un curso (institutos): etiqueta libre (ej. «Grupo A», «Empezó marzo», «Avanzados») para separar a los que van a distinto ritmo. Vacío = sin cohorte (como siempre).
try { db.exec("alter table matricula add column cohorte text"); } catch (e) {}
// 📴 Offline-first: idempotencia de la sincronización. Cada operación enviada lleva su op_id; si llega dos veces, no se reaplica.
try { db.exec("create table if not exists sync_ops (op_id text primary key, recibido_utc text)"); } catch (e) {}
// 🔢 Código visible del alumno (institutos): un número corto propio del instituto (ej. 501), distinto del código secreto del QR. Se muestra en registro, asistencia y carnet.
try { db.exec("alter table alumnos add column codigo_inst text"); } catch (e) {}
// 🌳 Jerarquía de cursos (institutos): un curso puede ser hijo de otro → subcurso (ej. Ofimática ▸ Excel). null = curso raíz (como siempre). Los criterios (evaluaciones) cuelgan del curso hoja.
try { db.exec("alter table cursos add column curso_padre integer"); } catch (e) {}
try { db.exec("create index if not exists cur_padre on cursos(curso_padre)"); } catch (e) {}
// 🕗 Turno del alumno (institutos): mañana / tarde / noche. Permite filtrar en alumnos, asistencia y notas. Vacío = sin turno.
try { db.exec("alter table alumnos add column turno text"); } catch (e) {}
// 👩‍🏫 Nombre del docente «a cargo» escrito a mano (cuando el docente aún no tiene cuenta en ProfeTok). Solo es una etiqueta para mostrar; si hay un docente real vinculado (docente_id), se usa su nombre.
try { db.exec("alter table aulas add column docente_nombre text"); } catch (e) {}
// 📵 Acceso de la familia sin correo: el staff crea una cuenta lista (usuario + contraseña) para padres que no tienen email.
//    usuario = login alterno (ej. fam-501). email queda null. terminos=0 => en el primer ingreso el padre acepta la política de privacidad una vez.
try { db.exec("alter table usuarios add column usuario text"); } catch (e) {}
try { db.exec("create unique index if not exists us_usuario on usuarios(usuario)"); } catch (e) {}
try { db.exec("alter table usuarios add column terminos integer default 1"); } catch (e) {}
// 📅 Periodos del año por aula: 4 bimestres (como hoy), 3 trimestres o 2 semestres. Solo cambia rótulos y cuántas columnas se muestran; las notas usan el mismo campo evaluaciones.bimestre (1..N).
try { db.exec("alter table aulas add column periodos integer default 4"); } catch (e) {}
// 🏖️ Modo Vacacional: aulas de verano (alumnos nuevos y aparte). Funciona solo ene–mar, o cuando el director lo abre.
try { db.exec("alter table aulas add column vacacional integer default 0"); } catch (e) {}
try { db.exec("alter table colegios add column vacacional_manual text"); } catch (e) {} // null=auto(ene-mar) · 'abierto' · 'cerrado'
// 🧑‍🏫 Variantes del docente con "alcance" (sin crear roles nuevos): un docente de aula no tiene alcance (es tutor de sus aulas, como siempre).
//    alcance = {"tipo":"area","area":"Educación Física"}  → docente que atraviesa varias aulas y SOLO evalúa su área.
//    alcance = {"tipo":"auxiliar"}                          → auxiliar: asistencia + conducta + comunicados, SIN notas ni contenido.
//    Las aulas que cubre (además de su tutoría) van en la tabla "cobertura". Un docente normal no tiene filas aquí: su comportamiento no cambia.
try { db.exec("alter table usuarios add column alcance text"); } catch (e) {}
try { db.exec("alter table usuarios add column especialidad text"); } catch (e) {} // 🎓 curso/especialidad que enseña el docente (ej. «Matemática»), visible para familias
// 👋 Bienvenida: todo usuario NUEVO la recibe (default 1); a los que ya existían los dejamos en 0 para no molestarlos.
try { db.exec("alter table usuarios add column bienvenida integer default 1"); db.exec("update usuarios set bienvenida=0"); } catch (e) {}
try { db.exec("create table if not exists cobertura (usuario_id integer, aula_id integer, primary key(usuario_id, aula_id))"); } catch (e) {}
try { db.exec("create index if not exists cob_au on cobertura(aula_id)"); } catch (e) {}
try { db.exec("create table if not exists opiniones (id integer primary key, usuario_id integer, colegio_id integer, nombre text, rol text, puntaje integer default 0, texto text, pantalla text, visto integer default 0, creado text default (datetime('now')))"); } catch (e) {} // 💬 «Danos tu opinión» (piloto)
const getS = (k, d) => { const r = q1('select v from ajustes where k=?', k); try { return r ? JSON.parse(r.v) : d; } catch (e) { return d; } };
const setS = (k, v) => run('insert into ajustes(k,v) values(?,?) on conflict(k) do update set v=excluded.v', k, JSON.stringify(v));
const audit = (uid, accion, detalle = '') => { try { run('insert into auditoria(usuario_id, accion, detalle) values(?,?,?)', uid, accion, String(detalle).slice(0, 300)); } catch (e) {} };

// ---------- contraseñas y sesiones ----------
const hashPass = p => { const sal = crypto.randomBytes(16).toString('hex'); return sal + ':' + crypto.scryptSync(String(p), sal, 64).toString('hex'); };
const verPass = (p, h) => { try { const [sal, x] = String(h).split(':'); return crypto.timingSafeEqual(Buffer.from(x, 'hex'), crypto.scryptSync(String(p), sal, 64)); } catch (e) { return false; } };
const nuevaSesion = uid => { const t = crypto.randomBytes(24).toString('base64url'); run('insert into sesiones values(?,?,?)', t, uid, Date.now() + 60 * DIA); run('update usuarios set ultimo=? where id=?', ahora(), uid); return t; };
const emailOk = e => /^[^\s@]{1,64}@[^\s@]{1,120}\.[a-z]{2,}$/i.test(String(e || '').trim());
const limpio = (t, n = 200) => String(t ?? '').replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, n);

// Dueño de la plataforma (tú): se crea solo la primera vez con AULA_OWNER_EMAIL y AULA_OWNER_PASS del .env
if (E.AULA_OWNER_EMAIL && !q1("select 1 from usuarios where rol='dueno'")) {
  const pass = E.AULA_OWNER_PASS || crypto.randomBytes(6).toString('base64url');
  run("insert into usuarios(email, nombre, hash, rol) values(?,?,?,'dueno')", E.AULA_OWNER_EMAIL.toLowerCase().trim(), 'Administrador', hashPass(pass));
  if (!E.AULA_OWNER_PASS) { fs.writeFileSync(path.join(DATA, 'CLAVE_DUENO.txt'), `Correo: ${E.AULA_OWNER_EMAIL}\nContraseña: ${pass}\nCámbiala apenas entres.\n`); console.log('[ProfeTok] Cuenta de dueño creada. La contraseña está en data/CLAVE_DUENO.txt'); }
}

// ---------- membresía ----------
const PLANES = getS('planes', { docente: { nombre: 'Docente', precio: 20, incluidos: 25, porAlumno: 1.5, aulas: 2, ia: 60 }, colegio: { nombre: 'Colegio', precio: 50, porAlumno: 1.5, porAlumnoInst: 1.6, min: 50, aulas: 200, ia: 800 } });
// Modelo de cobro por alumno. Si el plano guardado es del modelo antiguo (sin "porAlumno"), lo migramos a los valores nuevos.
PLANES.docente = PLANES.docente || {}; PLANES.colegio = PLANES.colegio || {};
if (PLANES.colegio.porAlumno == null) { // plano antiguo (cobro por docente) -> modelo por alumno
  PLANES.docente.precio = 20; PLANES.docente.incluidos = 25; PLANES.docente.porAlumno = 1.5;
  PLANES.colegio.porAlumno = 1.5; PLANES.colegio.porAlumnoInst = 1.6; PLANES.colegio.min = 50; PLANES.colegio.precio = 50;
  setS('planes', PLANES);
}
PLANES.docente.incluidos = +PLANES.docente.incluidos || 25; PLANES.docente.porAlumno = +PLANES.docente.porAlumno || 1.5;
PLANES.colegio.porAlumnoInst = +PLANES.colegio.porAlumnoInst || 1.6; PLANES.colegio.min = +PLANES.colegio.min || 50;
PLANES.docente.aulas = 2; // plan Docente: 2 aulas (también en cuentas que ya tenían guardado el valor anterior)
PLANES.colegio.docentes ||= 14; PLANES.colegio.extra ||= 10; // plan Colegio: hasta 14 docentes; cada docente adicional suma S/ 10 al mes
// 🎁 ProfeTok GRATIS para todos hasta fin de enero de 2027 (Perú). Después de esta fecha vuelve solo a la normalidad.
const GRATIS_HASTA = +E.AULA_GRATIS_HASTA || new Date('2027-02-01T00:00:00-05:00').getTime(); // gratis para todos hasta el 31 de enero de 2027
const membresia = c => { if (!c) return { activa: false }; const v = c.vence ? new Date(c.vence).getTime() : 0, dias = Math.ceil((v - Date.now()) / DIA); if (Date.now() < GRATIS_HASTA) return { plan: c.plan, vence: c.vence, dias, activa: true, prueba: false, gratis: true }; return { plan: c.plan, vence: c.vence, dias, activa: dias > 0, prueba: c.plan === 'prueba' }; };

// 🏖️ ¿Está activo el ciclo vacacional? Automático de enero a marzo (Perú), salvo que el director lo abra o lo cierre a mano.
function vacacionalActivo(col) {
  const m = col && col.vacacional_manual;
  if (m === 'abierto') return true;
  if (m === 'cerrado') return false;
  const mes = +new Date(Date.now() - 5 * 3600e3).toISOString().slice(5, 7); // mes de Perú
  return mes >= 1 && mes <= 3;
}

// ---------- permisos (el corazón de la privacidad) ----------
// dueño: todo · director: su colegio · docente: sus aulas · padre: solo sus hijos · alumno: solo él mismo
function alumnosVisibles(u) {
  if (u.rol === 'dueno') return null; // sin límite
  if (u.rol === 'director' || u.rol === 'secretaria') return new Set(q('select id from alumnos where colegio_id=?', u.colegio_id).map(r => r.id)); // la secretaria ve a todo el colegio/instituto
  if (u.rol === 'docente') return new Set(q('select a.id from alumnos a join aulas x on x.id=a.aula_id where x.docente_id=? union select a.id from alumnos a join cobertura c on c.aula_id=a.aula_id where c.usuario_id=?', u.id, u.id).map(r => r.id)); // tutor de sus aulas + (E.F./auxiliar) las aulas que cubre
  if (u.rol === 'padre' || u.rol === 'alumno') { // la cuenta de alumno se vincula igual que la del padre
    const filas = q('select al.id, x.vacacional, x.colegio_id from familia f join alumnos al on al.id=f.alumno_id join aulas x on x.id=al.aula_id where f.padre_id=?', u.id);
    const cache = {}; // la familia de un alumno vacacional deja de verlo cuando la temporada está cerrada
    return new Set(filas.filter(r => { if (!r.vacacional) return true; const col = cache[r.colegio_id] || (cache[r.colegio_id] = q1('select * from colegios where id=?', r.colegio_id)); return vacacionalActivo(col); }).map(r => r.id));
  }
  return new Set();
}
const veAlumno = (u, aid) => { const s = alumnosVisibles(u); return s === null ? !!q1('select 1 from alumnos where id=?', +aid) : s.has(+aid); };
const aulaDe = (u, aid) => { const a = q1('select * from aulas where id=?', +aid); if (!a) return null; if (u.rol === 'dueno') return a; if ((u.rol === 'director' || u.rol === 'secretaria') && a.colegio_id === u.colegio_id) return a; if (u.rol === 'docente' && (a.docente_id === u.id || (a.colegio_id === u.colegio_id && q1('select 1 from cobertura where usuario_id=? and aula_id=?', u.id, a.id)))) return a; return null; };
const esStaff = u => ['docente', 'director', 'secretaria', 'dueno'].includes(u.rol);
// 💼 ¿Ve los mensajes «para Secretaría»? Solo la secretaria; la dirección solo si no hay secretaria; el docente solo si no hay ni secretaria ni dirección (respaldo).
const veSecretaria = u => { if (u.rol === 'secretaria') return true; const haySec = q1("select count(*) n from usuarios where colegio_id=? and rol='secretaria' and activo=1", u.colegio_id).n; if (u.rol === 'director') return !haySec; return !haySec && !q1("select count(*) n from usuarios where colegio_id=? and rol='director' and activo=1", u.colegio_id).n; };
const filtroSecSQL = u => veSecretaria(u) ? '' : " and coalesce(m.tipo,'mensaje') <> 'secretaria'";
// 🧑‍🏫 Alcance del docente: null = docente de aula (tutor). {tipo:'area',area} = docente de un área (p. ej. E. Física). {tipo:'auxiliar'} = auxiliar.
const alcanceDe = u => { try { return u && u.alcance ? JSON.parse(u.alcance) : null; } catch (e) { return null; } };
const esAuxiliar = u => { const a = alcanceDe(u); return !!a && a.tipo === 'auxiliar'; };
const esDocenteArea = u => { const a = alcanceDe(u); return !!a && a.tipo === 'area'; };
const esDocenteOStaff = u => ['docente', 'director', 'dueno'].includes(u.rol); // puede poner notas (la secretaria NO)
const puedeNotas = u => esDocenteOStaff(u) && !esAuxiliar(u); // el auxiliar NO pone notas ni evaluaciones
// ¿este curso es del área del docente de área? (E. Física solo evalúa su área). Para auxiliar nunca; para docente de aula/dir/dueño, siempre.
const cursoDeMiArea = (u, cursoId) => { const al = alcanceDe(u); if (!al || al.tipo !== 'area') return true; const c = q1('select nombre from cursos where id=?', +cursoId); if (!c) return false; const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); return norm(c.nombre).includes(norm(al.area)) || norm(al.area).includes(norm(c.nombre)); };

// ---------- 🚦 alerta temprana ----------
// Señales de los últimos 30 días: promedio bajo, faltas, incidencias y tareas sin entregar, MÁS la tendencia (notas que bajan, asistencia que cae, faltas seguidas) → riesgo alto / medio / bajo
const VAL_LETRA = { AD: 4, A: 3, B: 2, C: 1 };
const aNum = (v, escala) => { if (v == null || v === '') return null; if (escala === 'vigesimal') { const n = parseFloat(v); return isNaN(n) ? null : n / 5; } return VAL_LETRA[String(v).toUpperCase()] ?? null; }; // todo a escala 0–4
function riesgo(alumnoId) {
  const al = q1('select * from alumnos where id=?', alumnoId); if (!al) return null; const au = q1('select * from aulas where id=?', al.aula_id); const desde = new Date(Date.now() - 30 * DIA).toISOString().slice(0, 10);
  const notas = q('select n.valor, e.fecha from notas n join evaluaciones e on e.id=n.evaluacion_id where n.alumno_id=? order by e.fecha, e.id', alumnoId).map(r => aNum(r.valor, au?.escala)).filter(v => v != null);
  const prom = notas.length ? notas.reduce((a, b) => a + b, 0) / notas.length : null;
  const as = q('select fecha, estado from asistencia where alumno_id=? and fecha>=? order by fecha', alumnoId, desde); const faltas = as.filter(r => r.estado === 'F').length, tard = as.filter(r => r.estado === 'T').length, pctAsis = as.length ? Math.round(as.filter(r => r.estado !== 'F').length / as.length * 100) : null;
  const inc = q1("select count(*) n from incidencias where alumno_id=? and fecha>=? and tipo in ('conducta','académica','salud')", alumnoId, desde).n;
  const sinEntregar = q1("select count(*) n from tareas t left join entregas e on e.tarea_id=t.id and e.alumno_id=? where t.aula_id=? and t.entrega<? and (e.estado is null or e.estado='pendiente')", alumnoId, al.aula_id, hoy()).n;
  const motivos = []; let pts = 0;
  if (prom != null && prom < 1.75) { pts += 3; motivos.push('Promedio bajo (en inicio)'); } else if (prom != null && prom < 2.4) { pts += 1; motivos.push('Promedio en proceso'); }
  if (faltas >= 4) { pts += 3; motivos.push(`${faltas} faltas en 30 días`); } else if (faltas >= 2) { pts += 1; motivos.push(`${faltas} faltas en 30 días`); }
  if (tard >= 5) { pts += 1; motivos.push(`${tard} tardanzas`); }
  if (inc >= 3) { pts += 2; motivos.push(`${inc} incidencias recientes`); } else if (inc >= 1) { pts += 1; motivos.push(`${inc} incidencia(s) reciente(s)`); }
  if (sinEntregar >= 3) { pts += 2; motivos.push(`${sinEntregar} tareas sin entregar`); } else if (sinEntregar >= 1) { pts += 1; motivos.push(`${sinEntregar} tarea(s) sin entregar`); }
  // 📉 tendencia (no solo la foto de hoy): ¿empeora con el tiempo? — todo con sus propios datos, sin ninguna IA
  const tendencia = { notasBajando: false, asistenciaCae: false, rachaFaltas: 0 };
  if (notas.length >= 4) { // ¿las notas vienen de bajada? comparo la mitad reciente con la anterior
    const m = Math.floor(notas.length / 2), antes = notas.slice(0, notas.length - m), ahora = notas.slice(notas.length - m);
    const pa = antes.reduce((a, b) => a + b, 0) / antes.length, ra = ahora.reduce((a, b) => a + b, 0) / ahora.length, caida = pa - ra;
    if (caida >= 0.5) { pts += 2; tendencia.notasBajando = true; motivos.push('📉 Las notas vienen bajando'); }
    else if (caida >= 0.25) { pts += 1; tendencia.notasBajando = true; motivos.push('📉 Leve bajada en las notas'); }
  }
  const q14 = new Date(Date.now() - 14 * DIA).toISOString().slice(0, 10); // ¿la asistencia cae en las últimas 2 semanas?
  const recA = as.filter(r => r.fecha >= q14), preA = as.filter(r => r.fecha < q14);
  if (recA.length >= 3 && preA.length >= 3) {
    const pr = recA.filter(r => r.estado !== 'F').length / recA.length * 100, pp = preA.filter(r => r.estado !== 'F').length / preA.length * 100;
    if (pp - pr >= 20) { pts += 2; tendencia.asistenciaCae = true; motivos.push('📉 La asistencia cayó estas 2 semanas'); }
    else if (pp - pr >= 10) { pts += 1; tendencia.asistenciaCae = true; motivos.push('📉 La asistencia viene bajando'); }
  }
  let racha = 0; for (const r of q('select estado from asistencia where alumno_id=? order by fecha desc limit 15', alumnoId)) { if (r.estado === 'F') racha++; else break; } // faltas seguidas (posible abandono)
  tendencia.rachaFaltas = racha;
  if (racha >= 4) { pts += 3; motivos.push(`🚩 ${racha} faltas seguidas (no viene)`); } else if (racha >= 2) { pts += 1; motivos.push(`${racha} faltas seguidas`); }
  return { nivel: pts >= 5 ? 'alto' : pts >= 2 ? 'medio' : 'bajo', puntos: pts, motivos, promedio: prom, asistencia: pctAsis, faltas, tardanzas: tard, incidencias: inc, sinEntregar, tendencia };
}
// 2027: la nota oficial es de 0 a 20; la letra va de referencia («17 (A)»). Mismos rangos en avisos.js y public/app.js.
const nota20 = v => { const x = Math.round(parseFloat(v) * 10) / 10; return isNaN(x) ? String(v ?? '') : `${x} (${x >= 18 ? 'AD' : x >= 14 ? 'A' : x >= 11 ? 'B' : 'C'})`; };
const letraDe = (p, escala) => p == null ? '–' : escala === 'vigesimal' ? nota20(p * 5) : p >= 3.5 ? 'AD' : p >= 2.5 ? 'A' : p >= 1.75 ? 'B' : 'C';

// ---------- 🏆 Logros (gamificación): XP, nivel e insignias, SIEMPRE en positivo, con sus propios datos (sin IA, S/ 0) ----------
const NIVELES = [
  { min: 0, nombre: 'Semillita', emoji: '🌱' }, { min: 120, nombre: 'Explorador(a)', emoji: '🧭' }, { min: 300, nombre: 'Constante', emoji: '🔆' },
  { min: 600, nombre: 'Campeón(a)', emoji: '🏅' }, { min: 1000, nombre: 'Estrella', emoji: '🌟' }, { min: 1700, nombre: 'Crack', emoji: '⚡' }, { min: 2800, nombre: 'Leyenda', emoji: '👑' },
];
function logros(alumnoId) {
  const al = q1('select * from alumnos where id=?', alumnoId); if (!al) return null; const au = q1('select * from aulas where id=?', al.aula_id); const escala = au?.escala; const desde30 = new Date(Date.now() - 30 * DIA).toISOString().slice(0, 10);
  const as = q('select fecha, estado from asistencia where alumno_id=? order by fecha', alumnoId);
  let xp = 0; for (const a of as) xp += a.estado === 'P' ? 2 : (a.estado === 'T' || a.estado === 'J') ? 1 : 0;
  const entregadas = q1("select count(*) n from entregas where alumno_id=? and estado='entregada'", alumnoId).n; xp += entregadas * 5;
  const notas = q('select valor from notas where alumno_id=?', alumnoId).map(r => aNum(r.valor, escala)).filter(v => v != null);
  for (const v of notas) xp += v >= 3.5 ? 10 : v >= 2.5 ? 6 : v >= 1.75 ? 3 : 1;
  const recon = q1("select count(*) n from incidencias where alumno_id=? and tipo='logro'", alumnoId).n; xp += recon * 15;
  // 🧩 Zona de práctica (reutiliza el MISMO sistema). ANTI-DUPLICACIÓN: el XP y «Practicante» cuentan ejercicios
  // DISTINTOS (no cada reenvío), así repetir el mismo ejercicio no infla puntos ni insignias. El dominio (Elo) ya
  // es a prueba de repetición. El padre que acompaña NO otorga logros a mano: todo se deriva de los datos.
  let itemsDistintos = 0, correctosDistintos = 0, mejorRachaAc = 0, temasDom = 0;
  try {
    const ints = q('select item_id, correcto from intentos_item where alumno_id=? order by id', alumnoId);
    let r = 0; for (const x of ints) { if (x.correcto) { r++; mejorRachaAc = Math.max(mejorRachaAc, r); } else r = 0; }
    itemsDistintos = q1('select count(distinct item_id) n from intentos_item where alumno_id=?', alumnoId)?.n || 0;
    correctosDistintos = q1('select count(distinct item_id) n from intentos_item where alumno_id=? and correcto=1', alumnoId)?.n || 0;
    xp += correctosDistintos * 3; // cada ejercicio resuelto suma UNA vez
    temasDom = q1('select count(*) n from dominio where alumno_id=? and valor>=85', alumnoId)?.n || 0;
  } catch (e) {}
  // ⭐ Estrellas (libro mayor persistente) y 🔥 racha de días practicando (derivada de intentos_item, hora de Lima).
  let estrellas = 0, rachaDias = 0, mejorRachaDias = 0;
  try { estrellas = q1('select coalesce(sum(valor),0) n from recompensas where alumno_id=?', alumnoId)?.n || 0; } catch (e) {}
  try {
    const dias = q("select distinct date(ts,'-5 hours') d from intentos_item where alumno_id=? order by 1", alumnoId).map(r => r.d).filter(Boolean);
    const dnum = s => Math.round(new Date(s + 'T00:00:00Z').getTime() / 864e5);
    let run1 = 0, prev = null; for (const d of dias) { const n = dnum(d); run1 = (prev != null && n === prev + 1) ? run1 + 1 : 1; mejorRachaDias = Math.max(mejorRachaDias, run1); prev = n; }
    if (dias.length) { const hoyL = Math.round(new Date(Date.now() - 5 * 3600e3).setUTCHours(0, 0, 0, 0) / 864e5), ult = dnum(dias[dias.length - 1]);
      if (ult === hoyL || ult === hoyL - 1) { rachaDias = 1; for (let i = dias.length - 2; i >= 0; i--) { if (dnum(dias[i]) === dnum(dias[i + 1]) - 1) rachaDias++; else break; } } }
  } catch (e) {}
  let ni = 0; for (let i = 0; i < NIVELES.length; i++) if (xp >= NIVELES[i].min) ni = i;
  const actual = NIVELES[ni], sig = NIVELES[ni + 1] || null, progreso = sig ? Math.max(0, Math.min(100, Math.round((xp - actual.min) / (sig.min - actual.min) * 100))) : 100;
  // insignias (siempre encuadradas en positivo; las no logradas quedan «por lograr»)
  let racha = 0, mejorRacha = 0; for (const a of as) { if (a.estado === 'P' || a.estado === 'J') { racha++; mejorRacha = Math.max(mejorRacha, racha); } else if (a.estado === 'F') racha = 0; }
  const as30 = as.filter(a => a.fecha >= desde30), faltas30 = as30.filter(a => a.estado === 'F').length, pct30 = as30.length ? Math.round(as30.filter(a => a.estado !== 'F').length / as30.length * 100) : null;
  const vencidas = q1("select count(*) n from tareas t left join entregas e on e.tarea_id=t.id and e.alumno_id=? where t.aula_id=? and t.entrega<? and (e.estado is null or e.estado='pendiente')", alumnoId, al.aula_id, hoy()).n;
  const tieneAD = notas.some(v => v >= 3.5);
  let subiendo = false; if (notas.length >= 4) { const m = Math.floor(notas.length / 2), a1 = notas.slice(0, notas.length - m), a2 = notas.slice(notas.length - m); subiendo = (a2.reduce((x, y) => x + y, 0) / a2.length) - (a1.reduce((x, y) => x + y, 0) / a1.length) >= 0.25; }
  const insignias = [
    { id: 'puntual', emoji: '🎯', nombre: 'Puntualísimo', desc: '10 días seguidos asistiendo', logrado: mejorRacha >= 10 },
    { id: 'mesperf', emoji: '📅', nombre: 'Mes perfecto', desc: 'Sin faltas en 30 días', logrado: as30.length >= 15 && faltas30 === 0 },
    { id: 'constante', emoji: '💯', nombre: 'Constante', desc: '95% de asistencia (30 días)', logrado: pct30 != null && pct30 >= 95 },
    { id: 'cumplidor', emoji: '✅', nombre: 'Cumplidor(a)', desc: '10 tareas entregadas', logrado: entregadas >= 10 },
    { id: 'aldia', emoji: '🚀', nombre: 'Al día', desc: 'Sin tareas pendientes vencidas', logrado: vencidas === 0 && entregadas > 0 },
    { id: 'estrellaAD', emoji: '🌟', nombre: 'Estrella AD', desc: 'Una nota sobresaliente', logrado: tieneAD },
    { id: 'ensubida', emoji: '📈', nombre: 'En subida', desc: 'Tus notas vienen mejorando', logrado: subiendo },
    { id: 'reconocido', emoji: '🏆', nombre: 'Reconocido(a)', desc: 'Un logro en tu bitácora', logrado: recon >= 1 },
    { id: 'practicante', emoji: '🧠', nombre: 'Practicante', desc: 'Resolviste 20 ejercicios distintos', logrado: itemsDistintos >= 20 },
    { id: 'enracha', emoji: '🔥', nombre: 'En racha', desc: '5 aciertos seguidos', logrado: mejorRachaAc >= 5 },
    { id: 'maestria', emoji: '🧩', nombre: 'Maestría', desc: 'Dominas un tema (85+)', logrado: temasDom >= 1 },
    { id: 'coleccionista', emoji: '⭐', nombre: 'Coleccionista', desc: 'Ganaste 5 estrellas', logrado: estrellas >= 5 },
    { id: 'constancia', emoji: '📆', nombre: 'Constancia', desc: '3 días seguidos practicando', logrado: mejorRachaDias >= 3 },
  ];
  return { xp, nivel: ni + 1, nivelNombre: actual.nombre, nivelEmoji: actual.emoji, progreso, siguiente: sig ? { nombre: sig.nombre, emoji: sig.emoji, faltan: sig.min - xp } : null, insignias, ganadas: insignias.filter(i => i.logrado).length, estrellas, rachaDias, mejorRachaDias, rachaAciertos: mejorRachaAc };
}

// ---------- resumen de un alumno (lo que ve su familia) ----------
function fichaAlumno(aid, u) {
  const al = q1('select * from alumnos where id=?', aid), au = q1('select * from aulas where id=?', al.aula_id), col = q1('select * from colegios where id=?', al.colegio_id);
  const cursos = q('select * from cursos c where c.aula_id=? and (not exists(select 1 from matricula m where m.curso_id=c.id) or exists(select 1 from matricula m where m.curso_id=c.id and m.alumno_id=?)) order by c.id', al.aula_id, aid).map(c => {
    const ev = q('select e.*, n.valor, n.comentario from evaluaciones e left join notas n on n.evaluacion_id=e.id and n.alumno_id=? where e.curso_id=? order by e.fecha', aid, c.id);
    const vals = ev.map(e => aNum(e.valor, au.escala)).filter(v => v != null); const p = vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
    return { id: c.id, nombre: c.nombre, color: c.color, curso_padre: c.curso_padre || null, promedio: letraDe(p, au.escala), num: p, evaluaciones: ev.map(e => ({ id: e.id, titulo: e.titulo, fecha: e.fecha, bimestre: e.bimestre, valor: e.valor || null, comentario: e.comentario || '' })) };
  });
  const asis = q('select fecha, estado from asistencia where alumno_id=? order by fecha desc limit 120', aid);
  const tareas = q("select t.id, t.titulo, t.descripcion, t.entrega, c.nombre curso, coalesce(e.estado,'pendiente') estado from tareas t left join cursos c on c.id=t.curso_id left join entregas e on e.tarea_id=t.id and e.alumno_id=? where t.aula_id=? order by t.entrega desc limit 60", aid, al.aula_id);
  const inc = q('select fecha, tipo, descripcion from incidencias where alumno_id=? ' + (esStaff(u) ? '' : 'and visible_padre=1 ') + 'order by fecha desc limit 60', aid);
  const com = q('select id, titulo, texto, creado from comunicados where aula_id=? or (aula_id is null and colegio_id=?) order by id desc limit 30', al.aula_id, al.colegio_id);
  const doc = (au.docente_id && q1('select nombre, especialidad from usuarios where id=?', au.docente_id)) || {};
  return { alumno: { id: al.id, nombres: al.nombres, apellidos: al.apellidos, foto: !!al.foto, nacimiento: al.nacimiento }, aula: { id: au.id, nombre: au.nombre, grado: au.grado, seccion: au.seccion, nivel: au.nivel, escala: au.escala, meet: au.meet, horario: au.horario, periodos: au.periodos || 4 }, colegio: { nombre: col.nombre, color: col.color, logo: !!col.logo, lema: col.lema, whatsapp: col.whatsapp }, docente: (au.docente_nombre && au.docente_nombre.trim()) || doc.nombre, docenteEsp: doc.especialidad || '', cursos, asistencia: asis, tareas, incidencias: inc, comunicados: com, riesgo: riesgo(aid), logros: logros(aid) };
}

// ---------- HTTP ----------
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.ico': 'image/x-icon', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.mp4': 'video/mp4', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg' };
const SEG = { 'x-content-type-options': 'nosniff', 'referrer-policy': 'same-origin', 'x-frame-options': 'DENY', 'permissions-policy': 'camera=(self), microphone=(self)' };
function send(res, code, body, req) { let b = Buffer.from(JSON.stringify(body)); const h = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...SEG }; if (req && /gzip/.test(req.headers['accept-encoding'] || '') && b.length > 1500) { b = zlib.gzipSync(b); h['content-encoding'] = 'gzip'; } res.writeHead(code, h); res.end(b); }
const json = (req, max = 4e6) => new Promise((ok, no) => { let b = ''; req.on('data', c => { b += c; if (b.length > max) { no(new Error('Archivo muy grande')); req.destroy(); } }); req.on('end', () => { try { ok(b ? JSON.parse(b) : {}); } catch (e) { ok({}); } }); });
const LIM = new Map(); const limite = (ip, k, max, ms = 60000) => { const key = ip + '|' + k, t = Date.now(), r = LIM.get(key) || { n: 0, t }; if (t - r.t > ms) { r.n = 0; r.t = t; } r.n++; LIM.set(key, r); return r.n > max; };
setInterval(() => { LIM.clear(); run('delete from sesiones where expira<?', Date.now()); }, 10 * 60000).unref();
// Solo creemos las cabeceras de IP si la conexión viene del túnel de Cloudflare en esta misma máquina;
// si alguien entra directo por el puerto, podría inventarlas para saltarse los límites de intentos.
const desdeTunel = req => /^(127\.0\.0\.1|::1|::ffff:127\.0\.0\.1)$/.test(String(req.socket.remoteAddress || ''));
const ipDe = req => (desdeTunel(req) && String(req.headers['cf-connecting-ip'] || req.headers['x-forwarded-for'] || '').split(',')[0].trim()) || String(req.socket.remoteAddress || '');
const usuarioDe = req => { const t = String(req.headers.authorization || '').replace(/^Bearer /, ''); if (!t) return null; const s = q1('select * from sesiones where token=? and expira>?', t, Date.now()); if (!s) return null; const u = q1('select * from usuarios where id=? and activo=1', s.usuario_id); return u ? { ...u, token: t } : null; };

// imágenes privadas: solo JPG/PNG/WEBP reales y de hasta 1,5 MB (el navegador ya las achica antes de subir)
function guardarImagen(dataUrl) {
  const m = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(String(dataUrl || '')); if (!m) throw new Error('Imagen no válida');
  const buf = Buffer.from(m[2], 'base64'); if (buf.length > 1.5e6) throw new Error('La imagen es muy pesada');
  const ok = (buf[0] === 0xff && buf[1] === 0xd8) || buf.slice(0, 4).toString('hex') === '89504e47' || buf.slice(8, 12).toString() === 'WEBP'; if (!ok) throw new Error('Imagen no válida');
  const id = crypto.randomBytes(12).toString('hex') + '.' + (m[1] === 'jpeg' ? 'jpg' : m[1]); fs.writeFileSync(path.join(ARCH, id), buf); return id;
}
const borrarArchivo = id => { if (id && /^[a-f0-9]{24}\.(jpg|png|webp)$/.test(id)) fs.rmSync(path.join(ARCH, id), { force: true }); };

const API = {};
// --- cuentas ---
API['POST /api/registro'] = async ({ b, ip }) => { // docente nuevo: crea su colegio con prueba gratis
  if (!/^(127\.0\.0\.1|::1|::ffff:127\.0\.0\.1)$/.test(ip) && limite(ip, 'reg', 15, 3600e3)) throw 'Demasiados registros desde tu conexión. Espera un rato e intenta de nuevo.'; // en tu propia PC no hay límite
  const email = String(b.email || '').toLowerCase().trim(); if (!emailOk(email)) throw 'Escribe un correo válido'; if (String(b.clave || '').length < 8) throw 'La contraseña debe tener al menos 8 caracteres';
  if (q1('select 1 from usuarios where email=?', email)) throw 'Ese correo ya tiene cuenta. Inicia sesión.';
  const nombre = limpio(b.nombre, 80), colegio = limpio(b.colegio, 100) || ('Aula de ' + nombre); if (nombre.length < 3) throw 'Escribe tu nombre';
  const esDir = b.tipo === 'colegio' || b.tipo === 'instituto', tipoCentro = b.tipo === 'instituto' ? 'instituto' : 'colegio';
  const cid = run('insert into colegios(nombre, plan, vence, tipo) values(?,?,?,?)', colegio, 'prueba', new Date(Date.now() + PRUEBA_DIAS * DIA).toISOString(), tipoCentro).lastInsertRowid;
  const rol = esDir ? 'director' : 'docente';
  const uid = run('insert into usuarios(email, nombre, hash, rol, colegio_id, telefono) values(?,?,?,?,?,?)', email, nombre, hashPass(b.clave), rol, cid, limpio(b.telefono, 20)).lastInsertRowid;
  audit(uid, 'registro', colegio); try { crecer.alRegistrar({ uid, cid, b, email, nombre }); } catch (e) { console.log('[ProfeTok] Crecimiento: ' + e.message); }
  try { enviarBienvenida({ email, nombre, colegio, tipoCentro }); } catch (e) { console.log('[ProfeTok] Bienvenida: ' + e.message); }
  return { token: nuevaSesion(uid) };
};
API['POST /api/entrar'] = async ({ b, ip }) => {
  if (!/^(127\.0\.0\.1|::1|::ffff:127\.0\.0\.1)$/.test(ip) && limite(ip, 'login', 10, 15 * 60000)) throw 'Demasiados intentos. Espera 15 minutos.';
  const em = String(b.email || '').toLowerCase().trim().slice(0, 190), u = q1('select * from usuarios where (email=? or usuario=?) and activo=1', em, em);
  // tope por cuenta (aunque cambien de IP) y registro de cada intento fallido para el panel de seguridad del dueño
  if (u && q1("select count(*) n from auditoria where accion='login fallido' and detalle like ? and fecha>datetime('now','-30 minutes')", em + ' |%').n >= 12) throw 'Demasiados intentos con esta cuenta. Espera 30 minutos.';
  if (!u || !verPass(b.clave, u.hash)) { audit(null, 'login fallido', `${em} | ${ip}`); throw 'Correo o contraseña incorrectos'; } audit(u.id, 'entrar'); return { token: nuevaSesion(u.id) };
};
API['POST /api/salir'] = async ({ u }) => { if (u) run('delete from sesiones where token=?', u.token); return { ok: 1 }; };
API['POST /api/clave'] = async ({ u, b }) => { if (!verPass(b.actual, u.hash)) throw 'Tu contraseña actual no es correcta'; if (String(b.nueva || '').length < 8) throw 'La nueva contraseña debe tener al menos 8 caracteres'; run('update usuarios set hash=? where id=?', hashPass(b.nueva), u.id); run('delete from sesiones where usuario_id=? and token<>?', u.id, u.token); return { ok: 1 }; };
// 🔐 Entrar o registrarse con Google. El ID de cliente es PÚBLICO (va en la página); el dueño lo pega en Ajustes o se pone en AULA_GOOGLE_ID.
const googleId = () => String(E.AULA_GOOGLE_ID || getS('googleId', '')).trim();
async function verificarGoogle(cred) {
  const cid = googleId(); if (!cid) throw 'El acceso con Google aún no está configurado';
  if (!cred || typeof cred !== 'string' || cred.length > 5000 || !/^[\w.-]+$/.test(cred)) throw 'Credencial de Google no válida';
  let j; try { const r = await fetch('https://oauth2.googleapis.com/tokeninfo?id_token=' + encodeURIComponent(cred), { signal: AbortSignal.timeout(10000) }); j = await r.json().catch(() => ({})); if (!r.ok) throw 0; } catch (e) { throw 'No pude verificar tu cuenta de Google. Intenta de nuevo.'; }
  if (j.aud !== cid) throw 'Esta app de Google no coincide con la configuración';
  if (j.iss && !/^(https:\/\/)?accounts\.google\.com$/.test(String(j.iss))) throw 'Emisor de Google no válido';
  if (j.exp && +j.exp * 1000 < Date.now() - 5000) throw 'Tu acceso de Google expiró. Intenta de nuevo.';
  const email = String(j.email || '').toLowerCase().trim();
  if (!emailOk(email) || String(j.email_verified) !== 'true') throw 'Tu correo de Google no está verificado';
  return { email, nombre: limpio(j.name, 80) || email.split('@')[0] };
}
API['POST /api/google'] = async ({ b, ip }) => {
  if (!/^(127\.0\.0\.1|::1|::ffff:127\.0\.0\.1)$/.test(ip) && limite(ip, 'google', 20, 3600e3)) throw 'Demasiados intentos. Espera un rato.';
  const { email, nombre } = await verificarGoogle(b.credential);
  const u = q1('select * from usuarios where email=? and activo=1', email);
  if (u) { audit(u.id, 'entrar', 'google'); return { token: nuevaSesion(u.id), nuevo: false }; }
  if (q1('select 1 from usuarios where email=?', email)) throw 'Ese correo tiene una cuenta desactivada. Escríbenos.';
  const esDir = b.tipo === 'colegio' || b.tipo === 'instituto', tipoCentro = b.tipo === 'instituto' ? 'instituto' : 'colegio';
  const colegio = limpio(b.colegio, 100) || ('Aula de ' + nombre), rol = esDir ? 'director' : 'docente';
  const cid = run('insert into colegios(nombre, plan, vence, tipo) values(?,?,?,?)', colegio, 'prueba', new Date(Date.now() + PRUEBA_DIAS * DIA).toISOString(), tipoCentro).lastInsertRowid;
  const uid = run('insert into usuarios(email, nombre, hash, rol, colegio_id) values(?,?,?,?,?)', email, nombre, hashPass(crypto.randomBytes(18).toString('base64url')), rol, cid).lastInsertRowid;
  audit(uid, 'registro', colegio + ' (google)'); try { crecer.alRegistrar({ uid, cid, b, email, nombre }); } catch (e) { console.log('[ProfeTok] Crecimiento: ' + e.message); }
  try { enviarBienvenida({ email, nombre, colegio, tipoCentro }); } catch (e) { console.log('[ProfeTok] Bienvenida: ' + e.message); }
  return { token: nuevaSesion(uid), nuevo: true };
};
API['GET /api/inicio-config'] = async () => ({ google: !!googleId(), googleId: googleId(), soporte: (E.AULA_WHATSAPP || getS('soporteWa', '')).replace(/\D/g, '') });
// invitación: el docente crea un enlace para el padre (o el alumno) y lo manda por WhatsApp
API['GET /api/invitacion'] = async ({ url }) => { const i = q1('select * from invitaciones where token=? and usado=0', url.searchParams.get('t')); if (!i || Date.now() - i.creado > 30 * DIA) throw 'Esta invitación ya no es válida. Pide una nueva a tu docente.'; const al = q1('select * from alumnos where id=?', i.alumno_id), col = q1('select nombre from colegios where id=?', al.colegio_id); return { rol: i.rol, alumno: al.nombres, colegio: col.nombre }; };
API['POST /api/aceptar'] = async ({ b, ip }) => {
  if (limite(ip, 'acep', 10, 3600e3)) throw 429;
  const i = q1('select * from invitaciones where token=? and usado=0', String(b.t || '')); if (!i || Date.now() - i.creado > 30 * DIA) throw 'Esta invitación ya no es válida';
  const al = q1('select * from alumnos where id=?', i.alumno_id), email = String(b.email || '').toLowerCase().trim(); if (!emailOk(email)) throw 'Escribe un correo válido';
  if (!b.acepto) throw 'Debes aceptar la política de privacidad';
  let u = q1('select * from usuarios where email=?', email);
  if (u) { if (!verPass(b.clave, u.hash)) throw 'Ese correo ya tiene cuenta: escribe su contraseña para vincular a tu hijo'; if (!['padre', 'alumno'].includes(u.rol)) throw 'Ese correo es de un docente. Usa otro correo para la cuenta de familia.'; }
  else { if (String(b.clave || '').length < 8) throw 'La contraseña debe tener al menos 8 caracteres'; const id = run('insert into usuarios(email, nombre, hash, rol, colegio_id, telefono) values(?,?,?,?,?,?)', email, limpio(b.nombre, 80) || (i.rol === 'alumno' ? al.nombres : 'Familia de ' + al.nombres), hashPass(b.clave), i.rol, al.colegio_id, limpio(b.telefono, 20)).lastInsertRowid; u = q1('select * from usuarios where id=?', id); }
  run('insert or ignore into familia(padre_id, alumno_id, parentesco) values(?,?,?)', u.id, al.id, limpio(b.parentesco, 30) || (i.rol === 'alumno' ? 'alumno' : 'apoderado'));
  if (i.rol === 'padre') run('update alumnos set consentimiento=1 where id=?', al.id);
  run('update invitaciones set usado=1 where token=?', i.token); audit(u.id, 'vinculo', 'alumno ' + al.id); return { token: nuevaSesion(u.id) };
};

// --- quién soy ---
API['GET /api/yo'] = async ({ u }) => {
  const col = u.colegio_id ? q1('select * from colegios where id=?', u.colegio_id) : null;
  const r = { usuario: { id: u.id, nombre: u.nombre, email: u.email, rol: u.rol, telefono: u.telefono || '', terminos: u.terminos == null ? 1 : u.terminos, alcance: alcanceDe(u), especialidad: u.especialidad || '' }, colegio: col && { id: col.id, nombre: col.nombre, color: col.color, lema: col.lema, logo: !!col.logo, whatsapp: col.whatsapp, tipo: col.tipo || 'colegio' }, academico: academico.config(col && col.tipo), membresia: membresia(col), planes: PLANES, soporte: E.AULA_WHATSAPP || getS('soporteWa', ''), mp: pagosM.listo(), izipay: izipay.listo(), bonoPronto: BONO_PRONTO, ...(['docente', 'director'].includes(u.rol) ? { saldo: saldoM.saldoDe(u.colegio_id), ultimoPago: q1("select plan, meses, metodo, monto from pagos where colegio_id=? and estado='aprobado' order by id desc limit 1", u.colegio_id) || null, auto: pagosM.suscripcion(u.colegio_id) } : {}) };
  r.bienvenida = !!u.bienvenida && u.rol !== 'dueno'; // 👋 ¿mostrarle el saludo de bienvenida (una sola vez)?
  if (u.rol === 'padre' || u.rol === 'alumno') r.noLeidos = q1('select count(*) n from avisos where padre_id=? and leido is null', u.id).n;
  if (esStaff(u) && u.rol !== 'dueno' && u.colegio_id) r.recadosPend = recadosM.pendientesDe(u);
  // 🏛️ ¿puede editar los datos del colegio? director/secretaria sí; docente solo si es independiente (sin dirección ni secretaría)
  if (esStaff(u) && u.colegio_id) r.editaColegio = ['director', 'secretaria'].includes(u.rol) || (u.rol === 'docente' && !q1("select 1 from usuarios where colegio_id=? and rol in ('director','secretaria') and id<>? and activo=1", u.colegio_id, u.id));
  if (esStaff(u) && u.colegio_id) { const verTodo = u.rol === 'director' || u.rol === 'secretaria'; const au = q(verTodo ? 'select id from aulas where colegio_id=?' : 'select id from aulas where docente_id=?', verTodo ? u.colegio_id : u.id).map(a => a.id); // 📬 mensajes de familias sin responder + justificaciones pendientes (para el badge del menú «Familias»)
    const fSec = filtroSecSQL(u); // los mensajes para Secretaría solo cuentan para quien corresponde
    const enA = au.length ? `(${au.join(',')})` : '(0)';
    // Dirección/secretaría: mensajes de sus aulas. Docente: SOLO los dirigidos a él (tutor o docente de área). Justificaciones: siempre por aula (tutoría).
    const mCount = verTodo
      ? `(select count(*) from mensajes m join alumnos a on a.id=m.alumno_id where a.aula_id in ${enA} and coalesce(m.de,'padre')='padre' and m.respuesta is null and m.leido_docente is null${fSec})`
      : `(select count(*) from mensajes m where m.docente_id=${+u.id} and coalesce(m.de,'padre')='padre' and m.respuesta is null and m.leido_docente is null${fSec})`;
    r.msjPend = q1(`select ${mCount} + (select count(*) from justificaciones j join alumnos a on a.id=j.alumno_id where a.aula_id in ${enA} and j.estado='pendiente') n`).n; }
  if (u.rol === 'padre' || u.rol === 'alumno') { const cc = {}; r.hijos = q('select a.id, a.nombres, a.apellidos, a.foto is not null foto, x.nombre aula, x.grado, x.vacacional, x.colegio_id from familia f join alumnos a on a.id=f.alumno_id join aulas x on x.id=a.aula_id where f.padre_id=?', u.id).filter(h => !h.vacacional || vacacionalActivo(cc[h.colegio_id] || (cc[h.colegio_id] = q1('select * from colegios where id=?', h.colegio_id)))); }
  if (esStaff(u)) r.aulas = q(`select x.*, (select count(*) from alumnos where aula_id=x.id) alumnos, coalesce(nullif(x.docente_nombre,''), u.nombre) docente from aulas x left join usuarios u on u.id=x.docente_id where ${u.rol === 'docente' ? 'x.id in (select id from aulas where docente_id=? union select aula_id from cobertura where usuario_id=?)' : (u.rol === 'director' || u.rol === 'secretaria') ? 'x.colegio_id=?' : '1=1 or ?'} order by x.id`, ...(u.rol === 'docente' ? [u.id, u.id] : [u.colegio_id || 0]));
  if (u.rol === 'director' || u.rol === 'secretaria') { r.docentes = q("select id, nombre, email, carrera, alcance, (select group_concat(aula_id) from cobertura where usuario_id=usuarios.id) coberturaAulas from usuarios where colegio_id=? and rol='docente' and activo=1", u.colegio_id); r.secretarias = q("select id, nombre, email from usuarios where colegio_id=? and rol='secretaria' and activo=1", u.colegio_id); }
  if (['docente', 'director'].includes(u.rol) && u.colegio_id) { try { r.facturacion = pagosM.precio(u.rol === 'director' ? 'colegio' : 'docente', 1, '', u.colegio_id); } catch (e) {} }
  if (esStaff(u) && col) r.vacacional = { activo: vacacionalActivo(col), manual: col.vacacional_manual || '' };
  return r;
};

// 🎓 El docente (o cualquier staff) guarda su propio curso/especialidad, para que las familias sepan qué enseña.
API['POST /api/mi-especialidad'] = async ({ u, b }) => {
  if (!esStaff(u)) throw 403;
  const esp = String(b.especialidad || '').replace(/\s+/g, ' ').trim().slice(0, 60);
  run('update usuarios set especialidad=? where id=?', esp || null, u.id);
  return { ok: 1, especialidad: esp };
};

// 🔔 Contador liviano de pendientes (para sonar la campanita AL LLEGAR, con la app abierta).
//   padre/alumno: avisos sin leer · docente/dirección/secretaría: mensajes de familias sin responder + justificaciones + recados pendientes.
API['GET /api/pendientes'] = async ({ u }) => {
  if (['padre', 'alumno'].includes(u.rol)) return { n: q1('select count(*) n from avisos where padre_id=? and leido is null', u.id).n };
  if (!esStaff(u) || u.rol === 'dueno' || !u.colegio_id) return { n: 0 };
  const verTodo = u.rol === 'director' || u.rol === 'secretaria';
  const au = q(verTodo ? 'select id from aulas where colegio_id=?' : 'select id from aulas where docente_id=?', verTodo ? u.colegio_id : u.id).map(a => a.id);
  const fSec = filtroSecSQL(u); // los mensajes para Secretaría solo cuentan para quien corresponde (secretaria; dirección si no hay secretaria)
  const enA = au.length ? `(${au.join(',')})` : '(0)';
  const mCount = verTodo
    ? `(select count(*) from mensajes m join alumnos a on a.id=m.alumno_id where a.aula_id in ${enA} and coalesce(m.de,'padre')='padre' and m.respuesta is null and m.leido_docente is null${fSec})`
    : `(select count(*) from mensajes m where m.docente_id=${+u.id} and coalesce(m.de,'padre')='padre' and m.respuesta is null and m.leido_docente is null${fSec})`;
  const msj = q1(`select ${mCount} + (select count(*) from justificaciones j join alumnos a on a.id=j.alumno_id where a.aula_id in ${enA} and j.estado='pendiente') n`).n;
  let rec = 0; try { rec = recadosM.pendientesDe(u) || 0; } catch (e) {}
  return { n: msj + rec, msj, rec }; // desglose para refrescar en vivo los badges «Familias» y «Recados»
};

// 👋 El usuario ya vio su saludo de bienvenida: no mostrarlo de nuevo.
API['POST /api/bienvenida-vista'] = async ({ u }) => { run('update usuarios set bienvenida=0 where id=?', u.id); return { ok: 1 }; };

// 🩺 Salud del sistema (solo dueño, solo lectura): para vigilar que todo esté sano al crecer (FASE 9).
API['GET /api/estado-sistema'] = async ({ u }) => {
  if (u.rol !== 'dueno') throw 403;
  const dbFile = path.join(DATA, 'aula.db');
  const dbKb = (E.AULA_PG || E.AULA_PG_HOST)
    ? (() => { try { return Math.round((q1('select pg_database_size(current_database()) b').b) / 1024); } catch (e) { return 0; } })()
    : (() => { try { return Math.round(fs.statSync(dbFile).size / 1024); } catch (e) { return 0; } })();
  let locales = []; try { locales = fs.readdirSync(path.join(DATA, 'respaldos')).filter(x => /^aula-\d{4}-\d{2}-\d{2}\.db$/.test(x)).sort(); } catch (e) {}
  const porRol = {}; for (const r of q('select rol, count(*) n from usuarios where activo=1 group by rol')) porRol[r.rol] = r.n;
  return {
    colegios: q1('select count(*) n from colegios').n,
    aulas: q1('select count(*) n from aulas').n,
    alumnos: q1('select count(*) n from alumnos').n,
    usuarios: porRol,
    bd: { kb: dbKb, mb: +(dbKb / 1024).toFixed(1) },
    respaldoLocal: { ultimo: locales[locales.length - 1] || null, cantidad: locales.length },
    respaldoNube: getS('nube_estado', {}),
    uptimeHoras: +(process.uptime() / 3600).toFixed(1),
    memoriaMB: Math.round(process.memoryUsage().rss / 1048576),
    node: process.version,
    hora: new Date().toISOString(),
  };
};

// --- colegio (encabezado institucional) ---
API['POST /api/colegio'] = async ({ u, b }) => {
  if (!['docente', 'director', 'secretaria'].includes(u.rol)) throw 403; const c = q1('select * from colegios where id=?', u.colegio_id);
  if (u.rol === 'docente' && q1("select 1 from usuarios where colegio_id=? and rol in ('director','secretaria') and id<>? and activo=1", c.id, u.id)) throw 'Los datos del colegio los cambia la dirección o la secretaría';
  let logo = c.logo; if (b.logo) { const nuevo = guardarImagen(b.logo); borrarArchivo(logo); logo = nuevo; } if (b.quitarLogo) { borrarArchivo(logo); logo = null; }
  const tipo = ['colegio', 'instituto'].includes(b.tipo) ? b.tipo : (c.tipo || 'colegio');
  run('update colegios set nombre=?, color=?, lema=?, logo=?, whatsapp=?, tipo=? where id=?', limpio(b.nombre, 100) || c.nombre, /^#[0-9a-f]{6}$/i.test(b.color || '') ? b.color : c.color, limpio(b.lema, 120), logo, limpio(b.whatsapp, 20).replace(/[^\d+]/g, ''), tipo, c.id);
  return { ok: 1 };
};
// 🏖️ Modo Vacacional (ciclo de verano): estado y control manual del director
API['GET /api/vacacional'] = async ({ u }) => {
  if (!esStaff(u) || !u.colegio_id) throw 403; const col = q1('select * from colegios where id=?', u.colegio_id);
  const aulas = q("select x.id, x.nombre, x.nivel, x.grado, x.seccion, (select count(*) from alumnos where aula_id=x.id) alumnos, coalesce(nullif(x.docente_nombre,''), du.nombre) docente from aulas x left join usuarios du on du.id=x.docente_id where x.colegio_id=? and x.vacacional=1 order by x.id", u.colegio_id);
  const mes = +new Date(Date.now() - 5 * 3600e3).toISOString().slice(5, 7);
  return { activo: vacacionalActivo(col), manual: col.vacacional_manual || '', mes, aulas, instituto: (col.tipo === 'instituto'), puedeControlar: u.rol === 'director' };
};
API['POST /api/vacacional'] = async ({ u, b }) => {
  if (u.rol !== 'director') throw 403; const estado = ['abierto', 'cerrado', 'auto'].includes(b.estado) ? b.estado : null; if (!estado) throw 'Estado no válido';
  run('update colegios set vacacional_manual=? where id=?', estado === 'auto' ? null : estado, u.colegio_id); audit(u.id, 'vacacional', estado);
  const col = q1('select * from colegios where id=?', u.colegio_id); return { activo: vacacionalActivo(col), manual: col.vacacional_manual || '' };
};
const MAX_SECRE = 5; // secretarias incluidas por colegio/instituto
// 🧑‍🏫 Fija el "alcance" (E. Física / auxiliar / docente de aula) y las aulas que cubre. Solo aulas del propio colegio (aislamiento).
const fijarAlcance = (colegioId, uid, variante, area, aulas) => {
  let alc = null;
  if (variante === 'area') alc = JSON.stringify({ tipo: 'area', area: limpio(area, 40) || 'Educación Física' });
  else if (variante === 'auxiliar') alc = JSON.stringify({ tipo: 'auxiliar' });
  run('update usuarios set alcance=? where id=?', alc, uid);
  if (Array.isArray(aulas)) { run('delete from cobertura where usuario_id=?', uid); for (const aid of aulas.slice(0, 300)) if (q1('select 1 from aulas where id=? and colegio_id=?', +aid, colegioId)) run('insert or ignore into cobertura(usuario_id, aula_id) values(?,?)', uid, +aid); }
};
const VARIANTES = ['aula', 'area', 'auxiliar'];
API['POST /api/docente'] = async ({ u, b }) => { // el director agrega docentes (sin costo extra: el plan se cobra por alumno) o secretarias (hasta 5)
  if (u.rol !== 'director') throw 403; const col = q1('select * from colegios where id=?', u.colegio_id);
  const esSec = b.rol === 'secretaria', ROL = esSec ? 'secretaria' : 'docente', CARGO = esSec ? 'secretaria' : 'docente';
  const variante = (!esSec && VARIANTES.includes(b.variante)) ? b.variante : 'aula';
  if (b.quitar) { const d = q1("select * from usuarios where id=? and colegio_id=? and rol in ('docente','secretaria')", +b.quitar, u.colegio_id); if (!d) throw 404; run('update usuarios set activo=0 where id=?', d.id); run('delete from sesiones where usuario_id=?', d.id); run('delete from cobertura where usuario_id=?', d.id); audit(u.id, 'quitar ' + d.rol, d.email); return { ok: 1 }; } // sus aulas y datos quedan en el colegio
  if (col.plan === 'docente') throw `Tu plan Docente es solo para ti. Para sumar ${esSec ? 'una secretaria' : 'docentes'}, pasa al plan Colegio/Instituto.`;
  if (esSec) { const ns = q1("select count(*) n from usuarios where colegio_id=? and rol='secretaria' and activo=1", u.colegio_id).n; if (ns >= MAX_SECRE) throw `Puedes tener hasta ${MAX_SECRE} secretarias. Escríbenos si necesitas más.`; }
  const email = String(b.email || '').toLowerCase().trim(); if (!emailOk(email)) throw 'Correo no válido'; const ya = q1('select * from usuarios where email=?', email); if (ya) { if (ya.colegio_id === u.colegio_id && ya.rol === ROL && !ya.activo) { run('update usuarios set activo=1 where id=?', ya.id); const c2 = crypto.randomBytes(5).toString('base64url'); run('update usuarios set hash=? where id=?', hashPass(c2), ya.id); if (!esSec && b.carrera !== undefined) run('update usuarios set carrera=? where id=?', limpio(b.carrera, 40), ya.id); if (!esSec) fijarAlcance(u.colegio_id, ya.id, variante, b.area, b.aulas); return { clave: c2, volvio: true, cargo: CARGO }; } throw 'Ese correo ya tiene cuenta'; }
  const clave = crypto.randomBytes(5).toString('base64url'); const nid = run('insert into usuarios(email, nombre, hash, rol, colegio_id, carrera) values(?,?,?,?,?,?)', email, limpio(b.nombre, 80), hashPass(clave), ROL, u.colegio_id, esSec ? null : limpio(b.carrera, 40)).lastInsertRowid;
  if (!esSec) fijarAlcance(u.colegio_id, nid, variante, b.area, b.aulas); return { clave, cargo: CARGO, variante };
};
// Reconfigura a un docente existente: su variante (aula/área/auxiliar), el área y las aulas que cubre.
API['POST /api/alcance'] = async ({ u, b }) => {
  if (u.rol !== 'director') throw 403;
  const d = q1("select * from usuarios where id=? and colegio_id=? and rol='docente' and activo=1", +b.usuario_id, u.colegio_id); if (!d) throw 404;
  const variante = VARIANTES.includes(b.variante) ? b.variante : 'aula';
  fijarAlcance(u.colegio_id, d.id, variante, b.area, b.aulas);
  return { ok: 1, variante };
};

// --- aulas y cursos ---
API['POST /api/aula'] = async ({ u, b }) => {
  if (!esStaff(u)) throw 403; const col = q1('select * from colegios where id=?', u.colegio_id); if (!col) throw 'Para crear aulas entra con una cuenta de docente o director'; const m = membresia(col);
  const datos = [limpio(b.nombre, 60), limpio(b.nivel, 20), limpio(b.grado, 20), limpio(b.seccion, 10), b.escala === 'vigesimal' ? 'vigesimal' : 'letras', /^https:\/\/meet\.google\.com\/[a-z0-9-]{6,40}$/i.test(b.meet || '') ? b.meet : null, limpio(b.horario, 200), [2, 3, 4].includes(+b.periodos) ? +b.periodos : 4, limpio(b.docente_nombre, 60) || null];
  if (b.id) { const a = aulaDe(u, b.id); if (!a) throw 403; run('update aulas set nombre=?, nivel=?, grado=?, seccion=?, escala=?, meet=?, horario=?, periodos=?, docente_nombre=? where id=?', ...datos, a.id); if ((u.rol === 'director' || u.rol === 'secretaria') && b.docente_id !== undefined) { const valido = b.docente_id ? q1("select id from usuarios where id=? and colegio_id=? and rol='docente' and activo=1", +b.docente_id, u.colegio_id)?.id : null; run('update aulas set docente_id=? where id=?', valido || (u.rol === 'secretaria' ? null : u.id), a.id); } if (b.vacacional !== undefined) run('update aulas set vacacional=? where id=?', b.vacacional ? 1 : 0, a.id); return { id: a.id }; }
  const n = q1('select count(*) n from aulas where colegio_id=?', u.colegio_id).n, max = m.gratis ? (PLANES.colegio.aulas || 200) : m.prueba ? (u.rol === 'director' ? 10 : PLANES.docente.aulas) : (PLANES[col.plan]?.aulas || 2); if (n >= max) throw `Tu plan permite ${max} aulas. Mejora tu plan para crear más.`;
  const docValido = (u.rol === 'director' || u.rol === 'secretaria') && b.docente_id && q1("select id from usuarios where id=? and colegio_id=? and rol='docente' and activo=1", +b.docente_id, u.colegio_id) ? +b.docente_id : null;
  const docente = docValido || (u.rol === 'secretaria' ? null : u.id); // 👩‍💼 una secretaria no es docente: si no eligió uno, el aula queda SIN docente (no a nombre de la secretaria) para asignarlo después
  const id = run('insert into aulas(colegio_id, docente_id, nombre, nivel, grado, seccion, escala, meet, horario, periodos, docente_nombre, vacacional) values(?,?,?,?,?,?,?,?,?,?,?,?)', u.colegio_id, docente, ...datos, b.vacacional ? 1 : 0).lastInsertRowid;
  // en institutos la «carrera» no tiene cursos base del CNEB: los módulos/cursos los agrega el docente o la secretaria
  const base = (col.tipo === 'instituto') ? [] : ({ inicial: ['Comunicación', 'Matemática', 'Personal Social', 'Ciencia y Tecnología', 'Psicomotriz'], primaria: ['Comunicación', 'Matemática', 'Personal Social', 'Ciencia y Tecnología', 'Arte y Cultura', 'Educación Física', 'Educación Religiosa', 'Inglés'], secundaria: ['Comunicación', 'Matemática', 'Ciencias Sociales', 'Ciencia y Tecnología', 'DPCC', 'Inglés', 'Arte y Cultura', 'Educación Física', 'EPT'] }[datos[1]] || ['Comunicación', 'Matemática']);
  const colores = ['#0ea5e9', '#f59e0b', '#10b981', '#8b5cf6', '#ef4444', '#ec4899', '#14b8a6', '#6366f1', '#84cc16'];
  base.forEach((c, i) => run('insert into cursos(aula_id, nombre, color) values(?,?,?)', id, c, colores[i % colores.length]));
  try { contenidoM.topUp(id); } catch (e) { console.log('[ProfeTok] Siembra inicial: ' + e.message); } // 📚 contenido automático del primer día (banco CNEB) si el aula es elegible
  return { id };
};
API['POST /api/curso'] = async ({ u, b }) => { const a = aulaDe(u, b.aula_id); if (!a) throw 403;
  if (b.borrar) { run('delete from cursos where curso_padre=? and aula_id=?', +b.id, a.id); run('delete from cursos where id=? and aula_id=?', +b.id, a.id); return { ok: 1 }; } // borra el curso y sus subcursos
  if (b.id) { run('update cursos set nombre=? where id=? and aula_id=?', limpio(b.nombre, 50), +b.id, a.id); return { ok: 1 }; }
  let padre = null; if (b.curso_padre) { const p = q1('select id, curso_padre from cursos where id=? and aula_id=?', +b.curso_padre, a.id); if (!p) throw 'Curso padre no válido'; padre = p.curso_padre || p.id; } // máximo 2 niveles: un subcurso no tiene sub-subcursos
  return { id: run('insert into cursos(aula_id, nombre, color, curso_padre) values(?,?,?,?)', a.id, limpio(b.nombre, 50), '#64748b', padre).lastInsertRowid }; };
// 📋 Catálogo de cursos del colegio (lista común). Lo ve cualquier usuario del colegio; solo el staff lo edita.
API['GET /api/catalogo'] = async ({ u }) => { if (!u.colegio_id) throw 403; return { cursos: q('select id, nombre, activo from cursos_colegio where colegio_id=? order by activo desc, nombre', u.colegio_id), staff: esStaff(u) && u.rol !== 'docente' }; };
API['POST /api/catalogo'] = async ({ u, b }) => { if (!['director', 'secretaria', 'dueno'].includes(u.rol) || !u.colegio_id) throw 403;
  if (b.borrar) { run('delete from cursos_colegio where id=? and colegio_id=?', +b.id, u.colegio_id); return { ok: 1 }; }
  if (b.id) { run('update cursos_colegio set activo=? where id=? and colegio_id=?', b.activo ? 1 : 0, +b.id, u.colegio_id); return { ok: 1 }; }
  const nombre = limpio(b.nombre, 50); if (!nombre) throw 'Escribe el nombre del curso';
  if (q1('select 1 from cursos_colegio where colegio_id=? and lower(nombre)=lower(?)', u.colegio_id, nombre)) throw 'Ese curso ya está en el catálogo';
  return { id: run('insert into cursos_colegio(colegio_id, nombre) values(?,?)', u.colegio_id, nombre).lastInsertRowid }; };
API['GET /api/aula'] = async ({ u, url }) => {
  const a = aulaDe(u, url.searchParams.get('id')); if (!a) throw 403;
  const alumnos = q('select id, nombres, apellidos, foto is not null foto, nacimiento, dni, codigo_inst, turno, consentimiento, (select count(*) from familia f join usuarios x on x.id=f.padre_id where f.alumno_id=alumnos.id and x.rol=\'padre\') padres from alumnos where aula_id=? order by apellidos, nombres', a.id).map(x => ({ ...x, riesgo: riesgo(x.id) }));
  return { aula: a, cursos: q('select * from cursos where aula_id=? order by id', a.id), alumnos, colegio: q1('select nombre, color, lema, logo is not null logo from colegios where id=?', a.colegio_id) };
};

// --- alumnos ---
const turnoOk = t => ['mañana', 'tarde', 'noche'].includes(String(t || '').toLowerCase()) ? String(t).toLowerCase() : null;
API['POST /api/alumno'] = async ({ u, b }) => {
  if (!esStaff(u)) throw 403; const a = aulaDe(u, b.aula_id); if (!a) throw 403;
  const nombres = limpio(b.nombres, 60), apellidos = limpio(b.apellidos, 60); if (!nombres) throw 'Escribe los nombres del alumno';
  if (b.id) { if (!veAlumno(u, b.id)) throw 403; const al = q1('select * from alumnos where id=?', +b.id); let foto = al.foto; if (b.foto) { const nf = guardarImagen(b.foto); borrarArchivo(foto); foto = nf; } if (b.quitarFoto) { borrarArchivo(foto); foto = null; }
    run('update alumnos set nombres=?, apellidos=?, nacimiento=?, dni=?, notas_salud=?, codigo_inst=?, turno=?, foto=?, aula_id=? where id=?', nombres, apellidos, limpio(b.nacimiento, 10), limpio(b.dni, 12), limpio(b.notas_salud, 300), limpio(b.codigo_inst, 20), turnoOk(b.turno), foto, a.id, al.id); return { id: al.id }; }
  const foto = b.foto ? guardarImagen(b.foto) : null;
  return { id: run('insert into alumnos(aula_id, colegio_id, nombres, apellidos, nacimiento, dni, notas_salud, codigo_inst, turno, foto) values(?,?,?,?,?,?,?,?,?,?)', a.id, a.colegio_id, nombres, apellidos, limpio(b.nacimiento, 10), limpio(b.dni, 12), limpio(b.notas_salud, 300), limpio(b.codigo_inst, 20), turnoOk(b.turno), foto).lastInsertRowid };
};
API['POST /api/alumno-foto'] = async ({ u, b }) => { // la familia (o el staff) pone/cambia/quita la foto de su hijo(a); veAlumno asegura que solo sea el suyo
  const id = +b.id; if (!id || !veAlumno(u, id)) throw 403;
  const al = q1('select foto from alumnos where id=?', id); if (!al) throw 'No encontrado';
  if (b.quitarFoto) { borrarArchivo(al.foto); run('update alumnos set foto=? where id=?', null, id); return { ok: 1, foto: 0 }; }
  if (!b.foto) throw 'Falta la foto';
  const nf = guardarImagen(b.foto); borrarArchivo(al.foto); run('update alumnos set foto=? where id=?', nf, id); return { ok: 1, foto: 1 };
};
API['POST /api/alumnos-lote'] = async ({ u, b }) => { // pegar una lista (uno por línea: Apellidos, Nombres)
  const a = aulaDe(u, b.aula_id); if (!a) throw 403; let n = 0;
  for (const l of String(b.lista || '').split(/\r?\n/).slice(0, 200)) {
    const raw = String(l).replace(/[<>]/g, '');
    if (!raw.trim()) continue;
    // Separador entre apellidos y nombres: TAB (al copiar de Excel/SIAGIE), punto y coma, o coma.
    // Se detecta ANTES de limpiar, porque limpio() colapsa el tabulador en espacio.
    const m = raw.match(/^(.*?)[\t;,](.*)$/);
    let ap, no;
    if (m) { ap = limpio(m[1], 120); no = limpio(m[2].replace(/[\t;,]/g, ' '), 120); }
    else { const w = limpio(raw, 120).split(' '); ap = w.slice(0, 2).join(' '); no = w.slice(2).join(' '); } // sin separador: 2 primeras palabras = apellidos
    if (!ap && !no) continue;
    run('insert into alumnos(aula_id, colegio_id, nombres, apellidos) values(?,?,?,?)', a.id, a.colegio_id, no || ap, no ? ap : ''); n++;
  }
  return { n };
};
API['POST /api/alumno-borrar'] = async ({ u, b }) => { // borra al alumno y todos sus datos (derecho de cancelación)
  if (!esStaff(u) || !veAlumno(u, b.id)) throw 403; const al = q1('select * from alumnos where id=?', +b.id); borrarArchivo(al.foto);
  for (const c of q('select fotos from correcciones where alumno_id=?', al.id)) { try { for (const f of JSON.parse(c.fotos || '[]')) borrarArchivo(f); } catch (e) {} } // fotos de sus exámenes
  for (const { name } of q("select name from sqlite_master where type='table'")) if (q(`pragma table_info(${name})`).some(c => c.name === 'alumno_id')) run(`delete from ${name} where alumno_id=?`, al.id); // TODO lo suyo: notas, asistencia, avisos, mensajes, justificaciones, exámenes…
  run('delete from alumnos where id=?', al.id); audit(u.id, 'borrar alumno', al.nombres); return { ok: 1 };
};
API['POST /api/invitar'] = async ({ u, b }) => { if (!esStaff(u) || !veAlumno(u, b.alumno_id)) throw 403; const t = crypto.randomBytes(18).toString('base64url'); run('insert into invitaciones(token, alumno_id, rol, creado) values(?,?,?,?)', t, +b.alumno_id, b.rol === 'alumno' ? 'alumno' : 'padre', Date.now()); return { token: t }; };
// 📵 Acceso directo para familias SIN correo: el staff crea (o regenera) una cuenta lista (usuario + contraseña fácil) para entregar.
//    No guardamos la contraseña en claro (solo el hash): si se pierde, se vuelve a generar aquí mismo. El padre acepta la política en su primer ingreso.
const PAL_FAC = ['sol', 'luna', 'gato', 'pato', 'rio', 'mar', 'flor', 'pan', 'uva', 'oso', 'ave', 'nube', 'cielo', 'campo', 'libro', 'lapiz'];
const claveFacil = () => PAL_FAC[crypto.randomInt(PAL_FAC.length)] + crypto.randomInt(1000, 10000);
API['POST /api/acceso-familia'] = async ({ u, b }) => {
  if (!esStaff(u) || !veAlumno(u, b.alumno_id)) throw 403;
  const al = q1('select * from alumnos where id=?', +b.alumno_id); if (!al) throw 'No encuentro a ese alumno';
  const clave = claveFacil();
  // ¿ya existe una cuenta sin-correo de esta familia? entonces REGENERAMOS su contraseña (no duplicamos).
  let fam = q1("select * from usuarios where usuario is not null and rol='padre' and activo=1 and id in (select padre_id from familia where alumno_id=?) order by id limit 1", al.id);
  if (fam) { run('update usuarios set hash=? where id=?', hashPass(clave), fam.id); run('delete from sesiones where usuario_id=?', fam.id); audit(u.id, 'regenera acceso familia', 'alumno ' + al.id); return { usuario: fam.usuario, clave, nuevo: false }; }
  const base = 'fam-' + (String(al.codigo_inst || '').replace(/[^a-z0-9]/gi, '').toLowerCase() || al.id);
  let usuario = base, n = 1; while (q1('select 1 from usuarios where usuario=?', usuario)) usuario = base + '-' + (++n);
  const uid = run('insert into usuarios(email, usuario, nombre, hash, rol, colegio_id, terminos) values(NULL,?,?,?,?,?,0)', usuario, 'Familia de ' + al.nombres, hashPass(clave), 'padre', al.colegio_id).lastInsertRowid;
  run('insert or ignore into familia(padre_id, alumno_id, parentesco) values(?,?,?)', uid, al.id, limpio(b.parentesco, 30) || 'apoderado');
  audit(u.id, 'crea acceso familia', 'alumno ' + al.id); return { usuario, clave, nuevo: true };
};
// ✅ El padre/alumno acepta la política de privacidad en su primer ingreso (cuentas creadas por el staff sin correo).
API['POST /api/acepto-terminos'] = async ({ u }) => {
  run('update usuarios set terminos=1 where id=?', u.id);
  if (u.rol === 'padre') for (const f of q('select alumno_id from familia where padre_id=?', u.id)) run('update alumnos set consentimiento=1 where id=?', f.alumno_id);
  audit(u.id, 'acepta política'); return { ok: 1 };
};
API['GET /api/alumno'] = async ({ u, url }) => { const id = +url.searchParams.get('id'); if (!veAlumno(u, id)) throw 403; const f = fichaAlumno(id, u); if (esStaff(u)) { const al = q1('select dni, notas_salud, consentimiento from alumnos where id=?', id); Object.assign(f.alumno, al); f.familia = q('select x.nombre, x.email, x.telefono, x.rol, f.parentesco from familia f join usuarios x on x.id=f.padre_id where f.alumno_id=?', id); } return f; };

// --- asistencia ---
API['GET /api/asistencia'] = async ({ u, url }) => { const a = aulaDe(u, url.searchParams.get('aula')); if (!a) throw 403; const f = /^\d{4}-\d{2}-\d{2}$/.test(url.searchParams.get('fecha') || '') ? url.searchParams.get('fecha') : hoy(); const R = q('select alumno_id, estado, hora, salida from asistencia where aula_id=? and fecha=?', a.id, f); return { fecha: f, marcas: Object.fromEntries(R.map(r => [r.alumno_id, r.estado])), puerta: Object.fromEntries(R.filter(r => r.hora || r.salida).map(r => [r.alumno_id, [r.hora, r.salida]])) }; };
API['POST /api/asistencia'] = async ({ u, b }) => {
  const a = aulaDe(u, b.aula_id); if (!a) throw 403; const f = /^\d{4}-\d{2}-\d{2}$/.test(b.fecha || '') ? b.fecha : hoy();
  for (const [aid, est] of Object.entries(b.marcas || {})) { if (!['P', 'T', 'F', 'J'].includes(est) || !q1('select 1 from alumnos where id=? and aula_id=?', +aid, a.id)) continue; if (est === 'F' && f === hoy() && q1('select estado from asistencia where alumno_id=? and fecha=?', +aid, f)?.estado !== 'F') avisar('falta', +aid, {}, `falta|${aid}|${f}`); run('insert into asistencia(aula_id, alumno_id, fecha, estado, hora) values(?,?,?,?,?) on conflict(alumno_id, fecha) do update set hora=case when asistencia.estado=excluded.estado then asistencia.hora else excluded.hora end, estado=excluded.estado', a.id, +aid, f, est, new Date(Date.now() - 5 * 3600e3).toISOString().slice(11, 16)); }
  return { ok: 1 };
};

// --- evaluaciones y notas ---
API['GET /api/registro-notas'] = async ({ u, url }) => { const a = aulaDe(u, url.searchParams.get('aula')); if (!a) throw 403; const cid = +url.searchParams.get('curso'); const ev = q('select * from evaluaciones where aula_id=? and curso_id=? order by fecha, id', a.id, cid); const notas = q('select n.* from notas n join evaluaciones e on e.id=n.evaluacion_id where e.aula_id=? and e.curso_id=?', a.id, cid);
  const mat = q('select alumno_id, cohorte from matricula where curso_id=?', cid); const inscritos = mat.length ? mat.map(r => r.alumno_id) : null; // null = lo llevan todos (como siempre)
  const cohortes = {}; for (const r of mat) if (r.cohorte) cohortes[r.alumno_id] = r.cohorte;
  return { evaluaciones: ev, notas, inscritos, cohortes }; };
// 🎟️ Matrícula alumno↔curso. Ver: quién está inscrito en un curso. Guardar: toggle (alumno_id+inscrito) o lista completa (alumno_ids).
API['GET /api/matricula'] = async ({ u, url }) => { const a = aulaDe(u, url.searchParams.get('aula')); if (!a) throw 403; const cid = +url.searchParams.get('curso'); if (!q1('select 1 from cursos where id=? and aula_id=?', cid, a.id)) throw 'Curso no válido'; const rows = q('select alumno_id, cohorte from matricula where curso_id=?', cid); const cohortes = {}; for (const r of rows) if (r.cohorte) cohortes[r.alumno_id] = r.cohorte; return { inscritos: rows.map(r => r.alumno_id), cohortes }; };
API['POST /api/matricula'] = async ({ u, b }) => { const a = aulaDe(u, b.aula_id); if (!a) throw 403; const cid = +b.curso_id; if (!q1('select 1 from cursos where id=? and aula_id=?', cid, a.id)) throw 'Curso no válido';
  const valido = aid => !!q1('select 1 from alumnos where id=? and aula_id=?', +aid, a.id);
  if (Array.isArray(b.matriculas)) { run('delete from matricula where curso_id=?', cid); for (const m of b.matriculas) { if (!m || !valido(m.alumno_id)) continue; run('insert or ignore into matricula(curso_id, alumno_id, cohorte) values(?,?,?)', cid, +m.alumno_id, limpio(m.cohorte, 40) || null); } return { ok: 1, n: q('select alumno_id from matricula where curso_id=?', cid).length }; }
  if (Array.isArray(b.alumno_ids)) { run('delete from matricula where curso_id=?', cid); for (const aid of b.alumno_ids) if (valido(aid)) run('insert or ignore into matricula(curso_id, alumno_id) values(?,?)', cid, +aid); return { ok: 1, n: q('select alumno_id from matricula where curso_id=?', cid).length }; }
  if (b.alumno_id && valido(b.alumno_id)) { if (b.inscrito) run('insert into matricula(curso_id, alumno_id, cohorte) values(?,?,?) on conflict(curso_id, alumno_id) do update set cohorte=excluded.cohorte', cid, +b.alumno_id, limpio(b.cohorte, 40) || null); else run('delete from matricula where curso_id=? and alumno_id=?', cid, +b.alumno_id); return { ok: 1 }; }
  throw 'Falta el alumno'; };
API['POST /api/evaluacion'] = async ({ u, b }) => { if (!puedeNotas(u)) throw 403; const a = aulaDe(u, b.aula_id); if (!a) throw 403; if (!q1('select 1 from cursos where id=? and aula_id=?', +b.curso_id, a.id)) throw 'Curso no válido'; if (!cursoDeMiArea(u, b.curso_id)) throw 'Como docente de un área, solo puedes evaluar tu área.'; if (b.borrar) { run('delete from notas where evaluacion_id=?', +b.id); run('delete from evaluaciones where id=? and aula_id=?', +b.id, a.id); return { ok: 1 }; }
    const fecha = /^\d{4}-\d{2}-\d{2}$/.test(b.fecha || '') ? b.fecha : hoy(), tipo = limpio(b.tipo, 30), bim = Math.min(4, Math.max(1, +b.bimestre || 1));
    if (Array.isArray(b.titulos)) { // ➕ subtemas en lote: una lista de títulos → una evaluación por cada uno
      const titulos = b.titulos.map(t => limpio(t, 80)).filter(Boolean).slice(0, 60); if (!titulos.length) throw 'Escribe al menos un subtema'; const ids = [];
      for (const t of titulos) ids.push(run('insert into evaluaciones(curso_id, aula_id, titulo, fecha, tipo, bimestre) values(?,?,?,?,?,?)', +b.curso_id, a.id, t, fecha, tipo, bim).lastInsertRowid);
      return { ok: 1, n: ids.length, ids }; }
    return { id: run('insert into evaluaciones(curso_id, aula_id, titulo, fecha, tipo, bimestre) values(?,?,?,?,?,?)', +b.curso_id, a.id, limpio(b.titulo, 80) || 'Evaluación', fecha, tipo, bim).lastInsertRowid }; };
API['POST /api/notas'] = async ({ u, b }) => {
  if (!puedeNotas(u)) throw 403;
  const a = aulaDe(u, b.aula_id); if (!a) throw 403;
  for (const n of (b.notas || []).slice(0, 3000)) { const ev = q1('select * from evaluaciones where id=? and aula_id=?', +n.evaluacion_id, a.id); if (!ev || !cursoDeMiArea(u, ev.curso_id) || !q1('select 1 from alumnos where id=? and aula_id=?', +n.alumno_id, a.id)) continue;
    let v = String(n.valor ?? '').trim().toUpperCase(); if (v === '') { run('delete from notas where evaluacion_id=? and alumno_id=?', ev.id, +n.alumno_id); continue; }
    if (a.escala === 'vigesimal') { const x = parseFloat(v); if (isNaN(x) || x < 0 || x > 20) continue; v = String(Math.round(x * 10) / 10); } else if (!VAL_LETRA[v]) continue;
    const antes = q1('select valor from notas where evaluacion_id=? and alumno_id=?', ev.id, +n.alumno_id)?.valor;
    run('insert into notas(evaluacion_id, alumno_id, valor, comentario) values(?,?,?,?) on conflict(evaluacion_id, alumno_id) do update set valor=excluded.valor, comentario=coalesce(excluded.comentario, notas.comentario)', ev.id, +n.alumno_id, v, n.comentario != null ? limpio(n.comentario, 200) : null);
    if (!b.sinAviso && antes !== v) avisar('nota', +n.alumno_id, { valor: v, curso: q1('select nombre from cursos where id=?', ev.curso_id)?.nombre, evaluacion: ev.titulo }, `nota|${ev.id}|${n.alumno_id}|${v}`); }
  return { ok: 1 };
};
// 📴 Sincronización offline: recibe un lote de operaciones que el docente hizo sin internet (asistencia/notas) y las aplica de forma idempotente (por op_id). Reusa las rutas reales, así validan permisos igual que online.
API['POST /api/sync'] = async ({ u, b }) => {
  if (!esStaff(u)) throw 403;
  const ops = Array.isArray(b.ops) ? b.ops.slice(0, 100) : [], resultados = [];
  const RUTA = { asistencia: 'POST /api/asistencia', nota: 'POST /api/notas' };
  for (const op of ops) {
    const opId = String(op && op.op_id || '').slice(0, 64);
    if (!opId) { resultados.push({ op_id: op && op.op_id, estado: 'rechazado', motivo: 'sin op_id' }); continue; }
    if (q1('select 1 from sync_ops where op_id=?', opId)) { resultados.push({ op_id: opId, estado: 'duplicado' }); continue; }
    const ruta = RUTA[op.tipo];
    if (!ruta) { resultados.push({ op_id: opId, estado: 'rechazado', motivo: 'tipo no soportado' }); continue; }
    try {
      await API[ruta]({ u, b: op.payload || {} });
      run('insert or ignore into sync_ops(op_id, recibido_utc) values(?,?)', opId, new Date().toISOString());
      resultados.push({ op_id: opId, estado: 'ok' });
    } catch (e) { resultados.push({ op_id: opId, estado: 'rechazado', motivo: String((e && e.message) || e || 'error').slice(0, 120) }); }
  }
  return { resultados };
};

// --- tareas ---
API['POST /api/tarea'] = async ({ u, b }) => { if (esAuxiliar(u)) throw 403; const a = aulaDe(u, b.aula_id); if (!a) throw 403; if (b.borrar) { run('delete from entregas where tarea_id=?', +b.id); run('delete from tareas where id=? and aula_id=?', +b.id, a.id); return { ok: 1 }; } const tid = run('insert into tareas(aula_id, curso_id, titulo, descripcion, entrega) values(?,?,?,?,?)', a.id, +b.curso_id || null, limpio(b.titulo, 100), limpio(b.descripcion, 1500), /^\d{4}-\d{2}-\d{2}$/.test(b.entrega || '') ? b.entrega : hoy()).lastInsertRowid;
  let correos = 0; if (b.correo) { const cu = q1('select nombre from cursos where id=?', +b.curso_id)?.nombre, ent = /^\d{4}-\d{2}-\d{2}$/.test(b.entrega || '') ? new Date(b.entrega + 'T12:00:00').toLocaleDateString('es-PE', { weekday: 'long', day: 'numeric', month: 'long' }) : ''; correos = conCorreo(u, a, 'tarea', 'Nueva tarea: ' + limpio(b.titulo, 100), (limpio(b.descripcion, 1500) || 'Hay una nueva tarea para {alumno}.') , { detalle: `${cu ? '📚 Curso: ' + cu + '\n' : ''}📅 Entrega: ${ent}`, url: getS('urlPublica', '') ? getS('urlPublica', '') + '/' : '', boton: 'Ver en ProfeTok' }); }
  return { id: tid, correos }; };
API['GET /api/tareas'] = async ({ u, url }) => { const a = aulaDe(u, url.searchParams.get('aula')); if (!a) throw 403; return { tareas: q('select t.*, c.nombre curso, (select count(*) from entregas e where e.tarea_id=t.id and e.estado=\'entregada\') entregadas from tareas t left join cursos c on c.id=t.curso_id where t.aula_id=? order by t.entrega desc', a.id), entregas: q('select e.* from entregas e join tareas t on t.id=e.tarea_id where t.aula_id=?', a.id) }; };
API['POST /api/entrega'] = async ({ u, b }) => { const t = q1('select * from tareas where id=?', +b.tarea_id); if (!t || !aulaDe(u, t.aula_id) || !q1('select 1 from alumnos where id=? and aula_id=?', +b.alumno_id, t.aula_id)) throw 403; run('insert into entregas values(?,?,?) on conflict(tarea_id, alumno_id) do update set estado=excluded.estado', t.id, +b.alumno_id, ['entregada', 'pendiente', 'tarde'].includes(b.estado) ? b.estado : 'entregada'); return { ok: 1 }; };

// --- bitácora de incidencias ---
API['POST /api/incidencia'] = async ({ u, b }) => {
  if (!esStaff(u) || !veAlumno(u, b.alumno_id)) throw 403; if (b.borrar) { run('delete from incidencias where id=? and alumno_id=?', +b.id, +b.alumno_id); return { ok: 1 }; }
  const al = q1('select * from alumnos where id=?', +b.alumno_id), tipo = ['conducta', 'académica', 'salud', 'logro', 'otro'].includes(b.tipo) ? b.tipo : 'otro';
  const iid = run('insert into incidencias(alumno_id, aula_id, docente_id, fecha, tipo, descripcion, visible_padre) values(?,?,?,?,?,?,?)', al.id, al.aula_id, u.id, /^\d{4}-\d{2}-\d{2}$/.test(b.fecha || '') ? b.fecha : hoy(), tipo, limpio(b.descripcion, 1000), b.visible_padre === false ? 0 : 1).lastInsertRowid;
  if (b.visible_padre !== false && tipo !== 'salud') avisar(tipo === 'logro' ? 'logro' : 'observacion', al.id, { texto: limpio(b.descripcion, 300) }, 'inc|' + iid);
  return { id: iid };
};
API['GET /api/incidencias'] = async ({ u, url }) => { const a = aulaDe(u, url.searchParams.get('aula')); if (!a) throw 403; return { incidencias: q('select i.*, a.nombres, a.apellidos from incidencias i join alumnos a on a.id=i.alumno_id where i.aula_id=? order by i.fecha desc, i.id desc limit 300', a.id) }; };

// --- comunicados ---
API['POST /api/comunicado'] = async ({ u, b }) => { if (!esStaff(u)) throw 403; const a = b.aula_id ? aulaDe(u, b.aula_id) : null; if (b.aula_id && !a) throw 403; if (!a && !['director', 'secretaria'].includes(u.rol)) throw 'Elige un aula'; /* director y secretaria avisan a todo el colegio */ const titulo = limpio(b.titulo, 100), texto = String(b.texto || '').replace(/[<>]/g, '').slice(0, 3000); const id = run('insert into comunicados(aula_id, colegio_id, autor_id, titulo, texto) values(?,?,?,?,?)', a?.id || null, u.colegio_id, u.id, titulo, texto).lastInsertRowid;
  // 🔔 que llegue a las familias: aviso en Novedades + push, por cada alumno del aula (o de todo el colegio)
  let familias = 0; try { const als = q(a ? 'select id from alumnos where aula_id=?' : 'select id from alumnos where colegio_id=?', a ? a.id : u.colegio_id); for (const al of als) familias += avisosM.alInstante('comunicado', al.id, { titulo, texto }, 'com|' + id); } catch (e) { console.log('[ProfeTok] Comunicado aviso: ' + e.message); }
  const correos = b.correo && a ? conCorreo(u, a, 'comunicado', titulo, texto) : 0; return { id, correos, familias }; };

// --- resumen del docente (alertas) ---
API['GET /api/alertas'] = async ({ u }) => { if (!esStaff(u)) throw 403; const ids = alumnosVisibles(u); const lista = ids === null ? q('select id from alumnos limit 500').map(r => r.id) : [...ids]; return { alertas: lista.map(id => { const r = riesgo(id), al = q1('select a.id, a.nombres, a.apellidos, a.foto is not null foto, x.nombre aula from alumnos a join aulas x on x.id=a.aula_id where a.id=?', id); return { ...al, ...r }; }).filter(x => x.nivel !== 'bajo').sort((a, b) => b.puntos - a.puntos) }; };

// --- membresía y pagos (Yape / Plin con número de operación; el dueño lo aprueba) ---
API['POST /api/pago'] = async ({ u, b }) => { // Yape, Plin o transferencia: el docente manda el n.° de operación (y si quiere, la captura)
  if (!['docente', 'director'].includes(u.rol)) throw 403;
  if (b.recarga) { const monto = saldoM.montoRecarga(b.recarga), metodo = ['yape', 'plin', 'transferencia'].includes(b.metodo) ? b.metodo : 'yape', op = String(b.operacion || '').replace(/[^\dA-Za-z-]/g, '').slice(0, 30); if (op.length < 4) throw 'Escribe el número de operación (está en la constancia)';
    if (q1("select 1 from pagos where metodo=? and operacion like ? and estado<>'rechazado'", metodo, op + ' ·%')) throw 'Ese número de operación ya fue registrado';
    run("insert into pagos(colegio_id, plan, monto, metodo, operacion, meses, comprobante) values(?, 'recarga', ?, ?, ?, 0, ?)", u.colegio_id, monto, metodo, op + ' · recarga', b.comprobante ? guardarImagen(b.comprobante) : null);
    crecer.avisarDueno(`👛 Recarga por ${metodo}: S/ ${monto}`, `${u.email} · Operación ${op}. Revísala y apruébala en el panel.`, '/#/inicio').catch(() => {}); return { ok: 1, recarga: monto }; } const pr = pagosM.precio(b.plan, +b.meses || 1, b.cupon || '', u.colegio_id), metodo = ['yape', 'plin', 'transferencia'].includes(b.metodo) ? b.metodo : 'yape';
  const op = String(b.operacion || '').replace(/[^\dA-Za-z-]/g, '').slice(0, 30); if (op.length < 4) throw `Escribe el número de operación de tu ${metodo === 'plin' ? 'Plin' : metodo === 'yape' ? 'Yape' : 'transferencia'} (está en la constancia)`;
  if (q1("select 1 from pagos where metodo=? and operacion like ? and estado<>'rechazado'", metodo, op + ' ·%')) throw 'Ese número de operación ya fue registrado. Si es un error, escríbenos por WhatsApp.';
  if (q1("select count(*) n from pagos where colegio_id=? and estado='pendiente' and metodo in ('yape','plin','transferencia')", u.colegio_id).n >= 3) throw 'Ya tienes pagos esperando revisión. Te avisamos apenas los confirmemos.';
  const comp = b.comprobante ? guardarImagen(b.comprobante) : null, col = q1('select * from colegios where id=?', u.colegio_id);
  // activación provisional: 48 horas de acceso mientras se revisa (una vez a la vez y solo si nunca le rechazaron un pago)
  const prov = !q1("select 1 from pagos where colegio_id=? and (estado='rechazado' or provisional=1 and estado='pendiente')", u.colegio_id);
  const id = run('insert into pagos(colegio_id, plan, monto, metodo, operacion, cupon, meses, comprobante, provisional, vence_antes) values(?,?,?,?,?,?,?,?,?,?)', u.colegio_id, pr.plan, pr.total, metodo, op + ' · ' + pr.meses + ' mes(es)', pr.cupon?.codigo || null, pr.meses, comp, prov ? 1 : 0, col.vence).lastInsertRowid;
  if (prov && (!col.vence || new Date(col.vence) < new Date(Date.now() + 2 * DIA))) run('update colegios set vence=? where id=?', new Date(Date.now() + 2 * DIA).toISOString(), col.id);
  crecer.avisarDueno(`💸 Nuevo pago por ${metodo === 'plin' ? 'Plin' : metodo === 'yape' ? 'Yape' : 'transferencia'}: S/ ${pr.total}`, `${col.nombre} · ${u.email}\nOperación: ${op} · ${PLANES[pr.plan].nombre}, ${pr.meses} mes(es).\n\nRevísalo en tu ${metodo === 'plin' ? 'Plin' : 'Yape'} y apruébalo en el panel.`, '/#/inicio').catch(() => {});
  return { ok: 1, total: pr.total, provisional: prov };
};
// activar un pago (lo llama el dueño al aprobar un Yape/Plin, o Mercado Pago solo con su webhook)
const BONO_PRONTO = 7; // días de regalo por renovar con 7 días o más de anticipación
function activarPago(id, via = '') {
  const p = q1('select * from pagos where id=?', +id); if (!p || p.estado === 'aprobado') return false;
  if (p.plan === 'recarga') { run("update pagos set estado='aprobado', revisado=? where id=?", ahora(), p.id); saldoM.acreditar(p); audit(null, 'recarga aprobada', `${p.id} ${via}`); return true; } // 👛 recarga de saldo
  const c = q1('select * from colegios where id=?', p.colegio_id), meses = +p.meses || +(/(\d+) mes/.exec(p.operacion)?.[1] || 1), venceReal = p.provisional ? p.vence_antes : c.vence, base = Math.max(Date.now(), venceReal ? new Date(venceReal).getTime() : 0); // los 2 días provisionales no se suman dos veces // si paga antes de que termine su prueba, no pierde los días que le quedaban
  const bono = p.metodo !== 'mp-auto' && venceReal && new Date(venceReal).getTime() - Date.now() >= 7 * DIA ? BONO_PRONTO : 0; // 🎁 renovó a mano con anticipación (la renovación automática no lo acumula)
  run('update colegios set plan=?, vence=? where id=?', p.plan, new Date(base + (meses * 30 + bono) * DIA).toISOString(), c.id); run("update pagos set estado='aprobado', revisado=?, bono=? where id=?", ahora(), bono, p.id);
  if (p.cupon) run('update cupones set usos=usos+1 where codigo=?', p.cupon); audit(null, 'pago aprobado', `${p.id} ${via}`);
  try { crecer.alPagar(q1('select * from pagos where id=?', p.id)); } catch (e) { console.log('[ProfeTok] ' + e.message); } return true;
}
const seguridad = () => { const F = q("select detalle, fecha from auditoria where accion='login fallido' and fecha>datetime('now','-7 days') order by id desc limit 2000"), ips = {}, cuentas = {};
  for (const f of F) { const [c, i] = f.detalle.split(' | '); ips[i] = (ips[i] || 0) + 1; cuentas[c] = (cuentas[c] || 0) + 1; }
  const top = o => Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, 5);
  return { dia: F.filter(f => f.fecha > new Date(Date.now() - DIA).toISOString().replace('T', ' ').slice(0, 19)).length, semana: F.length, ips: top(ips), cuentas: top(cuentas), ultimos: F.slice(0, 8) }; };
// 📈 Métricas de uso (últimos 7 días) para el panel del dueño. Excluye la cuenta demo.
function metricas() {
  const demo = +getS('demo_colegio', 0) || 0;
  const iso = new Date(Date.now() - 7 * DIA).toISOString();
  const cut = iso.replace('T', ' ').slice(0, 19); // compara con creado (datetime('now'))
  const dcut = iso.slice(0, 10);                   // compara con fecha (YYYY-MM-DD)
  const exU = demo ? ' and colegio_id<>' + demo : '';
  const exAula = demo ? ' and aula_id in (select id from aulas where colegio_id<>' + demo + ')' : '';
  const exUsr = demo ? ' and usuario_id in (select id from usuarios where colegio_id<>' + demo + ')' : '';
  const n = (sql, ...p) => { try { return q1(sql, ...p).n; } catch (e) { return 0; } };
  return {
    docentesActivos: n(`select count(*) n from usuarios where rol in ('docente','director') and activo=1 and ultimo is not null and ultimo>=?${exU}`, iso),
    docentesTotal: n(`select count(*) n from usuarios where rol in ('docente','director') and activo=1${exU}`),
    cuentasNuevas: n(`select count(*) n from colegios where creado>=?${demo ? ' and id<>' + demo : ''}`, cut),
    aulasNuevas: n(`select count(*) n from aulas where creado>=?${demo ? ' and colegio_id<>' + demo : ''}`, cut),
    alumnosNuevos: n(`select count(*) n from alumnos where creado>=?${demo ? ' and colegio_id<>' + demo : ''}`, cut),
    asistencias: n(`select count(*) n from asistencia where fecha>=?${exAula}`, dcut),
    evaluaciones: n(`select count(*) n from evaluaciones where fecha>=?${exAula}`, dcut),
    comunicados: n(`select count(*) n from comunicados where creado>=?${demo ? ' and colegio_id<>' + demo : ''}`, cut),
    consultasIA: n(`select count(*) n from asistente where rol='user' and creado>=?${exUsr}`, cut),
    geminiConectados: n('select count(distinct usuario_id) n from int_iakey'),
  };
}
// 💬 Opinión de los docentes (sobre todo del piloto). Cualquiera que entró puede dejarla; el dueño las ve en su panel.
API['POST /api/opinion'] = async ({ u, b, ip }) => {
  if (limite(ip, 'opinion', 8, 3600e3)) throw 'Gracias por tus comentarios 🙌. Déjanos un ratito antes de enviar otro.';
  const texto = limpio(b.texto, 1200); if (texto.length < 3) throw 'Escribe tu comentario, por favor.';
  const puntaje = Math.min(5, Math.max(0, Math.round(+b.puntaje || 0)));
  run('insert into opiniones(usuario_id,colegio_id,nombre,rol,puntaje,texto,pantalla,creado) values(?,?,?,?,?,?,?,?)', u.id, u.colegio_id, u.nombre, u.rol, puntaje, texto, limpio(b.pantalla, 60), ahora());
  return { ok: 1 };
};
API['GET /api/dueno'] = async ({ u }) => { if (u.rol !== 'dueno') throw 403; return { seguridad: seguridad(), metricas: metricas(), opiniones: q('select o.*, c.nombre colegio from opiniones o left join colegios c on c.id=o.colegio_id order by o.id desc limit 100'), opinionesNuevas: (q1('select count(*) n from opiniones where visto=0') || { n: 0 }).n, demo: getS('demo_colegio', 0), colegios: q("select c.*, (select count(*) from usuarios where colegio_id=c.id and rol in ('docente','director')) docentes, (select count(*) from alumnos where colegio_id=c.id) alumnos, (select email from usuarios where colegio_id=c.id and rol in ('director','docente') order by id limit 1) email from colegios c where c.id <> ? order by c.id desc", getS('demo_colegio', 0)), billeteras: billeteras(), pagos: q("select p.*, c.nombre colegio from pagos p join colegios c on c.id=p.colegio_id order by p.id desc limit 200"), planes: PLANES, soporte: getS('soporteWa', ''), google: googleId(), googleFijo: !!E.AULA_GOOGLE_ID }; };
API['POST /api/dueno'] = async ({ u, b }) => {
  if (u.rol !== 'dueno') throw 403;
  if (b.accion === 'aprobar') { if (!q1('select 1 from pagos where id=?', +b.id)) throw 404; activarPago(+b.id, 'aprobado por el dueño'); return { ok: 1 }; }
  if (b.accion === 'billetera') { const t = b.tipo === 'plin' ? 'plin' : 'yape', W = getS('billeteras', {}); W[t] = { numero: limpio(b.numero, 15).replace(/[^\d]/g, ''), titular: limpio(b.titular, 60) }; setS('billeteras', W);
    if (b.imagen) { const m = /^data:image\/(png|jpeg|webp);base64,(.+)$/.exec(b.imagen); if (!m) throw 'Sube una imagen PNG o JPG de tu QR'; const buf = Buffer.from(m[2], 'base64'); if (buf.length > 1.5e6) throw 'La imagen pesa mucho'; fs.writeFileSync(path.join(DATA, `qr-${t}.img`), buf); setS('qr_' + t, 'image/' + m[1]); }
    if (b.quitarQr) { fs.rmSync(path.join(DATA, `qr-${t}.img`), { force: true }); setS('qr_' + t, ''); } return { ok: 1 }; }
  if (b.accion === 'rechazar') { const p = q1('select * from pagos where id=?', +b.id); if (!p) throw 404; run("update pagos set estado='rechazado', revisado=? where id=?", ahora(), p.id); if (p.provisional && p.estado === 'pendiente' && !q1("select 1 from pagos where colegio_id=? and estado='aprobado' and id>?", p.colegio_id, p.id)) run('update colegios set vence=? where id=?', p.vence_antes, p.colegio_id); return { ok: 1 }; } // se quita el acceso provisional
  if (b.accion === 'extender') { const c = q1('select * from colegios where id=?', +b.id); const base = Math.max(Date.now(), c.vence ? new Date(c.vence).getTime() : 0); run('update colegios set vence=?, plan=? where id=?', new Date(base + (+b.dias || 30) * DIA).toISOString(), PLANES[b.plan] ? b.plan : c.plan, c.id); return { ok: 1 }; }
  if (b.accion === 'soporte') { setS('soporteWa', limpio(b.whatsapp, 20).replace(/[^\d+]/g, '')); return { ok: 1 }; }
  if (b.accion === 'opiniones-vistas') { run('update opiniones set visto=1 where visto=0'); return { ok: 1 }; }
  if (b.accion === 'google') { const g = limpio(b.googleId, 200).trim(); if (g && !/^[\w.-]+\.apps\.googleusercontent\.com$/.test(g)) throw 'Pega el ID de cliente completo (termina en .apps.googleusercontent.com)'; setS('googleId', g); return { ok: 1, google: !!g }; }
  if (b.accion === 'planes') {
    const P = { docente: { ...PLANES.docente }, colegio: { ...PLANES.colegio } };
    P.docente.precio = Math.max(0, +b.docente || PLANES.docente.precio); // base mensual del plan Docente
    P.docente.incluidos = Math.max(0, Math.round(+b.incluidos || PLANES.docente.incluidos)); // alumnos incluidos en el plan Docente
    P.docente.porAlumno = Math.max(0, +b.porAlumnoDoc || PLANES.docente.porAlumno); // S/ por alumno adicional (Docente)
    P.colegio.porAlumno = Math.max(0, +b.porAlumno || PLANES.colegio.porAlumno); // S/ por alumno (Colegio)
    P.colegio.porAlumnoInst = Math.max(0, +b.porAlumnoInst || PLANES.colegio.porAlumnoInst); // S/ por alumno (Instituto)
    P.colegio.min = Math.max(0, +b.min || PLANES.colegio.min); // mínimo mensual (Colegio/Instituto)
    P.colegio.precio = P.colegio.min; Object.assign(PLANES, P); setS('planes', PLANES); return { ok: 1 };
  }
  throw 404;
};

// 📧 correos a las familias y campañas (ver correo.js)
const correo = require('./correo').crear({ db, q, q1, run, getS, setS, limpio });
for (const [k, f] of Object.entries(correo.API)) API[k] = ctx => f({ ...ctx, aulaDe, membresia });
const conCorreo = (u, a, tipo, asunto, cuerpo, extra = {}) => { if (!correo.listo()) return 0; const dest = correo.familiasDe(a.id); if (!dest.length) return 0; correo.encolar({ colegioId: a.colegio_id, aulaId: a.id, autorId: u.id, tipo, asunto, cuerpo, destinatarios: dest, ...extra }); return dest.length; };
// 🎉 Correo de bienvenida INMEDIATO al crear la cuenta (aparte de la secuencia de primeros pasos). No bloquea el registro.
function enviarBienvenida({ email, nombre, colegio, tipoCentro }) {
  if (!correo.listo()) return; // si el dueño aún no configuró el correo, no pasa nada
  const base = getS('urlPublica', '') || 'https://profetok.yupitok.com', nom = (nombre || '').split(/\s+/)[0] || 'docente', centro = tipoCentro === 'instituto' ? 'instituto' : 'colegio';
  const asunto = `¡Bienvenido(a) a ProfeTok, ${nom}! 🎉`;
  const nombreCentro = String(colegio || 'tu aula').replace(/[<>]/g, '').slice(0, 100);
  const cuerpo = `¡Qué alegría tenerte en ProfeTok! 💙 Tu cuenta de ${nombreCentro} ya está lista.\n\nSoy Libretín, tu asistente. Aquí ordenas tu ${centro} en minutos:\n\n🚪 Asistencia con QR (y las familias se enteran al instante).\n📊 Notas y promedios AD · A · B · C que se calculan solos.\n🪪 Carnets con QR para alumnos y personal.\n👨‍👩‍👧 Cada familia ve el avance de su hijo en su celular.\n\nEntra cuando quieras y empieza por crear tu aula. ¡Vamos juntos por una mejor educación!`;
  try {
    const { html, texto } = correo.plantilla({ colegio: 'ProfeTok', color: '#0284c7', tipo: 'campana', titulo: '¡Bienvenido(a) a ProfeTok! 🎉', saludo: `Hola ${nom} 👋`, cuerpo, boton: 'Entrar a ProfeTok', enlace: base, pie: 'Libretín y el equipo de ProfeTok 💙' });
    correo.enviar({ para: email, paraNombre: nombre, asunto, html, texto, deNombre: correo.nombre() || 'ProfeTok' }).catch(e => console.log('[ProfeTok] Bienvenida: ' + e.message));
  } catch (e) { console.log('[ProfeTok] Bienvenida: ' + e.message); }
}

// 🔌 claves IA propias de cada docente (BYOK por capacidad) — se crea aquí para que el asistente pueda usarlas
const iakeysM = require('./iakeys').crear({ db, q, q1, run, getS, setS, esStaff });
for (const [k, f] of Object.entries(iakeysM.API)) API[k] = f;

// 🤖 «Mi asistente» con IA para cada docente (ver asistente.js) — usa primero las claves del docente (iakeys)
const asistente = require('./asistente').crear({ db, q, q1, run, getS, riesgo, aulaDe, membresia, E, iakeys: iakeysM });
for (const [k, f] of Object.entries(asistente.API)) API[k] = f;

// 💳 pagos automáticos (Mercado Pago) y 🚀 crecimiento (CRM, secuencias, push, WhatsApp, referidos)
const baseUrl = req => getS('urlPublica', '') || ((req?.headers['cf-connecting-ip'] || req?.headers['x-forwarded-proto'] === 'https' ? 'https://' : 'http://') + (/^[a-z0-9.:-]{3,100}$/i.test(req?.headers.host || '') ? req.headers.host : 'localhost:' + PORT));
const pagosM = require('./pagos').crear({ db, q, q1, run, getS, setS, limpio, PLANES, activarPago, base: baseUrl });
const izipay = require('./izipay').crear({ db, q1, run, getS, setS, limpio, PLANES, activarPago, base: baseUrl, precio: pagosM.precio });
const crecer = require('./crecimiento').crear({ db, q, q1, run, getS, setS, limpio, correo, PLANES, membresia, DATA, ARCH, nuevoCupon: pagosM.nuevoCupon, E });
// 🔔 avisos a las familias (notas, exámenes, logros, observaciones y faltas) con palabras cuidadas
const avisosM = require('./avisos').crear({ db, q, q1, run, hoy, pushUsuario: (uid, p) => crecer.pushUsuario(uid, p) });
const avisar = (...a) => { try { return avisosM.encolar(...a); } catch (e) { console.log('[ProfeTok] Aviso: ' + e.message); } };
// 👨‍👩‍👧 familia ↔ docente: «Enterado», justificar faltas, mensajes y reuniones, lista de familias (ver familia.js)
const familiaM = require('./familia').crear({ db, q, q1, run, aulaDe, veAlumno, esStaff, limpio, hoy, avisar, avisarYa: (...a) => { try { return avisosM.alInstante(...a); } catch (e) { console.log('[ProfeTok] Aviso: ' + e.message); } }, pushUsuario: (uid, p) => crecer.pushUsuario(uid, p) });
// 👛 saldo: recargas y pago de la membresía desde el saldo (ver saldo.js)
const saldoM = require('./saldo').crear({ db, q, q1, run, limpio, PLANES, pagosM, pushUsuario: (uid, p) => crecer.pushUsuario(uid, p), DIA });
API['POST /api/pagar-saldo'] = async ({ u, b }) => { if (!['docente', 'director'].includes(u.rol)) throw 403; return saldoM.pagarConSaldo(u.colegio_id, b.plan, +b.meses || 1, b.cupon, '', activarPago); };
setInterval(() => { try { saldoM.revisarAuto(activarPago); } catch (e) { console.log('[ProfeTok] Saldo: ' + e.message); } }, 3600e3).unref(); setTimeout(() => { try { saldoM.revisarAuto(activarPago); } catch (e) {} }, 60000).unref();
// 🔑 olvidé mi contraseña y ☁️ copia de seguridad cifrada en la nube (ver cuenta.js y nube.js)
const cuentaM = require('./cuenta').crear({ db, q, q1, run, hashPass, nuevaSesion, correo, getS, limpio, veAlumno, emailOk, audit });
const nubeM = require('./nube').crear({ db, getS, setS, DATA, hoy, limpio });
const LIBRES = new Set(['POST /api/registro', 'POST /api/entrar', 'POST /api/google', 'GET /api/inicio-config', 'GET /api/verificar', 'GET /api/invitacion', 'POST /api/aceptar', 'GET /api/tic/muro-publico', 'GET /api/tic/piz-abrir', 'POST /api/tic/piz-op', 'GET /api/tic/piz-cambios', ...pagosM.LIBRES, ...crecer.LIBRES, ...izipay.LIBRES, ...cuentaM.LIBRES]);
// 📅 asistencia por mes para familias y reuniones con asistencia de padres (ver reuniones.js)
const reunionesM = require('./reuniones').crear({ db, q, q1, run, aulaDe, veAlumno, esStaff, limpio, hoy, avisar });
// 📋 «Mi equipo» del director: cómo va cada docente y cada aula (ver director.js)
const directorM = require('./director').crear({ q, q1, run, hoy, riesgo, letraDe, audit, pushUsuario: (uid, p) => crecer.pushUsuario(uid, p) });
// 🎓 Cuenta de demostración para seminarios (todo inventado; se crea o reinicia desde el panel del dueño; ver demo.js)
const demoM = require('./demo').crear({ q, q1, run, hashPass, hoy, guardarImagen, borrarArchivo, getS, setS });
API['POST /api/demo'] = async ({ u, b }) => { if (u.rol !== 'dueno') throw 403; if (b.borrar) { demoM.borrar(); return { ok: 1 }; } return demoM.armar(); };
// 🚪 Portería con QR: escanean el fotocheck en la puerta, se marca la asistencia y la familia recibe la hora al instante (ver porteria.js)
const porteriaM = require('./porteria').crear({ db, q, q1, run, hoy, limpio, alumnosVisibles, veAlumno, esStaff, aulaDe, guardarImagen, borrarArchivo, avisarYa: (...a) => { try { return avisosM.alInstante(...a); } catch (e) { console.log('[ProfeTok] Aviso: ' + e.message); } } });
// 🧭 Centro de Herramientas Educativas: organiza lo que ya existe + favoritos/recientes/mis trabajos por docente (ver centro.js)
const centroM = require('./centro').crear({ db, q, q1, run, limpio, esStaff });
// 🪪 Carnets Institucionales: la secretaría administra e imprime los carnets de toda la institución (ver carnets.js)
const carnetsM = require('./carnets').crear({ db, q, q1, run, hoy, limpio, esStaff });
for (const M of [pagosM, crecer, izipay, avisosM, familiaM, saldoM, cuentaM, nubeM, reunionesM, directorM, porteriaM, centroM, carnetsM]) for (const [k, f] of Object.entries(M.API)) API[k] = f;
// Yape y Plin: número, titular y QR que configura el dueño (el QR antiguo de Yape se conserva)
try { if (fs.existsSync(path.join(DATA, 'yape-qr.img')) && !fs.existsSync(path.join(DATA, 'qr-yape.img'))) { fs.renameSync(path.join(DATA, 'yape-qr.img'), path.join(DATA, 'qr-yape.img')); setS('qr_yape', getS('yapeQr', 'image/png')); } } catch (e) {}
const billeteras = () => { const W = getS('billeteras', {}), sop = (E.AULA_WHATSAPP || getS('soporteWa', '')).replace(/\D/g, '').replace(/^51(?=9\d{8}$)/, ''); return Object.fromEntries(['yape', 'plin'].map(t => [t, { numero: W[t]?.numero || sop, titular: W[t]?.titular || 'ProfeTok', qr: !!getS('qr_' + t, '') }])); };
API['GET /api/billeteras'] = async () => billeteras();

// 🎙️ Dictar a Libretín: el docente habla y ProfeTok ordena notas, bitácora y tareas (ver dictado.js). iakeysM ya se creó arriba.
for (const [k, f] of Object.entries(require('./dictado').crear({ q, q1, aulaDe, hoy, API, E, limpio, iakeys: iakeysM }).API)) API[k] = f;

// 📸 Corregir con Libretín: fotos de exámenes, corrección con el criterio del docente y calibración (ver correccion.js)
const correccionM = require('./correccion').crear({ db, q, q1, run, aulaDe, hoy, API, E, limpio, guardarImagen, ARCH, veAlumno, iakeys: iakeysM, avisar: (...a) => avisar(...a), avisarYa: (...a) => { try { return avisosM.alInstante(...a); } catch (e) { console.log('[ProfeTok] Aviso: ' + e.message); } } });
for (const [k, f] of Object.entries(correccionM.API)) API[k] = f;

// 🧰 Herramientas TIC para docente (Pizarra Mágica, Estudio de Diseño y asistente); gratis (ver interactivo.js)
const interactivoM = require('./interactivo').crear({ db, q, q1, run, hoy, limpio, getS, setS, E, iakeys: iakeysM });
for (const [k, f] of Object.entries(interactivoM.API)) API[k] = f;
// 🛠️ Planificador y Generador de fichas (Centro de Herramientas, Etapa 1B): reutilizan el motor IA de interactivo (ver herramientas.js)
const herrM = require('./herramientas').crear({ limpio, ia: interactivoM.ia, tope: interactivoM.tope, leerClave: interactivoM.leerClave, E, iaPropia: interactivoM.iaPropia, iakeys: iakeysM, q, q1, run });
for (const [k, f] of Object.entries(herrM.API)) API[k] = f;
// 📚 Biblioteca común del Planificador (ver biblioteca.js)
for (const [k, f] of Object.entries(require('./biblioteca').crear({ q, q1, run, limpio, E, ia: interactivoM.ia, leerDoc: herrM.leerDoc, colocar: herrM.colocar, heredar: herrM.heredar }).API)) API[k] = f;

// 💬 Asistente de ventas público: Libretín conversa con el visitante (sin cuenta). Tope por IP para que no cueste de más.
// 🖼️ Galería de imágenes REALES de ProfeTok (posters de los videos del landing). Lista blanca: Libretín solo puede mostrar estas.
const GALERIA = {
  general:   { src: '/que-es-profetok.jpg', video: '/que-es-profetok.mp4?v=1', titulo: 'Así es ProfeTok en pocas palabras' },
  libretin:  { src: '/libretin.jpg',        video: '/libretin.mp4?v=1',        titulo: 'Conoce a Libretín, tu asistente con IA' },
  pizarra:   { src: '/pizarra.jpg',         video: '/pizarra.mp4?v=1',         titulo: 'La Pizarra Mágica para tu clase' },
  familias:  { src: '/papas.jpg',           video: '/papas.mp4?v=1',           titulo: 'Lo que ven los papás en su celular' },
  dentro:    { src: '/promo.jpg',           video: '/promo.mp4?v=1',           titulo: 'Así se ve ProfeTok por dentro' },
  gratis:    { src: '/herramientas-tic.jpg',video: '/herramientas-tic.mp4?v=1',titulo: '5 cosas que puedes hacer gratis' },
  recorrido: { src: '/recorrido.jpg',       video: '/recorrido.mp4?v=3',       titulo: 'Recorrido completo por dentro (8 min)' },
};
const normV = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
// Respaldo: si Libretín no eligió foto, se adivina por lo que preguntó el visitante.
const claveFoto = msg => { const t = normV(msg);
  if (/(libretin|asistente|inteligencia|\bia\b|voz|dicta|corrige|examen|sesion|rubrica)/.test(t)) return 'libretin';
  if (/(papa|mama|familia|apoderad|padre|madre|hijo|casa)/.test(t)) return 'familias';
  if (/(pizarra|tiza|clase|dibuj)/.test(t)) return 'pizarra';
  if (/(gratis|herramienta|\btic\b|cartel|imagen|canva|profecrea|musica|presentacion|crear)/.test(t)) return 'gratis';
  if (/(asistencia|nota|alerta|dentro|demo|como se ve|portal|porteria|\bqr\b|libreta)/.test(t)) return 'dentro';
  if (/(recorrido|tour|completo|paso a paso|video)/.test(t)) return 'recorrido';
  if (/(que es|resumen|conocer|explica)/.test(t)) return 'general';
  return null; };
// Chips de seguimiento contextuales (guían al visitante hacia la acción).
const chipsFoto = (msg, gratis) => { const t = normV(msg);
  if (/\bprecio|cuesta|cuanto|plan|pago|cobr/.test(t)) return gratis ? ['¿Cómo empiezo?', '¿Qué incluye el plan Docente?', 'Ver ProfeTok por dentro'] : ['¿Hay prueba gratis?', '¿Cómo empiezo?', '¿Qué incluye?'];
  if (/\bgratis|prueba|probar/.test(t)) return ['¿Cómo empiezo?', '¿Necesito tarjeta?', 'Ver las herramientas gratis'];
  if (/\bfamilia|papa|mama|apoderad|padre/.test(t)) return ['¿Es privado y seguro?', '¿Reciben notas y tareas?', '¿Cómo empiezo?'];
  if (/\bdirector|colegio|instituto|secretaria/.test(t)) return ['¿Precio para colegio?', '¿Portería con QR?', '¿Cómo registro a mis docentes?'];
  if (/\blibretin|asistente|\bia\b|examen|sesion|rubrica/.test(t)) return ['¿Qué más hace Libretín?', '¿Es gratis la IA?', '¿Cómo empiezo?'];
  if (/\bque es|conocer|explica/.test(t)) return ['¿Cuánto cuesta?', '¿Qué hace por las familias?', '¿Cómo empiezo?'];
  return ['¿Cuánto cuesta?', 'Ver ProfeTok por dentro', '¿Cómo empiezo?'];
};
// 📰 Novedades recientes: se leen de NOVEDADES.txt para que Libretín conozca cada actualización sin tocar código. Caché 10 min.
let _nov = { t: 0, v: '' };
const novedadesRecientes = () => {
  if (Date.now() - _nov.t < 600e3) return _nov.v;
  let out = '';
  for (const rel of ['../NOVEDADES.txt', 'NOVEDADES.txt', '../../NOVEDADES.txt']) {
    try {
      const txt = fs.readFileSync(path.join(__dirname, rel), 'utf8');
      const titulos = [];
      for (const l of txt.split(/\r?\n/)) { const m = /^\d+\.\d+\.\d+\s*·\s*(.+)$/.exec(l.trim()); if (m) { titulos.push('• ' + m[1].slice(0, 130)); if (titulos.length >= 7) break; } }
      if (titulos.length) out = titulos.join('\n');
      break;
    } catch (e) {}
  }
  _nov = { t: Date.now(), v: out };
  return out;
};
const infoVentas = () => {
  const d = PLANES.docente, c = PLANES.colegio, gratis = Date.now() < GRATIS_HASTA, nov = novedadesRecientes();
  return `Eres Libretín, el asistente simpático de ProfeTok: una libreta celeste con lentes redondos y un lápiz en la oreja. Conversas en la página web con un visitante que todavía NO tiene cuenta. Tu misión es enamorarlo de ProfeTok y animarlo a probarlo, con calidez y honestidad.

CÓMO HABLAS: español latinoamericano, cercano y claro («profe», «con gusto», «mira»); si notas el país del visitante, acomódate a su forma de hablar. Respuestas CORTAS: 2 a 4 frases, un emoji como máximo. Nunca sueltas un muro de texto. Terminas casi siempre con una micro-pregunta o una invitación suave («¿quieres que te muestre cómo se ve?», «¿lo creamos gratis?»).

VENDES ASÍ (sé natural, no robótico):
1) Identifica para quién es: ¿docente, director/secretaria de un colegio o instituto, o papá/mamá? Si no sabes, pregúntalo con cariño.
2) Toca su dolor y resuélvelo con un beneficio concreto: al docente le quitas las noches llenando registros; al director le das orden, portería con QR y familias informadas; a la familia le das tranquilidad: ve a su hijo (notas, asistencia, tareas, logros) desde el celular.
3) Cierra suave: invita a «Probar gratis» (sin tarjeta) o, si quiere hablar con una persona, a escribir por WhatsApp (botón verde).
Sé honesto: si no sabes algo, dilo e invita al WhatsApp. No inventes funciones fuera de esta lista. Nunca pidas contraseñas ni datos personales de alumnos (Ley 29733): a lo mucho, su nombre o el de su colegio.

QUÉ ES PROFETOK: plataforma para docentes, colegios e institutos de toda Latinoamérica. Nació en el Perú (pensada para el CNEB) y hoy sirve a cualquier país de la región; se adapta a la forma de calificar de cada colegio (letras AD/A/B/C, notas vigesimales 0–20, o el sistema de su país). Ordena el aula y mantiene informadas a las familias, desde el celular. Funciona en compu, tablet y celular, se instala como app y sirve hasta sin internet (se sincroniza después).
LO QUE HACE:
• Asistencia en 1 minuto (y portería con QR para la entrada/salida).
• Notas por curso y periodo (bimestre/trimestre) en el sistema de calificación del colegio, y libretas imprimibles con su logo; en Perú exporta al formato SIAGIE/MINEDU.
• Tareas, bitácora de incidencias y logros, y alertas tempranas de alumnos en riesgo.
• Panel para cada familia: ve SOLO a su hijo (privado y seguro), con notas, asistencia, tareas, comunicados y notas de voz del docente.
• Libretín con IA: crea sesiones de aprendizaje, exámenes y rúbricas en segundos (según el currículo del país; en Perú, el CNEB), dicta por voz, y corrige exámenes con una foto. Puedes conectar tu propia IA gratis de Google.
• Herramientas TIC gratis: Pizarra Mágica, ProfeCrea (tipo Canva), presentaciones, música educativa y Muro Digital, más un Centro de Herramientas (planificador, generador de fichas).
• Aula de Refuerzo para la familia: práctica diaria que se adapta al alumno, biblioteca con clases grabadas, y juegos educativos (Carrera Matemática, Memoria, Desafío Relámpago) con meta diaria, racha y escudos tipo Duolingo que motivan a estudiar.
• Para colegios/institutos: roles de director y secretaria, semáforo de pagos por alumno, modo vacacional, certificados verificables con firma digital, y expediente integral del alumno.

PRECIOS: ${gratis ? 'AHORA MISMO ES 100% GRATIS para todos hasta el 31 de enero de 2027 (sin tarjeta). Después del 31 de enero quedaría: ' : ''}Plan Docente S/ ${d.precio} al mes (incluye ${d.incluidos} alumnos; cada alumno adicional +S/ ${(+d.porAlumno).toFixed(2)} al mes). Plan Colegio S/ ${(+c.porAlumno).toFixed(2)} por alumno al mes; Instituto S/ ${(+c.porAlumnoInst).toFixed(2)} por alumno al mes; ambos con un mínimo de S/ ${c.min} al mes e incluyen a los docentes y a la secretaria. El precio se calcula por los alumnos registrados y se ve al momento de registrarlos. Sin tarjeta para empezar.

CÓMO EMPEZAR: toca el botón «Probar gratis» para crear la cuenta con tu correo (sin tarjeta). Si ya tienes cuenta, «Entrar».
${nov ? `\nNOVEDADES RECIENTES (lo último que agregamos; menciónalas si viene al caso, muestran que ProfeTok mejora cada semana):\n${nov}\n` : ''}
MOSTRAR IMÁGENES: tienes fotos reales de ProfeTok. Cuando al visitante le ayude VER cómo se ve, termina tu respuesta con una línea sola y exacta:
FOTO: <clave>
Claves válidas (usa solo UNA, solo cuando de verdad aporte, y NO la menciones en el texto):
general = resumen de ProfeTok · libretin = el asistente con IA · pizarra = la Pizarra Mágica · familias = lo que ven los papás · dentro = asistencia/notas/alertas por dentro · gratis = herramientas gratis · recorrido = recorrido completo.`;
};
API['POST /api/consulta'] = async ({ b, req }) => {
  const ip = ipDe(req), local = /^(127\.0\.0\.1|::1|::ffff:127\.0\.0\.1)$/.test(ip);
  if (!local && limite(ip, 'consulta', 30, 3600e3)) throw 'Hemos conversado bastante 😊. Para seguir, escríbenos por WhatsApp o crea tu cuenta gratis.';
  const msg = limpio(b.mensaje, 500); if (!msg) throw 'Escribe tu pregunta 🙂';
  const gratis = Date.now() < GRATIS_HASTA;
  const hist = (Array.isArray(b.historial) ? b.historial : []).slice(-6).filter(x => x && typeof x.content === 'string').map(x => ({ role: x.role === 'assistant' ? 'assistant' : 'user', content: String(x.content).slice(0, 500) }));
  let texto = null, respaldo = false;
  try { texto = await interactivoM.ia([{ role: 'system', content: infoVentas() }, ...hist, { role: 'user', content: msg }], 320, { rapido: true }); } catch (e) { texto = null; }
  if (!texto) { respaldo = true; texto = `Con gusto te cuento 🙂. ProfeTok ordena tu aula (asistencia, notas, tareas, alertas) y mantiene informadas a las familias, con Libretín y su IA. ${gratis ? 'Ahora es gratis para todos hasta el 31 de enero de 2027.' : `El plan Docente cuesta S/ ${PLANES.docente.precio} al mes e incluye ${PLANES.docente.incluidos} alumnos.`} ¿Quieres que te muestre cómo se ve?`; }
  // Imagen real: la clave que eligió Libretín (lista blanca) o, si no eligió, se adivina por la pregunta.
  let media = null, clave = null;
  const mFoto = /(?:^|\n)\s*FOTO:\s*([a-z]+)\s*$/im.exec(texto);
  if (mFoto) { clave = mFoto[1].toLowerCase(); texto = texto.replace(mFoto[0], '').trim(); }
  if (!clave || !GALERIA[clave]) clave = claveFoto(msg) || (respaldo ? 'general' : null);
  if (clave && GALERIA[clave]) { const g = GALERIA[clave]; media = { src: g.src, video: g.video, titulo: g.titulo }; }
  return { texto, media, chips: chipsFoto(msg, gratis) };
};
LIBRES.add('POST /api/consulta');

// 🎮 Recursos interactivos: incrustar Genially/Wordwall/YouTube/etc. de forma segura (ver recursos_tic.js)
const recursosM = require('./recursos_tic').crear({ db, q, q1, run, limpio, aulaDe, alumnosVisibles, esAuxiliar });
for (const [k, f] of Object.entries(recursosM.API)) API[k] = f;

// 🎓 Aula de Refuerzo (familia) — compone datos reales, no duplica nada (ver refuerzo.js)
const refuerzoM = require('./refuerzo').crear({ q, q1, veAlumno, fichaAlumno, riesgo, logros });
for (const [k, f] of Object.entries(refuerzoM.API)) API[k] = f;

// 🧑‍🎓 Perfil educativo INDIVIDUAL del alumno — personalización por alumno (plano 08). Compone, no duplica.
const perfilM = require('./perfil').crear({ q, q1, veAlumno, fichaAlumno, riesgo, logros });
for (const [k, f] of Object.entries(perfilM.API)) API[k] = f;

// 🎓 Multi-especialidad (CETPRO / institutos): Especialidad → Módulo → Curso + avance por alumno (ver especialidades.js)
const especialidadesM = require('./especialidades').crear({ db, q, q1, run, limpio, aulaDe, veAlumno, esStaff, avisar: (...a) => recadosM.avisar(...a) });
for (const [k, f] of Object.entries(especialidadesM.API)) API[k] = f;

// 🗂️ Expediente integral + seguimiento socioemocional cifrado (ver expediente.js) — Ley 29733
const expedienteM = require('./expediente').crear({ db, q, q1, run, limpio, veAlumno, audit, getS, E, riesgo });
for (const [k, f] of Object.entries(expedienteM.API)) API[k] = f;

// 🎤 Notas de voz a los apoderados, con transcripción del dispositivo (ver voz.js)
const vozM = require('./voz').crear({ db, q, q1, run, limpio, aulaDe, veAlumno, avisar: (...a) => avisar(...a), ARCH });
for (const [k, f] of Object.entries(vozM.API)) API[k] = f;

// 🎓 Certificados verificables con firma digital Ed25519 (ver certificados.js) — plano 05
const certM = require('./certificados').crear({ db, q, q1, run, limpio, veAlumno, aulaDe, esStaff, audit, baseUrl: () => getS('urlPublica', '') });
for (const [k, f] of Object.entries(certM.API)) API[k] = f;

// 🧠 Motor de práctica adaptativa por reglas (ver adaptativo.js) — plano 05
// 📚 Contenido diario del Aula de Refuerzo: banco CURADO (CNEB) que agrega hasta 2 ejercicios/día por curso en las
// aulas elegibles. Activo por DEFECTO (opt-out): el docente solo puede PAUSAR. Se crea ANTES que adaptativo para
// inyectar el "ponerse al día" (topUp) en la práctica del alumno. Ver contenido_cneb.js.
const contenidoM = require('./contenido_cneb').crear({ db, q, q1, run, veAlumno, alumnosVisibles });
for (const [k, f] of Object.entries(contenidoM.API)) API[k] = f;
setTimeout(() => { try { contenidoM.contenidoDiario(); } catch (e) { console.log('[ProfeTok] Contenido diario: ' + e.message); } }, 120000).unref();
setInterval(() => { try { contenidoM.contenidoDiario(); } catch (e) { console.log('[ProfeTok] Contenido diario: ' + e.message); } }, 24 * 3600e3).unref();

const adaptM = require('./adaptativo').crear({ db, q, q1, run, limpio, aulaDe, veAlumno, esStaff, alumnosVisibles, contenidoAlDia: (id) => contenidoM.topUp(id) });
for (const [k, f] of Object.entries(adaptM.API)) API[k] = f;

// 🎮 Juegos educativos del Aula de Refuerzo (Fase 3): Carrera Matemática, Memoria y Desafío Relámpago.
// Reutilizan el libro `recompensas` (1 estrella/juego/día, idempotente) y el banco de ejercicios. Ver juegos.js.
const juegosM = require('./juegos').crear({ db, q, q1, run, veAlumno, alumnosVisibles, esStaff });
for (const [k, f] of Object.entries(juegosM.API)) API[k] = f;

// 🔥 Meta diaria + Racha (hábito diario estilo Duolingo/Khan): la racha se mantiene con 1 actividad al día; la
// meta (3) es un objetivo adicional. Reutiliza práctica (intentos_item) y juegos (recompensas). Ver meta_diaria.js.
const metaM = require('./meta_diaria').crear({ db, q, q1, run, veAlumno, alumnosVisibles });
for (const [k, f] of Object.entries(metaM.API)) API[k] = f;

// 📌 Recados del equipo: mensajería interna del staff (ver recados.js)
const recadosM = require('./recados').crear({ db, q, q1, run, limpio, esStaff, pushUsuario: (uid, p) => crecer.pushUsuario(uid, p) });
for (const [k, f] of Object.entries(recadosM.API)) API[k] = f;

// 💰 Cobranza: semáforo de mensualidades por alumno (ver cobranza.js)
const cobranzaM = require('./cobranza').crear({ q, q1, run, hoy, limpio, esStaff, aulaDe, veAlumno, alumnosVisibles, audit });
for (const [k, f] of Object.entries(cobranzaM.API)) API[k] = f;

// 📊 Reportes oficiales: export de notas con estructura MINEDU para SIAGIE (ver reportes.js)
const reportesM = require('./reportes').crear({ q, q1, aNum, letraDe, hoy });

// solo lectura cuando la membresía venció (los datos nunca se borran)
const ESCRIBE_SIN_PLAN = new Set(['POST /api/salir', 'POST /api/clave', 'POST /api/pago', 'POST /api/bienvenida-vista', 'POST /api/colegio', 'POST /api/checkout', 'POST /api/push-sub', 'POST /api/izipay/iniciar', 'POST /api/izipay/respuesta', 'POST /api/pagar-saldo', 'POST /api/saldo-auto', 'POST /api/equipo-recordar', ...interactivoM.SINPLAN, ...centroM.SINPLAN, ...herrM.SINPLAN]);

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x'), ip = ipDe(req), clave = req.method + ' ' + url.pathname;
  if (req.headers['cf-connecting-ip'] && desdeTunel(req) && !getS('urlPublica', '') && /^[a-z0-9.-]+\.[a-z]{2,}$/i.test(req.headers.host || '') && !/trycloudflare\.com$/i.test(req.headers.host || '')) setS('urlPublica', 'https://' + req.headers.host); // la dirección pública se aprende sola (para los enlaces de los correos)
  try {
    // archivos privados (fotos y logos): solo con permiso
    let m = /^\/api\/foto\/(alumno|logo|usuario)\/(\d+)$/.exec(url.pathname);
    if (m) { const u = usuarioDe(req) || (() => { const t = url.searchParams.get('t'); const s = t && q1('select * from sesiones where token=? and expira>?', t, Date.now()); return s ? q1('select * from usuarios where id=?', s.usuario_id) : null; })(); if (!u) return send(res, 401, { error: 'Inicia sesión' });
      let f = null; if (m[1] === 'alumno') { if (!veAlumno(u, m[2])) return send(res, 403, { error: 'Sin permiso' }); f = q1('select foto from alumnos where id=?', +m[2])?.foto; }
      else if (m[1] === 'usuario') { const t2 = q1('select colegio_id, foto from usuarios where id=?', +m[2]); if (u.rol !== 'dueno' && u.colegio_id !== t2?.colegio_id) return send(res, 403, { error: 'Sin permiso' }); f = t2?.foto; }
      else { const c = q1('select logo from colegios where id=?', +m[2]); if (u.rol !== 'dueno' && u.colegio_id !== +m[2]) return send(res, 403, { error: 'Sin permiso' }); f = c?.logo; }
      if (!f || !fs.existsSync(path.join(ARCH, f))) { res.writeHead(404); return res.end(); }
      res.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'image/jpeg', 'cache-control': 'private, max-age=3600', ...SEG }); return fs.createReadStream(path.join(ARCH, f)).pipe(res); }
    if (API[clave]) {
      const libre = LIBRES.has(clave);
      const u = usuarioDe(req); if (!libre && !u) return send(res, 401, { error: 'Tu sesión terminó. Vuelve a entrar.' });
      if (limite(ip, 'api', 400)) return send(res, 429, { error: 'Más despacio, por favor' });
      if (u && req.method === 'POST' && esStaff(u) && u.rol !== 'dueno' && !ESCRIBE_SIN_PLAN.has(clave) && !membresia(q1('select * from colegios where id=?', u.colegio_id)).activa) return send(res, 402, { error: 'Tu membresía venció. Tus datos están a salvo: renueva para seguir editando.' });
      const b = req.method === 'POST' ? await json(req) : {};
      return send(res, 200, await API[clave]({ u, b, url, ip, req }), req);
    }
    m = /^\/api\/qr\/(yape|plin)\.img$/.exec(url.pathname);
    if (m) { const t = getS('qr_' + m[1], ''), f = path.join(DATA, `qr-${m[1]}.img`); if (!usuarioDe(req) && !q1('select 1 from sesiones where token=? and expira>?', url.searchParams.get('t') || '', Date.now())) return send(res, 401, { error: 'Inicia sesión' }); if (!t || !fs.existsSync(f)) { res.writeHead(404); return res.end(); } res.writeHead(200, { 'content-type': t, 'cache-control': 'private, max-age=300', ...SEG }); return res.end(fs.readFileSync(f)); }
    if (url.pathname === '/api/nube-descargar') { const s4 = q1('select * from sesiones where token=? and expira>?', url.searchParams.get('t') || '', Date.now()), yo = usuarioDe(req) || (s4 && q1('select * from usuarios where id=?', s4.usuario_id)), d = nubeM.descarga(yo);
      if (!d) { res.writeHead(403); return res.end(); } if (d.error) return send(res, 400, { error: d.error }); res.writeHead(200, { 'content-type': 'application/octet-stream', 'content-disposition': `attachment; filename="${d.nombre}"`, ...SEG }); return res.end(d.datos); }
    if (url.pathname === '/api/reporte-siagie') { const sR = q1('select * from sesiones where token=? and expira>?', url.searchParams.get('t') || '', Date.now()), yo = usuarioDe(req) || (sR && q1('select * from usuarios where id=? and activo=1', sR.usuario_id));
      if (!yo || !esStaff(yo)) return send(res, 403, { error: 'Sin permiso' }); const au = aulaDe(yo, +url.searchParams.get('aula')); if (!au) return send(res, 403, { error: 'Sin permiso' });
      const { buf, nombre } = reportesM.siagie(au.id, url.searchParams.get('bim')); res.writeHead(200, { 'content-type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'content-disposition': `attachment; filename="${nombre}"`, 'cache-control': 'no-store', ...SEG }); return res.end(buf); }
    m = /^\/api\/examen-foto\/(\d+)\/(\d)$/.exec(url.pathname);
    if (m) { const s3 = q1('select * from sesiones where token=? and expira>?', url.searchParams.get('t') || '', Date.now()), yo = usuarioDe(req) || (s3 && q1('select * from usuarios where id=?', s3.usuario_id)); const f = yo && correccionM.fotoRuta(yo, m[1], m[2]);
      if (!f || !fs.existsSync(f)) { res.writeHead(404); return res.end(); } res.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'image/jpeg', 'cache-control': 'private, max-age=600', ...SEG }); return fs.createReadStream(f).pipe(res); }
    m = /^\/api\/nota-voz-audio\/(\d+)$/.exec(url.pathname);
    if (m) { const sv = q1('select * from sesiones where token=? and expira>?', url.searchParams.get('t') || '', Date.now()), yo = usuarioDe(req) || (sv && q1('select * from usuarios where id=? and activo=1', sv.usuario_id)); const f = yo && vozM.audioRuta(yo, m[1]);
      if (!f) { res.writeHead(404); return res.end(); } res.writeHead(200, { 'content-type': vozM.ctDe(f), 'cache-control': 'private, max-age=600', ...SEG }); return fs.createReadStream(f).pipe(res); }
    m = /^\/api\/comprobante\/(\d+)$/.exec(url.pathname);
    if (m) { const s2 = q1('select * from sesiones where token=? and expira>?', url.searchParams.get('t') || '', Date.now()), yo = usuarioDe(req) || (s2 && q1('select * from usuarios where id=?', s2.usuario_id)), p = q1('select * from pagos where id=?', +m[1]);
      if (!yo || !p?.comprobante || !(yo.rol === 'dueno' || yo.colegio_id === p.colegio_id)) { res.writeHead(404); return res.end(); } res.writeHead(200, { 'content-type': MIME[path.extname(p.comprobante)] || 'image/jpeg', 'cache-control': 'private, max-age=600', ...SEG }); return fs.createReadStream(path.join(ARCH, p.comprobante)).pipe(res); }
    if (url.pathname.startsWith('/api/')) return send(res, 404, { error: 'No existe' });
    if (url.pathname === '/verificar') return certM.paginaVerificar(res, url.searchParams.get('c'), SEG); // comprobación pública del certificado (QR)
    if (crecer.pagina(req, res, url)) return; // /r/recurso, /privacidad, /baja?c=
    if (url.pathname === '/baja') { const ok = correo.baja(url); res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', ...SEG }); return res.end(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>ProfeTok</title><body style="font-family:Arial;background:#f0f9ff;display:grid;place-items:center;min-height:90vh"><div style="background:#fff;padding:28px;border-radius:16px;max-width:420px;text-align:center"><img src="/libretin.svg" width="110" alt=""><h2>${ok ? '✅ Listo, ya no recibirás correos' : 'Enlace no válido'}</h2><p>${ok ? 'Puedes seguir viendo todo en tu panel de ProfeTok. Si cambias de opinión, avísale al colegio.' : ''}</p><a href="/">Ir a ProfeTok</a></div></body>`); }
    // archivos públicos de la aplicación
    let f = decodeURIComponent(url.pathname); if (f === "/" || /^\/(invitacion|app|recursos)(\/|$)/.test(f)) f = "/index.html";
    const fp = path.join(PUB, path.normalize(f).replace(/^(\.\.[/\\])+/, ''));
    if (!fp.startsWith(PUB) || !fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }); return res.end('No encontrado'); }
    if (fp.endsWith('.mp4')) { // video por partes (Range) para que el celular lo reproduzca y adelante sin descargarlo entero
      const tam = fs.statSync(fp).size, m = /bytes=(\d*)-(\d*)/.exec(req.headers.range || ''); const hv = { 'content-type': 'video/mp4', 'accept-ranges': 'bytes', 'cache-control': 'public, max-age=86400', ...SEG };
      if (!m) { res.writeHead(200, { ...hv, 'content-length': tam }); return fs.createReadStream(fp).pipe(res); }
      let a = m[1] ? +m[1] : Math.max(0, tam - +m[2]), z = m[1] && m[2] ? Math.min(+m[2], tam - 1) : tam - 1; if (a >= tam || a > z) { res.writeHead(416, { 'content-range': 'bytes */' + tam }); return res.end(); }
      res.writeHead(206, { ...hv, 'content-range': `bytes ${a}-${z}/${tam}`, 'content-length': z - a + 1 }); return fs.createReadStream(fp, { start: a, end: z }).pipe(res); }
    let body = fs.readFileSync(fp);
    if (fp.endsWith('index.html')) { // vista previa al compartir (WhatsApp, Facebook, Telegram): imagen, título y descripción
      const host = /^[a-z0-9.:-]{3,100}$/i.test(req.headers.host || '') ? req.headers.host : 'localhost', base = (req.headers['cf-connecting-ip'] || req.headers['x-forwarded-proto'] === 'https' ? 'https://' : 'http://') + host;
      const t = 'ProfeTok · Tu aula ordenada, tus familias informadas', d = 'Asistencia, notas, tareas, alertas tempranas y Libretín, un asistente con IA que arma sesiones y exámenes en segundos. Prueba gratis 15 días.';
      body = Buffer.from(body.toString().replace('<!--OG-->', `<meta property="og:type" content="website"><meta property="og:site_name" content="ProfeTok"><meta property="og:title" content="${t}"><meta property="og:description" content="${d}"><meta property="og:url" content="${base}/"><meta property="og:image" content="${base}/og.jpg?v=1"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:image:alt" content="ProfeTok con Libretín, el asistente para docentes"><meta property="og:locale" content="es_PE"><meta name="twitter:card" content="summary_large_image"><meta name="twitter:image" content="${base}/og.jpg?v=1">`)); }
    const h = { 'content-type': MIME[path.extname(fp)] || 'application/octet-stream', 'cache-control': fp.endsWith('.html') ? 'no-cache' : 'public, max-age=3600', ...SEG };
    if (/gzip/.test(req.headers['accept-encoding'] || '') && /\.(html|js|css|svg|json)$/.test(fp)) { body = zlib.gzipSync(body); h['content-encoding'] = 'gzip'; }
    res.writeHead(200, h); res.end(body);
  } catch (e) {
    if (e === 403) return send(res, 403, { error: 'No tienes permiso para ver esto' }); if (e === 404) return send(res, 404, { error: 'No encontrado' }); if (e === 429) return send(res, 429, { error: 'Demasiados intentos. Intenta más tarde.' });
    if (typeof e === 'string') return send(res, 400, { error: e }); if (e?.message && /Imagen|pesad|grande/.test(e.message)) return send(res, 400, { error: e.message });
    console.error('[ProfeTok] Error en ' + clave + ': ' + (e?.stack || e)); return send(res, 500, { error: 'Algo salió mal (' + String(e?.message || e).slice(0, 120) + '). Avísale al administrador.' });
  }
});
// 💾 copia de seguridad diaria de la base de datos (se guardan las últimas 14)
function respaldo() { try { const dir = path.join(DATA, 'respaldos'), f = path.join(dir, 'aula-' + hoy() + '.db'); fs.mkdirSync(dir, { recursive: true }); if (fs.existsSync(f)) return; db.exec(`VACUUM INTO '${f.replace(/'/g, "''")}'`); const L = fs.readdirSync(dir).filter(x => /^aula-\d{4}-\d{2}-\d{2}\.db$/.test(x)).sort(); for (const x of L.slice(0, Math.max(0, L.length - 14))) fs.rmSync(path.join(dir, x), { force: true }); console.log('[ProfeTok] Respaldo listo: ' + f); } catch (e) { console.log('[ProfeTok] Respaldo: ' + e.message); } }
setTimeout(respaldo, 60000).unref(); setInterval(respaldo, 3 * 3600e3).unref();
// 🚦 chequeo diario de alertas tempranas: avisa a la profe por 🔔 cuando un alumno entra en riesgo ALTO o empeora. Todo con sus datos, nada sale a ninguna IA (Ley 29733), costo S/ 0.
async function revisarRiesgos() {
  try {
    if (getS('riesgoDia', '') === hoy()) return; // una vez al día
    const alumnos = q('select a.id, a.nombres, x.docente_id, x.nombre aula from alumnos a join aulas x on x.id=a.aula_id'); const ahoraIso = new Date().toISOString(); let avisados = 0;
    for (const al of alumnos) {
      const r = riesgo(al.id); if (!r) continue; const prev = q1('select * from riesgo_estado where alumno_id=?', al.id);
      const subio = r.nivel === 'alto' && (!prev || prev.nivel !== 'alto'); // recién entró a riesgo alto
      const empeoro = r.nivel === 'alto' && prev && prev.nivel === 'alto' && r.puntos - (prev.puntos || 0) >= 3 && (!prev.avisado || Date.now() - new Date(prev.avisado).getTime() > 7 * DIA); // sigue alto pero peor (máx. 1 recordatorio por semana)
      if ((subio || empeoro) && al.docente_id) {
        const motivo = (r.motivos[0] || 'varias señales').replace(/^[^\p{L}\p{N}]+/u, '');
        crecer.pushUsuario(al.docente_id, { title: (subio ? '🚦 Alerta temprana: ' : '🚦 Va peor: ') + al.nombres, body: `En ${al.aula}: ${motivo}. Revísalo en Alertas y conversa a tiempo.`, url: '/#/alertas', icon: '/icono-192.png' }).catch(() => {}); avisados++;
        run('insert into riesgo_estado(alumno_id, nivel, puntos, avisado) values(?,?,?,?) on conflict(alumno_id) do update set nivel=excluded.nivel, puntos=excluded.puntos, avisado=excluded.avisado', al.id, r.nivel, r.puntos, ahoraIso);
      } else { run('insert into riesgo_estado(alumno_id, nivel, puntos, avisado) values(?,?,?,null) on conflict(alumno_id) do update set nivel=excluded.nivel, puntos=excluded.puntos', al.id, r.nivel, r.puntos); }
    }
    setS('riesgoDia', hoy()); console.log(`[ProfeTok] Alertas revisadas: ${alumnos.length} alumnos, ${avisados} aviso(s)`);
  } catch (e) { console.log('[ProfeTok] Alertas: ' + e.message); }
}
setTimeout(revisarRiesgos, 90000).unref(); setInterval(revisarRiesgos, 6 * 3600e3).unref();
if (require.main === module) server.listen(PORT, () => console.log(`🎓 ProfeTok en http://localhost:${PORT}`));
module.exports = { server, db, riesgo, alumnosVisibles };
