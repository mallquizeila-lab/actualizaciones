# ProfeTok — Guía de configuración desde cero (fiel a la plataforma real)

> Nota: las imágenes de esta guía son **capturas reales de ProfeTok** (no mockups).
> Roles que existen hoy en el sistema: **Dueño** (tú, plataforma) · **Director(a)** · **Secretaría** · **Docente** · **Familia** · **Alumno**.
> No existen todavía los roles «Auxiliar de educación» ni un subpanel propio de «Educación Física» → ver **Bloque 3 (propuesta)**.

Aclaración importante frente a los diagramas de ejemplo: ProfeTok **no** pide «Código Modular» ni «Registro Institucional» para funcionar (se puede agregar como dato opcional si lo quieres). La cuenta se crea con correo y en 1 minuto. Todo lo demás (especialidades, docentes, matrícula) es real y está abajo.

---

## BLOQUE 1 — Instituto / CETPRO (multi‑especialidad)

**Objetivo:** dejar el instituto listo para matricular por carrera, con docentes por especialidad y una secretaría que administra.

### Paso 1 · Crear la cuenta del Director
1. Entra a **profetok.yupitok.com** → botón **«Probar gratis»**.
2. En el formulario pon: tu **nombre**, **correo**, **contraseña**, el **nombre del instituto** y elige **¿Quién eres? → Soy director(a) de un instituto**.
3. Listo: entras a tu panel con **prueba gratis** (hoy, además, todo es **100% gratis hasta el 31 de enero de 2027**).

![Crear cuenta de director de instituto](img/01-crear-cuenta.png)

> El director tiene **acceso total**: especialidades, módulos, cursos, grupos, docentes, secretaría, pagos, matrícula, horarios y tablero de alertas.

### Paso 2 · Armar el catálogo académico (Especialidad → Módulo → Curso)
1. Menú **🎓 Avance** → botón **«Gestionar catálogo»**.
2. Crea tus **Especialidades** (carreras): Computación e Informática, Cosmetología, Gastronomía…
3. Dentro de cada una, crea **Módulos** (ej. Ofimática, Diseño Gráfico, Ensamblaje de PCs).
4. Dentro de cada módulo, crea **Cursos** (ej. Ofimática → Windows, Word, Excel, Access, PowerPoint).
5. Atajo: botón **«Sembrar ejemplo»** carga la carrera **Computación** completa para que la edites.

> Esto es lo que hace único al instituto: el alumno cursa **una especialidad** y avanza **módulo por módulo, curso por curso** (estado ⬜ pendiente / 🟡 en proceso / ✅ completado).

![Pestaña Avance: especialidad, módulos y cursos con su estado por alumno](img/03-avance.png)

### Paso 3 · Crear los grupos (aulas) de cada carrera
1. En **🏛️ Instituto** (o desde el aula) → **«Nuevo grupo»**.
2. Completa: **Nombre** (ej. «Computación mañana»), **Carrera**, **Ciclo** (opcional), **Turno** (mañana/tarde/noche), **Escala de notas** (0–20 o letras), **Periodos** (bimestres/trimestres/semestres), **Docente a cargo**, **enlace de Google Meet** (opcional) y **Horario** (opcional).
3. Guarda. Durante el periodo gratis puedes crear **todos los grupos que necesites** (sin tope de 2).

### Paso 4 · Agregar docentes y secretaría
1. Menú **📋 Mi equipo** → **«➕ Agregar docente»**: nombre, correo y **¿qué carrera enseña?**. Se le crea el acceso y le entregas correo + contraseña (él la cambia al entrar). **Los docentes no cuestan extra** (el plan se cobra por alumno).
2. **«🧑‍💼 Agregar secretaria»**: nombre y correo. Puedes tener **hasta 5**.

![Mi equipo: docentes y secretaría, con botones Agregar docente / Agregar secretaria](img/02-mi-equipo.png)

