// Fase 1 · Punto 3: las medallas se DESBLOQUEAN según condiciones reales (no están "siempre encendidas").
import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
const AULA = '/home/user/actualizaciones/aula';
const DATA = mkdtempSync(join(tmpdir(), 'f1m-'));
const PORT = 39782, BASE = `http://127.0.0.1:${PORT}`;
const env = { ...process.env, PORT: String(PORT), AULA_DATA: DATA, DATA_DIR: DATA, AULA_SF_URL: '', AULA_IA_TOKEN: '', AULA_OWNER_EMAIL: 'd@t.pe', AULA_OWNER_PASS: 'x12345678' };
const srv = spawn('node', ['server.js'], { cwd: AULA, env, stdio: ['ignore', 'pipe', 'pipe'] });
let log = ''; srv.stdout.on('data', d => log += d); srv.stderr.on('data', d => log += d);
const wait = ms => new Promise(r => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { if (!c) { fails++; console.log('❌ ' + m); } else console.log('✅ ' + m); };
const must = async (p, body, tok) => { const h = { 'content-type': 'application/json' }; if (tok) h.authorization = 'Bearer ' + tok; const r = await fetch(BASE + '/api/' + p, { method: body ? 'POST' : 'GET', headers: h, body: body ? JSON.stringify(body) : undefined }); const t = await r.text(); let j; try { j = JSON.parse(t); } catch { j = t; } if (r.status >= 400) throw new Error(p + ' → ' + r.status + ' ' + JSON.stringify(j).slice(0, 160)); return j; };
const lima = n => { const d = new Date(Date.now() - 5 * 3600e3); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const medalla = (lg, id) => (lg.insignias.find(i => i.id === id) || {}).logrado;
try {
  for (let i = 0; i < 60; i++) { try { await fetch(BASE + '/api/inicio-config'); break; } catch {} await wait(100); }
  const TOK = (await must('registro', { nombre: 'Miss Ana', email: 'prof@t.pe', clave: 'clave1234', colegio: 'IE Santa Rosa', tipo: 'colegio' })).token;
  const aula = (await must('aula', { nombre: '3.° A', nivel: 'primaria', grado: '3', seccion: 'A', escala: 'vigesimal' }, TOK)).id;
  const mate = ((await must('aula?id=' + aula, null, TOK)).cursos.find(c => /Matem/i.test(c.nombre))).id;
  const it = (await must('item', { curso_id: mate, tema: 'Sumas', tipo: 'multiple', dificultad: 2, enunciado: '1+1', opciones: ['2', '1', '3', '0'], correcta: 0, explicacion: 'dos' }, TOK)).id;
  const Ana = (await must('alumno', { aula_id: aula, nombres: 'Ana', apellidos: 'P', codigo_inst: 'A01' }, TOK)).id;
  const alTok = (await must('aceptar', { t: (await must('invitar', { alumno_id: Ana, rol: 'alumno' }, TOK)).token, email: 'ana@t.pe', clave: 'alumna1234', nombre: 'Ana', acepto: true })).token;

  // Estado inicial: sin estrellas ni racha → medallas NO desbloqueadas
  const l0 = (await must('perfil?alumno=' + Ana, null, alTok)).logros;
  ok(l0.estrellas === 0, 'inicio: 0 estrellas');
  ok(medalla(l0, 'coleccionista') === false, '3· «Coleccionista» BLOQUEADA con <5 estrellas');
  ok(medalla(l0, 'constancia') === false, '3· «Constancia» BLOQUEADA sin 3 días de práctica');

  // Cumplir condiciones REALES: 5 estrellas (libro mayor) + práctica en 3 días distintos
  const db = new DatabaseSync(join(DATA, 'aula.db')); db.exec('PRAGMA busy_timeout=5000');
  for (let k = 0; k < 5; k++) db.prepare('insert or ignore into recompensas(alumno_id,tipo,clave,valor) values(?,?,?,1)').run(Ana, 'dominio', 'dom|' + Ana + '|k' + k);
  for (const n of [0, -1, -2]) db.prepare('insert into intentos_item(alumno_id,item_id,correcto,ms,ts) values(?,?,?,?,?)').run(Ana, it, 1, 2000, lima(n) + ' 10:00:00');
  db.close();

  const l1 = (await must('perfil?alumno=' + Ana, null, alTok)).logros;
  ok(l1.estrellas === 5, 'ahora: 5 estrellas reales → ' + l1.estrellas);
  ok(l1.mejorRachaDias >= 3, 'ahora: racha de 3 días reales → ' + l1.mejorRachaDias);
  ok(medalla(l1, 'coleccionista') === true, '3· «Coleccionista» DESBLOQUEADA al llegar a 5 estrellas');
  ok(medalla(l1, 'constancia') === true, '3· «Constancia» DESBLOQUEADA con 3 días seguidos');

  console.log(fails === 0 ? '\n✅ TODO BIEN (medallas por condición real: bloqueadas → desbloqueadas)' : `\n❌ ${fails} fallo(s)`);
} catch (e) { console.log('💥 ' + e.message); console.log(log.slice(-800)); fails++; }
finally { srv.kill(); process.exit(fails ? 1 : 0); }
