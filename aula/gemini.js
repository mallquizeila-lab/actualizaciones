// 🔑 «Conectar mi IA»: cada docente puede conectar su propia clave GRATIS de Google Gemini para que Libretín y
// las Herramientas TIC usen SU cupo gratuito (sin costo para ProfeTok). La clave se guarda CIFRADA (AES-256-GCM)
// en la base del propio servidor del colegio; nunca sale a terceros ni se muestra completa. Si el docente no
// conecta nada, todo sigue igual: se usa la IA compartida de ProfeTok (gateway de Libretín).
// Privacidad (Ley 29733): a Gemini solo va el texto del tema/pregunta, nunca apellidos ni datos de alumnos.
const crypto = require('crypto');

const MODELO_DEF = 'gemini-2.0-flash';
// Modelos gratuitos de Google AI Studio. El valor es la etiqueta que ve el docente.
const MODELOS = {
  'gemini-2.0-flash': 'Gemini 2.0 Flash · rápido (recomendado)',
  'gemini-2.5-flash': 'Gemini 2.5 Flash · más nuevo',
  'gemini-2.5-pro': 'Gemini 2.5 Pro · más potente (cupo menor)'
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
function aContenidos(messages) {
  const sys = [], contents = [];
  for (const m of messages || []) {
    if (!m || m.content == null) continue;
    if (m.role === 'system') { sys.push(String(m.content)); continue; }
    contents.push({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: String(m.content) }] });
  }
  return { sys: sys.join('\n\n'), contents };
}

// Llama a Gemini con la clave del docente. Devuelve el texto o lanza un Error claro (ErrClave si la clave falla).
async function callGemini(apiKey, messages, opt = {}) {
  const model = (opt.model && MODELOS[opt.model]) ? opt.model : MODELO_DEF;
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

module.exports = { callGemini, cifrar, descifrar, aContenidos, MODELO_DEF, MODELOS, ErrClave };
