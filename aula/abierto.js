// 🧠 Proveedor de IA de CÓDIGO ABIERTO para Libretín (respaldo gratis a Gemini).
// Usa modelos abiertos (Llama 3.3, Qwen 2.5, DeepSeek) servidos por una API compatible con OpenAI.
// Gratis y de buena calidad en español. No instala nada en el VPS: solo hace una llamada HTTPS.
//
// Se activa poniendo en el VPS la variable AULA_OPEN_KEY (clave GRATIS del proveedor).
// Opcionales (tienen buen valor por defecto, pensado para Groq):
//   AULA_OPEN_URL   → endpoint «chat completions» (def: Groq)
//   AULA_OPEN_MODEL → id del modelo abierto (def: Llama 3.3 70B)
//   AULA_OPEN_NOMBRE→ nombre bonito para mostrar (def: «Llama 3.3 70B»)
//
// Ejemplos de proveedores GRATIS (el usuario saca la clave en su web y la pega en el VPS):
//  · Groq        URL https://api.groq.com/openai/v1/chat/completions   modelo llama-3.3-70b-versatile
//  · OpenRouter  URL https://openrouter.ai/api/v1/chat/completions     modelo meta-llama/llama-3.3-70b-instruct:free
//  · Cerebras    URL https://api.cerebras.ai/v1/chat/completions       modelo llama-3.3-70b

const DEF_URL = 'https://api.groq.com/openai/v1/chat/completions';
const DEF_MODEL = 'llama-3.3-70b-versatile';
const DEF_NOMBRE = 'Llama 3.3 70B (código abierto)';

const cfg = (E = process.env) => ({
  key: E.AULA_OPEN_KEY || '',
  url: E.AULA_OPEN_URL || DEF_URL,
  model: E.AULA_OPEN_MODEL || DEF_MODEL,
  nombre: E.AULA_OPEN_NOMBRE || DEF_NOMBRE
});

// ¿Está activado el modelo abierto en este VPS?
const configurado = (E = process.env) => !!(E && E.AULA_OPEN_KEY);

// Las APIs compatibles con OpenAI aceptan content como string o como lista [{type:'text'...},{type:'image_url'...}].
// La mayoría de modelos abiertos gratis son solo-texto: si viene una imagen y el modelo no la soporta, la
// aplanamos a una nota de texto para no romper (la corrección con foto sigue usando Gemini en su propio módulo).
function aTexto(content) {
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) return content.map(p => (p && p.type === 'text') ? p.text : (p && (p.image_url || p.type === 'image_url')) ? '[imagen adjunta]' : '').filter(Boolean).join('\n');
  return String(content || '');
}

// Llama al modelo abierto. messages: [{role, content}]. Devuelve el texto de la respuesta.
async function chat(messages, opt = {}) {
  const c = { ...cfg(opt.E || process.env), ...opt };
  if (!c.key) throw new Error('Falta AULA_OPEN_KEY: el modelo abierto no está activado.');
  const soloTexto = opt.soloTexto !== false; // por defecto aplanamos imágenes (modelos abiertos gratis = texto)
  const msgs = (messages || []).map(m => ({ role: m.role === 'system' ? 'system' : (m.role === 'assistant' ? 'assistant' : 'user'), content: soloTexto ? aTexto(m.content) : m.content }));
  const body = { model: c.model, messages: msgs, max_tokens: Math.min(opt.max || 1200, 4000), temperature: typeof opt.temp === 'number' ? opt.temp : 0.6, stream: false };
  const r = await fetch(c.url, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: 'Bearer ' + c.key },
    body: JSON.stringify(body),
    signal: opt.signal || AbortSignal.timeout(opt.timeout || 60000)
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { const m = (j && j.error && (j.error.message || j.error)) || ('HTTP ' + r.status); throw new Error('Modelo abierto: ' + m); }
  const texto = j && j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content;
  if (!texto) throw new Error('El modelo abierto no devolvió texto.');
  return String(texto).trim();
}

module.exports = { chat, configurado, cfg, DEF_URL, DEF_MODEL, DEF_NOMBRE };
