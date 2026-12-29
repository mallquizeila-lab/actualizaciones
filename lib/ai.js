// Motores de IA gratis con respaldo automático: si uno falla o llega a su límite, pasa al siguiente.
// Gemini, Groq y NVIDIA usan el formato de OpenAI; Claude (de pago, opcional) usa el suyo.
const { E, sleep, day } = require('./util');
const { db, saveAll } = require('./store');

const PROVIDERS = {
  gemini: {
    label: 'Google Gemini', key: 'GEMINI_API_KEY', url: 'aistudio.google.com',
    base: 'https://generativelanguage.googleapis.com/v1beta/openai', json: true,
    // El más nuevo "gemini-X.Y-flash"; si no, flash-lite. Los nombres cambian, por eso se eligen de la lista viva.
    choose: ids => newest(ids, /^gemini-([\d.]+)-flash$/) || newest(ids, /^gemini-([\d.]+)-flash-lite$/),
    fallback: 'gemini-2.5-flash',
  },
  groq: {
    label: 'Groq', key: 'GROQ_API_KEY', url: 'console.groq.com',
    base: 'https://api.groq.com/openai/v1', json: true,
    choose: ids => first(ids, [/^openai\/gpt-oss-120b$/, /llama-3\.3-70b/, /qwen/, /^openai\/gpt-oss-20b$/]),
    fallback: 'openai/gpt-oss-120b',
  },
  nvidia: {
    label: 'NVIDIA', key: 'NVIDIA_API_KEY', url: 'build.nvidia.com',
    base: 'https://integrate.api.nvidia.com/v1', json: false, maxImg: 4,
    // La lista de NVIDIA trae modelos que tu cuenta gratis no siempre puede usar (error 404):
    // por eso se prueban varios candidatos y se recuerda el primero que funciona.
    prefs: [/deepseek-v4.*flash/, /deepseek-v3/, /llama-3\.3-70b-instruct/, /nemotron.*super/, /qwen3.*instruct/, /mistral-large/, /llama.*70b.*instruct/],
    choose: ids => first(ids, PROVIDERS.nvidia.prefs),
    fallback: 'meta/llama-3.3-70b-instruct',
  },
  // ----- Motores de reserva (cada uno con su propia cuenta gratis) -----
  github: {
    label: 'GitHub Models', key: 'GITHUB_TOKEN', url: 'github.com/marketplace/models',
    base: 'https://models.github.ai/inference', json: false, maxImg: 8,
    list: async () => { const r = await fetch('https://models.github.ai/catalog/models', { headers: { authorization: 'Bearer ' + E.GITHUB_TOKEN } }); if (!r.ok) throw new Error('GitHub ' + r.status); return (await r.json()).map(m => m.id); },
    choose: ids => first(ids, [/gpt-4\.1-mini/, /gpt-4o-mini/, /llama-3\.3-70b/i, /deepseek-v3/i]),
    visionPrefs: [/gpt-4\.1-mini/, /gpt-4o-mini/, /gpt-4\.1$/, /gpt-4o$/, /llama-4/i],
    fallback: 'openai/gpt-4.1-mini',
  },
  mistral: {
    label: 'Mistral', key: 'MISTRAL_API_KEY', url: 'console.mistral.ai',
    base: 'https://api.mistral.ai/v1', json: true, maxImg: 8,
    choose: ids => first(ids, [/^mistral-medium-latest$/, /^mistral-small-latest$/, /^mistral-large-latest$/]),
    visionPrefs: [/^mistral-medium-latest$/, /^mistral-small-latest$/, /^pixtral-large-latest$/, /^pixtral-12b/],
    fallback: 'mistral-small-latest',
  },
  openrouter: {
    label: 'OpenRouter (modelos gratis)', key: 'OPENROUTER_API_KEY', url: 'openrouter.ai',
    base: 'https://openrouter.ai/api/v1', json: false, maxImg: 5,
    choose: ids => first(ids, [/deepseek.*:free$/, /llama-3\.3-70b.*:free$/, /qwen.*:free$/, /gemma.*:free$/, /:free$/]),
    visionPrefs: [/qwen.*vl.*:free$/, /llama-4.*:free$/, /gemma-3.*:free$/, /-vl.*:free$/, /vision.*:free$/, /mistral-small.*:free$/],
    fallback: 'deepseek/deepseek-chat-v3-0324:free',
  },
  cerebras: {
    label: 'Cerebras (texto muy rápido)', key: 'CEREBRAS_API_KEY', url: 'cloud.cerebras.ai',
    base: 'https://api.cerebras.ai/v1', json: false,
    choose: ids => first(ids, [/gpt-oss-120b/, /llama-3\.3-70b/, /qwen-3.*235b/, /llama/]),
    fallback: 'llama-3.3-70b',
  },
  // 🔀 OmniRoute: relevo local gratis (cientos de proveedores detrás de una sola dirección). Lo instala y vigila ShortForge.
  omniroute: {
    label: 'OmniRoute (relevo de cientos de IA gratis)', key: 'OMNIROUTE_API_KEY', url: 'localhost:20128',
    get base() { return (E.OMNIROUTE_URL || 'http://127.0.0.1:20128').replace(/\/+$/, '') + '/v1'; }, json: false,
    list: async () => ['auto', 'auto/fast', 'auto/cheap'],
    choose: ids => ids[0], fallback: 'auto',
  },
  // 🦙 Ollama: modelos abiertos que corren en tu propio servidor (gratis; sin GPU es lento). Se activa desde el Centro de IA.
  ollama: {
    label: 'Ollama (modelos locales)', key: 'OLLAMA_API_KEY', url: 'ollama.com',
    get base() { return ((db.settings.ollama && db.settings.ollama.url) || E.OLLAMA_URL || 'http://127.0.0.1:11434').replace(/\/+$/, '') + '/v1'; }, json: false,
    choose: ids => first(ids, [/qwen3/, /qwen2\.5/, /llama3/, /gemma/, /mistral/, /./]), fallback: 'qwen2.5:3b',
  },
  // 🤗 Hugging Face: router compatible con OpenAI (cupo gratis pequeño cada mes con tu token gratis)
  huggingface: {
    label: 'Hugging Face (router)', key: 'HF_TOKEN', url: 'huggingface.co/settings/tokens',
    base: 'https://router.huggingface.co/v1', json: false,
    choose: ids => first(ids, [/Llama-3\.3-70B-Instruct/, /Qwen3.*Instruct/, /Qwen2\.5-72B-Instruct/, /DeepSeek-V3/, /gpt-oss-120b/]), fallback: 'meta-llama/Llama-3.3-70B-Instruct',
  },
  cloudflare: {
    label: 'Cloudflare AI (último respaldo)', key: 'CF_API_TOKEN', url: 'dash.cloudflare.com',
    get base() { return E.CF_ACCOUNT_ID ? `https://api.cloudflare.com/client/v4/accounts/${E.CF_ACCOUNT_ID}/ai/v1` : ''; }, json: false, maxImg: 4,
    list: async () => ['@cf/meta/llama-3.3-70b-instruct-fp8-fast', '@cf/meta/llama-4-scout-17b-16e-instruct'],
    choose: ids => ids[0], visionPrefs: [/llama-4-scout/],
    fallback: '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
  },
  anthropic: {
    label: 'Claude (de pago, opcional)', key: 'ANTHROPIC_API_KEY', url: 'console.anthropic.com',
    fallback: 'claude-sonnet-5-5',
  },
};

