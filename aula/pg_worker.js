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
const { traducir } = require('./pg_dialecto');

function responder(obj, err) {
  let b = enc.encode(JSON.stringify(obj === undefined ? null : obj));
  if (b.length > cap) { b = enc.encode(JSON.stringify({ message: 'respuesta excede buffer (' + b.length + ' bytes)' })); err = 1; }
  bytes.set(b);
  ctl[1] = b.length;
  ctl[2] = err ? 1 : 0;
  Atomics.store(ctl, 0, 1);
  Atomics.notify(ctl, 0);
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
