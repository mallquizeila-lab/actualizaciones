// 📦 Copia los datos de ProfeTok de SQLite (aula.db) a Postgres/Supabase.
// Se corre UNA sola vez, en el VPS, con el esquema ya creado en Postgres (01_esquema_postgres.sql).
//
//   node --experimental-sqlite aula/migracion/copiar_a_postgres.mjs
//
// Lee el SQLite de  AULA_DATA/aula.db  (o el 1.er argumento) y escribe en Postgres usando:
//   AULA_PG_HOST  AULA_PG_PORT  AULA_PG_DB  AULA_PG_USER  AULA_PG_PASS  (AULA_PG_SSL=1 si aplica)
// No borra el SQLite: si algo sale mal, tu VPS sigue igual.
import { DatabaseSync } from 'node:sqlite';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url);
const { Client } = require('pg');
const { ID } = require('../pg_dialecto.js');

const AULA = dirname(dirname(fileURLToPath(import.meta.url)));
const E = process.env;
const DBFILE = process.argv[2] || join(E.AULA_DATA || join(AULA, 'data'), 'aula.db');

const pg = new Client({
  host: E.AULA_PG_HOST || '127.0.0.1', port: +(E.AULA_PG_PORT || 5432),
  database: E.AULA_PG_DB || 'profetok', user: E.AULA_PG_USER || 'postgres',
  password: E.AULA_PG_PASS || '', ssl: E.AULA_PG_SSL === '1' ? { rejectUnauthorized: false } : undefined,
});

const chunk = (a, n) => { const r = []; for (let i = 0; i < a.length; i += n) r.push(a.slice(i, i + n)); return r; };

(async () => {
  const sq = new DatabaseSync(DBFILE, { readOnly: true });
  await pg.connect();
  const tablas = sq.prepare("select name from sqlite_master where type='table' and name not like 'sqlite_%' order by name").all().map(r => r.name);
  let totalFilas = 0; const resumen = [];

  for (const t of tablas) {
    const cols = sq.prepare(`pragma table_info(${t})`).all().map(c => c.name);
    if (!cols.length) continue;
    const filas = sq.prepare(`select * from "${t}"`).all();
    if (!filas.length) { resumen.push(`${t}: 0`); continue; }
    const colList = cols.map(c => `"${c}"`).join(',');
    const overriding = ID.has(t) ? 'overriding system value ' : '';   // insertar id explícito en tablas de identidad
    // inserción por lotes (300 filas) para que sea rápido aunque haya muchos datos
    for (const lote of chunk(filas, 300)) {
      const vals = [], ph = [];
      lote.forEach((f, i) => {
        ph.push('(' + cols.map((_, j) => `$${i * cols.length + j + 1}`).join(',') + ')');
        for (const c of cols) { let v = f[c]; if (typeof v === 'bigint') v = Number(v); vals.push(v === undefined ? null : v); }
      });
      await pg.query(`insert into "${t}" (${colList}) ${overriding}values ${ph.join(',')}`, vals);
    }
    totalFilas += filas.length;
    resumen.push(`${t}: ${filas.length}`);
  }

  // reajustar las secuencias de id para que los próximos inserts no choquen
  for (const t of tablas) {
    if (!ID.has(t)) continue;
    await pg.query(`select setval(pg_get_serial_sequence('${t}','id'), coalesce((select max(id) from "${t}"),1), (select count(*)>0 from "${t}"))`);
  }

  // verificación: contar filas en ambos lados
  console.log('\n=== Copia terminada ===');
  let okTodo = true;
  for (const t of tablas) {
    const a = sq.prepare(`select count(*) n from "${t}"`).get().n;
    const b = (await pg.query(`select count(*)::int n from "${t}"`)).rows[0].n;
    if (a !== b) { okTodo = false; console.log(`  ❌ ${t}: SQLite ${a} ≠ Postgres ${b}`); }
  }
  console.log(`Tablas: ${tablas.length} · filas copiadas: ${totalFilas}`);
  console.log(okTodo ? '✅ Todas las tablas coinciden en cantidad de filas.' : '❌ Hay diferencias (revisa arriba).');
  sq.close(); await pg.end();
  process.exit(okTodo ? 0 : 1);
})().catch(e => { console.error('ERROR:', e.message); process.exit(1); });
