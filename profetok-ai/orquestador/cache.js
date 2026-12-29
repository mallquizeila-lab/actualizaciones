'use strict';
// Caché anti-duplicados (Fase A) — evita repetir la misma llamada costosa.
// Clave = hash(mensajes + tarea). TTL configurable. En memoria (simple y S/0).
const crypto = require('crypto');

function clave(messages, tarea) {
  const h = crypto.createHash('sha256');
  h.update(tarea + '\n' + JSON.stringify(messages));
  return h.digest('hex').slice(0, 24);
}

function crearCache({ ttlMs = 10 * 60 * 1000, max = 500, ahora = Date.now } = {}) {
  const map = new Map(); // k -> { v, exp }
  function get(k) {
    const e = map.get(k);
    if (!e) return undefined;
    if (e.exp < ahora()) { map.delete(k); return undefined; }
    return e.v;
  }
  function set(k, v) {
    if (map.size >= max) { const first = map.keys().next().value; map.delete(first); }
    map.set(k, { v, exp: ahora() + ttlMs });
  }
  function size() { return map.size; }
  function limpiar() { map.clear(); }
  return { get, set, size, limpiar, clave };
}

module.exports = { crearCache, clave };
