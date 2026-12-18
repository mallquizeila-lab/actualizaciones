# Plano 07 · Suscripción del Aula de Refuerzo (S/ 3 / mes por hijo)

> **Estado: DIAGNÓSTICO — decisiones APROBADAS (ver §6). La especificación técnica definitiva está en `07b-suscripcion-refuerzo-ESPEC.md`. No se ha tocado código, no se ha activado ningún cobro, no se ha contratado nada.**
> Decisión comercial del socio (corregida): el Aula de Refuerzo cuesta **S/ 3.00 al mes POR CADA HIJO**.
> La cuenta familiar administra **una sola suscripción** que agrupa a todos sus hijos; el importe mensual es **nº de hijos incluidos × S/ 3**:
> 1 hijo = S/ 3 · 2 hijos = S/ 6 · 3 hijos = S/ 9 · 4 hijos = S/ 12 …
> Siempre que la pasarela lo permita, **se cobra todo en un solo pago familiar** (baja comisiones). Dos modalidades: **renovación manual** y **renovación automática opcional, con consentimiento expreso**.

---

## 1. Lo que YA existe (y vamos a reutilizar — no se duplica nada)

ProfeTok ya tiene casi toda la maquinaria de cobros. Lo nuevo es "atarla a la familia" en vez de al colegio.

| Pieza existente | Archivo | Qué hace hoy | Cómo lo reutilizamos |
|---|---|---|---|
| **Familia** | `server.js` tabla `familia(padre_id, alumno_id, parentesco)` | Vincula un padre con sus hijos; el padre solo ve a sus hijos (validado en servidor en cada consulta) | **La "familia" = la cuenta del padre** (`usuarios.rol='padre'`). La suscripción se ata a `padre_id`. |
| **Membresía con vencimiento** | `server.js` `colegios.vence` + `membresia(c)` + `activarPago(id)` | El colegio tiene `plan` y `vence`; al aprobar un pago se extiende la fecha | Copiamos el patrón: una fecha `vence` por familia y un `activarRefuerzo(pago)` gemelo. |
| **Mercado Pago** | `pagos.js` | Tarjeta + Yape (vía MP) + webhook con verificación de firma + suscripción automática (preapproval) | Mismo módulo y mismo webhook; agregamos el "destino = refuerzo" atado a `padre_id`. |
| **Izipay** | `izipay.js` | QR interoperable (Yape, Plin y otras), código Yape, Plin, tarjeta; aviso automático (IPN) con firma HMAC | Ideal para el ticket de S/ 3 (su cargo fijo es el más bajo). Ya está integrado. |
| **Yape/Plin manual** | `server.js` pago manual (`operacion` + aprobación del dueño) | El dueño aprueba con el número de operación | Respaldo sin comisión; ya funciona. |
| **Pagos + auditoría** | `pagos` (con `mp_id` **único**), `auditoria` + `audit()` | Historial de pagos; registro de acciones | Historial e auditoría de la suscripción (requisitos 8 y 9) sin crear tablas nuevas de log. |
| **Panel del dueño / revisión de pagos** | `server.js` acciones `aprobar/rechazar/extender` | El dueño aprueba, rechaza, extiende | Mismo panel, una pestaña "Familias / Refuerzo". |

**Conclusión:** no hay que construir una pasarela nueva ni usuarios nuevos. Se agrega una **capa fina** sobre lo que ya hay.

---

## 2. Cómo se asocia la suscripción a la familia (una suscripción, importe por hijo)

- La **cuenta del padre** (`usuarios` con `rol='padre'`) **es** la familia. Ya agrupa a todos sus hijos por la tabla `familia`.
- Hay **una sola suscripción por cuenta familiar** (requisito "una única suscripción que agrupa a todos los hijos").
- El **importe** se calcula: `nº de hijos incluidos × S/ 3`. Al pagar se cobra **todo junto en un solo pago** (1 hijo S/ 3, 2 hijos S/ 6, 3 hijos S/ 9…). Un pago grande en vez de varios chicos = menos comisión fija (ver §3).
- El **premium se concede a cada hijo incluido**: un hijo tiene Aula de Refuerzo si está dentro de una suscripción familiar vigente.

