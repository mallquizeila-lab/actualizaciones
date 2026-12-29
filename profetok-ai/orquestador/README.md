# Orquestador multimodelo — Fase A

Capa delgada que decide **qué modelo** atiende cada pedido de Libretín, reutilizando
`lib/ai.js` (auto-fallback entre proveedores gratis, **Gemini incluido**) **sin modificarlo**.

> **Aislado:** nada en producción lo importa todavía. Vive en `profetok-ai/orquestador/`.
> No toca `server.js`, ni la plataforma educativa, ni `lib/ai.js`. Gemini queda intacto.

## Qué hace (lo que pediste en el informe)

| Requisito | Archivo |
|---|---|
| Identificar la intención del usuario | `intencion.js` (reglas es-PE, sin IA ni costo) |
| Seleccionar el modelo adecuado | `router.js` (tabla tarea→plan, configurable) |
| No usar modelos grandes para preguntas simples | `router.js` (`rapido:true` en chat/explicación) |
| Cambiar de proveedor sin tocar la app | reusa `lib/ai.js` (formato OpenAI) |
| Mantener Gemini en la transición | es un proveedor más dentro de `ai.js` |
| Streaming | `responder(..., { stream:true, onDelta })` → `askStream` |
| Timeouts, errores, reintentos | `orquestador.js` (timeout + backoff + reintentos) |
| Latencia, consumo, costos | `telemetria.js` (p50/p95, %error, %caché; **sin datos de alumnos**) |
| Evitar respuestas duplicadas | `cache.js` (hash de mensajes+tarea, TTL) |
| Especialización MINEDU | `sistema(ctx)` arma el prompt con el contexto autorizado |

## Probar (sin claves ni red)

```bash
node profetok-ai/orquestador/test.js   # 18 pruebas, todas pasan
node profetok-ai/orquestador/demo.js   # muestra cómo enruta cada pedido
```

## Uso real (cuando lo aprobemos para integrar)

```js
const { crearOrquestador } = require('./profetok-ai/orquestador/orquestador');
const orq = crearOrquestador();                 // por defecto usa lib/ai.js
const r = await orq.responder('Explícame las fracciones', {
  grado: '5to primaria', area: 'Matemática', rol: 'docente'
});
// r.texto, r.tarea, r.modelo, r.latenciaMs, r.cache, r.intentos
// streaming:
await orq.responder(pregunta, ctx, { stream: true, onDelta: t => enviar(t) });
```

## Protección de datos (Ley 29733)
- La telemetría **no** guarda el texto del prompt ni la respuesta, solo métricas.
- El contexto autorizado (`grado`, `área`, `competencia`, `tema`…) **no** incluye datos personales de alumnos.

## Qué falta (siguientes fases, esperan tu OK)
- **Fase B:** motores locales de voz/OCR (Piper, faster-whisper, PaddleOCR) para las rutas `voz`/`ocr`.
- **Fase C:** RAG del MINEDU (embeddings por API gratis) para `busqueda`.
- **Fase D:** pruebas de calidad es-PE con tus claves (latencia y rúbrica por tarea).
- **Integración:** exponerlo en la vista ProfeTok del Command Center (en la rama, nunca en producción sin tu OK).

## Archivos
`intencion.js` · `router.js` · `cache.js` · `telemetria.js` · `orquestador.js` · `test.js` · `demo.js`
