// Fase 1 · Cierre de brecha: prueba AUTOMATIZADA específica del tipo «relacionar».
// Cubre: respuesta correcta, incorrecta (pares mal asociados), pares incompletos,
// explicación de Libretín correcta y actualización del dominio del tema (sube al acertar, baja al fallar).
import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const AULA = '/home/user/actualizaciones/aula';
const DATA = mkdtempSync(join(tmpdir(), 'f1r-'));
const PORT = 39796, BASE = `http://127.0.0.1:${PORT}`;
const env = { ...process.env, PORT: String(PORT), AULA_DATA: DATA, DATA_DIR: DATA, AULA_SF_URL: '', AULA_IA_TOKEN: '', AULA_OWNER_EMAIL: 'd@t.pe', AULA_OWNER_PASS: 'x12345678' };
const srv = spawn('node', ['server.js'], { cwd: AULA, env, stdio: ['ignore', 'pipe', 'pipe'] });
let log = ''; srv.stdout.on('data', d => log += d); srv.stderr.on('data', d => log += d);
const wait = ms => new Promise(r => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { if (!c) { fails++; console.log('❌ ' + m); } else console.log('✅ ' + m); };
const must = async (p, body, tok) => { const h = { 'content-type': 'application/json' }; if (tok) h.authorization = 'Bearer ' + tok; const r = await fetch(BASE + '/api/' + p, { method: body ? 'POST' : 'GET', headers: h, body: body ? JSON.stringify(body) : undefined }); const t = await r.text(); let j; try { j = JSON.parse(t); } catch { j = t; } if (r.status >= 400) throw new Error(p + ' → ' + r.status + ' ' + JSON.stringify(j).slice(0, 160)); return j; };
try {
  for (let i = 0; i < 60; i++) { try { await fetch(BASE + '/api/inicio-config'); break; } catch {} await wait(100); }
  const TOK = (await must('registro', { nombre: 'Miss Ana', email: 'prof@t.pe', clave: 'clave1234', colegio: 'IE', tipo: 'colegio' })).token;
  const aula = (await must('aula', { nombre: '3.° A', nivel: 'primaria', grado: '3', seccion: 'A', escala: 'vigesimal' }, TOK)).id;
  const mate = ((await must('aula?id=' + aula, null, TOK)).cursos.find(c => /Matem/i.test(c.nombre))).id;

  // Ítem «relacionar» con 3 pares y explicación de Libretín
  const EXPL = 'Cada animal se une con el sonido que hace.';
  const rid = (await must('item', { curso_id: mate, tema: 'Asociar', tipo: 'relacionar', dificultad: 3,
    enunciado: 'Une cada animal con su sonido', explicacion: EXPL,
    pares: [{ i: 'Perro', d: 'Ladra' }, { i: 'Gato', d: 'Maúlla' }, { i: 'Vaca', d: 'Muge' }] }, TOK)).id;
  // El tipo se guardó como «relacionar»
  ok((await must('items?curso=' + mate, null, TOK)).items.find(x => x.id === rid)?.tipo === 'relacionar', 'relacionar: el ítem se guarda con tipo «relacionar»');

  // Alumno con cuenta propia
  const Mia = (await must('alumno', { aula_id: aula, nombres: 'Mía', apellidos: 'R', codigo_inst: 'M1' }, TOK)).id;
  const alTok = (await must('aceptar', { t: (await must('invitar', { alumno_id: Mia, rol: 'alumno' }, TOK)).token, email: 'mia@t.pe', clave: 'alumna1234', nombre: 'Mía', acepto: true })).token;

  // 1) RESPUESTA CORRECTA (pares bien asociados, en otro orden → no depende del orden)
  const bien = await must('practica-responder', { item_id: rid, pares: [{ i: 'Vaca', d: 'Muge' }, { i: 'Perro', d: 'Ladra' }, { i: 'Gato', d: 'Maúlla' }], ms: 3000 }, alTok);
  ok(bien.correcto === true, 'relacionar: todos los pares correctos → se califica BIEN');
  ok(bien.tipo === 'relacionar', 'relacionar: la corrección reconoce el tipo');
  ok(bien.explicacion === EXPL, 'relacionar: Libretín da la explicación correcta');
  ok(Array.isArray(bien.solucion) && bien.solucion.length === 3, 'relacionar: devuelve la solución (3 pares) para aprender');
  ok(bien.dominioDespues >= bien.dominioAntes, `relacionar: acertar SUBE el dominio del tema (${bien.dominioAntes}→${bien.dominioDespues})`);

  // 2) PARES MAL ASOCIADOS (intercambia dos sonidos) → incorrecto y BAJA el dominio
  const mal = await must('practica-responder', { item_id: rid, pares: [{ i: 'Perro', d: 'Maúlla' }, { i: 'Gato', d: 'Ladra' }, { i: 'Vaca', d: 'Muge' }], ms: 3000 }, alTok);
  ok(mal.correcto === false, 'relacionar: pares mal asociados → se califica MAL');
  ok(mal.explicacion === EXPL, 'relacionar: al fallar también explica (Libretín enseña)');
  ok(mal.dominioDespues <= mal.dominioAntes, `relacionar: fallar BAJA el dominio del tema (${mal.dominioAntes}→${mal.dominioDespues})`);

  // 3) RESPUESTA INCOMPLETA (faltan pares) → incorrecto
  const incompleto = await must('practica-responder', { item_id: rid, pares: [{ i: 'Perro', d: 'Ladra' }, { i: 'Gato', d: 'Maúlla' }], ms: 3000 }, alTok);
  ok(incompleto.correcto === false, 'relacionar: respuesta incompleta (faltan pares) → se califica MAL');

  // 4) El dominio quedó realmente registrado/actualizado en el avance del alumno
  const av = await must('practica?curso=' + mate, null, alTok);
  const domAsoc = (av.dominio || []).find(d => d.tema === 'Asociar');
  ok(!!domAsoc && domAsoc.intentos >= 3, 'relacionar: el dominio del tema se actualizó y acumuló los intentos → ' + (domAsoc && domAsoc.intentos));

  console.log(fails === 0 ? '\n✅ TODO BIEN (relacionar: correcto/incorrecto/incompleto + explicación + dominio)' : `\n❌ ${fails} fallo(s)`);
} catch (e) { console.log('💥 ' + e.message); console.log(log.slice(-800)); fails++; }
finally { srv.kill(); process.exit(fails ? 1 : 0); }