### ⚠️ Punto de decisión A — ¿Qué hijos entran en el pago?
El socio dijo "hijos **incluidos** × S/ 3". Dos lecturas:
- **(A1, recomendada — simple)** Entran **todos** los hijos vinculados a la cuenta. El importe = (nº de hijos) × S/ 3, automático. Sin pantallas de selección.
- **(A2 — flexible)** La familia **elige cuáles** hijos incluir (p. ej. paga por 2 de 3). Más control para el padre, pero agrega una pantalla de selección y la lógica de "este hijo sí / este no". 

### ⚠️ Punto de decisión A-bis — Papá y mamá con cuentas separadas
Un mismo hijo puede tener **dos** cuentas de apoderado. Para no cobrar dos veces por el mismo niño:
- **(recomendada)** El premium es del **hijo**: si una cuenta ya lo tiene cubierto, en la otra cuenta ese hijo aparece "cubierto por otro apoderado" y **no se vuelve a cobrar**. El importe de cada cuenta cuenta solo a los hijos **no cubiertos ya** por otra.
- (alternativa) Cada cuenta paga por su lista; puede haber pago doble del mismo niño.

### ⚠️ Punto de decisión B — Familias sin correo
Hay padres con cuenta "sin email" (usuario tipo `fam-501`, creada por el colegio). También deben poder suscribirse: el pago manual Yape/Plin + aprobación del dueño cubre este caso sin pedirles tarjeta.

---

## 3. Métodos de pago en Perú y comisiones (ahora el ticket es nº hijos × S/ 3)

El problema de los tickets chicos sigue siendo el **cargo fijo por transacción + IGV (18 %) sobre la comisión**, pero **con la corrección mejora mucho**: cobrar en **un solo pago familiar** (todos los hijos juntos) hace el ticket más grande y diluye el cargo fijo. **Por eso la regla "un pago por familia" es clave para el margen.**

> Tarifas de referencia (nov–dic 2025, **a confirmar con cada proveedor**: cambian seguido y dependen del plan y la negociación). Asumo IGV 18 % sobre la comisión salvo que el proveedor lo incluya.

### Lo que queda del pago MENSUAL agrupado, según cuántos hijos

| Importe mensual | Izipay (3.44 %+S/0.69+IGV) → neto | Mercado Pago (3.49 %+S/1+IGV) → neto | Yape/Plin manual |
|---|---|---|---|
| **1 hijo · S/ 3** | ~S/ 2.06 (69 %) | ~S/ 1.70 (57 %) | S/ 3.00 |
| **2 hijos · S/ 6** | ~S/ 4.94 (82 %) | ~S/ 4.57 (76 %) | S/ 6.00 |
| **3 hijos · S/ 9** | ~S/ 7.82 (87 %) | ~S/ 7.45 (83 %) | S/ 9.00 |
| **4 hijos · S/ 12** | ~S/ 10.70 (89 %) | ~S/ 10.35 (86 %) | S/ 12.00 |

Se ve el efecto: **a más hijos en el mismo pago, menos se pierde** (el cargo fijo se reparte). Pero la familia de **1 hijo** sigue siendo la más castigada en mensual con tarjeta (pierde ~31–43 %).

### La solución para el ticket chico: cobrar en BLOQUES (mismo precio percibido)

El importe se comunica "S/ 3 por hijo al mes" pero se **cobra por adelantado** (semestral/anual). El bloque es `nº hijos × S/ 3 × nº meses`, en un solo pago:

| Caso | Importe | Izipay → neto | Mercado Pago → neto | Yape/Plin manual |
|---|---|---|---|---|
| 1 hijo · **anual** (S/ 36) | S/ 36 | **~S/ 33.7** (94 %) | ~S/ 33.3 (93 %) | S/ 36.00 |
| 1 hijo · **semestral** (S/ 18) | S/ 18 | ~S/ 16.5 (92 %) | ~S/ 16.1 (89 %) | S/ 18.00 |
| 2 hijos · **anual** (S/ 72) | S/ 72 | **~S/ 68.0** (94 %) | ~S/ 67.6 (94 %) | S/ 72.00 |

