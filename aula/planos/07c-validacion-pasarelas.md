# Plano 07c · INFORME DE VALIDACIÓN TÉCNICA — Suscripción del Aula de Refuerzo

> **Estado: VALIDACIÓN para revisión. NO se ha tocado código de la app, NO se ha activado ningún cobro, NO se ha contratado nada, NO se ha desplegado nada.** Esperando autorización explícita del socio.
>
> Responde a los 7 puntos de validación pedidos, con **escenarios de prueba** y las **limitaciones reales de cada pasarela**. El diseño blindado del importe variable está en `07b` §11.

---

## ⭐ PUNTO 1 y 2 — Renovaciones automáticas con importe variable (lo más delicado)

### 2.1 Limitación real de cada pasarela (verificada, no supuesta)

| Pasarela | ¿Se puede cambiar el monto de una suscripción ya creada? | Evidencia | Veredicto |
|---|---|---|---|
| **Mercado Pago** | **Sí, con límites.** `PUT /preapproval/{id}` cambia `auto_recurring.transaction_amount` manteniendo el mismo ID. **Pero:** no funciona si está `paused` (error 400 — reactivar primero), no en planes de "monto abierto", no en canceladas; y **que el cambio se aplique al próximo cobro NO está confirmado** → hay que probarlo en sandbox. La frecuencia no se puede cambiar. | Docs oficiales de MP (Subscription management / update-preapproval) + un issue abierto sin respuesta confirmada sobre el sandbox. | **Usable, pero requiere prueba en sandbox antes de confiar.** |
| **Izipay** | **No confirmado.** Su documentación pública **no** describe un cobro recurrente/suscripción con monto variable iniciado por el comercio (server-to-server). Solo hay "pagar con token", con el flujo del lado del cliente (el cliente completa el checkout). | Lectura de developers.izipay.pe (pay-token, register-card, home): no existe producto de suscripciones ni cobro desatendido documentado. | **No asumir. Confirmar con el equipo de Izipay** antes de usarlo para automático. |

> **Conclusión del punto 2:** NO diseñamos el cobro automático confiando en que la pasarela ajuste el monto fijo. (Exactamente lo que pediste no suponer.)

### 2.2 Cómo se resuelve el importe variable (regla de oro)

**El cobro automático NUNCA excede el importe que el padre consintió (`consent_monto`).** El monto del ciclo lo calcula ProfeTok, no la pasarela: `montoCiclo = (hijosCobrables × 3) + acumulado`.

- **Igual que lo consentido** → se cobra normal.
- **Menor** (un hijo menos) → cobrar de menos siempre se permite; si la pasarela no deja variar, se cobra lo consentido y la diferencia va como **crédito** al próximo ciclo.
- **Mayor** (hijo nuevo / acumulado) → **supera el consentimiento ⇒ NO se cobra en silencio.** Se pide **reconsentimiento** (aviso + 1 clic con el nuevo importe). Si no confirma a tiempo, se cobra **solo lo ya consentido** y el excedente queda en `acumulado`; el hijo nuevo conserva acceso (G.1). **Nunca un cobro sorpresa.**

### 2.3 Estrategia de implementación para el lanzamiento (robusta ante cualquier pasarela)
1. **Manual** (Yape/Plin/Izipay/MP): lista, universal, riesgo cero.
2. **"Casi automática" (auto-aviso + 1 clic):** ProfeTok arma cada mes el cobro por el **monto exacto** y se lo manda al padre unos días antes; confirma con un toque. Respeta el consentimiento por monto, cubre el importe variable y **no depende de que la pasarela sepa variar el monto**. ← **recomendada para arrancar.**
3. **Preapproval nativo de MP** (automático pleno) → **solo tras** validar en sandbox que el `PUT` del monto aplica al próximo cobro.
4. **Izipay automático** → solo si su equipo confirma cobro recurrente con monto variable.

Detalle completo en `07b` §11.

---

