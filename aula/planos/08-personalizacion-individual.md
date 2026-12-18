# Plano 08 · Personalización individual de cada alumno (diagnóstico)

> **Estado: DIAGNÓSTICO para aprobación. NO se ha tocado código, NO se ha desplegado nada.** Esperando autorización explícita.
>
> Requisito: experiencia educativa **individual por alumno**, no solo por grado. Libretín adapta los contenidos al perfil de cada alumno. Regla fundamental: **no mostrar contenido genérico cuando existe información individual**; no confundir a dos alumnos del mismo salón.

---

## 1. La buena noticia: ProfeTok YA es individual en los datos

Casi todo lo que pides **ya se calcula por alumno** (`alumno_id`), no por grado. Lo que falta es **mostrarlo** de forma individual en la experiencia de la familia (hoy parte del contenido se lista por aula).

| Lo que ya existe (por alumno) | Dónde | Sirve para |
|---|---|---|
| **Ficha completa del alumno** `fichaAlumno(aid)` | server.js:234 | Identidad, cursos, promedios, evaluaciones, asistencia, tareas, incidencias |
| **Riesgo** `riesgo(aid)` | server.js | Qué necesita atención (notas, asistencia, entregas, tendencia) |
| **Logros** `logros(aid)` | server.js | XP, nivel, insignias — por alumno |
| **Dominio por tema** `dominioDe(aid,curso)` (0–100, Elo) | adaptativo.js:44 | Qué domina / qué le cuesta, **tema por tema** |
| **Motor adaptativo** `elegir(aid,curso)` | adaptativo.js:50 | Qué ejercicio sigue, con dificultad que reta sin frustrar |
| **Intentos por ítem** `intentos_item` | adaptativo.js | En qué se equivoca (aciertos/fallos, tiempo) |
| **Recomendación** `recomendar(ficha)` | refuerzo.js:26 | Curso más flojo del alumno |
| **Aislamiento por hijo** `veAlumno`, `familia` | server.js:133 | Seguridad: cada padre solo ve a sus hijos; al cambiar de hijo se recarga todo |

**Conclusión:** la "inteligencia individual" (qué domina, qué aprende, en qué se equivoca, qué reforzar, qué sigue) **ya es calculable hoy** con estos datos. No hay que crear un alumno nuevo ni una plataforma nueva: hay que **componer** y **mostrar** lo individual.

---

## 2. Mapa de tu requisito → lo que hay y lo que falta

### 1. Identidad académica — ✅ ya existe
- Identificador único (`alumnos.id`), institución (`colegios`), nivel/grado/sección (`aulas`), cursos y subcursos (`cursos` + `curso_padre`, 2 niveles = curso→competencias/capacidades), evaluaciones por curso. Todo en `fichaAlumno`.
- *Nota:* "competencias" hoy se representan con **subcursos** (`curso_padre`) y **títulos de evaluación**. No hay una tabla formal de competencias del currículo nacional; si la quieres explícita, es un añadido opcional (ver §5).

### 2. Personalización educativa — ⚠️ parte ya, parte es el hueco
- **Ejercicios adaptados a su nivel:** ✅ ya (motor adaptativo por dominio).
- **Evaluaciones según sus competencias:** ✅ ya (evaluaciones por curso/subcurso del alumno).
- **Recomendaciones según resultados:** ✅ ya (curso más flojo); se enriquecerá para llevar directo a la clase/ejercicio (es la **Fase 4-C2**, pendiente).
- **Clases / videos / fichas según sus temas:** ⚠️ **ESTE es el hueco.** Hoy las clases grabadas, la biblioteca y los recursos se publican **por aula** (`recursos_interactivos.aula_id`) y se listan igual para todos los del salón. Pero **cada recurso ya tiene `tema` y `unidad`** (recursos_tic.js:23-24), así que se pueden **ordenar/filtrar por las necesidades del alumno** (sus temas flojos) sin crear contenido nuevo.

### 3. Inteligencia individual de Libretín — ⚠️ los datos están, falta el "perfil" unificado
Hoy cada señal vive separada. Falta un **perfil educativo del alumno** que las junte en un solo lugar para Libretín:
- **Qué domina:** temas con `dominio ≥ 70`.
- **Qué está aprendiendo:** temas con intentos pero dominio medio (40–69).
- **En qué se equivoca:** temas/ítems con más fallos en `intentos_item`.
- **Qué reforzar:** temas más flojos (`dominio < 40`) + curso de menor promedio.
- **Qué hacer después:** `elegir()` (próximo ejercicio) + el recurso del tema flojo.
- **Adaptar dificultad:** ✅ ya (Elo). **Adaptar explicaciones/ejemplos/vocabulario:** ⚠️ ver §4 (límite honesto).

### 4. Actualización automática — ✅ ya es inherente
Todo se **calcula al momento de leer** (no hay copias cacheadas): al cambiar una nota, tarea, asistencia o un intento de práctica, la siguiente carga del alumno ya refleja el cambio. No hay que sincronizar nada.

### 5. Seguridad — ✅ ya cumplida
`veAlumno` valida en el servidor en cada consulta; al cambiar de hijo en el cPanel, se recarga el perfil completo del hijo seleccionado (nada se mezcla). Lo mantendremos en cada endpoint nuevo.

---