### Paso 5 · Matricular alumnos
1. En un grupo → **«Agregar alumno»** (uno a uno) o **«Pegar lista»** (pegas toda la nómina de una vez).
2. Centro de matrícula: menú **📚 Matrícula** (director y secretaría). Filtras por **Carrera → Turno → Docente**, y asignas/mueves alumnos, cambias su turno o su carrera. Todo se sincroniza al instante.
3. Asigna a cada alumno su **especialidad** desde **🎓 Avance → Inscribir**.

![Matrícula por carrera: filtros Carrera/Turno/Docente y asignación por alumno](img/04-matricula.png)

### Paso 6 · Operación diaria
- **🕘 Horario** por grupo: clase por clase (día, hora, curso, nota). Aparece también en la ficha del alumno (lo ven la familia y el alumno).

![Horario de clases por día y curso](img/05-horario.png)
- **🎓 Avance**: marcas el progreso por curso/módulo; se ve la barra por alumno y en la ficha.
- **🔔 Avisos automáticos**: cuando la secretaría matricula/mueve a un alumno o cambia un horario, le llega aviso al **docente** del grupo y **copia a la dirección**.

### Permisos (Instituto)
| Acción | Director | Secretaría | Docente |
|---|:--:|:--:|:--:|
| Especialidades/módulos/cursos | ✅ | ❌ | ✅ (su carrera) |
| Crear grupos y asignar docente | ✅ | ✅ | ❌ |
| Matricular / mover alumnos | ✅ | ✅ | ❌ |
| Horario del grupo | ✅ | ✅ | ✅ (su grupo) |
| Notas / avance pedagógico | ✅ | ❌ | ✅ (sus grupos) |
| Asistencia (incl. QR) | ✅ | ✅ | ✅ |
| Pagos / mensualidad | ✅ | ✅ | ❌ |

---

## BLOQUE 2 — Colegio (Primaria y Secundaria)

### Paso 1 · Crear la cuenta del Director
Igual que el instituto, pero elige **tipo: Colegio**. Nombre del colegio, correo y contraseña.

### Paso 2 · Crear las aulas por Nivel / Grado / Sección
1. **«Nueva aula»**: **Nombre** (ej. «3.° B Primaria»), **Nivel** (Inicial/Primaria/Secundaria), **Grado**, **Sección**, **Escala** (letras AD/A/B/C o 0–20) y **Periodos**.
2. Repite por cada sección. Durante el periodo gratis, sin tope de aulas.

### Paso 3 · Agregar docentes y secretaría
1. **📋 Mi equipo → ➕ Agregar docente**. Al crear/editar el aula, el director asigna el **docente a cargo** (tutor del aula).
2. **🧑‍💼 Agregar secretaria** (hasta 5): toma asistencia (incluida la de QR), matricula y atiende a las familias. **No pone notas.**

### Paso 4 · Áreas/cursos CNEB dentro del aula
1. En cada aula, el docente crea sus **cursos/áreas** (Comunicación, Matemática, Ciencia, Personal Social…) y sus **evaluaciones** por periodo.
2. Las notas se registran por curso (AD/A/B/C o 0–20) y alimentan la libreta y las alertas.

### Paso 5 · Alumnos y familias
1. **«Agregar alumno»** o **«Pegar lista»** por aula.
2. Botón **👨‍👩‍👧** en cada alumno → **invitar a la familia** (enlace por WhatsApp o cuenta lista sin correo). La familia ve solo a su hijo(a): notas, asistencia, tareas y comunicados.

### Permisos (Colegio)
| Acción | Director | Secretaría | Docente |
|---|:--:|:--:|:--:|
| Crear aulas / asignar tutor | ✅ | ❌ | ❌ |
| Notas y áreas CNEB | ✅ | ❌ | ✅ (sus aulas) |
| Asistencia (incl. QR) | ✅ | ✅ | ✅ |
| Tareas / bitácora / comunicados | ✅ | ❌ | ✅ (sus aulas) |
| Matrícula / familias | ✅ | ✅ | ✅ (sus aulas) |
| Pagos / mensualidad | ✅ | ✅ | ❌ |

