// 🔑 «Conectar mi IA»: cada docente puede conectar su propia clave GRATIS de Google Gemini para que Libretín y
// las Herramientas TIC usen SU cupo gratuito (sin costo para ProfeTok). La clave se guarda CIFRADA (AES-256-GCM)
// en la base del propio servidor del colegio; nunca sale a terceros ni se muestra completa. Si el docente no
// conecta nada, todo sigue igual: se usa la IA compartida de ProfeTok (gateway de Libretín).
// Privacidad (Ley 29733): a Gemini solo va el texto del tema/pregunta, nunca apellidos ni datos de alumnos.
const crypto = require('crypto');

const MODELO_DEF = 'gemini-2.0-flash'; // respaldo si la autodetección falla
// Opciones que ve el docente. 'auto' detecta SOLO el modelo más nuevo que su clave soporte (recomendado).
const MODELOS = {
  'auto': '✨ Automático · siempre el más nuevo (recomendado)',
  'gemini-2.5-flash': 'Gemini 2.5 Flash · nuevo y fluido',
  'gemini-2.5-pro': 'Gemini 2.5 Pro · más potente (cupo menor)',
  'gemini-2.0-flash': 'Gemini 2.0 Flash · rápido'
};

// Error de clave: la clave es inválida o no tiene permiso. Lo tratamos distinto de un error puntual (cupo/red).
class ErrClave extends Error {}

function clave32(secreto) { return crypto.createHash('sha256').update('profetok:iakey:' + String(secreto)).digest(); }

function cifrar(txt, secreto) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', clave32(secreto), iv);
  const enc = Buffer.concat([c.update(String(txt), 'utf8'), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), enc]).toString('base64');
}

function descifrar(blob, secreto) {
  try {
    const raw = Buffer.from(String(blob), 'base64');
    const d = crypto.createDecipheriv('aes-256-gcm', clave32(secreto), raw.subarray(0, 12));
    d.setAuthTag(raw.subarray(12, 28));
    return Buffer.concat([d.update(raw.subarray(28)), d.final()]).toString('utf8');
  } catch (e) { return null; }
}

// Convierte mensajes estilo OpenAI (system/user/assistant) al formato de Gemini (systemInstruction + contents).
// Convierte partes estilo OpenAI (string o arreglo con {type:'text'|'image_url'}) a partes de Gemini (texto + inlineData para imágenes).
function partesDe(content) {
  if (typeof content === 'string') return content ? [{ text: content }] : [];
  if (!Array.isArray(content)) return [{ text: String(content) }];
  const parts = [];
  for (const p of content) {
    if (!p) continue;
    if (p.type === 'text' && p.text) parts.push({ text: String(p.text) });
    else if (p.type === 'image_url' && p.image_url && p.image_url.url) {
      const mm = /^data:([^;,]+);base64,(.+)$/s.exec(p.image_url.url);
      if (mm) parts.push({ inlineData: { mimeType: mm[1], data: mm[2] } }); // foto que Libretín lee (visión)
    } else if (typeof p === 'string' && p) parts.push({ text: p });
  }
  return parts;
}
function aContenidos(messages) {
  const sys = [], contents = [];
  for (const m of messages || []) {
    if (!m || m.content == null) continue;
    if (m.role === 'system') { sys.push(typeof m.content === 'string' ? m.content : partesDe(m.content).map(x => x.text || '').join(' ')); continue; }
    const parts = partesDe(m.content);
    if (parts.length) contents.push({ role: m.role === 'assistant' ? 'model' : 'user', parts });
  }
  return { sys: sys.join('\n\n'), contents };
}

