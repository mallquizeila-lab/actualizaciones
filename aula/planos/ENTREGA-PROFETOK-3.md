# Entrega — Modernización ProfeTok 3.0 (avance autónomo)

**Fecha:** 25 dic 2026 · **Versiones:** 9.216.0 → 9.222.0 (en GitHub `main`).
**Regla cumplida:** todo lo marcado ✅ está PROBADO con datos ficticios y desplegado al repo.
Lo que no se puede verificar aquí (necesita el VPS, Postgres o dispositivos reales) está marcado
🚧 con su bloqueo, **sin declararlo terminado** (tus reglas: no inventar, no dar por hecho sin probar).

## 1. Qué se mejoró / corrigió / nuevo
| Área | Qué | Versión | Estado |
|---|---|---|---|
| Monitor de consumo de IA | tokens y gasto por módulo + recomendación | 9.216.0 | ✅ |
| **Seguridad (FASE 1)** | auditoría de aislamiento de 230 endpoints/80 tablas + prueba automática | 9.217.0 | ✅ |
| **Respaldos (FASE 2)** | ciclo respaldo→restauración probado + `npm test` como barrera | 9.218.0 | ✅ |
| **Libretín (FASE 3)** | caché con aislamiento (ahorro de IA) | 9.219.0 | ✅ |
| **Libretín (FASE 3)** | resiliencia probada (si la IA cae, la plataforma aguanta) | 9.220.0 | ✅ |
| **Motor académico (FASE 4)** | config por tipo (colegio/instituto/academia/cetpro/capacitación) | 9.221.0 | ✅ base |
| **Monitoreo (FASE 9)** | endpoint de salud del sistema para el dueño | 9.222.0 | ✅ |

## 2. Archivos modificados / nuevos
- **Nuevos:** `lib/cacheia.js`, `consumo.js`, `aula/academico.js`,
  `aula/pruebas/aislamiento.mjs`, `aula/pruebas/respaldo.mjs`, `aula/pruebas/academico.mjs`,
  `aula/pruebas/estado.mjs`, `pruebas/cacheia.mjs`, `pruebas/resiliencia-ia.mjs`,
  y docs en `aula/planos/` (auditoria-aislamiento, recuperacion-respaldos, libretin-fase3,
  motor-academico-fase4, este archivo).
- **Modificados:** `server.js` (raíz: caché en el relay), `aula/server.js` (config académica en
  `/api/yo` + endpoint de estado), `lib/ai.js` y `lib/store.js` (registro de consumo),
  `aula/package.json` (test triple→quíntuple), `aula/pruebas/humo.mjs` (comprobación académica),
  y las 5 herramientas de aula con etiqueta de módulo para el monitor.

## 3. Pruebas ejecutadas y superadas (75 en verde)
| Prueba | Comprobaciones | Resultado |
|---|---|---|
| `aula/pruebas/humo.mjs` (camino del docente) | 17 | ✅ |
| `aula/pruebas/aislamiento.mjs` (una institución no ve otra) | 18 | ✅ |
| `aula/pruebas/respaldo.mjs` (restauración real) | 5 | ✅ |
| `aula/pruebas/academico.mjs` (motor configurable) | 10 | ✅ |
| `aula/pruebas/estado.mjs` (salud del sistema) | 8 | ✅ |
| `pruebas/cacheia.mjs` (caché con aislamiento) | 11 | ✅ |
| `pruebas/resiliencia-ia.mjs` (IA caída no tumba la plataforma) | 6 | ✅ |

Correr: `cd aula && npm test`  +  `node pruebas/cacheia.mjs`  +  `node pruebas/resiliencia-ia.mjs`.

## 4. Estado de seguridad
✅ **Sólido.** No se halló ninguna fuga entre instituciones (colegios e institutos). El aislamiento
se impone con guardianes que filtran por institución/propiedad, ahora protegido por una prueba
automática. Cero dependencias externas (sin riesgo de supply-chain). Pendiente de endurecer con
RLS cuando se evalúe Postgres (FASE 7). Dato: el rol `dueño` ve todo por diseño (soporte).

## 5. Estado de Libretín
✅ **Offline listo y probado:** caché con aislamiento (ahorro), memoria de conversación (ya existía),
rotación de motores + timeouts + reintento ante JSON roto (ya existía), resiliencia probada, errores
claros + aviso de cupo (BYOK). 🚧 **Pendiente de verificar en el VPS (necesita la clave viva):**
conexión real con Gemini, velocidad y calidad reales, y streaming (palabra por palabra).

## 6. Estado de Supabase (FASE 7)
🚧 **No iniciado como implementación.** Requiere una instancia PostgreSQL y es, por tu propia regla,
solo para pruebas; la migración definitiva necesita tu autorización expresa. Plan recomendado cuando
se aborde: diseñar el esquema (80 tablas), migraciones, **RLS** por `colegio_id`, probar aislamiento
con la prueba ya existente adaptada, migrar datos ficticios, comparar integridad y rendimiento, y
calcular costos. Lo bueno: como aún no hay instituciones en producción, es el mejor momento.

## 7. Rendimiento antes/después
🚧 **No medido aún (FASE 8 pendiente).** No hago afirmaciones sin medición real en dispositivos.
La caché de Libretín sí da una mejora concreta y comprobable: una petición repetida sale al instante
y con costo 0 (en vez de esperar y gastar IA).

## 8. Costos estimados
- La infraestructura actual **no cambia de costo** (sin dependencias nuevas, sin servicios nuevos).
- Ahorro de IA: el monitor (`node consumo.js`) muestra el gasto por módulo y la caché muestra su
  `% de aciertos`. Cada acierto de caché es una generación que **no** gasta IA. El ahorro real
  dependerá del tráfico (a más repetición de temas comunes, más ahorro).
- Supabase (si se adopta): R2/B2 de respaldos tienen 10 GB gratis; Postgres gestionado tiene planes
  gratuitos/bajos — se calculará en FASE 7 antes de decidir. **Ningún gasto se contrata sin tu OK.**

## 9. Lo que queda pendiente (honesto)
- **FASE 3 (parte viva):** probar Gemini, velocidad/calidad y streaming — en el VPS o con clave de prueba.
- **FASE 4 (aditivo):** que las pantallas usen las etiquetas por tipo + selector de periodo/escala.
- **FASE 5 (gestión):** optimizaciones puntuales (importación masiva, reportes) — definir objetivos concretos.
- **FASE 6 (refuerzo):** mejoras adaptativas — definir qué afinar (ya funciona hoy).
- **FASE 7 (Supabase):** diseño + pruebas con PostgreSQL — necesita infra y tu OK.
- **FASE 8 (rendimiento):** medición y optimización en PC/tablet/celular — necesita perfilado real.
- **FASE 10 (validación):** la batería automática (75 ✅) cubre lo implementado; la validación integral
  final se completa en el VPS con la IA viva.

## 10. Cómo desplegar
1. En el VPS, ShortForge → botón **🔄 Actualizaciones** (baja hasta 9.222.0; depende de `VERSION`/`NOVEDADES.txt`).
2. **Ctrl+F5** en el navegador para refrescar.
3. (Opcional, recomendado) En la PC: `cd aula && npm test` antes de dar por buena una actualización.
4. Revisa el nuevo estado del sistema entrando como dueño (endpoint `/api/estado-sistema`).
