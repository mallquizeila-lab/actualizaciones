// 📚 Currículo Nacional de la Educación Básica (CNEB) — Perú, MINEDU.
// Competencias y capacidades OFICIALES por área. Se inyectan en el prompt del Planificador
// para que la IA use los nombres exactos (sin inventarlos ni fusionarlos). Los desempeños
// varían por grado/ciclo: la IA los redacta alineados a la capacidad elegida y al grado.
// Fuente: CNEB (R.M. 281-2016-MINEDU y modificatorias) y Programas Curriculares de Inicial,
// Primaria y Secundaria. Verificar siempre contra el documento oficial vigente del MINEDU.

const sinAcentos = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

// Los 7 enfoques transversales oficiales del CNEB (son estos, no otros).
const ENFOQUES = [
  'Enfoque de derechos',
  'Enfoque inclusivo o de atención a la diversidad',
  'Enfoque intercultural',
  'Enfoque de igualdad de género',
  'Enfoque ambiental',
  'Enfoque de orientación al bien común',
  'Enfoque de búsqueda de la excelencia'
];

// Competencias transversales (se desarrollan desde todas las áreas).
const TRANSVERSALES = [
  ['Se desenvuelve en entornos virtuales generados por las TIC', ['Personaliza entornos virtuales', 'Gestiona información del entorno virtual', 'Interactúa en entornos virtuales', 'Crea objetos virtuales en diversos formatos']],
  ['Gestiona su aprendizaje de manera autónoma', ['Define metas de aprendizaje', 'Organiza acciones estratégicas para alcanzar sus metas de aprendizaje', 'Monitorea y ajusta su desempeño durante el proceso de aprendizaje']]
];

