'use strict';
// 📚 Contenido diario AUTOMÁTICO del Aula de Refuerzo — banco CURADO alineado al CNEB (NO IA, sin costo).
// El Aula trabaja sola: cada día incorpora hasta 2 ejercicios nuevos por curso, según el GRADO real del aula,
// SIN que el docente tenga que crear ni aprobar nada. Está ACTIVO por defecto en las aulas elegibles (las que
// tienen banco para su grado); el docente puede PAUSAR o reactivar cuando quiera, y editar/borrar los ejercicios.
// Reglas: respeta el grado y la matrícula; aísla por aula; no duplica (ni con procesos simultáneos); cuando se
// agota el banco no inventa ni repite. El contenido generado por IA NO entra aquí: solo banco curado y validado.

const norm = s => String(s == null ? '' : s).trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const M = (tema, enunciado, opciones, correcta, explicacion, dificultad = 2, unidad = 'Refuerzo') => ({ tipo: 'multiple', tema, unidad, dificultad, enunciado, opciones, correcta, explicacion });
const VF = (tema, enunciado, correcta, explicacion, dificultad = 2, unidad = 'Refuerzo') => ({ tipo: 'vf', tema, unidad, dificultad, enunciado, correcta, explicacion });
const C = (tema, enunciado, respuesta, explicacion, dificultad = 2, unidad = 'Refuerzo') => ({ tipo: 'completar', tema, unidad, dificultad, enunciado, respuesta, explicacion });

