'use strict';
// Worker del puente Postgres: recibe {tipo, sql, args}, traduce el SQL de SQLite a Postgres,
// ejecuta con `pg` y devuelve el resultado por SharedArrayBuffer + Atomics.notify.
const { workerData, parentPort } = require('worker_threads');
const { Pool, types } = require('pg');
const { cfg, ctlSAB, dataSAB, cap } = workerData;
const ctl = new Int32Array(ctlSAB);
const bytes = new Uint8Array(dataSAB);
const enc = new TextEncoder();

// Los enteros grandes (int8) y numeric vienen como string en pg; ProfeTok los usa como Number.
types.setTypeParser(20, v => v === null ? null : parseInt(v, 10));     // int8/bigint
types.setTypeParser(1700, v => v === null ? null : parseFloat(v));     // numeric

const pool = new Pool(cfg);

// Tablas con columna `id` autogenerada (para RETURNING id -> lastInsertRowid).
// Lista autoritativa: information_schema.columns donde id es_identity=YES.
const ID = new Set(('alumnos asistente auditoria aulas avisos campanas ch_trabajos colegios comunicados ' +
  'contactos contenido_sugerido correcciones cursos cursos_colegio envios esp_curso esp_especialidad ' +
  'esp_modulo evaluaciones eventos eventos_fam examenes horario incidencias int_muros int_piz_ops ' +
  'int_pizarras int_posts intentos_item items juego_resultados justificaciones mensajes mensualidades ' +
  'notas_voz opiniones pagos push_subs recados recompensas recursos_interactivos saldo_mov seguimiento ' +
  'suscripciones tareas testimonios usuarios').split(' '));

function responder(obj, err) {
  let b = enc.encode(JSON.stringify(obj === undefined ? null : obj));
  if (b.length > cap) { b = enc.encode(JSON.stringify({ message: 'respuesta excede buffer (' + b.length + ' bytes)' })); err = 1; }
  bytes.set(b);
  ctl[1] = b.length;
  ctl[2] = err ? 1 : 0;
  Atomics.store(ctl, 0, 1);
  Atomics.notify(ctl, 0);
}