## 3. El hueco real y cómo cerrarlo (reutilizando módulos)

Son **dos** piezas, ambas reutilizando lo existente:

### Pieza A — Perfil educativo del alumno (componer lo que ya hay)
- Nuevo endpoint `GET /api/perfil?alumno=<id>` (valida `veAlumno`) que arma el perfil de Libretín: `{domina[], aprendiendo[], seEquivoca[], reforzar[], siguiente, cursos con dominio por tema, recomendacion}`.
- **No guarda nada nuevo**: lee `dominioDe`, `intentos_item`, `riesgo`, `fichaAlumno`, `recomendar`. Es composición pura.
- Lo consume el Aula de Refuerzo de la familia y la ficha del alumno.

### Pieza B — Contenido ordenado por las necesidades del alumno
- Las clases/videos/fichas del aula se **ordenan y marcan** según el perfil: primero los recursos cuyo `tema` coincide con los temas flojos del alumno ("para ti, [Nombre]: refuerza *Fracciones*"), luego el resto del grado.
- Reutiliza `recursos_interactivos` (ya tiene `tema`/`unidad`) y el filtro por `curso`. Sin contenido nuevo: es **relevancia individual** sobre la biblioteca del aula.
- **Regla fundamental respetada:** si el alumno tiene datos (dominio, notas), se muestra lo individual; **solo** si no hay señal todavía se cae al contenido general del grado, y se dice honestamente ("aún estamos conociendo a [Nombre]"). Nunca genérico cuando hay información individual.
- Dos alumnos del mismo salón ven la **misma biblioteca** pero **ordenada distinto** y con recomendaciones distintas, según su propio dominio. No se confunden porque todo se filtra por `alumno_id`, nunca solo por aula.

### Lo que conecta con trabajo ya planificado
- **Fase 4-C2** (recomendaciones accionables de Libretín: "ver esta clase / practicar este tema") es exactamente la Pieza B aplicada a la recomendación. Se puede unificar.
- **Fase 4-C3** (boletín del padre) mostrará este perfil individual resumido.

---

## 4. Límite honesto: adaptar vocabulario y ejemplos (sin IA)

Pediste que Libretín "adapte sus explicaciones, ejemplos, vocabulario y dificultad a cada alumno". Separo lo que es gratis y seguro de lo que necesitaría IA:

- **✅ Sin IA, ya o fácil:** dificultad (Elo, ya), selección del tema a trabajar, elegir el ejercicio/recurso correcto, usar el **nombre** del alumno, apuntar a **su** tema flojo, mostrar la pista/explicación **del ejercicio** (ya existen por ítem), y un **tono por grado** (frases plantilla más simples para primaria baja, más formales para secundaria).
- **⚠️ Requiere IA (y por ahora el acuerdo es sin IA / costo S/0):** **reescribir dinámicamente** las explicaciones, inventar ejemplos nuevos por alumno o cambiar el vocabulario de un texto al vuelo. Eso no se puede hacer "de verdad" sin un modelo de lenguaje.
  - *Propuesta:* lograr la personalización **real y gratuita** con selección + plantillas por grado + datos del alumno (cubre la mayoría del valor), y dejar la reescritura por IA como **opción futura** claramente marcada, que decidirías tú por su costo. No simular que hay IA cuando no la hay (coherente con tu regla de no inventar).

---

## 5. Opcional (si lo quieres explícito): competencias del currículo
Hoy las "competencias" se infieren de subcursos y evaluaciones. Si quieres un modelo formal (p. ej. competencias del CNEB por área/grado) para "evaluaciones según sus competencias" de forma estructurada, es un añadido: una tabla `competencias` ligada a `cursos`, que el docente llena o que se precarga por grado. **No es obligatorio** para la personalización de §3; lo señalo como mejora separada.

---

## 6. Qué haría al aprobar (orden, con prueba en cada paso)
1. **Perfil del alumno** `GET /api/perfil` (composición; valida `veAlumno`). → *test backend + aislamiento entre hijos.*
2. **Contenido por necesidad:** ordenar/marcar clases, videos y fichas por los temas flojos del alumno, con el fallback honesto. → *test de relevancia + "dos alumnos, dos órdenes".*
3. **Libretín individual en la UI:** el Aula de Refuerzo y la ficha muestran "qué domina / aprende / se equivoca / reforzar / siguiente" con el nombre del alumno. → *test navegador escritorio+móvil.*
4. (Se integra con Fase 4-C2/C3, que ya estaban pendientes.)
5. Regresión de fases 1–3 + Fase 4-1; VERSION + NOVEDADES + cache-bust.

**Costo: S/ 0** (composición de datos existentes). Sin IA, salvo que tú decidas la reescritura por IA de §4 como mejora futura.

---

## 7. Decisiones que necesito antes de programar
- **P1** · ¿La personalización de vocabulario/ejemplos la hacemos **sin IA** (selección + plantillas por grado, recomendado por costo) por ahora, dejando la reescritura por IA como opción futura?
- **P2** · ¿Quieres el modelo **formal de competencias** (§5) ahora, o seguimos con subcursos/evaluaciones como hoy?
- **P3** · Prioridad: ¿esto va **antes**, **después** o **junto** con la suscripción que ya autorizaste? (ambos reutilizan el Aula de Refuerzo; puedo hacer la personalización primero porque no depende de cobros.)
