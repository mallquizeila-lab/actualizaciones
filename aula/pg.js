'use strict';
// 🗄️ Puente SÍNCRONO a Postgres para ProfeTok.
// El servidor usa q()/q1()/run() de forma síncrona (como node:sqlite). Postgres es asíncrono,
// así que un worker corre el cliente `pg` y el hilo principal espera con Atomics (bloqueo real,
// mismo modelo de "una consulta a la vez" que ya tenía SQLite). Así NO hay que reescribir los
// ~230 endpoints: solo se cambian estas 3 funciones.
const { Worker } = require('worker_threads');
const path = require('path');

const CAP = 96 * 1024 * 1024;              // 96 MB para respuestas grandes (fotos en base64)
const ctlSAB = new SharedArrayBuffer(16);  // [0]=listo(0/1) [1]=largo [2]=error(0/1)
const dataSAB = new SharedArrayBuffer(CAP);
const ctl = new Int32Array(ctlSAB);
const bytes = new Uint8Array(dataSAB);
const dec = new TextDecoder();

let worker = null;

function esperar() {
  Atomics.wait(ctl, 0, 0);                 // bloquea hasta que el worker ponga ctl[0]=1
  const len = ctl[1], err = ctl[2];
  const txt = len ? dec.decode(bytes.subarray(0, len)) : '';
  ctl[0] = 0;                              // reset para la próxima consulta
  const r = txt ? JSON.parse(txt) : null;
  if (err) { const e = new Error(r && r.message || 'postgres'); e.pg = r; throw e; }
  return r;
}

function iniciar(cfg) {
  if (worker) return;
  cfg = cfg || {
    host: process.env.AULA_PG_HOST || '127.0.0.1',
    port: +(process.env.AULA_PG_PORT || 5432),
    database: process.env.AULA_PG_DB || 'profetok',
    user: process.env.AULA_PG_USER || 'postgres',
    password: process.env.AULA_PG_PASS || '',
    max: +(process.env.AULA_PG_POOL || 4),
    ssl: process.env.AULA_PG_SSL === '1' ? { rejectUnauthorized: false } : undefined,
  };
  worker = new Worker(path.join(__dirname, 'pg_worker.js'), { workerData: { cfg, ctlSAB, dataSAB, cap: CAP } });
  worker.on('error', e => { console.error('[pg_worker]', e && e.message); });
  esperar();                               // bloquea hasta la señal de "conexión lista"
}

function pedir(tipo, sql, args) {
  if (!worker) iniciar();
  worker.postMessage({ tipo, sql, args });
  return esperar();
}

module.exports = {
  iniciar,
  q:   (s, ...a) => pedir('all', s, a),
  q1:  (s, ...a) => pedir('get', s, a),
  run: (s, ...a) => pedir('run', s, a),
};