// Banco por NIVEL → GRADO → CURSO (nombre normalizado). Enfocado en primaria y en los cursos núcleo.
const BANCO = {
  primaria: {
    '1': {
      matematica: [
        M('Sumas', '¿Cuánto es 3 + 4?', ['7', '6', '8', '5'], 0, 'Contamos 3 y seguimos 4 más: 4, 5, 6, 7. Son 7.', 1),
        M('Restas', '¿Cuánto es 9 − 2?', ['7', '8', '6', '5'], 0, 'A 9 le quitamos 2: 9, 8, 7. Quedan 7.', 1),
        C('Números', 'El número que va después del 6 es el ____', '7|siete', 'Al contar: 6, 7. Después del 6 viene el 7.', 1),
        VF('Comparar', '8 es mayor que 5.', 1, 'Sí: 8 está más adelante que 5 al contar, por eso es mayor.', 1),
      ],
      comunicacion: [
        M('Vocales', '¿Cuál es una vocal?', ['A', 'M', 'T', 'S'], 0, 'Las vocales son a, e, i, o, u. La «A» es vocal.', 1),
        C('Sílabas', 'La palabra «sol» tiene ____ sílaba(s)', '1|una', 'Se dice de una sola vez: «sol». Tiene 1 sílaba.', 1),
        VF('Lectura', 'Un cuento tiene inicio, nudo y final.', 1, 'Sí: los cuentos empiezan, pasa algo (nudo) y terminan.', 1),
      ],
    },
    '2': {
      matematica: [
        M('Sumas', '¿Cuánto es 14 + 7?', ['21', '20', '22', '19'], 0, '14 + 6 = 20, y uno más es 21.', 2),
        M('Restas', '¿Cuánto es 20 − 8?', ['12', '13', '11', '14'], 0, '20 − 8: quitamos 8 a 20 y quedan 12.', 2),
        C('Decenas', 'El número 35 tiene ____ decenas', '3|tres', '35 = 3 decenas (30) y 5 unidades.', 2),
      ],
      comunicacion: [
        M('Sinónimos', '¿Sinónimo de «bonito»?', ['lindo', 'feo', 'grande', 'rápido'], 0, '«Bonito» y «lindo» significan lo mismo.', 2),
        VF('Ortografía', '«Casa» se escribe con C.', 1, 'Sí, «casa» se escribe con C.', 1),
      ],
    },
    '3': {
      matematica: [
        M('Sumas', '¿Cuánto es 47 + 28?', ['75', '65', '74', '85'], 0, '47 + 28: 40+20=60 y 7+8=15; 60+15 = 75.', 2),
        M('Restas', '¿Cuánto es 83 − 47?', ['36', '46', '34', '44'], 0, '83 − 47: 83−40=43 y 43−7 = 36.', 2),
        M('Multiplicación', '¿Cuánto es 7 × 8?', ['56', '54', '48', '63'], 0, '7 × 8 = 56 (siete veces ocho).', 3),
        M('Multiplicación', '¿Cuánto es 6 × 9?', ['54', '56', '45', '63'], 0, '6 × 9 = 54.', 3),
        C('Dinero', 'Si tengo S/5 y gasto S/2, me quedan S/____', '3|tres', '5 − 2 = 3. Quedan S/3.', 2),
        VF('Par e impar', 'El número 10 es par.', 1, 'Sí: termina en 0, se puede repartir en 2 grupos iguales.', 2),
        M('Fracciones', 'La mitad de 8 es…', ['4', '3', '5', '2'], 0, 'La mitad de 8 es 8 ÷ 2 = 4.', 2),
        M('Figuras', '¿Cuántos lados tiene un triángulo?', ['3', '4', '5', '2'], 0, 'El triángulo tiene 3 lados y 3 vértices.', 1),
      ],
      comunicacion: [
        M('Sinónimos', '¿Sinónimo de «alegre»?', ['contento', 'triste', 'cansado', 'enojado'], 0, '«Alegre» y «contento» significan sentir alegría.', 2),
        M('Antónimos', '¿Antónimo de «grande»?', ['pequeño', 'enorme', 'alto', 'ancho'], 0, 'Lo contrario de «grande» es «pequeño».', 2),
        M('Lectura', 'La idea principal de un texto es…', ['lo más importante que dice', 'un dibujo', 'el título en rojo', 'la última palabra'], 0, 'La idea principal es el mensaje central del texto.', 2),
        C('Ortografía', 'El sonido fuerte de la R entre vocales se escribe «rr»: ca____o (vehículo)', 'rr', 'Entre vocales, el sonido fuerte se escribe «rr»: «carro».', 2),
        VF('Mayúsculas', 'Los nombres propios empiezan con mayúscula.', 1, 'Sí: «Perú», «María» van con mayúscula inicial.', 1),
        M('Clases de palabras', '¿Cuál es un sustantivo?', ['mesa', 'correr', 'rápido', 'muy'], 0, 'El sustantivo nombra cosas, personas o lugares: «mesa».', 2),
        C('Signos', 'Para preguntar usamos los signos ¿ y ____', '?', 'Las preguntas van entre «¿» y «?».', 1),
      ],
      'ciencia y tecnologia': [
        M('Seres vivos', '¿Cuál es un ser vivo?', ['una planta', 'una roca', 'una silla', 'el agua'], 0, 'Los seres vivos nacen, crecen y se reproducen: la planta.', 2),
        VF('El cuerpo', 'El corazón bombea la sangre.', 1, 'Sí: el corazón impulsa la sangre por el cuerpo.', 2),
        M('Materia', 'El agua en estado sólido es…', ['hielo', 'vapor', 'lluvia', 'nube'], 0, 'El agua sólida es hielo (congelada).', 2),
      ],
      'personal social': [
        M('Convivencia', 'Si un compañero se cae, lo correcto es…', ['ayudarlo a levantarse', 'reírme', 'ignorarlo', 'empujarlo'], 0, 'Convivir bien es ayudar y respetar a los demás.', 1),
        VF('Perú', 'Lima es la capital del Perú.', 1, 'Sí: la capital del Perú es Lima.', 1),
      ],
    },
    '4': {
      matematica: [
        M('Multiplicación', '¿Cuánto es 12 × 6?', ['72', '62', '66', '76'], 0, '12 × 6 = (10×6) + (2×6) = 60 + 12 = 72.', 3),
        M('División', '¿Cuánto es 48 ÷ 6?', ['8', '7', '9', '6'], 0, '48 ÷ 6 = 8, porque 6 × 8 = 48.', 3),
        C('Fracciones', 'Un cuarto se escribe 1/____', '4|cuatro', 'Un cuarto es una de 4 partes iguales: 1/4.', 2),
        VF('Redondeo', '38 redondeado a la decena es 40.', 1, '38 está más cerca de 40 que de 30.', 2),
      ],
      comunicacion: [
        M('Lectura', 'El personaje principal de un cuento es…', ['el más importante de la historia', 'el autor', 'el editor', 'el lector'], 0, 'El personaje principal es sobre quien gira la historia.', 2),
        M('Gramática', '¿Cuál es un verbo?', ['saltar', 'mesa', 'azul', 'lento'], 0, 'El verbo expresa acción: «saltar».', 2),
        C('Ortografía', 'Antes de «p» y «b» se escribe «m»: ca____po', 'm', 'Regla: antes de p y b va m, no n. «Campo».', 2),
      ],
    },
    '5': {
      matematica: [
        M('Fracciones', '¿Cuánto es 1/2 + 1/4?', ['3/4', '2/6', '1/6', '2/4'], 0, '1/2 = 2/4; 2/4 + 1/4 = 3/4.', 3),
        M('Decimales', '¿Cuánto es 0,5 + 0,25?', ['0,75', '0,30', '0,55', '0,7'], 0, '0,50 + 0,25 = 0,75.', 3),
        C('Porcentaje', 'El 50% de 20 es ____', '10|diez', '50% es la mitad: la mitad de 20 es 10.', 3),
      ],
      comunicacion: [
        M('Clases de palabras', '«Rápidamente» es un…', ['adverbio', 'sustantivo', 'verbo', 'artículo'], 0, 'Los adverbios terminados en «-mente» indican modo: adverbio.', 3),
        VF('Tildes', 'La palabra «árbol» lleva tilde.', 1, 'Sí: es grave terminada en consonante distinta de n/s.', 2),
      ],
    },
    '6': {
      matematica: [
        M('Potencias', '¿Cuánto es 3²?', ['9', '6', '8', '12'], 0, '3² = 3 × 3 = 9.', 3),
        M('Proporción', 'Si 2 lápices cuestan S/6, ¿cuánto cuestan 4?', ['S/12', 'S/10', 'S/8', 'S/14'], 0, 'El doble de lápices cuesta el doble: S/12.', 3),
        C('Geometría', 'El perímetro de un cuadrado de lado 5 es ____', '20|veinte', 'Perímetro = 4 × lado = 4 × 5 = 20.', 3),
      ],
      comunicacion: [
        M('Comprensión', 'Inferir significa…', ['deducir algo no dicho directamente', 'copiar el texto', 'leer en voz alta', 'subrayar'], 0, 'Inferir es sacar una conclusión con las pistas del texto.', 3),
        VF('Conectores', '«Sin embargo» sirve para contrastar ideas.', 1, 'Sí: «sin embargo» opone o contrasta ideas.', 3),
      ],
    },
  },
  secundaria: {
    '1': {
      matematica: [
        M('Enteros', '¿Cuánto es (−5) + 8?', ['3', '−3', '13', '−13'], 0, 'En la recta, de −5 avanzamos 8: llegamos a 3.', 2),
        M('Operaciones combinadas', '¿Cuánto es 2 + 3 × 4?', ['14', '20', '24', '11'], 0, 'Primero la multiplicación: 3 × 4 = 12; luego 2 + 12 = 14.', 2),
        M('Potencias', '¿Cuánto es 2⁴?', ['16', '8', '6', '12'], 0, '2⁴ = 2 × 2 × 2 × 2 = 16.', 2),
        M('Fracciones', '¿Cuánto es 2/3 de 9?', ['6', '3', '5', '9'], 0, '2/3 × 9 = 18/3 = 6.', 2),
        C('Porcentajes', 'El 20% de 50 es ____', '10|diez', '20% = 20/100 × 50 = 10.', 2),
        VF('Enteros', '(−3) × (−4) = 12.', 1, 'Menos por menos da más: 3 × 4 = 12.', 2),
      ],
      comunicacion: [
        M('Tipos de texto', 'Un texto que cuenta hechos en orden es…', ['narrativo', 'argumentativo', 'descriptivo', 'instructivo'], 0, 'El texto narrativo relata hechos o acciones en una secuencia.', 2),
        M('Conectores', '«Por lo tanto» es un conector de…', ['consecuencia', 'oposición', 'adición', 'tiempo'], 0, 'Indica la consecuencia o conclusión de algo.', 2),
        M('Sustantivos', '¿Cuál es un sustantivo abstracto?', ['libertad', 'mesa', 'perro', 'árbol'], 0, 'El abstracto no se percibe con los sentidos: «libertad».', 2),
        VF('Tilde diacrítica', '«él» (pronombre) lleva tilde para diferenciarse de «el» (artículo).', 1, 'Sí: la tilde diacrítica separa «él» (pronombre) de «el» (artículo).', 2),
        C('Sílaba tónica', 'En «árbol», la sílaba que suena más fuerte es ____', 'ar|ár', 'La sílaba tónica de «ár-bol» es «ár».', 2),
      ],
    },
    '2': {
      matematica: [
        M('Ecuaciones', 'Si x + 7 = 12, ¿cuánto vale x?', ['5', '19', '7', '4'], 0, 'x = 12 − 7 = 5.', 2),
        M('Ecuaciones', 'Si 3x = 21, ¿cuánto vale x?', ['7', '18', '24', '3'], 0, 'x = 21 ÷ 3 = 7.', 2),
        M('Raíces', '¿Cuánto es √81?', ['9', '8', '18', '81'], 0, '√81 = 9 porque 9 × 9 = 81.', 2),
        M('Potencias', '¿Cuánto es 10³?', ['1000', '100', '30', '300'], 0, '10³ = 10 × 10 × 10 = 1000.', 2),
        C('Proporcionalidad', 'Si 3 kg cuestan S/12, 1 kg cuesta S/____', '4|cuatro', '12 ÷ 3 = 4 soles por kilo.', 2),
        VF('Estadística', 'El promedio de 4, 6 y 8 es 6.', 1, '(4 + 6 + 8) ÷ 3 = 18 ÷ 3 = 6.', 2),
      ],
      comunicacion: [
        M('Figuras literarias', '«Sus ojos son dos luceros» es una…', ['metáfora', 'hipérbole', 'símil', 'anáfora'], 0, 'La metáfora identifica una cosa con otra sin usar «como».', 2),
        M('Figuras literarias', '«Te lo dije mil veces» es una…', ['hipérbole', 'metáfora', 'símil', 'personificación'], 0, 'La hipérbole exagera para dar fuerza a la idea.', 2),
        M('Clases de palabras', '«Rápidamente» es un…', ['adverbio', 'adjetivo', 'verbo', 'sustantivo'], 0, 'Los terminados en «-mente» indican modo: adverbio.', 2),
        VF('Comparación', 'El símil compara dos cosas usando «como».', 1, 'Sí: «fuerte como un roble» es un símil.', 2),
        C('Acentuación', 'Las palabras agudas llevan tilde si terminan en n, s o ____', 'vocal', 'Agudas con tilde: terminadas en n, s o vocal (ej. «sofá»).', 2),
      ],
    },
    '3': {
      matematica: [
        M('Productos notables', '(x + 3)² es igual a…', ['x² + 6x + 9', 'x² + 9', 'x² + 3x + 9', 'x² + 6x + 6'], 0, '(a+b)² = a² + 2ab + b² = x² + 6x + 9.', 3),
        M('Teorema de Pitágoras', 'Si los catetos miden 3 y 4, la hipotenusa mide…', ['5', '7', '6', '12'], 0, '3² + 4² = 9 + 16 = 25; √25 = 5.', 3),
        M('Ecuaciones', 'Si 2x − 4 = 10, ¿cuánto vale x?', ['7', '3', '6', '14'], 0, '2x = 14, entonces x = 7.', 2),
        M('Porcentajes', '¿Cuánto es el 15% de 200?', ['30', '15', '45', '20'], 0, '15/100 × 200 = 30.', 3),
        C('Funciones', 'En y = 2x, si x = 5 entonces y = ____', '10|diez', 'y = 2 × 5 = 10.', 2),
        VF('Probabilidad', 'La probabilidad de que salga cara al lanzar una moneda es 1/2.', 1, 'Hay 2 resultados posibles y 1 favorable: 1/2.', 2),
      ],
      comunicacion: [
        M('Texto argumentativo', 'La postura que defiende el autor se llama…', ['tesis', 'argumento', 'conclusión', 'ejemplo'], 0, 'La tesis es la idea o postura central que se defiende.', 3),
        M('Significado', 'El significado figurado o subjetivo de una palabra es…', ['connotativo', 'denotativo', 'literal', 'gramatical'], 0, 'La connotación es el sentido figurado o emocional.', 3),
        M('Géneros literarios', 'Un poema pertenece al género…', ['lírico', 'narrativo', 'dramático', 'periodístico'], 0, 'El género lírico expresa sentimientos, como en la poesía.', 2),
        VF('Sinónimos', 'Un sinónimo es una palabra de significado parecido.', 1, 'Sí: «alegre» y «contento» son sinónimos.', 2),
        C('Conectores', 'Completa: «No estudió; ____ embargo, aprobó»', 'sin', '«Sin embargo» es un conector de contraste.', 2),
      ],
    },
    '4': {
      matematica: [
        M('Factorización', 'x² − 9 es igual a…', ['(x + 3)(x − 3)', '(x − 3)²', '(x + 9)(x − 1)', '(x + 3)²'], 0, 'Diferencia de cuadrados: a² − b² = (a+b)(a−b).', 3),
        M('Sistemas de ecuaciones', 'Si x + y = 10 y x − y = 2, ¿cuánto vale x?', ['6', '4', '8', '5'], 0, 'Sumando ambas: 2x = 12, x = 6.', 3),
        M('Progresiones', 'En la secuencia 2, 5, 8, 11, … el siguiente número es…', ['14', '13', '15', '12'], 0, 'Se suma 3 cada vez: 11 + 3 = 14.', 2),
        M('Geometría', 'El área de un círculo de radio 10 (π ≈ 3,14) es…', ['314', '31,4', '100', '628'], 0, 'Área = π r² = 3,14 × 10² = 314.', 3),
        C('Trigonometría', 'El seno de 30° es ____ (escribe la fracción)', '1/2', 'sen 30° = 1/2 (valor notable).', 3),
        VF('Progresiones', 'En una progresión aritmética la diferencia entre términos es constante.', 1, 'Sí: siempre se suma el mismo número (la razón).', 2),
      ],
      comunicacion: [
        M('Texto expositivo', 'El propósito principal de un texto expositivo es…', ['informar o explicar', 'entretener', 'convencer', 'dar órdenes'], 0, 'El texto expositivo presenta información de forma clara y objetiva.', 3),
        M('Figuras literarias', 'La repetición de sonidos («el ruido con que rueda la ronca tempestad») es…', ['aliteración', 'metáfora', 'hipérbole', 'elipsis'], 0, 'La aliteración repite sonidos para crear musicalidad.', 3),
        M('Cohesión', 'Que las ideas de un texto estén bien conectadas se llama…', ['cohesión', 'ortografía', 'caligrafía', 'dicción'], 0, 'La cohesión enlaza las ideas con conectores y referencias.', 3),
        VF('Ortografía', 'La letra «h» no se pronuncia en español.', 1, 'Sí: es muda, como en «hora» o «hueso».', 2),
        C('Sintaxis', 'El núcleo del sujeto suele ser un ____', 'sustantivo', 'El núcleo del sujeto es normalmente un sustantivo o pronombre.', 3),
      ],
    },
    '5': {
      matematica: [
        M('Ecuación cuadrática', 'Las soluciones de x² − 5x + 6 = 0 son…', ['2 y 3', '1 y 6', '−2 y −3', '5 y 6'], 0, 'Factoriza (x − 2)(x − 3) = 0 → x = 2 o x = 3.', 3),
        M('Logaritmos', '¿Cuánto es log₂ 8?', ['3', '4', '2', '8'], 0, 'log₂ 8 = 3 porque 2³ = 8.', 3),
        M('Progresión geométrica', 'En 3, 6, 12, 24, … el siguiente número es…', ['48', '36', '30', '60'], 0, 'Cada término se multiplica por 2: 24 × 2 = 48.', 3),
        M('Probabilidad', 'Al lanzar un dado, la probabilidad de un número par es…', ['1/2', '1/3', '1/6', '2/3'], 0, 'Pares: 2, 4, 6 → 3 de 6 = 1/2.', 3),
        C('Interés simple', 'El interés simple de S/1000 al 10% anual en 1 año es S/____', '100|cien', 'I = 1000 × 10% × 1 = 100.', 3),
        VF('Funciones', 'La gráfica de una función cuadrática es una parábola.', 1, 'Sí: y = ax² + bx + c dibuja una parábola.', 2),
      ],
      comunicacion: [
        M('Texto argumentativo', 'Los datos y razones que sostienen la tesis son los…', ['argumentos', 'títulos', 'gráficos', 'conectores'], 0, 'Los argumentos respaldan y justifican la tesis.', 3),
        M('Figuras literarias', '«La luna me sonreía» es una…', ['personificación', 'metáfora', 'hipérbole', 'símil'], 0, 'La personificación da cualidades humanas a algo no humano.', 3),
        M('Intención del texto', 'Un aviso publicitario busca sobre todo…', ['persuadir', 'narrar un cuento', 'dar la hora', 'describir un paisaje'], 0, 'La publicidad persuade para convencer o vender.', 3),
        VF('Tipos de texto', 'En un ensayo el autor expone y defiende su punto de vista.', 1, 'Sí: el ensayo argumenta una postura personal.', 2),
        C('Tilde diacrítica', 'En la pregunta «¿Por ____ llegaste tarde?», se escribe', 'que|qué', '«¿Por qué?» lleva tilde por ser interrogativo.', 3),
      ],
    },
  },
};

