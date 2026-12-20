// 🧠 Motor de práctica adaptativa POR REGLAS (plano 05 §1). Gratis, explicable, sin ML ni IA.
// Banco de ítems por curso/tema con dificultad 1–5. Cada alumno tiene un "dominio" 0–100 por tema que
// sube con aciertos y baja con errores (modelo tipo Elo: pura aritmética). El siguiente ejercicio es el
// que reta sin frustrar, en el tema más flojo. El docente ve POR QUÉ se eligió cada ejercicio (Ley 29733:
// decisiones automatizadas explicables). Todo corre en el VPS: costo S/ 0.
function crear({ db, q, q1, run, limpio, aulaDe, veAlumno, esStaff, alumnosVisibles, contenidoAlDia }) {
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
  // 🧩 Fase 3 (Zona de práctica): más formatos + Libretín que orienta (pista) y explica (explicacion).
  // Reutiliza las MISMAS tablas (solo columnas nuevas): tipo = multiple|vf|completar|relacionar.
  for (const sql of [
    "alter table items add column tipo text default 'multiple'",
    "alter table items add column unidad text",
    "alter table items add column pista text",        // orientación de Libretín (no la respuesta)
    "alter table items add column explicacion text",  // por qué es correcta (se ve al responder)
    "alter table items add column respuesta text",    // 'completar' (texto|texto) y 'relacionar' (JSON de pares)
    "alter table intentos_item add column ms integer default 0", // tiempo que tardó en responder
  ]) { try { db.exec(sql); } catch (e) {} }
  // ⭐ Fase 1 (recompensas persistentes): libro mayor de estrellas ganadas por eventos. La «clave» es ÚNICA por alumno,
  // así recargar la página o reenviar NO duplica (anti-trampa). Es la base también para desafíos y juegos (fases siguientes).
  // Puntos (XP) y medallas (insignias) ya viven en logros() del server (derivados, sin duplicar): aquí NO se tocan.
  try { db.exec(`create table if not exists recompensas (id integer primary key, alumno_id integer, tipo text, clave text unique, valor integer default 1, ts text default (datetime('now')));
    create index if not exists rec_al on recompensas(alumno_id);`); } catch (e) {}
  // Otorga una estrella por un evento idempotente (devuelve 1 si fue nueva, 0 si ya estaba). La clave incluye el alumno.
  const estrella = (aid, tipo, clave, valor = 1) => { try { return run('insert or ignore into recompensas(alumno_id, tipo, clave, valor) values(?,?,?,?)', +aid, tipo, clave, valor).changes ? 1 : 0; } catch (e) { return 0; } };
  const estrellasDe = aid => { try { return q1('select coalesce(sum(valor),0) n from recompensas where alumno_id=?', +aid)?.n || 0; } catch (e) { return 0; } };

  const gestiona = u => ['docente', 'director', 'dueno'].includes(u.rol); // la secretaria NO edita contenido pedagógico
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const baraja = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1));[a[i], a[j]] = [a[j], a[i]]; } return a; };
  const norm = s => String(s == null ? '' : s).trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' '); // para corregir «completar»
  const TIPOS = ['multiple', 'vf', 'completar', 'relacionar'];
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
  // Versión que ve el alumno: SIN la respuesta correcta ni la explicación (esa llega al responder). La pista sí (Libretín orienta).
  const publico = it => {
    const tipo = TIPOS.includes(it.tipo) ? it.tipo : 'multiple';
    const base = { id: it.id, tema: it.tema, unidad: it.unidad || '', dificultad: it.dificultad, tipo, enunciado: it.enunciado, pista: it.pista || '' };
    if (tipo === 'completar') return base; // el alumno escribe la respuesta
    if (tipo === 'relacionar') {
      let pares = []; try { pares = JSON.parse(it.respuesta || '[]'); } catch (e) {}
      base.izq = pares.map(p => p.i);                 // columna izquierda en orden
      base.der = baraja(pares.map(p => p.d));          // columna derecha BARAJADA (no revela el emparejamiento)
      return base;
    }
    base.opciones = JSON.parse(it.opciones || '[]');   // multiple | vf
    return base;
  };

  const API = {};

  // ---------- banco de ítems (staff) ----------
  API['GET /api/items'] = async ({ u, url }) => {
    const cid = +url.searchParams.get('curso'); if (!gestiona(u) || !accesoCurso(u, cid)) throw 403;
    return { items: q('select id, tema, unidad, tipo, dificultad, enunciado, opciones, correcta, pista, explicacion, respuesta from items where curso_id=? order by tema, dificultad, id', cid).map(i => ({ ...i, tipo: i.tipo || 'multiple', opciones: JSON.parse(i.opciones || '[]') })), temas: [...new Set(q('select tema from items where curso_id=?', cid).map(r => r.tema))] };
  };
  // Normaliza un ejercicio según su tipo → { ops, correcta, respuesta }. Lanza si falta algo.
  const armar = b => {
    const tipo = TIPOS.includes(b.tipo) ? b.tipo : 'multiple';
    if (tipo === 'vf') return { tipo, ops: ['Verdadero', 'Falso'], correcta: (parseInt(b.correcta, 10) === 1 ? 1 : 0), respuesta: '' };
    if (tipo === 'completar') {
      const resp = (Array.isArray(b.respuestas) ? b.respuestas.map(x => limpio(x, 120)).filter(Boolean).join('|') : limpio(b.respuesta, 240));
      if (!resp) throw 'Escribe la respuesta correcta (puedes separar variantes con «|»)';
      return { tipo, ops: [], correcta: 0, respuesta: resp };
    }
    if (tipo === 'relacionar') {
      let pares = Array.isArray(b.pares) ? b.pares.map(p => ({ i: limpio(p.i, 80), d: limpio(p.d, 80) })).filter(p => p.i && p.d) : [];
      if (pares.length < 2) throw 'Pon al menos 2 pares para relacionar';
      if (pares.length > 6) pares = pares.slice(0, 6);
      return { tipo, ops: [], correcta: 0, respuesta: JSON.stringify(pares) };
    }
    let ops = Array.isArray(b.opciones) ? b.opciones.map(o => limpio(o, 200)).filter(Boolean) : [];
    if (ops.length < 2) throw 'Pon al menos 2 opciones de respuesta';
    if (ops.length > 6) ops = ops.slice(0, 6);
    return { tipo, ops, correcta: clamp(parseInt(b.correcta, 10) || 0, 0, ops.length - 1), respuesta: '' };
  };
  API['POST /api/item'] = async ({ u, b }) => {
    const cid = +b.curso_id; if (!gestiona(u) || !accesoCurso(u, cid)) throw 403;
    if (b.borrar) { run('delete from items where id=? and curso_id=?', +b.borrar, cid); return { ok: 1 }; }
    const tema = limpio(b.tema, 60) || 'General'; const dif = clamp(parseInt(b.dificultad, 10) || 3, 1, 5);
    const unidad = limpio(b.unidad, 80), pista = limpio(b.pista, 300), explicacion = limpio(b.explicacion, 500);
    const enunciado = limpio(b.enunciado, 500); if (enunciado.length < 3) throw 'Escribe la pregunta';
    const { tipo, ops, correcta, respuesta } = armar(b);
    if (b.id) { const r = q1('select id from items where id=? and curso_id=?', +b.id, cid); if (!r) throw 404;
      run('update items set tema=?, unidad=?, tipo=?, dificultad=?, enunciado=?, opciones=?, correcta=?, pista=?, explicacion=?, respuesta=? where id=?', tema, unidad, tipo, dif, enunciado, JSON.stringify(ops), correcta, pista, explicacion, respuesta, r.id); return { id: r.id }; }
    return { id: run('insert into items(curso_id, tema, unidad, tipo, dificultad, enunciado, opciones, correcta, pista, explicacion, respuesta) values(?,?,?,?,?,?,?,?,?,?,?)', cid, tema, unidad, tipo, dif, enunciado, JSON.stringify(ops), correcta, pista, explicacion, respuesta).lastInsertRowid };
  };

  // ---------- práctica (alumno; o staff en un equipo compartido del aula) ----------
  const quienPractica = (u, b) => {
    let aid = +(b?.alumno_id || b?.alumno || 0);
    if (u.rol === 'alumno') { const mio = alumnoDe(u); if (!mio) throw 403; return mio; } // el alumno siempre practica lo suyo
    // el padre ACOMPAÑA a su hijo: el progreso se registra SIEMPRE en el hijo indicado y validado (relación padre-hijo)
    if (u.rol === 'padre') { if (!aid || !veAlumno(u, aid)) throw 403; return aid; }
    if (!esStaff(u) || !aid || !veAlumno(u, aid)) throw 403; return aid; // el staff puede practicar en nombre de un alumno (equipo del aula)
  };
  API['GET /api/practica'] = async ({ u, url }) => {
    const cid = +url.searchParams.get('curso');
    const aid = u.rol === 'alumno' ? alumnoDe(u) : +url.searchParams.get('alumno');
    if (!aid || !veAlumno(u, aid)) throw 403; if (!cursoAula(cid)) throw 404;
    if (!accesoAlumnoCurso(u, aid, cid)) throw 403; // el curso DEBE ser del aula del alumno (aislamiento entre aulas/grados)
    // 📚 "Ponerse al día": antes de elegir, aseguramos el contenido automático del día en el aula del alumno (idempotente).
    if (contenidoAlDia) { const al = q1('select aula_id from alumnos where id=?', aid); if (al) try { contenidoAlDia(al.aula_id); } catch (e) {} }
    const sig = elegir(aid, cid);
    return { alumno_id: aid, curso_id: cid, dominio: dominioDe(aid, cid), siguiente: sig };
  };
  // Corrige una respuesta según el tipo del ejercicio. El niño es quien resuelve; aquí solo validamos.
  const corrige = (it, b) => {
    const tipo = TIPOS.includes(it.tipo) ? it.tipo : 'multiple';
    if (tipo === 'completar') { const ok = String(it.respuesta || '').split('|').map(norm).filter(Boolean); return ok.includes(norm(b.texto)) ? 1 : 0; }
    if (tipo === 'relacionar') {
      let pares = []; try { pares = JSON.parse(it.respuesta || '[]'); } catch (e) {}
      const mapa = {}; pares.forEach(p => { mapa[p.i] = p.d; });
      const envi = Array.isArray(b.pares) ? b.pares : [];
      return (envi.length === pares.length && envi.every(p => mapa[p.i] === p.d)) ? 1 : 0;
    }
    return (parseInt(b.opcion, 10) === it.correcta) ? 1 : 0; // multiple | vf
  };
  API['POST /api/practica-responder'] = async ({ u, b }) => {
    const aid = quienPractica(u, b); const it = q1('select * from items where id=?', +b.item_id); if (!it) throw 404;
    if (!accesoAlumnoCurso(u, aid, it.curso_id)) throw 403;
    const acierto = corrige(it, b);
    const d = q1('select valor, intentos from dominio where alumno_id=? and curso_id=? and tema=?', aid, it.curso_id, it.tema);
    const antes = d ? d.valor : 50;
    const despues = clamp(antes + K * (acierto - esperado(antes, it.dificultad)), 0, 100);
    run(`insert into dominio(alumno_id, curso_id, tema, valor, intentos, actualizado) values(?,?,?,?,1,datetime('now'))
      on conflict(alumno_id, curso_id, tema) do update set valor=excluded.valor, intentos=dominio.intentos+1, actualizado=excluded.actualizado`,
      aid, it.curso_id, it.tema, despues);
    const ms = Math.max(0, Math.min(3600000, Math.round(+b.ms || 0)));
    run('insert into intentos_item(alumno_id, item_id, correcto, ms) values(?,?,?,?)', aid, it.id, acierto, ms);
    // ⭐ Estrella cuando el alumno DOMINA un tema por primera vez (cruza 85). Idempotente: una sola vez por tema.
    const estrellaTema = (antes < 85 && despues >= 85) ? estrella(aid, 'dominio', `dom|${aid}|${it.curso_id}|${it.tema}`) : 0;
    // Al responder devolvemos la solución y la explicación de Libretín (por qué es así) para que el niño aprenda.
    let solucion = null; const tipo = TIPOS.includes(it.tipo) ? it.tipo : 'multiple';
    if (tipo === 'completar') solucion = String(it.respuesta || '').split('|')[0] || '';
    else if (tipo === 'relacionar') { try { solucion = JSON.parse(it.respuesta || '[]'); } catch (e) { solucion = []; } }
    else solucion = it.correcta;
    return { correcto: !!acierto, tipo, correcta: it.correcta, solucion, explicacion: it.explicacion || '', dominioAntes: Math.round(antes), dominioDespues: Math.round(despues), estrellaTema, tema: it.tema, siguiente: elegir(aid, it.curso_id) };
  };

  // ⭐ Cierre de una sesión de práctica: otorga UNA estrella por sesión (idempotente por id de sesión del cliente,
  // así recargar no duplica) y devuelve el total de estrellas. El servidor valida permisos y que la práctica sea real.
  API['POST /api/practica-fin'] = async ({ u, b }) => {
    const aid = quienPractica(u, b);
    const ses = String(b.sesion || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
    let estrellaSesion = 0;
    if (ses) {
      const reciente = q1("select count(*) n from intentos_item where alumno_id=? and ts >= datetime('now','-3 hours')", aid)?.n || 0;
      if (reciente > 0) estrellaSesion = estrella(aid, 'sesion', `ses|${aid}|${ses}`); // solo si de verdad practicó
    }
    return { estrellaSesion, estrellas: estrellasDe(aid) };
  };
  const accesoAlumnoCurso = (u, aid, cid) => { if (!veAlumno(u, aid)) return false; const a = cursoAula(cid); const al = q1('select aula_id from alumnos where id=?', aid); return a && al && a === al.aula_id; };

  // ---------- avance (lo ve el docente y la familia) ----------
  API['GET /api/avance'] = async ({ u, url }) => {
    const aid = +url.searchParams.get('alumno'); if (!veAlumno(u, aid)) throw 403;
    const al = q1('select aula_id from alumnos where id=?', aid); if (!al) throw 404;
    const cursos = q('select id, nombre, color from cursos where aula_id=?', al.aula_id).map(c => ({ ...c, dominio: dominioDe(aid, c.id) })).filter(c => c.dominio.length);
    // el padre ACOMPAÑA a su hijo: también puede abrir la práctica (el progreso va al hijo, validado en el servidor)
    return { practicar: esStaff(u) || ['alumno', 'padre'].includes(u.rol), cursos };
  };

  // 📊 «Cómo va mi aula» (docente/staff, SOLO sus aulas): temas más flojos del grupo + actividad reciente.
  // Reutiliza dominio/intentos_item/recurso_visto. Sin inventar: si no hay datos, el cliente muestra «Sin datos suficientes».
  API['GET /api/aula-refuerzo'] = async ({ u, url }) => {
    const aid = +url.searchParams.get('aula');
    if (!esStaff(u) || !aulaDe(u, aid)) throw 403; // el docente solo consulta sus propias aulas
    const alumnos = q('select id from alumnos where aula_id=?', aid).map(r => r.id);
    const cursos = q('select id, nombre, color from cursos where aula_id=?', aid);
    const inAl = alumnos.length ? `(${alumnos.map(() => '?').join(',')})` : '(null)';
    const d7 = new Date(Date.now() - 7 * 864e5);
    const sql7 = d7.toISOString().slice(0, 19).replace('T', ' '); // intentos_item.ts = datetime('now') (con espacio)
    const iso7 = d7.toISOString();                                 // recurso_visto.actualizado/fecha = ISO

    // Temas más flojos: promedio del dominio por (curso, tema) entre los alumnos del aula; solo temas con ejercicios.
    const temas = [];
    for (const c of cursos) {
      for (const t of q('select distinct tema from items where curso_id=? order by tema', c.id).map(r => r.tema)) {
        const rows = alumnos.length ? q(`select valor from dominio where curso_id=? and tema=? and alumno_id in ${inAl}`, c.id, t, ...alumnos) : [];
        const n = rows.length;
        temas.push({ curso: c.nombre, color: c.color || null, tema: t, alumnos: n, dominio: n ? Math.round(rows.reduce((s, r) => s + r.valor, 0) / n) : null, items: q1('select count(*) n from items where curso_id=? and tema=?', c.id, t).n });
      }
    }
    const conDatos = temas.filter(t => t.dominio != null).sort((a, b) => a.dominio - b.dominio);

    // Actividad (7 días): cuántos alumnos practicaron, ejercicios resueltos y videos vistos — solo del aula.
    const itemIds = cursos.length ? q(`select id from items where curso_id in (${cursos.map(() => '?').join(',')})`, ...cursos.map(c => c.id)).map(r => r.id) : [];
    let practicaron = 0, ejercicios = 0, videos = 0;
    if (itemIds.length && alumnos.length) {
      const inIt = `(${itemIds.map(() => '?').join(',')})`;
      practicaron = q1(`select count(distinct alumno_id) n from intentos_item where ts>=? and item_id in ${inIt} and alumno_id in ${inAl}`, sql7, ...itemIds, ...alumnos).n;
      ejercicios = q1(`select count(*) n from intentos_item where ts>=? and item_id in ${inIt} and alumno_id in ${inAl}`, sql7, ...itemIds, ...alumnos).n;
    }
    try { videos = q1('select count(*) n from recurso_visto v join recursos_interactivos r on r.id=v.recurso_id where r.aula_id=? and coalesce(v.actualizado, v.fecha) >= ?', aid, iso7).n; } catch (e) {}

    return {
      aula: aid, alumnos: alumnos.length, hayItems: itemIds.length > 0,
      actividad: { practicaron, ejercicios, videos, total: alumnos.length },
      flojos: conDatos.slice(0, 8), conDatos: conDatos.length, temasConItems: temas.length,
    };
  };

  return { API };
}
module.exports = { crear };
