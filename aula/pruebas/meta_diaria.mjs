// 🔥 Meta diaria + Racha (hábito estilo Duolingo). Verifica:
//  · la racha se mantiene con 1 actividad al día (práctica O juego), separada de la meta (3);
//  · cuenta días consecutivos correctamente (y una ausencia la corta), con mejor racha;
//  · la meta del día se cumple al llegar a 3 actividades;
//  · la semana devuelve 7 días con marca de actividad;
//  · aislamiento: una familia NO puede leer la meta de un alumno ajeno.
import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
const AULA = '/home/user/actualizaciones/aula';
const DATA = mkdtempSync(join(tmpdir(), 'meta-'));
const PORT = 39861, BASE = `http://127.0.0.1:${PORT}`;
const env = { ...process.env, PORT: String(PORT), AULA_DATA: DATA, DATA_DIR: DATA, AULA_SF_URL: '', AULA_IA_TOKEN: '', AULA_OWNER_EMAIL: 'd@t.pe', AULA_OWNER_PASS: 'x12345678' };
const srv = spawn('node', ['server.js'], { cwd: AULA, env, stdio: ['ignore', 'pipe', 'pipe'] });
let log = ''; srv.stdout.on('data', d => log += d); srv.stderr.on('data', d => log += d);
const wait = ms => new Promise(r => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { if (!c) { fails++; console.log('❌ ' + m); } else console.log('✅ ' + m); };
const raw = async (p, body, tok) => { const h = { 'content-type': 'application/json' }; if (tok) h.authorization = 'Bearer ' + tok; const r = await fetch(BASE + '/api/' + p, { method: body ? 'POST' : 'GET', headers: h, body: body ? JSON.stringify(body) : undefined }); let j; try { j = JSON.parse(await r.text()); } catch { j = null; } return { status: r.status, j }; };
const must = async (p, body, tok) => { const r = await raw(p, body, tok); if (r.status >= 400) throw new Error(p + ' → ' + r.status + ' ' + JSON.stringify(r.j).slice(0, 160)); return r.j; };
const calc = t => { const m = String(t).match(/^(\d+)\s*([+\u2212\u00d7\u00f7])\s*(\d+)$/); if (!m) return NaN; const a = +m[1], b = +m[3]; return { '+': a + b, '\u2212': a - b, '\u00d7': a * b, '\u00f7': a / b }[m[2]]; };
const limaDay = k => new Date(Date.now() - 5 * 3600e3 - (k || 0) * 864e5).toISOString().slice(0, 10);
try {
  for (let i = 0; i < 60; i++) { try { await fetch(BASE + '/api/inicio-config'); break; } catch {} await wait(100); }
  const TOK = (await must('registro', { nombre: 'Miss Ana', email: 'prof@t.pe', clave: 'clave1234', colegio: 'IE', tipo: 'colegio' })).token;
  const aula = (await must('aula', { nombre: '3.° A', nivel: 'primaria', grado: '3', seccion: 'A', escala: 'vigesimal' }, TOK)).id;
  const mate = (await must('aula?id=' + aula, null, TOK)).cursos.find(c => /Matem/i.test(c.nombre)).id;
  await must('sembrar-contenido', { aula_id: aula, curso_id: mate, n: 8 }, TOK);
  const Ana = (await must('alumno', { aula_id: aula, nombres: 'Ana', apellidos: 'R', codigo_inst: 'A1' }, TOK)).id;
  const aTok = (await must('aceptar', { t: (await must('invitar', { alumno_id: Ana, rol: 'alumno' }, TOK)).token, email: 'ana@t.pe', clave: 'alumno1234', nombre: 'Ana', acepto: true })).token;
  const Beto = (await must('alumno', { aula_id: aula, nombres: 'Beto', apellidos: 'S', codigo_inst: 'B1' }, TOK)).id;
  const bTok = (await must('aceptar', { t: (await must('invitar', { alumno_id: Beto, rol: 'alumno' }, TOK)).token, email: 'beto@t.pe', clave: 'alumno1234', nombre: 'Beto', acepto: true })).token;
  const papaBeto = (await must('aceptar', { t: (await must('invitar', { alumno_id: Beto, rol: 'padre' }, TOK)).token, email: 'papabeto@t.pe', clave: 'padre1234', nombre: 'Papá Beto', acepto: true })).token;
  const db = new DatabaseSync(join(DATA, 'aula.db')); db.exec('PRAGMA busy_timeout=8000');

  // 1) Baseline sin actividad
  let m = await must('mi-meta', null, aTok);
  ok(m.racha === 0 && m.hoy === 0 && m.hoyActivo === false, '1· baseline: racha 0, sin actividad hoy');
  ok(m.meta === 3 && m.metaCumplida === false, '2· meta=3 y aún no cumplida');
  ok(Array.isArray(m.semana) && m.semana.length === 7 && m.semana[6].hoy === true, '3· semana de 7 días, último = hoy');

  // 2) Aislamiento: el padre de Beto NO puede leer la meta de Ana; el alumno siempre lee solo la suya
  ok((await raw('mi-meta?alumno=' + Ana, null, papaBeto)).status === 403, '4· aislamiento: el padre de Beto NO lee la meta de Ana (403)');
  ok((await must('mi-meta?alumno=' + Beto, null, papaBeto)).alumno_id === Beto, '5· el padre sí lee la de su hijo');
  ok((await must('mi-meta?alumno=' + Ana, null, bTok)).alumno_id === Beto, '5b· el alumno ignora el parámetro y lee solo la suya (sin fuga)');

  // 3) Una sola actividad HOY (un juego) mantiene la racha
  const ini = await must('juego/carrera-inicio', { alumno_id: Ana }, aTok);
  await must('juego/carrera-fin', { alumno_id: Ana, ronda: ini.ronda, respuestas: ini.problemas.map(p => ({ i: p.i, r: calc(p.texto) })), ms: 30000 }, aTok);
  m = await must('mi-meta', null, aTok);
  ok(m.hoyActivo === true && m.racha === 1 && m.juegos >= 1, '6· con 1 juego hoy: racha=1 y hoy activo');

  // 4) Simular días previos consecutivos (ayer y antier) con práctica real → racha=3
  const it = db.prepare('select id from items where curso_id=? limit 1').get(mate).id;
  for (const k of [1, 2]) db.prepare('insert into intentos_item(alumno_id,item_id,correcto,ms,ts) values(?,?,?,?,?)').run(Ana, it, 1, 120, limaDay(k) + ' 12:00:00');
  m = await must('mi-meta', null, aTok);
  ok(m.racha === 3, '7· ayer + antier + hoy = racha 3 (1 actividad/día basta)');
  ok(m.mejorRacha >= 3, '8· mejor racha ≥ 3');
  ok(m.semana.filter(d => d.activo).length >= 3, '9· la semana marca los 3 días activos');

  // 5) Un hueco corta la racha actual pero no la mejor (día -4, sin -3)
  db.prepare('insert into intentos_item(alumno_id,item_id,correcto,ms,ts) values(?,?,?,?,?)').run(Ana, it, 1, 120, limaDay(4) + ' 12:00:00');
  m = await must('mi-meta', null, aTok);
  ok(m.racha === 3 && m.mejorRacha >= 3, '10· un día sin actividad NO alarga la racha actual (sigue 3)');

  // 6) Meta del día: llegar a 3 actividades hoy (1 juego + ≥2 ejercicios distintos por Relámpago)
  const rl = await must('juego/relampago?alumno=' + Ana + '&curso=' + mate, null, aTok);
  const resp = (rl.preguntas || []).slice(0, 4).map(p => ({ item_id: p.id, opcion: 0 }));
  await must('juego/relampago-fin', { alumno_id: Ana, curso_id: mate, respuestas: resp, ms: 9000 }, aTok);
  m = await must('mi-meta', null, aTok);
  ok(m.practica >= 2, '11· Relámpago suma práctica de hoy (ejercicios distintos)');
  ok(m.hoy >= 3 && m.metaCumplida === true, '12· meta del día cumplida al llegar a 3 actividades');

  // 7) 🛡️ Escudo de racha: se gana con 5 días de actividad y protege 1 día perdido
  const Carla = (await must('alumno', { aula_id: aula, nombres: 'Carla', apellidos: 'T', codigo_inst: 'C2' }, TOK)).id;
  // 5 días seguidos de actividad terminando ANTEAYER (today-6..today-2), FALTA ayer, hoy aún sin actividad
  for (const k of [6, 5, 4, 3, 2]) db.prepare('insert into intentos_item(alumno_id,item_id,correcto,ms,ts) values(?,?,?,?,?)').run(Carla, it, 1, 120, limaDay(k) + ' 12:00:00');
  let c = await must('mi-meta?alumno=' + Carla, null, TOK);
  ok(c.racha === 6, '13· el escudo cubre el día perdido: racha sigue (5 días + ayer protegido = 6)');
  ok(c.escudoUsado === true, '14· avisa que un escudo salvó la racha');
  ok(c.escudos === 0, '15· el escudo ganado (5 días = 1) quedó consumido');
  ok(db.prepare('select count(*) n from racha_escudo where alumno_id=?').get(Carla).n === 1, '16· el día protegido queda registrado (1)');
  c = await must('mi-meta?alumno=' + Carla, null, TOK);
  ok(c.racha === 6 && db.prepare('select count(*) n from racha_escudo where alumno_id=?').get(Carla).n === 1, '17· idempotente: recargar NO gasta otro escudo');

  // 8) Sin escudo suficiente, la racha se rompe
  const Dani = (await must('alumno', { aula_id: aula, nombres: 'Dani', apellidos: 'U', codigo_inst: 'D2' }, TOK)).id;
  db.prepare('insert into intentos_item(alumno_id,item_id,correcto,ms,ts) values(?,?,?,?,?)').run(Dani, it, 1, 120, limaDay(2) + ' 12:00:00'); // solo 1 día (anteayer)
  const d = await must('mi-meta?alumno=' + Dani, null, TOK);
  ok(d.escudos === 0 && d.racha === 0, '18· sin escudos (solo 1 día), faltar ayer rompe la racha');

  db.close();
  console.log(fails ? `\n❌ ${fails} fallo(s)` : '\n✅ TODO BIEN (meta diaria + escudo de racha: bajo esfuerzo, protección automática idempotente, aislada y segura)');
  srv.kill(); process.exit(fails ? 1 : 0);
} catch (e) { console.log('❌ ' + e.message + '\n' + log.slice(-900)); srv.kill(); process.exit(1); }