function crear({ db, q, q1, run, veAlumno, alumnosVisibles }) {
  // Interruptor de PAUSA por aula (0 = activo, por defecto) y libros de siembra (anti-duplicado y cupo diario).
  try { db.exec("alter table aulas add column contenido_pausado integer default 0"); } catch (e) {}
  try {
    db.exec(`create table if not exists contenido_sugerido (
      id integer primary key, aula_id integer, curso_id integer, bank_id text, item_id integer, ts text default (datetime('now')));
      create unique index if not exists cs_uni on contenido_sugerido(aula_id, bank_id);`);
  } catch (e) {}
  // Marca de "cupo de hoy ya entregado" por (aula, curso, fecha Lima) → asegura máx. 2/curso/día aunque entren
  // muchos alumnos a la vez (idempotente, a prueba de concurrencia).
  try {
    db.exec(`create table if not exists contenido_dia (
      aula_id integer, curso_id integer, fecha text, primary key (aula_id, curso_id, fecha)) without rowid;`);
  } catch (e) {}

  // El grado se guarda como texto LIBRE ("3", "3.°", "3°", "tercero", "3ro", "III", "grado 3"…). Lo llevamos a la
  // clave del banco ('1'..'6') con tolerancia, para que la elegibilidad no dependa de cómo lo escribió el docente.
  const PALABRAS_GRADO = { primero: '1', segundo: '2', tercero: '3', cuarto: '4', quinto: '5', sexto: '6', i: '1', ii: '2', iii: '3', iv: '4', v: '5', vi: '6' };
  const gradoClave = grado => {
    const s = norm(grado); const d = s.match(/[1-6]/); if (d) return d[0]; // cubre "3", "3.°", "3°", "3ro", "grado 3"
    for (const k of Object.keys(PALABRAS_GRADO)) if (new RegExp('(^|[^a-z])' + k + '([^a-z]|$)').test(s)) return PALABRAS_GRADO[k];
    return String(grado || '').trim();
  };

  const curadosDe = (nivel, grado, cursoNombre) => ((BANCO[norm(nivel)] || {})[gradoClave(grado)] || {})[norm(cursoNombre)] || [];
  // Un aula es ELEGIBLE si el banco curado tiene contenido para su nivel+grado (hoy: primaria 1.°–6.°).
  const elegible = (nivel, grado) => { const g = (BANCO[norm(nivel)] || {})[gradoClave(grado)]; return !!g && Object.keys(g).length > 0; };
  const bankId = (nivel, grado, cursoNombre, i) => `${norm(nivel)}|${gradoClave(grado)}|${norm(cursoNombre)}|${i}`;
  const hoyLima = () => q1("select date('now','-5 hours') d").d;

  // Inserta hasta n ejercicios NUEVOS del banco en un curso (los ya sembrados nunca se repiten). Devuelve cuántos agregó.
  const sembrarCurso = (aulaId, cursoId, nivel, grado, cursoNombre, n = 2) => {
    const banco = curadosDe(nivel, grado, cursoNombre); if (!banco.length) return 0;
    let añadidos = 0;
    for (let i = 0; i < banco.length && añadidos < n; i++) {
      const bid = bankId(nivel, grado, cursoNombre, i);
      if (q1('select 1 from contenido_sugerido where aula_id=? and bank_id=?', aulaId, bid)) continue;
      const it = banco[i];
      const opciones = JSON.stringify(it.tipo === 'multiple' ? (it.opciones || []) : (it.tipo === 'vf' ? ['Verdadero', 'Falso'] : []));
      const correcta = it.tipo === 'completar' ? 0 : (it.correcta | 0);
      const respuesta = it.tipo === 'completar' ? String(it.respuesta || '') : '';
      let itemId;
      try {
        itemId = run('insert into items(curso_id, tema, unidad, tipo, dificultad, enunciado, opciones, correcta, pista, explicacion, respuesta) values(?,?,?,?,?,?,?,?,?,?,?)',
          cursoId, it.tema, it.unidad || 'Refuerzo', it.tipo, it.dificultad || 2, it.enunciado, opciones, correcta, '', it.explicacion || '', respuesta).lastInsertRowid;
      } catch (e) { continue; }
      try { run('insert into contenido_sugerido(aula_id, curso_id, bank_id, item_id) values(?,?,?,?)', aulaId, cursoId, bid, itemId); } catch (e) {}
      añadidos++;
    }
    return añadidos;
  };

  // Entrega el CUPO DE HOY de un aula (hasta 2/curso), solo si es elegible y NO está pausada. Idempotente por día.
  const topUp = (aulaId) => {
    try {
      const a = q1('select id, nivel, grado, contenido_pausado from aulas where id=?', +aulaId);
      if (!a || a.contenido_pausado) return 0;
      if (!elegible(a.nivel, a.grado)) return 0;
      const fecha = hoyLima(); let total = 0;
      for (const c of q('select id, nombre from cursos where aula_id=? and curso_padre is null', a.id)) {
        if (!curadosDe(a.nivel, a.grado, c.nombre).length) continue;
        // Reserva atómica del cupo del día (si otro proceso ya lo tomó, insert falla y no sembramos de nuevo).
        let tomado = false;
        try { tomado = run('insert into contenido_dia(aula_id, curso_id, fecha) values(?,?,?)', a.id, c.id, fecha).changes > 0; } catch (e) { tomado = false; }
        if (!tomado) continue;
        total += sembrarCurso(a.id, c.id, a.nivel, a.grado, c.nombre, 2);
      }
      return total;
    } catch (e) { return 0; }
  };

  // Trabajo diario (y puesta al día al arrancar): recorre todas las aulas no pausadas y entrega su cupo.
  const contenidoDiario = () => {
    let total = 0, aulas = 0;
    try {
      for (const a of q('select id from aulas where contenido_pausado=0')) {
        const n = topUp(a.id); if (n) { aulas++; total += n; }
      }
      if (total) console.log(`[ProfeTok] Contenido diario: +${total} ejercicio(s) en ${aulas} aula(s)`);
    } catch (e) { console.log('[ProfeTok] Contenido diario: ' + e.message); }
    return total;
  };

  // Estado para el panel del docente: elegibilidad, pausa y cuántos ejercicios automáticos hay por curso.
  const estado = (aulaId) => {
    const a = q1('select id, nivel, grado, contenido_pausado from aulas where id=?', +aulaId);
    if (!a) return null;
    const fecha = hoyLima();
    const cursos = q('select id, nombre from cursos where aula_id=? and curso_padre is null', a.id).map(c => ({
      id: c.id, nombre: c.nombre,
      disponibles: curadosDe(a.nivel, a.grado, c.nombre).length,
      automaticos: q1('select count(*) n from contenido_sugerido where aula_id=? and curso_id=?', a.id, c.id).n,
      hoy: !!q1('select 1 from contenido_dia where aula_id=? and curso_id=? and fecha=?', a.id, c.id, fecha),
    })).filter(c => c.disponibles > 0);
    return { elegible: elegible(a.nivel, a.grado), pausado: !!a.contenido_pausado, cursos };
  };

  const API = {};
  const gestiona = u => ['docente', 'director', 'dueno'].includes(u.rol);
  const miAula = (u, aulaId) => q1('select id, nivel, grado from aulas where id=? and colegio_id=?', +aulaId, u.colegio_id);

  // Pausar / reactivar el contenido automático (control del docente). Al reactivar, entrega el cupo de hoy.
  API['POST /api/aula-contenido'] = async ({ u, b }) => {
    if (!gestiona(u)) throw 403; const a = miAula(u, b.aula_id); if (!a) throw 403;
    const pausar = !!b.pausar;
    run('update aulas set contenido_pausado=? where id=?', pausar ? 1 : 0, a.id);
    const sembrados = pausar ? 0 : topUp(a.id);
    return { ok: 1, pausado: pausar, elegible: elegible(a.nivel, a.grado), sembrados, estado: estado(a.id) };
  };
  // Consultar el estado del contenido automático de un aula (docente).
  API['GET /api/aula-contenido'] = async ({ u, url }) => {
    const a = miAula(u, +url.searchParams.get('aula')); if (!a || !gestiona(u)) throw 403;
    return estado(a.id) || {};
  };
  // Paquete inicial manual: sembrar YA varios ejercicios curados de un curso (acción opcional del docente).
  API['POST /api/sembrar-contenido'] = async ({ u, b }) => {
    if (!gestiona(u)) throw 403; const a = miAula(u, b.aula_id); if (!a) throw 403;
    const c = q1('select id, nombre from cursos where id=? and aula_id=?', +b.curso_id, a.id); if (!c) throw 404;
    const n = Math.max(1, Math.min(10, +b.n || 4));
    const añadidos = sembrarCurso(a.id, c.id, a.nivel, a.grado, c.nombre, n);
    return { ok: 1, añadidos, disponibles: curadosDe(a.nivel, a.grado, c.nombre).length };
  };

  // 👦 Vista del alumno/familia: "Tu práctica de hoy" (sin editar nada). Asegura el cupo del día y reporta lo nuevo.
  API['GET /api/mi-contenido'] = async ({ u, url }) => {
    let aid;
    if (u.rol === 'alumno') { const s = alumnosVisibles && alumnosVisibles(u); aid = s && s.size ? [...s][0] : null; }
    else aid = +url.searchParams.get('alumno');
    if (!aid || (veAlumno && !veAlumno(u, aid))) throw 403;
    const al = q1('select aula_id from alumnos where id=?', aid); if (!al) throw 404;
    const a = q1('select id, nivel, grado, contenido_pausado from aulas where id=?', al.aula_id); if (!a) throw 404;
    try { topUp(a.id); } catch (e) {} // ponerse al día al abrir la práctica
    const fecha = hoyLima();
    const cursos = q('select id, nombre, color from cursos where aula_id=? and curso_padre is null', a.id).map(c => ({
      id: c.id, nombre: c.nombre, color: c.color,
      disponibles: q1('select count(*) n from items where curso_id=?', c.id).n,
      nuevosHoy: q1("select count(*) n from contenido_sugerido where aula_id=? and curso_id=? and date(ts,'-5 hours')=?", a.id, c.id, fecha).n,
    })).filter(c => c.disponibles > 0);
    const hoy = cursos.reduce((s, c) => s + c.nuevosHoy, 0);
    return { automatico: elegible(a.nivel, a.grado) && !a.contenido_pausado, pausado: !!a.contenido_pausado, hoy, cursos };
  };

  return { API, contenidoDiario, topUp, estado, elegible, sembrarCurso, curadosDe, gradoClave, _BANCO: BANCO };
}

module.exports = { crear };
