# Plano 06 — Institutos: jerarquía programa → curso → subcurso → criterios

> Documento de diseño (no es código aún). Recoge las ideas que el socio dejó por audio sobre **institutos/academias**. Construye SOBRE lo ya entregado: matrícula alumno↔curso (9.151.0), código visible del alumno (9.152.0), catálogo de cursos del colegio (9.149.0) y subtemas en lote (9.148.0). Stack real: Node `node:sqlite` + vanilla JS. Costo S/ 0. Privacidad Ley 29733: a la IA nunca van datos de alumnos.

## 0. El caso del socio (en sus palabras)
Un instituto de carreras técnicas. Un docente de **Computación** maneja varios cursos a la vez en el mismo grupo:
- **Programa/carrera:** Computación.
- **Cursos:** Ofimática, Diseño gráfico, Ensamblaje.
- **Subcursos** (dentro de Ofimática): Windows, Excel, Access, PowerPoint, Prácticas.
- Cada **subcurso** tiene sus **criterios de evaluación**.
- Cada **alumno** lleva lo suyo: José Alvitres → Diseño gráfico; Roberto del Con → Ofimática/Word. Con su **turno** (mañana/tarde).
- Al **tocar un alumno**, ver **qué tiene asignado y sus criterios**, para calificarlo en tiempo real.

## 1. Qué ya existe (no rehacer)
- `cursos` (por aula) → `evaluaciones` (por curso) → `notas` (por evaluación y alumno), con promedio. El docente ya crea sus cursos y subtemas (y en lote).
- `matricula (curso_id, alumno_id)`: define qué alumnos llevan cada curso; si un curso no tiene matrícula, lo llevan todos. El registro y la libreta ya filtran por esto.
- `cursos_colegio`: catálogo común del colegio para no reescribir.
- `alumnos.codigo_inst`: código visible (ej. 501) en registro, asistencia y carnet.

**Conclusión:** ya tenemos 2 niveles (curso → criterios) + asignación por alumno. Falta el **3.er nivel (subcursos)**, el **turno**, y una **vista de calificación centrada en el alumno**.

## 2. Modelo de datos propuesto (mínimo y compatible)
Reusar la tabla `cursos` dándole **jerarquía**, en vez de crear tablas nuevas:

| Cambio | SQL | Para qué |
|---|---|---|
| Padre de un curso | `alter table cursos add column curso_padre integer` | Un "curso" puede ser hijo de otro → **subcurso**. `null` = nivel raíz (como hoy). |
| Tipo/rótulo | `alter table cursos add column nivel_cur text` | `'programa'` / `'curso'` / `'subcurso'`, solo para mostrar bien. Opcional; se puede derivar del padre. |
| Turno del alumno | `alter table alumnos add column turno text` | `'mañana'` / `'tarde'` / `'noche'`. Filtro en registro/asistencia. |

- **Los criterios de evaluación** siguen siendo `evaluaciones` colgando del **curso hoja** (el subcurso). Cero cambios de esquema ahí.
- **La matrícula** sigue siendo `matricula(curso_id, alumno_id)`; se matricula al alumno en el **curso hoja** (subcurso) o en el curso, según el nivel que el instituto use. Compatible: sin matrícula = todos.
- **Promedios por nivel:** el promedio de un curso = promedio de sus subcursos (y cada subcurso = promedio de sus criterios). Se calcula recorriendo el árbol; no se guarda.

> Alternativa descartada: tablas separadas `programas`/`subcursos`. Más código, más JOINs y duplica lógica (crear, borrar, matricular, promediar) que ya existe para `cursos`. El árbol con `curso_padre` reusa todo.

> **Estado (actualizado):** A ✅ (9.153.0) · C ✅ (9.154.0) · B ✅ (9.155.0) · D ✅ (9.160.0, cohortes en matrícula). Extras entregados: libreta con subcursos agrupados (9.159.0) y export SIAGIE jerárquico + periodo (9.161.0). También «periodos del año» configurables por aula: bimestres/trimestres/semestres (9.158.0, Audio 2).

## 3. Etapas (entregar en trozos probados)

### Etapa A — Subcursos (3.er nivel)
- `curso_padre` + UI en ⚙️ Aula: un curso puede expandirse y agregar subcursos (reusa "subtemas en lote" para cargarlos rápido).
- `GET /api/aula` devuelve los cursos como árbol (o plano con `curso_padre`; el front arma el árbol).
- 📊 Notas: el selector de curso muestra la jerarquía (Ofimática ▸ Excel). El registro de un subcurso funciona igual que hoy.
- Riesgo: medio. Tocar `fichaAlumno` y la libreta para agrupar por programa/curso/subcurso.

### Etapa B — Turno
- `alumnos.turno` + filtro (mañana/tarde/noche) en Alumnos, Asistencia y Notas. Pequeño.

### Etapa C — Vista "Calificar al alumno" (tiempo real)
- Al tocar un alumno, una pestaña **Calificar**: muestra SOLO sus cursos/subcursos asignados (por matrícula) y sus criterios, con casillas de nota editables al toque (guardado inmediato, reusa `POST /api/notas`).
- Es la que el socio pidió explícitamente ("al tocar al alumno, ver qué tiene asignado y sus criterios para evaluarlo en tiempo real").
- Riesgo: medio. Es una vista nueva que reusa endpoints existentes.

### Etapa D (opcional) — Cohortes por ritmo
- La "etapa 2" que quedó de la matrícula: una etiqueta de cohorte/fecha de inicio para separar a los adelantados de los que recién empiezan dentro del mismo subcurso. Se puede modelar como subcursos distintos (ya cubierto) o con un campo `cohorte` en `matricula`.

## 4. Archivos que se tocarían
- `aula/server.js`: migraciones (`curso_padre`, `nivel_cur`, `turno`); `POST /api/curso` acepta `curso_padre`; `GET /api/aula` devuelve el árbol; `fichaAlumno` agrupa por jerarquía; promedio por nivel.
- `aula/public/app.js`: ⚙️ Aula (árbol de cursos/subcursos), 📊 Notas (selector jerárquico + filtro de turno), ficha del alumno (agrupado), nueva pestaña **Calificar**.
- `aula/xlsx.js` / reporte SIAGIE: export respetando la jerarquía.

## 5. Reglas que no se rompen
- **Compatibilidad total:** sin `curso_padre` todo queda como hoy (colegios normales no ven ningún cambio). Sin matrícula, un curso lo llevan todos. Sin turno, no se filtra.
- **Privacidad (Ley 29733):** a la IA solo contenido pedagógico; los datos del alumno (código, turno, notas) nunca salen a terceros.
- **Probar antes de publicar**; cada etapa sube `VERSION` + nota en `NOVEDADES.txt`; cache-busting de `app.js`.

## 6. Orden sugerido de entrega
A (subcursos) → C (calificar al alumno) → B (turno) → D (cohortes, si hace falta). A y C son el corazón de lo que el socio pidió.
