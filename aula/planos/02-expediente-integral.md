# Plano 02 — Expediente integral del alumno ("gemelo digital")

> Documento de diseño (no es código aún). Objetivo: consolidar en una sola ficha el historial **académico, de asistencia, conductual y socioemocional** de cada alumno, con reportes y planes de apoyo. Stack REAL: Node `node:sqlite` + PWA vanilla. Costo S/ 0. **Sin IA que reciba datos sensibles** (Ley 29733).

## 0. Qué es y qué NO es
- **Es**: una vista que junta lo que ProfeTok YA guarda (notas, asistencia, incidencias/logros de la bitácora, exámenes corregidos, riesgo) en una línea de tiempo y un resumen por alumno, más un campo nuevo y cuidado para **seguimiento socioemocional** que escribe el docente.
- **NO es**: un perfil psicológico automático hecho por IA, ni un diagnóstico. ProfeTok no diagnostica. Da **evidencia ordenada** para que el docente/tutor y, si corresponde, el área de psicología del colegio decidan.

## 1. Ley 29733 (datos personales) — reglas duras
Los datos socioemocionales y de conducta son **datos sensibles**. Por eso:
1. **Nunca** salen hacia una IA externa ni a ningún tercero. Se quedan en el VPS del colegio.
2. Se guardan **cifrados en reposo** a nivel de campo (ver §4), no en texto plano dentro de la fila.
3. **Acceso restringido**: solo `docente` del aula, `director`, `psicologo` (rol nuevo, opcional) y `dueno` para soporte técnico. El rol `secretaria` **no** ve lo socioemocional. Las **familias y alumnos NO** ven las notas internas de seguimiento (sí ven lo académico, como hoy).
4. **Minimización**: no se piden apellidos ni datos de salud a ninguna IA. Si en el futuro se usa IA para *redactar* un informe, se le pasa el texto **anonimizado** (sin nombre ni DNI) y el docente revisa antes de guardar.
5. **Auditoría**: cada lectura/edición del expediente socioemocional queda en `auditoria` (quién, cuándo).
6. **Derecho de rectificación/supresión**: un endpoint para que el director exporte o borre el expediente de un alumno que se retira.

## 2. De dónde sale cada parte (reutilizar, no reinventar)
| Dimensión | Fuente que YA existe |
|---|---|
| Académico | `evaluaciones`+`notas`, exámenes de `correcciones`, promedios por curso |
| Asistencia | `asistencia` (P/T/F/J), rachas, tendencia (ya calculada en `riesgo()`) |
| Conductual | bitácora: `incidencias` y `logros`/reconocimientos |
| Riesgo | motor `riesgo()` (notas, faltas, tareas, incidencias, tendencias) |
| Socioemocional | **nuevo**: `seguimiento` (ver §3), escrito por el docente/tutor |

## 3. Tabla nueva: `seguimiento`
```
create table if not exists seguimiento (
  id integer primary key,
  alumno_id integer,
  autor_id integer,
  fecha text,              -- ISO-8601 (UTC al guardar)
  categoria text,          -- 'emocional' | 'familiar' | 'conducta' | 'salud' | 'apoyo' | 'logro'
  nota_cifrada text,       -- texto del docente, CIFRADO (ver §4)
  plan text,               -- acción/plan de apoyo acordado (cifrado)
  visible_familia integer default 0,  -- por defecto NO lo ve la familia
  creado text default (datetime('now'))
);
```
- `categoria` usa etiquetas, no texto libre, para poder filtrar sin leer el contenido sensible.
- `visible_familia` permite al docente compartir SOLO lo que decida (ej. un logro), nunca por defecto.

## 4. Cifrado de campo (sin librerías externas)
Node trae `crypto`. Clave maestra del colegio en variable de entorno (`AULA_EXP_KEY`, 32 bytes) o derivada con scrypt de una frase que el director configura (no se guarda la frase).
```js
const cifrar = (txt) => { const iv = crypto.randomBytes(12); const c = crypto.createCipheriv('aes-256-gcm', KEY, iv);
  const e = Buffer.concat([c.update(txt, 'utf8'), c.final()]); return Buffer.concat([iv, c.getAuthTag(), e]).toString('base64'); };
const descifrar = (b64) => { const raw = Buffer.from(b64, 'base64'); const iv = raw.subarray(0,12), tag = raw.subarray(12,28), e = raw.subarray(28);
  const d = crypto.createDecipheriv('aes-256-gcm', KEY, iv); d.setAuthTag(tag); return Buffer.concat([d.update(e), d.final()]).toString('utf8'); };
```
AES-256-GCM: cifra y autentica. Si alguien copia la base `aula.db`, el seguimiento socioemocional es ilegible sin la clave (que no está en la base).

## 5. Vista "Expediente" (UI)
Pestaña nueva en la ficha del alumno (solo staff autorizado):
- **Resumen**: semáforo de riesgo + 4 tarjetas (académico, asistencia, conducta, socioemocional) con su tendencia (↑/↓).
- **Línea de tiempo** unificada: notas, faltas, incidencias, logros y seguimientos en orden cronológico, con íconos.
- **Seguimiento socioemocional**: lista de entradas por categoría + botón «➕ Nueva nota de seguimiento» y «📝 Plan de apoyo».
- **Informe para tutoría** (PDF/impresión): genera un documento con lo académico + conducta + plan, **sin** volcar notas sensibles salvo que el docente marque incluirlas. Se arma en el cliente (como la libreta imprimible actual), sin enviar nada afuera.

## 6. Reportes y "planes de intervención"
- **Automático pero sugerido, no decidido**: a partir de `riesgo()` + categorías de `seguimiento`, ProfeTok propone un **borrador** de plan ("sugerencia: 1) reunión con apoderado, 2) refuerzo en Matemática, 3) seguimiento de asistencia semanal"). El docente edita y confirma. Nada se activa solo.
- Las sugerencias salen de **reglas locales** (if/else sobre los datos), no de un modelo que reciba datos del alumno.

## 7. Endpoints (borrador)
- `GET /api/expediente?alumno=ID` → resumen + línea de tiempo (staff autorizado; descifra al vuelo).
- `POST /api/seguimiento` → nueva entrada (cifra antes de guardar; audita).
- `POST /api/seguimiento/plan` → guarda/edita plan de apoyo.
- `GET /api/expediente-pdf?alumno=ID&t=TOK` → arma datos para el informe (el PDF se arma en el cliente).
- `POST /api/expediente/baja?alumno=ID` → exporta y borra (derecho de supresión; solo director).

## 8. Orden de implementación
1. Tabla `seguimiento` + cifrado + permisos (sin UI aún). 
2. Vista "Expediente" leyendo lo que ya existe (académico/asistencia/conducta/riesgo).
3. Seguimiento socioemocional (escribir/leer cifrado) + auditoría.
4. Informe imprimible (cliente).
5. Sugerencias de plan por reglas.
6. Baja/exportación (Ley 29733).

## 9. Riesgos y decisiones abiertas
- **Dónde vive la clave de cifrado**: si el director la olvida, el seguimiento no se recupera (es el precio de la seguridad real). Alternativa: clave en `.env` del VPS (más cómodo, algo menos seguro si roban el servidor completo). **Recomendado: `.env` del VPS** para no perder datos, y avisar al colegio que el servidor debe estar protegido.
- **Rol `psicologo`**: ¿lo quiere el socio? Si no, el seguimiento lo ven solo docente/director.
- Este módulo toca datos sensibles de menores: conviene una nota legal corta en la política de privacidad antes de lanzarlo.