// Áreas con sus competencias y capacidades oficiales. El orden importa: las más específicas
// (secundaria: Ciencias Sociales, DPCC) van antes de «Personal Social» para que ganen.
const AREAS = [
  {
    nom: 'Comunicación', re: /comunica|lenguaje|lectura|plan lector|castellano|lengua materna/,
    comp: [
      ['Se comunica oralmente en su lengua materna', ['Obtiene información del texto oral', 'Infiere e interpreta información del texto oral', 'Adecúa, organiza y desarrolla las ideas de forma coherente y cohesionada', 'Utiliza recursos no verbales y paraverbales de forma estratégica', 'Interactúa estratégicamente con distintos interlocutores', 'Reflexiona y evalúa la forma, el contenido y el contexto del texto oral']],
      ['Lee diversos tipos de textos escritos en su lengua materna', ['Obtiene información del texto escrito', 'Infiere e interpreta información del texto', 'Reflexiona y evalúa la forma, el contenido y el contexto del texto']],
      ['Escribe diversos tipos de textos en su lengua materna', ['Adecúa el texto a la situación comunicativa', 'Organiza y desarrolla las ideas de forma coherente y cohesionada', 'Utiliza convenciones del lenguaje escrito de forma pertinente', 'Reflexiona y evalúa la forma, el contenido y el contexto del texto escrito']]
    ]
  },
  {
    nom: 'Matemática', re: /matemat|logico|aritmet|geometr|algebra/,
    comp: [
      ['Resuelve problemas de cantidad', ['Traduce cantidades a expresiones numéricas', 'Comunica su comprensión sobre los números y las operaciones', 'Usa estrategias y procedimientos de estimación y cálculo', 'Argumenta afirmaciones sobre las relaciones numéricas y las operaciones']],
      ['Resuelve problemas de regularidad, equivalencia y cambio', ['Traduce datos y condiciones a expresiones algebraicas y gráficas', 'Comunica su comprensión sobre las relaciones algebraicas', 'Usa estrategias y procedimientos para encontrar equivalencias y reglas generales', 'Argumenta afirmaciones sobre relaciones de cambio y equivalencia']],
      ['Resuelve problemas de forma, movimiento y localización', ['Modela objetos con formas geométricas y sus transformaciones', 'Comunica su comprensión sobre las formas y relaciones geométricas', 'Usa estrategias y procedimientos para medir y orientarse en el espacio', 'Argumenta afirmaciones sobre relaciones geométricas']],
      ['Resuelve problemas de gestión de datos e incertidumbre', ['Representa datos con gráficos y medidas estadísticas o probabilísticas', 'Comunica su comprensión de los conceptos estadísticos y probabilísticos', 'Usa estrategias y procedimientos para recopilar y procesar datos', 'Sustenta conclusiones o decisiones con base en la información obtenida']]
    ]
  },
  {
    nom: 'Educación Física', re: /educacion fisica|ed\.?\s*fisica|psicomotr|deporte|motricidad/,
    comp: [
      ['Se desenvuelve de manera autónoma a través de su motricidad', ['Comprende su cuerpo', 'Se expresa corporalmente']],
      ['Asume una vida saludable', ['Comprende las relaciones entre la actividad física, alimentación, postura e higiene personal y del ambiente, y la salud', 'Incorpora prácticas que mejoran su calidad de vida']],
      ['Interactúa a través de sus habilidades sociomotrices', ['Se relaciona utilizando sus habilidades sociomotrices', 'Crea y aplica estrategias y tácticas de juego']]
    ]
  },
  {
    nom: 'Ciencia y Tecnología', re: /ciencia|cyt\b|c\.?t\.?\b|ambiente|tecnolog|biolog|fisica|quimica|naturales/,
    comp: [
      ['Indaga mediante métodos científicos para construir sus conocimientos', ['Problematiza situaciones para hacer indagación', 'Diseña estrategias para hacer indagación', 'Genera y registra datos o información', 'Analiza datos e información', 'Evalúa y comunica el proceso y resultados de su indagación']],
      ['Explica el mundo físico basándose en conocimientos sobre los seres vivos, materia y energía, biodiversidad, Tierra y universo', ['Comprende y usa conocimientos sobre los seres vivos, materia y energía, biodiversidad, Tierra y universo', 'Evalúa las implicancias del saber y del quehacer científico y tecnológico']],
      ['Diseña y construye soluciones tecnológicas para resolver problemas de su entorno', ['Determina una alternativa de solución tecnológica', 'Diseña la alternativa de solución tecnológica', 'Implementa y valida la alternativa de solución tecnológica', 'Evalúa y comunica el funcionamiento y los impactos de su alternativa de solución tecnológica']]
    ]
  },
  {
    nom: 'Ciencias Sociales', re: /ciencias sociales|histori|geograf|economi/,
    comp: [
      ['Construye interpretaciones históricas', ['Interpreta críticamente fuentes diversas', 'Comprende el tiempo histórico', 'Elabora explicaciones sobre procesos históricos']],
      ['Gestiona responsablemente el espacio y el ambiente', ['Comprende las relaciones entre los elementos naturales y sociales', 'Maneja fuentes de información para comprender el espacio geográfico y el ambiente', 'Genera acciones para conservar el ambiente local y global']],
      ['Gestiona responsablemente los recursos económicos', ['Comprende las relaciones entre los elementos del sistema económico y financiero', 'Toma decisiones económicas y financieras']]
    ]
  },
  {
    nom: 'Desarrollo Personal, Ciudadanía y Cívica', re: /ciudadan|civic|desarrollo personal|dpcc|tutoria/,
    comp: [
      ['Construye su identidad', ['Se valora a sí mismo', 'Autorregula sus emociones', 'Reflexiona y argumenta éticamente', 'Vive su sexualidad de manera integral y responsable de acuerdo a su etapa de desarrollo y madurez']],
      ['Convive y participa democráticamente en la búsqueda del bien común', ['Interactúa con todas las personas', 'Construye normas y asume acuerdos y leyes', 'Maneja conflictos de manera constructiva', 'Delibera sobre asuntos públicos', 'Participa en acciones que promueven el bienestar común']]
    ]
  },
  {
    nom: 'Personal Social', re: /personal social|personal-social|\bps\b/,
    comp: [
      ['Construye su identidad', ['Se valora a sí mismo', 'Autorregula sus emociones', 'Reflexiona y argumenta éticamente', 'Vive su sexualidad de manera integral y responsable de acuerdo a su etapa de desarrollo y madurez']],
      ['Convive y participa democráticamente en la búsqueda del bien común', ['Interactúa con todas las personas', 'Construye normas y asume acuerdos y leyes', 'Maneja conflictos de manera constructiva', 'Delibera sobre asuntos públicos', 'Participa en acciones que promueven el bienestar común']],
      ['Construye interpretaciones históricas', ['Interpreta críticamente fuentes diversas', 'Comprende el tiempo histórico', 'Elabora explicaciones sobre procesos históricos']],
      ['Gestiona responsablemente el espacio y el ambiente', ['Comprende las relaciones entre los elementos naturales y sociales', 'Maneja fuentes de información para comprender el espacio geográfico y el ambiente', 'Genera acciones para conservar el ambiente local y global']],
      ['Gestiona responsablemente los recursos económicos', ['Comprende las relaciones entre los elementos del sistema económico y financiero', 'Toma decisiones económicas y financieras']]
    ]
  },
  {
    nom: 'Arte y Cultura', re: /arte|cultura|musica|danza|teatro|artistic|plastic/,
    comp: [
      ['Aprecia de manera crítica manifestaciones artístico-culturales', ['Percibe manifestaciones artístico-culturales', 'Contextualiza las manifestaciones artístico-culturales', 'Reflexiona creativa y críticamente sobre las manifestaciones artístico-culturales']],
      ['Crea proyectos desde los lenguajes artísticos', ['Explora y experimenta los lenguajes del arte', 'Aplica procesos creativos', 'Evalúa y socializa sus procesos y proyectos']]
    ]
  },
  {
    nom: 'Inglés como lengua extranjera', re: /ingles|english/,
    comp: [
      ['Se comunica oralmente en inglés como lengua extranjera', ['Obtiene información de textos orales', 'Infiere e interpreta información de textos orales', 'Adecúa, organiza y desarrolla las ideas de forma coherente y cohesionada', 'Utiliza recursos no verbales y paraverbales de forma estratégica', 'Interactúa estratégicamente con distintos interlocutores', 'Reflexiona y evalúa la forma, el contenido y el contexto del texto oral']],
      ['Lee diversos tipos de textos escritos en inglés como lengua extranjera', ['Obtiene información del texto escrito', 'Infiere e interpreta información del texto', 'Reflexiona y evalúa la forma, el contenido y el contexto del texto']],
      ['Escribe diversos tipos de textos en inglés como lengua extranjera', ['Adecúa el texto a la situación comunicativa', 'Organiza y desarrolla las ideas de forma coherente y cohesionada', 'Utiliza convenciones del lenguaje escrito de forma pertinente', 'Reflexiona y evalúa la forma, el contenido y el contexto del texto escrito']]
    ]
  },
  {
    nom: 'Educación Religiosa', re: /religios|religion|etica/,
    comp: [
      ['Construye su identidad como persona humana, amada por Dios, digna, libre y trascendente, comprendiendo la doctrina de su propia religión, abierto al diálogo con las que le son cercanas', ['Conoce a Dios y asume su identidad religiosa y espiritual como persona digna, libre y trascendente', 'Cultiva y valora las manifestaciones religiosas de su entorno argumentando su fe de manera comprensible y respetuosa']],
      ['Asume la experiencia del encuentro personal y comunitario con Dios en su proyecto de vida en coherencia con su creencia religiosa', ['Transforma su entorno desde el encuentro personal y comunitario con Dios y desde la fe que profesa', 'Actúa coherentemente en razón de su fe según los principios de su conciencia moral en situaciones concretas de la vida']]
    ]
  },
  {
    nom: 'Educación para el Trabajo', re: /trabajo|ept\b|emprend/,
    comp: [
      ['Gestiona proyectos de emprendimiento económico o social', ['Crea propuestas de valor', 'Aplica habilidades técnicas', 'Trabaja cooperativamente para lograr objetivos y metas', 'Evalúa los resultados del proyecto de emprendimiento']]
    ]
  }
];

