// 🧭 Centro de Herramientas Educativas de ProfeTok (Etapa 1A).
// Capa TRANSVERSAL que organiza las herramientas que ProfeTok YA tiene (no las reescribe) y agrega
// tres cosas nuevas por docente: FAVORITOS, RECIENTES y "MIS TRABAJOS".
// El catálogo (iconos, nombres, descripciones y a dónde lleva cada tarjeta) vive en el frontend
// (public/centro.js); aquí solo guardamos las preferencias y los trabajos del PROPIO usuario.
// Privacidad (Ley 29733): absolutamente todo es por usuario (u.id). Nada se comparte entre usuarios
// ni entre instituciones; a este módulo nunca llegan datos de alumnos ni de familias.
function crear({ db, q, q1, run, limpio, esStaff }) {
  db.exec(`create table if not exists ch_fav (usuario_id integer, tool text, creado text default (datetime('now')), primary key(usuario_id, tool));
    create table if not exists ch_uso (usuario_id integer, tool text, ts text, primary key(usuario_id, tool));
    create table if not exists ch_trabajos (id integer primary key, usuario_id integer, colegio_id integer, tool text, titulo text, datos text, creado text default (datetime('now')), actualizado text);
    create index if not exists ch_trab_u on ch_trabajos(usuario_id, id);`);

  const planDe = datos => { try { return JSON.parse(datos).plan || null; } catch (e) { return null; } };
  const limpiaTool = t => String(t || '').toLowerCase().replace(/[^a-z0-9:_-]/g, '').slice(0, 40);
  const puede = u => esStaff(u); // docente / director / secretaria / dueño (el frontend filtra el catálogo por rol)
  const misAulas = u => q(['director', 'secretaria'].includes(u.rol)
    ? 'select id, nombre, vacacional from aulas where colegio_id=? order by vacacional, id'
    : 'select id, nombre, vacacional from aulas where docente_id=? order by vacacional, id',
    ['director', 'secretaria'].includes(u.rol) ? u.colegio_id : u.id);

  const API = {};

  // Estado del Centro: favoritos, recientes, mis trabajos y las aulas (para abrir herramientas de aula).
  API['GET /api/centro'] = async ({ u }) => {
    if (!puede(u)) throw 403;
    return {
      favoritos: q('select tool from ch_fav where usuario_id=? order by creado desc', u.id).map(r => r.tool),
      recientes: q('select tool from ch_uso where usuario_id=? order by ts desc limit 10', u.id).map(r => r.tool),
      trabajos: q("select id, tool, titulo, creado, actualizado from ch_trabajos where usuario_id=? and tool<>'planificador_borrado' order by coalesce(actualizado, creado) desc limit 60", u.id),
      aulas: misAulas(u),
      rol: u.rol
    };
  };

  // Marcar / quitar favorito (toggle explícito con b.on)
  API['POST /api/centro/favorito'] = async ({ u, b }) => {
    if (!puede(u)) throw 403; const tool = limpiaTool(b.tool); if (!tool) throw 'Herramienta no válida';
    if (b.on === false || b.on === 'false' || b.quitar) { run('delete from ch_fav where usuario_id=? and tool=?', u.id, tool); return { on: false }; }
    run('insert into ch_fav(usuario_id, tool) values(?,?) on conflict(usuario_id, tool) do nothing', u.id, tool); return { on: true };
  };

  // Registrar que abrió una herramienta (para "Recientes"). Silencioso: nunca falla la navegación.
  API['POST /api/centro/abrir'] = async ({ u, b }) => {
    if (!puede(u)) throw 403; const tool = limpiaTool(b.tool); if (!tool) return { ok: 1 };
    run("insert into ch_uso(usuario_id, tool, ts) values(?,?,datetime('now')) on conflict(usuario_id, tool) do update set ts=excluded.ts", u.id, tool);
    return { ok: 1 };
  };

  // Recuperar un trabajo guardado (para las herramientas de la Etapa 1B: planificador, fichas, etc.)
  API['GET /api/centro/trabajo'] = async ({ u, url }) => {
    if (!puede(u)) throw 403; const r = q1("select * from ch_trabajos where id=? and usuario_id=? and tool<>'planificador_borrado'", +url.searchParams.get('id'), u.id); if (!r) throw 404;
    return { id: r.id, tool: r.tool, titulo: r.titulo, datos: r.datos, creado: r.creado, actualizado: r.actualizado };
  };

  // Guardar / editar / borrar un trabajo del propio usuario
  API['POST /api/centro/trabajo'] = async ({ u, b }) => {
    if (!puede(u)) throw 403;
    if (b.borrar) { const r = q1("select id, tool, datos from ch_trabajos where id=? and usuario_id=? and tool<>'planificador_borrado'", +b.borrar, u.id); if (!r) throw 404;
      if (q('select datos from ch_trabajos where usuario_id=? and tool=?', u.id, 'planificador').some(x => planDe(x.datos)?.padre === r.id)) throw 'Este documento tiene unidades o sesiones que dependen de él. Bórralas primero.';
      let d; if (r.tool === 'planificador') try { d = JSON.parse(r.datos); } catch (e) {}
      if (d && d.plan) run("update ch_trabajos set tool='planificador_borrado', datos=? where id=?", JSON.stringify({ ...d, plan: { ...d.plan, borrado: new Date().toISOString(), lote: r.id } }), r.id); // recuperable 30 días
      else run('delete from ch_trabajos where id=?', r.id);
      return { ok: 1 }; }
    const tool = limpiaTool(b.tool); if (!tool) throw 'Herramienta no válida';
    const titulo = limpio(b.titulo, 120) || 'Sin título';
    const datos = (typeof b.datos === 'string' ? b.datos : JSON.stringify(b.datos || {})).slice(0, 400000); // tope ~400 KB
    if (b.id) { const r = q1("select id, datos from ch_trabajos where id=? and usuario_id=? and tool<>'planificador_borrado'", +b.id, u.id); if (!r) throw 404;
      // Al re-guardar un documento del Planificador no se pierde su lugar en la cadena.
      const plan = planDe(r.datos);
      const nuevo = plan && !planDe(datos) ? JSON.stringify({ _pt: 1, md: datos, plan }) : datos;
      run("update ch_trabajos set titulo=?, datos=?, actualizado=datetime('now') where id=?", titulo, nuevo, r.id); return { id: r.id }; }
    const id = run("insert into ch_trabajos(usuario_id, colegio_id, tool, titulo, datos, actualizado) values(?,?,?,?,?,datetime('now'))", u.id, u.colegio_id, tool, titulo, datos).lastInsertRowid;
    return { id };
  };

  // Estas rutas funcionan aunque la membresía haya vencido (son preferencias personales, no editan datos del colegio).
  const SINPLAN = ['POST /api/centro/favorito', 'POST /api/centro/abrir', 'POST /api/centro/trabajo'];
  return { API, SINPLAN };
}
module.exports = { crear };
