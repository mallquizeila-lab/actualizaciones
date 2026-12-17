# Plano 07b · ESPECIFICACIÓN TÉCNICA DEFINITIVA — Suscripción del Aula de Refuerzo

> **Estado: ESPECIFICACIÓN para revisión. NO se ha tocado código, NO se ha activado ningún cobro, NO se ha contratado nada, NO se ha desplegado nada.** Esperando autorización explícita del socio para programar.
>
> Basada en el diagnóstico `07-suscripcion-refuerzo.md` y las **7 decisiones aprobadas** (17-dic-2026).
> Precio: **S/ 3 por hijo al mes**. Una sola suscripción familiar. Importe = (nº de hijos vinculados) × S/ 3 × (meses), **cobrado en un pago agrupado**.

---

## 0. Las 7 reglas aprobadas (contrato de esta spec)

1. **A** — Todos los hijos vinculados entran; el padre no puede excluir hijos.
2. **A-bis** — Una sola suscripción por familia; un hijo se cobra una sola vez aunque tenga dos apoderados.
3. **B** — Pago manual (Yape/Plin/otros) con verificación del dueño; también familias sin correo.
4. **C** — Mensual; manual + automática opcional con consentimiento expreso; un pago agrupado por familia.
5. **D** — Activación solo tras confirmación del pago por el servidor.
6. **E** — Gracia de 3 días calendario; luego se suspende solo el Aula de Refuerzo premium.
7. **F** — Hijo nuevo a mitad de ciclo: incorporación inmediata con prorrateo por días restantes.

---

## 1. Comprobación de conflictos con la arquitectura actual

Revisé el código real. Hay **dos puntos donde la lógica actual es "de colegio"** y NO se deben tocar, sino **ramificar**. Lo demás se reutiliza limpio.

| # | Qué hay hoy | Conflicto | Cómo se resuelve (sin romper nada) |
|---|---|---|---|
| 1 | `GET /api/dueno` lista pagos con `pagos p **join** colegios c on c.id=p.colegio_id` (server.js:608) | Un pago de familia no tiene `colegio_id` de colegio pagador → el *inner join* lo dejaría fuera | Los pagos de refuerzo llevan `destino='refuerzo'` + `padre_id`. La consulta de colegios se acota con `where (p.destino is null or p.destino='colegio')`; se añade una **consulta nueva** de pagos de refuerzo con `join usuarios` (el padre). |
| 2 | `activarPago(id)` (server.js:564) y `revisarPagoMP` (pagos.js:55) asumen colegio y actualizan `colegios.vence` | Si el webhook de Mercado Pago activa un pago de refuerzo, llamaría a `activarPago` y buscaría un colegio inexistente | En `revisarPagoMP` se ramifica por `p.destino`: `refuerzo` → `activarRefuerzo(p.id)`; en otro caso → `activarPago(p.id)` como hoy. `external_reference` del pago ya es el `pagos.id`, así que el webhook no cambia. |
| 3 | `POST /api/pago` (manual) es solo `docente/director` (server.js:546) | No sirve para el padre | **Endpoint nuevo** `POST /api/refuerzo-pago` para `padre`, que reutiliza `billeteras()`, el chequeo de operación única y `crecer.avisarDueno`. No se toca el existente. |
| 4 | `POST /api/suscripcion` (preapproval MP) es solo `docente/director`, `external_reference='col-<id>'` (pagos.js:131) | No sirve para familia | **Endpoint nuevo** `POST /api/refuerzo-auto` con `external_reference='fam-<padre_id>'`, mismo patrón de preapproval. `revisarSuscripcion` se amplía para reconocer `fam-`. |
| 5 | `familia(padre_id, alumno_id)` y `veAlumno`, `alumnosVisibles` ya existen | — | Se reutilizan tal cual para contar hijos y validar permisos. |
| 6 | Tabla `pagos` con `mp_id` **único** + tabla `auditoria` + `getS/setS` (billeteras, mp, izipay) | — | Historial, anti-duplicado y auditoría salen gratis. |
| 7 | Candado: hoy nada bloquea el Aula de Refuerzo (es gratis) | — | Se agrega el gate **solo** en los endpoints del refuerzo (§6). Ninguna función escolar gratuita se toca. |