---

## BLOQUE 3 — Subpaneles específicos (PROPUESTA — aún no existe)

> Hoy ProfeTok NO tiene estos dos roles. Esta es la propuesta de diseño, con sus permisos y lo que costaría construirla. Mi recomendación: **no crear roles “pesados” nuevos**, sino **variantes del docente con un “ámbito” (alcance) configurable**, para mantenerlo barato y sin romper nada.

### 3A · Docente de Educación Física (variante de Docente)
Diferencia con un docente de aula: **no** tiene una sola sección; **atraviesa varios grados/secciones**.
- **Alcance:** se le asignan **varias aulas** (no una sola tutoría).
- **Evalúa por competencias motrices** (CNEB: «Se desenvuelve de manera autónoma a través de su motricidad», etc.) con AD/A/B/C.
- **Asistencia a su hora** (su bloque de E. F.), sin tocar la asistencia de otras áreas.
- **Bitácora** de logros/incidencias deportivas; comunicados a familias de sus grupos.
- **No** ve ni edita notas de otras áreas.

### 3B · Auxiliar de educación (rol nuevo, administrativo‑conductual)
Pensado para **control y acompañamiento**, no para enseñar.
- **Asistencia y puntualidad** de todo el nivel/turno asignado (tardanzas, permisos, salidas).
- **Incidencias de conducta** (bitácora conductual) y **citas a apoderados**.
- **Comunicados** a familias (tardanza, falta, conducta) y **alertas** a dirección/tutor.
- **NO** pone notas, **NO** edita contenido pedagógico, **NO** ve datos sensibles de salud sin autorización.

### Matriz de permisos propuesta
| Acción | Auxiliar | Doc. E. Física | (ref.) Secretaría |
|---|:--:|:--:|:--:|
| Asistencia / tardanzas | ✅ (su nivel/turno) | ✅ (su hora) | ✅ |
| Incidencias de conducta | ✅ | ✅ (deportivas) | ❌ |
| Notas / evaluación | ❌ | ✅ (solo E. F.) | ❌ |
| Contenido pedagógico | ❌ | ✅ (su área) | ❌ |
| Comunicados a familias | ✅ | ✅ (sus grupos) | ✅ |
| Matrícula / pagos | ❌ | ❌ | ✅ |

### Cómo lo construiría (barato y sin romper)
1. **Reusar el rol `docente`** + un campo **`alcance`** en el usuario: `{ tipo: 'aula' | 'area' | 'auxiliar', aulas:[...], area:'E.F.' }`. Así no hay que reescribir permisos por todos lados.
2. **E. Física** = docente con `alcance.tipo='area'` y varias aulas: ya reusa notas, asistencia, bitácora y comunicados, filtrados a sus grupos/área.
3. **Auxiliar** = `alcance.tipo='auxiliar'`: se le ocultan las pestañas de notas/contenido (como ya se le ocultan a la secretaria) y se le muestran Asistencia + Bitácora conductual + Comunicados del nivel/turno asignado.
4. Estimado: **E. Física** ~medio día (casi todo ya existe); **Auxiliar** ~1 día (nuevas vistas de conducta + alcance por nivel/turno).

---

### Resumen de los 3 bloques
- **Instituto:** director → catálogo (especialidad/módulo/curso) → grupos por carrera/turno → docentes por especialidad + secretaría → matrícula y horario.
- **Colegio:** director → aulas por nivel/grado/sección → docentes (tutor) + secretaría → áreas CNEB y notas → alumnos y familias.
- **Subpaneles (propuesta):** E. Física (docente multi‑grado por área) y Auxiliar (control conductual y de asistencia, sin notas), ambos como **variantes de docente con alcance**, para no inflar el sistema.
