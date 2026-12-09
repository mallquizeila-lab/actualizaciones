// 🎤 Notas de voz a los apoderados: la docente graba un mensaje corto, lo transcribe EN SU DISPOSITIVO (Web Speech, gratis),
// lo revisa y lo envía. La familia lo escucha en ProfeTok junto con el texto. Opcional: una traducción (también del dispositivo).
// Costo S/ 0: el audio se guarda en el VPS y la transcripción/traducción las hace el navegador; el servidor no llama a ninguna IA.
// Privacidad (Ley 29733): el audio es privado del aula; solo la familia de ESE alumno lo escucha. Se puede borrar.
const fs = require('fs'), path = require('path'), crypto = require('crypto');
function crear({ db, q, q1, run, limpio, aulaDe, veAlumno, avisar = () => {}, ARCH }) {
  db.exec(`create table if not exists notas_voz (
    id integer primary key,
    alumno_id integer,
    autor_id integer,
    audio text,
    duracion integer,
    transcripcion text,
    idioma text default 'es-PE',
    traduccion text,
    idioma_traduccion text,
    publicado integer default 0,
    publicado_en text,
    creado text default (datetime('now'))
  );
  create index if not exists voz_al on notas_voz(alumno_id);`);

  const EXT = { webm: 'webm', ogg: 'ogg', mp4: 'm4a', mpeg: 'mp3', mp3: 'mp3' };
  const CT = { webm: 'audio/webm', ogg: 'audio/ogg', m4a: 'audio/mp4', mp3: 'audio/mpeg' };
  const puede = u => ['docente', 'director', 'dueno'].includes(u.rol);
  const aulaDeAlumno = aid => q1('select aula_id from alumnos where id=?', +aid)?.aula_id;

  function guardarAudio(dataUrl) {
    const m = /^data:audio\/(webm|ogg|mp4|mpeg|mp3)(;codecs=[\w.;=-]+)?;base64,([A-Za-z0-9+/=]+)$/.exec(String(dataUrl || ''));
    if (!m) throw 'Audio no válido';
    const buf = Buffer.from(m[3], 'base64'); if (!buf.length) throw 'El audio está vacío';
    if (buf.length > 4e6) throw 'El audio pesa demasiado. Graba un mensaje más corto (máx ~90 segundos).';
    const id = crypto.randomBytes(12).toString('hex') + '.' + EXT[m[1]];
    fs.writeFileSync(path.join(ARCH, id), buf); return id;
  }
  const borrar = id => { if (id && /^[a-f0-9]{24}\.(webm|ogg|m4a|mp3)$/.test(id)) fs.rmSync(path.join(ARCH, id), { force: true }); };

  // ruta del audio privado: staff del aula, o la familia del alumno si ya está publicado
  function audioRuta(u, id) {
    const r = q1('select * from notas_voz where id=?', +id); if (!r) return null;
    if (['padre', 'alumno'].includes(u.rol)) { if (!r.publicado || !veAlumno(u, r.alumno_id)) return null; }
    else { if (!puede(u) && u.rol !== 'secretaria') return null; if (!aulaDe(u, aulaDeAlumno(r.alumno_id))) return null; }
    const f = r.audio && path.join(ARCH, r.audio); return f && fs.existsSync(f) ? f : null;
  }
  const ctDe = f => CT[path.extname(f).slice(1)] || 'audio/mpeg';

  const API = {};

  // Crear y (por defecto) publicar una nota de voz
  API['POST /api/nota-voz'] = async ({ u, b }) => {
    const aid = +b.alumno_id; if (!puede(u) || !veAlumno(u, aid)) throw 403;
    if (!aulaDe(u, aulaDeAlumno(aid))) throw 403;
    const audio = guardarAudio(b.audio);
    const dur = Math.max(0, Math.min(600, +b.duracion || 0));
    const transcripcion = limpio(b.transcripcion, 4000), idioma = limpio(b.idioma, 12) || 'es-PE';
    const traduccion = limpio(b.traduccion, 4000), idiomaT = limpio(b.idioma_traduccion, 20);
    try {
      const pub = b.publicar !== false;
      const id = run('insert into notas_voz(alumno_id, autor_id, audio, duracion, transcripcion, idioma, traduccion, idioma_traduccion, publicado, publicado_en) values(?,?,?,?,?,?,?,?,?,?)',
        aid, u.id, audio, dur, transcripcion, idioma, traduccion, idiomaT, pub ? 1 : 0, pub ? new Date().toISOString() : null).lastInsertRowid;
      if (pub) avisar('voz', aid, {}, 'voz|' + id);
      return { id, publicado: pub };
    } catch (e) { borrar(audio); throw e; }
  };

  API['POST /api/nota-voz/publicar'] = async ({ u, b }) => {
    const r = q1('select * from notas_voz where id=?', +b.id); if (!r) throw 404; if (!puede(u) || !aulaDe(u, aulaDeAlumno(r.alumno_id))) throw 403;
    if (!r.publicado) { run("update notas_voz set publicado=1, publicado_en=datetime('now') where id=?", r.id); avisar('voz', r.alumno_id, {}, 'voz|' + r.id); }
    return { ok: 1 };
  };

  API['POST /api/nota-voz-borrar'] = async ({ u, b }) => {
    const r = q1('select * from notas_voz where id=?', +b.id); if (!r) throw 404; if (!puede(u) || !aulaDe(u, aulaDeAlumno(r.alumno_id))) throw 403;
    borrar(r.audio); run('delete from notas_voz where id=?', r.id); return { ok: 1 };
  };

  // Lista para la ficha: staff ve todas (y el estado); la familia solo las publicadas
  API['GET /api/notas-voz-alumno'] = async ({ u, url }) => {
    const aid = +url.searchParams.get('id'); if (!veAlumno(u, aid)) throw 403;
    const staff = !['padre', 'alumno'].includes(u.rol);
    const rows = q('select v.*, x.nombre autor from notas_voz v left join usuarios x on x.id=v.autor_id where v.alumno_id=? ' + (staff ? '' : 'and v.publicado=1 ') + 'order by v.id desc limit 60', aid);
    return {
      gestiona: puede(u),
      notas: rows.map(r => ({ id: r.id, duracion: r.duracion, transcripcion: r.transcripcion, idioma: r.idioma, traduccion: r.traduccion, idioma_traduccion: r.idioma_traduccion, publicado: !!r.publicado, fecha: r.publicado_en || r.creado, autor: r.autor || '' }))
    };
  };

  return { API, audioRuta, ctDe };
}
module.exports = { crear };