Con cobro **anual** se conserva ~93–94 % aun con tarjeta, para cualquier tamaño de familia. (El patrón "descuento por más meses" ya existe en `pagos.js` → `DESC_MESES`.)

> **Yape/Plin manual (cuenta personal) = 0 % de comisión**, pero exige que el dueño verifique cada operación. **Yape Empresas** (2.95 %, sin cargo fijo) es atractivo pero requiere convenio con BCP y no tiene API pública directa; queda como opción a evaluar si el volumen crece.

### ⚠️ Punto de decisión C — Cadencia y métodos
Recomendación para proteger el margen:
1. **Automático recomendado: Izipay** (QR Yape/Plin/tarjeta, confirmación al instante, cargo fijo más bajo). Ya integrado.
2. **Respaldo gratis: Yape/Plin manual** con aprobación del dueño (0 comisión), ideal para familias sin tarjeta/sin correo.
3. **Ofrecer plan anual además del mensual** (p. ej. "paga 10 meses y usa 12"), sobre todo para familias de 1 hijo, que es donde el cargo fijo pega.
4. **Siempre un solo pago por familia** (todos los hijos juntos): nunca un cobro separado por hijo, porque multiplica el cargo fijo.
5. Mercado Pago queda como tercera opción.

---

## 4. Arquitectura propuesta (capa fina, sin plataforma nueva)

### Datos (reutilizando, mínimos cambios)
- **Estado por familia (una fila por cuenta):** nueva tabla pequeña `refuerzo_sub(padre_id PRIMARY KEY, estado, vence, hijos, importe, auto, auto_mp_id, creado, actualizado)` — análoga a `colegios.vence`. `hijos` = cuántos hijos cubre el ciclo pagado; `importe` = `hijos × S/ 3 × meses`; `auto` = 1 si tiene renovación automática con consentimiento.
- **Qué hijos cubre:** tabla de enlace `refuerzo_cubre(padre_id, alumno_id, desde)` — deja claro, por nombre, qué alumnos están incluidos en el ciclo vigente (y permite la selección del punto A2 y el prorrateo de nuevos hijos). Se llena al activar un pago.
- **Pagos:** en la tabla `pagos` existente + dos columnas (`padre_id`, `destino='refuerzo'`), reutilizando el historial y la `mp_id` única. El `monto` del pago ya es el importe agrupado.
- **Gate de acceso:** `refuerzoActivo(padreId)` → `vence > ahora`. `alumnoPremium(alumnoId)` → el alumno está en `refuerzo_cubre` de una suscripción vigente (o, por decisión A-bis, de cualquiera de sus apoderados).
- **Cálculo del importe:** `importeFamilia(padreId, meses)` = `(nº de hijos incluidos) × 3 × meses`. El número de hijos sale de `familia` (todos, decisión A1) o de los elegidos (A2).

### Dónde se aplica el candado (requisito 6: solo bloquea el Aula de Refuerzo)
- Candado **solo** en los endpoints y la UI del Aula de Refuerzo: `refuerzo.js` (clases grabadas, biblioteca, práctica de la familia) y la práctica iniciada por el padre.
- **Nunca** se toca el cPanel escolar, notas, asistencia, comunicados ni ninguna función gratuita. Si vence, el padre sigue viendo todo lo demás; el Aula de Refuerzo muestra "Suscripción vencida — reactiva por S/ 3" con el botón de pago.

### Roles y permisos (requisitos 3, 5, 7)
- **Dueño:** administra todo — ve suscripciones de todas las familias, aprueba/rechaza pagos manuales, extiende, cancela, configura pasarelas (ya tiene el panel). Control general intacto.
- **Padre:** paga **su** suscripción y consulta estado, vencimiento e historial desde su cPanel (`GET /api/refuerzo-sub`). Solo la suya (validado en servidor).
- **Docente / director / secretaria:** **no** administran este cobro (requisito 7) — se bloquea por `rol`. (El cobro escolar de mensualidades, que sí maneja la secretaria, es otro sistema distinto y no se mezcla.)
- **Alumno:** disfruta el acceso; no paga.