**Conclusión:** no hay conflicto que obligue a reescribir lo existente. Todo son **columnas y endpoints nuevos** + **dos ramas `if destino==='refuerzo'`**.

---

## 2. Modelo de datos (nuevo, mínimo)

```sql
-- Una fila por familia (cuenta del padre). Análoga a colegios.vence.
create table if not exists refuerzo_sub (
  padre_id   integer primary key,     -- usuarios.id con rol='padre'
  estado     text default 'inactiva', -- inactiva | activa | pendiente | gracia | vencida | cancelada
  vence      text,                    -- ISO; fin del ciclo pagado
  hijos      integer default 0,       -- nº de hijos cubiertos en el ciclo vigente (congelado al pagar)
  importe    real default 0,          -- lo que se pagó este ciclo (hijos × 3 × meses)
  auto       integer default 0,       -- 1 = renovación automática con consentimiento
  auto_ref   text,                    -- id del preapproval/acuerdo recurrente (MP/Izipay)
  consent    text,                    -- ISO de cuándo dio el consentimiento expreso del cobro automático
  creado     text default (datetime('now')),
  actualizado text
);

-- Qué alumnos cubre el ciclo vigente (por nombre, para aislamiento y prorrateo).
create table if not exists refuerzo_cubre (
  padre_id  integer,
  alumno_id integer,
  desde     text,   -- ISO; cuándo entró al ciclo (para prorrateo)
  primary key (padre_id, alumno_id)
);
create index if not exists rcub_al on refuerzo_cubre(alumno_id);

-- Pagos: se REUTILIZA la tabla 'pagos' agregando 2 columnas.
alter table pagos add column padre_id integer;      -- quién pagó (familia)
alter table pagos add column destino text;           -- 'refuerzo' (null/'colegio' = lo de hoy)
-- 'monto' ya existe (importe agrupado); 'mp_id'/'operacion' ya dan anti-duplicado; 'meses' ya existe.
```

No se crean usuarios ni tablas de pasarela nuevas. `refuerzo_cubre` es la pieza que hace posible el aislamiento entre hijos, la regla A-bis (un hijo, un cobro) y el prorrateo.

---

## 3. Cálculo del importe y pago agrupado

### 3.1 Importe base
```
hijosDe(padre)      = SELECT count(DISTINCT alumno_id) FROM familia WHERE padre_id=?      -- regla A: todos
importe(padre, meses) = hijosDe(padre) × 3 × meses
```
- **A-bis (no cobrar dos veces):** si un alumno ya está cubierto y vigente por **otra** cuenta apoderada, se descuenta del conteo de esta cuenta:
```
hijosCobrables(padre) = hijos de 'familia' que NO estén ya en un refuerzo_cubre vigente de otro apoderado
```
Así, mamá y papá nunca pagan el mismo niño. (El hijo igual queda premium por el apoderado que pagó.)

### 3.2 Pago agrupado (un solo cargo)
- Un ciclo = **una** fila en `pagos` con `monto = importe`, `padre_id`, `destino='refuerzo'`, `meses`.
- Las pasarelas aceptan monto arbitrario, así que agrupar es directo: Izipay/MP cobran `N×3×meses` en **una** transacción. **Nunca** un cargo por hijo (multiplicaría el cargo fijo).

### 3.3 Comisiones reales (fórmula reproducible)
```
comisión = (monto × tasa + cargoFijo) × (1 + IGV)      IGV = 0.18
neto     = monto − comisión
```
Tasas de referencia (a confirmar con cada proveedor; cambian):

