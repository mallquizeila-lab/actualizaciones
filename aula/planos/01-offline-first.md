# Plano 01 — Arquitectura offline-first y sincronización

> Documento de diseño (no es código aún). Base para: asistencia QR sin conexión, cola de escaneo de exámenes, y cualquier módulo que deba funcionar sin internet. Pensado para el stack REAL de ProfeTok: **PWA + vanilla JS + Service Worker + IndexedDB** en el cliente, y **Node `node:sqlite`** en el servidor. Costo S/ 0.

## 0. Antes que nada: ¿“Room”?
El socio pidió una base local “con Room” (Android). **ProfeTok no es app nativa Android**: es una **PWA**. El equivalente de Room en una PWA es **IndexedDB** (base local del navegador) + **Service Worker** (para funcionar sin red). Room/Kotlin solo aplicaría al envoltorio Capacitor de *Yupicards*, no a ProfeTok. Este plano usa el equivalente PWA, que es gratis, no necesita tiendas de apps y funciona igual en celular y PC.

La **entidad** que pidió (ID de alumno, marca de tiempo UTC, estado, indicador de sync) se modela igual, solo que como *store* de IndexedDB. Ver §3.

## 1. Principios (para no rediseñar después)
1. **El cliente puede escribir siempre**, haya o no internet. Lo que se escribe entra primero a una **bandeja de salida (outbox)** local.
2. **IDs los genera el cliente** (UUID v4), no el servidor. Así un registro creado sin conexión ya tiene identidad única y nunca choca con otro.
3. **Todo el tiempo en UTC** (ISO-8601, `...Z`). Se muestra en hora de Perú al pintar, pero se **guarda** en UTC. Nunca se guarda “hora local” suelta.
4. **Idempotencia**: cada operación lleva su `op_id` (UUID). Si se reenvía (porque no llegó la confirmación), el servidor la reconoce y no la duplica.
5. **El servidor es la verdad final** (SQLite en el VPS). El cliente es una copia de trabajo que se reconcilia.
6. **Degradar, no romper**: si IndexedDB no está disponible (modo incógnito, navegador viejo), la app sigue funcionando online como hoy.

## 2. Estandarización de datos (campos comunes a todo registro sincronizable)
Cada fila que viaje cliente↔servidor lleva estos metadatos, además de sus datos propios:

| Campo | Tipo | Para qué |
|---|---|---|
| `id` | TEXT (UUID v4) | identidad global, generada en el cliente |
| `tipo` | TEXT | `asistencia`, `nota`, `escaneo`, etc. |
| `payload` | JSON | los datos del registro |
| `creado_utc` | TEXT ISO-8601 Z | cuándo lo hizo el docente (reloj del dispositivo) |
| `op_id` | TEXT (UUID) | clave de idempotencia de ESTE envío |
| `sync` | INTEGER | 0 = pendiente, 1 = confirmado por el servidor, 2 = error |
| `intentos` | INTEGER | reintentos hechos (para backoff) |
| `device_id` | TEXT | qué dispositivo lo originó (diagnóstico/orden) |

> Regla de reloj: como la hora del celular puede estar mal, el servidor guarda **también** su propia `recibido_utc`. Para ordenar eventos del mismo alumno se usa `creado_utc`, y ante empate, `recibido_utc`.

## 3. Cliente — IndexedDB (equivalente a la entidad/DAO “Room”)

**Store `outbox`** (bandeja de salida; esto es la “entidad” + su DAO):

```js
// === ENTIDAD (una fila del store 'outbox') ===
// {
//   id:        'f3c1...-uuid',        // ID único (lo pidió: ID del alumno va dentro de payload)
//   tipo:      'asistencia',
//   payload:   { alumno_id: 123, estado: 'P', aula_id: 7, fecha: '2026-12-09' },
//   creado_utc:'2026-12-09T14:03:11.000Z', // marca de tiempo UTC (lo pidió)
//   estado:    'P',                   // estado de asistencia (lo pidió)
//   op_id:     'a9...-uuid',
//   sync:      0,                     // indicador de sincronización (lo pidió): 0 pend, 1 ok, 2 error
//   intentos:  0, device_id: 'dev-abc'
// }

// === DAO (inserción y consulta de pendientes) ===
const DB = 'profetok', STORE = 'outbox';
function abrir() {
  return new Promise((ok, err) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = e => { const d = e.target.result;
      if (!d.objectStoreNames.contains(STORE)) { const s = d.createObjectStore(STORE, { keyPath: 'id' });
        s.createIndex('porSync', 'sync'); s.createIndex('porTipo', 'tipo'); } };
    r.onsuccess = e => ok(e.target.result); r.onerror = () => err(r.error);
  });
}
async function insertar(reg) { const d = await abrir(); return new Promise((ok, err) => {
  const tx = d.transaction(STORE, 'readwrite'); tx.objectStore(STORE).put(reg);
  tx.oncomplete = ok; tx.onerror = () => err(tx.error); }); }
async function pendientes(limite = 100) { const d = await abrir(); return new Promise((ok, err) => {
  const out = [], idx = d.transaction(STORE, 'readonly').objectStore(STORE).index('porSync');
  idx.openCursor(IDBKeyRange.only(0)).onsuccess = e => { const c = e.target.result;
    if (c && out.length < limite) { out.push(c.value); c.continue(); } else ok(out); }; }); }
async function marcar(ids, sync) { const d = await abrir(); const tx = d.transaction(STORE, 'readwrite'), s = tx.objectStore(STORE);
  for (const id of ids) s.get(id).onsuccess = e => { const v = e.target.result; if (v) { v.sync = sync; s.put(v); } }; }
```