function newest(ids, re) {
  const v = ids.map(id => [id, id.match(re)]).filter(x => x[1]);
  v.sort((a, b) => cmpVer(b[1][1], a[1][1]));
  return v[0] && v[0][0];
}
const cmpVer = (a, b) => { const x = a.split('.').map(Number), y = b.split('.').map(Number); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0); return 0; };
const first = (ids, res) => { for (const re of res) { const m = ids.find(i => re.test(i)); if (m) return m; } };

const omniOn = () => !!(db.settings.omniroute && db.settings.omniroute.on);
// 🔑 Varias claves por motor con rotación automática: cuando una llega a su límite del día (cuota agotada),
// el motor salta solo a la siguiente clave fresca y reintenta el mismo pedido. Así, con 10 claves gratis de
// Gemini, el cupo se multiplica ~10× y es casi imposible quedarse sin IA (esto evita que ProfeTok se cuelgue).
// Se escriben separadas por comas/espacios en la MISMA variable (ej. GEMINI_API_KEY="k1,k2,k3"),
// o en variables numeradas (GEMINI_API_KEY2, GEMINI_API_KEY3…). No importa el orden.
function keysOf(p) {
  if (p === 'omniroute') return omniOn() ? ['omniroute'] : [];
  if (p === 'ollama') return (db.settings.ollama && db.settings.ollama.on) ? ['ollama'] : [];
  const base = PROVIDERS[p].key, raw = [];
  if (E[base]) raw.push(...String(E[base]).split(/[\s,;]+/));
  for (let i = 2; i <= 20; i++) if (E[base + i]) raw.push(...String(E[base + i]).split(/[\s,;]+/));
  return [...new Set(raw.map(s => s.trim()).filter(Boolean))];
}
const keyId = k => (k || '').slice(-10);                         // identificador corto (no se guarda ni se registra la clave entera)
const agotadoKey = {};                                          // "motor|idClave" -> hasta cuándo está sin cupo
const keyFresca = p => keysOf(p).find(k => (agotadoKey[p + '|' + keyId(k)] || 0) <= Date.now());
const keyActual = p => keyFresca(p) || keysOf(p)[0] || '';      // una fresca; si no hay ninguna, la primera (reintenta y reconfirma)
function marcarKeyAgotada(p, k) { if (k && k !== 'omniroute' && k !== 'ollama') agotadoKey[p + '|' + keyId(k)] = Date.now() + (p === 'omniroute' ? 600000 : 4 * 3600000); }
const tieneLlave = p => keysOf(p).length > 0;
const llave = p => keyActual(p) || (p === 'omniroute' ? 'omniroute' : p === 'ollama' ? 'ollama' : '');
const modelCache = {};
async function listModels(p) {
  const P = PROVIDERS[p];
  if (P.list) return P.list();
  if (!P.base) return [];
  const r = await fetch(P.base + '/models', { headers: { authorization: 'Bearer ' + llave(p) } });
  if (!r.ok) throw new Error(P.label + ': ' + r.status + ' ' + (await r.text()).slice(0, 200));
  return ((await r.json()).data || []).map(m => String(m.id).replace(/^models\//, ''));
}
async function modelFor(p) {
  if (db.settings.models[p]) return db.settings.models[p];
  if (modelCache[p]) return modelCache[p];
  try { modelCache[p] = PROVIDERS[p].choose(await listModels(p)) || PROVIDERS[p].fallback; }
  catch (e) { return PROVIDERS[p].fallback; }
  return modelCache[p];
}

// Modelos de respaldo dentro del mismo motor: si el principal está saturado ("high demand"),
// se prueban otros (p. ej. una versión anterior de Gemini Flash o Flash-Lite).
const altCache = {};
async function modelsFor(p) {
  if (db.settings.models[p]) return [db.settings.models[p]];
  const main = await modelFor(p);
  let alts = [];
  if (p === 'openrouter') { // modelos gratis: se prueban varios (suelen saturarse o desaparecer)
    try {
      const ids = (altCache[p] || (altCache[p] = await listModels(p))).filter(i => /:free$/.test(i));
      const pref = [/deepseek/, /llama-3\.3-70b/, /qwen/, /gemma/, /mistral/, /llama/, /./];
      for (const re of pref) alts.push(...ids.filter(i => re.test(i)));
    } catch (e) {}
    return [...new Set([main, ...alts])].filter(m => /:free$/.test(m)).slice(0, 6);
  }
  if (p === 'nvidia') {
    try {
      const ids = altCache[p] || (altCache[p] = await listModels(p));
      for (const re of PROVIDERS.nvidia.prefs) alts.push(...ids.filter(i => re.test(i)));
      alts.push(PROVIDERS.nvidia.fallback);
    } catch (e) {}
    return [...new Set([main, ...alts])].slice(0, 6);
  }
  if (p === 'omniroute') return [...new Set([main, 'auto', 'auto/fast'])];
  if (p === 'gemini') {
    try {
      const ids = altCache[p] || (altCache[p] = await listModels(p));
      const ver = id => (id.match(/^gemini-([\d.]+)-flash(-lite)?$/) || []);
      alts = ids.filter(i => ver(i)[1]).sort((a, b) => (!!ver(a)[2] - !!ver(b)[2]) || cmpVer(ver(b)[1], ver(a)[1]));
    } catch (e) {}
  }
  return [main, ...alts.filter(x => x !== main)].slice(0, 4);
}
const BUSY = [429, 500, 502, 503, 529];
const isBusy = e => BUSY.includes(e.status) || e.status === 404 || /provider returned error|no endpoints|temporarily|unavailable/i.test(e.message) || /high demand|overloaded|no respondió|tiempo agotado|timeout|aborted/i.test(e.message);

const engines = () => { const e = (db.settings.engines || []).filter(p => PROVIDERS[p]);
  if (!e.includes('omniroute') && e.length) { const i = ['cloudflare', 'anthropic'].map(x => e.indexOf(x)).filter(i => i >= 0); e.splice(i.length ? Math.min(...i) : e.length, 0, 'omniroute'); } // va antes del último respaldo y de la IA de pago
  return [...e, ...Object.keys(PROVIDERS).filter(p => !e.includes(p))]; };
const active = () => engines().filter(p => PROVIDERS[p] && tieneLlave(p) && (p !== 'cloudflare' || E.CF_ACCOUNT_ID));

function count(p) {
  const d = day();
  db.usage = { [d]: db.usage[d] || {} };
  db.usage[d][p] = (db.usage[d][p] || 0) + 1;
  saveAll.usage();
}

// 💰 Monitor de consumo: cuántos TOKENS y cuánto GASTO (estimado) consume cada módulo, para saber qué
// optimizar primero (p. ej. qué cachear). Precio USD por 1M de tokens [entrada, salida]. Para motores de
// tier gratis usamos el precio del modelo de PAGO equivalente, así se ve el gasto real al escalar a miles.
const PRECIOS = { gemini: [0.10, 0.40], groq: [0.10, 0.30], nvidia: [0.10, 0.30], github: [0.15, 0.60], mistral: [0.10, 0.30], openrouter: [0.10, 0.30], cloudflare: [0.05, 0.10], cerebras: [0.10, 0.30], anthropic: [3, 15], omniroute: [0.20, 0.60] };
function usoDe(j) {
  const u = (j && (j.usage || j.usageMetadata)) || {};
  const i = u.prompt_tokens ?? u.input_tokens ?? u.promptTokenCount ?? 0;
  const o = u.completion_tokens ?? u.output_tokens ?? u.candidatesTokenCount ?? 0;
  return { in: +i || 0, out: +o || 0 };
}
function registrarConsumo(tarea, p, model, uso) {
  if (!uso || (!uso.in && !uso.out)) return;
  const pr = PRECIOS[p] || [0.10, 0.30], usd = (uso.in * pr[0] + uso.out * pr[1]) / 1e6;
  const d = day(); db.consumo[d] = db.consumo[d] || {};
  const t = String(tarea || 'otros').slice(0, 40), key = p + ':' + String(model || '?').split('/').pop().slice(0, 40);
  const T = db.consumo[d][t] = db.consumo[d][t] || {};
  const r = T[key] = T[key] || { n: 0, in: 0, out: 0, usd: 0 };
  r.n++; r.in += uso.in; r.out += uso.out; r.usd += usd;
  const dias = Object.keys(db.consumo).sort(); while (dias.length > 35) delete db.consumo[dias.shift()]; // ~35 días de historia
  guardarConsumoPronto();
}
let _cT = null;
function guardarConsumoPronto() { clearTimeout(_cT); _cT = setTimeout(() => { try { saveAll.consumo(); } catch (e) {} }, 2000); }

// Ritmo: espacia los pedidos a cada motor para no disparar el límite por minuto (no cambia la calidad).
const GAP = { omniroute: 300, gemini: 4500, groq: 2200, github: 4000, openrouter: 3500, nvidia: 1500, cerebras: 1500, mistral: 1500, cloudflare: 800 };
const ultimo = {};
async function turno(p) {
  const gap = GAP[p] || 1000, ahora = Date.now(), t = Math.max(ahora, (ultimo[p] || 0) + gap);
  ultimo[p] = t;
  if (t > ahora) await sleep(t - ahora);
}

async function callOne(p, messages, { json, max, model, rapido, key }) {
  if (!rapido) await turno(p);
  const P = PROVIDERS[p];
  model = model || await modelFor(p);
  key = key || keyActual(p);
  if (p === 'anthropic') {
    const sys = messages.filter(m => m.role === 'system').map(m => m.content).join('\n\n');
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({ model, max_tokens: max, system: sys || undefined, messages: messages.filter(m => m.role !== 'system') }),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(j.error?.message || 'Error ' + r.status), { status: r.status });
    return { text: j.content.map(x => x.text || '').join(''), model, uso: usoDe(j) };
  }
  // Nemotron: sin "pensamiento largo" (si no, a veces devuelve la respuesta vacía).
  if (/nemotron/i.test(model)) messages = [{ role: 'system', content: 'detailed thinking off' }, ...messages];
  const razona = /(^|\/)(o\d|gpt-5|deepseek-r1|qwq|qwen3|magistral|phi-4-reasoning)/i.test(model);
  const body = { model, messages, temperature: 0.8 };
  // Los modelos que "razonan" usan otro nombre para el límite y necesitan más espacio para responder.
  if (razona && p === 'github') body.max_completion_tokens = Math.max(max, 4000); else body.max_tokens = razona ? Math.max(max, 4000) : max;
  if (razona && /^o\d|gpt-5/i.test(model.split('/').pop())) delete body.temperature;
  if (p === 'openrouter') body.reasoning = { effort: 'low' };
  if (rapido && p === 'gemini') body.reasoning_effort = 'low'; // pensar poco: responde mucho más rápido
  if (json && P.json) body.response_format = { type: 'json_object' };
  const r = await fetch(P.base + '/chat/completions', {
    method: 'POST', signal: AbortSignal.timeout(rapido ? 12000 : p === 'gemini' || p === 'anthropic' || p === 'omniroute' ? 150000 : 75000), headers: { 'content-type': 'application/json', authorization: 'Bearer ' + key }, body: JSON.stringify(body),
  });
  const t = await r.text();
  let j = {}; try { j = JSON.parse(t); } catch (e) {}
  if (!r.ok) throw Object.assign(new Error((j.error?.message || j.errors?.[0]?.message || (Array.isArray(j) && j[0]?.error?.message) || t || 'Error ' + r.status).slice(0, 300) || 'Error ' + r.status), { status: r.status });
  const msg = j.choices?.[0]?.message || j.choices?.[0]?.delta || {};
  // El texto puede venir como cadena o como lista de partes.
  let text = Array.isArray(msg.content) ? msg.content.map(x => x?.text || '').join('') : (msg.content || j.choices?.[0]?.text || '');
  // Modelos "que piensan" (Nemotron, Qwen3, DeepSeek...) a veces dejan la respuesta en el razonamiento.
  const raz = msg.reasoning_content || msg.reasoning || '';
  if (!text.trim() && raz && (!json || /\{[\s\S]*\}/.test(raz))) text = raz;
  if (!text.trim()) {
    const fin = j.choices?.[0]?.finish_reason, det = j.error?.message || (j.choices ? 'fin: ' + (fin || '?') : 'formato: ' + t.slice(0, 120).replace(/\s+/g, ' '));
    throw Object.assign(new Error('Respuesta vacía (' + det + ')'), { status: 503 }); // se prueba otro modelo
  }
  return { text, model: p === 'omniroute' && j.model && j.model !== model ? model + ' → ' + j.model : model, uso: usoDe(j) }; // OmniRoute dice qué modelo respondió de verdad
}

// Modelos que agotaron su cuota gratis del día: se saltan hasta que se renueve (ahorra tiempo).
const agotado = {};
const QUOTA = /quota|exceeded|RESOURCE_EXHAUSTED|rate.?limit|per day|limit: 0/i;
const isAgotado = (p, m) => (agotado[p + '|' + m] || 0) > Date.now();
function marcarAgotado(p, m, e) { if (e.status === 429 && QUOTA.test(e.message)) agotado[p + '|' + m] = Date.now() + (p === 'omniroute' ? 600000 : 4 * 3600000); }

// 🔑 Intenta un pedido rotando las claves del motor: si la clave llega a su límite del día (429 cuota),
// marca esa clave como agotada, salta a la siguiente clave fresca y reintenta el MISMO pedido. Cualquier
// otro error se devuelve tal cual para que el motor normal pruebe otro modelo u otro motor.
async function callConKeys(p, messages, opts, log = () => {}) {
  for (let giro = 0; ; giro++) {
    const key = keyActual(p);
    try { return await callOne(p, messages, { ...opts, key }); }
    catch (e) {
      const sinCupo = e.status === 429 && QUOTA.test(e.message);
      if (sinCupo) marcarKeyAgotada(p, key);
      if (sinCupo && keyFresca(p) && giro < keysOf(p).length) { log(PROVIDERS[p].label + ': una clave llegó a su límite, salto a otra'); continue; }
      throw e;
    }
  }
}

// Modelos con visión (para mirar imágenes) fuera de Gemini: respaldo cuando Gemini se agota.
const visionCache = {};
async function visionModels(p) {
  if (p === 'gemini') return modelsFor(p);
  if (visionCache[p]) return visionCache[p];
  if (p === 'openrouter') { // OpenRouter dice qué modelos aceptan imágenes: se usan los gratis que sí
    try {
      const r = await fetch('https://openrouter.ai/api/v1/models', { headers: { authorization: 'Bearer ' + E.OPENROUTER_API_KEY } });
      const ms = ((await r.json()).data || []).filter(m => /:free$/.test(m.id) && (m.architecture?.input_modalities || []).includes('image'));
      const pref = [/qwen.*vl/i, /llama-4/i, /gemma-3/i, /nemotron.*vl/i, /mistral/i, /./];
      const out = []; for (const re of pref) out.push(...ms.filter(m => re.test(m.id)).map(m => m.id));
      return (visionCache[p] = [...new Set(out)].slice(0, 4));
    } catch (e) { return (visionCache[p] = []); }
  }
  try {
    const ids = await listModels(p);
    const prefs = PROVIDERS[p].visionPrefs || (p === 'nvidia' ? [/nemotron.*vl/i, /llama-3\.2-90b-vision/i, /vision/i, /-vl/i] : p === 'groq' ? [/llama-4-maverick/i, /llama-4-scout/i, /vision/i] : []);
    if (!prefs.length) return (visionCache[p] = []);
    const out = [];
    for (const re of prefs) out.push(...ids.filter(i => re.test(i)));
    return (visionCache[p] = [...new Set(out)].slice(0, 2));
  } catch (e) { return (visionCache[p] = []); }
}
// Con imágenes, algunos motores aceptan pocas: se reduce la cantidad de fotogramas si hace falta.
function menosImagenes(messages, maxImg) {
  return messages.map(m => {
    if (!Array.isArray(m.content)) return m;
    const imgs = m.content.filter(x => x.type === 'image_url');
    if (imgs.length <= maxImg) return m;
    const keep = new Set(Array.from({ length: maxImg }, (_, k) => imgs[Math.round(k * (imgs.length - 1) / (maxImg - 1))]));
    return { ...m, content: m.content.filter(x => x.type !== 'image_url' || keep.has(x)) };
  });
}

// messages: [{role:'system'|'user'|'assistant', content}]
async function ask(messages, { json = false, max = 6000, log = () => {}, vision = false, evitar = null, preferir = null, rapido = false, modelos = null, tarea = 'otros' } = {}) {
  let list = active();
  if (evitar && list.length > 1 && list.includes(evitar)) list = [...list.filter(p => p !== evitar), evitar]; // otro motor primero (el supervisor no se revisa a sí mismo)
  if (vision) list = ['gemini', 'github', 'mistral', 'nvidia', 'openrouter', 'groq', 'cloudflare'].filter(p => list.includes(p)); // respaldos de visión FIABLES (GitHub gpt-4.1-mini, Mistral pixtral) antes que NVIDIA/OpenRouter, que suelen fallar o tardar
  // Cuidar a Gemini: es el único que ve bien las imágenes. Las tareas de solo texto van primero a
  // Groq/NVIDIA y Gemini queda de respaldo (así su cuota gratis alcanza para mirar los videos).
  else if (db.settings.reserveGemini !== false && list.length > 1 && list.includes('gemini')) list = [...list.filter(p => p !== 'gemini'), 'gemini'];
  // ⭐ Tareas clave (el guion): primero el mejor motor aunque se esté «cuidando» su cupo; si falla, siguen los demás
  if (preferir && !vision) for (const p of [].concat(preferir).reverse()) if (list.includes(p)) list = [p, ...list.filter(x => x !== p)];
  if (vision && !list.length) throw new Error('Para analizar imágenes hace falta la clave de Gemini');
  if (!list.length) throw new Error('No hay ninguna clave de IA. Ve a Ajustes y pega tu clave gratis de Gemini.');
  const errs = [];
  for (const p of list) {
    // 🔑 Fallo rápido: si TODAS las claves de este motor están sin cupo hoy, no lo intentes (ahorra el tiempo
    // muerto que colgaba a ProfeTok): avisa y pasa al siguiente motor al instante.
    if (keysOf(p).length && !keyFresca(p)) { errs.push(PROVIDERS[p].label + ': todas sus claves llegaron al límite del día (se renueva solo)'); continue; }
    let models = (vision ? await visionModels(p) : await modelsFor(p)).filter(m => !isAgotado(p, m));
    if (rapido && p === 'gemini') { const lite = models.find(m => /flash-lite$/.test(m)); if (lite) models = [lite, ...models.filter(m => m !== lite)]; } // ⚡ chat: Gemini Flash-Lite primero (el más rápido)
    if (modelos && modelos[p] && !isAgotado(p, modelos[p])) models = [modelos[p], ...models.filter(m => m !== modelos[p])]; // modelo pedido para esta tarea (ej. uno sin «pensar» para el chat)
    models = models.slice(0, rapido ? (modelos && modelos[p] ? 2 : 1) : 99); // ⚡ chat: pocos intentos por motor y al siguiente
    if (!models.length) { errs.push(PROVIDERS[p].label + ': cuota del día agotada (se renueva sola)'); continue; }
    const msgs = vision && p !== 'gemini' ? menosImagenes(messages, PROVIDERS[p].maxImg || (p === 'groq' ? 5 : 8)) : messages;
    if (vision && p !== 'gemini') log(`Gemini no disponible: miro las imágenes con ${PROVIDERS[p].label}`);
    for (const [i, model] of models.entries()) {
      try {
        const r = await callConKeys(p, msgs, { json, max, model, rapido }, log); // rota claves si una llega a su límite
        if (json) { try { require('./util').parseJSON(r.text); } catch (e) { throw Object.assign(new Error('respuesta con formato roto (' + e.message.slice(0, 60) + ')'), { status: 503 }); } } // se pide a otro modelo
        if (!db.settings.models[p] && !vision) modelCache[p] = model;
        count(p);
        registrarConsumo(tarea, p, r.model, r.uso); // 💰 tokens y gasto por módulo
        return { ...r, provider: p };
      } catch (e) {
        console.log('[IA] ' + PROVIDERS[p].label + ' (' + model + '): ' + e.message);
        const sinCupo = e.status === 429 && QUOTA.test(e.message); // callConKeys ya probó TODAS las claves frescas: no sirve seguir con más modelos del mismo motor
        if (sinCupo || !isBusy(e) || i === models.length - 1) { errs.push(PROVIDERS[p].label + ': ' + (sinCupo ? 'todas sus claves sin cupo del día (se renueva sola)' : e.message)); break; }
        log(PROVIDERS[p].label + ' saturado, pruebo con ' + models[i + 1]);
        if (!rapido) await sleep(2000);
      }
    }
    if (list.indexOf(p) < list.length - 1) log('Cambiando de motor de IA (' + PROVIDERS[p].label + ' no respondió)');
  }
  throw new Error('Ningún motor de IA respondió. ' + errs.join(' | '));
}

// Chat en vivo: el texto llega por partes (onDelta) para que el panel lo muestre mientras se escribe.
// Con Gemini se pide "pensar poco" (reasoning_effort low): responde mucho más rápido.
// Corta la espera si el motor no empieza a responder a tiempo.
function firstByteTimeout(ms) {
  const ctrl = new AbortController(), t = setTimeout(() => ctrl.abort(new Error(`no respondió en ${ms / 1000} s`)), ms);
  return { signal: ctrl.signal, done: () => clearTimeout(t) };
}

async function streamOne(p, messages, max, onDelta, model) {
  const P = PROVIDERS[p];
  model = model || await modelFor(p);
  const to = firstByteTimeout(40000);
  if (!P.base) { const r = await callOne(p, messages, { max, model }); onDelta(r.text); return { text: r.text, model }; }
  const body = { model, messages, max_tokens: max, temperature: 0.8, stream: true };
  if (p === 'gemini') body.reasoning_effort = 'low';
  const send = () => fetch(P.base + '/chat/completions', { method: 'POST', signal: to.signal, headers: { 'content-type': 'application/json', authorization: 'Bearer ' + llave(p) }, body: JSON.stringify(body) });
  let r;
  try {
    r = await send();
    if (r.status === 400 && body.reasoning_effort) { delete body.reasoning_effort; r = await send(); } // por si el modelo no acepta ese ajuste
  } catch (e) { to.done(); throw new Error(to.signal.aborted ? String(to.signal.reason?.message || 'tiempo agotado') : e.message); }
  if (!r.ok) { const t = await r.text(); let j = {}; try { j = JSON.parse(t); } catch (e) {} throw Object.assign(new Error((j.error?.message || (Array.isArray(j) && j[0]?.error?.message) || t).slice(0, 300)), { status: r.status }); }
  const dec = new TextDecoder();
  let buf = '', text = '';
  try {
  for await (const chunk of r.body) {
    buf += dec.decode(chunk, { stream: true });
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
      if (!line.startsWith('data:')) continue;
      const data = line.slice(5).trim();
      if (data === '[DONE]') continue;
      try { const d = JSON.parse(data).choices?.[0]?.delta?.content; if (d) { if (!text) to.done(); text += d; onDelta(d); } } catch (e) {}
    }
  }
  } catch (e) { throw new Error(to.signal.aborted && !text ? String(to.signal.reason?.message || 'tiempo agotado') : e.message); }
  finally { to.done(); }
  if (!text.trim()) throw new Error('Respuesta vacía');
  return { text, model };
}