| Proveedor | tasa | cargoFijo | Ejemplo 1 hijo (S/3) → neto | 2 hijos (S/6) → neto | 3 hijos (S/9) → neto |
|---|---|---|---|---|---|
| **Izipay** | 3.44 % | S/ 0.69 | (0.1032+0.69)×1.18=0.94 → **S/ 2.06** | (0.2064+0.69)×1.18=1.06 → **S/ 4.94** | (0.3096+0.69)×1.18=1.18 → **S/ 7.82** |
| **Mercado Pago** | 3.49 % | S/ 1.00 | (0.1047+1)×1.18=1.30 → **S/ 1.70** | (0.2094+1)×1.18=1.43 → **S/ 4.57** | (0.3141+1)×1.18=1.55 → **S/ 7.45** |
| **Yape/Plin manual** | 0 | 0 | **S/ 3.00** | **S/ 6.00** | **S/ 9.00** |

Mensual **anualizado** (`N×3×12` en un pago) conserva ~93–94 % aun con tarjeta (el cargo fijo se reparte en 12 meses). Por eso el plan anual se ofrece como opción, además del mensual aprobado.

---

## 4. Prorrateo de un hijo nuevo a mitad de ciclo (decisión F)

### 4.1 Fórmula
- Ciclo mensual = **30 días**. Tarifa diaria por hijo = `3 / 30 = S/ 0.10/día`.
- Al vincular un hijo nuevo el día de hoy, con `vence` vigente:
```
diasRestantes = ceil((vence − ahora) / 1 día)
proration     = round(0.10 × diasRestantes, 2)   -- lo que falta de ESTE ciclo por ese hijo
```
- El hijo se agrega a `refuerzo_cubre(desde=ahora)` y **`vence` NO cambia** (se alinea al fin de ciclo actual). En la próxima renovación el importe ya es `(N+1)×3`.

### 4.2 Ejemplos
| Días restantes | Prorrateo (S/ 0.10/día) |
|---|---|
| 25 | S/ 2.50 |
| 20 | S/ 2.00 |
| 10 | S/ 1.00 |
| 5  | S/ 0.50 |

### 4.3 El problema de comisión en prorrateos chicos (y cómo se cobra)
Un prorrateo es un monto pequeño. Con tarjeta, el cargo fijo se lo come o lo vuelve **negativo**:
- S/ 2.00 por Izipay → comisión (0.0688+0.69)×1.18 = **S/ 0.89** → neto S/ 1.11.
- S/ 0.50 por Izipay → comisión (0.0172+0.69)×1.18 = **S/ 0.83** → **se perdería dinero**.

Por eso el **mecanismo de cobro del prorrateo** (honrando F = incorporación inmediata, y D = activar tras confirmar) es:
- **Familia con renovación AUTOMÁTICA activa:** el hijo entra **de inmediato** y el prorrateo se **suma al próximo cobro programado** (misma transacción agrupada, **cero comisión extra**). No se genera un cargo suelto.
- **Familia MANUAL:** el hijo entra **de inmediato** (la familia ya es pagadora verificada y vigente) y se le muestra "agrega S/ X.XX por [hijo] por los días restantes" para pagar por **Yape/Plin** (0 comisión, aprobación del dueño). Si no lo paga, el monto se **acumula a su próxima renovación**, sin cortar el acceso del resto.
- **Matiz D ↔ F:** la regla D (activar solo tras confirmar) gobierna la **suscripción inicial**. Para una familia **ya vigente**, F manda: el hijo nuevo se incorpora de inmediato y el prorrateo se concilia (en la auto, en el próximo cargo; en la manual, por Yape/Plin o en la renovación). Nunca se cobra por tarjeta un prorrateo chico que daría pérdida.

> ⚠️ Sub-decisión fina (G): ¿el prorrateo manual no pagado se **acumula a la próxima renovación** (recomendado) o se cobra aparte? Déjame tu preferencia; por defecto, acumular.

---

## 5. Estados y ciclo de vida de la suscripción

