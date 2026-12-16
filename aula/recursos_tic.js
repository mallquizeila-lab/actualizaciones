// 🎮 Recursos interactivos: el docente pega enlaces de Genially, Wordwall, LearningApps, YouTube, etc.
// y ProfeTok los muestra seguros a sus alumnos/familias dentro de un iframe aislado (lista blanca de dominios).
// No hay API de autoría gratis en esas plataformas: solo se INCRUSTA lo que el docente ya creó allá. Costo S/ 0.
// Privacidad: el iframe es un sitio de tercero aislado; nuestra sesión/token NUNCA viaja al iframe.
function crear({ db, q, q1, run, limpio, aulaDe, alumnosVisibles }) {
  db.exec(`create table if not exists recursos_interactivos (
    id integer primary key,
    aula_id integer,
    curso_id integer,
    autor_id integer,
    titulo text,
    proveedor text,
    url text,
    embed text,
    descripcion text,
    creado text default (datetime('now'))
  );
  create table if not exists recurso_visto (recurso_id integer, alumno_id integer, fecha text, primary key(recurso_id, alumno_id));
  create index if not exists rec_aula on recursos_interactivos(aula_id);`);

  const GESTIONA = u => ['docente', 'director', 'dueno'].includes(u.rol); // la secretaria no gestiona contenido pedagógico
  const ES_STAFF = u => ['docente', 'director', 'secretaria', 'dueno'].includes(u.rol);
  // ¿Este usuario puede VER los recursos de esta aula?
  const veAula = (u, aid) => {
    if (ES_STAFF(u)) return !!aulaDe(u, +aid);
    const s = alumnosVisibles(u); if (s === null) return true; if (!s.size) return false;
    const ids = [...s]; return !!q1(`select 1 from alumnos where aula_id=? and id in (${ids.map(() => '?').join(',')})`, +aid, ...ids);
  };

  // Coincidencia ESTRICTA de host: el dominio exacto o un subdominio suyo (nunca «evilwordwall.net»).
  const esHost = (host, dom) => host === dom || host.endsWith('.' + dom);
  // Detecta el proveedor por el host y deriva una URL de EMBED oficial (o null si no es incrustable).
  function analizar(crudo) {
    let u; try { u = new URL(String(crudo || '').trim()); } catch (e) { throw 'Pega un enlace válido (debe empezar con https://)'; }
    if (u.protocol !== 'https:') throw 'El enlace debe ser https://';
    const host = u.hostname.toLowerCase(), p = u.pathname;
    // YouTube
    if (esHost(host, 'youtube.com') || host === 'youtu.be' || esHost(host, 'youtu.be')) {
      let id = '';
      if (host === 'youtu.be' || esHost(host, 'youtu.be')) id = p.slice(1);
      else if (p === '/watch') id = u.searchParams.get('v') || '';
      else { const m = /^\/(embed|shorts|live)\/([\w-]{6,20})/.exec(p); if (m) id = m[2]; }
      id = (id || '').replace(/[^\w-]/g, '').slice(0, 20);
      if (!id) throw 'No reconocí el video de YouTube. Copia el enlace completo.';
      return { proveedor: 'youtube', embed: 'https://www.youtube.com/embed/' + id, url: 'https://www.youtube.com/watch?v=' + id };
    }
    // Genially (view.genially.com / view.genial.ly) — la URL de vista ya es incrustable
    if (esHost(host, 'genially.com') || esHost(host, 'genial.ly')) {
      if (!/^\/[\w-]{6,}/.test(p)) throw 'Copia el enlace de «Compartir» de Genially (empieza con view.genially.com).';
      const embed = 'https://view.genially.com' + p; return { proveedor: 'genially', embed, url: crudo };
    }
    // Wordwall: /resource/<id>/... → /embed/<id>/...  (si ya es /embed o /play, se respeta)
    if (esHost(host, 'wordwall.net')) {
      const m = /^\/(resource|embed|play)\/(\d+)(\/[\w-]*)?/.exec(p);
      if (!m) throw 'Copia el enlace de tu actividad de Wordwall (wordwall.net/resource/...).';
      const embed = `https://wordwall.net/embed/${m[2]}${m[3] || ''}`; return { proveedor: 'wordwall', embed, url: crudo };
    }
    // LearningApps: las URLs de vista/watch son incrustables
    if (esHost(host, 'learningapps.org')) {
      if (/^\/(view|watch)/.test(p) || /^\/\d+/.test(p)) return { proveedor: 'learningapps', embed: crudo, url: crudo };
      throw 'Copia el enlace de la app de LearningApps (learningapps.org/view... o /watch...).';
    }
    // Liveworksheets (es./www. subdominios) y Educaplay: incrustables tal cual
    if (esHost(host, 'liveworksheets.com')) return { proveedor: 'liveworksheets', embed: crudo, url: crudo };
    if (esHost(host, 'educaplay.com')) return { proveedor: 'educaplay', embed: crudo, url: crudo };
    // TikTok: /@usuario/video/<id> (o /embed/<id>) → reproductor oficial /embed/v2/<id>. Los enlaces cortos (vm./vt.) no traen el id.
    if (esHost(host, 'tiktok.com')) {
      const m = /\/video\/(\d{6,25})/.exec(p) || /^\/embed(?:\/v2)?\/(\d{6,25})/.exec(p);
      if (!m) throw 'Copia el enlace completo del video de TikTok (debe tener .../video/NÚMERO). Los enlaces cortos de vm.tiktok.com no sirven aquí.';
      return { proveedor: 'tiktok', embed: 'https://www.tiktok.com/embed/v2/' + m[1], url: crudo };
    }
    // Cualquier otro https: se guarda como ENLACE (se abre en pestaña nueva, nunca en iframe).
    return { proveedor: 'enlace', embed: null, url: crudo };
  }

  const salida = (r, visto) => ({ id: r.id, aula_id: r.aula_id, curso_id: r.curso_id, titulo: r.titulo, proveedor: r.proveedor, url: r.url, embed: r.embed, descripcion: r.descripcion, creado: r.creado, ...(visto !== undefined ? { visto } : {}) });

  const API = {};

  // Lista de recursos de un aula (staff y familias/alumnos que pertenecen a esa aula)
  API['GET /api/recursos'] = async ({ u, url }) => {
    const aid = +url.searchParams.get('aula'); if (!veAula(u, aid)) throw 403;
    const curso = url.searchParams.get('curso');
    const rows = curso
      ? q('select * from recursos_interactivos where aula_id=? and curso_id=? order by id desc', aid, +curso)
      : q('select * from recursos_interactivos where aula_id=? order by id desc', aid);
    const nAlum = q1('select count(*) n from alumnos where aula_id=?', aid)?.n || 0;
    return {
      gestiona: GESTIONA(u),
      recursos: rows.map(r => salida(r, GESTIONA(u) ? { n: q1('select count(*) n from recurso_visto where recurso_id=?', r.id).n, total: nAlum } : undefined))
    };
  };

  // Agregar o editar un recurso (docente/director/dueño del aula)
  API['POST /api/recurso'] = async ({ u, b }) => {
    if (!GESTIONA(u)) throw 403; const a = aulaDe(u, b.aula_id); if (!a) throw 403;
    if (b.curso_id && !q1('select 1 from cursos where id=? and aula_id=?', +b.curso_id, a.id)) throw 'Elige un curso del aula';
    const titulo = limpio(b.titulo, 100); if (titulo.length < 2) throw 'Ponle un título al recurso';
    const info = analizar(b.url); const descripcion = limpio(b.descripcion, 300);
    if (b.id) {
      const r = q1('select * from recursos_interactivos where id=?', +b.id); if (!r || !aulaDe(u, r.aula_id)) throw 404;
      run('update recursos_interactivos set curso_id=?, titulo=?, proveedor=?, url=?, embed=?, descripcion=? where id=?', b.curso_id ? +b.curso_id : null, titulo, info.proveedor, info.url, info.embed, descripcion, r.id);
      return { id: r.id };
    }
    if (q1('select count(*) n from recursos_interactivos where aula_id=?', a.id).n >= 300) throw 'Este aula llegó al máximo de recursos.';
    const id = run('insert into recursos_interactivos(aula_id, curso_id, autor_id, titulo, proveedor, url, embed, descripcion) values(?,?,?,?,?,?,?,?)', a.id, b.curso_id ? +b.curso_id : null, u.id, titulo, info.proveedor, info.url, info.embed, descripcion).lastInsertRowid;
    return { id, proveedor: info.proveedor, embebible: !!info.embed };
  };

  API['POST /api/recurso-borrar'] = async ({ u, b }) => {
    if (!GESTIONA(u)) throw 403; const r = q1('select * from recursos_interactivos where id=?', +b.id); if (!r || !aulaDe(u, r.aula_id)) throw 404;
    run('delete from recurso_visto where recurso_id=?', r.id); run('delete from recursos_interactivos where id=?', r.id); return { ok: 1 };
  };

  // El alumno/familia marca que abrió el recurso (para que el docente vea el avance)
  API['POST /api/recurso-visto'] = async ({ u, b }) => {
    const r = q1('select * from recursos_interactivos where id=?', +b.id); if (!r || !veAula(u, r.aula_id)) throw 404;
    const s = alumnosVisibles(u); const ids = s === null ? [] : [...s];
    // marca para los alumnos visibles del usuario que pertenecen al aula del recurso (normalmente 1)
    const als = ids.length ? q(`select id from alumnos where aula_id=? and id in (${ids.map(() => '?').join(',')})`, r.aula_id, ...ids).map(x => x.id) : [];
    const t = new Date().toISOString();
    for (const aid of als) run('insert into recurso_visto(recurso_id, alumno_id, fecha) values(?,?,?) on conflict(recurso_id, alumno_id) do update set fecha=excluded.fecha', r.id, aid, t);
    return { ok: 1 };
  };

  return { API };
}
module.exports = { crear };