## PUNTO 3 — Idempotencia del prorrateo (no acumular dos veces)

- `vincularHijoRefuerzo` usa `INSERT ... ON CONFLICT(padre_id,alumno_id) DO NOTHING` y **solo acumula si `changes()==1`** (fila realmente nueva). Un evento repetido (reintento, doble clic, webhook duplicado) **no** vuelve a acumular.
- Cada prorrateo se registra en `auditoria` con el `alumno_id`, para traza.
- El descuento del acumulado al cobrar **no** usa `=0`, sino `acumulado −= pago.acum_cobrado` (snapshot guardado al crear el pago): así dos confirmaciones del mismo pago no descuentan dos veces, y los prorrateos nuevos entre creación y confirmación se preservan.

**Escenarios de prueba:**
- P3.1 — Vincular el mismo hijo 2 veces seguidas → `acumulado` sube **una sola** vez.
- P3.2 — Reenviar el webhook/aprobación del mismo pago 3 veces → `vence` y `acumulado` cambian **una sola** vez (idempotente).
- P3.3 — Vincular hijo A (acumula), luego crear el pago, luego vincular hijo B antes de confirmar → al confirmar, se descuenta solo lo de A; lo de B queda en `acumulado`.

---

## PUNTO 4 — `acumulado` a 0 solo tras confirmación válida del pago completo

- `acumulado` **solo** se reduce dentro de `activarRefuerzo`, que **solo** se llama tras confirmación válida (webhook/IPN con firma verificada, o aprobación del dueño). El navegador nunca lo toca.
- Se descuenta exactamente `pago.acum_cobrado` (lo que ese pago incluyó), no un `=0` ciego.

**Escenarios de prueba:**
- P4.1 — Crear pago con acumulado S/ 2 pendiente, **no** confirmar → `acumulado` sigue en S/ 2.
- P4.2 — Confirmar el pago (monto = N×3 + 2) → `acumulado` baja a 0.
- P4.3 — Intentar activar desde el navegador sin confirmación real → rechazado; `acumulado` intacto.

---

## PUNTO 5 — Si un pago falla, el acumulado se conserva

- `activarRefuerzo` solo corre en éxito. En `rejected`/`cancelled`/rechazo manual, **no** se toca `acumulado` ni `vence`.
- El `acumulado` vive en `refuerzo_sub` (no en el intento de pago), así que un pago fallido no lo borra.

**Escenarios de prueba:**
- P5.1 — Pago con tarjeta rechazado → `acumulado` y `vence` sin cambios; el padre puede reintentar.
- P5.2 — Pago manual rechazado por el dueño → igual, nada se pierde.
- P5.3 — Webhook de pago `rejected` → no altera la suscripción.

---

## PUNTO 6 — Aislamiento padres / hijos / apoderados (sin cobros duplicados)

- `hijosCobrables(padre)` **excluye** a los alumnos ya cubiertos por una suscripción vigente de **otro** apoderado → mamá y papá nunca pagan el mismo niño.
- `alumnoPremium(alumno)` es verdadero si **cualquier** apoderado vigente lo cubre.
- `veAlumno` + `refuerzo_cubre` garantizan que una familia solo ve/paga por sus hijos.
- **Carrera rara** (mamá y papá pagan por el mismo hijo casi a la vez, antes de que el otro active): al activar el segundo, el hijo ya está cubierto → el excedente de S/ 3 por ese hijo se abona como **crédito** (`acumulado` negativo) al segundo pagador y se registra en `auditoria` para que el dueño lo vea. Nunca se cobra dos veces sin devolver el valor.