// Llama a Gemini con la clave del docente. Devuelve el texto o lanza un Error claro (ErrClave si la clave falla).
// Lista los modelos que la clave del docente puede usar para chatear (soportan generateContent).
async function listarModelos(apiKey, opt = {}) {
  const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=200&key=' + encodeURIComponent(apiKey), { signal: AbortSignal.timeout(opt.timeout || 20000) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    const err = (j && j.error) || {};
    if (r.status === 400 && /API_KEY_INVALID|not valid/i.test((err.message || '') + (err.status || ''))) throw new ErrClave('La clave de Gemini no es válida.');
    if (r.status === 401 || r.status === 403) throw new ErrClave('Esa clave de Gemini no tiene permiso.');
    throw new Error(err.message || ('Gemini respondió ' + r.status));
  }
  return (j.models || []).filter(m => (m.supportedGenerationMethods || []).includes('generateContent')).map(m => String(m.name || '').replace(/^models\//, ''));
}

// Puntúa un modelo para elegir el MÁS NUEVO y fluido que sirva para chat gratis. Mayor = mejor; <=0 se descarta.
function puntuar(id) {
  if (!/^gemini-\d/.test(id)) return -1; // solo gemini numerados (no gemma, no aqa, no embeddings)
  if (/embedding|imagen|image|tts|audio|vision$|live|native-audio|-exp|thinking|learnlm/i.test(id)) return -1;
  const mm = id.match(/gemini-(\d+)\.(\d+)/);
  const ver = mm ? (+mm[1]) * 100 + (+mm[2]) : 0;           // 2.5 -> 205 ; 3.0 -> 300
  const fam = /flash-lite/.test(id) ? 1 : /flash/.test(id) ? 3 : /pro/.test(id) ? 2 : 0; // preferimos flash (rápido + cupo gratis)
  const estable = /preview|-\d{2,}-\d{2,}|-\d{3,}/.test(id) ? 0 : 1; // estable mejor que preview/fechado
  return ver * 10 + fam * 3 + estable;
}

// Detecta el mejor modelo disponible para la clave (el más nuevo). Lanza ErrClave si la clave falla.
async function mejorModelo(apiKey, opt = {}) {
  const ms = await listarModelos(apiKey, opt);
  const cand = ms.map(id => ({ id, s: puntuar(id) })).filter(x => x.s > 0).sort((a, b) => b.s - a.s);
  return cand.length ? cand[0].id : MODELO_DEF;
}

async function callGemini(apiKey, messages, opt = {}) {
  // Acepta cualquier id de modelo válido (incluidos los autodetectados que no están en MODELOS). 'auto' no es un id.
  const model = (opt.model && opt.model !== 'auto' && /^[a-z0-9][a-z0-9.\-]+$/i.test(opt.model)) ? opt.model.replace(/^models\//, '') : MODELO_DEF;
  const { sys, contents } = aContenidos(messages);
  if (!contents.length) contents.push({ role: 'user', parts: [{ text: '.' }] });
  const body = {
    contents,
    generationConfig: { maxOutputTokens: Math.min(Math.max(+opt.max || 1200, 64), 8192), temperature: opt.rapido ? 0.5 : 0.85 }
  };
  if (sys) body.systemInstruction = { parts: [{ text: sys }] };
  // Contenido educativo normal: permisivo (Gemini igual bloquea lo grave).
  body.safetySettings = ['HARM_CATEGORY_HARASSMENT', 'HARM_CATEGORY_HATE_SPEECH', 'HARM_CATEGORY_SEXUALLY_EXPLICIT', 'HARM_CATEGORY_DANGEROUS_CONTENT']
    .map(category => ({ category, threshold: 'BLOCK_ONLY_HIGH' }));
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(opt.timeout || 120000) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    const err = (j && j.error) || {};
    const msg = err.message || ('Gemini respondió ' + r.status);
    if (r.status === 400 && /API_KEY_INVALID|API key not valid|not valid/i.test(msg + (err.status || ''))) throw new ErrClave('La clave de Gemini no es válida. Cópiala completa desde Google AI Studio y vuelve a conectarla.');
    if (r.status === 401 || r.status === 403) throw new ErrClave('Esa clave de Gemini no tiene permiso. En Google AI Studio verifica que la API «Generative Language» esté activada.');
    if (r.status === 429) throw new Error('Tu cupo gratuito de Gemini por hoy se agotó. Vuelve a intentar más tarde (o usa la IA de ProfeTok).');
    if (r.status === 404) throw new Error('El modelo «' + model + '» no está disponible con tu clave. Prueba con otro modelo.');
    throw new Error(msg);
  }
  const cand = j.candidates && j.candidates[0];
  const texto = cand && cand.content && Array.isArray(cand.content.parts) ? cand.content.parts.map(p => p.text || '').join('').trim() : '';
  if (!texto) {
    if (cand && (cand.finishReason === 'SAFETY' || cand.finishReason === 'PROHIBITED_CONTENT')) throw new Error('Gemini no pudo responder eso por sus filtros de seguridad. Reformula la pregunta.');
    if (j.promptFeedback && j.promptFeedback.blockReason) throw new Error('Gemini bloqueó la pregunta por seguridad. Reformúlala con otras palabras.');
    throw new Error('Gemini no devolvió texto. Intenta de nuevo.');
  }
  return texto;
}

// Llama a Gemini; si el modelo no está disponible para la clave (404), detecta el más nuevo que SÍ sirva y reintenta.
// Devuelve { texto, modelo } — modelo es el que finalmente respondió (por si hay que guardarlo para la próxima).
async function callGeminiResiliente(apiKey, model, messages, opt = {}) {
  try { return { texto: await callGemini(apiKey, messages, Object.assign({}, opt, { model })), modelo: model }; }
  catch (e) {
    if (e instanceof ErrClave) throw e;
    const msg = e.message || '';
    // Reintentamos con el modelo FLASH más nuevo (mejor cupo gratis) tanto si el modelo no existe (404)
    // como si se agotó el cupo (429) o Gemini está sobrecargado (503): así la clave del docente aguanta mucho más.
    const faltaModelo = /no est[aá] disponible|respondi[oó] 404|not found|NOT_FOUND|is not supported|no se encontr/i.test(msg);
    const cupoOcupado = /cupo|agot[oó]|quota|RESOURCE_EXHAUSTED|overload|sobrecarg|UNAVAILABLE|unavailable|503|try again/i.test(msg);
    if (!faltaModelo && !cupoOcupado) throw e;
    let mejor; try { mejor = await mejorModelo(apiKey, { timeout: opt.timeout || 20000 }); } catch (e2) { if (e2 instanceof ErrClave) throw e2; throw e; } // ErrClave = clave mala: la mostramos
    if (!mejor || mejor === model) throw e; // ya estaba en el mejor modelo y aun así falló: dejamos caer al respaldo
    return { texto: await callGemini(apiKey, messages, Object.assign({}, opt, { model: mejor })), modelo: mejor };
  }
}

// 🖼️ Genera una imagen con la clave Gemini del docente (mejor calidad/estilo que el respaldo gratis).
// Prueba los modelos de imagen de Gemini en orden; devuelve { img: dataURL, modelo } o lanza Error (ErrClave si la clave falla).
const MODELOS_IMG = ['gemini-2.5-flash-image', 'gemini-2.5-flash-image-preview', 'gemini-2.0-flash-preview-image-generation', 'gemini-2.0-flash-exp-image-generation'];
async function generarImagen(apiKey, prompt, opt = {}) {
  const texto = String(prompt || '').trim().slice(0, 1500);
  if (!texto) throw new Error('Sin descripción de imagen');
  const lista = []; if (opt.model && /image/i.test(opt.model)) lista.push(opt.model.replace(/^models\//, '')); for (const m of MODELOS_IMG) if (!lista.includes(m)) lista.push(m);
  let ultErr;
  for (const model of lista) {
    const body = { contents: [{ role: 'user', parts: [{ text: texto }] }], generationConfig: { responseModalities: ['TEXT', 'IMAGE'] } };
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
    let r, j;
    try { r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(opt.timeout || 90000) }); j = await r.json().catch(() => ({})); }
    catch (e) { ultErr = e; continue; }
    if (!r.ok) {
      const err = (j && j.error) || {}; const msg = err.message || ('Gemini respondió ' + r.status);
      if (r.status === 400 && /API_KEY_INVALID|API key not valid|not valid/i.test(msg)) throw new ErrClave('La clave de Gemini no es válida.');
      if (r.status === 401 || r.status === 403) throw new ErrClave('Tu clave de Gemini no tiene permiso para generar imágenes.');
      ultErr = new Error(msg); continue; // 404 (modelo no disponible) o 429 (cupo): probamos el siguiente modelo
    }
    const parts = ((((j.candidates || [])[0] || {}).content) || {}).parts || [];
    const img = parts.find(p => p && p.inlineData && /^image\//.test(p.inlineData.mimeType || ''));
    if (img) return { img: 'data:' + img.inlineData.mimeType + ';base64,' + img.inlineData.data, modelo: model };
    const cand = (j.candidates || [])[0];
    if (cand && (cand.finishReason === 'SAFETY' || cand.finishReason === 'PROHIBITED_CONTENT')) throw new Error('Gemini bloqueó esa imagen por seguridad. Cambia la descripción.');
    ultErr = new Error('El modelo no devolvió imagen');
  }
  throw ultErr || new Error('No se pudo generar la imagen con Gemini');
}

module.exports = { callGemini, callGeminiResiliente, generarImagen, listarModelos, mejorModelo, cifrar, descifrar, aContenidos, MODELO_DEF, MODELOS, MODELOS_IMG, ErrClave };
