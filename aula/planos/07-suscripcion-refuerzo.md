# Plano 07 · Suscripción del Aula de Refuerzo (S/ 3 / mes por familia)

> **Estado: DIAGNÓSTICO para aprobación. No se ha tocado código, no se ha activado ningún cobro, no se ha contratado nada.**
> Decisión comercial del socio: el Aula de Refuerzo cuesta **S/ 3.00 al mes por familia**, cubriendo a todos los hijos vinculados a esa cuenta.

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

## 2. Cómo se asocia la suscripción a la familia

- La **cuenta del padre** (`usuarios` con `rol='padre'`) **es** la familia. Ya agrupa a todos los hijos por la tabla `familia`.
- Una suscripción activa en esa cuenta ⇒ **todos los hijos vinculados** tienen el Aula de Refuerzo premium (requisitos 1 y 2). No se cobra por alumno.
- El desbloqueo se evalúa a nivel de alumno con la regla: *"un hijo tiene premium si **alguna** cuenta familiar vinculada a él tiene suscripción vigente"*.

### ⚠️ Punto de decisión A — Papá y mamá con cuentas separadas
Un mismo hijo puede tener **dos** cuentas de apoderado (mamá y papá). Opciones:
- **(A1, recomendada)** El premium es del **hijo**: si cualquiera de sus apoderados paga, el hijo queda premium y el otro apoderado también lo ve activo. Evita cobro doble, es lo más justo. (Implica mostrar "cubierto por otro apoderado" en el cPanel del que no pagó.)
- **(A2)** El premium es de la **cuenta**: cada cuenta paga lo suyo. Más simple pero puede llevar a pago doble por el mismo niño.

### ⚠️ Punto de decisión B — Familias sin correo
Hay padres con cuenta "sin email" (usuario tipo `fam-501`, creada por el colegio). También deben poder suscribirse: el pago manual Yape/Plin + aprobación del dueño cubre este caso sin pedirles tarjeta.

---

## 3. Métodos de pago en Perú y comisiones (lo que realmente queda de S/ 3)

El problema central de un ticket de **S/ 3** no es el porcentaje: es el **cargo fijo por transacción** y el **IGV (18 %) sobre la comisión**. Un cargo fijo de ~S/ 1 se come un tercio del precio.

> Tarifas de referencia (nov–dic 2025, **a confirmar con cada proveedor**: cambian seguido y dependen del plan y la negociación). Asumo IGV 18 % sobre la comisión salvo que el proveedor lo incluya.

### Cobro MENSUAL de S/ 3 (un pago al mes)

| Método | Comisión citada | Con IGV | **Neto de S/ 3** | % que se pierde | Automático | Nota |
|---|---|---|---|---|---|---|
| **Yape/Plin MANUAL** (cuenta personal) | S/ 0 | S/ 0 | **S/ 3.00** | 0 % | ❌ dueño verifica | Ya existe. Trabajo manual del dueño por familia. |
| **Yape Empresas** (QR 2.95 %, sin fijo) | ~S/ 0.09 | ~S/ 0.09 | **~S/ 2.91** | ~3 % | ⚠️ parcial | Requiere convenio con BCP; pensado para negocios de alto volumen; sin API pública directa. |
| **Izipay** QR/Yape (3.44 % + S/ 0.69) | S/ 0.79 | **S/ 0.94** | **~S/ 2.06** | ~31 % | ✅ IPN | Ya integrado. Cargo fijo bajo. |
| **Mercado Pago** (3.49 % + S/ 1.00) | S/ 1.10 | **S/ 1.30** | **~S/ 1.70** | ~43 % | ✅ webhook | Ya integrado. El cargo fijo de S/ 1 duele mucho en S/ 3. |

**Cobrar S/ 3 **mensuales** con tarjeta/pasarela pierde entre un tercio y casi la mitad.** No es sostenible.

### La solución al cargo fijo: cobrar en BLOQUES (mismo precio percibido de S/ 3/mes)

Si el precio se comunica como "S/ 3 al mes" pero se **cobra por adelantado** (semestral o anual), el cargo fijo se diluye:

| Plan | Precio | Izipay (3.44 %+S/0.69+IGV) → neto | Mercado Pago (3.49 %+S/1+IGV) → neto | Manual Yape/Plin |
|---|---|---|---|---|
| Mensual | S/ 3 | ~S/ 2.06 (69 %) | ~S/ 1.70 (57 %) | S/ 3.00 |
| **Semestral** | S/ 18 | **~S/ 16.5** (92 %) | ~S/ 16.1 (89 %) | S/ 18.00 |
| **Anual** | S/ 36 | **~S/ 33.7** (94 %) | ~S/ 33.3 (93 %) | S/ 36.00 |

