# Libretín — FASE 3 (estado honesto)

**Fecha:** 25 dic 2026.

## Hecho y VERIFICADO aquí (offline)
| Sub-tarea | Estado | Prueba |
|---|---|---|
| Caché de respuestas con aislamiento | ✅ nuevo (9.219.0) | `pruebas/cacheia.mjs` 11/11 |
| Memoria contextual (el chat recuerda la conversación) | ✅ ya existía | chat flotante y de voz mandan `historial`; asistente arma `messages` con el historial |
| Rotación de motores + timeouts (12 s rápido / 75 s / 150 s) | ✅ ya existía | `lib/ai.js` |
| Reintento cuando el JSON viene roto | ✅ ya existía | `lib/ai.js` + `aula/jsonia.js` |
| Mensajes de error claros + aviso de cupo (BYOK) | ✅ ya existía | relay + aula |
| Resiliencia: si la IA falla, la plataforma NO se cae y responde claro | ✅ probado (9.220.0) | `pruebas/resiliencia-ia.mjs` 6/6 |

## Diseñado, pendiente de verificar en el VPS (no se puede probar sin la clave viva)
- **Conexión viva con Gemini, velocidad y calidad reales.** El arreglo de rotación, caché y
  timeouts ya está; la *verificación* con tráfico real necesita las claves del panel del VPS.
  No se declara "arreglado" hasta probarlo allá (regla: no inventar resultados).
- **Streaming (respuesta que aparece palabra por palabra).** Mejora la *sensación* de velocidad.
  Requiere SSE en dos saltos (ShortForge → aula → navegador) y una IA viva para probarlo de
  punta a punta. Se deja diseñado y se implementará/medirá en el VPS para no desplegar algo
  sin verificar. Mientras, la caché ya hace que las repeticiones salgan al instante.
- **Voz natural:** el endpoint `/api/libretin-voz` ya existe (voz neuronal multilingüe); afinar
  la naturalidad real también necesita escucharla en el VPS.

## Cómo probar todo esto
```
cd aula && npm test                 # humo (16) + aislamiento (18) + respaldo (5)
node pruebas/cacheia.mjs            # caché con aislamiento (11)
node pruebas/resiliencia-ia.mjs     # la IA puede fallar y la plataforma aguanta (6)
```
Total actual: **56 comprobaciones automáticas en verde.**
