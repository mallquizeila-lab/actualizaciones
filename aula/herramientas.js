// 🛠️ Herramientas de creación del Centro (Etapa 1B): Planificador de clases y Generador de fichas.
// Reutilizan el MISMO motor de IA de Libretín (interactivo.js): la clave propia del docente si la conectó,
// o la IA compartida de ProfeTok, con el mismo tope diario. No se duplica la lógica de IA.
// Devuelven contenido estructurado del CNEB, listo para guardar (con /api/centro/trabajo) e imprimir.
// Privacidad (Ley 29733): a la IA solo va el TEMA y parámetros pedagógicos; NUNCA datos de alumnos.
function crear({ limpio, ia, tope, leerClave, E }) {
  const gestiona = u => ['docente', 'director', 'dueno'].includes(u.rol); // la secretaria no crea contenido pedagógico
  const iaActiva = () => !!(E.AULA_SF_URL && E.AULA_IA_TOKEN);
  const NIVELES = ['inicial', 'primaria', 'secundaria'];
  const API = {};

  async function generar(u, sistema, pedido, max) {
    if (!gestiona(u)) throw 403;
    if (!leerClave(u.id) && tope(u.id, 40)) throw 'Por hoy ya creaste bastante material, profe. Volvamos mañana 🙂';
    if (!iaActiva() && !leerClave(u.id)) return { texto: '', aviso: 'El asistente con IA aún no está activado. Puedes escribir el contenido a mano; todo lo demás funciona.' };
    const texto = await ia([{ role: 'system', content: sistema }, { role: 'user', content: pedido }], max, { u });
    return { texto: String(texto || '').trim() };
  }

  // 🗂️ Planificador: programación anual, unidad didáctica o sesión de aprendizaje (CNEB).
  API['POST /api/herr/plan'] = async ({ u, b }) => {
    const tipo = ['anual', 'unidad', 'sesion'].includes(b.tipo) ? b.tipo : 'sesion';
    const nivel = NIVELES.includes(b.nivel) ? b.nivel : '';
    const grado = limpio(b.grado, 30), area = limpio(b.area, 50), bim = limpio(b.bimestre, 20), tema = limpio(b.tema, 300), dur = limpio(b.duracion, 30), extra = limpio(b.extra, 500);
    if (!tema) throw 'Escribe el tema o la situación significativa.';
    const nombreTipo = { anual: 'una PROGRAMACIÓN ANUAL', unidad: 'una UNIDAD DIDÁCTICA', sesion: 'una SESIÓN DE APRENDIZAJE' }[tipo];
    const campos = {
      anual: 'Incluye: datos generales, descripción general, organización de unidades por bimestre con sus títulos y situaciones significativas, competencias y enfoques transversales del CNEB, y un calendario tentativo.',
      unidad: 'Incluye: título, situación significativa, propósitos de aprendizaje (competencias, capacidades y desempeños del CNEB), enfoques transversales, secuencia de sesiones, evidencias y criterios de evaluación.',
      sesion: 'Incluye: título, propósito de aprendizaje, competencia y capacidades, desempeños, criterios de evaluación, evidencia, y los momentos INICIO–DESARROLLO–CIERRE con tiempos y materiales, más la reflexión final.'
    }[tipo];
    const sistema = `Eres «Libretín», asistente pedagógico de un(a) docente del Perú experto en el Currículo Nacional de la Educación Básica (CNEB). Elabora ${nombreTipo} clara, realista y bien estructurada, en español de Perú. ${campos} Usa títulos con «## », listas con «- » y tablas con | cuando ayuden. Es una propuesta EDITABLE: no presentes nada como documento normativo oficial validado. Devuelve solo el contenido, listo para imprimir.`;
    const pedido = `Nivel: ${nivel || '(no indicado)'} · Grado: ${grado || '(no indicado)'} · Área: ${area || '(no indicada)'}${bim ? ' · ' + bim : ''}${dur ? ' · Duración: ' + dur : ''}\nTema / situación significativa: ${tema}${extra ? '\nConsideraciones: ' + extra : ''}`;
    return generar(u, sistema, pedido, 3500);
  };

  // 📄 Generador de fichas de trabajo por área, grado, dificultad y cantidad de ejercicios.
  API['POST /api/herr/ficha'] = async ({ u, b }) => {
    const tipos = { lectura: 'de comprensión lectora (incluye un texto corto original y luego las preguntas)', matematica: 'de matemática', ciencia: 'de ciencia y tecnología', comunicacion: 'de comunicación', historia: 'de personal social / historia', ingles: 'de inglés', razonamiento: 'de razonamiento (lógico o verbal)', practica: 'de actividades prácticas' };
    const tipo = tipos[b.tipo] ? b.tipo : 'lectura';
    const grado = limpio(b.grado, 30), tema = limpio(b.tema, 200);
    const dif = ['facil', 'media', 'dificil'].includes(b.dificultad) ? b.dificultad : 'media';
    const cant = Math.max(3, Math.min(20, parseInt(b.cantidad, 10) || 6));
    if (!tema) throw 'Escribe el tema de la ficha.';
    const difTxt = { facil: 'fácil (de refuerzo)', media: 'intermedia', dificil: 'desafiante (de extensión)' }[dif];
    const sistema = `Eres «Libretín», docente del Perú (CNEB). Crea una FICHA DE TRABAJO ${tipos[tipo]} lista para imprimir, en español de Perú, con dificultad ${difTxt}. Empieza con un encabezado (Nombre: ______  Grado: ${grado || '____'}  Fecha: ______) y el título. Incluye exactamente ${cant} ejercicios o preguntas, numerados y con espacio para responder. Si ayuda, agrega un ejemplo resuelto. AL FINAL, en una sección separada titulada «## CLAVE DE RESPUESTAS», pon todas las respuestas. Usa «## », «- » y tablas con | cuando ayuden. Devuelve solo la ficha.`;
    const pedido = `Tema: ${tema} · Grado: ${grado || '(no indicado)'} · Dificultad: ${difTxt} · Cantidad: ${cant}`;
    return generar(u, sistema, pedido, 3000);
  };

  const SINPLAN = ['POST /api/herr/plan', 'POST /api/herr/ficha'];
  return { API, SINPLAN };
}
module.exports = { crear };
