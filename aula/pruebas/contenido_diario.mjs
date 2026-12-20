// Contenido diario (banco CNEB): apagado por defecto, siembra controlada, 2/día sin duplicar,
// grado correcto, el alumno puede resolver lo sembrado, y solo el staff lo activa.
import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const AULA = '/home/user/actualizaciones/aula';
const DATA = mkdtempSync(join(tmpdir(), 'cont-'));
const PORT = 39808, BASE = `http://127.0.0.1:${PORT}`;
const env = { ...process.env, PORT: String(PORT), AULA_DATA: DATA, DATA_DIR: DATA, AULA_SF_URL: '', AULA_IA_TOKEN: '', AULA_OWNER_EMAIL: 'd@t.pe', AULA_OWNER_PASS: 'x12345678' };
const srv = spawn('node', ['server.js'], { cwd: AULA, env, stdio: ['ignore', 'pipe', 'pipe'] });
let log = ''; srv.stdout.on('data', d => log += d); srv.stderr.on('data', d => log += d);
const wait = ms => new Promise(r => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { if (!c) { fails++; console.log('❌ ' + m); } else console.log('✅ ' + m); };
const raw = async (p, body, tok) => { const h = { 'content-type': 'application/json' }; if (tok) h.authorization = 'Bearer ' + tok; const r = await fetch(BASE + '/api/' + p, { method: body ? 'POST' : 'GET', headers: h, body: body ? JSON.stringify(body) : undefined }); let j; try { j = JSON.parse(await r.text()); } catch { j = null; } return { status: r.status, j }; };
const must = async (p, body, tok) => { const r = await raw(p, body, tok); if (r.status >= 400) throw new Error(p + ' → ' + r.status + ' ' + JSON.stringify(r.j).slice(0, 140)); return r.j; };
try {
  for (let i = 0; i < 60; i++) { try { await fetch(BASE + '/api/inicio-config'); break; } catch {} await wait(100); }
  const TOK = (await must('registro', { nombre: 'Miss Ana', email: 'prof@t.pe', clave: 'clave1234', colegio: 'IE', tipo: 'colegio' })).token;
  const aula = (await must('aula', { nombre: '3.° A', nivel: 'primaria', grado: '3', seccion: 'A', escala: 'vigesimal' }, TOK)).id;
  const cursos = (await must('aula?id=' + aula, null, TOK)).cursos;
  const mate = cursos.find(c => /Matem/i.test(c.nombre)).id, com = cursos.find(c => /Comunic/i.test(c.nombre)).id;

  // Instancia directa del módulo sobre la MISMA BD (para invocar el trabajo diario como lo haría el programador nocturno)
  const db = new DatabaseSync(join(DATA, 'aula.db')); db.exec('PRAGMA busy_timeout=8000');
  const q = (s, ...a) => db.prepare(s).all(...a), q1 = (s, ...a) => db.prepare(s).get(...a), run = (s, ...a) => db.prepare(s).run(...a);
  const mod = require(join(AULA, 'contenido_cneb.js')).crear({ db, q, q1, run });
  const nItems = cid => q1('select count(*) n from items where curso_id=?', cid).n;

  // 1) APAGADO POR DEFECTO: el aula nace con auto_contenido=0 y el trabajo diario no agrega nada
  ok(q1('select auto_contenido a from aulas where id=?', aula).a === 0, '1· el contenido diario nace APAGADO (auto_contenido=0)');
  ok(nItems(mate) === 0 && nItems(com) === 0, '1· sin activar, no hay ejercicios sembrados');
  const add0 = mod.contenidoDiario();
  ok(add0 === 0, '1· el trabajo diario NO agrega nada en aulas apagadas → ' + add0);

  // 2) SEGURIDAD: un alumno/padre no puede activar ni sembrar
  const Mia = (await must('alumno', { aula_id: aula, nombres: 'Mía', apellidos: 'R', codigo_inst: 'M1' }, TOK)).id;
  const alTok = (await must('aceptar', { t: (await must('invitar', { alumno_id: Mia, rol: 'alumno' }, TOK)).token, email: 'mia@t.pe', clave: 'alumna1234', nombre: 'Mía', acepto: true })).token;
  ok((await raw('aula-auto-contenido', { aula_id: aula, on: true }, alTok)).status === 403, '2· un alumno NO puede activar el contenido diario (403)');
  ok((await raw('sembrar-contenido', { aula_id: aula, curso_id: mate }, alTok)).status === 403, '2· un alumno NO puede sembrar ejercicios (403)');

  // 3) ACTIVAR (staff): enciende el interruptor y siembra 2 por curso de inmediato
  const act = await must('aula-auto-contenido', { aula_id: aula, on: true }, TOK);
  ok(act.auto_contenido === 1 && act.sembrados >= 2, '3· el docente activa el contenido diario → sembrados=' + act.sembrados);
  const mate1 = nItems(mate), com1 = nItems(com);
  ok(mate1 === 2 && com1 === 2, '3· al activar se siembran 2 ejercicios por curso → Mate ' + mate1 + ', Com ' + com1);

  // 4) GRADO CORRECTO: los temas sembrados son del banco de 3.° (p. ej. Multiplicación / Sinónimos)
  const temasMate = q('select distinct tema from items where curso_id=?', mate).map(r => r.tema);
  ok(temasMate.every(t => ['Sumas', 'Restas', 'Multiplicación', 'Dinero', 'Par e impar', 'Fracciones', 'Figuras'].includes(t)), '4· los ejercicios de Matemática son del banco de 3.° → ' + temasMate.join(', '));

  // 5) 2/DÍA SIN DUPLICAR: correr el trabajo varias veces agrega de a 2 y nunca repite
  mod.contenidoDiario(); // día 2
  const mate2 = nItems(mate);
  ok(mate2 === 4, '5· al día siguiente agrega 2 más (sin repetir) → Mate ' + mate2);
  let guard = 0; while (mod.contenidoDiario() > 0 && guard < 20) guard++; // hasta agotar el banco
  const dup = db.prepare('select bank_id, count(*) c from contenido_sugerido group by bank_id having c>1').all();
  ok(dup.length === 0, '5· nunca se duplica un ejercicio del banco (0 claves repetidas)');
  const itemsDup = db.prepare('select item_id, count(*) c from contenido_sugerido group by item_id having c>1').all();
  ok(itemsDup.length === 0, '5· cada ejercicio sembrado es único');
  ok(mod.contenidoDiario() === 0, '5· agotado el banco del curso, no inventa de más (agrega 0)');

  // 6) EL ALUMNO PUEDE RESOLVER lo sembrado (integra con el motor y corrige bien)
  const pr = await must('practica?curso=' + mate, null, alTok);
  const it = pr.siguiente && pr.siguiente.item; ok(!!it, '6· el alumno recibe un ejercicio sembrado para practicar');
  if (it) {
    const full = q1('select correcta from items where id=?', it.id);
    const r = await must('practica-responder', { item_id: it.id, opcion: full ? full.correcta : 0, ms: 1500 }, alTok);
    ok(r.correcto === true && (r.explicacion || '').length > 0, '6· el ejercicio corrige bien y trae explicación de Libretín');
  }

  // 7) PAQUETE INICIAL manual: sembrar hasta N de un curso (respeta el tope y el anti-duplicado)
  const aula2 = (await must('aula', { nombre: '4.° B', nivel: 'primaria', grado: '4', seccion: 'B', escala: 'vigesimal' }, TOK)).id;
  const mate4 = (await must('aula?id=' + aula2, null, TOK)).cursos.find(c => /Matem/i.test(c.nombre)).id;
  const paq = await must('sembrar-contenido', { aula_id: aula2, curso_id: mate4, n: 3 }, TOK);
  ok(paq.añadidos === 3, '7· «paquete inicial» siembra el número pedido → ' + paq.añadidos);
  const paq2 = await must('sembrar-contenido', { aula_id: aula2, curso_id: mate4, n: 3 }, TOK);
  ok(paq.añadidos + paq2.añadidos <= paq.disponibles, '7· no siembra más de lo que hay en el banco (sin duplicar)');

  db.close();
  console.log(fails === 0 ? '\n✅ TODO BIEN (contenido diario: apagado por defecto, 2/día sin duplicar, grado correcto, seguro)' : `\n❌ ${fails} fallo(s)`);
} catch (e) { console.log('💥 ' + e.message); console.log(log.slice(-800)); fails++; }
finally { srv.kill(); process.exit(fails ? 1 : 0); }
