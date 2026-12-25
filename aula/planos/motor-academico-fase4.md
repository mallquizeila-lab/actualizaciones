# Motor académico configurable — FASE 4

**Fecha:** 25 dic 2026.

## Hecho y VERIFICADO (9.221.0)
- Nuevo `aula/academico.js`: capa de configuración por **tipo de institución**, sin tocar la base.
  Soporta **colegio, instituto, academia, cetpro, capacitación** (lo desconocido cae en «colegio»,
  así nada se rompe). Cada tipo define:
  - cómo se llama el grupo (Aula / Grupo / Taller) y el nivel (Grado / Ciclo / Nivel / Módulo / Curso),
  - periodos sugeridos (bimestre, trimestre, semestre, modular, mensual) y el de por defecto,
  - escalas de evaluación (vigesimal 0-20, literal AD/A/B/C, porcentaje, aprobado/desaprobado),
  - términos de personas (Alumno/Estudiante/Participante, Docente/Instructor/Facilitador, Familia/Apoderado),
  - si usa familias y si maneja carrera.
- `/api/yo` ahora entrega `academico` (la config del tipo de la institución), para que el frontend
  **adapte etiquetas y opciones** progresivamente sin imponer un único sistema.
- Pruebas: `aula/pruebas/academico.mjs` 10/10; `humo.mjs` comprueba que `/api/yo` la entrega (17/17).

## Pendiente (siguiente iteración, aditivo y reversible)
- Que el frontend USE `yo.academico` para mostrar «Ciclo/Taller/Participante» según el tipo
  (hoy el backend ya lo entrega; falta que las pantallas lo lean — cambio de etiquetas, bajo riesgo).
- Guardar por institución el periodo y la escala elegidos (hoy `aulas.periodos` y `aulas.escala`
  ya existen; falta exponer el selector según `academico.periodos/escalas`).
- Catálogo de carreras/módulos para academias/CETPRO (ya existe `esp_especialidad`/`esp_curso`
  para institutos; se puede reutilizar para los otros tipos).

## Por qué así
Es una capa que AÑADE configuración sin migrar datos ni romper el modelo escolar actual. El
esquema ya tenía las piezas (`tipo`, `escala`, `periodos`); esto las vuelve coherentes y
extensibles a más tipos de institución, que es lo que pide la FASE 4.
