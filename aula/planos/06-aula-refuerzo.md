# 🎓 Plan de implementación — AULA DE REFUERZO (cPanel del padre y del alumno)

> Objetivo: una sección nueva, moderna y atractiva para que las familias acompañen el
> aprendizaje todo el año, **reutilizando** lo que ProfeTok ya tiene, **sin costos nuevos**
> y **sin tocar** el diseño, la identidad ni las funciones actuales.

---

## 1) Las DOS decisiones concretas (lo que necesito que confirmes)

**Decisión A — ¿De dónde salen las clases y los videos?**
- ✅ **Reusar lo existente (gratis)** — *tu elección.*
  - *Clases grabadas / biblioteca* = los videos y actividades que el docente sube **como enlace** (YouTube, Vimeo, Genially, Wordwall…), que ProfeTok ya muestra seguros en un iframe (`recursos_tic`).
  - *Clase en vivo* = el enlace de **Google Meet / Zoom** que el docente registra.
  - Costo: **S/ 0**. No almacenamos video de menores en el servidor.
- ❌ Plataforma propia de videollamada/grabación (de pago) → descartada por ahora.

**Decisión B — ¿Cómo protegemos el acceso a las grabaciones en la v1?**
Tu encargo pide "evitar que cualquiera comparta libremente los enlaces". Hay dos niveles:
- ✅ **v1 gratis (recomendado):**
  1. Guardamos el video como **"no listado"** (YouTube/Vimeo): no sale en búsquedas.
  2. En ProfeTok **nunca mostramos el enlace crudo**: la grabación solo se reproduce dentro de un **reproductor propio con sesión validada** (el servidor comprueba que ese padre/alumno pertenece al aula antes de entregar el iframe).
  3. **Marca de agua discreta** con un **identificador NO sensible** (p. ej. un código corto de la sesión), nunca el nombre del menor ni datos de la familia (disuade reenviar/grabar pantalla).
  - Esto **no es infalible**: los videos "no listados" de YouTube no son privados y sus enlaces podrían recuperarse o compartirse; no prometemos protección total contra descargas o capturas. Es gratis y suficiente para empezar; el salto a URLs firmadas que caducan queda documentado para después.
  - Condiciones del socio para la Fase 2 (grabaciones): validar permisos en el servidor en cada solicitud; ocultar el enlace original en la UI; marca de agua discreta no sensible; respetar las reglas de cada proveedor; documentar las limitaciones; y dejar claro que son videos publicados por el docente, NO grabación automática de Meet/Zoom.
- ⏳ **Upgrade futuro (de pago, solo cuando una institución lo pida):** mover esas grabaciones a **Cloudflare Stream** o **Bunny Stream**, que dan **URLs firmadas que caducan** (imposible compartir el enlace). Dejo la capa de integración lista para ese salto.

👉 **Lo que necesito que confirmes:** que la v1 usa el enfoque gratis (1-3) y que el salto a URLs firmadas queda **documentado para después**, no ahora.

---

## 2) Enfoque general
El Aula de Refuerzo es **una interfaz nueva, 100% dentro de la cuenta del PADRE**, que **compone**
datos y motores que ya existen. El padre controla y acompaña el aprendizaje de su hijo (le enseña
con la plataforma). Si tiene varios hijos vinculados, elige cuál y cada uno ve solo su propio
contenido. Nada se duplica: biblioteca, práctica, progreso, logros y recomendaciones salen de los
módulos actuales.

| Bloque del diseño | De dónde sale (reutilizado) | Nuevo |
|---|---|---|
| Perfil del estudiante (foto, grado, logros, puntos) | `fichaAlumno()` + `logros()` + `/api/yo` (hijos) | — |
| Recomendación de Libretín | `riesgo()` (áreas débiles reales) | lógica de redacción de la sugerencia |
| Clases grabadas + Mi biblioteca | `recursos_tic` (embeds seguros, "visto" por alumno) | tipo `grabacion`, reproductor protegido, "continuar viendo", favoritos |
| Clase en vivo | `aulas.meet` + `reuniones` (recordatorios) | tabla `clases_vivo` (sesión con fecha/tema/estado) |
| Zona de práctica | `adaptativo` (items, práctica, intentos) — **el padre la usa con su hijo** | permitir que el padre practique sobre el hijo elegido (validado por `veAlumno`) |
| Mi progreso | `adaptativo` `/api/avance` + `recurso_visto` + asistencia | panel para el padre |
| Calendario de clases | `clases_vivo` + `reuniones` | vista calendario |
| Materiales descargables | `recursos_tic` (fichas/enlaces) | filtro "material" |

---

## 3) Archivos que modificaré / crearé

**Backend (Node):**
- **NUEVO** `aula/refuerzo.js` — módulo que arma la vista: `GET /api/refuerzo?alumno=<id>`
  (perfil + recomendaciones + biblioteca + grabaciones + clases en vivo + avance + materiales),
  validando con `veAlumno` que el usuario solo vea a su hijo. Reutiliza los helpers existentes.
- `aula/adaptativo.js` — permitir que el **padre** haga la práctica **sobre el hijo que elige**
  (hoy solo la hacen alumno/staff): se amplía `practicar` y `quienPractica` para aceptar al padre,
  siempre validado con `veAlumno` (jamás practica sobre un alumno que no es su hijo).
