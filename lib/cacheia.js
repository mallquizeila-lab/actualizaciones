// 💾 Caché de respuestas de Libretín (ahorro de IA) CON AISLAMIENTO.
//
// Idea: muchas peticiones pedagógicas son idénticas (p. ej. «sesión de fracciones, 3.° primaria»).
// Si ya la generamos, devolvemos la guardada y NO gastamos IA otra vez.
//
// Aislamiento (clave del diseño): la clave de caché es el hash del INPUT COMPLETO
// (tarea + mensajes exactos). Solo hay acierto con una entrada byte-idéntica. Como las
// herramientas que cacheamos solo mandan datos genéricos del currículo (tema, grado, área;
// SIN nombres ni datos de alumnos — Ley 29733), compartir esa respuesta no revela nada de
// ninguna institución. Además:
//   · Solo se cachean tareas de una lista blanca (generadores de contenido genérico).
//   · Un guardián se niega a cachear si el texto parece tener datos personales (DNI, correo…).
// Así, ninguna respuesta creada con datos privados de una institución puede llegar a otra:
// esos datos cambiarían la clave y no colisionan.

const crypto = require('crypto'), fs = require('fs'), path = require('path');
const { DATA } = require('./util');

const ARCHIVO = path.join(DATA, 'cache-ia.json');
const MAX = 3000;                 // tope de entradas (LRU)
const TTL = 45 * 24 * 3600e3;     // 45 días
// Tareas seguras de cachear: generan contenido genérico del currículo (sin datos de personas).
// NO se cachean: correccion (examen del alumno), dictado (clase concreta), asistente/chat libre.
const CACHEABLES = new Set(['centro-sesion', 'tic']);

let mapa = new Map();             // clave -> { text, ts, uso }
let hits = 0, miss = 0, guardados = 0;

// carga inicial (si el archivo existe)
try {
  const d = JSON.parse(fs.readFileSync(ARCHIVO, 'utf8'));
  if (d && Array.isArray(d.items)) { for (const it of d.items) if (it && it.k) mapa.set(it.k, { text: it.text, ts: it.ts || 0 }); hits = d.hits || 0; miss = d.miss || 0; guardados = d.guardados || 0; }
} catch (e) {}

let pend = null;
function guardarPronto() { if (pend) return; pend = setTimeout(() => { pend = null; try {
  const items = [...mapa.entries()].map(([k, v]) => ({ k, text: v.text, ts: v.ts }));
  fs.mkdirSync(DATA, { recursive: true });
  fs.writeFileSync(ARCHIVO + '.tmp', JSON.stringify({ items, hits, miss, guardados }));
  fs.renameSync(ARCHIVO + '.tmp', ARCHIVO);
} catch (e) {} }, 3000).unref(); }

// ¿El texto parece contener datos personales? (defensa en profundidad)
function tienePersonal(msgs) {
  const texto = JSON.stringify(msgs);
  return /\b\d{8}\b/.test(texto)                           // DNI peruano (8 dígitos)
      || /\b\d{9}\b/.test(texto)                           // teléfono (9 dígitos)
      || /[\w.+-]+@[\w-]+\.[\w.-]+/.test(texto)            // correo
      || /\bapellid/i.test(texto);                         // "apellido(s)"
}

// ¿Esta petición se puede cachear?
function cacheable(tarea, msgs, hayFotos) {
  if (hayFotos) return false;                 // las fotos (exámenes) nunca se cachean
  if (!CACHEABLES.has(tarea)) return false;
  if (tienePersonal(msgs)) return false;
  return true;
}

function clave(tarea, msgs, json) {
  return crypto.createHash('sha256').update(tarea + '|' + (json ? 'J' : 'T') + '|' + JSON.stringify(msgs)).digest('hex');
}

function get(k) {
  const v = mapa.get(k);
  if (!v) { miss++; return null; }
  if (Date.now() - v.ts > TTL) { mapa.delete(k); miss++; return null; }
  mapa.delete(k); mapa.set(k, v);             // LRU: lo más usado queda al final
  hits++; guardarPronto(); return v.text;
}

function set(k, text) {
  if (!text || typeof text !== 'string') return;
  mapa.set(k, { text, ts: Date.now() });
  while (mapa.size > MAX) mapa.delete(mapa.keys().next().value);   // saca el más viejo
  guardados++; guardarPronto();
}

function stats() { return { entradas: mapa.size, hits, miss, guardados, aciertoPct: hits + miss ? Math.round(100 * hits / (hits + miss)) : 0 }; }

module.exports = { cacheable, clave, get, set, stats, CACHEABLES, TTL, MAX };
