# Auditoría de aislamiento entre instituciones — ProfeTok (FASE 1)

**Fecha:** 24 dic 2026 · **Tipo:** auditoría de seguridad (multi-tenant) + pruebas automáticas.
**Objetivo:** que ninguna institución (colegio, instituto, academia o centro) pueda ver o
tocar datos de otra. No limitarse a buscar `colegio_id`.

## Modelo de aislamiento (cómo funciona hoy)
- Autenticación: token `Bearer` → tabla `sesiones` → `usuarios` (trae `colegio_id` y `rol`).
- La pertenencia NO se confía a un `colegio_id` suelto: se valida con **guardianes** antes de
  leer o escribir, con el patrón *leer por id → validar con guardián → actuar*:
  - `aulaDe(u, aula_id)` → el aula es del colegio del usuario (director/secretaria) o del docente dueño.
  - `veAlumno(u, id)` / `alumnosVisibles(u)` → alumnos que el usuario puede ver.
  - `puedeAlumno(u, id)` → `al.colegio_id === u.colegio_id` **y** `veAlumno`.
  - `deExamen`, `cursoDeColegio`, `accesoAlumnoCurso`, `veAula` → todos terminan en `colegio_id`/propiedad.
- El dispatcher traduce `throw 403` → HTTP 403 y `throw 'texto'` → HTTP 400.

## Alcance revisado
- **230 endpoints**, **80 tablas**, 33 módulos. (Aclaración: las **291** menciones de `colegio_id`
  son líneas en consultas/helpers/inserts, no endpoints; no es 1 a 1 con los 230.)
- Pase 1: todos los accesos por id del cliente (`where …id=?` con `b.*`) + definiciones de guardianes.
- Pase 2: módulos administrativos y de pagos — pagos, izipay, cobranza, saldo, director,
  contenido_cneb, meta_diaria, juegos, carnets, correo, avisos, perfil, nube, refuerzo —
  y descargas privadas (fotos, logos, comprobantes, SIAGIE, respaldos).

## Resultado
**No se encontró ninguna fuga entre instituciones.** Cada lectura/escritura por id del cliente
pasa por un guardián que valida colegio/propiedad; funciona igual para colegio e instituto.
Puntos verificados en pase 2:
- `pagos`/`izipay`: operan sobre `u.colegio_id`; reembolsos/consultas con `where id=? and colegio_id=?`.
- `saldo`: `update colegios … where id=?` con `u.colegio_id` (no un id del cliente).
- `juegos`: valida `where id=? and alumno_id=?` antes de borrar la ronda.
- `nube` (respaldos): **solo `rol = dueno`**, cifrado AES, retención 30 días.
- Descargas privadas de archivos: todas verifican `veAlumno` o `u.colegio_id === …`.

## Observaciones (correctas por diseño)
- El rol **`dueno` (dueño de la plataforma) ve todo** — correcto (soporte). A futuro: registrar
  en auditoría cada acceso del dueño a datos de un colegio.
- Tablas globales del dueño (testimonios, contactos, recursos/CRM) no llevan `colegio_id`
  porque no son datos de instituciones.
- El aislamiento lo garantiza el **código**, no la base. Es disciplinado pero frágil a escala:
  un endpoint nuevo que olvide el guardián = fuga. Por eso la prueba automática (abajo) y,
  en FASE 7, reforzar con **RLS** en Postgres.

## Prueba automática (red de seguridad permanente)
`node aula/pruebas/aislamiento.mjs` — levanta el servidor con base DESECHABLE, crea un **Colegio A**
y un **Instituto B** con datos ficticios, y comprueba:
- Control positivo: cada dueño legítimo SÍ accede a lo suyo.
- 15 intentos de A contra datos de B (leer aula, notas, asistencia, alumno; matricular, cambiar
  turno, crear alumno/evaluación/nota/asistencia/seguimiento/comunicado/evento, borrar alumno,
  generar acceso de familia) → **todos deben ser rechazados**.
- Los listados de A no contienen datos de B.
- Resultado actual: **✅ 18/18, 0 fugas.** Sale con código 1 si algún día aparece una fuga
  (para usarla como barrera antes de desplegar, junto a `humo.mjs`).

## Pendiente (pase 3, opcional, mayor cobertura)
- Ampliar la prueba a más listados/exportaciones (boletines, reportes, SIAGIE, carnets).
- Añadir auditoría de accesos del `dueno` a datos de instituciones.
- Reforzar con RLS cuando se evalúe Postgres (FASE 7).

## Veredicto
La base de aislamiento de ProfeTok es **sólida y está bien construida**. No hay que rehacerla.
Queda protegida por una prueba automática que correrá en cada despliegue.
