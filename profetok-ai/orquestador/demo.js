'use strict';
// Demo rápida (sin claves): muestra cómo enruta cada pedido.
//   node demo.js
// Usa un `ask` simulado para no gastar nada. En real, se omite `ask` y usa lib/ai.js.
const { crearOrquestador } = require('./orquestador');

const orq = crearOrquestador({
  ask: (messages, o) => { o.log('groq/llama-3.1-8b'); return '[' + o.tarea + '] respuesta simulada'; },
  espera: () => Promise.resolve()
});

const pedidos = [
  ['Hola Libretín', {}],
  ['Explícame qué es un medio', { grado: '5to primaria', area: 'Matemática' }],
  ['Resuelve paso a paso: 3/4 + 1/4', { grado: '6to primaria' }],
  ['¿Qué competencia del MINEDU trabaja las fracciones?', { area: 'Matemática' }],
  ['transcribe esta nota de voz del apoderado', {}],
  ['corrige esta tarea', { adjunto: true }]
];

(async () => {
  for (const [texto, ctx] of pedidos) {
    const r = await orq.responder(texto, ctx);
    const et = r.llm === false ? ('ruta=' + r.ruta) : ('modelo=' + r.modelo + ' rapido=' + r.plan.rapido);
    console.log(`• "${texto}"\n   -> tarea=${r.tarea}  ${et}  (${r.intencion.razones.join(',')})`);
  }
  console.log('\nTelemetría:', JSON.stringify(orq.telemetria.resumen()));
})();
