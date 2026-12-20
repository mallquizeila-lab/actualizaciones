// Juegos educativos (Fase 3): Carrera Matemática, Memoria y Desafío Relámpago.
// Verifica: disponibilidad por grado, cálculo correcto, 1 estrella/juego/día (sin duplicar),
// Relámpago usa el banco real y suma XP (intentos_item) sin duplicar, y el aislamiento entre aulas.
import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
const AULA = '/home/user/actualizaciones/aula';
const DATA = mkdtempSync(join(tmpdir(), 'jue-'));
const PORT = 39817, BASE = `http://127.0.0.1:${PORT}`;
const env = { ...process.env, PORT: String(PORT), AULA_DATA: DATA, DATA_DIR: DATA, AULA_SF_URL: '', AULA_IA_TOKEN: '', AULA_OWNER_EMAIL: 'd@t.pe', AULA_OWNER_PASS: 'x12345678' };
const srv = spawn('node', ['server.js'], { cwd: AULA, env, stdio: ['ignore', 'pipe', 'pipe'] });
let log = ''; srv.stdout.on('data', d => log += d); srv.stderr.on('data', d => log += d);
const wait = ms => new Promise(r => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { if (!c) { fails++; console.log('❌ ' + m); } else console.log('✅ ' + m); };
const raw = async (p, body, tok) => { const h = { 'content-type': 'application/json' }; if (tok) h.authorization = 'Bearer ' + tok; const r = await fetch(BASE + '/api/' + p, { method: body ? 'POST' : 'GET', headers: h, body: body ? JSON.stringify(body) : undefined }); let j; try { j = JSON.parse(await r.text()); } catch { j = null; } return { status: r.status, j }; };
const must = async (p, body, tok) => { const r = await raw(p, body, tok); if (r.status >= 400) throw new Error(p + ' → ' + r.status + ' ' + JSON.stringify(r.j).slice(0, 160)); return r.j; };
// Resuelve "a OP b" con los símbolos que usa el servidor.
const calc = t => { const m = String(t).match(/^(\d+)\s*([+\u2212\u00d7\u00f7])\s*(\d+)$/); if (!m) return NaN; const a = +m[1], b = +m[3]; return { '+': a + b, '\u2212': a - b, '\u00d7': a * b, '\u00f7': a / b }[m[2]]; };
try {
  for (let i = 0; i < 60; i++) { try { await fetch(BASE + '/api/inicio-config'); break; } catch {} await wait(100); }
  const TOK = (await must('registro', { nombre: 'Miss Ana', email: 'prof@t.pe', clave: 'clave1234', colegio: 'IE', tipo: 'colegio' })).token;
  const aula = (await must('aula', { nombre: '3.° A', nivel: 'primaria', grado: '3', seccion: 'A', escala: 'vigesimal' }, TOK)).id;
  const cursos = (await must('aula?id=' + aula, null, TOK)).cursos;
  const mate = cursos.find(c => /Matem/i.test(c.nombre)).id;
  await must('sembrar-contenido', { aula_id: aula, curso_id: mate, n: 8 }, TOK); // banco curado completo de Matemática 3.° (para Relámpago por curso)
  const Ana = (await must('alumno', { aula_id: aula, nombres: 'Ana', apellidos: 'R', codigo_inst: 'A1' }, TOK)).id;
  const aTok = (await must('aceptar', { t: (await must('invitar', { alumno_id: Ana, rol: 'alumno' }, TOK)).token, email: 'ana@t.pe', clave: 'alumno1234', nombre: 'Ana', acepto: true })).token;
  const db = new DatabaseSync(join(DATA, 'aula.db')); db.exec('PRAGMA busy_timeout=8000');
  const q1 = (s, ...a) => db.prepare(s).get(...a);

  // 1) Panorama
  const pan = await must('juegos', null, aTok);
  ok(pan.grado === '3' && pan.juegos.carrera.disponible && pan.juegos.memoria.disponible, '1· panorama de juegos con grado real y Carrera/Memoria disponibles');
  ok(pan.juegos.relampago.disponible === true && pan.juegos.relampago.cursos.some(c => /Matem/i.test(c.nombre)), '1· Relámpago disponible porque el banco automático ya tiene ejercicios');

  // 2) Carrera Matemática: resolver TODO bien → estrella (≥10 aciertos)
  const ini = await must('juego/carrera-inicio', {}, aTok);
  ok(ini.ronda && ini.problemas.length === 24 && ini.problemas.every(p => !('res' in p)), '2· Carrera entrega 24 operaciones SIN revelar la respuesta');
  const resp = ini.problemas.map(p => ({ i: p.i, r: calc(p.texto) }));
  ok(resp.every(x => Number.isFinite(x.r)), '2· todas las operaciones de Carrera son válidas y calculables');
  const fin = await must('juego/carrera-fin', { ronda: ini.ronda, respuestas: resp, ms: 30000 }, aTok);
  ok(fin.aciertos === 24 && fin.total === 24, '2· el servidor califica Carrera (24/24) → ' + fin.aciertos + '/' + fin.total);
  ok(fin.estrella === 1, '2· gana 1 estrella por buen desempeño en Carrera');

  // 3) Una respuesta mal → se refleja; y la ronda no se puede reusar
  const ini2 = await must('juego/carrera-inicio', {}, aTok);
  const resp2 = ini2.problemas.map((p, k) => ({ i: p.i, r: k === 0 ? calc(p.texto) + 1 : calc(p.texto) }));
  const fin2 = await must('juego/carrera-fin', { ronda: ini2.ronda, respuestas: resp2, ms: 25000 }, aTok);
  ok(fin2.aciertos === 23, '3· una respuesta equivocada se cuenta como error → ' + fin2.aciertos + '/24');
  ok(fin2.estrella === 0, '3· la estrella de Carrera NO se duplica el mismo día (cupo diario)');
  ok((await raw('juego/carrera-fin', { ronda: ini2.ronda, respuestas: resp2, ms: 25000 }, aTok)).status >= 400, '3· una ronda ya usada no se puede volver a enviar');

  // 4) Memoria
  const mem = await must('juego/memoria', null, aTok);
  ok(mem.pares.length === 6 && mem.pares.every(p => p.a && p.b), '4· Memoria entrega 6 parejas operación↔resultado');
  const mf = await must('juego/memoria-fin', { parejas: 6, movimientos: 9, ms: 40000 }, aTok);
  ok(mf.puntaje > 0 && mf.estrella === 1, '4· completar Memoria da puntaje y 1 estrella');
  ok((await must('juego/memoria-fin', { parejas: 6, movimientos: 9, ms: 40000 }, aTok)).estrella === 0, '4· la estrella de Memoria no se duplica el mismo día');
  ok((await raw('juego/memoria-fin', { parejas: 2, movimientos: 3, ms: 1000 }, aTok)).status >= 400, '4· un juego incompleto se rechaza');

  // 5) Relámpago usa el banco REAL y suma XP (intentos_item) sin duplicar
  const rel = await must('juego/relampago?curso=' + mate, null, aTok);
  ok(rel.suficiente && rel.preguntas.length >= 3 && rel.preguntas.every(p => !('correcta' in p)), '5· Relámpago entrega preguntas del banco SIN la respuesta correcta');
  const respuestas = rel.preguntas.map(p => { const it = q1('select correcta from items where id=?', p.id); return { item_id: p.id, opcion: it.correcta }; });
  const intAntes = q1('select count(*) n from intentos_item where alumno_id=?', Ana).n;
  const rf = await must('juego/relampago-fin', { curso_id: mate, respuestas, ms: 20000 }, aTok);
  ok(rf.aciertos === respuestas.length && rf.detalle.every(d => d.correcto && d.explicacion !== undefined), '5· el servidor califica Relámpago y trae la explicación de cada ejercicio');
  ok(rf.estrella === 1, '5· gana 1 estrella por acertar la mayoría en Relámpago');
  const intDespues = q1('select count(*) n from intentos_item where alumno_id=?', Ana).n;
  ok(intDespues === intAntes + respuestas.length, '5· Relámpago registra la práctica (suma XP y racha vía intentos_item)');
  const distAntes = q1('select count(distinct item_id) n from intentos_item where alumno_id=? and correcto=1', Ana).n;
  await must('juego/relampago-fin', { curso_id: mate, respuestas, ms: 20000 }, aTok); // repetir los MISMOS ejercicios
  const distDespues = q1('select count(distinct item_id) n from intentos_item where alumno_id=? and correcto=1', Ana).n;
  ok(distDespues === distAntes, '5· repetir Relámpago NO infla el XP (cuenta ejercicios distintos)');

  // 6) Seguridad / aislamiento entre aulas
  const aula2 = (await must('aula', { nombre: '3.° B', nivel: 'primaria', grado: '3', seccion: 'B', escala: 'vigesimal' }, TOK)).id;
  const mate2 = (await must('aula?id=' + aula2, null, TOK)).cursos.find(c => /Matem/i.test(c.nombre)).id;
  ok((await raw('juego/relampago?curso=' + mate2, null, aTok)).status === 403, '6· un alumno NO puede pedir Relámpago de un curso de otra aula (403)');
  const itemAjeno = q1('select id from items where curso_id=?', mate2).id;
  const rf3 = await must('juego/relampago-fin', { curso_id: mate, respuestas: [{ item_id: itemAjeno, opcion: 0 }], ms: 1000 }, aTok);
  ok(rf3.total === 0, '6· un ítem de otra aula se ignora al calificar Relámpago (aislamiento)');
  // Un desconocido (sin token) no juega
  ok((await raw('juegos', null, null)).status >= 400, '6· sin sesión no se accede a los juegos');

  db.close();
  console.log(fails === 0 ? '\n✅ TODO BIEN (juegos: 3 juegos, grado real, 1 estrella/día sin duplicar, XP sin inflar, aislados y seguros)' : `\n❌ ${fails} fallo(s)`);
} catch (e) { console.log('💥 ' + e.message); console.log(log.slice(-900)); fails++; }
finally { srv.kill(); process.exit(fails ? 1 : 0); }