```
inactiva ──pago confirmado──► activa ──(vence)──► gracia(3 días) ──► vencida(candado)
   ▲                            │  ▲                                    │
   └──────── (nunca pagó) ──────┘  └──── renovación confirmada ─────────┘
 activa/ gracia ──cancelar auto──► queda activa hasta 'vence', luego vencida
```
- **activa:** `vence > ahora`. Premium para todos los hijos de `refuerzo_cubre`.
- **gracia:** `ahora` entre `vence` y `vence+3 días`. Sigue con premium, con aviso "venció, reactiva". (Decisión E.)
- **vencida:** pasó la gracia → candado solo en Aula de Refuerzo.
- **pendiente:** hay un pago manual esperando aprobación del dueño; **sin** premium hasta confirmar (Decisión D). (No aplica a prorrateos de familia ya vigente, §4.3.)
- **cancelada:** el padre apagó la renovación automática; conserva acceso hasta `vence`.

`refuerzoActivo(padreId)` = estado ∈ {activa, gracia}. `alumnoPremium(alumnoId)` = el alumno está en un `refuerzo_cubre` cuyo `padre_id` tiene `refuerzoActivo` (regla A-bis: basta cualquier apoderado).

---

## 6. El candado (requisito: conservar intactas TODAS las funciones escolares gratuitas)

- Se aplica **solo** a los endpoints/UI del Aula de Refuerzo:
  - `GET /api/refuerzo` (refuerzo.js), `GET /api/avance`, `GET /api/practica`, `POST /api/practica-responder` y el listado de recursos **cuando el solicitante es `padre`/`alumno`**.
  - Regla: si `!alumnoPremium(aid)` ⇒ responder `{bloqueado:true, motivo, importe}` (no datos). El docente/dueño NO pasan por el candado (ellos no consumen el premium familiar).
- **Nunca** se toca: cPanel escolar, `GET /api/yo`, notas, asistencia, comunicados, incidencias, logros escolares, mensajería, ni ninguna ruta que no sea del Aula de Refuerzo. Si la suscripción está vencida, el padre sigue viendo **todo** lo demás; solo el Aula de Refuerzo muestra "Reactiva por S/ (N×3)".

---

## 7. Endpoints nuevos (todos reutilizan helpers existentes)

### Familia (rol `padre`)
- `GET /api/refuerzo-sub` → `{estado, vence, diasRestantes, hijos:[{id,nombre,cubierto}], importeMensual, importeProximo, auto, historial:[pagos]}`. Solo su propia familia.
- `POST /api/refuerzo-pago` → inicia pago **manual** (Yape/Plin/otros): valida operación única, crea `pagos(destino='refuerzo', padre_id, monto=importe, estado='pendiente')`, avisa al dueño. **No** activa (Decisión D).
- `POST /api/refuerzo-checkout` → inicia pago **automático/pasarela** (Izipay recomendado, MP opcional): crea la preferencia/orden con `external_reference=<pagos.id>`. La confirmación llega por webhook/IPN (ya existe).
- `POST /api/refuerzo-auto` → activa **renovación automática** con **consentimiento expreso** (guarda `consent=ISO`): preapproval con `external_reference='fam-<padre_id>'`.
- `POST /api/refuerzo-auto-cancelar` → cancela la renovación automática; conserva acceso hasta `vence`.

### Motor de activación (servidor)
- `activarRefuerzo(pagoId)` — gemelo de `activarPago`: verifica el pago, fija `refuerzo_sub.vence = max(ahora, venceActual) + meses×30`, congela `hijos`/`importe`, llena `refuerzo_cubre` con los hijos actuales (`desde`), registra en `auditoria`. Idempotente (si el pago ya está aprobado, no repite).
- En `revisarPagoMP`/IPN de Izipay: rama `if (p.destino==='refuerzo') activarRefuerzo(p.id); else activarPago(p.id);`
- Tarea diaria (reutiliza el `setInterval` existente de saldo): marca `gracia`/`vencida` según fechas y envía avisos (reutiliza `avisos`).

### Dueño (rol `dueno`) — Panel completo (lo que pediste)
Un solo endpoint de lectura + uno de acciones, al estilo del `GET/POST /api/dueno` actual:
- `GET /api/refuerzo-admin` → **Suscripciones** (todas las familias: padre, nº hijos, estado, vence, auto), **Pagos** (refuerzo, pendientes arriba), **Vencimientos** (próximos e vencidos), **Ingresos** (bruto, comisión estimada, neto por mes y acumulado), **Reportes** (familias activas, altas/bajas, tasa de renovación, ingreso recurrente mensual MRR), **Promociones** (cupones de refuerzo reutilizando la tabla `cupones`).
- `POST /api/refuerzo-admin` acciones: `aprobar`/`rechazar` (pago manual), `extender` (regalar días), `cancelar` (suspender una suscripción), `cupon` (crear/borrar promo), `reembolso-nota` (marcar). Todo escribe en `auditoria` (requisito 8).