**Escenarios de prueba:**
- P6.1 — Hijo con mamá y papá vinculados; mamá paga → el hijo queda premium; en el cPanel de papá aparece "cubierto por otro apoderado" y `hijosCobrables(papá)` lo excluye.
- P6.2 — Familia con 2 hijos; otra familia con 1 → cada una paga y ve solo lo suyo; ningún alumno aparece en dos cobros a la vez.
- P6.3 — Carrera: ambos apoderados pagan el mismo hijo en el mismo minuto → uno cubre, el otro recibe crédito; total cobrado por ese hijo = S/ 3, no S/ 6.
- P6.4 — Un padre intenta `refuerzo-sub`/pagar por un alumno ajeno → 403.

---

## PUNTO 7 — El vencimiento NUNCA bloquea las funciones escolares gratuitas

- El candado vive **solo** en los endpoints del Aula de Refuerzo (`/api/refuerzo`, `/api/avance`, `/api/practica*`, recursos del refuerzo) **cuando el rol es padre/alumno**.
- **Ningún** otro endpoint lo lleva: `/api/yo`, ficha del alumno, notas, asistencia, comunicados, incidencias, logros escolares, mensajería, carnets, etc.

**Escenarios de prueba:**
- P7.1 — Familia con suscripción **vencida** (pasada la gracia): `GET /api/yo` responde 200 con sus hijos; notas, asistencia y comunicados se ven normal.
- P7.2 — Misma familia: `GET /api/refuerzo` responde `{bloqueado:true, importe}` (sin datos premium).
- P7.3 — Al reactivar (pago confirmado), el Aula de Refuerzo vuelve sin tocar nada escolar.
- P7.4 — Regresión: las 3 fases del Aula de Refuerzo y la Fase 4-1 siguen funcionando con suscripción activa; los pagos de **colegio** (otro sistema) no se ven afectados por las ramas `destino='refuerzo'`.

---

## Suite de pruebas que acompañará a la implementación

- **Backend:** importe por nº de hijos; pago agrupado; prorrateo (alta/baja); idempotencia (P3.*); acumulado solo-tras-confirmar (P4.*); acumulado persistente en fallo (P5.*); aislamiento y carrera (P6.*); candado solo-refuerzo + escolar libre (P7.*); permisos (docente/padre/dueño).
- **Pasarelas (sandbox, antes de producción):** MP — `PUT` de `transaction_amount` aplica al próximo cobro; webhook firmado activa `activarRefuerzo` y es idempotente. Izipay — confirmar con su equipo cobro recurrente con monto variable; IPN firmado.
- **Navegador:** cPanel del padre (estado, vence, acumulado, próximo total) y panel del dueño, en escritorio y móvil.
- **Regresión:** fases 1–3 + Fase 4-1 + pagos de colegio intactos.

---

## ✅ Confirmación final

Los 7 puntos quedan resueltos en el diseño:
- **1–2 (importe variable):** blindado — el cobro automático nunca excede lo consentido; el importe lo calcula ProfeTok; reconsentimiento ante subidas; estrategia que **no depende** de que la pasarela varíe un monto fijo.
- **3:** prorrateo idempotente.
- **4:** `acumulado` a 0 solo tras confirmación válida.
- **5:** `acumulado` se conserva si el pago falla.
- **6:** aislamiento total; sin cobro doble por hijo.
- **7:** el vencimiento jamás toca lo escolar gratuito.

**La especificación (07 + 07b + 07c) está lista para implementación**, con **dos verificaciones externas que se hacen DURANTE el desarrollo en sandbox (no bloquean empezar, porque el modelo manual y el "casi automático" ya cubren todo sin ellas):**
1. Probar en el **sandbox de Mercado Pago** que el `PUT` del nuevo `transaction_amount` aplica al próximo cobro (si no, el automático pleno de MP se pospone y queda el "casi automático").
2. **Confirmar con Izipay** si ofrece cobro recurrente con monto variable (si no, Izipay queda solo para pagos manuales/puntuales, que es su fuerte).

> No programaré nada hasta tu autorización explícita. Si autorizas, empiezo por el backend + motor y las pruebas de los 7 puntos, dejando el automático pleno de pasarela detrás del "casi automático" hasta validarlo en sandbox.
