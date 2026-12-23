// 📌 Recados del equipo: mensajería interna del staff (secretaria ↔ docentes ↔ dirección) de un mismo colegio/instituto.
// Combina tres cosas: recado a TODO el equipo (tablón), recado DIRIGIDO a una persona, y RESPUESTAS de ida y vuelta (hilo).
// Con aviso al celular (push), marca de leído y «✅ Hecho» para los encargos. Todo gratis, sin IA. Nada sale a terceros.
function crear({ db, q, q1, run, limpio, esStaff, pushUsuario = () => Promise.resolve() }) {
  db.exec(`create table if not exists recados (
    id integer primary key,
    colegio_id integer,
    hilo integer,              -- id del recado raíz (agrupa la conversación); = id si es raíz
    de_id integer,
    para_id integer,           -- destinatario; NULL = para todo el equipo
    texto text,
    hecho integer default 0,   -- en la raíz: encargo marcado como hecho
    hecho_por integer,
    hecho_ts text,
    creado text default (datetime('now'))
  );
  create index if not exists rec_col on recados(colegio_id);
  create index if not exists rec_hilo on recados(hilo);
  create table if not exists recado_leido (recado_id integer, usuario_id integer, visto text default (datetime('now')), primary key(recado_id, usuario_id));`);

  const puede = u => esStaff(u) && !!u.colegio_id && u.rol !== 'dueno'; // miembros de un equipo (no el dueño de la plataforma)
  const nom = id => q1('select nombre from usuarios where id=?', id)?.nombre || 'Alguien';
  const equipoDe = (u) => q("select id, nombre, rol from usuarios where colegio_id=? and activo=1 and rol in ('docente','director','secretaria') and id<>? order by rol, nombre", u.colegio_id, u.id);
  const miembros = (colegioId) => q("select id from usuarios where colegio_id=? and activo=1 and rol in ('docente','director','secretaria')", colegioId).map(r => r.id);
  const raiz = (hiloId) => q1('select * from recados where id=?', +hiloId);
  // ¿puede u ver este hilo? (mismo colegio, y es del equipo o es parte de la conversación dirigida)
  const veHilo = (u, r) => r && r.colegio_id === u.colegio_id && (r.para_id == null || r.de_id === u.id || r.para_id === u.id);

  const API = {};

  // 📥 Bandeja: equipo para elegir, hilos visibles con sus mensajes, y total sin leer
  API['GET /api/recados'] = async ({ u }) => {
    if (!puede(u)) throw 403;
    const raices = q('select * from recados where colegio_id=? and hilo=id order by id desc', u.colegio_id).filter(r => veHilo(u, r));
    const hilos = raices.map(r => {
      const msgs = q('select * from recados where hilo=? order by id', r.id);
      const mensajes = msgs.map(m => ({ id: m.id, de_id: m.de_id, de: nom(m.de_id), mio: m.de_id === u.id, texto: m.texto, creado: m.creado }));
      const noLeidos = msgs.filter(m => m.de_id !== u.id && !q1('select 1 from recado_leido where recado_id=? and usuario_id=?', m.id, u.id)).length;
      const ultimo = msgs[msgs.length - 1];
      return {
        id: r.id, esEquipo: r.para_id == null,
        para_id: r.para_id, para: r.para_id == null ? 'Todo el equipo' : nom(r.para_id),
        de: nom(r.de_id), de_id: r.de_id,
        titulo: r.para_id == null ? '📣 Todo el equipo' : (r.de_id === u.id ? 'Para ' + nom(r.para_id) : 'De ' + nom(r.de_id)),
        hecho: !!r.hecho, hecho_por: r.hecho ? nom(r.hecho_por) : '', hecho_ts: r.hecho_ts || '',
        dirigido: r.para_id != null, noLeidos, ultimo: ultimo?.texto || '', cuando: ultimo?.creado || r.creado, mensajes
      };
    }).sort((a, b) => String(b.cuando).localeCompare(String(a.cuando)));
    const pendientes = hilos.reduce((s, h) => s + h.noLeidos, 0);
    return { equipo: equipoDe(u), hilos, pendientes };
  };

  // ✉️ Enviar: nuevo recado (a una persona o a todo el equipo) o respuesta a un hilo
  API['POST /api/recado'] = async ({ u, b }) => {
    if (!puede(u)) throw 403;
    const texto = String(b.texto || '').replace(/[<>]/g, '').trim().slice(0, 2000);
    if (texto.length < 1) throw 'Escribe el recado';
    let hiloId = null, paraId = null, destinatarios = [];
    if (b.hilo) { // respuesta
      const r = raiz(b.hilo); if (!veHilo(u, r)) throw 403;
      hiloId = r.id; paraId = r.para_id;
      destinatarios = r.para_id == null ? miembros(u.colegio_id).filter(id => id !== u.id) : [r.de_id, r.para_id].filter(id => id && id !== u.id);
    } else { // nuevo
      if (b.para_id && b.para_id !== 'equipo') { // dirigido a una persona del equipo
        const d = q1("select id from usuarios where id=? and colegio_id=? and activo=1 and rol in ('docente','director','secretaria')", +b.para_id, u.colegio_id);
        if (!d) throw 'Esa persona no está en tu equipo'; paraId = d.id; destinatarios = [d.id];
      } else { // tablón: para todo el equipo
        paraId = null; destinatarios = miembros(u.colegio_id).filter(id => id !== u.id);
      }
    }
    const id = run('insert into recados(colegio_id, hilo, de_id, para_id, texto) values(?,?,?,?,?)', u.colegio_id, hiloId || 0, u.id, paraId, texto).lastInsertRowid;
    if (!hiloId) run('update recados set hilo=? where id=?', id, id); // raíz: hilo = su propio id
    // el autor ya lo "leyó"; avisa a los demás destinatarios
    run('insert or ignore into recado_leido(recado_id, usuario_id) values(?,?)', id, u.id);
    const titulo = paraId == null ? `📌 Recado al equipo de ${u.nombre}` : `📌 Recado de ${u.nombre}`;
    for (const d of [...new Set(destinatarios)]) pushUsuario(d, { title: titulo, body: texto.slice(0, 120), url: '/#/recados', icon: '/icono-192.png' }).catch(() => {});
    return { id, hilo: hiloId || id };
  };

  // 👀 Marcar un hilo como leído (todos sus mensajes)
  API['POST /api/recado-visto'] = async ({ u, b }) => {
    if (!puede(u)) throw 403; const r = raiz(b.hilo); if (!veHilo(u, r)) throw 403;
    for (const m of q('select id from recados where hilo=?', r.id)) run('insert or ignore into recado_leido(recado_id, usuario_id) values(?,?)', m.id, u.id);
    return { ok: 1 };
  };

  // ✅ Marcar/desmarcar el encargo como hecho (hilos dirigidos)
  API['POST /api/recado-hecho'] = async ({ u, b }) => {
    if (!puede(u)) throw 403; const r = raiz(b.hilo); if (!veHilo(u, r)) throw 403;
    const hecho = b.hecho === false ? 0 : 1;
    run('update recados set hecho=?, hecho_por=?, hecho_ts=? where id=?', hecho, hecho ? u.id : null, hecho ? new Date().toISOString() : null, r.id);
    return { hecho: !!hecho };
  };

  // 🗑 Borrar un mensaje propio (si es la raíz, borra todo el hilo)
  API['POST /api/recado-borrar'] = async ({ u, b }) => {
    if (!puede(u)) throw 403; const m = q1('select * from recados where id=?', +b.id); if (!m) throw 404;
    if (m.de_id !== u.id) throw 403; // solo el autor borra lo suyo
    if (m.hilo === m.id) { const ids = q('select id from recados where hilo=?', m.id).map(x => x.id); for (const i of ids) run('delete from recado_leido where recado_id=?', i); run('delete from recados where hilo=?', m.id); }
    else { run('delete from recado_leido where recado_id=?', m.id); run('delete from recados where id=?', m.id); }
    return { ok: 1 };
  };

  // 🔔 Aviso automático del sistema: otro módulo (matrícula, horario…) crea un recado DIRIGIDO a un miembro del equipo.
  // Devuelve el id del recado, o null si no corresponde (sin destinatario, o el destinatario es el propio autor).
  const avisar = (colegioId, deId, paraId, texto) => {
    if (!colegioId || !paraId || paraId === deId) return null;
    const t = String(texto || '').replace(/[<>]/g, '').trim().slice(0, 2000); if (!t) return null;
    const id = run('insert into recados(colegio_id, hilo, de_id, para_id, texto) values(?,?,?,?,?)', colegioId, 0, deId || 0, paraId, t).lastInsertRowid;
    run('update recados set hilo=? where id=?', id, id);
    if (deId) run('insert or ignore into recado_leido(recado_id, usuario_id) values(?,?)', id, deId);
    pushUsuario(paraId, { title: '📌 Aviso del equipo', body: t.slice(0, 120), url: '/#/recados', icon: '/icono-192.png' }).catch(() => {});
    return id;
  };

  // contador para la insignia del menú: mensajes de otros, en hilos que veo, que no he leído
  const pendientesDe = (u) => {
    if (!puede(u)) return 0;
    let n = 0;
    for (const m of q('select id, hilo from recados where colegio_id=? and de_id<>?', u.colegio_id, u.id))
      if (veHilo(u, raiz(m.hilo)) && !q1('select 1 from recado_leido where recado_id=? and usuario_id=?', m.id, u.id)) n++;
    return n;
  };

  return { API, pendientesDe, avisar };
}
module.exports = { crear };