async function askStream(messages, onDelta, { max = 4000 } = {}) {
  let list = active();
  if (db.settings.reserveGemini !== false && list.length > 1 && list.includes('gemini')) list = [...list.filter(p => p !== 'gemini'), 'gemini'];
  if (!list.length) throw new Error('No hay ninguna clave de IA. Ve a Ajustes y pega tu clave gratis de Gemini.');
  const errs = [];
  for (const p of list) {
    const models = (await modelsFor(p)).filter(m => !isAgotado(p, m));
    for (const [i, model] of models.entries()) {
      let sent = false;
      try {
        const r = await streamOne(p, messages, max, d => { sent = true; onDelta(d); }, model);
        count(p);
        return { ...r, provider: p };
      } catch (e) {
        console.log('[Chat] ' + PROVIDERS[p].label + ' (' + model + '): ' + e.message);
        if (sent) throw e; // ya se mostró parte de la respuesta: no mezclar motores
        if (!isBusy(e) || i === models.length - 1) { errs.push(PROVIDERS[p].label + ': ' + e.message); break; }
      }
    }
  }
  throw new Error('Ningún motor de IA respondió. ' + errs.join(' | '));
}

async function test(p) {
  if (!tieneLlave(p)) return { ok: false, msg: p === 'omniroute' ? 'Apagado: instálalo y enciéndelo en Ajustes → OmniRoute' : 'Sin clave' };
  let last;
  for (const model of await modelsFor(p)) {
    try {
      const r = await callOne(p, [{ role: 'user', content: 'Responde solo: OK' }], { json: false, max: 1000, model });
      if (!db.settings.models[p]) modelCache[p] = model;
      const vm = await visionModels(p).catch(() => []);
      return { ok: true, msg: 'Funciona con ' + r.model + (vm.length ? ' · 👁 puede mirar imágenes (' + vm[0] + ')' : ' · solo texto') };
    } catch (e) { last = e; if (!isBusy(e)) break; }
  }
  return { ok: false, msg: last ? last.message : 'Sin modelos' };
}