### Seguridad y anti-fraude (requisitos 5, 9, 10)
- **Nunca se confía en el navegador:** el acceso premium se activa **solo** cuando el pago está verificado por el proveedor (webhook/IPN con firma) o aprobado a mano por el dueño. (Patrón ya usado en `pagos.js`/`izipay.js`.)
- **Sin pagos duplicados:** `mp_id`/operación con índice **único** (ya existe); el webhook es idempotente (si el pago ya se procesó, no vuelve a sumar).
- **Sin activaciones falsas:** el padre no puede marcar su propia suscripción como pagada; el estado lo cambia el servidor tras verificar.
- **Sin modificaciones no autorizadas:** cambiar `vence` solo lo hacen `activarRefuerzo` (verificado) o el dueño; todo queda en `auditoria` (requisito 8).
- **Historial:** la tabla `pagos` filtrada por `padre_id` es el historial de pagos de la familia.
- **Móvil y escritorio:** la UI reutiliza los componentes responsive ya probados (tarjetas `refz-*`), con pruebas de navegador en ambos tamaños.

### Renovaciones, vencimientos, pendientes y cancelaciones (lo que pediste proponer)
- **Renovación manual:** el padre paga `nº hijos actuales × S/ 3 × meses` cuando quiere; al verificarse, `vence` se extiende y `refuerzo_cubre` se actualiza a los hijos de ese momento.
- **Renovación automática OPCIONAL con consentimiento expreso:** reutilizar el `preapproval` de Mercado Pago (ya está en `pagos.js`) o el recurrente de Izipay. El padre la activa marcando una casilla de consentimiento ("autorizo el cobro automático de S/ X cada mes"); queda registrada en `auditoria` con fecha. Se puede cancelar cuando quiera.
- **Vencimiento:** al pasar `vence`, `refuerzoActivo` da falso → candado solo en el Aula de Refuerzo. Con **periodo de gracia** (punto E) y aviso previo ("tu Aula de Refuerzo vence en X días"), reutilizando el sistema de avisos.
- **Pendiente:** mientras el pago no esté verificado, estado `pendiente`, sin premium (salvo acceso provisional — **punto de decisión D**).
- **Cancelación:** el padre cancela la renovación automática; conserva el acceso hasta la fecha ya pagada (no se reembolsa el periodo en curso).

### 🔑 Cambios en la cantidad de hijos durante una suscripción activa (lo que pediste analizar)
Este es el punto nuevo que trae el precio por hijo. El `importe` queda "congelado" para el ciclo pagado (los hijos de `refuerzo_cubre`), y los cambios se resuelven así:

- **Se vincula un hijo NUEVO mientras la suscripción está activa** — tres opciones (**punto de decisión F**):
  - **(F1, recomendada — simple y barata)** El hijo nuevo **espera a la próxima renovación**: ahí el importe sube solo (pasa de N a N+1 × S/ 3) y queda cubierto. Mientras tanto, el cPanel muestra "este hijo se incluirá en tu próxima renovación (S/ 3 más)". Evita micro-cobros que la comisión se comería.
  - **(F2 — prorrateo)** Se cobra de inmediato la parte proporcional de S/ 3 por los días que faltan del ciclo, y el hijo entra ya. Más justo, pero un cobro chico (p. ej. S/ 1.50) pierde mucho en comisión fija.
  - **(F3 — cortesía)** El hijo nuevo entra gratis hasta la próxima renovación y desde ahí ya suma S/ 3. Sencillo y amable; cuesta algo de margen.