// ---------- traductor SQLite -> Postgres ----------
function fecha(base) { return "to_char(" + base + ",'YYYY-MM-DD HH24:MI:SS')"; }
function modExpr(base, mod) {   // aplica un modificador tipo SQLite ('-5 hours') a una expresión
  const m = String(mod).match(/([+-]?\d+)\s*(day|hour|month|year|minute|second)s?/i);
  if (!m) return base;
  const n = parseInt(m[1], 10), u = m[2].toLowerCase() + 's';
  return "(" + base + " " + (n < 0 ? '-' : '+') + " interval '" + Math.abs(n) + " " + u + "')";
}
const nowMod = mod => modExpr('now()', mod);
// max(a,b)/min(a,b) de SQLite son escalares; en Postgres eso es greatest()/least().
// max(x)/min(x) con un solo argumento siguen siendo agregados (se dejan igual). Respeta paréntesis anidados.
function convMaxMin(s) {
  let out = '';
  for (let i = 0; i < s.length;) {
    const m = /^(max|min)(\s*)\(/i.exec(s.slice(i));
    if (m && !/[A-Za-z0-9_]/.test(out.slice(-1))) {
      const fn = m[1].toLowerCase(), abrir = i + m[0].length - 1;
      let d = 0, j = abrir, comas = 0;
      for (; j < s.length; j++) { const c = s[j]; if (c === '(') d++; else if (c === ')') { d--; if (d === 0) break; } else if (c === ',' && d === 1) comas++; }
      const dentro = convMaxMin(s.slice(abrir + 1, j));
      out += (comas >= 1 ? (fn === 'max' ? 'greatest' : 'least') : m[1]) + '(' + dentro + ')';
      i = j + 1;
    } else { out += s[i]; i++; }
  }
  return out;
}

function traducir(sql, tipo) {
  let s = sql;

  const ignore = /\binsert\s+or\s+ignore\b/i.test(s);
  s = s.replace(/\binsert\s+or\s+ignore\s+into\b/ig, 'insert into');
  s = s.replace(/\binsert\s+or\s+replace\s+into\b/ig, 'insert into');   // caso raro (auto_envios)

  // group_concat(x [, sep]) -> string_agg(x::text, ','|sep)
  s = s.replace(/group_concat\s*\(\s*([^(),]+?)\s*,\s*('[^']*')\s*\)/ig, 'string_agg($1::text, $2)');
  s = s.replace(/group_concat\s*\(\s*([^(),]+?)\s*\)/ig, "string_agg($1::text, ',')");

  // date('now'[, modif]) -> texto 'YYYY-MM-DD' (SQLite devuelve solo fecha)
  s = s.replace(/\bdate\(\s*'now'\s*,\s*'start of month'\s*\)/ig, "to_char(date_trunc('month', now()),'YYYY-MM-DD')");
  s = s.replace(/\bdate\(\s*'now'\s*,\s*'([^']*)'\s*\)/ig, (_, mod) => "to_char(" + nowMod(mod) + ",'YYYY-MM-DD')");
  s = s.replace(/\bdate\(\s*'now'\s*\)/ig, "to_char(now(),'YYYY-MM-DD')");
  // date(columna, '-5 hours') y date(columna) -> texto 'YYYY-MM-DD' (columna, no 'now')
  s = s.replace(/\bdate\(\s*([^,'()]+?)\s*,\s*'([^']*)'\s*\)/ig, (_, ex, mod) => "to_char(" + modExpr('(' + ex + ')::timestamp', mod) + ",'YYYY-MM-DD')");
  s = s.replace(/\bdate\(\s*([^,'()]+?)\s*\)/ig, "to_char(($1)::timestamp,'YYYY-MM-DD')");

  // fechas: datetime('now'[, '±N unidad']) y julianday(...) -> texto 'YYYY-MM-DD HH24:MI:SS' (orden léxico = SQLite)
  s = s.replace(/datetime\(\s*'now'\s*,\s*'([^']*)'\s*\)/ig, (_, mod) => fecha(nowMod(mod)));
  s = s.replace(/datetime\(\s*'now'\s*\)/ig, fecha('now()'));
  s = s.replace(/julianday\(\s*'now'\s*,\s*'([^']*)'\s*\)/ig, (_, mod) => fecha(nowMod(mod)));
  s = s.replace(/julianday\(\s*'now'\s*\)/ig, fecha('now()'));
  s = s.replace(/julianday\(\s*([^()']+?)\s*\)/ig, '$1');               // julianday(col) -> col (texto, compara léxico)

  // LIKE insensible a mayúsculas como en SQLite
  s = s.replace(/\blike\b/ig, 'ilike');

  // rowid (orden de inserción en SQLite) -> id (la columna identidad en Postgres)
  s = s.replace(/\browid\b/ig, 'id');

  // max/min escalares (2+ argumentos) -> greatest/least
  s = convMaxMin(s);

  // marcadores ? -> $1, $2, ...
  let i = 0;
  s = s.replace(/\?/g, () => '$' + (++i));

  // RETURNING id y ON CONFLICT para run-insert
  let returning = false;
  if (tipo === 'run') {
    const mi = s.match(/^\s*insert\s+into\s+"?([a-z_][a-z0-9_]*)"?/i);
    const esIdTable = mi && ID.has(mi[1].toLowerCase());
    if (ignore && !/on conflict/i.test(s)) s += ' on conflict do nothing';
    if (esIdTable && !/returning/i.test(s)) { s += ' returning id'; returning = true; }
  } else if (ignore && !/on conflict/i.test(s)) {
    s += ' on conflict do nothing';
  }

  return { text: s, returning };
}

parentPort.on('message', async ({ tipo, sql, args }) => {
  try {
    const { text, returning } = traducir(sql, tipo);
    const res = await pool.query(text, args || []);
    if (tipo === 'all') responder(res.rows, 0);
    else if (tipo === 'get') responder(res.rows[0] === undefined ? null : res.rows[0], 0);
    else {
      const row = res.rows && res.rows[0];
      responder({ lastInsertRowid: returning && row ? row.id : undefined, changes: res.rowCount || 0 }, 0);
    }
  } catch (e) {
    responder({ message: e.message, code: e.code, sql }, 1);
  }
});

// Señal de "listo": probar la conexión antes de que el servidor empiece a atender.
pool.query('select 1').then(() => responder(null, 0)).catch(e => responder({ message: 'conexión: ' + e.message }, 1));
