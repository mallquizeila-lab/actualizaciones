'use strict';
// Router de modelos (Fase A) — mapea TAREA -> plan de ejecución.
// Objetivo: NO usar modelos grandes para preguntas simples y permitir
// cambiar de proveedor sin tocar la app (lo hace lib/ai.js por debajo).
// `rapido:true` le pide a ai.js un modelo chico/veloz; `preferir` sugiere proveedor.

// Tabla configurable: en producción vendría de db.settings.models
const PLANES = {
  chat_simple:  { llm: true,  rapido: true,  tarea: 'chat',         max: 700,  timeoutMs: 15000, reintentos: 1 },
  explicacion:  { llm: true,  rapido: true,  tarea: 'explicacion',  max: 1800, timeoutMs: 25000, reintentos: 2 },
  razonamiento: { llm: true,  rapido: false, tarea: 'razonamiento', max: 4000, timeoutMs: 45000, reintentos: 2 },
  busqueda:     { llm: true,  rapido: false, tarea: 'busqueda',     max: 3000, timeoutMs: 35000, reintentos: 2, preferir: null },
  // Estas NO son LLM: las atienden motores locales (Fase B), aquí solo se marca la ruta.
  voz:          { llm: false, motor: 'piper_whisper', nota: 'Voz/transcripción -> motor local (Fase B).' },
  ocr:          { llm: false, motor: 'paddleocr',     nota: 'Lectura de imagen -> OCR local (Fase B).' }
};

// overrides: permite ajustar la tabla sin tocar el código (ej. desde Panel)
function plan(tarea, overrides = {}) {
  const base = PLANES[tarea] || PLANES.explicacion;
  return Object.assign({ tarea }, base, overrides[tarea] || {});
}

module.exports = { plan, PLANES };
