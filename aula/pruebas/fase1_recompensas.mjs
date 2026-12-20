// Fase 1 · Recompensas persistentes: estrellas (tema dominado + sesión), rachas de días, y que NO se dupliquen al recargar.
// Reutiliza el motor adaptativo y logros(). BD temporal; para fijar estados exactos abrimos la misma BD con node:sqlite.
import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
const AULA = '/home/user/actualizaciones/aula';
const DATA = mkdtempSync(join(tmpdir(), 'f1-'));
const PORT = 39751, BASE = `http://127.0.0.1:${PORT}`;
const env = { ...process.env, PORT: String(PORT), AULA_DATA: DATA, DATA_DIR: DATA, AULA_SF_URL: '', AULA_IA_TOKEN: '', AULA_OWNER_EMAIL: 'd@t.pe', AULA_OWNER_PASS: 'x12345678' };
const srv = spawn('node', ['server.js'], { cwd: AULA, env, stdio: ['ignore', 'pipe', 'pipe'] });
let log = ''; srv.stdout.on('data', d => log += d); srv.stderr.on('data', d => log += d);
const wait = ms => new Promise(r => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { if (!c) { fails++; console.log('❌ ' + m); } else console.log('✅ ' + m); };
const api = async (p, body, tok) => { const h = { 'content-type': 'application/json' }; if (tok) h.authorization = 'Bearer ' + tok; const r = await fetch(BASE + '/api/' + p, { method: body ? 'POST' : 'GET', headers: h, body: body ? JSON.stringify(body) : undefined }); const t = await r.text(); let j; try { j = JSON.parse(t); } catch { j = t; } return { status: r.status, j }; };
const must = async (p, body, tok) => { const r = await api(p, body, tok); if (r.status >= 400) throw new Error(p + ' → ' + r.status + ' ' + JSON.stringify(r.j).slice(0, 140)); return r.j; };
const limaDay = n => { const d = new Date(Date.now() - 5 * 3600e3); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
try {
  for (let i = 0; i < 60; i++) { try { await fetch(BASE + '/api/inicio-config'); break; } catch {} await wait(100); }
  const TOK = (await must('registro', { nombre: 'Miss Ana', email: 'prof@t.pe', clave: 'clave1234', colegio: 'IE Santa Rosa', tipo: 'colegio' })).token;
  const prim = (await must('aula', { nombre: '3.° B', nivel: 'primaria', grado: '3', seccion: 'B', escala: 'vigesimal' }, TOK)).id;
  const mate = ((await must('aula?id=' + prim, null, TOK)).cursos.find(c => /Matem/i.test(c.nombre))).id;
  const db = new DatabaseSync(join(DATA, 'aula.db')); db.exec('PRAGMA busy_timeout=4000');
  // Esta prueba valida la MECÁNICA con un banco controlado: pausamos el contenido automático y limpiamos lo sembrado al crear el aula.
  db.prepare('update aulas set contenido_pausado=1 where id=?').run(prim);
  db.prepare('delete from items where curso_id in (select id from cursos where aula_id=?)').run(prim);
  db.prepare('delete from contenido_sugerido where aula_id=?').run(prim);
  const Camila = (await must('alumno', { aula_id: prim, nombres: 'Camila', apellidos: 'Fernández', codigo_inst: 'C01' }, TOK)).id;
  const Noe = (await must('alumno', { aula_id: prim, nombres: 'Noé', apellidos: 'Quispe', codigo_inst: 'N01' }, TOK)).id;
  const padre = (await must('aceptar', { t: (await must('invitar', { alumno_id: Camila, rol: 'padre' }, TOK)).token, email: 'victor@t.pe', clave: 'clave1234', nombre: 'Victor', acepto: true })).token;
  const padreNoe = (await must('aceptar', { t: (await must('invitar', { alumno_id: Noe, rol: 'padre' }, TOK)).token, email: 'noe@t.pe', clave: 'clave1234', nombre: 'Rosa', acepto: true })).token;
  // Banco de ejercicios: 6 ítems dif 5, tema «Sumas», correcta = 0
  for (let i = 0; i < 6; i++) await must('item', { curso_id: mate, tema: 'Sumas', tipo: 'multiple', dificultad: 5, enunciado: 'Cuánto es 7 + 5 (' + i + ')', opciones: ['12', '10', '11', '9'], correcta: 0 }, TOK);

  // Fijar el dominio de Camila en 84 para que el PRÓXIMO acierto cruce a ≥85 (estrella de tema)
  db.prepare("insert into dominio(alumno_id,curso_id,tema,valor,intentos,actualizado) values(?,?,?,?,?,datetime('now')) on conflict(alumno_id,curso_id,tema) do update set valor=excluded.valor").run(Camila, mate, 'Sumas', 84, 5);

  // 1) Estrella por dominar un tema (cruza 85) — una sola vez
  let sig = (await must('practica?alumno=' + Camila + '&curso=' + mate, null, padre)).siguiente;
  let r1 = await must('practica-responder', { alumno: Camila, item_id: sig.item.id, opcion: 0, ms: 4000 }, padre);
  ok(r1.correcto && r1.dominioDespues >= 85 && r1.estrellaTema === 1, '⭐ al dominar el tema (cruza 85) se otorga 1 estrella');
  sig = (await must('practica?alumno=' + Camila + '&curso=' + mate, null, padre)).siguiente;
  let r2 = await must('practica-responder', { alumno: Camila, item_id: sig.item.id, opcion: 0, ms: 3000 }, padre);
  ok(r2.estrellaTema === 0, 'no se vuelve a dar estrella por el mismo tema ya dominado');
  const nDom = db.prepare("select count(*) n from recompensas where alumno_id=? and tipo='dominio'").get(Camila).n;
  ok(nDom === 1, 'en la BD hay exactamente 1 estrella de tema (sin duplicar)');

  // 2) Estrella de sesión — idempotente por id de sesión (anti-recarga)
  const f1 = await must('practica-fin', { alumno: Camila, curso: mate, sesion: 'sesABC' }, padre);
  ok(f1.estrellaSesion === 1, '⭐ al completar la sesión se otorga 1 estrella');
  const f2 = await must('practica-fin', { alumno: Camila, curso: mate, sesion: 'sesABC' }, padre);
  ok(f2.estrellaSesion === 0, 'reenviar el MISMO id de sesión NO duplica (anti-recarga)');
  ok(f2.estrellas === f1.estrellas, 'el total de estrellas no cambió al reenviar');

  // 3) Persistencia + total visible para la familia (GET refuerzo), estable entre «recargas»
  const ref1 = await must('refuerzo?alumno=' + Camila, null, padre);
  ok(ref1.logros.estrellas >= 2, 'la familia ve las estrellas guardadas (≥2: tema + sesión) → ' + ref1.logros.estrellas);
  const ref2 = await must('refuerzo?alumno=' + Camila, null, padre);
  ok(ref2.logros.estrellas === ref1.logros.estrellas, 'las estrellas persisten igual en una segunda carga');

  // 4) Racha de días: hoy ya tiene intentos; agrego ayer y antier (consecutivos) → racha = 3
  for (const n of [-1, -2]) db.prepare('insert into intentos_item(alumno_id,item_id,correcto,ms,ts) values(?,?,?,?,?)').run(Camila, sig.item.id, 1, 1000, limaDay(n) + ' 12:00:00');
  db.prepare('insert into intentos_item(alumno_id,item_id,correcto,ms,ts) values(?,?,?,?,?)').run(Camila, sig.item.id, 1, 1000, limaDay(-6) + ' 12:00:00'); // día suelto antiguo
  const ref3 = await must('refuerzo?alumno=' + Camila, null, padre);
  ok(ref3.logros.rachaDias === 3, '🔥 racha de días consecutivos = 3 (hoy, ayer, antier) → ' + ref3.logros.rachaDias);
  ok(ref3.logros.mejorRachaDias >= 3, 'mejor racha de días ≥ 3');

  // 5) XP (puntos) y medallas siguen existiendo y no se rompieron
  ok(typeof ref3.logros.xp === 'number' && ref3.logros.total >= 11, 'puntos (XP) y medallas (insignias) intactos → total ' + ref3.logros.total);

  // 6) Seguridad: un padre de OTRO alumno no puede cerrar la sesión de Camila
  const sec = await api('practica-fin', { alumno: Camila, curso: mate, sesion: 'hack' }, padreNoe);
  ok(sec.status === 403, 'un padre ajeno NO puede otorgar/registrar recompensas de otro alumno (403)');

  // 7) Regresión: perfil del alumno responde con estrellas/rachas
  const perf = await must('perfil?alumno=' + Camila, null, padre);
  ok(perf.logros && typeof perf.logros.estrellas === 'number' && typeof perf.logros.rachaDias === 'number', 'perfil expone estrellas y racha');
  db.close();
} catch (e) { fails++; console.log('❌ EXCEPCIÓN: ' + e.message); }
finally {
  srv.kill(); await wait(150);
  console.log(fails ? `\n❌ FALLÓ (${fails})` : '\n✅ TODO BIEN (recompensas persistentes Fase 1)');
  if (fails && log) console.log('--- server log ---\n' + log.slice(-1800));
  process.exit(fails ? 1 : 0);
}
