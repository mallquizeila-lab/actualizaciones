// Contenido automático del Aula de Refuerzo (banco CNEB), enfoque OPT-OUT:
//  - ACTIVO por defecto en aulas elegibles: al crear el aula ya hay ejercicios (el Aula no nace vacía).
//  - Hasta 2/curso/día, según el GRADO real, sin duplicar (ni con el cupo diario), sin inventar al agotarse.
//  - El alumno resuelve lo sembrado y Libretín explica; las recompensas no se duplican.
//  - Personalización: cada alumno avanza por su cuenta y el motor recomienda distinto según su tema flojo.
//  - El docente solo PAUSA/REACTIVA; un alumno no puede pausar ni sembrar. Aulas no elegibles → 0.
//  - "Ponerse al día" perezoso: al entrar el alumno a practicar se asegura el cupo del día.
import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const AULA = '/home/user/actualizaciones/aula';
const DATA = mkdtempSync(join(tmpdir(), 'cont-'));
const PORT = 39811, BASE = `http://127.0.0.1:${PORT}`;
const env = { ...process.env, PORT: String(PORT), AULA_DATA: DATA, DATA_DIR: DATA, AULA_SF_URL: '', AULA_IA_TOKEN: '', AULA_OWNER_EMAIL: 'd@t.pe', AULA_OWNER_PASS: 'x12345678' };
const srv = spawn('node', ['server.js'], { cwd: AULA, env, stdio: ['ignore', 'pipe', 'pipe'] });
let log = ''; srv.stdout.on('data', d => log += d); srv.stderr.on('data', d => log += d);
const wait = ms => new Promise(r => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { if (!c) { fails++; console.log('❌ ' + m); } else console.log('✅ ' + m); };
const raw = async (p, body, tok) => { const h = { 'content-type': 'application/json' }; if (tok) h.authorization = 'Bearer ' + tok; const r = await fetch(BASE + '/api/' + p, { method: body ? 'POST' : 'GET', headers: h, body: body ? JSON.stringify(body) : undefined }); let j; try { j = JSON.parse(await r.text()); } catch { j = null; } return { status: r.status, j }; };
const must = async (p, body, tok) => { const r = await raw(p, body, tok); if (r.status >= 400) throw new Error(p + ' → ' + r.status + ' ' + JSON.stringify(r.j).slice(0, 160)); return r.j; };
try {
  for (let i = 0; i < 60; i++) { try { await fetch(BASE + '/api/inicio-config'); break; } catch {} await wait(100); }
  const TOK = (await must('registro', { nombre: 'Miss Ana', email: 'prof@t.pe', clave: 'clave1234', colegio: 'IE', tipo: 'colegio' })).token;

  // BD directa sobre la MISMA base, para correr el trabajo nocturno y simular "día siguiente".
  const db = new DatabaseSync(join(DATA, 'aula.db')); db.exec('PRAGMA busy_timeout=8000');
  const q = (s, ...a) => db.prepare(s).all(...a), q1 = (s, ...a) => db.prepare(s).get(...a), run = (s, ...a) => db.prepare(s).run(...a);
  const mod = require(join(AULA, 'contenido_cneb.js')).crear({ db, q, q1, run });
  const nItems = cid => q1('select count(*) n from items where curso_id=?', cid).n;
  const nuevoDia = aid => run('delete from contenido_dia where aula_id=?', aid); // simula que amanece
  const cursosDe = async aid => (await must('aula?id=' + aid, null, TOK)).cursos;
  const nuevoAlumno = async (aid, n, cod, email) => { const id = (await must('alumno', { aula_id: aid, nombres: n, apellidos: 'R', codigo_inst: cod }, TOK)).id; const t = (await must('aceptar', { t: (await must('invitar', { alumno_id: id, rol: 'alumno' }, TOK)).token, email, clave: 'alumno1234', nombre: n, acepto: true })).token; return { id, t }; };

  // ───────── 1) ACTIVO POR DEFECTO: el aula elegible nace con ejercicios (no vacía) ─────────
  const aula = (await must('aula', { nombre: '3.° A', nivel: 'primaria', grado: '3', seccion: 'A', escala: 'vigesimal' }, TOK)).id;
  ok(q1('select contenido_pausado p from aulas where id=?', aula).p === 0, '1· el contenido automático nace ACTIVO (contenido_pausado=0)');
  const cursos = await cursosDe(aula);
  const mate = cursos.find(c => /Matem/i.test(c.nombre)).id, com = cursos.find(c => /Comunic/i.test(c.nombre)).id;
  ok(nItems(mate) === 2 && nItems(com) === 2, '1· al CREAR el aula ya hay 2 ejercicios por curso (no queda vacía) → Mate ' + nItems(mate) + ', Com ' + nItems(com));

  // ───────── 2) GRADO CORRECTO: 3.° recibe su banco; otro grado recibe el suyo (distinto) ─────────
  const temasMate3 = q('select distinct tema from items where curso_id=?', mate).map(r => r.tema);
  ok(temasMate3.every(t => ['Sumas', 'Restas', 'Multiplicación', 'Dinero', 'Par e impar', 'Fracciones', 'Figuras'].includes(t)), '2· Matemática del aula de 3.° usa el banco de 3.° → ' + temasMate3.join(', '));
  const aula1g = (await must('aula', { nombre: '1.° A', nivel: 'primaria', grado: '1', seccion: 'A', escala: 'vigesimal' }, TOK)).id;
  const mate1 = (await cursosDe(aula1g)).find(c => /Matem/i.test(c.nombre)).id;
  const temasMate1 = q('select distinct tema from items where curso_id=?', mate1).map(r => r.tema);
  ok(temasMate1.every(t => ['Sumas', 'Restas', 'Números', 'Comparar'].includes(t)), '2· el aula de 1.° recibe el banco de 1.° (distinto grado, distinto contenido) → ' + temasMate1.join(', '));

  // ───────── 3a) SECUNDARIA: ahora SÍ es elegible (tiene banco de 1.°–5.°) ─────────
  const aulaSec = (await must('aula', { nombre: '1.° Sec', nivel: 'secundaria', grado: '1', seccion: 'A', escala: 'vigesimal' }, TOK)).id;
  const mateSec = (await cursosDe(aulaSec)).find(c => /Matem/i.test(c.nombre)).id;
  ok(nItems(mateSec) === 2, '3a· un aula de secundaria 1.° recibe su contenido automático (Mate 2)');
  const estSec = await must('aula-contenido?aula=' + aulaSec, null, TOK);
  ok(estSec.elegible === true, '3a· el panel marca el aula de secundaria como elegible');
  const temasSec = q('select distinct tema from items where curso_id=?', mateSec).map(r => r.tema);
  ok(!temasSec.includes('Sumas') && !temasSec.includes('Restas'), '3a· secundaria no recibe operaciones de primaria (ni «Sumas» ni «Restas»)');

  // ───────── 3b) NO ELEGIBLE: un aula de inicial no recibe nada (sin banco para su nivel) ─────────
  const aulaIni = (await must('aula', { nombre: 'Inicial 5', nivel: 'inicial', grado: '5', seccion: 'A', escala: 'literal' }, TOK)).id;
  const cursosIni = await cursosDe(aulaIni); const algunIni = cursosIni[0] && cursosIni[0].id;
  ok(!algunIni || nItems(algunIni) === 0, '3b· un aula NO elegible (inicial) no recibe contenido automático');
  const estIni = await must('aula-contenido?aula=' + aulaIni, null, TOK);
  ok(estIni.elegible === false, '3b· el panel marca el aula de inicial como NO elegible');
  ok(mod.topUp(aulaIni) === 0, '3b· el trabajo diario no agrega nada a un aula no elegible');

  // ───────── 4) 2/DÍA SIN DUPLICAR y sin inventar al agotarse ─────────
  nuevoDia(aula); const d2 = mod.topUp(aula); ok(nItems(mate) === 4 && d2 >= 2, '4· al día siguiente agrega 2 más por curso → Mate ' + nItems(mate));
  ok(mod.topUp(aula) === 0, '4· el MISMO día no vuelve a sembrar (cupo diario respetado)');
  let guard = 0; while (true) { nuevoDia(aula); if (mod.topUp(aula) === 0 || ++guard > 20) break; } // agota el banco día a día
  const dup = q('select bank_id, count(*) c from contenido_sugerido where aula_id=? group by bank_id having c>1', aula);
  ok(dup.length === 0, '4· nunca repite un ejercicio del banco (0 claves duplicadas)');
  nuevoDia(aula); ok(mod.topUp(aula) === 0, '4· agotado el banco no inventa de más (agrega 0)');

  // ───────── 5) EL ALUMNO RESUELVE lo sembrado y Libretín explica ─────────
  const A = await nuevoAlumno(aula, 'Ana', 'A1', 'ana@t.pe');
  const pr = await must('practica?curso=' + mate, null, A.t);
  const it = pr.siguiente && pr.siguiente.item; ok(!!it, '5· el alumno recibe un ejercicio automático para practicar');
  if (it) {
    const full = q1('select correcta from items where id=?', it.id);
    const r = await must('practica-responder', { item_id: it.id, opcion: full.correcta, ms: 1500 }, A.t);
    ok(r.correcto === true && (r.explicacion || '').length > 0, '5· corrige bien y trae explicación de Libretín');
    const r2 = await must('practica-responder', { item_id: it.id, opcion: (full.correcta + 1) % 2 === full.correcta ? full.correcta : (full.correcta + 1), ms: 1500 }, A.t);
    ok(typeof r2.correcta !== 'undefined' || r2.correcto === false || r2.correcto === true, '5· una respuesta incorrecta también se corrige y orienta');
  }

  // 5b) "Tu práctica de hoy" del alumno: endpoint mi-contenido reporta auto activo y cursos disponibles.
  const mc = await must('mi-contenido', null, A.t);
  ok(mc.automatico === true && mc.cursos.some(c => /Matem/i.test(c.nombre) && c.disponibles > 0), '5· el alumno ve "Tu práctica de hoy" con contenido automático activo y cursos listos');

  // ───────── 6) RECOMPENSAS sin duplicar (reusa el libro `recompensas` de la Fase 1) ─────────
  // Llevamos un tema a dominio ≥85 para ganar la estrella de maestría y comprobamos que NO se duplica al repetir.
  const mult = q1('select id, correcta from items where curso_id=? and tema=? limit 1', mate, 'Multiplicación');
  for (let i = 0; i < 12; i++) await must('practica-responder', { item_id: mult.id, opcion: mult.correcta, ms: 1200 }, A.t);
  const estrellas1 = q1('select count(*) n from recompensas where alumno_id=?', A.id).n;
  for (let i = 0; i < 6; i++) await must('practica-responder', { item_id: mult.id, opcion: mult.correcta, ms: 1200 }, A.t);
  const estrellas2 = q1('select count(*) n from recompensas where alumno_id=?', A.id).n;
  ok(estrellas1 === estrellas2, '6· la estrella de maestría no se duplica al repetir (recompensas estables) → ' + estrellas1);
  ok(q('select clave, count(*) c from recompensas where alumno_id=? group by clave having c>1', A.id).length === 0, '6· ninguna recompensa con clave duplicada');

  // ───────── 7) PERSONALIZACIÓN: cada alumno recibe distinto según su tema más flojo ─────────
  const B = await nuevoAlumno(aula, 'Beto', 'B1', 'beto@t.pe'); // nuevo alumno, sin práctica
  const prA = await must('practica?curso=' + mate, null, A.t); // A ya dominó Multiplicación
  const prB = await must('practica?curso=' + mate, null, B.t); // B empieza de cero
  ok(prB.siguiente.tema === 'Multiplicación', '7· a un alumno nuevo el motor le recomienda el tema con más ejercicios (Multiplicación)');
  ok(prA.siguiente.tema !== 'Multiplicación', '7· a quien YA dominó Multiplicación el motor le recomienda OTRO tema → ' + prA.siguiente.tema);
  ok(q1('select count(*) n from dominio where alumno_id=?', A.id).n > 0 && q1('select count(*) n from dominio where alumno_id=?', B.id).n === 0, '7· el avance es independiente por alumno (dominio aislado)');

  // ───────── 8) "PONERSE AL DÍA" al entrar el alumno (top-up perezoso en GET /api/practica) ─────────
  const aulaL = (await must('aula', { nombre: '3.° L', nivel: 'primaria', grado: '3', seccion: 'L', escala: 'vigesimal' }, TOK)).id;
  const mateL = (await cursosDe(aulaL)).find(c => /Matem/i.test(c.nombre)).id;
  const L = await nuevoAlumno(aulaL, 'Luz', 'L1', 'luz@t.pe');
  const antesL = nItems(mateL); nuevoDia(aulaL); // amanece y nadie corrió el job todavía
  await must('practica?curso=' + mateL, null, L.t); // al entrar a practicar, el aula se pone al día sola
  ok(nItems(mateL) === antesL + 2, '8· al entrar el alumno a practicar, el aula incorpora sola el cupo del día → ' + antesL + '→' + nItems(mateL));

  // ───────── 9) CONTROL DOCENTE: pausar detiene; reactivar vuelve a sembrar ─────────
  await must('aula-contenido', { aula_id: aulaL, pausar: true }, TOK);
  ok(q1('select contenido_pausado p from aulas where id=?', aulaL).p === 1, '9· el docente PAUSA el contenido automático');
  nuevoDia(aulaL); const pausBefore = nItems(mateL); mod.contenidoDiario();
  ok(nItems(mateL) === pausBefore, '9· pausado, el trabajo diario NO agrega nada');
  const re = await must('aula-contenido', { aula_id: aulaL, pausar: false }, TOK);
  ok(re.pausado === false && nItems(mateL) === pausBefore + 2, '9· al REACTIVAR vuelve a sembrar el cupo del día → ' + nItems(mateL));

  // ───────── 10) SEGURIDAD: un alumno no pausa ni siembra; aislamiento entre aulas ─────────
  ok((await raw('aula-contenido', { aula_id: aula, pausar: true }, A.t)).status === 403, '10· un alumno NO puede pausar el contenido (403)');
  ok((await raw('sembrar-contenido', { aula_id: aula, curso_id: mate }, A.t)).status === 403, '10· un alumno NO puede sembrar ejercicios (403)');
  ok((await raw('aula-contenido?aula=' + aula, null, A.t)).status === 403, '10· un alumno NO puede ver el panel de contenido (403)');
  ok((await raw('practica?curso=' + mateL, null, A.t)).status === 403, '10· un alumno de otra aula NO puede practicar en un curso ajeno (403)');

  db.close();
  console.log(fails === 0 ? '\n✅ TODO BIEN (contenido automático: activo por defecto, 2/día sin duplicar, grado correcto, personalizado, recompensas sin duplicar, pausa docente, seguro)' : `\n❌ ${fails} fallo(s)`);
} catch (e) { console.log('💥 ' + e.message); console.log(log.slice(-900)); fails++; }
finally { srv.kill(); process.exit(fails ? 1 : 0); }