// Devuelve el bloque de referencia del CNEB para el área indicada (texto para el prompt).
function referencia(area, nivel) {
  const a = sinAcentos(area);
  const m = a ? AREAS.find(x => x.re.test(a)) : null;
  const pintar = comp => comp.map(([c, caps], i) => `${i + 1}. Competencia: «${c}». Capacidades: ${caps.map(x => '«' + x + '»').join('; ')}.`).join('\n');
  const cola = `\nEnfoques transversales oficiales (son EXACTAMENTE estos siete; elige los pertinentes y nómbralos tal cual, no inventes otros): ${ENFOQUES.join('; ')}.\nCompetencias transversales (opcionales, si el tema lo amerita): ${TRANSVERSALES.map(([c]) => '«' + c + '»').join('; ')}.`;
  if (!m) return `No se reconoció el área «${area || '(sin indicar)'}». Usa SOLO competencias, capacidades, desempeños y enfoques transversales OFICIALES del CNEB del MINEDU para esa área y el grado indicado; no los inventes ni los fusiones.${cola}`;
  return `ÁREA RECONOCIDA: ${m.nom}. Usa EXCLUSIVAMENTE estas competencias y capacidades oficiales del CNEB, copiándolas TAL CUAL (sin fusionarlas, acortarlas ni renombrarlas). Elige solo las pertinentes al tema y grado:\n${pintar(m.comp)}${cola}`;
}

module.exports = { referencia, ENFOQUES, AREAS };
