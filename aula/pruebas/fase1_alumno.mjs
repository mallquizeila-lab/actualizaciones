// Fase 1 · Prueba REAL con cuenta de ALUMNO (exigencia del socio): resolver 10 ejercicios de SU grado,
// recibir correcciones, ganar puntos y comprobar que el progreso queda guardado al VOLVER a iniciar sesión.
import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const AULA = '/home/user/actualizaciones/aula';
const DATA = mkdtempSync(join(tmpdir(), 'f1a-'));
const PORT = 39752, BASE = `http://127.0.0.1:${PORT}`;
const env = { ...process.env, PORT: String(PORT), AULA_DATA: DATA, DATA_DIR: DATA, AULA_SF_URL: '', AULA_IA_TOKEN: '', AULA_OWNER_EMAIL: 'd@t.pe', AULA_OWNER_PASS: 'x12345678' };
const srv = spawn('node', ['server.js'], { cwd: AULA, env, stdio: ['ignore', 'pipe', 'pipe'] });
let log = ''; srv.stdout.on('data', d => log += d); srv.stderr.on('data', d => log += d);
const wait = ms => new Promise(r => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { if (!c) { fails++; console.log('❌ ' + m); } else console.log('✅ ' + m); };
const must = async (p, body, tok) => { const h = { 'content-type': 'application/json' }; if (tok) h.authorization = 'Bearer ' + tok; const r = await fetch(BASE + '/api/' + p, { method: body ? 'POST' : 'GET', headers: h, body: body ? JSON.stringify(body) : undefined }); const t = await r.text(); let j; try { j = JSON.parse(t); } catch { j = t; } if (r.status >= 400) throw new Error(p + ' → ' + r.status + ' ' + JSON.stringify(j).slice(0, 140)); return j; };
try {
  for (let i = 0; i < 60; i++) { try { await fetch(BASE + '/api/inicio-config'); break; } catch {} await wait(100); }
  const TOK = (await must('registro', { nombre: 'Miss Ana', email: 'prof@t.pe', clave: 'clave1234', colegio: 'IE Santa Rosa', tipo: 'colegio' })).token;
  const prim = (await must('aula', { nombre: '3.° A', nivel: 'primaria', grado: '3', seccion: 'A', escala: 'vigesimal' }, TOK)).id;
  const mate = ((await must('aula?id=' + prim, null, TOK)).cursos.find(c => /Matem/i.test(c.nombre))).id;
  const Camila = (await must('alumno', { aula_id: prim, nombres: 'Camila', apellidos: 'Fernández', codigo_inst: 'C01' }, TOK)).id;
  // Banco de 12 ejercicios de 3.° (tema Sumas) con explicación → el motor servirá SOLO ejercicios de su curso/grado
  for (let i = 0; i < 12; i++) await must('item', { curso_id: mate, tema: 'Sumas', tipo: 'multiple', dificultad: 3, enunciado: `Suma ${7 + i} + 5`, opciones: [String(12 + i), String(10 + i), String(11 + i), String(9 + i)], correcta: 0, explicacion: `Sumamos ${7 + i} + 5 = ${12 + i}.` }, TOK);

  // Cuenta REAL de alumno (se vincula a Camila)
  const inv = (await must('invitar', { alumno_id: Camila, rol: 'alumno' }, TOK)).token;
  let alTok = (await must('aceptar', { t: inv, email: 'camila@t.pe', clave: 'alumna1234', nombre: 'Camila', acepto: true })).token;

  // El alumno ve que es de 3.° (su grado) y que el curso servido es el suyo
  const pre = await must('refuerzo?alumno=' + Camila, null, alTok);
  ok(pre.aula.grado === '3', 'la cuenta de alumno está en su grado real (3.°)');
  const xp0 = pre.logros.xp;

  // Resolver 10 ejercicios de SU grado con correcciones
  let resueltos = 0, conExplicacion = 0, correctas = 0, cursoOK = 0;
  for (let n = 0; n < 10; n++) {
    const pr = await must('practica?curso=' + mate, null, alTok); // alumno: practica lo suyo (sin pasar alumno_id)
    if (pr.curso_id === mate) cursoOK++;
    const it = pr.siguiente && pr.siguiente.item; if (!it) break;
    const r = await must('practica-responder', { item_id: it.id, opcion: 0, ms: 2500 }, alTok);
    resueltos++; if (r.correcto) correctas++; if (r.explicacion && r.explicacion.length) conExplicacion++;
  }
  ok(resueltos === 10, 'el alumno resolvió 10 ejercicios → ' + resueltos);
  ok(cursoOK === 10, 'los 10 ejercicios eran de su curso/grado (Matemática 3.°)');
  ok(correctas === 10, 'recibió corrección automática en cada uno (10 correctas)');
  ok(conExplicacion === 10, 'Libretín explicó cada respuesta (corrección educativa)');
  await must('practica-fin', { curso: mate, sesion: 'ses-alumno-1' }, alTok);

  // Ganó puntos y estrellas (guardados)
  const post = await must('refuerzo?alumno=' + Camila, null, alTok);
  ok(post.logros.xp > xp0, `ganó puntos (XP ${xp0} → ${post.logros.xp})`);
  ok(post.logros.estrellas >= 1, 'ganó al menos 1 estrella ⭐ → ' + post.logros.estrellas);
  const xpGuardado = post.logros.xp, estGuardadas = post.logros.estrellas;

  // 🔁 VOLVER A INICIAR SESIÓN (token nuevo) y comprobar que el progreso quedó guardado
  await must('salir', {}, alTok);
  const relog = await must('entrar', { email: 'camila@t.pe', clave: 'alumna1234' });
  alTok = relog.token;
  ok(!!alTok && alTok, 'el alumno vuelve a iniciar sesión correctamente');
  const after = await must('refuerzo?alumno=' + Camila, null, alTok);
  ok(after.logros.xp === xpGuardado, `el progreso (XP) persiste tras re-login → ${after.logros.xp}`);
  ok(after.logros.estrellas === estGuardadas, `las estrellas persisten tras re-login → ${after.logros.estrellas}`);
  ok(after.stats.practicasRealizadas >= 10, 'quedan registradas sus prácticas → ' + after.stats.practicasRealizadas);
} catch (e) { fails++; console.log('❌ EXCEPCIÓN: ' + e.message); }
finally {
  srv.kill(); await wait(150);
  console.log(fails ? `\n❌ FALLÓ (${fails})` : '\n✅ TODO BIEN (alumno: 10 ejercicios, puntos y persistencia tras re-login)');
  if (fails && log) console.log('--- server log ---\n' + log.slice(-1800));
  process.exit(fails ? 1 : 0);
}
