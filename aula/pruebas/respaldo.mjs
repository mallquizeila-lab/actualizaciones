// 🛟 PRUEBA DE RESPALDO Y RESTAURACIÓN — ProfeTok (FASE 2).
//
// Demuestra, con datos FICTICIOS, que un respaldo cifrado se puede restaurar y que
// los datos quedan intactos — y que con la clave equivocada NO se puede restaurar.
// Reproduce exactamente el formato real de ProfeTok (nube.js): VACUUM INTO → gzip →
// AES-256-GCM (PTK1). No usa la nube ni internet; todo es local y desechable.
//
// Uso:  node --experimental-sqlite aula/pruebas/respaldo.mjs
//   · "✅ RESPALDO OK" y código 0  → el respaldo se restaura y los datos coinciden.
//   · "❌ FALLÓ"       y código 1  → revisar antes de confiar en los respaldos.

import { DatabaseSync } from 'node:sqlite';
import zlib from 'node:zlib';
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const AULA = dirname(dirname(fileURLToPath(import.meta.url)));
const require = createRequire(import.meta.url);
const { cifrar, descifrar } = require(join(AULA, 'nube.js'));

const DIR = mkdtempSync(join(tmpdir(), 'profetok-respaldo-'));
const CLAVE = 'mi-clave-de-respaldo-super-secreta';
let ok = 0, fallos = 0;
const paso = (n, fn) => { try { if (fn() === false) throw new Error('condición no cumplida'); ok++; console.log('  ✅ ' + n); } catch (e) { fallos++; console.log('  ❌ ' + n + ' → ' + (e.message || e)); } };

try {
  console.log('🛟 Prueba de respaldo y restauración\n');

  // 1) Base ORIGINAL con datos ficticios
  const origPath = join(DIR, 'aula.db');
  const db = new DatabaseSync(origPath);
  db.exec(`create table colegios(id integer primary key, nombre text, tipo text);
           create table alumnos(id integer primary key, colegio_id integer, nombres text, apellidos text);
           create table notas(id integer primary key, alumno_id integer, valor text);`);
  db.exec(`insert into colegios(nombre,tipo) values('Colegio Ficticio','colegio'),('Instituto Ficticio','instituto');`);
  const ins = db.prepare('insert into alumnos(colegio_id,nombres,apellidos) values(?,?,?)');
  for (let i = 1; i <= 500; i++) ins.run((i % 2) + 1, 'Alumno' + i, 'Apellido' + i);
  db.prepare('insert into notas(alumno_id,valor) values(?,?)').run(7, '18');
  const alumnosOrig = db.prepare('select count(*) n from alumnos').get().n;
  const notaOrig = db.prepare('select valor from notas where alumno_id=7').get().valor;
  db.close();

  // 2) ARMAR el respaldo igual que nube.js: VACUUM INTO → gzip → cifrar
  let encBuf;
  paso('Crear el respaldo cifrado (VACUUM INTO → gzip → AES-256-GCM)', () => {
    const db2 = new DatabaseSync(origPath);
    const tmp = join(DIR, 'vacuum.db'); db2.exec(`VACUUM INTO '${tmp.replace(/'/g, "''")}'`); db2.close();
    encBuf = cifrar(zlib.gzipSync(readFileSync(tmp), { level: 9 }), CLAVE);
    rmSync(tmp, { force: true });
    return encBuf.subarray(0, 4).toString() === 'PTK1' && encBuf.length > 100;
  });

  // 3) Es una COPIA EXTERNA creíble: la guardamos como archivo aparte (simula la descarga de la nube)
  const extPath = join(DIR, 'ProfeTok-respaldo-ficticio.db.gz.enc');
  paso('Guardar la copia externa (archivo .db.gz.enc)', () => { writeFileSync(extPath, encBuf); return readFileSync(extPath).length === encBuf.length; });

  // 4) La clave EQUIVOCADA no puede restaurar (prueba de que el cifrado protege de verdad)
  paso('Con la clave equivocada NO se puede restaurar', () => {
    try { descifrar(readFileSync(extPath), 'clave-incorrecta'); return false; } catch (e) { return true; }
  });

  // 5) RESTAURAR con la clave correcta → gunzip → base restaurada
  const restPath = join(DIR, 'aula-restaurada.db');
  paso('Restaurar con la clave correcta', () => {
    writeFileSync(restPath, zlib.gunzipSync(descifrar(readFileSync(extPath), CLAVE)));
    return readFileSync(restPath).length > 0;
  });

  // 6) Los datos restaurados COINCIDEN con el original
  paso('Los datos restaurados coinciden con el original', () => {
    const r = new DatabaseSync(restPath);
    const nAl = r.prepare('select count(*) n from alumnos').get().n;
    const nota = r.prepare('select valor from notas where alumno_id=7').get()?.valor;
    const nCol = r.prepare('select count(*) n from colegios').get().n;
    r.close();
    return nAl === alumnosOrig && nota === notaOrig && nCol === 2;
  });

  console.log('');
  if (fallos === 0) console.log(`✅ RESPALDO OK — ${ok} comprobaciones pasaron. El respaldo se restaura y los datos quedan intactos.`);
  else console.log(`❌ FALLÓ — ${fallos} problema(s) de ${ok + fallos}.`);
} catch (e) {
  console.log('\n❌ FALLÓ — error inesperado: ' + (e.message || e)); fallos = fallos || 1;
} finally {
  try { rmSync(DIR, { recursive: true, force: true }); } catch (e) {}
  process.exit(fallos ? 1 : 0);
}