Con cobro **anual** se conserva ~93–94 % aun con tarjeta. (El mismo patrón de "descuento por más meses" ya existe en `pagos.js` con `DESC_MESES`.)

### ⚠️ Punto de decisión C — Cadencia e métodos
Recomendación para proteger el S/ 3:
1. **Automático recomendado: Izipay** (QR Yape/Plin/tarjeta, confirmación al instante, cargo fijo más bajo). Ya está en el código.
2. **Respaldo gratis: Yape/Plin manual** con aprobación del dueño (0 comisión), ideal para familias sin tarjeta/sin correo.
3. **Ofrecer plan anual (S/ 30–36) además del mensual**, para que las familias que pagan con pasarela no erosionen el margen — y como gancho ("2 meses gratis al año").
4. Mercado Pago queda como tercera opción (su cargo fijo lo hace el menos conveniente en mensual).

---

## 4. Arquitectura propuesta (capa fina, sin plataforma nueva)

### Datos (reutilizando, mínimos cambios)
- **Estado por familia:** fecha de vigencia del refuerzo por `padre_id`. Dos caminos:
  - **(recomendado)** nueva tabla pequeña `refuerzo_sub(padre_id PRIMARY KEY, estado, vence, plan, auto_mp_id, creado, actualizado)` — análoga a `colegios.vence`, una fila por familia.
  - Los **pagos** se guardan en la tabla `pagos` existente, agregándole dos columnas (`padre_id`, `destino` con valor `'refuerzo'`) para no duplicar el historial ni la lógica de `mp_id` único.
- **Gate de acceso:** helper `refuerzoActivo(padreId)` → `vence > ahora`. Y `alumnoPremium(alumnoId)` → verdadero si algún apoderado tiene `refuerzoActivo` (decisión A).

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
- **Renovación automática:** reutilizar el `preapproval` mensual de Mercado Pago (ya está en `pagos.js`) o el cobro recurrente de Izipay; opcional, el padre la activa.
- **Vencimiento:** al pasar `vence`, `refuerzoActivo` da falso → candado. Con un **periodo de gracia** sugerido de 3 días y aviso previo ("tu Aula de Refuerzo vence en X días") reutilizando el sistema de avisos.
- **Pendiente:** mientras el pago no esté verificado, estado `pendiente`, sin premium (salvo que elijamos acceso provisional como el de colegios — **punto de decisión D**).
- **Cancelación:** el padre cancela la renovación automática; conserva el acceso hasta la fecha ya pagada (no se reembolsa el mes en curso).

---

## 5. Lo que haría al aprobar (orden propuesto, con prueba en cada paso)

1. **Backend de suscripción familiar** — tabla/estado por `padre_id`, `refuerzoActivo` / `alumnoPremium`, `activarRefuerzo`, y `GET /api/refuerzo-sub` (padre consulta estado/vencimiento/historial).
2. **Candado del Aula de Refuerzo** — aplicar el gate solo a los endpoints/UI del refuerzo; pantalla "suscripción vencida / reactivar" sin tocar nada gratuito.
3. **Pago** — reutilizar Izipay (automático) + Yape/Plin manual (respaldo); plan mensual y anual. El padre paga desde su cPanel.
4. **Panel del dueño** — pestaña de familias: ver, aprobar/rechazar manual, extender, cancelar, con todo auditado.
5. **Pruebas** — permisos (docente 403, padre solo la suya, dueño todo), verificación de pago (no se activa sin verificar), anti-duplicado (webhook idempotente), vencimiento/gracia, aislamiento entre familias, y navegador móvil + escritorio.
6. Subir `VERSION`, nota en `NOVEDADES.txt`, cache-busting, y recién ahí sube al VPS en la actualización nocturna.

**Costo de construir: S/ 0** (todo es código sobre lo que ya tienes). **Costo recurrente: solo la comisión del método que elijas** (tabla del punto 3). No se contrata nada nuevo salvo activar tu cuenta de Izipay o Mercado Pago, que ya están soportadas.

---

## 6. Resumen de decisiones que necesito de ti antes de programar

- **A** · ¿Premium por hijo (si cualquier apoderado paga, cubre al niño — recomendado) o por cuenta?
- **B** · ¿Habilitamos también el pago manual Yape/Plin para familias sin correo? (recomiendo sí)
- **C** · Cadencia/métodos: ¿mensual S/ 3 + plan anual con descuento? ¿Izipay como automático principal?
- **D** · ¿Acceso provisional de 2 días mientras se verifica el pago (como con los colegios) o solo tras verificación?
- **E** · Periodo de gracia al vencer: ¿3 días? ¿aviso previo de 5 días?