**Service Worker**: cachea el “cascarón” de la app (HTML/JS/CSS/íconos) para que abra sin internet, y expone **Background Sync** (`sync` event) para intentar vaciar la outbox cuando vuelve la red, aunque la pestaña esté cerrada. Fallback: si el navegador no soporta Background Sync, se intenta al reabrir la app y cada vez que `navigator.onLine` pasa a `true`.

## 4. Protocolo de sincronización (en 2º plano)

**Subida (cliente → servidor)** — endpoint nuevo `POST /api/sync`:
```
{ device_id, ops: [ {id, tipo, op_id, creado_utc, payload}, ... ] }  // lote
→ 200 { resultados: [ {op_id, estado:'ok'|'duplicado'|'rechazado', motivo?} ] }
```
- El servidor procesa cada op **de forma idempotente**: guarda `op_id` en una tabla `sync_ops(op_id PK, recibido_utc)`. Si el `op_id` ya existe → responde `duplicado` sin volver a aplicar.
- Aplica el `payload` a las tablas reales (p. ej. `insert ... on conflict do update` en `asistencia`).
- El cliente marca `sync=1` los `op_id` confirmados (ok o duplicado) y `sync=2` los rechazados (para mostrarlos y que el docente corrija).

**Bajada (servidor → cliente)** — `GET /api/sync?desde=<cursor>`:
- Devuelve los cambios del servidor desde un cursor (un contador incremental `rev` por colegio). El cliente guarda el último `rev` visto y así solo baja lo nuevo (sincronización delta, barata).

**Conflictos**: por el tipo de datos de ProfeTok, **last-write-wins por campo** con `creado_utc` basta (dos docentes no editan al mismo alumno a la vez normalmente). La asistencia tiene clave `(alumno_id, fecha)`: el último estado gana. Se registra en `auditoria` quién/cuándo para poder revertir.

**Backoff**: reintentos a 5s, 30s, 2min, 10min, 1h (con jitter), hasta `intentos=8`; luego queda en `sync=2` visible.

## 5. Cómo aterriza en cada pedido del socio
- **Asistencia QR sin conexión**: escanear el fotocheck mete un registro `tipo:'asistencia'` en la outbox al instante (con foto de hora UTC). Se sincroniza solo cuando hay red. (Hoy `porteria.js` ya marca asistencia online; esto le agrega el modo sin conexión.)
- **Cola de escaneo de exámenes** (módulo de calificación óptica): cada foto de examen entra como `tipo:'escaneo'` con el `op_id`; el procesamiento IA ocurre cuando hay red, y la nota vuelve por la bajada.
- **Respaldo/evidencias a Drive**: la subida a Drive es otra cola, con las mismas reglas (idempotencia por `op_id`), para no saturar el servidor.

## 6. Plan por fases (incremental, sin romper lo actual)
1. **Fase 1 — cascarón offline**: Service Worker que cachea la app y una página “sin conexión”. (Riesgo bajo; ya es PWA.)
2. **Fase 2 — outbox + /api/sync** para **un** tipo: asistencia. Probar con red intermitente.
3. **Fase 3 — bajada delta** (`rev`) para ver cambios de otros dispositivos.
4. **Fase 4 — extender** a notas, bitácora y cola de escaneo de exámenes.
5. **Fase 5 — Background Sync real** + panel “pendientes por subir” para el docente.

> **Estado (9.162.0):** ✅ Fase 1 (Service Worker cachea el cascarón + página “sin conexión”), ✅ Fase 2 **ampliada** (outbox en IndexedDB + `POST /api/sync` idempotente por `op_id`, para asistencia **y** notas; badge flotante “N cambios sin sincronizar” + reintento al volver la red y en cada carga). La bajada delta (Fase 3), la bitácora/escaneo (Fase 4) y el Background Sync real (Fase 5) quedan pendientes. El camino online no cambió: si no hay IndexedDB, todo degrada a como estaba.

## 7. Lo que cuesta S/ 0 y lo que no
- Todo esto (IndexedDB, Service Worker, endpoints en el mismo Node) es **gratis**.
- Lo único con costo potencial es el **procesamiento IA** del escaneo de exámenes (usa la cuota Gemini del docente, no la de ProfeTok) y el **Drive** (usa el Drive del propio docente). El motor de sincronización en sí no cuesta.
