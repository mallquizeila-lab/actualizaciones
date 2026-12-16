# 🧭 Recomendaciones para el socio — estado y próximos pasos

_Escrito el 16-Dic-2026. Resumen honesto + plan priorizado. No es código: es la hoja de ruta._

## Dónde estamos (en una frase)
El **producto** y la **contención de costos** van muy bien (BYO Gemini, voz gratis, offline, sin video pagado).
El riesgo real no es el producto: es **soltar mucho, muy rápido, a producción sin red de pruebas**, y que
**el uso e ingresos todavía no los medimos**. Esto ataca justo eso.

---

## Prioridad 0 — Blindar la actualización nocturna ✅ (hecho) + 1 paso tuyo pendiente
- **Hecho:** `aula/pruebas/humo.mjs` (prueba de humo). Corre con `npm test` o `node aula/pruebas/humo.mjs`.
  Sale **0** si el camino principal funciona, **1** si algo básico se rompió.
- **Falta (solo tú, en el VPS):** engancharla al actualizador para que **corra la versión nueva ANTES de publicar**
  y, si sale 1, **no actualice**. Está el cómo (Windows/bash) en `aula/pruebas/README.md`.
  👉 Sin este paso, la red de seguridad existe pero no está "enchufada".

## Prioridad 1 — Medir lo que de verdad dice "cómo vamos"
Hoy no vemos uso ni ingresos. Sugerido (lo puedo construir): un **tablero para el dueño** con, por semana:
- docentes **activos** (que entraron y usaron algo), aulas creadas, **notas puestas**, asistencias marcadas,
  mensajes a familias, **consultas al asistente**, y cuántos **conectaron su Gemini**.
- Conversión: cuántos en prueba → cuántos pagaron.
Con esto el roadmap lo manda el dato, no la corazonada. (Ya existe `/api/v` para la fuente de registro: es buen punto de partida.)

## Prioridad 2 — Piloto chico antes de la campaña (3–5 docentes reales)
No campaña todavía. Conocidos / un colegio amigo. Qué observar:
- ¿Llegan solos de registro → crear aula → poner la primera nota **sin ayuda**?
- ¿Dónde se traban? ¿Qué dejan a medias?
- ¿Conectan su Gemini gratis o se asustan con "clave de API"?
- ¿Vuelven al 2.º y 3.er día? (retención temprana = la señal más importante)
Una semana de esto enseña más que un mes construyendo solo.

## Prioridad 3 — Preparar el momento pago (31 de enero de 2026)
- Que **Yape/Plin** y el **cobro por alumno** sean de 2 toques y sin dudas.
- Mensaje claro 1 semana antes del 31: qué pasa, cuánto cuesta, cómo pagar.
- Un "modo blando": si vence, **los datos quedan a salvo** (ya lo tienes) y renovar es fácil.

## Prioridad 4 — Operación y respaldo
- Respaldos: **ya están bien** (local cada 3 h, 14 días; nube cifrada diaria 30 días). ✔️ Confirmar que el de nube **sí corre** en el VPS.
- Falta **monitoreo de caída** (que te avise si profetok.yupitok.com se cae): un chequeo externo cada 5 min a `/` y aviso a tu correo/WhatsApp.
- Pensar un **plan B** si el único VPS Windows falla (a quién llamas, cómo restauras desde respaldo).

## Prioridad 5 — Deuda técnica (sin urgencia)
- `public/app.js` ya pesa ~2.000 líneas. Cuando toque, partirlo por pantallas. No urge, pero anótalo.
- Sumar un `paso(...)` a la prueba de humo cada vez que agreguemos algo central nuevo.

---

## Cola de mejoras de producto (cuando el dato lo pida)
- Guardar una respuesta del asistente directo como **ficha/sesión** en el Centro (hoy solo Copiar/Word/Imprimir).
- Borrador que **no se pierde** en el chat si se corta el internet.
- Personalizar los ejemplos del chat con el **grado real** del aula del docente.

> Mi consejo de orden: **P0 (enchufar la prueba) → P1 (medir) → P2 (piloto) → P3 (pago)**.
> Construir más funciones recién después de ver dónde se traba la gente real.
