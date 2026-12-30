// 🔌 BYOK por capacidad: cada docente conecta SUS claves gratis (Gemini, Groq, OpenRouter, Cloudflare).
// ProfeTok enruta cada tarea (texto, visión, imágenes, voz) al proveedor correcto con la clave del docente,
// verificando EN VIVO qué modelos gratis siguen vigentes (y eligiendo un equivalente si cambió la lista).
// Si el docente no tiene clave (o se le agota), el llamador cae al pool compartido de ShortForge.
// Privacidad (Ley 29733): las claves se guardan CIFRADAS (AES-256-GCM) y NUNCA salen al cliente ni a los logs.
const crypto = require('crypto');
const gem = require('./gemini');

function crear({ db, q, q1, run, getS, setS, esStaff }) {
  db.exec(`create table if not exists ia_claves(
    usuario_id integer not null,
    proveedor text not null,
    datos text not null,            -- clave cifrada (AES-256-GCM)
    cuenta text,                    -- Cloudflare: account id (no es secreto)
    creado text,
    primary key(usuario_id, proveedor)
  )`);
  let _sec; const secreto = () => _sec || (_sec = getS('secreto') || (() => { const s = crypto.randomBytes(24).toString('hex'); setS('secreto', s); return s; })());

  // --- catálogo (reglas calcadas de lib/ai.js, solo los 4 proveedores que el docente conecta) ---
  const PROV = {
    gemini: { nombre: 'Google Gemini', url: 'aistudio.google.com', base: 'https://generativelanguage.googleapis.com/v1beta/openai', json: true, caps: ['texto', 'vision', 'imagenes'],
      choose: ids => newest(ids, /^gemini-([\d.]+)-flash$/) || newest(ids, /^gemini-([\d.]+)-flash-lite$/), fallback: 'gemini-2.5-flash' },
    groq: { nombre: 'Groq', url: 'console.groq.com', base: 'https://api.groq.com/openai/v1', json: true, caps: ['texto', 'voz'],
      choose: ids => first(ids, [/^openai\/gpt-oss-120b$/, /llama-3\.3-70b/, /qwen/]), fallback: 'llama-3.3-70b-versatile' },
    openrouter: { nombre: 'OpenRouter', url: 'openrouter.ai', base: 'https://openrouter.ai/api/v1', json: false, caps: ['texto', 'vision'],
      choose: ids => first(ids.filter(i => /:free$/.test(i)), [/deepseek/, /llama-3\.3-70b/, /qwen/, /gemma/, /./]), fallback: 'deepseek/deepseek-chat-v3-0324:free',
      visionPrefs: [/qwen.*vl.*:free$/, /llama-4.*:free$/, /gemma-3.*:free$/, /-vl.*:free$/, /:free$/] },
    cloudflare: { nombre: 'Cloudflare AI', url: 'dash.cloudflare.com', json: false, caps: ['texto', 'vision', 'imagenes'], conCuenta: true,
      base: acct => `https://api.cloudflare.com/client/v4/accounts/${acct}/ai/v1`, fallback: '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
      texto: '@cf/meta/llama-3.3-70b-instruct-fp8-fast', vision: '@cf/meta/llama-4-scout-17b-16e-instruct', imagen: '@cf/black-forest-labs/flux-1-schnell' },
  };
  function newest(ids, re) { const v = ids.map(id => [id, id.match(re)]).filter(x => x[1]); v.sort((a, b) => cmpVer(b[1][1], a[1][1])); return v[0] && v[0][0]; }
  const cmpVer = (a, b) => { const x = a.split('.').map(Number), y = b.split('.').map(Number); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0); return 0; };
  const first = (ids, res) => { for (const re of res) { const m = (ids || []).find(i => re.test(i)); if (m) return m; } };

  // --- almacén cifrado ---
  const guardar = (uid, prov, key, cuenta) => run('insert into ia_claves(usuario_id,proveedor,datos,cuenta,creado) values(?,?,?,?,?) on conflict(usuario_id,proveedor) do update set datos=excluded.datos, cuenta=excluded.cuenta, creado=excluded.creado', uid, prov, gem.cifrar(key, secreto()), cuenta || null, new Date().toISOString());
  const borrar = (uid, prov) => run('delete from ia_claves where usuario_id=? and proveedor=?', uid, prov);
  function claveDe(uid, prov) {
    const r = q1('select datos, cuenta from ia_claves where usuario_id=? and proveedor=?', uid, prov);
    if (r) { try { const k = gem.descifrar(r.datos, secreto()); if (k) return { key: k, cuenta: r.cuenta || '' }; } catch (e) {} }
    if (prov === 'gemini') { try { const g = q1('select datos from int_iakey where usuario_id=?', uid); if (g) { const k = gem.descifrar(g.datos, secreto()); if (k) return { key: k, cuenta: '' }; } } catch (e) {} } // reutiliza la clave Gemini del panel «Conecta tu IA»
    return null;
  }
  const provsDe = uid => { const s = new Set(q('select proveedor from ia_claves where usuario_id=?', uid).map(r => r.proveedor)); try { if (q1('select 1 from int_iakey where usuario_id=?', uid)) s.add('gemini'); } catch (e) {} return [...s].filter(p => PROV[p]); };

  // --- capacidades (semáforos) ---
  function capacidades(uid) {
    const provs = provsDe(uid), cap = { texto: false, vision: false, imagenes: false, voz: false };
    for (const p of provs) for (const c of PROV[p].caps) cap[c] = true;
    const faltan = Object.entries(cap).filter(([, v]) => !v).map(([k]) => k);
    return { ...cap, provs, faltan };
  }

  // --- modelos vigentes (lista viva + caché por clave) ---
  const cacheMod = new Map(); const kh = s => crypto.createHash('sha1').update(String(s)).digest('hex').slice(0, 10);
  async function listar(p, c) {
    const P = PROV[p];
    if (p === 'cloudflare') return [P.texto, P.vision]; // CF no expone /models estilo OpenAI; usamos su catálogo conocido
    const r = await fetch((typeof P.base === 'function' ? P.base(c.cuenta) : P.base) + '/models', { headers: { authorization: 'Bearer ' + c.key }, signal: AbortSignal.timeout(15000) });
    if (!r.ok) throw Object.assign(new Error(P.nombre + ': ' + r.status), { status: r.status });
    return ((await r.json()).data || []).map(m => String(m.id).replace(/^models\//, ''));
  }
  async function modeloDe(p, c, vision) {
    const P = PROV[p], ck = p + '|' + kh(c.key) + (vision ? '|v' : '');
    const hit = cacheMod.get(ck); if (hit && hit.t > Date.now()) return hit.m;
    let m = P.fallback;
    try {
      const ids = await listar(p, c);
      if (p === 'cloudflare') m = vision ? P.vision : P.texto;
      else if (vision) m = first(ids, P.visionPrefs || [/gemini.*flash/, /vision/i, /-vl/i]) || P.choose(ids) || P.fallback;
      else m = P.choose(ids) || P.fallback;
    } catch (e) { m = vision && p === 'cloudflare' ? P.vision : P.fallback; }
    cacheMod.set(ck, { m, t: Date.now() + 6 * 3600000 });
    return m;
  }

  // --- llamada de chat (texto o visión) con la clave del docente ---
  async function callChat(p, c, messages, { json, max, rapido, vision }) {
    const P = PROV[p], model = await modeloDe(p, c, vision);
    const body = { model, messages, temperature: rapido ? 0.5 : 0.7, max_tokens: Math.min(max || 3000, 8000) };
    if (json && P.json) body.response_format = { type: 'json_object' };
    if (rapido && p === 'gemini') body.reasoning_effort = 'low';
    const r = await fetch((typeof P.base === 'function' ? P.base(c.cuenta) : P.base) + '/chat/completions', {
      method: 'POST', signal: AbortSignal.timeout(rapido ? 20000 : 90000),
      headers: { 'content-type': 'application/json', authorization: 'Bearer ' + c.key }, body: JSON.stringify(body),
    });
    const t = await r.text(); let j = {}; try { j = JSON.parse(t); } catch (e) {}
    if (!r.ok) throw Object.assign(new Error((j.error?.message || t || 'Error ' + r.status).slice(0, 200)), { status: r.status });
    const msg = j.choices?.[0]?.message || {};
    const text = (Array.isArray(msg.content) ? msg.content.map(x => x?.text || '').join('') : msg.content) || msg.reasoning_content || '';
    if (!String(text).trim()) throw new Error('Respuesta vacía');
    return { text: String(text).trim(), provider: p, model };
  }

  // orden por tarea: texto → rápido primero (Groq/Cloudflare), luego Gemini/OpenRouter; visión → Gemini primero
  const ordenTexto = provs => ['groq', 'cloudflare', 'gemini', 'openrouter'].filter(p => provs.includes(p));
  const ordenVision = provs => ['gemini', 'cloudflare', 'openrouter'].filter(p => provs.includes(p));

  // Texto/visión con las claves del docente. Lanza 'sin-claves' si no tiene ninguna que sirva (el llamador cae al pool compartido).
  async function pedir(uid, messages, { json = false, max = 3000, rapido = false, vision = false } = {}) {
    const provs = provsDe(uid), lista = (vision ? ordenVision : ordenTexto)(provs);
    if (!lista.length) throw new Error('sin-claves');
    let last;
    for (const p of lista) { const c = claveDe(uid, p); if (!c) continue; try { return await callChat(p, c, messages, { json, max, rapido, vision }); } catch (e) { last = e; } }
    throw last || new Error('sin-claves');
  }

  // Voz → texto con Whisper de Groq usando la clave del docente.
  async function transcribir(uid, audioBuf, { mime = 'audio/webm', prompt = '', lang = 'es' } = {}) {
    const c = claveDe(uid, 'groq'); if (!c) throw new Error('sin-claves');
    const fd = new FormData();
    fd.append('file', new Blob([audioBuf], { type: mime }), 'audio.webm');
    fd.append('model', 'whisper-large-v3-turbo'); if (prompt) fd.append('prompt', String(prompt).slice(0, 880));
    fd.append('language', lang); fd.append('response_format', 'json'); fd.append('temperature', '0');
    const r = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', { method: 'POST', headers: { authorization: 'Bearer ' + c.key }, body: fd, signal: AbortSignal.timeout(60000) });
    const t = await r.text(); let j = {}; try { j = JSON.parse(t); } catch (e) {}
    if (!r.ok) throw Object.assign(new Error((j.error?.message || t || 'Error ' + r.status).slice(0, 160)), { status: r.status });
    return { text: String(j.text || '').trim(), provider: 'groq', model: 'whisper-large-v3-turbo' };
  }

  // Imagen con la clave del docente. Hoy: Cloudflare (Flux, gratis). Gemini por API es de pago, así que no se usa aquí.
  // Devuelve {img, provider, model} o null si el docente no tiene una clave que genere imágenes.
  async function imagen(uid, prompt, { w = 1024, h = 1024 } = {}) {
    const c = claveDe(uid, 'cloudflare'); if (!c || !c.cuenta) return null;
    const model = PROV.cloudflare.imagen;
    const r = await fetch(`https://api.cloudflare.com/client/v4/accounts/${c.cuenta}/ai/run/${model}`, {
      method: 'POST', signal: AbortSignal.timeout(90000),
      headers: { 'content-type': 'application/json', authorization: 'Bearer ' + c.key },
      body: JSON.stringify({ prompt: String(prompt || '').slice(0, 2000), width: Math.max(256, Math.min(1280, Math.round(+w || 1024))), height: Math.max(256, Math.min(1280, Math.round(+h || 1024))) }),
    });
    const t = await r.text(); let j = {}; try { j = JSON.parse(t); } catch (e) {}
    if (!r.ok || j.success === false) throw new Error((j.errors?.[0]?.message || t || 'Error ' + r.status).slice(0, 160));
    const b64 = j.result && (j.result.image || j.result.images?.[0]);
    if (!b64) throw new Error('sin-imagen');
    return { img: 'data:image/jpeg;base64,' + b64, provider: 'cloudflare', model };
  }
  const puedeImagen = uid => { try { return !!(provsDe(uid).includes('cloudflare')); } catch (e) { return false; } };

  // Validar una clave recién pegada (sin gastar tokens): lista sus modelos y confirma capacidades reales.
  async function probar(prov, key, cuenta) {
    const P = PROV[prov]; if (!P) throw 'Proveedor no válido';
    const c = { key, cuenta: cuenta || '' };
    if (prov === 'cloudflare') {
      if (!/^[a-f0-9]{32}$/i.test(cuenta || '')) throw 'Pega también tu Account ID de Cloudflare (32 caracteres).';
      const r = await fetch(`https://api.cloudflare.com/client/v4/accounts/${cuenta}/ai/models/search?per_page=1`, { headers: { authorization: 'Bearer ' + key }, signal: AbortSignal.timeout(15000) });
      if (!r.ok) throw 'La clave o el Account ID de Cloudflare no funcionan (' + r.status + ').';
      return { ok: 1, caps: P.caps };
    }
    const ids = await listar(prov, c).catch(e => { throw 'La clave de ' + P.nombre + ' no funciona (' + (e.status || 'error') + ').'; });
    if (!ids.length) throw 'La clave de ' + P.nombre + ' no tiene modelos disponibles.';
    const caps = [...P.caps];
    if (prov === 'gemini' && !ids.some(i => /image/i.test(i))) { /* imágenes necesitan facturación; igual dejamos la capacidad como potencial */ }
    return { ok: 1, caps, modelo: (prov === 'openrouter' ? P.choose(ids) : P.choose(ids)) || P.fallback };
  }

  // --- API (el docente administra sus claves; nunca se devuelve la clave en claro) ---
  const API = {};
  const NOM_CAP = { texto: 'Texto', vision: 'Visión (foto)', imagenes: 'Imágenes', voz: 'Voz (dictado)' };
  API['GET /api/ia/claves'] = async ({ u }) => {
    if (!esStaff(u)) throw 403;
    const conf = {}; for (const p of Object.keys(PROV)) { const r = q1('select creado, cuenta from ia_claves where usuario_id=? and proveedor=?', u.id, p); conf[p] = { puesta: !!(r || (p === 'gemini' && q1('select 1 from int_iakey where usuario_id=?', u.id))), desde: r?.creado || null, cuenta: r?.cuenta ? '•••' + String(r.cuenta).slice(-4) : '' }; }
    return { prov: Object.fromEntries(Object.entries(PROV).map(([k, v]) => [k, { nombre: v.nombre, url: v.url, caps: v.caps, cuenta: !!v.conCuenta }])), conf, cap: capacidades(u.id), nomCap: NOM_CAP };
  };
  API['POST /api/ia/clave'] = async ({ u, b }) => {
    if (!esStaff(u)) throw 403; const prov = String(b.proveedor || ''); if (!PROV[prov]) throw 'Proveedor no válido';
    const key = String(b.key || '').trim(); if (key.length < 12 || key.length > 300 || /\s/.test(key)) throw 'Pega una clave válida (sin espacios).';
    const cuenta = String(b.cuenta || '').trim().toLowerCase();
    const r = await probar(prov, key, cuenta); // valida antes de guardar
    guardar(u.id, prov, key, PROV[prov].conCuenta ? cuenta : null);
    return { ok: 1, proveedor: prov, caps: r.caps, cap: capacidades(u.id) };
  };
  API['POST /api/ia/clave-borrar'] = async ({ u, b }) => { if (!esStaff(u)) throw 403; const prov = String(b.proveedor || ''); if (!PROV[prov]) throw 'Proveedor no válido'; borrar(u.id, prov); return { ok: 1, cap: capacidades(u.id) }; };

  return { API, capacidades, provsDe, claveDe, pedir, transcribir, imagen, puedeImagen, PROV };
}
module.exports = { crear };
