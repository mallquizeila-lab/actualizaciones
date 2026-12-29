'use strict';
// Telemetría (Fase A) — registra latencia, consumo, errores, reintentos y caché.
// En memoria + opcional a archivo JSONL. Sin datos personales de alumnos (Ley 29733):
// NO se guarda el texto del prompt ni la respuesta, solo métricas.
const fs = require('fs');

function crearTelemetria({ archivo = null, maxMem = 2000, ahora = Date.now } = {}) {
  const mem = [];
  function registra(ev) {
    const rec = Object.assign({ ts: new Date(ahora()).toISOString() }, ev);
    mem.push(rec);
    if (mem.length > maxMem) mem.shift();
    if (archivo) { try { fs.appendFileSync(archivo, JSON.stringify(rec) + '\n'); } catch (e) {} }
    return rec;
  }
  // Resumen agregado por tarea: nº, p50/p95 latencia, % error, % caché
  function resumen() {
    const porTarea = {};
    for (const r of mem) {
      const g = porTarea[r.tarea] || (porTarea[r.tarea] = { n: 0, errores: 0, cache: 0, lat: [] });
      g.n++; if (!r.ok) g.errores++; if (r.cache) g.cache++;
      if (typeof r.latenciaMs === 'number') g.lat.push(r.latenciaMs);
    }
    const pct = (arr, p) => { if (!arr.length) return 0; const a = [...arr].sort((x, y) => x - y); return a[Math.min(a.length - 1, Math.floor(p / 100 * a.length))]; };
    const o = {};
    for (const t in porTarea) {
      const g = porTarea[t];
      o[t] = { n: g.n, errorPct: +(100 * g.errores / g.n).toFixed(1), cachePct: +(100 * g.cache / g.n).toFixed(1), p50: pct(g.lat, 50), p95: pct(g.lat, 95) };
    }
    return o;
  }
  function eventos() { return mem.slice(); }
  return { registra, resumen, eventos };
}

module.exports = { crearTelemetria };