---

## 8. Seguridad y anti-fraude (requisitos 5, 9, 10)

- **Solo tras confirmación (D):** premium se enciende únicamente en `activarRefuerzo`, llamado por webhook/IPN **verificado por firma** (ya existe en pagos.js/izipay.js) o por aprobación del dueño. El navegador nunca activa nada.
- **Sin pagos duplicados:** `mp_id` único + chequeo de `operacion` repetida (ya existe) + `activarRefuerzo` idempotente + webhook idempotente.
- **Sin activaciones falsas:** el padre no puede cambiar su `estado`/`vence`; solo el servidor o el dueño.
- **Sin cobro doble por hijo (A-bis):** `hijosCobrables` excluye hijos ya cubiertos por otro apoderado.
- **Aislamiento:** `veAlumno`/`refuerzo_cubre` garantizan que una familia solo ve y paga por sus hijos.
- **Auditoría (8):** altas, pagos, aprobaciones, extensiones, cancelaciones, cambios de hijos y consentimientos quedan en `auditoria`.
- **Datos sensibles (Ley 29733):** a las pasarelas solo va monto, referencia (`pagos.id`) y correo del padre; nunca datos del menor. (Igual que hoy.)
- **Móvil y escritorio:** UI con componentes `refz-*` responsive ya probados; pruebas en ambos tamaños.

---

## 9. Plan de implementación (al recibir tu autorización) — con prueba en cada paso

1. **Datos + motor:** tablas `refuerzo_sub`/`refuerzo_cubre`, columnas en `pagos`, `importe`/`hijosCobrables`/`refuerzoActivo`/`alumnoPremium`/`activarRefuerzo`, rama en `revisarPagoMP`+IPN, tarea diaria de vencimientos. → *test backend.*
2. **Candado** solo en endpoints del refuerzo + pantalla "reactivar" sin tocar nada gratuito. → *test de permisos y de que lo escolar sigue libre.*
3. **Pago familiar:** `refuerzo-sub`, `refuerzo-pago` (manual), `refuerzo-checkout` (Izipay), `refuerzo-auto` (consentimiento). Pago agrupado. → *test de activación solo-tras-confirmar, anti-duplicado, agrupado.*
4. **Prorrateo** (alta/baja de hijos a mitad de ciclo). → *test de prorrateo y de acumulación.*
5. **Panel del dueño** completo (suscripciones, familias, pagos, vencimientos, renovaciones, cancelaciones, promociones, ingresos, reportes). → *test de permisos y cálculos.*
6. **Regresión** de las 3 fases + Fase 4-1 del Aula de Refuerzo y de los pagos de colegio (que no se rompan). → *suite completa.*
7. `VERSION` + `NOVEDADES` + cache-busting; recién ahí sube al VPS en la actualización nocturna.

**Costo de construir: S/ 0.** **Costo recurrente: solo la comisión del método elegido** (§3.3). No se contrata nada nuevo salvo activar tu cuenta de Izipay/Mercado Pago, ya soportadas.

---

## 10. Lo único que queda por definir (menores)

- **G** · Prorrateo manual no pagado: ¿acumular a la próxima renovación (recomendado) o cobro aparte?
- **Plan anual opcional:** ¿lo ofrecemos junto al mensual (recomendado, protege el margen de la familia de 1 hijo) o solo mensual por ahora?
- **Promos:** ¿algún cupón de lanzamiento (p. ej. primer mes gratis / 2x1 por hijo)? Se puede, reutilizando `cupones`.

> Todo lo demás está cerrado por tus 7 decisiones. **Esperando tu autorización explícita para comenzar a programar.**
