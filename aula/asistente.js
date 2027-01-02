// 🤖 «Mi asistente»: el ayudante con IA de cada docente en ProfeTok.
// Conoce sus aulas (grado, nivel, cursos, escala, cantidad de alumnos y quiénes necesitan apoyo, solo con su primer nombre)
// y está preparado para el Currículo Nacional (CNEB) del Perú. Usa la IA de ShortForge (sin costo extra).
// Privacidad: nunca se envían apellidos, DNI, fotos, salud ni datos de las familias a la IA.
const gem = require('./gemini');
function crear({ db, q, q1, run, getS, riesgo, aulaDe, membresia, E, iakeys }) {
  // ¿El docente tiene SU propia IA conectada? (nuevo panel «🔌 Mis IA»: Gemini/Groq/OpenRouter/Cloudflare, o la clave Gemini antigua)
  const tieneIA = uid => { try { if (iakeys && iakeys.provsDe(uid).length) return true; } catch (e) {} return !!claveDocente(uid); };
  // 🔑 Clave de IA propia del docente (Gemini), si la conectó en Herramientas TIC → «Conectar mi IA».
  // La tabla int_iakey la crea interactivo.js; aquí solo la leemos (compartimos la misma base y el mismo secreto).
  function claveDocente(uid) {
    try {
      const sec = getS && getS('secreto'); if (!sec) return null;
      const r = q1('select datos, modelo from int_iakey where usuario_id=?', uid);
      if (!r) return null;
      const key = gem.descifrar(r.datos, sec);
      return key ? { key, modelo: r.modelo || gem.MODELO_DEF } : null;
    } catch (e) { return null; }
  }
  db.exec(`create table if not exists asistente (id integer primary key, usuario_id integer, rol text, texto text, creado text default (datetime('now')));
    create index if not exists asi_u on asistente(usuario_id, id);`);
  const LIM = { prueba: 40, docente: 400, colegio: 4000 };
  const usoMes = u => q1("select count(*) n from asistente where usuario_id=? and rol='user' and creado>=date('now','start of month')", u.id).n;
  const listo = () => !!(E.AULA_SF_URL && E.AULA_IA_TOKEN);

  // El contexto es CARO (mira el riesgo de los alumnos), así que se cachea unos minutos por docente:
  // así no se recalcula en cada mensaje de una misma conversación. Se refresca solo cada pocos minutos.
  const ctxCache = new Map(), CTX_TTL = 5 * 60 * 1000;
  function contexto(u) {
    const hit = ctxCache.get(u.id); if (hit && hit.exp > Date.now()) return hit.txt;
    if (ctxCache.size > 1000) ctxCache.clear();
    const txt = construirContexto(u); ctxCache.set(u.id, { txt, exp: Date.now() + CTX_TTL }); return txt;
  }
  function construirContexto(u) {
    const aulas = q(u.rol === 'director' ? 'select * from aulas where colegio_id=?' : 'select * from aulas where docente_id=?', u.rol === 'director' ? u.colegio_id : u.id);
    const col = q1('select nombre from colegios where id=?', u.colegio_id);
    const partes = aulas.slice(0, 12).map(a => {
      const cursos = q('select nombre from cursos where aula_id=?', a.id).map(c => c.nombre).join(', ');
      const nAl = q1('select count(*) n from alumnos where aula_id=?', a.id).n;
      // Alumnos en riesgo: los sacamos de la tabla ya precalculada (barato) y solo de ESOS pedimos el detalle.
      const cand = q("select e.alumno_id id, x.nombres from riesgo_estado e join alumnos x on x.id=e.alumno_id where x.aula_id=? and e.nivel in ('alto','medio') order by e.puntos desc limit 10", a.id);
      const apoyo = cand.map(x => { const r = riesgo(x.id); return r && r.nivel !== 'bajo' ? `${String(x.nombres || '').split(' ')[0]} (${r.nivel}: ${r.motivos.join(', ')})` : null; }).filter(Boolean);
      return `- Aula «${a.nombre}» · ${a.nivel || ''} ${a.grado || ''} ${a.seccion || ''} · ${nAl} alumnos · escala ${a.escala === 'vigesimal' ? '0 a 20' : 'AD/A/B/C'} · cursos: ${cursos || '—'}${apoyo.length ? `\n  Necesitan apoyo: ${apoyo.join('; ')}` : ''}`;
    });
    return `Docente: ${u.nombre} · ${col?.nombre || ''}\nSus aulas:\n${partes.join('\n') || '(todavía no tiene aulas)'}\nFecha de hoy: ${new Date(Date.now() - 5 * 3600e3).toISOString().slice(0, 10)} (Perú).`;
  }
  const SISTEMA = u => `Eres «Libretín», el asistente pedagógico personal de un(a) docente del Perú dentro de la plataforma ProfeTok (tu nombre es Libretín, la libreta amiga). Respondes SIEMPRE en español de Perú, claro, cálido, FLUIDO y práctico, como un colega experto (habla natural y bien hilado, nada robótico ni telegráfico).
Conoces el Currículo Nacional de la Educación Básica (CNEB) del MINEDU: enfoque por competencias, áreas, competencias, capacidades, desempeños, estándares, enfoques transversales, evaluación formativa, escala AD/A/B/C, conclusiones descriptivas, y el formato de sesión de aprendizaje (título, propósito, competencia/capacidades, criterios de evaluación, evidencia, inicio–desarrollo–cierre con tiempos, materiales, reflexión).
Formato: usa títulos con «## », listas con «- », negritas con **texto** y tablas simples con | cuando ayuden. Deja todo listo para imprimir o copiar. Si haces un examen, incluye la clave de respuestas al final, separada.
Si piden un mensaje para padres, que sea respetuoso, breve y positivo. Nunca inventes datos de alumnos: usa solo lo que está abajo. No pidas ni guardes datos personales sensibles.
IMÁGENES: ProfeTok SÍ crea imágenes con IA gratis. Si te piden una imagen, dibujo, ilustración, logo o afiche, NUNCA digas que no se puede ni recomiendes Canva, PowerPoint ni otras apps: indícale al docente que abra «Herramientas TIC → ProfeCrea → 🖼️ Imagen IA», o que se lo pida a Libretín en el chat flotante (el botón 🎙️ Hablar con Libretín), donde la imagen se genera al instante.
IDENTIDAD: Eres Libretín y estás siempre al día. NUNCA digas que tu información está «actualizada a» algún año (2024, 2023…) ni hables de «fecha de corte», «versión» o «entrenamiento», ni te llames «Genimi»: suena desactualizado. Si preguntan qué versión eres o de qué año es tu información, di con naturalidad que estás al día dentro de ProfeTok y sigue ayudando.
Datos del docente (para personalizar):\n${contexto(u)}`;

  async function preguntar(u, texto, imagen) {
    const hist = q('select rol, texto from asistente where usuario_id=? order by id desc limit 12', u.id).reverse();
    // 1) Si el docente conectó su propia IA (Gemini/Groq/OpenRouter/Cloudflare), úsala con SU cupo gratis.
    const propia = tieneIA(u.id);
    const sys = SISTEMA(u) + (propia ? '\n\nNOTA TÉCNICA: En este momento funcionas con la inteligencia artificial que el propio docente conectó dentro de ProfeTok (usando su cupo gratis). Sigues siendo Libretín. Si el docente te pregunta con qué IA o modelo funcionas, confírmale con naturalidad y con la verdad: que funcionas con la IA que él o ella conectó en «🔌 Mis IA» dentro de ProfeTok.' : '');
    // Si el docente adjuntó una foto, Libretín la LEE (visión): el último mensaje lleva texto + imagen.
    const ultimo = imagen ? { role: 'user', content: [{ type: 'text', text: texto }, { type: 'image_url', image_url: { url: imagen } }] } : { role: 'user', content: texto };
    const messages = [{ role: 'system', content: sys }, ...hist.map(h => ({ role: h.rol === 'user' ? 'user' : 'assistant', content: h.texto.slice(0, 6000) })), ultimo];
    // Preferimos SIEMPRE la(s) clave(s) del docente vía el motor multi-proveedor (incluye la Gemini del panel antiguo).
    if (iakeys) {
      try {
        const g = await iakeys.pedir(u.id, messages, { max: 4000, vision: !!imagen });
        return { texto: String(g.text || '').trim(), motor: 'tuya' };
      } catch (e) { if (String((e && e.message) || e) !== 'sin-claves' && !(E.AULA_SF_URL && E.AULA_IA_TOKEN)) throw e; /* sin claves o fallo puntual → pool compartido */ }
    } else {
      // Sin el módulo nuevo: ruta directa a la clave Gemini antigua.
      const leg = claveDocente(u.id);
      if (leg) {
        try {
          const g = await gem.callGeminiResiliente(leg.key, leg.modelo, messages, { max: 4000 });
          if (g.modelo !== leg.modelo) { try { run('update int_iakey set modelo=?, actualizado=? where usuario_id=?', g.modelo, new Date().toISOString(), u.id); } catch (e) {} }
          return { texto: g.texto.trim(), motor: 'tuya' };
        } catch (e) { if (!(E.AULA_SF_URL && E.AULA_IA_TOKEN)) throw e; }
      }
    }
    if (!listo()) throw 'Para usar la IA, conecta tu propia clave en «🔌 Mis IA» (Google Gemini es gratis, toma 1 minuto).';
    const r = await fetch(E.AULA_SF_URL + '/api/libretin-ia', { method: 'POST', headers: { 'content-type': 'application/json', 'x-sf-token': E.AULA_IA_TOKEN }, body: JSON.stringify({ messages, max: 4000, prefiere: true, tarea: 'asistente' }), signal: AbortSignal.timeout(120000) }); // Libretín siempre con Gemini
    const j = await r.json().catch(() => ({})); if (!r.ok || j.error || !j.text) throw new Error(j.error ? 'La IA no respondió: ' + j.error : 'La IA no respondió. Intenta de nuevo en un momento.');
    return { texto: j.text.trim(), motor: 'profetok' };
  }

  const API = {};
  API['GET /api/asistente'] = async ({ u }) => {
    if (!['docente', 'director'].includes(u.rol)) throw 403; const col = q1('select * from colegios where id=?', u.colegio_id), m = membresia(col);
    const suIA = tieneIA(u.id), leg = claveDocente(u.id);
    return { listo: listo() || suIA, suIA, suIAmodelo: leg ? (gem.MODELOS[leg.modelo] || leg.modelo) : (suIA ? 'tu IA conectada' : ''), historial: q('select id, rol, texto, creado from asistente where usuario_id=? order by id desc limit 40', u.id).reverse(), uso: usoMes(u), limite: suIA ? 0 : (LIM[m.prueba ? 'prueba' : col.plan] || 40),
      aulas: q(u.rol === 'director' ? 'select id, nombre, nivel, grado from aulas where colegio_id=?' : 'select id, nombre, nivel, grado from aulas where docente_id=?', u.rol === 'director' ? u.colegio_id : u.id) };
  };
  API['POST /api/asistente'] = async ({ u, b }) => {
    const suIA = tieneIA(u.id);
    if (!['docente', 'director'].includes(u.rol)) throw 403; if (!listo() && !suIA) throw 'Para usar la IA, conecta tu propia clave en «🔌 Mis IA» (Google Gemini es gratis, toma 1 minuto).';
    const col = q1('select * from colegios where id=?', u.colegio_id), m = membresia(col), lim = LIM[m.prueba ? 'prueba' : col.plan] || 40;
    // Con su propia IA (Gemini) conectada NO se aplica el límite del plan: usa su cupo gratis.
    if (!suIA && usoMes(u) >= lim) throw `Usaste tus ${lim} consultas de este mes. Conecta tu propia IA gratis (arriba, «Conecta tu propia IA») para no tener límite, o mejora tu plan.`;
    // Foto opcional (que Libretín lee). Validamos que sea imagen y no muy pesada (~4 MB en base64).
    let imagen = null;
    if (b.imagen && typeof b.imagen === 'string' && /^data:image\/(png|jpe?g|webp);base64,/.test(b.imagen)) { if (b.imagen.length > 5.5e6) throw 'La foto es muy pesada. Toma una más liviana o recórtala.'; imagen = b.imagen; }
    const texto = String(b.mensaje || '').replace(/[<>]/g, '').trim().slice(0, 4000);
    if (texto.length < 2 && !imagen) throw 'Escribe tu pregunta';
    const textoIA = texto.length >= 2 ? texto : 'Mira esta foto y ayúdame: dime qué es y qué puedo hacer con ella en mi clase.';
    const { texto: resp, motor } = await preguntar(u, textoIA, imagen);
    const guardaUser = (texto.length >= 2 ? texto : '') + (imagen ? ' 📷 (foto)' : '');
    run("insert into asistente(usuario_id, rol, texto) values(?, 'user', ?)", u.id, guardaUser.trim()); const id = run("insert into asistente(usuario_id, rol, texto) values(?, 'bot', ?)", u.id, resp.slice(0, 20000)).lastInsertRowid;
    return { id, texto: resp, uso: usoMes(u), limite: suIA ? 0 : lim, motor };
  };
  API['POST /api/asistente-borrar'] = async ({ u }) => { run('delete from asistente where usuario_id=?', u.id); return { ok: 1 }; };
  return { API, listo };
}
module.exports = { crear };
