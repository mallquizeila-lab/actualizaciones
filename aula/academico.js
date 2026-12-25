// 🎓 Motor académico configurable (FASE 4).
// Da, por TIPO de institución, la terminología y las opciones (cómo se agrupa a los
// estudiantes, qué periodos usa y con qué escalas se evalúa). NO toca la base de datos:
// es una capa de configuración que el frontend y los módulos pueden usar para ADAPTAR
// etiquetas y opciones sin imponer un único sistema. Aditivo y reversible.
//
// Tipos soportados: colegio, instituto, academia, cetpro, capacitacion.
// Lo no reconocido cae en 'colegio' (comportamiento actual), así nada se rompe.

// Escalas de evaluación disponibles (ya se usan 'vigesimal' y 'literal' en el sistema).
const ESCALAS = {
  vigesimal:   { id: 'vigesimal',   nombre: 'Vigesimal (0 a 20)',          min: 0, max: 20, aprueba: 11 },
  literal:     { id: 'literal',     nombre: 'Literal (AD, A, B, C)',       valores: ['AD', 'A', 'B', 'C'], aprueba: 'B' },
  porcentaje:  { id: 'porcentaje',  nombre: 'Porcentaje (0 a 100%)',       min: 0, max: 100, aprueba: 60 },
  binaria:     { id: 'binaria',     nombre: 'Aprobado / Desaprobado',      valores: ['Aprobado', 'Desaprobado'], aprueba: 'Aprobado' },
};

// Sistemas de periodos (cómo se divide el año/curso).
const PERIODOS = {
  bimestre: { id: 'bimestre', nombre: 'Bimestres', cantidad: 4 },
  trimestre: { id: 'trimestre', nombre: 'Trimestres', cantidad: 3 },
  semestre: { id: 'semestre', nombre: 'Semestres', cantidad: 2 },
  modular:  { id: 'modular',  nombre: 'Módulos', cantidad: 0 },   // 0 = cantidad libre
  mensual:  { id: 'mensual',  nombre: 'Mensual', cantidad: 0 },
};

// Modelo por tipo de institución. `grupo` = cómo se llama el aula/sección;
// `niveles` = cómo se organiza el avance; `terminos` = etiquetas de personas.
const MODELOS = {
  colegio: {
    tipo: 'colegio', nombre: 'Colegio',
    grupo: 'Aula', grupoPlural: 'Aulas', nivel: 'Grado',
    periodosSugeridos: ['bimestre', 'trimestre'], periodoDefecto: 'bimestre',
    escalasSugeridas: ['vigesimal', 'literal'], escalaDefecto: 'vigesimal',
    terminos: { estudiante: 'Alumno', estudiantes: 'Alumnos', docente: 'Docente', familia: 'Familia' },
    usaFamilias: true, usaCarrera: false,
  },
  instituto: {
    tipo: 'instituto', nombre: 'Instituto',
    grupo: 'Grupo', grupoPlural: 'Grupos', nivel: 'Ciclo',
    periodosSugeridos: ['semestre', 'modular'], periodoDefecto: 'semestre',
    escalasSugeridas: ['vigesimal', 'porcentaje'], escalaDefecto: 'vigesimal',
    terminos: { estudiante: 'Estudiante', estudiantes: 'Estudiantes', docente: 'Docente', familia: 'Apoderado' },
    usaFamilias: true, usaCarrera: true,
  },
  academia: {
    tipo: 'academia', nombre: 'Academia',
    grupo: 'Grupo', grupoPlural: 'Grupos', nivel: 'Nivel',
    periodosSugeridos: ['mensual', 'modular', 'bimestre'], periodoDefecto: 'mensual',
    escalasSugeridas: ['vigesimal', 'porcentaje'], escalaDefecto: 'vigesimal',
    terminos: { estudiante: 'Estudiante', estudiantes: 'Estudiantes', docente: 'Profesor', familia: 'Apoderado' },
    usaFamilias: true, usaCarrera: false,
  },
  cetpro: {
    tipo: 'cetpro', nombre: 'CETPRO / Centro técnico',
    grupo: 'Taller', grupoPlural: 'Talleres', nivel: 'Módulo',
    periodosSugeridos: ['modular', 'semestre'], periodoDefecto: 'modular',
    escalasSugeridas: ['vigesimal', 'binaria'], escalaDefecto: 'vigesimal',
    terminos: { estudiante: 'Participante', estudiantes: 'Participantes', docente: 'Instructor', familia: 'Apoderado' },
    usaFamilias: false, usaCarrera: true,
  },
  capacitacion: {
    tipo: 'capacitacion', nombre: 'Centro de capacitación',
    grupo: 'Grupo', grupoPlural: 'Grupos', nivel: 'Curso',
    periodosSugeridos: ['modular', 'mensual'], periodoDefecto: 'modular',
    escalasSugeridas: ['binaria', 'porcentaje'], escalaDefecto: 'binaria',
    terminos: { estudiante: 'Participante', estudiantes: 'Participantes', docente: 'Facilitador', familia: 'Contacto' },
    usaFamilias: false, usaCarrera: true,
  },
};

const TIPOS = Object.keys(MODELOS);

// Devuelve la configuración del tipo pedido (o 'colegio' por defecto: no rompe lo actual),
// ya resuelta con los objetos de periodos y escalas listos para el frontend.
function config(tipo) {
  const m = MODELOS[tipo] || MODELOS.colegio;
  return {
    ...m,
    periodos: m.periodosSugeridos.map(p => PERIODOS[p]).filter(Boolean),
    escalas: m.escalasSugeridas.map(e => ESCALAS[e]).filter(Boolean),
  };
}

module.exports = { config, MODELOS, ESCALAS, PERIODOS, TIPOS };
