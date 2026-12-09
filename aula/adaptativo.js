// 🧠 Motor de práctica adaptativa POR REGLAS (plano 05 §1). Gratis, explicable, sin ML ni IA.
// Banco de ítems por curso/tema con dificultad 1–5. Cada alumno tiene un "dominio" 0–100 por tema que
// sube con aciertos y baja con errores (modelo tipo Elo: pura aritmética). El siguiente ejercicio es el
// que reta sin frustrar, en el tema más flojo. El docente ve POR QUÉ se eligió cada ejercicio (Ley 29733:
// decisiones automatizadas explicables). Todo corre en el VPS: costo S/ 0.
function crear({ db, q, q1, run, limpio, aulaDe, veAlumno, esStaff, alumnosVisibles }) {
  db.exec(`create table if not exists items (
    id integer primary key, curso_id integer, tema text, dificultad integer default 3,
    enunciado text, opciones text, correcta integer default 0, creado text default (datetime('now'))
  );
  create index if not exists items_curso on items(curso_id);
  create table if not exists dominio (
    alumno_id integer, curso_id integer, tema text, valor real default 50, intentos integer default 0,
    actualizado text, primary key(alumno_id, curso_id, tema)
  );
  create table if not exists intentos_item (
    id integer primary key, alumno_id integer, item_id integer, correcto integer, ts text default (datetime('now'))
  );
  create index if not exists intentos_al on intentos_item(alumno_id);`);

  const gestiona = u => ['docente', 'director', 'dueno'].includes(u.rol); // la secretaria NO edita contenido pedagógico
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const rating = dif => clamp(dif, 1, 5) * 20;                 // dificultad 1..5 → 20..100
  const esperado = (dom, dif) => 1 / (1 + Math.pow(10, (rating(dif) - dom) / 40)); // probabilidad de acierto (Elo)
  const K = 16;                                               // cuánto se mueve el dominio por respuesta
  const cursoAula = cid => q1('select aula_id from cursos where id=?', +cid)?.aula_id;
  const accesoCurso = (u, cid) => { const a = cursoAula(cid); return a ? aulaDe(u, a) : null; };
  const alumnoDe = u => { const s = alumnosVisibles(u); return s && s.size ? [...s][0] : null; };

  // Dominio actual del alumno por tema (los temas salen del banco de ítems del curso)
  const dominioDe = (alumnoId, cursoId) => {
    const temas = q('select distinct tema from items where curso_id=? order by tema', +cursoId).map(r => r.tema);
    const guardado = {}; for (const d of q('select tema, valor, intentos from dominio where alumno_id=? and curso_id=?', +alumnoId, +cursoId)) guardado[d.tema] = d;
    return temas.map(t => ({ tema: t, valor: Math.round(guardado[t]?.valor ?? 50), intentos: guardado[t]?.intentos || 0, items: q1('select count(*) n from items where curso_id=? and tema=?', +cursoId, t).n }));
  };

  // Elige el próximo ítem: tema más flojo, dificultad que rete sin frustrar, evitando los recién respondidos.
  const elegir = (alumnoId, cursoId) => {
    const dom = dominioDe(alumnoId, cursoId); if (!dom.length) return null;
    const flojo = dom.slice().sort((a, b) => a.valor - b.valor || b.items - a.items)[0];
    const nivel = clamp(Math.round(flojo.valor / 20), 1, 5); // dificultad ideal ≈ nivel del alumno
    const recientes = new Set(q('select item_id from intentos_item where alumno_id=? order by id desc limit 5', +alumnoId).map(r => r.item_id));
    const items = q('select * from items where curso_id=? and tema=?', +cursoId, flojo.tema);
    const cand = items.filter(i => !recientes.has(i.id)); const pool = cand.length ? cand : items;
    pool.sort((a, b) => Math.abs((a.dificultad || 3) - nivel) - Math.abs((b.dificultad || 3) - nivel) ||
      q1('select count(*) n from intentos_item where alumno_id=? and item_id=?', +alumnoId, a.id).n - q1('select count(*) n from intentos_item where alumno_id=? and item_id=?', +alumnoId, b.id).n);
    const it = pool[0]; if (!it) return null;
    const porque = `Tema más flojo: "${flojo.tema}" (dominio ${flojo.valor}/100). Elegí un ejercicio de dificultad ${it.dificultad}/5 para que te rete sin frustrarte.`;
    return { item: publico(it), porque, tema: flojo.tema, dominioTema: flojo.valor };
  };
  const publico = it => ({ id: it.id, tema: it.tema, dificultad: it.dificultad, enunciado: it.enunciado, opciones: JSON.parse(it.opciones || '[]') }); // SIN la respuesta correcta

  const API = {};

  // ---------- banco de ítems (staff) ----------
  API['GET /api/items'] = async ({ u, url }) => {
    const cid = +url.searchParams.get('curso'); if (!gestiona(u) || !accesoCurso(u, cid)) throw 403;
    return { items: q('select id, tema, dificultad, enunciado, opciones, correcta from items where curso_id=? order by tema, dificultad, id', cid).map(i => ({ ...i, opciones: JSON.parse(i.opciones || '[]') })), temas: [...new Set(q('select tema from items where curso_id=?', cid).map(r => r.tema))] };
  };
  API['POST /api/item'] = async ({ u, b }) => {
    const cid = +b.curso_id; if (!gestiona(u) || !accesoCurso(u, cid)) throw 403;
    if (b.borrar) { run('delete from items where id=? and curso_id=?', +b.borrar, cid); return { ok: 1 }; }
    const tema = limpio(b.tema, 60) || 'General'; const dif = clamp(parseInt(b.dificultad, 10) || 3, 1, 5);
    const enunciado = limpio(b.enunciado, 500); if (enunciado.length < 3) throw 'Escribe la pregunta';
    let ops = Array.isArray(b.opciones) ? b.opciones.map(o => limpio(o, 200)).filter(Boolean) : [];
    if (ops.length < 2) throw 'Pon al menos 2 opciones de respuesta';
    if (ops.length > 6) ops = ops.slice(0, 6);
    const correcta = clamp(parseInt(b.correcta, 10) || 0, 0, ops.length - 1);
    if (b.id) { const r = q1('select id from items where id=? and curso_id=?', +b.id, cid); if (!r) throw 404;
      run('update items set tema=?, dificultad=?, enunciado=?, opciones=?, correcta=? where id=?', tema, dif, enunciado, JSON.stringify(ops), correcta, r.id); return { id: r.id }; }
    return { id: run('insert into items(curso_id, tema, dificultad, enunciado, opciones, correcta) values(?,?,?,?,?,?)', cid, tema, dif, enunciado, JSON.stringify(ops), correcta).lastInsertRowid };
  };

  // ---------- práctica (alumno; o staff en un equipo compartido del aula) ----------
  const quienPractica = (u, b) => {
    let aid = +(b?.alumno_id || b?.alumno || 0);
    if (u.rol === 'alumno') { const mio = alumnoDe(u); if (!mio) throw 403; return mio; } // el alumno siempre practica lo suyo
    if (!esStaff(u) || !aid || !veAlumno(u, aid)) throw 403; return aid; // el staff puede practicar en nombre de un alumno (equipo del aula)
  };
  API['GET /api/practica'] = async ({ u, url }) => {
    const cid = +url.searchParams.get('curso');
    const aid = u.rol === 'alumno' ? alumnoDe(u) : +url.searchParams.get('alumno');
    if (!aid || !veAlumno(u, aid)) throw 403; if (!cursoAula(cid)) throw 404;
    const sig = elegir(aid, cid);
    return { alumno_id: aid, curso_id: cid, dominio: dominioDe(aid, cid), siguiente: sig };
  };
  API['POST /api/practica-responder'] = async ({ u, b }) => {
    const aid = quienPractica(u, b); const it = q1('select * from items where id=?', +b.item_id); if (!it) throw 404;
    if (!accesoAlumnoCurso(u, aid, it.curso_id)) throw 403;
    const acierto = (parseInt(b.opcion, 10) === it.correcta) ? 1 : 0;
    const d = q1('select valor, intentos from dominio where alumno_id=? and curso_id=? and tema=?', aid, it.curso_id, it.tema);
    const antes = d ? d.valor : 50;
    const despues = clamp(antes + K * (acierto - esperado(antes, it.dificultad)), 0, 100);
    run(`insert into dominio(alumno_id, curso_id, tema, valor, intentos, actualizado) values(?,?,?,?,1,datetime('now'))
      on conflict(alumno_id, curso_id, tema) do update set valor=excluded.valor, intentos=dominio.intentos+1, actualizado=excluded.actualizado`,
      aid, it.curso_id, it.tema, despues);
    run('insert into intentos_item(alumno_id, item_id, correcto) values(?,?,?)', aid, it.id, acierto);
    return { correcto: !!acierto, correcta: it.correcta, dominioAntes: Math.round(antes), dominioDespues: Math.round(despues), tema: it.tema, siguiente: elegir(aid, it.curso_id) };
  };
  const accesoAlumnoCurso = (u, aid, cid) => { if (!veAlumno(u, aid)) return false; const a = cursoAula(cid); const al = q1('select aula_id from alumnos where id=?', aid); return a && al && a === al.aula_id; };

  // ---------- avance (lo ve el docente y la familia) ----------
  API['GET /api/avance'] = async ({ u, url }) => {
    const aid = +url.searchParams.get('alumno'); if (!veAlumno(u, aid)) throw 403;
    const al = q1('select aula_id from alumnos where id=?', aid); if (!al) throw 404;
    const cursos = q('select id, nombre from cursos where aula_id=?', al.aula_id).map(c => ({ ...c, dominio: dominioDe(aid, c.id) })).filter(c => c.dominio.length);
    return { practicar: esStaff(u) || u.rol === 'alumno', cursos };
  };

  return { API };
}
module.exports = { crear };