- **Se desvincula / da de baja un hijo** (se retira, cambia de familia): conserva el acceso hasta `vence` (ya estaba pagado), y en la **próxima renovación** el importe baja solo (N−1 × S/ 3). Sin reembolsos del periodo en curso.
- **La renovación siempre recalcula** el importe según los hijos incluidos **en el momento de renovar**. En la **automática**, si cambió el número de hijos, se actualiza el monto del cobro recurrente (Mercado Pago permite editar el `transaction_amount` del `preapproval`; Izipay, re-generar el acuerdo) y se le avisa al padre del nuevo importe **antes** de cobrar, para respetar el consentimiento.
- **Siempre un solo pago agrupado:** aunque haya varios hijos y cambios, el cobro de cada ciclo es **uno solo** por la familia.

---

## 5. Lo que haría al aprobar (orden propuesto, con prueba en cada paso)

1. **Backend de suscripción familiar** — `refuerzo_sub` + `refuerzo_cubre` por `padre_id`, `importeFamilia`, `refuerzoActivo` / `alumnoPremium`, `activarRefuerzo`, y `GET /api/refuerzo-sub` (padre consulta estado, vencimiento, hijos cubiertos, importe e historial).
2. **Candado del Aula de Refuerzo** — gate solo en los endpoints/UI del refuerzo; pantalla "suscripción vencida / reactivar por S/ (nº hijos × 3)" sin tocar nada gratuito.
3. **Pago agrupado** — un solo cobro familiar = `nº hijos × S/ 3 × meses`; Izipay (automático con consentimiento) + Yape/Plin manual (respaldo); mensual y anual. El padre paga desde su cPanel.
4. **Panel del dueño** — pestaña de familias: ver suscripciones, cuántos hijos, importe, aprobar/rechazar manual, extender, cancelar; todo auditado.
5. **Pruebas** — importe correcto por nº de hijos; agrupación en un pago; alta/baja de hijos durante el ciclo (decisión F); permisos (docente 403, padre solo la suya, dueño todo); no activa sin verificar; anti-duplicado (webhook idempotente); vencimiento/gracia; aislamiento entre familias; escritorio + móvil.
6. Subir `VERSION`, nota en `NOVEDADES.txt`, cache-busting, y recién ahí sube al VPS en la actualización nocturna.

**Costo de construir: S/ 0** (todo es código sobre lo que ya tienes). **Costo recurrente: solo la comisión del método que elijas** (tabla del §3). No se contrata nada nuevo salvo activar tu cuenta de Izipay o Mercado Pago, que ya están soportadas.

---

## 6. Decisiones — ✅ APROBADAS por el socio (17-dic-2026)

- **A** · ✅ **Todos** los hijos vinculados se incluyen automáticamente. El padre **no puede excluir** hijos para pagar menos. (importe = nº de hijos vinculados × S/ 3)
- **A-bis** · ✅ **Una sola suscripción familiar**; **no se cobra dos veces** por el mismo hijo. Si dos apoderados están vinculados al mismo niño, el niño se cuenta una vez.
- **B** · ✅ **Sí** al pago manual (Yape, Plin y otros medios disponibles) con **verificación del dueño**; también para familias **sin correo**.
- **C** · ✅ **Mensual**, con modalidad **manual** y **automática opcional (consentimiento expreso)**. **Un solo pago agrupado** por familia.
- **D** · ✅ Activación **únicamente tras la confirmación del pago por el servidor**. (Sin acceso provisional en la suscripción inicial.)
- **E** · ✅ **Gracia de 3 días calendario** tras el vencimiento; luego se suspende **solo** el Aula de Refuerzo premium.
- **F** · ✅ Hijo nuevo a mitad de ciclo: **incorporación inmediata con cálculo proporcional** por los días restantes (prorrateo).
- **G.1** · ✅ (18-dic) El prorrateo **se acumula al siguiente pago familiar** (se le muestra al padre lo acumulado y el próximo total); **sin cobro separado** por montos pequeños.
- **G.2** · ✅ (18-dic) **Solo suscripción mensual** de S/ 3 por hijo; **sin plan anual** por ahora.

➡️ Decisiones comerciales y funcionales **CERRADAS**. La especificación técnica **definitiva (versión final)** está en **`planos/07b-suscripcion-refuerzo-ESPEC.md`**.
