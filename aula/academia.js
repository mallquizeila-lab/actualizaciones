// 🎓 Academia ProfeTok: aula virtual para que el alumno ESTUDIE DESDE CASA.
// Cursos → unidades → clases. Una clase puede ser un VIDEO educativo, una CLASE EN VIVO (que al terminar queda grabada
// para revisarla luego) o un MATERIAL descargable. El streaming es abstracto (YouTube/Vimeo/MP4 propio): una clase en vivo
// de YouTube "no listado" se convierte sola en su grabación (misma fuente), así los 2 maestros transmiten con OBS y la clase
// queda guardada automáticamente. Acceso: solo alumnos/familias con la membresía del colegio activa; se guarda el historial
// de lo que cada alumno vio (progreso). Privacidad: aquí no se manda nada a la IA; solo contenido que publica el staff.
function crear({ db, q, q1, run, limpio, hoy, membresia, alumnosVisibles, aulaDe, esStaff, avisar = () => {} }) {
  const API = {};
  db.exec(`
  create table if not exists aca_cursos (id integer primary key, colegio_id integer, aula_id integer, nombre text, descripcion text, area text, grado text, portada text, docente text, orden integer default 0, publicado integer default 1, creado text default (datetime('now')));
  create table if not exists aca_unidades (id integer primary key, curso_id integer, nombre text, orden integer default 0, creado text default (datetime('now')));
  create table if not exists aca_clases (id integer primary key, curso_id integer, unidad_id integer, titulo text, descripcion text, tipo text default 'video', proveedor text default 'youtube', fuente text, duracion integer default 0, estado text default 'grabada', inicia text, orden integer default 0, creado text default (datetime('now')));
  create table if not exists aca_visto (alumno_id integer, clase_id integer, segundos integer default 0, completado integer default 0, actualizado text default (datetime('now')), primary key (alumno_id, clase_id));
  create index if not exists aca_c_col on aca_cursos(colegio_id, aula_id);
  create index if not exists aca_u_cur on aca_unidades(curso_id);
  create index if not exists aca_cl_cur on aca_clases(curso_id, unidad_id);`);
  try { db.exec("alter table aca_cursos add column nivel text default ''"); } catch (e) {}

  // 🇵🇪 Grados del sistema peruano: Primaria 1°–6° y Secundaria 1°–5°
  const NIVELES = { primaria: 6, secundaria: 5 };
  const nivelNom = n => n === 'primaria' ? 'Primaria' : n === 'secundaria' ? 'Secundaria' : '';
  const gradoVal = (nivel, grado) => { const g = Math.floor(+grado); if (!NIVELES[nivel] || !(g >= 1 && g <= NIVELES[nivel])) return { nivel: '', grado: 0 }; return { nivel, grado: g }; };
  const GRADOS = Object.entries(NIVELES).flatMap(([n, max]) => Array.from({ length: max }, (_, i) => ({ nivel: n, grado: i + 1, nombre: `${i + 1}° ${nivelNom(n)}` })));
  // normaliza el nivel/grado que viene del aula (texto libre) al estándar peruano
  const normGrado = (rn, rg) => { const niv = /sec/i.test(rn || '') ? 'secundaria' : /prim/i.test(rn || '') ? 'primaria' : ''; const g = parseInt(String(rg || '').replace(/\D/g, ''), 10); return gradoVal(niv, g); };
  const gradoKey = (nivel, grado) => { const g = parseInt(grado, 10) || 0; return nivel && g ? nivel + '-' + g : ''; };
  const gradoNom = (nivel, grado) => (nivel && grado ? `${parseInt(grado, 10) || ''}° ${nivelNom(nivel)}` : '');
  // grado del alumno con el que se guarda el progreso (el primer hijo); así ve lo de SU grado
  const miGrado = u => { const al = alumnoFoco(u); if (!al) return null; const a = q1('select nivel, grado from aulas x join alumnos a on a.aula_id=x.id where a.id=?', al); if (!a) return null; const g = normGrado(a.nivel, a.grado); return g.nivel ? g : null; };
  // TODOS los grados de la familia (un padre puede tener hijos en grados distintos; cada hijo abre SU grado)
  const misGrados = u => {
    if (u.rol === 'dueno' || esStaff(u)) return null;                           // staff/dueño: ven todos los grados
    const als = [...alumnosVisibles(u)]; if (!als.length) return new Set();
    const rows = q(`select distinct x.nivel, x.grado from aulas x join alumnos a on a.aula_id=x.id where a.id in (${als.map(() => '?').join(',')})`, ...als);
    const S = new Set(); for (const r of rows) { const g = normGrado(r.nivel, r.grado); const k = gradoKey(g.nivel, g.grado); if (k) S.add(k); } return S;
  };
  const misGradosLista = u => { const S = misGrados(u); if (!S) return []; return [...S].map(k => { const [nivel, grado] = k.split('-'); return { nivel, grado: +grado, nombre: gradoNom(nivel, grado) }; }).sort((a, b) => a.nivel.localeCompare(b.nivel) || a.grado - b.grado); };
  // ¿el curso es del grado de algún hijo de la familia? (cursos sin grado = material general, visible a todos)
  const gradoOk = (u, c) => { const S = misGrados(u); if (S === null) return true; const k = gradoKey(c.nivel, c.grado); return !k || S.has(k); };

  const PROVEEDORES = ['youtube', 'vimeo', 'mp4', 'pdf', 'enlace'];
  const TIPOS = ['video', 'vivo', 'material'];
  const ESTADOS = ['programada', 'en_vivo', 'grabada', 'oculta'];
  const colegioDe = u => u.colegio_id ? q1('select * from colegios where id=?', u.colegio_id) : null;
  const activa = u => u.rol === 'dueno' || membresia(colegioDe(u)).activa; // el dueño siempre; el resto según su colegio

  // aulas que el usuario puede ver (staff: las suyas; alumno/familia: las de sus hijos)
  function misAulasIds(u) {
    if (u.rol === 'dueno') return null; // todas
    if (esStaff(u)) return new Set(q('select id from aulas where ' + (u.rol === 'director' ? 'colegio_id=?' : 'docente_id=?'), u.rol === 'director' ? u.colegio_id : u.id).map(a => a.id));
    const als = [...alumnosVisibles(u)]; if (!als.length) return new Set();
    return new Set(q(`select distinct aula_id from alumnos where id in (${als.map(() => '?').join(',')})`, ...als).map(a => a.aula_id));
  }
  // ¿este usuario puede VER el curso? (global = de la plataforma; de colegio; o de un aula suya)
  function puedeVer(u, c) {
    if (u.rol === 'dueno') return true;
    const aulas = misAulasIds(u);
    if (c.colegio_id == null) return (esStaff(u) || activa(u)) && gradoOk(u, c);   // curso global de la Academia ProfeTok: solo el grado del hijo
    if (c.colegio_id !== u.colegio_id) return false;                               // de otro colegio: no
    if (c.aula_id == null) return (esStaff(u) || activa(u)) && gradoOk(u, c);      // curso de todo el colegio: solo el grado del hijo
    return (aulas && aulas.has(c.aula_id)) && (esStaff(u) || activa(u));           // curso de un aula puntual (el aula ya implica el grado)
  }
  // ¿puede EDITAR el curso? (global solo el dueño; de colegio el director/dueño; de aula quien tenga el aula)
  function puedeEditar(u, c) {
    if (u.rol === 'dueno') return true;
    if (c.colegio_id == null) return false;
    if (c.colegio_id !== u.colegio_id) return false;
    if (c.aula_id == null) return u.rol === 'director';
    return !!aulaDe(u, c.aula_id);
  }
  const curso = id => q1('select * from aca_cursos where id=?', +id);
  const conProgreso = (cl, alId) => { const v = alId ? q1('select segundos, completado from aca_visto where alumno_id=? and clase_id=?', alId, cl.id) : null; return { ...cl, visto: v ? { segundos: v.segundos, completado: !!v.completado } : null }; };
  // para un alumno/familia, el id de alumno con el que se guarda el progreso (su hijo o él mismo)
  const alumnoFoco = u => { if (esStaff(u)) return null; const s = [...alumnosVisibles(u)]; return s[0] || null; };

  // ---------- Alumno / familia: estudiar ----------
  API['GET /api/academia/mis-cursos'] = async ({ u }) => {
    const aulas = misAulasIds(u);
    let cs = q('select * from aca_cursos where publicado=1 order by orden, id');
    cs = cs.filter(c => puedeVer(u, c));
    const alId = alumnoFoco(u);
    return {
      activa: activa(u), miGrado: miGrado(u), misGrados: misGradosLista(u), grados: GRADOS,
      cursos: cs.map(c => {
        const nClases = q1('select count(*) n from aca_clases cl join aca_cursos cu on cu.id=cl.curso_id where cl.curso_id=? and cl.estado!=\'oculta\'', c.id).n;
        const vistas = alId ? q1('select count(*) n from aca_visto v join aca_clases cl on cl.id=v.clase_id where cl.curso_id=? and v.alumno_id=? and v.completado=1', c.id, alId).n : 0;
        const vivo = q1('select count(*) n from aca_clases where curso_id=? and estado=\'en_vivo\'', c.id).n;
        return { id: c.id, nombre: c.nombre, descripcion: c.descripcion, area: c.area, nivel: c.nivel || '', grado: c.grado || '', gradoNom: c.nivel ? `${parseInt(c.grado, 10) || ''}° ${nivelNom(c.nivel)}` : '', portada: c.portada, docente: c.docente, global: c.colegio_id == null, nClases, vistas, enVivo: !!vivo };
      }),
    };
  };
  API['GET /api/academia/curso'] = async ({ u, url }) => {
    const c = curso(url.searchParams.get('id')); if (!c || !puedeVer(u, c)) throw 403;
    const alId = alumnoFoco(u), verOcultas = esStaff(u);
    const uni = q('select * from aca_unidades where curso_id=? order by orden, id', c.id);
    const clases = q('select * from aca_clases where curso_id=? order by orden, id', c.id).filter(cl => verOcultas || cl.estado !== 'oculta');
    return { curso: { ...c, global: c.colegio_id == null, editable: puedeEditar(u, c) }, unidades: uni, clases: clases.map(cl => conProgreso(cl, alId)) };
  };
  // datos para reproducir una clase (valida acceso); el front arma el <iframe>/<video> según proveedor
  API['GET /api/academia/clase'] = async ({ u, url }) => {
    const cl = q1('select * from aca_clases where id=?', +url.searchParams.get('id')); if (!cl) throw 404;
    const c = curso(cl.curso_id); if (!c || !puedeVer(u, c)) throw 403;
    if (cl.estado === 'oculta' && !esStaff(u)) throw 403;
    if (cl.estado === 'programada' && !esStaff(u)) return { clase: { id: cl.id, titulo: cl.titulo, estado: 'programada', inicia: cl.inicia }, aun: true };
    const alId = alumnoFoco(u);
    return { clase: { id: cl.id, titulo: cl.titulo, descripcion: cl.descripcion, tipo: cl.tipo, proveedor: cl.proveedor, fuente: cl.fuente, duracion: cl.duracion, estado: cl.estado, inicia: cl.inicia, curso_id: cl.curso_id }, visto: alId ? q1('select segundos, completado from aca_visto where alumno_id=? and clase_id=?', alId, cl.id) || { segundos: 0, completado: 0 } : null };
  };
  // guarda el progreso de lo que el alumno va viendo (para «seguir donde quedé» e historial)
  API['POST /api/academia/visto'] = async ({ u, b }) => {
    const alId = alumnoFoco(u); if (!alId) return { ok: 0 };
    const cl = q1('select * from aca_clases where id=?', +b.clase_id); if (!cl) throw 404;
    const c = curso(cl.curso_id); if (!c || !puedeVer(u, c)) throw 403;
    const seg = Math.max(0, Math.min(999999, +b.segundos || 0)), comp = b.completado ? 1 : 0;
    run(`insert into aca_visto(alumno_id, clase_id, segundos, completado, actualizado) values(?,?,?,?,datetime('now'))
         on conflict(alumno_id, clase_id) do update set segundos=max(segundos,excluded.segundos), completado=max(completado,excluded.completado), actualizado=excluded.actualizado`, alId, cl.id, seg, comp);
    return { ok: 1 };
  };

  // catálogo de grados (Primaria 1°–6°, Secundaria 1°–5°) y el grado del propio alumno
  API['GET /api/academia/catalogo'] = async ({ u }) => ({ grados: GRADOS, miGrado: miGrado(u), activa: activa(u) });

  // ---------- Staff: crear y gestionar contenido ----------
  API['GET /api/academia/gestion'] = async ({ u, url }) => {
    if (!esStaff(u)) throw 403;
    let cs = q('select * from aca_cursos order by orden, id').filter(c => puedeVer(u, c));
    return { puedeGlobal: u.rol === 'dueno', cursos: cs.map(c => ({ ...c, global: c.colegio_id == null, editable: puedeEditar(u, c), nClases: q1('select count(*) n from aca_clases where curso_id=?', c.id).n })) };
  };
  API['POST /api/academia/curso'] = async ({ u, b }) => {
    if (!esStaff(u)) throw 403;
    const nombre = limpio(b.nombre, 100); if (nombre.length < 3) throw 'Escribe el nombre del curso';
    const ng = gradoVal(b.nivel, b.grado);
    const base = { nombre, descripcion: limpio(b.descripcion, 1000), area: limpio(b.area, 60), portada: limpio(b.portada, 300), docente: limpio(b.docente, 80), publicado: b.publicado === false ? 0 : 1 };
    if (b.id) { const c = curso(b.id); if (!c || !puedeEditar(u, c)) throw 403; run('update aca_cursos set nombre=?, descripcion=?, area=?, nivel=?, grado=?, portada=?, docente=?, publicado=? where id=?', base.nombre, base.descripcion, base.area, ng.nivel, ng.grado ? String(ng.grado) : '', base.portada, base.docente, base.publicado, c.id); return { id: c.id }; }
    // alcance: global (solo dueño) | colegio (director/dueño) | aula (quien tenga el aula)
    let colegio_id = null, aula_id = null, nivel = ng.nivel, grado = ng.grado;
    if (b.alcance === 'global') { if (u.rol !== 'dueno') throw 'Solo el dueño crea cursos de la Academia ProfeTok'; }
    else if (b.alcance === 'colegio') { if (!['director', 'dueno'].includes(u.rol)) throw 'Solo el director crea cursos de todo el colegio'; colegio_id = u.colegio_id; }
    else { const a = aulaDe(u, b.aula_id); if (!a) throw 'Elige un aula tuya'; colegio_id = a.colegio_id; aula_id = a.id; if (!nivel) { const mg = gradoVal(/sec/i.test(a.nivel || '') ? 'secundaria' : /prim/i.test(a.nivel || '') ? 'primaria' : '', parseInt(String(a.grado || '').replace(/\D/g, ''), 10)); nivel = mg.nivel; grado = mg.grado; } }
    const id = run('insert into aca_cursos(colegio_id, aula_id, nombre, descripcion, area, nivel, grado, portada, docente, publicado, orden) values(?,?,?,?,?,?,?,?,?,?,?)', colegio_id, aula_id, base.nombre, base.descripcion, base.area, nivel || '', grado ? String(grado) : '', base.portada, base.docente, base.publicado, +b.orden || 0).lastInsertRowid;
    return { id };
  };
  API['POST /api/academia/curso-borrar'] = async ({ u, b }) => {
    const c = curso(b.id); if (!c || !puedeEditar(u, c)) throw 403;
    const cls = q('select id from aca_clases where curso_id=?', c.id).map(x => x.id);
    if (cls.length) run(`delete from aca_visto where clase_id in (${cls.map(() => '?').join(',')})`, ...cls);
    run('delete from aca_clases where curso_id=?', c.id); run('delete from aca_unidades where curso_id=?', c.id); run('delete from aca_cursos where id=?', c.id);
    return { ok: 1 };
  };
  API['POST /api/academia/unidad'] = async ({ u, b }) => {
    const c = curso(b.curso_id); if (!c || !puedeEditar(u, c)) throw 403;
    if (b.borrar) { run('update aca_clases set unidad_id=null where unidad_id=?', +b.id); run('delete from aca_unidades where id=? and curso_id=?', +b.id, c.id); return { ok: 1 }; }
    const nombre = limpio(b.nombre, 100); if (nombre.length < 2) throw 'Escribe el nombre de la unidad';
    if (b.id) { run('update aca_unidades set nombre=?, orden=? where id=? and curso_id=?', nombre, +b.orden || 0, +b.id, c.id); return { id: +b.id }; }
    return { id: run('insert into aca_unidades(curso_id, nombre, orden) values(?,?,?)', c.id, nombre, +b.orden || 0).lastInsertRowid };
  };
  API['POST /api/academia/clase'] = async ({ u, b }) => {
    const c = curso(b.curso_id); if (!c || !puedeEditar(u, c)) throw 403;
    const titulo = limpio(b.titulo, 120); if (titulo.length < 3) throw 'Escribe el título de la clase';
    const tipo = TIPOS.includes(b.tipo) ? b.tipo : 'video';
    const proveedor = PROVEEDORES.includes(b.proveedor) ? b.proveedor : 'youtube';
    const fuente = limpio(b.fuente, 500); if (!fuente) throw 'Pega el enlace/ID del video o del material';
    let estado = ESTADOS.includes(b.estado) ? b.estado : (tipo === 'vivo' ? 'programada' : 'grabada');
    const unidad_id = b.unidad_id ? (q1('select 1 from aca_unidades where id=? and curso_id=?', +b.unidad_id, c.id) ? +b.unidad_id : null) : null;
    const datos = [titulo, limpio(b.descripcion, 2000), tipo, proveedor, fuente, Math.max(0, +b.duracion || 0), estado, limpio(b.inicia, 30) || null, +b.orden || 0, unidad_id];
    if (b.id) { const cl = q1('select * from aca_clases where id=? and curso_id=?', +b.id, c.id); if (!cl) throw 404; run('update aca_clases set titulo=?, descripcion=?, tipo=?, proveedor=?, fuente=?, duracion=?, estado=?, inicia=?, orden=?, unidad_id=? where id=?', ...datos, cl.id); return { id: cl.id }; }
    const id = run('insert into aca_clases(titulo, descripcion, tipo, proveedor, fuente, duracion, estado, inicia, orden, unidad_id, curso_id) values(?,?,?,?,?,?,?,?,?,?,?)', ...datos, c.id).lastInsertRowid;
    return { id };
  };
  // cambia el estado de una clase en vivo: programada → EN VIVO → grabada (al terminar queda guardada sola)
  API['POST /api/academia/clase-estado'] = async ({ u, b }) => {
    const cl = q1('select * from aca_clases where id=?', +b.id); if (!cl) throw 404;
    const c = curso(cl.curso_id); if (!c || !puedeEditar(u, c)) throw 403;
    const estado = ESTADOS.includes(b.estado) ? b.estado : cl.estado;
    run('update aca_clases set estado=? where id=?', estado, cl.id);
    return { ok: 1, estado };
  };
  API['POST /api/academia/clase-borrar'] = async ({ u, b }) => {
    const cl = q1('select * from aca_clases where id=?', +b.id); if (!cl) throw 404;
    const c = curso(cl.curso_id); if (!c || !puedeEditar(u, c)) throw 403;
    run('delete from aca_visto where clase_id=?', cl.id); run('delete from aca_clases where id=?', cl.id);
    return { ok: 1 };
  };

  return { API };
}
module.exports = { crear };
