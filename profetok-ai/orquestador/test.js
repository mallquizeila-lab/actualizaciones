'use strict';
// Prueba offline del orquestador (Fase A) — NO necesita claves ni red.
// Inyecta un `ask` simulado. Ejecuta: node test.js
const assert = require('assert');
const { clasificar } = require('./intencion');
const { plan } = require('./router');
const { crearOrquestador } = require('./orquestador');

let fallos = 0;
const prueba = (nombre, fn) => Promise.resolve().then(fn).then(
  () => console.log('  ✅', nombre),
  e => { fallos++; console.log('  ❌', nombre, '->', e.message); }
);

(async () => {
  console.log('CLASIFICADOR DE INTENCIÓN');
  await prueba('saludo -> chat_simple', () => assert.equal(clasificar('Hola Libretín').tarea, 'chat_simple'));
  await prueba('explica -> explicacion (rápido)', () => { const r = clasificar('Explícame qué es una fracción'); assert.equal(r.tarea, 'explicacion'); assert.equal(r.rapido, true); });
  await prueba('resuelve paso a paso -> razonamiento', () => assert.equal(clasificar('Resuelve este problema paso a paso: ...').tarea, 'razonamiento'));
  await prueba('minedu -> busqueda', () => assert.equal(clasificar('¿Qué competencia del MINEDU corresponde?').tarea, 'busqueda'));
  await prueba('texto largo -> razonamiento', () => assert.equal(clasificar('palabra '.repeat(45)).tarea, 'razonamiento'));
  await prueba('adjunto -> ocr', () => assert.equal(clasificar('corrige esto', { adjunto: true }).tarea, 'ocr'));
  await prueba('nota de voz -> voz', () => assert.equal(clasificar('mándale una nota de voz al apoderado').tarea, 'voz'));

  console.log('ROUTER (no usar modelo grande para lo simple)');
  await prueba('chat_simple es rápido', () => assert.equal(plan('chat_simple').rapido, true));
  await prueba('razonamiento NO es rápido', () => assert.equal(plan('razonamiento').rapido, false));
  await prueba('voz no es LLM', () => assert.equal(plan('voz').llm, false));

  console.log('ORQUESTADOR: respuesta + telemetría');
  {
    let llamadas = 0;
    const orq = crearOrquestador({ ask: (msgs, o) => { llamadas++; o.log('groq/llama-3.1'); return 'respuesta de ' + o.tarea; }, espera: () => Promise.resolve() });
    const r = await orq.responder('¿Qué es un medio?', { grado: '5to primaria', area: 'Matemática' });
    await prueba('responde y marca tarea', () => { assert.equal(r.texto, 'respuesta de explicacion'); assert.equal(r.tarea, 'explicacion'); assert.equal(r.cache, false); });
    await prueba('captura el modelo del log', () => assert.equal(r.modelo, 'groq/llama-3.1'));
    await prueba('el system prompt lleva el contexto', () => assert.ok(orq.sistema({ grado: '5to primaria' }).includes('5to primaria')));
  }

  console.log('ORQUESTADOR: caché anti-duplicados');
  {
    let llamadas = 0;
    const orq = crearOrquestador({ ask: () => { llamadas++; return 'ok'; }, espera: () => Promise.resolve() });
    await orq.responder('misma pregunta exacta', { grado: '3ro' });
    const r2 = await orq.responder('misma pregunta exacta', { grado: '3ro' });
    await prueba('2ª llamada viene de caché', () => { assert.equal(r2.cache, true); assert.equal(llamadas, 1); });
  }

  console.log('ORQUESTADOR: timeout + reintentos + fallback');
  {
    let intentos = 0;
    const orq = crearOrquestador({
      ask: () => { intentos++; if (intentos === 1) throw new Error('proveedor caído'); return 'recuperado'; },
      espera: () => Promise.resolve()
    });
    const r = await orq.responder('explica algo nuevo distinto', {});
    await prueba('reintenta y se recupera', () => { assert.equal(r.texto, 'recuperado'); assert.equal(r.intentos, 2); });
  }

  console.log('ORQUESTADOR: ruta no-LLM (voz/ocr)');
  {
    const orq = crearOrquestador({ ask: () => 'no deberia llamarse' });
    const r = await orq.responder('transcribe esta nota de voz', {});
    await prueba('voz se deriva a motor local', () => { assert.equal(r.llm, false); assert.equal(r.ruta, 'piper_whisper'); });
  }

  console.log('TELEMETRÍA: resumen agregado');
  {
    const orq = crearOrquestador({ ask: (m, o) => 'x' + o.tarea, espera: () => Promise.resolve() });
    await orq.responder('hola', {});
    await orq.responder('explícame las sumas', {});
    const res = orq.telemetria.resumen();
    await prueba('hay métricas por tarea', () => { assert.ok(res.chat_simple || res.explicacion); assert.ok(orq.telemetria.eventos().length >= 2); });
  }

  console.log('\n' + (fallos ? ('❌ ' + fallos + ' prueba(s) fallaron') : '✅ TODAS LAS PRUEBAS PASARON'));
  process.exit(fallos ? 1 : 0);
})();
