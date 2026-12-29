'use strict';
// Clasificador de intención (Fase A) — reglas en español, sin IA ni costo.
// Decide la TAREA del pedido para que el router elija el modelo adecuado.
// Tareas: chat_simple · explicacion · razonamiento · busqueda · voz · ocr

const norm = s => (s || '')
  .toString().toLowerCase()
  .normalize('NFD').replace(/[\u0300-\u036f]/g, ''); // quita tildes

const re = {
  ocr:        /\b(foto|imagen|escanea|escanear|captura|lee (esta|la) (foto|imagen)|corrige (esta|la) tarea|revisa (esta|la) hoja)\b/,
  voz:        /\b(nota de voz|en voz alta|audio|dictado|transcribe|transcripcion|lee en voz)\b/,
  busqueda:   /\b(busca|buscar|segun el minedu|minedu|curriculo|cneb|competencia|capacidad|desempeno|que dice el (curriculo|programa))\b/,
  razonar:    /\b(resuelve|resolver|paso a paso|explica paso|problema|calcula|demuestra|planifica|planificacion|analiza|compara|por que|porque .* y|razona)\b/,
  explicar:   /\b(explica|explicame|que es|como funciona|definicion|ejemplo de|ensename|dame un ejemplo)\b/,
  saludo:     /^(\s*)(hola|buenas|buenos dias|buenas tardes|gracias|ok|listo|si|no|ya|perfecto|chau|adios)\b/
};

// ctx opcional: { adjunto:true/false, grado, area, rol }
function clasificar(texto, ctx = {}) {
  const t = norm(texto);
  const palabras = t.trim().split(/\s+/).filter(Boolean).length;
  const razones = [];

  // 1) adjunto (foto/hoja) => OCR, salvo que pida leer en voz
  if (ctx.adjunto && !re.voz.test(t)) { razones.push('adjunto'); return out('ocr', false, razones); }
  if (re.ocr.test(t))      { razones.push('patron:ocr');      return out('ocr', false, razones); }
  if (re.voz.test(t))      { razones.push('patron:voz');      return out('voz', false, razones); }

  // 2) búsqueda curricular (necesita exactitud -> modelo potente + RAG)
  if (re.busqueda.test(t)) { razones.push('patron:busqueda'); return out('busqueda', false, razones); }

  // 3) razonamiento (complejo o largo) -> modelo potente
  if (re.razonar.test(t) || palabras > 40) { razones.push(palabras > 40 ? 'texto_largo' : 'patron:razonar'); return out('razonamiento', false, razones); }

  // 4) explicación (frecuente) -> modelo rápido
  if (re.explicar.test(t)) { razones.push('patron:explicar'); return out('explicacion', true, razones); }

  // 5) saludo/corto -> chat simple y rápido (nunca modelo grande)
  if (re.saludo.test(t) || palabras <= 6) { razones.push(palabras <= 6 ? 'muy_corto' : 'patron:saludo'); return out('chat_simple', true, razones); }

  // por defecto: explicación rápida
  razones.push('defecto');
  return out('explicacion', true, razones);
}

function out(tarea, rapido, razones) { return { tarea, rapido, razones }; }

module.exports = { clasificar, norm };