- `aula/recursos_tic.js` — agregar columnas `tipo` (`recurso`|`grabacion`), `unidad`, `tema`,
  `duracion`, `publicado` (migración `alter table ... add column`, segura y reversible); y para
  `grabacion` **no devolver el `url` crudo** (solo se ve por el reproductor protegido).
- `aula/server.js` — registrar el módulo `refuerzo`, su ruta en `LIBRES`/dispatcher según
  corresponda, la migración de `clases_vivo`, y la ruta del **reproductor protegido**
  (`GET /api/grabacion/<id>` con sesión validada).
- **NUEVO (tabla)** `clases_vivo` (id, aula_id, curso_id, titulo, fecha, hora, meet_url, estado,
  docente_id, creado) + endpoints `POST /api/clase-vivo` (docente programa/edita) y lectura
  dentro de `/api/refuerzo`.

**Frontend (SPA):**
- **NUEVO** `aula/public/refuerzo.js` — la página del Aula de Refuerzo (se monta como `TIC`/`CENTRO`:
  `window.REFUERZO.montar(main, {api, YO, TOK, esc, toast})`). Mantiene app.js liviano.
- `aula/public/app.js` — agregar `['#/refuerzo', '🎓 Aula de Refuerzo']` a `menuFamilia`; ruta
  `p[0]==='refuerzo'` (cuenta del padre; con selector de hijo si hay varios); cargar `refuerzo.js`.
- `aula/public/index.html` — `<script src="/refuerzo.js?v=…">` + cache-bust de `app.js`/`estilos.css`.
- `aula/public/estilos.css` — estilos de la sección (hero, tarjetas, anillo de progreso, reproductor,
  estados vacíos), **usando los colores e identidad actuales** (variables `--col`, celeste, Libretín).

**Gestión del docente (reutilizando lo que ya hay):**
- Publicar grabación = la misma pantalla de "Recursos" del aula, con el tipo "Grabación".
- Programar clase en vivo = en el aula (usa su `meet` y una fecha/tema).

---

## 4) Funcionalidades nuevas (mínimas, lo demás se reutiliza)
1. Página Aula de Refuerzo (padre + alumno) con el diseño de referencia.
2. Reproductor **protegido** con sesión validada + marca de agua + "continuar viendo".
3. Tabla `clases_vivo` para programar sesiones (fecha/tema/estado/enlace) y recordatorios.
4. Filtros de biblioteca por curso/unidad/tema y buscador.
5. Favoritos y progreso de reproducción por alumno+video (amplía `recurso_visto`).

## 5) Integraciones externas necesarias
- **Video (gratis, v1):** YouTube "no listado" o Vimeo — ya soportados por la lista blanca de `recursos_tic`. El docente solo pega el enlace.
- **Clase en vivo:** Google Meet / Zoom (enlace que el docente ya puede registrar). Sin costo.
- **Futuro opcional:** Cloudflare Stream / Bunny Stream para URLs firmadas (solo si se necesita protección fuerte).

## 6) Costos estimados
- **v1 completa: S/ 0 / mes.** Todo reutiliza infraestructura existente; los videos viven gratis en YouTube/Vimeo; Meet/Zoom gratis.
- **Upgrade opcional (cuando haya instituciones usándolo):**
  - Bunny Stream: desde ~US$1–5/mes para empezar (muy barato), con URLs firmadas.
  - Cloudflare Stream: ~US$5/mes por 1,000 min almacenados + ~US$1 por 1,000 min vistos.
  - Se contrata **solo si** una institución exige protección total de enlaces.

## 7) Orden de implementación (por fases, probando cada una)
- **Fase 1** — Menú del padre/alumno + página Aula de Refuerzo conectada a datos reales (perfil, hero, recomendación, estados vacíos bien diseñados). *(empezamos por aquí)*
- **Fase 2** — Biblioteca + Clases grabadas (reuse `recursos_tic` + tipo `grabacion`), reproductor protegido, "visto"/"continuar viendo"/favoritos.
- **Fase 3** — Clases en vivo (`clases_vivo` + enlace Meet + recordatorios) y calendario.
- **Fase 4** — Zona de práctica (el padre la usa con su hijo) + Mi progreso (reuse `adaptativo`), todo en la cuenta del padre.
- **Fase 5** — Recomendaciones de Libretín (reuse `riesgo()`) afinadas + materiales descargables.

## 8) Privacidad y seguridad (Ley 29733)
- Todo pasa por sesión; el servidor valida `veAlumno` en cada consulta (un padre jamás ve a otro alumno).
- Grabaciones **centradas en el profesor/pizarra**; no almacenamos video de menores en ProfeTok.
- Reproductor con sesión + marca de agua; enlace crudo nunca expuesto.
- Migraciones `alter table ... add column` (no borran ni cambian datos académicos).

## 9) Lo que NO haré
- No cambio colores, logo (Libretín), ni el diseño general del cPanel.
- No toco asistencia, notas, tareas, bitácora, novedades ni mensajes.
- No duplico biblioteca, evaluaciones, progreso ni recomendaciones.
- No invento datos ni diagnósticos; sin contenido → estado vacío claro.
- No contrato infraestructura de pago en la v1.