function estadoCuotas() { return Object.entries(agotado).filter(([, t]) => t > Date.now()).map(([k, t]) => ({ motor: k.split('|')[0], modelo: k.split('|')[1], hasta: new Date(t).toISOString() })); }

// 🎙️ Transcribir audio (voz → texto) con Whisper de Groq: gratis, muy bueno en español y rapidísimo.
// Acepta una "pista" (nombres del aula, palabras clave) para que escriba bien los nombres propios.
// Rota las claves de Groq igual que el chat; si una llega a su límite del día, salta a la siguiente.
async function transcribir(audioBuf, { mime = 'audio/webm', prompt = '', lang = 'es', key = '' } = {}) {
  const p = 'groq';
  if (!key && !tieneLlave(p)) throw new Error('Para transcribir la voz hace falta una clave gratis de Groq');
  const modelos = ['whisper-large-v3-turbo', 'whisper-large-v3']; // turbo primero (más rápido); si falla, el grande
  let last;
  for (const model of modelos) {
    for (let giro = 0; ; giro++) {
      const k = key || keyActual(p);
      try {
        const fd = new FormData();
        fd.append('file', new Blob([audioBuf], { type: mime }), 'audio.webm');
        fd.append('model', model);
        if (prompt) fd.append('prompt', String(prompt).slice(0, 880)); // Whisper usa ~224 tokens de contexto
        fd.append('language', lang);
        fd.append('response_format', 'json');
        fd.append('temperature', '0');
        const r = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', { method: 'POST', headers: { authorization: 'Bearer ' + k }, body: fd, signal: AbortSignal.timeout(60000) });
        const t = await r.text(); let j = {}; try { j = JSON.parse(t); } catch (e) {}
        if (!r.ok) throw Object.assign(new Error((j.error?.message || t || 'Error ' + r.status).slice(0, 200)), { status: r.status });
        count(p);
        return { text: String(j.text || '').trim(), model };
      } catch (e) {
        const sinCupo = e.status === 429 && QUOTA.test(e.message);
        if (sinCupo && !key) marcarKeyAgotada(p, k);
        if (sinCupo && !key && keyFresca(p) && giro < keysOf(p).length) continue;
        last = e; break;
      }
    }
  }
  throw last || new Error('No se pudo transcribir el audio');
}

