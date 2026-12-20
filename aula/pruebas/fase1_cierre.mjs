// Fase 1 · Prueba de CIERRE (puntos 5, 6 y 7 del socio):
//  5) el motor adaptativo recomienda el tema más flojo (y se ajusta cuando cambia el dominio)
//  6) el grado académico sale de la matrícula real (aula del alumno), con frontera entre aulas
//  7) las calificaciones y explicaciones de Libretín son correctas (multiple, vf y completar)
import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
const AULA = '/home/user/actualizaciones/aula';
const DATA = mkdtempSync(join(tmpdir(), 'f1c-'));
const PORT = 39771, BASE = `http://127.0.0.1:${PORT}`;
const env = { ...process.env, PORT: String(PORT), AULA_DATA: DATA, DATA_DIR: DATA, AULA_SF_URL: '', AULA_IA_TOKEN: '', AULA_OWNER_EMAIL: 'd@t.pe', AULA_OWNER_PASS: 'x12345678' };
const srv = spawn('node', ['server.js'], { cwd: AULA, env, stdio: ['ignore', 'pipe', 'pipe'] });
let log = ''; srv.stdout.on('data', d => log += d); srv.stderr.on('data', d => log += d);
const wait = ms => new Promise(r => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { if (!c) { fails++; console.log('❌ ' + m); } else console.log('✅ ' + m); };
const must = async (p, body, tok) => { const h = { 'content-type': 'application/json' }; if (tok) h.authorization = 'Bearer ' + tok; const r = await fetch(BASE + '/api/' + p, { method: body ? 'POST' : 'GET', headers: h, body: body ? JSON.stringify(body) : undefined }); const t = await r.text(); let j; try { j = JSON.parse(t); } catch { j = t; } if (r.status >= 400) throw new Error(p + ' → ' + r.status + ' ' + JSON.stringify(j).slice(0, 160)); return j; };
const tryp = async (p, body, tok) => { const h = { 'content-type': 'application/json' }; if (tok) h.authorization = 'Bearer ' + tok; const r = await fetch(BASE + '/api/' + p, { method: body ? 'POST' : 'GET', headers: h, body: body ? JSON.stringify(body) : undefined }); return r.status; };
const setDom = (db, aid, cid, tema, val) => db.prepare("insert into dominio(alumno_id,curso_id,tema,valor,intentos,actualizado) values(?,?,?,?,3,datetime('now')) on conflict(alumno_id,curso_id,tema) do update set valor=excluded.valor").run(aid, cid, tema, val);
try {
  for (let i = 0; i < 60; i++) { try { await fetch(BASE + '/api/inicio-config'); break; } catch {} await wait(100); }
  const TOK = (await must('registro', { nombre: 'Miss Ana', email: 'prof@t.pe', clave: 'clave1234', colegio: 'IE Santa Rosa', tipo: 'colegio' })).token;

  // Dos aulas de DISTINTO grado (para probar que el grado sale de la matrícula real)
  const a4 = (await must('aula', { nombre: '4.° B', nivel: 'primaria', grado: '4', seccion: 'B', escala: 'vigesimal' }, TOK)).id;
  const a2 = (await must('aula', { nombre: '2.° A', nivel: 'primaria', grado: '2', seccion: 'A', escala: 'vigesimal' }, TOK)).id;
  const mate4 = ((await must('aula?id=' + a4, null, TOK)).cursos.find(c => /Matem/i.test(c.nombre))).id;
  const mate2 = ((await must('aula?id=' + a2, null, TOK)).cursos.find(c => /Matem/i.test(c.nombre))).id;
  // Esta prueba valida la mecánica con un banco controlado: pausamos el contenido automático y limpiamos lo sembrado al crear las aulas.
  const db = new DatabaseSync(join(DATA, 'aula.db')); db.exec('PRAGMA busy_timeout=5000');
  for (const aid of [a4, a2]) { db.prepare('update aulas set contenido_pausado=1 where id=?').run(aid); db.prepare('delete from items where curso_id in (select id from cursos where aula_id=?)').run(aid); db.prepare('delete from contenido_sugerido where aula_id=?').run(aid); }

  // Banco en 4.°: tres temas con ejercicios + explicación
  const addM = (cid, tema, en, ops, correcta, expl) => must('item', { curso_id: cid, tema, tipo: 'multiple', dificultad: 3, enunciado: en, opciones: ops, correcta, explicacion: expl }, TOK);
  for (const t of ['Sumas', 'Restas', 'Fracciones']) for (let i = 0; i < 3; i++) await addM(mate4, t, `${t} ${i}`, ['A', 'B', 'C', 'D'], 0, `Explicación de ${t}.`);
  // Ítem en 2.° (otra aula) para probar la frontera
  const itemAjeno = (await addM(mate2, 'Sumas', 'Suma 1+1', ['2', '1', '3', '4'], 0, 'Uno más uno es dos.')).id;

  // Alumno matriculado en 4.°
  const Luis = (await must('alumno', { aula_id: a4, nombres: 'Luis', apellidos: 'Ramos', codigo_inst: 'L01' }, TOK)).id;
  const inv = (await must('invitar', { alumno_id: Luis, rol: 'alumno' }, TOK)).token;
  const alTok = (await must('aceptar', { t: inv, email: 'luis@t.pe', clave: 'alumno1234', nombre: 'Luis', acepto: true })).token;

  // ---------- 6) GRADO desde la matrícula real ----------
  const r = await must('refuerzo?alumno=' + Luis, null, alTok);
  ok(r.aula && r.aula.grado === '4', '6· el grado sale de la matrícula real del alumno → ' + (r.aula && r.aula.grado) + '.°');
  const cursoIds = (r.cursos || []).map(c => c.id);
  ok(cursoIds.includes(mate4) && !cursoIds.includes(mate2), '6· solo ve los cursos de SU aula (4.°), no los de otra aula (2.°)');
  ok((await tryp('practica-responder', { item_id: itemAjeno, opcion: 0, ms: 1000 }, alTok)) === 403, '6· no puede responder un ítem de otra aula/grado (403)');

  // ---------- 5) ADAPTATIVO recomienda el tema más flojo ----------
  setDom(db, Luis, mate4, 'Sumas', 88);
  setDom(db, Luis, mate4, 'Restas', 35);   // ← el más flojo
  setDom(db, Luis, mate4, 'Fracciones', 70);
  const p1 = await must('practica?curso=' + mate4, null, alTok);
  ok(p1.siguiente && p1.siguiente.tema === 'Restas', '5· recomienda el tema más flojo (Restas, 35) → ' + (p1.siguiente && p1.siguiente.tema));
  ok(/Restas/.test(p1.siguiente.porque || ''), '5· Libretín explica por qué eligió ese tema');
  // Si el alumno mejora Restas, el motor pasa al siguiente más flojo (Fracciones)
  setDom(db, Luis, mate4, 'Restas', 92);
  const p2 = await must('practica?curso=' + mate4, null, alTok);
  ok(p2.siguiente && p2.siguiente.tema === 'Fracciones', '5· al dominar Restas, recomienda el siguiente más flojo (Fracciones, 70) → ' + (p2.siguiente && p2.siguiente.tema));
  db.close();

  // ---------- 7) CALIFICACIÓN + EXPLICACIÓN correctas ----------
  // multiple: correcta index 2
  const mId = (await addM(mate4, 'Calif', '¿Capital del Perú?', ['Cusco', 'Arequipa', 'Lima', 'Trujillo'], 2, 'La capital del Perú es Lima.')).id;
  const good = await must('practica-responder', { item_id: mId, opcion: 2, ms: 2000 }, alTok);
  ok(good.correcto === true && good.correcta === 2, '7· multiple: respuesta correcta se califica BIEN');
  ok(good.explicacion === 'La capital del Perú es Lima.', '7· multiple: Libretín da la explicación correcta');
  ok(good.dominioDespues >= good.dominioAntes, '7· acertar SUBE el dominio (' + good.dominioAntes + '→' + good.dominioDespues + ')');
  const bad = await must('practica-responder', { item_id: mId, opcion: 0, ms: 2000 }, alTok);
  ok(bad.correcto === false && bad.correcta === 2, '7· multiple: respuesta incorrecta se califica MAL y señala la correcta');
  ok(bad.dominioDespues <= bad.dominioAntes, '7· fallar BAJA el dominio (' + bad.dominioAntes + '→' + bad.dominioDespues + ')');

  // verdadero/falso: correcta = Falso (1)
  const vId = (await must('item', { curso_id: mate4, tema: 'Calif', tipo: 'vf', correcta: 1, enunciado: 'El Sol gira alrededor de la Tierra', explicacion: 'Es la Tierra la que gira alrededor del Sol.' }, TOK)).id;
  ok((await must('practica-responder', { item_id: vId, opcion: 1, ms: 1500 }, alTok)).correcto === true, '7· vf: «Falso» correcto se califica BIEN');
  ok((await must('practica-responder', { item_id: vId, opcion: 0, ms: 1500 }, alTok)).correcto === false, '7· vf: «Verdadero» se califica MAL');

  // completar: respuesta "ocho" (tolerante a tildes/mayúsculas)
  const cId = (await must('item', { curso_id: mate4, tema: 'Calif', tipo: 'completar', respuesta: 'ocho', enunciado: '4 + 4 = ____', explicacion: 'Cuatro más cuatro es ocho.' }, TOK)).id;
  ok((await must('practica-responder', { item_id: cId, texto: ' Ocho ', ms: 1500 }, alTok)).correcto === true, '7· completar: «Ocho» (con mayúscula/espacios) se acepta');
  ok((await must('practica-responder', { item_id: cId, texto: 'nueve', ms: 1500 }, alTok)).correcto === false, '7· completar: «nueve» se califica MAL');

  console.log(fails === 0 ? '\n✅ TODO BIEN (cierre Fase 1: adaptativo + grado real + calificación/explicación)' : `\n❌ ${fails} fallo(s)`);
} catch (e) { console.log('💥 ' + e.message); console.log(log.slice(-800)); fails++; }
finally { srv.kill(); process.exit(fails ? 1 : 0); }
