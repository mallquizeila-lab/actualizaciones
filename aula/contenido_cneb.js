'use strict';
// 📚 Contenido diario del Aula de Refuerzo — banco CURADO alineado al CNEB (NO generado por IA, sin costo).
// Agrega hasta 2 ejercicios nuevos por curso cada día, SOLO en aulas que lo activen (interruptor apagado por
// defecto → respeta el control del docente). Los ejercicios quedan como items normales: el docente los puede
// editar o borrar. Anti-duplicado: cada ejercicio del banco se siembra una sola vez por aula (clave única).
// El banco es finito y extensible: cuando se agota para un curso, no se repite hasta que se amplíe el banco.

const norm = s => String(s == null ? '' : s).trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
// Atajos para declarar ejercicios de forma breve y legible.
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
        C('Ortografía', 'El sonido fuerte de la R se escribe «rr» entre vocales: ca____o (perro, no pero)', 'rr', 'Entre vocales, el sonido fuerte se escribe «rr»: «carro».', 2),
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
};

function crear({ db, q, q1, run }) {
  // Interruptor por aula (apagado por defecto) y libro de siembra (anti-duplicado por aula).
  try { db.exec("alter table aulas add column auto_contenido integer default 0"); } catch (e) {}
  try {
    db.exec(`create table if not exists contenido_sugerido (
      id integer primary key, aula_id integer, curso_id integer, bank_id text, item_id integer, ts text default (datetime('now')));
      create unique index if not exists cs_uni on contenido_sugerido(aula_id, bank_id);`);
  } catch (e) {}

  const curadosDe = (nivel, grado, cursoNombre) => {
    const porGrado = (BANCO[norm(nivel)] || {})[String(grado || '').trim()] || {};
    return porGrado[norm(cursoNombre)] || [];
  };
  const bankId = (nivel, grado, cursoNombre, i) => `${norm(nivel)}|${String(grado).trim()}|${norm(cursoNombre)}|${i}`;

  // Siembra hasta n ejercicios NUEVOS del banco en un curso (los ya sembrados no se repiten). Devuelve cuántos agregó.
  const sembrarCurso = (aulaId, cursoId, nivel, grado, cursoNombre, n = 2) => {
    const banco = curadosDe(nivel, grado, cursoNombre); if (!banco.length) return 0;
    let añadidos = 0;
    for (let i = 0; i < banco.length && añadidos < n; i++) {
      const bid = bankId(nivel, grado, cursoNombre, i);
      if (q1('select 1 from contenido_sugerido where aula_id=? and bank_id=?', aulaId, bid)) continue; // ya sembrado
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

  // Trabajo diario: SOLO aulas con auto_contenido=1. Agrega hasta 2 por curso núcleo con banco disponible.
  const contenidoDiario = () => {
    let total = 0, aulas = 0;
    try {
      const filas = q('select id, nivel, grado from aulas where auto_contenido=1');
      for (const a of filas) {
        let delAula = 0;
        for (const c of q('select id, nombre from cursos where aula_id=? and curso_padre is null', a.id)) {
          delAula += sembrarCurso(a.id, c.id, a.nivel, a.grado, c.nombre, 2);
        }
        if (delAula) { aulas++; total += delAula; }
      }
      if (total) console.log(`[ProfeTok] Contenido diario: +${total} ejercicio(s) en ${aulas} aula(s)`);
    } catch (e) { console.log('[ProfeTok] Contenido diario: ' + e.message); }
    return total;
  };

  const API = {};
  const gestiona = u => ['docente', 'director', 'dueno'].includes(u.rol);
  const miAula = (u, aulaId) => q1('select id, nivel, grado from aulas where id=? and colegio_id=?', +aulaId, u.colegio_id);

  // Activar/desactivar el contenido diario de un aula (interruptor del docente/dirección).
  API['POST /api/aula-auto-contenido'] = async ({ u, b }) => {
    if (!gestiona(u)) throw 403; const a = miAula(u, b.aula_id); if (!a) throw 403;
    run('update aulas set auto_contenido=? where id=?', b.on ? 1 : 0, a.id);
    let sembrados = 0;
    if (b.on) for (const c of q('select id, nombre from cursos where aula_id=? and curso_padre is null', a.id)) sembrados += sembrarCurso(a.id, c.id, a.nivel, a.grado, c.nombre, 2);
    return { ok: 1, auto_contenido: b.on ? 1 : 0, sembrados };
  };
  // Paquete inicial: sembrar YA varios ejercicios curados de un curso (acción manual del docente).
  API['POST /api/sembrar-contenido'] = async ({ u, b }) => {
    if (!gestiona(u)) throw 403; const a = miAula(u, b.aula_id); if (!a) throw 403;
    const c = q1('select id, nombre from cursos where id=? and aula_id=?', +b.curso_id, a.id); if (!c) throw 404;
    const n = Math.max(1, Math.min(10, +b.n || 4));
    const añadidos = sembrarCurso(a.id, c.id, a.nivel, a.grado, c.nombre, n);
    return { ok: 1, añadidos, disponibles: curadosDe(a.nivel, a.grado, c.nombre).length };
  };

  return { API, contenidoDiario, sembrarCurso, curadosDe, _BANCO: BANCO };
}

module.exports = { crear };