// Revisión de motores: prueba todos, guarda cuáles funcionan y cuáles ven imágenes; avisa si no hay visión.
async function revisar() {
  const out = {};
  for (const p of active()) {
    const r = await test(p).catch(e => ({ ok: false, msg: e.message }));
    out[p] = { ok: r.ok, msg: String(r.msg || '').slice(0, 160), vision: r.ok && /👁/.test(r.msg || '') };
  }
  db.settings.health = { at: new Date().toISOString(), engines: out };
  require('./store').saveAll.settings();
  const ven = Object.entries(out).filter(([, x]) => x.vision).map(([p]) => PROVIDERS[p].label);
  if (!ven.length) try { require('./avisos').avisar('⚠️ Hoy ningún motor de IA puede mirar imágenes (cuotas agotadas o claves con problema). Los videos reeditados esperarán y se reintentan solos. Revisa Ajustes → Motores de IA.'); } catch (e) {}
  return out;
}
function startRevision() {
  setTimeout(() => revisar().catch(() => {}), 15000);
  setInterval(() => { const d = new Date(); if (d.getHours() === 7 && (db.settings.health?.at || '').slice(0, 10) !== d.toISOString().slice(0, 10)) revisar().catch(() => {}); }, 30 * 60000);
}

module.exports = { revisar, startRevision, engines, estadoCuotas, PROVIDERS, ask, askStream, test, active, listModels, modelFor, transcribir };
