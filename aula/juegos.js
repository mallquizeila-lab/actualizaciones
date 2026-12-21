'use strict';
// 🎮 Juegos educativos del Aula de Refuerzo (Fase 3). Gratis, sin IA, sin costo.
// Tres juegos que REUTILIZAN lo que ya existe:
//   • Carrera Matemática — sprint de cálculo mental generado según el GRADO real.
//   • Memoria — parejas operación↔resultado, también generadas por grado (siempre jugable).
//   • Desafío Relámpago — preguntas RÁPIDAS del banco curado (ejercicios reales del aula).
// Recompensas: UNA estrella por juego por día (idempotente, libro `recompensas` de la Fase 1; sin segundo
// sistema, sin duplicar). Relámpago además registra en `intentos_item` → suma XP y racha como la práctica
// (anti-duplicación: el XP cuenta ejercicios DISTINTOS). No toca el dominio del motor adaptativo.

const norm = s => String(s == null ? '' : s).trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

function crear({ db, q, q1, run, veAlumno, alumnosVisibles, esStaff }) {
  db.exec(`create table if not exists juego_resultados (
    id integer primary key, alumno_id integer, juego text, curso_id integer,
    puntaje integer default 0, aciertos integer default 0, total integer default 0, ms integer default 0,
    ts text default (datetime('now')));
    create index if not exists jr_al on juego_resultados(alumno_id, juego);`);
  db.exec(`create table if not exists juego_ronda (
    id text primary key, alumno_id integer, juego text, datos text, ts text default (datetime('now')));`);

  const limaDay = () => q1("select date('now','-5 hours') d").d;
  const estrella = (aid, clave, valor = 1) => { try { return run('insert or ignore into recompensas(alumno_id, tipo, clave, valor) values(?,?,?,?)', +aid, 'juego', clave, valor).changes ? 1 : 0; } catch (e) { return 0; } };
  const estrellasDe = aid => { try { return q1('select coalesce(sum(valor),0) n from recompensas where alumno_id=?', +aid)?.n || 0; } catch (e) { return 0; } };
  const mejorDe = (aid, juego) => q1('select coalesce(max(puntaje),0) n from juego_resultados where alumno_id=? and juego=?', +aid, juego)?.n || 0;
  const juegosHoy = aid => { const d = limaDay(); return q1("select count(*) n from recompensas where alumno_id=? and tipo='juego' and date(ts,'-5 hours')=?", +aid, d)?.n || 0; };
  // ¿Ya ganó HOY la estrella de este juego? (reto del día: una por juego, sin duplicar)
  const hechoHoy = (aid, juego) => { try { return !!q1('select 1 from recompensas where alumno_id=? and clave=?', +aid, `juego|${juego}|${aid}|${limaDay()}`); } catch (e) { return false; } };

  // Resolver al alumno: el alumno juega lo suyo; el padre/staff, un hijo/alumno validado.
  const quien = (u, b, url) => {
    let aid = +(b && (b.alumno_id || b.alumno) || (url && url.searchParams.get('alumno')) || 0);
    if (u.rol === 'alumno') { const s = alumnosVisibles(u); const mio = s && s.size ? [...s][0] : null; if (!mio) throw 403; return mio; }
    if (!aid || !veAlumno(u, aid)) throw 403; return aid;
  };
  const datosAlumno = aid => q1('select a.id, a.aula_id, au.nivel, au.grado from alumnos a join aulas au on au.id=a.aula_id where a.id=?', +aid);
  const cursoEnAula = (cid, aulaId) => q1('select id, nombre, color from cursos where id=? and aula_id=?', +cid, +aulaId);
  const baraja = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1));[a[i], a[j]] = [a[j], a[i]]; } return a; };
  const rnd = (a, b) => a + Math.floor(Math.random() * (b - a + 1));

  // Genera UNA operación de cálculo mental adecuada al grado. Devuelve { texto, res } (res entero).
  // Grado tolerante: "3", "3.°", "3°", "tercero", "III" → 3 (igual criterio que el contenido automático).
  const PALG = { primero: 1, segundo: 2, tercero: 3, cuarto: 4, quinto: 5, sexto: 6, i: 1, ii: 2, iii: 3, iv: 4, v: 5, vi: 6 };
  const gradoNum = grado => { const s = norm(grado); const d = s.match(/[1-6]/); if (d) return +d[0]; for (const k of Object.keys(PALG)) if (new RegExp('(^|[^a-z])' + k + '([^a-z]|$)').test(s)) return PALG[k]; return 3; };
  // Dificultad EFECTIVA: en secundaria subimos 6 niveles, así "1.° de secundaria" es más difícil que "6.° de primaria".
  const gradoEfectivo = (nivel, grado) => gradoNum(grado) + (/secundaria/.test(norm(nivel)) ? 6 : 0);
  const opGrado = (nivel, grado) => {
    const g = gradoEfectivo(nivel, grado); let a, b, c, res, texto;
    if (g <= 2) {
      if (Math.random() < 0.5) { a = rnd(1, 12); b = rnd(1, 12); res = a + b; texto = `${a} + ${b}`; }
      else { a = rnd(5, 20); b = rnd(1, a); res = a - b; texto = `${a} − ${b}`; }
    } else if (g <= 4) {
      const r = Math.random();
      if (r < 0.4) { a = rnd(10, 60); b = rnd(5, 40); res = a + b; texto = `${a} + ${b}`; }
      else if (r < 0.7) { a = rnd(20, 90); b = rnd(1, a); res = a - b; texto = `${a} − ${b}`; }
      else { a = rnd(2, 9); b = rnd(2, 9); res = a * b; texto = `${a} × ${b}`; }
    } else if (g <= 6) {
      const r = Math.random();
      if (r < 0.3) { a = rnd(20, 99); b = rnd(20, 99); res = a + b; texto = `${a} + ${b}`; }
      else if (r < 0.55) { a = rnd(2, 12); b = rnd(2, 12); res = a * b; texto = `${a} × ${b}`; }
      else if (r < 0.8) { b = rnd(2, 12); res = rnd(2, 12); a = b * res; texto = `${a} ÷ ${b}`; }
      else { a = rnd(50, 150); b = rnd(1, a); res = a - b; texto = `${a} − ${b}`; }
    } else {
      // Secundaria: cálculo mental más exigente (producto de 2 cifras, división exacta, cuadrados, jerarquía de operaciones, %).
      const r = Math.random();
      if (r < 0.25) { a = rnd(12, 30); b = rnd(3, 12); res = a * b; texto = `${a} × ${b}`; }
      else if (r < 0.45) { b = rnd(3, 12); res = rnd(4, 15); a = b * res; texto = `${a} ÷ ${b}`; }
      else if (r < 0.60) { a = rnd(4, 15); res = a * a; texto = `${a}²`; }
      else if (r < 0.78) { a = rnd(100, 500); b = rnd(50, 400); res = a + b; texto = `${a} + ${b}`; }
      else if (r < 0.90) { a = rnd(2, 20); b = rnd(2, 9); c = rnd(2, 9); res = a + b * c; texto = `${a} + ${b} × ${c}`; }
      else { a = rnd(5, 90) * 10; res = a / 10; texto = `10% de ${a}`; }
    }
    return { texto, res };
  };

  const API = {};

  // 🎮 Panorama: juegos disponibles, grado, mejores marcas, estrellas y cuántas ya ganó hoy con juegos.
  API['GET /api/juegos'] = async ({ u, url }) => {
    const aid = quien(u, null, url); const al = datosAlumno(aid); if (!al) throw 404;
    const cursos = q('select id, nombre, color from cursos where aula_id=? and curso_padre is null', al.aula_id);
    const conBanco = q("select curso_id, count(*) n from items where curso_id in (select id from cursos where aula_id=?) and tipo in ('multiple','vf') group by curso_id", al.aula_id);
    const itemsPorCurso = {}; conBanco.forEach(r => itemsPorCurso[r.curso_id] = r.n);
    const totalAula = conBanco.reduce((s, r) => s + r.n, 0); // Relámpago mezcla TODA el aula si un curso solo aún no llega a 3
    const relampagoCursos = cursos.filter(c => (itemsPorCurso[c.id] || 0) >= 3).map(c => ({ id: c.id, nombre: c.nombre, color: c.color, ejercicios: itemsPorCurso[c.id] }));
    return {
      alumno_id: aid, grado: al.grado, nivel: al.nivel,
      estrellas: estrellasDe(aid), estrellasJuegosHoy: juegosHoy(aid),
      juegos: {
        carrera: { disponible: true, mejor: mejorDe(aid, 'carrera'), hoy: hechoHoy(aid, 'carrera') },
        memoria: { disponible: true, mejor: mejorDe(aid, 'memoria'), hoy: hechoHoy(aid, 'memoria') },
        relampago: { disponible: totalAula >= 3, mejor: mejorDe(aid, 'relampago'), hoy: hechoHoy(aid, 'relampago'), cursos: relampagoCursos },
      },
    };
  };

  // ───────── Carrera Matemática ─────────
  API['POST /api/juego/carrera-inicio'] = async ({ u, b }) => {
    const aid = quien(u, b); const al = datosAlumno(aid); if (!al) throw 404;
    const n = 24; const problemas = [], ans = [];
    for (let i = 0; i < n; i++) { const o = opGrado(al.nivel, al.grado); problemas.push({ i, texto: o.texto }); ans.push(o.res); }
    let id; try { id = require('crypto').randomUUID(); } catch (e) { id = 'r' + Date.now() + Math.random().toString(36).slice(2); }
    run('insert into juego_ronda(id, alumno_id, juego, datos) values(?,?,?,?)', id, aid, 'carrera', JSON.stringify({ ans }));
    try { run("delete from juego_ronda where ts < datetime('now','-1 day')"); } catch (e) {}
    return { ronda: id, segundos: 60, problemas };
  };
  API['POST /api/juego/carrera-fin'] = async ({ u, b }) => {
    const aid = quien(u, b);
    const r = q1('select datos from juego_ronda where id=? and alumno_id=? and juego=?', String(b.ronda || ''), aid, 'carrera'); if (!r) throw 'Ronda no encontrada o vencida';
    let ans = []; try { ans = JSON.parse(r.datos).ans || []; } catch (e) {}
    const resp = Array.isArray(b.respuestas) ? b.respuestas : [];
    let aciertos = 0; const detalle = [];
    for (const x of resp) { const i = +x.i; if (i < 0 || i >= ans.length) continue; const ok = Math.trunc(+x.r) === ans[i]; if (ok) aciertos++; detalle.push({ i, correcto: ok, correcta: ans[i] }); }
    const total = detalle.length, ms = Math.max(0, Math.min(600000, Math.round(+b.ms || 0)));
    run('insert into juego_resultados(alumno_id, juego, curso_id, puntaje, aciertos, total, ms) values(?,?,?,?,?,?,?)', aid, 'carrera', 0, aciertos, aciertos, total, ms);
    run('delete from juego_ronda where id=?', String(b.ronda || ''));
    const est = aciertos >= 10 ? estrella(aid, `juego|carrera|${aid}|${limaDay()}`) : 0;
    return { aciertos, total, detalle, estrella: est, estrellas: estrellasDe(aid), mejor: mejorDe(aid, 'carrera'), umbral: 10 };
  };

  // ───────── Memoria (parejas operación ↔ resultado, generadas por grado) ─────────
  API['GET /api/juego/memoria'] = async ({ u, url }) => {
    const aid = quien(u, null, url); const al = datosAlumno(aid); if (!al) throw 404;
    const pares = [], vistos = new Set(); let guard = 0;
    while (pares.length < 6 && guard++ < 200) { const o = opGrado(al.nivel, al.grado); if (vistos.has(o.res) || vistos.has('t' + o.texto)) continue; vistos.add(o.res); vistos.add('t' + o.texto); pares.push({ a: o.texto, b: String(o.res) }); }
    return { pares, parejas: pares.length };
  };
  API['POST /api/juego/memoria-fin'] = async ({ u, b }) => {
    const aid = quien(u, b);
    const parejas = Math.max(0, Math.min(12, +b.parejas || 0));
    const movimientos = Math.max(0, Math.min(999, +b.movimientos || 0));
    const ms = Math.max(0, Math.min(600000, Math.round(+b.ms || 0)));
    if (parejas < 4) throw 'Juego incompleto';
    // Puntaje por eficiencia: menos movimientos extra = mejor (máx 100).
    const puntaje = Math.max(10, Math.round(100 * parejas / Math.max(parejas, movimientos)));
    run('insert into juego_resultados(alumno_id, juego, curso_id, puntaje, aciertos, total, ms) values(?,?,?,?,?,?,?)', aid, 'memoria', 0, puntaje, parejas, parejas, ms);
    const est = estrella(aid, `juego|memoria|${aid}|${limaDay()}`);
    return { puntaje, estrella: est, estrellas: estrellasDe(aid), mejor: mejorDe(aid, 'memoria') };
  };

  // ───────── Desafío Relámpago (preguntas rápidas del banco curado real) ─────────
  API['GET /api/juego/relampago'] = async ({ u, url }) => {
    const aid = quien(u, null, url); const al = datosAlumno(aid); if (!al) throw 404;
    const cid = +url.searchParams.get('curso') || 0;
    let cur = null; if (cid) { cur = cursoEnAula(cid, al.aula_id); if (!cur) throw 403; }
    const where = cur ? 'curso_id=?' : 'curso_id in (select id from cursos where aula_id=?)';
    const arg = cur ? cur.id : al.aula_id;
    const items = q(`select id, tema, tipo, enunciado, opciones, dificultad from items where ${where} and tipo in ('multiple','vf') order by random() limit 10`, arg);
    if (items.length < 3) return { suficiente: false, preguntas: [] };
    const preguntas = items.map(it => ({ id: it.id, tema: it.tema, tipo: it.tipo, enunciado: it.enunciado, dificultad: it.dificultad, opciones: (() => { try { return JSON.parse(it.opciones || '[]'); } catch (e) { return []; } })() }));
    return { suficiente: true, curso_id: cur ? cur.id : 0, segundos: 45, preguntas };
  };
  API['POST /api/juego/relampago-fin'] = async ({ u, b }) => {
    const aid = quien(u, b); const al = datosAlumno(aid); if (!al) throw 404;
    const resp = Array.isArray(b.respuestas) ? b.respuestas.slice(0, 20) : [];
    const ms = Math.max(0, Math.min(600000, Math.round(+b.ms || 0)));
    let aciertos = 0; const detalle = [];
    for (const x of resp) {
      const it = q1('select i.id as id, i.curso_id as curso_id, i.tema as tema, i.tipo as tipo, i.correcta as correcta, i.explicacion as explicacion, i.enunciado as enunciado, c.aula_id as aula_id from items i join cursos c on c.id=i.curso_id where i.id=?', +x.item_id);
      if (!it || it.aula_id !== al.aula_id) continue; // aislamiento: solo ítems del aula del alumno
      const ok = parseInt(x.opcion, 10) === it.correcta ? 1 : 0; if (ok) aciertos++;
      // Registra como práctica real (suma XP y racha; NO toca el dominio del motor). Anti-dup: el XP cuenta ítems DISTINTOS.
      try { run('insert into intentos_item(alumno_id, item_id, correcto, ms) values(?,?,?,?)', aid, it.id, ok, Math.round(ms / Math.max(1, resp.length))); } catch (e) {}
      detalle.push({ item_id: it.id, correcto: !!ok, correcta: it.correcta, tema: it.tema, enunciado: it.enunciado, explicacion: it.explicacion || '' });
    }
    const total = detalle.length;
    run('insert into juego_resultados(alumno_id, juego, curso_id, puntaje, aciertos, total, ms) values(?,?,?,?,?,?,?)', aid, 'relampago', +b.curso_id || 0, aciertos, aciertos, total, ms);
    const est = (total >= 5 && aciertos / total >= 0.7) ? estrella(aid, `juego|relampago|${aid}|${limaDay()}`) : 0;
    return { aciertos, total, detalle, estrella: est, estrellas: estrellasDe(aid), mejor: mejorDe(aid, 'relampago'), umbral: '70%' };
  };

  return { API, _opGrado: opGrado, _estrella: estrella };
}

module.exports = { crear };
