// 🎮 Recursos interactivos: el docente pega enlaces de Genially, Wordwall, LearningApps, YouTube, etc.
// y ProfeTok los muestra seguros a sus alumnos/familias dentro de un iframe aislado (lista blanca de dominios).
// No hay API de autoría gratis en esas plataformas: solo se INCRUSTA lo que el docente ya creó allá. Costo S/ 0.
// Privacidad: el iframe es un sitio de tercero aislado; nuestra sesión/token NUNCA viaja al iframe.
function crear({ db, q, q1, run, limpio, aulaDe, alumnosVisibles, guardarImagen, borrarArchivo }) {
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
  // 🎬 Fase 2 (Aula de Refuerzo): el mismo recurso puede ser una «grabación» (clase en video) con unidad/tema/duración.
  for (const sql of [
    "alter table recursos_interactivos add column tipo text default 'recurso'", // 'recurso' | 'grabacion'
    "alter table recursos_interactivos add column unidad text",
    "alter table recursos_interactivos add column tema text",
    "alter table recursos_interactivos add column duracion integer default 0", // segundos (opcional)
    "alter table recurso_visto add column pos integer default 0",      // última posición (segundos)
    "alter table recurso_visto add column dur integer default 0",      // duración conocida (segundos)
    "alter table recurso_visto add column completo integer default 0", // 1 cuando llegó a ~90%
    "alter table recurso_visto add column iniciado text",              // cuándo lo abrió por primera vez
    "alter table recurso_visto add column actualizado text",
    "alter table recursos_interactivos add column miniatura text",     // miniatura propia (archivo privado); si falta, se usa la de YouTube
    "alter table recursos_interactivos add column fichas text",        // JSON: fichas/material complementario [{titulo,url,proveedor,embed}]
  ]) { try { db.exec(sql); } catch (e) {} }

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

  // 📎 Fichas / material complementario de una clase: enlaces del docente (PDF, Genially, Wordwall…) validados con el
  // mismo analizador de dominios. Se guardan como JSON en la clase; no son privacidad absoluta (links externos).
  const MAX_FICHAS = 8;
  const parseFichas = raw => { try { const a = JSON.parse(raw || '[]'); return Array.isArray(a) ? a.slice(0, MAX_FICHAS).map(f => ({ titulo: String(f.titulo || ''), url: String(f.url || ''), proveedor: f.proveedor || 'enlace', embed: f.embed || null })).filter(f => f.url) : []; } catch (e) { return []; } };
  const armarFichas = input => {
    if (!Array.isArray(input)) return null; // null = no tocar las fichas existentes
    const out = [];
    for (const f of input.slice(0, MAX_FICHAS)) {
      const crudo = f && f.url; if (!crudo) continue;
      let info; try { info = analizar(crudo); } catch (e) { throw 'Una ficha tiene un enlace inválido: ' + (e && e.message ? e.message : e); }
      out.push({ titulo: limpio(f.titulo, 100) || info.proveedor, url: info.url, proveedor: info.proveedor, embed: info.embed });
    }
    return JSON.stringify(out);
  };

  const salida = (r, extra) => ({ id: r.id, aula_id: r.aula_id, curso_id: r.curso_id, titulo: r.titulo, proveedor: r.proveedor, url: r.url, embed: r.embed, descripcion: r.descripcion, creado: r.creado, tipo: r.tipo || 'recurso', unidad: r.unidad || '', tema: r.tema || '', duracion: r.duracion || 0, docente: r.docente || '', miniatura: r.miniatura ? 1 : 0, fichas: parseFichas(r.fichas), ...(extra || {}) });

  // Estado de avance de UN video para un alumno (sin mezclar: iniciado → visto → completado).
  const estadoDe = (pos, dur, completo) => {
    if (completo || (dur > 0 && pos / dur >= 0.9)) return 'completo';
    if (dur > 0 && pos / dur >= 0.25) return 'visto';
    return 'iniciado';
  };

  const API = {};

  // Lista de recursos de un aula (staff y familias/alumnos que pertenecen a esa aula).
  // ?curso= filtra por curso · ?tipo=grabacion|recurso · ?alumno= adjunta el avance de ESE hijo (validado).
  API['GET /api/recursos'] = async ({ u, url }) => {
    const aid = +url.searchParams.get('aula'); if (!veAula(u, aid)) throw 403;
    const curso = url.searchParams.get('curso'), tipo = url.searchParams.get('tipo');
    const cond = ['r.aula_id=?'], args = [aid];
    if (curso) { cond.push('r.curso_id=?'); args.push(+curso); }
    if (tipo === 'grabacion' || tipo === 'recurso') { cond.push('r.tipo=?'); args.push(tipo); }
    const rows = q(`select r.*, us.nombre docente from recursos_interactivos r left join usuarios us on us.id=r.autor_id where ${cond.join(' and ')} order by r.id desc`, ...args);
    const nAlum = q1('select count(*) n from alumnos where aula_id=?', aid)?.n || 0;
    // ¿para qué hijo adjuntamos el avance? Solo si el usuario puede verlo y pertenece a esta aula.
    let alId = +url.searchParams.get('alumno') || 0;
    if (alId) { const okAl = q1('select 1 from alumnos where id=? and aula_id=?', alId, aid); if (!okAl || !(alumnosVisibles(u) === null || (alumnosVisibles(u) || new Set()).has(alId))) alId = 0; }
    const prog = id => { if (!alId) return undefined; const v = q1('select pos, dur, completo from recurso_visto where recurso_id=? and alumno_id=?', id, alId); if (!v) return { estado: null, pos: 0, dur: 0 }; return { estado: estadoDe(v.pos || 0, v.dur || 0, v.completo), pos: v.pos || 0, dur: v.dur || 0 }; };
    return {
      gestiona: GESTIONA(u),
      recursos: rows.map(r => salida(r, {
        ...(GESTIONA(u) ? { visto: { n: q1('select count(*) n from recurso_visto where recurso_id=?', r.id).n, total: nAlum } } : {}),
        ...(alId ? { progreso: prog(r.id) } : {}),
      })),
    };
  };

  // Agregar o editar un recurso (docente/director/dueño del aula)
  API['POST /api/recurso'] = async ({ u, b }) => {
    if (!GESTIONA(u)) throw 403; const a = aulaDe(u, b.aula_id); if (!a) throw 403;
    if (b.curso_id && !q1('select 1 from cursos where id=? and aula_id=?', +b.curso_id, a.id)) throw 'Elige un curso del aula';
    const titulo = limpio(b.titulo, 100); if (titulo.length < 2) throw 'Ponle un título al recurso';
    const info = analizar(b.url); const descripcion = limpio(b.descripcion, 300);
    const tipo = b.tipo === 'grabacion' ? 'grabacion' : 'recurso';
    const unidad = limpio(b.unidad, 80), tema = limpio(b.tema, 120);
    const duracion = Math.max(0, Math.min(36000, Math.round(+b.duracion || 0))); // segundos (0 = desconocida)
    if (tipo === 'grabacion' && !info.embed) throw 'La clase grabada debe ser un video que se pueda reproducir dentro de ProfeTok (YouTube, etc.).';
    // 🖼️ Miniatura propia (opcional): se reutiliza el almacén privado de imágenes. Si no hay, el reproductor usa la de YouTube.
    let miniNueva; // undefined = no subió ninguna
    if (b.miniatura && guardarImagen) { try { miniNueva = guardarImagen(b.miniatura); } catch (e) { throw 'Miniatura: ' + (e && e.message ? e.message : e); } }
    const fichasJson = armarFichas(b.fichas); // null = no tocar; valida cada enlace
    if (b.id) {
      const r = q1('select * from recursos_interactivos where id=?', +b.id); if (!r || !aulaDe(u, r.aula_id)) throw 404;
      let mini = r.miniatura;
      if (miniNueva) { if (borrarArchivo) borrarArchivo(r.miniatura); mini = miniNueva; }
      else if (b.quitarMiniatura) { if (borrarArchivo) borrarArchivo(r.miniatura); mini = null; }
      const fichasFinal = fichasJson != null ? fichasJson : r.fichas;
      run('update recursos_interactivos set curso_id=?, titulo=?, proveedor=?, url=?, embed=?, descripcion=?, tipo=?, unidad=?, tema=?, duracion=?, miniatura=?, fichas=? where id=?', b.curso_id ? +b.curso_id : null, titulo, info.proveedor, info.url, info.embed, descripcion, tipo, unidad, tema, duracion, mini, fichasFinal, r.id);
      return { id: r.id };
    }
    if (q1('select count(*) n from recursos_interactivos where aula_id=?', a.id).n >= 300) throw 'Este aula llegó al máximo de recursos.';
    const id = run('insert into recursos_interactivos(aula_id, curso_id, autor_id, titulo, proveedor, url, embed, descripcion, tipo, unidad, tema, duracion, miniatura, fichas) values(?,?,?,?,?,?,?,?,?,?,?,?,?,?)', a.id, b.curso_id ? +b.curso_id : null, u.id, titulo, info.proveedor, info.url, info.embed, descripcion, tipo, unidad, tema, duracion, miniNueva || null, fichasJson || '[]').lastInsertRowid;
    return { id, proveedor: info.proveedor, embebible: !!info.embed };
  };

  API['POST /api/recurso-borrar'] = async ({ u, b }) => {
    if (!GESTIONA(u)) throw 403; const r = q1('select * from recursos_interactivos where id=?', +b.id); if (!r || !aulaDe(u, r.aula_id)) throw 404;
    if (borrarArchivo) borrarArchivo(r.miniatura); // libera la miniatura propia si tenía
    run('delete from recurso_visto where recurso_id=?', r.id); run('delete from recursos_interactivos where id=?', r.id); return { ok: 1 };
  };

  // El alumno/familia marca que abrió el recurso (para que el docente vea el avance)
  API['POST /api/recurso-visto'] = async ({ u, b }) => {
    const r = q1('select * from recursos_interactivos where id=?', +b.id); if (!r || !veAula(u, r.aula_id)) throw 404;
    const s = alumnosVisibles(u); const ids = s === null ? [] : [...s];
    // marca para los alumnos visibles del usuario que pertenecen al aula del recurso (normalmente 1)
    const als = ids.length ? q(`select id from alumnos where aula_id=? and id in (${ids.map(() => '?').join(',')})`, r.aula_id, ...ids).map(x => x.id) : [];
    const t = new Date().toISOString();
    for (const aid of als) run("insert into recurso_visto(recurso_id, alumno_id, fecha, iniciado) values(?,?,?,?) on conflict(recurso_id, alumno_id) do update set fecha=excluded.fecha, iniciado=coalesce(recurso_visto.iniciado, excluded.iniciado)", r.id, aid, t, t);
    return { ok: 1 };
  };

  // 🎬 Guarda el avance de reproducción de UN hijo en una clase grabada (continuar donde quedó + iniciado/visto/completado).
  API['POST /api/recurso-progreso'] = async ({ u, b }) => {
    const r = q1('select * from recursos_interactivos where id=?', +b.id); if (!r || !veAula(u, r.aula_id)) throw 404;
    const aid = +b.alumno; // SIEMPRE el hijo indicado, validado contra lo que el usuario puede ver y contra el aula del recurso
    const vis = alumnosVisibles(u); const puede = vis === null || (vis && vis.has(aid));
    if (!aid || !puede || !q1('select 1 from alumnos where id=? and aula_id=?', aid, r.aula_id)) throw 403;
    const dur = Math.max(0, Math.min(36000, Math.round(+b.dur || 0)));
    const pos = Math.max(0, Math.min(dur || 36000, Math.round(+b.pos || 0)));
    const completo = (dur > 0 && pos / dur >= 0.9) ? 1 : 0;
    const t = new Date().toISOString();
    run("insert into recurso_visto(recurso_id, alumno_id, fecha, pos, dur, completo, iniciado, actualizado) values(?,?,?,?,?,?,?,?) on conflict(recurso_id, alumno_id) do update set fecha=excluded.fecha, pos=excluded.pos, dur=max(recurso_visto.dur, excluded.dur), completo=max(recurso_visto.completo, excluded.completo), iniciado=coalesce(recurso_visto.iniciado, excluded.iniciado), actualizado=excluded.actualizado", r.id, aid, t, pos, dur, completo, t, t);
    return { ok: 1, estado: estadoDe(pos, dur, completo), pos, completo };
  };

  return { API, estadoDe, veAula };
}
module.exports = { crear };
