// ShortForge: fábrica de videos verticales para varios canales (YouTube Shorts, TikTok y Reels).
// Abre http://localhost:3200 después de iniciar con start.bat.
const http = require('http'), fs = require('fs'), path = require('path');
// 🛡️ Blindaje anticaídas: un error suelto NO debe tumbar el servidor. ProfeTok (el aula) depende de que
// ShortForge siga vivo porque le da la IA; antes, un error no atrapado o el disco lleno mataban el proceso
// y se caía todo. Ahora se registra y la plataforma sigue en pie (y si es falta de disco, limpia a fondo).
process.on('uncaughtException', e => {
  console.error('[Blindaje] Error no atrapado (el servidor sigue vivo):', e?.stack || e?.message || e);
  if (/ENOSPC|no space left/i.test(String(e?.message || e))) { try { require('./lib/salud').limpiar({ forzar: true, critico: true }); } catch (_) {} }
});
process.on('unhandledRejection', e => console.error('[Blindaje] Promesa rechazada (ignorada):', e?.stack || e?.message || e));
const { E, setKeys, run, ff, uid, DATA, ROOT, parseJSON, secs } = require('./lib/util');
const { db, saveAll, channel, job } = require('./lib/store');
const ai = require('./lib/ai');
const cacheIA = require('./lib/cacheia');
const tts = require('./lib/tts');
const worker = require('./lib/worker');
const presets = require('./lib/presets');
const imagenes = require('./lib/imagenes');
const efectos = require('./lib/efectos');
const publish = require('./lib/publish');
const comments = require('./lib/comments');
const cerebro = require('./lib/cerebro');
const avisos = require('./lib/avisos');
const mando = require('./lib/mando');
const juego = require('./lib/juego');
const academiaAg = require('./lib/academia');
const difusion = require('./lib/difusion');
const desarmar = require('./lib/desarmar');
const salud = require('./lib/salud');
const actualizar = require('./lib/actualizar');
const freesound = require('./lib/freesound');
const { chatSystem } = require('./lib/prompts');

const PORT = E.PORT || 3200, PUB = path.join(ROOT, 'public');
const KEYS = ['GEMINI_API_KEY', 'GROQ_API_KEY', 'NVIDIA_API_KEY', 'ANTHROPIC_API_KEY', 'ELEVENLABS_API_KEY', 'PEXELS_API_KEY', 'PIXABAY_API_KEY', 'YOUTUBE_API_KEY', 'CF_ACCOUNT_ID', 'CF_API_TOKEN', 'FREESOUND_API_KEY', 'GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET', 'FB_APP_ID', 'FB_APP_SECRET', 'FB_CONFIG_ID', 'TELEGRAM_BOT_TOKEN', 'GITHUB_TOKEN', 'MISTRAL_API_KEY', 'OPENROUTER_API_KEY', 'CEREBRAS_API_KEY', 'MESHY_API_KEY', 'OMNIROUTE_API_KEY', 'HF_TOKEN'];
const MIME = { '.webm': 'audio/webm', '.html': 'text/html;charset=utf-8', '.js': 'text/javascript;charset=utf-8', '.css': 'text/css;charset=utf-8', '.mp4': 'video/mp4', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.ogg': 'audio/ogg', '.flac': 'audio/flac', '.m4a': 'audio/mp4', '.aiff': 'audio/aiff', '.png': 'image/png', '.jpg': 'image/jpeg', '.txt': 'text/plain;charset=utf-8', '.svg': 'image/svg+xml', '.zip': 'application/zip', '.xml': 'application/xml;charset=utf-8' };
const DEFAULT_TIMES = { youtube: '18:00', tiktok: '20:00', facebook: '13:00' };

async function body(q, limit = 1e6) {
  const parts = []; let n = 0;
  for await (const x of q) { n += x.length; if (n > limit) throw new Error('Archivo demasiado grande'); parts.push(x); }
  return Buffer.concat(parts);
}
const json = async q => JSON.parse((await body(q)).toString() || '{}');

let tools = null;
async function checkTools() {
  tools = {
    ffmpeg: await run('ffmpeg', ['-version']).then(() => true, () => false),
    edge: await tts.edgeAvailable(),
  };
  return tools;
}

function publicState() {
  return {
    settings: { ...db.settings, engines: ai.engines() },
    keys: Object.fromEntries(KEYS.map(k => [k, !!E[k]])),
    providers: Object.fromEntries(Object.entries(ai.PROVIDERS).map(([k, p]) => [k, { label: p.label, url: p.url, key: p.key }])),
    channels: db.channels,
    jobs: db.jobs.map(({ script, ...j }) => j),
    voices: tts.catalog(), voicePresets: require('./lib/voces').lista(),
    myVoices: db.voices, salud: salud.estado(), seoMasivo: require('./lib/seo').masivo, act: actualizar.estado(), cuotas: ai.estadoCuotas(), activos: ai.active(), lastBackup: db.settings.lastBackup || null,
    worker: worker.state,
    tools: tools && { ...tools, ...tts.local() },
    cf: imagenes.cupo(),
    efectos: efectos.list().length,
    freesound: { running: freesound.state.running, done: freesound.state.done, total: freesound.state.total, error: freesound.state.error },
    publish: publish.status(),
    inbox: worker.INBOX,
    userdata: require('./lib/util').USERDATA,
    usage: db.usage,
    presetsUsed: db.channels.length > 0,
  };
}

function saveChannel(o) {
  let ch = o.id && channel(o.id);
  if (!ch) { ch = { id: uid(), active: true, style: 'fotos', characters: [], times: { ...DEFAULT_TIMES }, created: new Date().toISOString() }; db.channels.push(ch); }
  for (const k of ['autoApprove', 'autoPublish', 'fbPageId', 'reeditMode', 'comments', 'commentsMax', 'manual', 'voicePreset', 'reparto', 'autoDub', 'autoClone', 'askClone', 'askVoices', 'frase', 'playlists', 'telegram', 'community', 'communityEvery', 'fbCommunity', 'reeditSubs', 'reeditReplaceSubs', 'reeditVary', 'reeditLook', 'reeditMusic', 'cutLong', 'length', 'fxDensity', 'mood', 'aiDisclosure', 'name', 'niche', 'style', 'images', 'look', 'voice', 'rate', 'pitch', 'color', 'tone', 'notes', 'active', 'priority', 'handles', 'times', 'perDay', 'characters', 'fbFirstComment', 'fbStory', 'fbShareTo', 'crossLinks', 'bloggerId', 'radarOn', 'radarAuto', 'motion', 'entretenimiento'])
    if (o[k] !== undefined) ch[k] = o[k];
  if (o.reparto !== undefined) ch.reparto = (Array.isArray(o.reparto) ? o.reparto : []).slice(0, 40).map(r => ({ id: String(r.id || uid()), nombre: String(r.nombre || 'Personaje').slice(0, 40), descripcion: String(r.descripcion || '').slice(0, 160), preset: String(r.voice || '').startsWith('clon:') ? '' : String(r.preset || 'hombre'), voice: String(r.voice || '') }));
  if (o.palabrasClave !== undefined) ch.palabrasClave = (Array.isArray(o.palabrasClave) ? o.palabrasClave : []).slice(0, 8).map(k => ({ palabra: String(k.palabra || '').trim().replace(/\s+/g, ' ').slice(0, 30), privado: String(k.privado || '').trim().slice(0, 900), publico: String(k.publico || '').trim().slice(0, 300), youtube: String(k.youtube || '').trim().slice(0, 300) })).filter(k => k.palabra.length >= 2 && k.privado);
  if (o.autoClone === true && o.autoCloneConsent === true) ch.autoCloneConsentAt = ch.autoCloneConsentAt || new Date().toISOString();
  if (o.autoClone === true && !ch.autoCloneConsentAt) throw new Error('Para clonar voces automáticamente confirma que las voces de los videos de este canal son tuyas, con permiso o sintéticas con licencia');
  if (o.autoClone === false) ch.autoCloneConsentAt = null;
  if (o.manual !== undefined) ch.manual = (Array.isArray(o.manual) ? o.manual : []).slice(0, 15).map(m => ({ t: String(m?.t ?? m).trim().slice(0, 200) })).filter(m => m.t);
  if (!String(ch.name || '').trim()) throw new Error('El canal necesita un nombre');
  for (const v of [ch.voice, ...(ch.characters || []).map(c => c.voice)])
    if (String(v || '').startsWith('clon:') && !db.voices.some(x => 'clon:' + x.id === v)) throw new Error('Esa voz clonada no existe o no tiene permiso');
  if (o.niche !== undefined) ch.topicBank = [];
  saveAll.channels();
  return ch;
}

// Sube un logo o un personaje: cualquier imagen se convierte a PNG (conserva transparencia).
async function upload(q, U) {
  const kind = U.searchParams.get('kind'), ch = channel(U.searchParams.get('channel'));
  if (!ch) throw new Error('Canal no encontrado');
  const buf = await body(q, kind === 'clip' ? 300e6 : 15e6), tmp = path.join(DATA, 'cache', 'up-' + uid());
  fs.writeFileSync(tmp, buf);
  try {
    if (kind === 'clip') { // 🎮 clip propio del canal (p. ej. una grabación de pantalla jugando en Yupitok)
      const dir = path.join(DATA, 'clips', ch.id), id = uid().toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 10) || Date.now().toString(36); fs.mkdirSync(dir, { recursive: true });
      const nombre = String(U.searchParams.get('nombre') || '').replace(/\.[a-z0-9]{2,4}$/i, '').replace(/[_-]+/g, ' ').trim().slice(0, 80) || 'clip';
      await ff(['-i', tmp, '-t', '90', '-an', '-vf', 'scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,fps=30', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '22', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', path.join(dir, id + '.mp4')]);
      await ff(['-ss', '1', '-i', path.join(dir, id + '.mp4'), '-frames:v', '1', '-vf', 'scale=270:480', '-q:v', '4', path.join(dir, id + '.jpg')]).catch(() => {});
      const dur = await secs(path.join(dir, id + '.mp4')).catch(() => 0);
      ch.clips = [...(ch.clips || []), { id, nombre, dur: Math.round(dur) }].slice(-200); saveAll.channels();
      return { ok: 1, clip: id };
    }
    if (kind === 'logo') {
      await ff(['-i', tmp, '-vf', 'scale=600:600:force_original_aspect_ratio=decrease', '-frames:v', '1', path.join(DATA, 'logos', ch.id + '.png')]);
      ch.logo = Date.now(); saveAll.channels();
      return { ok: 1 };
    }
    const c = (ch.characters || []).find(x => x.id === U.searchParams.get('char'));
    if (!c) throw new Error('Personaje no encontrado');
    const side = kind === 'open' ? 'open' : 'closed', name = `${ch.id}-${c.id}-${side}-${Date.now().toString(36)}.png`;
    await ff(['-i', tmp, '-vf', 'scale=900:1200:force_original_aspect_ratio=decrease', '-frames:v', '1', path.join(DATA, 'chars', name)]);
    c[side] = name; saveAll.channels();
    return { ok: 1 };
  } finally { fs.rmSync(tmp, { force: true }); }
}

// "Mis voces": solo se aceptan voces propias o con permiso escrito de la persona.
async function cloneVoice(q, U) {
  const name = String(U.searchParams.get('name') || '').trim().slice(0, 40);
  const owner = String(U.searchParams.get('owner') || '').trim().slice(0, 60);
  if (!name || !owner) throw new Error('Escribe el nombre de la voz y de quién es');
  if (U.searchParams.get('consent') !== '1') throw new Error('Debes confirmar que es tu voz o que tienes permiso de la persona');
  const buf = await body(q, 30e6), tmp = path.join(DATA, 'cache', 'rec-' + uid());
  fs.writeFileSync(tmp, buf);
  const id = uid(), out = path.join(DATA, 'voces', id + '.wav');
  try {
    const r = await tts.prepareSample(tmp, out);
    db.voices.push({ id, name, owner, gender: U.searchParams.get('gender') === 'F' ? 'F' : 'M', seconds: r.duration, consentAt: new Date().toISOString() });
    saveAll.voices();
    return { ok: 1, id, seconds: r.duration };
  } catch (e) { fs.rmSync(out, { force: true }); throw e; }
  finally { fs.rmSync(tmp, { force: true }); }
}

// 🔲 Valida las coberturas (tapar logos/marcas) que manda el panel: %x/y/w/h, tiempo, tipo e imagen.
function cobsOk(a) {
  return (Array.isArray(a) ? a : []).slice(0, 8).map(c => ({
    x: Math.max(0, Math.min(100, +c.x || 0)), y: Math.max(0, Math.min(100, +c.y || 0)),
    w: Math.max(1, Math.min(100, +c.w || 20)), h: Math.max(1, Math.min(100, +c.h || 10)),
    desde: Math.max(0, +c.desde || 0), hasta: +c.hasta > 0 ? +c.hasta : 0,
    tipo: ['blur', 'box', 'img'].includes(c.tipo) ? c.tipo : 'blur',
    color: /^#?[0-9a-fA-F]{6}$/.test(String(c.color || '')) ? String(c.color) : undefined,
    img: (typeof c.img === 'string' && /^data:image\/(png|jpe?g|webp);base64,/.test(c.img) && c.img.length < 4e6) ? c.img : undefined
  }));
}
async function jobAction(o) {
  const j = job(o.id);
  if (!j) throw new Error('Video no encontrado');
  if (o.action === 'seo') return require('./lib/seo').mejorar(j);
  if (o.action === 'publicar') { const ps = (Array.isArray(o.plats) ? o.plats : []).filter(p => ['youtube', 'facebook', 'tiktok'].includes(p)); if (!ps.length) throw new Error('Elige una red'); return publish.publicarYa(j, ps); }
  const flow = { approve: 'aprobado', scheduled: 'programado', published: 'publicado', review: 'revisar' };
  if (flow[o.action]) j.status = flow[o.action];
  else if (o.action === 'revoice') {
    const V = require('./lib/voces'), map = {};
    for (const [k, v] of Object.entries(o.voces || {})) if (V.byId(v) || (String(v).startsWith('clon:') && db.voices.some(x => 'clon:' + x.id === v))) map[String(k).slice(0, 40)] = v;
    if (!Object.keys(map).length) throw new Error('Elige al menos una voz');
    if (!j.result?.dir || j.status === 'produciendo') throw new Error('Este video todavía no está listo');
    Object.assign(j, { revoice: { map, prevDir: j.result.dir }, status: 'cola', log: [], error: null, notBefore: undefined });
    worker.loop();
  }
  else if (o.action === 'dubWith') { // darles voz a los personajes del video (o cambiar las voces que ya tenía)
    const V = require('./lib/voces'), map = {};
    for (const [k, v] of Object.entries(o.voces || {})) if (V.byId(v) || (String(v).startsWith('clon:') && db.voices.some(x => 'clon:' + x.id === v))) map[String(k).slice(0, 40)] = v;
    if (j.kind !== 'reedit' || !j.result?.personajes?.length) throw new Error('Este video no tiene personajes detectados');
    if (j.status === 'produciendo') throw new Error('Espera a que termine');
    Object.assign(j, { mode: 'doblaje', castFijo: j.result.personajes.map(p => ({ nombre: p.nombre, descripcion: p.descripcion })), revoice: { map, prevDir: j.result.dir }, dub: undefined, status: 'cola', log: [], error: null });
    worker.loop();
  }
  else if (o.action === 'refondo') { // quitar o cambiar el sonido de fondo (mismo video, mismas voces)
    const modo = ['original', 'quitar', 'cambiar', 'ajustar'].includes(o.modo) ? o.modo : 'original';
    let archivo = null;
    if (modo === 'cambiar') { archivo = Buffer.from(String(o.fondo || ''), 'base64url').toString(); if (!efectos.esFondo(archivo)) throw new Error('Elige un fondo de la lista'); }
    if (!j.result?.dir || j.status === 'produciendo') throw new Error('Este video todavía no está listo');
    if (j.kind === 'reedit' && modo !== 'original' && j.result.fondo === 'original' && !tts.local().demucs) throw new Error('Para quitar el fondo de tu audio original falta Demucs: ejecuta instalar_ia_local.bat otra vez');
    Object.assign(j, { fondo: { modo, archivo, vol: modo === 'ajustar' ? Math.max(0, Math.min(2, +o.vol || 1)) : Math.max(0.05, Math.min(0.7, +o.vol || 0.32)) }, coberturas: cobsOk(o.coberturas), revoice: { map: {}, prevDir: j.result.dir }, status: 'cola', log: [], error: null });
    worker.loop();
  }
  else if (o.action === 'elegido') { // elegiste las voces (y el fondo) antes de reeditar
    if (j.status !== 'elegir' || !j.pre) throw new Error('Este video no está esperando voces');
    const V = require('./lib/voces'), map = {};
    for (const [k, v] of Object.entries(o.voces || {})) if (V.byId(v) || (String(v).startsWith('clon:') && db.voices.some(x => 'clon:' + x.id === v))) map[String(k).slice(0, 40)] = v;
    if (!o.original) {
      if (!Object.keys(map).length) throw new Error('Elige una voz para al menos un personaje');
      if (j.kind === 'reedit') Object.assign(j, { mode: 'doblaje', castFijo: j.pre.personajes.map(p => ({ nombre: p.nombre, descripcion: p.descripcion })) });
      j.ovPre = map;
    }
    const f = o.fondo || {}, modo = ['original', 'quitar', 'cambiar', 'ajustar'].includes(f.modo) ? f.modo : 'original';
    if (modo !== 'original') {
      let archivo = null;
      if (modo === 'cambiar') { archivo = Buffer.from(String(f.id || ''), 'base64url').toString(); if (!efectos.esFondo(archivo)) throw new Error('Elige un fondo de la lista'); }
      if ((modo === 'quitar' || modo === 'ajustar') && o.original && j.pre.audio && !tts.local().demucs) throw new Error('Para quitar o ajustar el fondo de tu audio original falta Demucs: ejecuta instalar_ia_local.bat otra vez');
      j.fondo = { modo, archivo, vol: modo === 'ajustar' ? Math.max(0, Math.min(2, +f.vol || 1)) : Math.max(0.05, Math.min(0.7, +f.vol || 0.32)) };
    }
    Object.assign(j, { status: 'cola', error: null });
    worker.loop();
  }
  else if (o.action === 'saltarVoces') { if (j.status === 'elegir') { j.status = 'cola'; worker.loop(); } }
  else if (o.action === 'retryNow') { j.notBefore = undefined; worker.loop(); }
  else if (o.action === 'redo') {
    Object.assign(j, { status: 'cola', log: [], error: null, result: null, seo: null, issues: null, pub: undefined, review: undefined, notBefore: undefined, retries: 0 });
    if (o.newTopic) Object.assign(j, { topic: '', format: '', character: '' });
    // Reeditados: se vuelven a analizar (por si ahora hay Whisper o el análisis visual).
    if (j.kind === 'reedit') { delete j.visual; delete j.warning; if (j.transcript === null) delete j.transcript; }
    worker.loop();
  }
  else if (o.action === 'delete') {
    if (j.status === 'produciendo') throw new Error('Espera a que termine de producirse');
    if (j.result?.dir) fs.rmSync(path.join(DATA, 'videos', j.result.dir), { recursive: true, force: true });
    // Videos dibujados: borra también el audio subido (así "me equivoqué" lo quita de verdad y libera disco).
    if (j.kind === 'anim' && j.audio) try { fs.rmSync(path.join(DATA, 'virales', 'audios', j.audio), { force: true }); } catch (e) {}
    db.jobs.splice(db.jobs.indexOf(j), 1);
  } else if (o.action === 'date' || o.action === 'hora') {
    const ya = Object.entries(j.pub || {}).filter(([, p]) => p.ok).map(([k]) => k === 'youtube' ? 'YouTube' : 'Facebook');
    if (ya.length) throw new Error(`Ya se subió a ${ya.join(' y ')}: cambia la hora allí (YouTube Studio / Meta Business Suite)`);
    if (o.action === 'date') j.publishDate = o.date; else j.horaFija = /^\d\d:\d\d$/.test(o.hora || '') ? o.hora : undefined;
    const ch = db.channels.find(c => c.id === j.channelId);
    if (ch && j.result) j.horas = Object.fromEntries(['youtube', 'tiktok', 'facebook'].map(p => [p, publish.horaDe(j, ch, p)]));
  } else if (o.action === 'canal') {
    const ch = db.channels.find(c => c.id === o.channelId);
    if (!ch) throw new Error('Canal no encontrado');
    if (ch.id === j.channelId) return { ok: 1 };
    if (j.status === 'produciendo') throw new Error('Espera a que termine de producirse');
    const subido = Object.values(j.pub || {}).some(p => p.ok);
    if (!subido) { // aún no salió en ningún lado: se pasa al otro canal
      j.channelId = ch.id; j.pub = undefined; j.avisoTT = false;
      j.log.push(`Pasado al canal ${ch.name}.`);
      if (j.result) j.horas = Object.fromEntries(['youtube', 'tiktok', 'facebook'].map(p => [p, publish.horaDe(j, ch, p)]));
      saveAll.jobs(); return { ok: 1, movido: 1 };
    }
    // Ya se publicó en este canal: se hace una copia para el otro (con sus propios archivos).
    const c = JSON.parse(JSON.stringify(j));
    Object.assign(c, { id: require('./lib/util').uid(), channelId: ch.id, pub: undefined, avisoTT: false, tgPending: false, stats: undefined, status: j.result ? 'revisar' : 'cola', created: new Date().toISOString(), log: [`Copia del video publicado en ${db.channels.find(x => x.id === j.channelId)?.name || 'otro canal'}.`] });
    if (j.result?.dir) {
      const nd = j.result.dir + '-' + c.id;
      fs.cpSync(path.join(DATA, 'videos', j.result.dir), path.join(DATA, 'videos', nd), { recursive: true });
      c.result.dir = nd;
      c.horas = Object.fromEntries(['youtube', 'tiktok', 'facebook'].map(p => [p, publish.horaDe(c, ch, p)]));
    }
    db.jobs.push(c); saveAll.jobs(); return { ok: 1, copia: 1 };
  }
  else if (o.action === 'retryPublish') { for (const p of Object.keys(j.pub || {})) if (!j.pub[p].ok) delete j.pub[p]; if (j.status === 'publicado') j.status = 'aprobado'; publish.tick(); }
  saveAll.jobs();
  return { ok: 1 };
}

const STREAMED = Symbol('streamed');

async function api(u, q, U, r) {
  const P = q.method === 'POST';
  if (u === '/api/state') return publicState();
  // 🎭 Fake Live: leer/guardar el config.json del proyecto aparte, desde el panel de ShortForge
  if (u === '/api/fakelive/config') {
    const FL = path.join(ROOT, 'fake-live-tiktok', 'config.json');
    const lim = (s, n) => String(s == null ? '' : s).slice(0, n);
    if (P) {
      const o = await json(q);
      const cfg = {
        _nota: 'Fake Live TikTok · configuracion. Editala desde ShortForge (menu Fake Live) o a mano.',
        usuario_tiktok: lim(o.usuario_tiktok, 60),
        puerto_ws: Number(o.puerto_ws) || 8765,
        idle: lim(o.idle, 200) || 'clips/idle.mp4',
        regalos: {},
        meta: {
          objetivo: Math.max(1, Math.min(1e7, Number(o.meta && o.meta.objetivo) || 500)),
          titulo: lim(o.meta && o.meta.titulo, 60) || 'Meta del día',
          premio_texto: lim(o.meta && o.meta.premio_texto, 80),
          premio_clip: lim(o.meta && o.meta.premio_clip, 200)
        },
        voz: {
          activa: !!(o.voz && o.voz.activa),
          plantilla: lim(o.voz && o.voz.plantilla, 120) || '¡Gracias {nombre} por {regalo}!'
        }
      };
      for (const g of (Array.isArray(o.regalos) ? o.regalos : []).slice(0, 40)) {
        const nombre = lim(g && g.nombre, 40).trim();
        if (!nombre) continue;
        cfg.regalos[nombre] = { clip: lim(g.clip, 200), valor: Math.max(0, Math.min(1e6, Number(g.valor) || 0)), etiqueta: lim(g.etiqueta, 40) || nombre };
      }
      fs.writeFileSync(FL, JSON.stringify(cfg, null, 2));
      return { ok: 1 };
    }
    let cfg = {};
    try { cfg = JSON.parse(fs.readFileSync(FL, 'utf8')); } catch (e) {}
    const regalos = Object.keys(cfg.regalos || {}).map(k => ({ nombre: k, clip: (cfg.regalos[k] || {}).clip || '', valor: (cfg.regalos[k] || {}).valor || 0, etiqueta: (cfg.regalos[k] || {}).etiqueta || k }));
    return { usuario_tiktok: cfg.usuario_tiktok || '', idle: cfg.idle || 'clips/idle.mp4', meta: cfg.meta || {}, voz: cfg.voz || { activa: true, plantilla: '¡Gracias {nombre} por {regalo}!' }, regalos };
  }
  if (u === '/api/job') { const j = job(U.searchParams.get('id')); if (!j) throw new Error('No encontrado'); return j; }
  if (u === '/api/comments') return comments.list();
  if (u === '/api/bluesky' && P) {
    const o = await json(q), T = publish.tokens; T.bluesky = T.bluesky || {};
    if (!o.handle) delete T.bluesky[o.channelId];
    else {
      const h = String(o.handle).trim().replace(/^@/, ''), pass = String(o.pass || '').trim();
      // Se prueba antes de guardar (sesión oficial de Bluesky).
      const r = await fetch('https://bsky.social/xrpc/com.atproto.server.createSession', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ identifier: h, password: pass }) });
      if (!r.ok) throw new Error('Bluesky no aceptó ese usuario y contraseña de app. Usa una "contraseña de app" (Configuración → Privacidad y seguridad → Contraseñas de app).');
      T.bluesky[o.channelId] = { handle: h, pass };
    }
    publish.saveTokens(); return { ok: 1 };
  }
  if (u === '/api/red' && P) { // Mastodon y Discord: datos de conexión de cada canal (se prueban antes de guardar)
    const o = await json(q), T = publish.tokens, red = o.red;
    if (!['mastodon', 'discord'].includes(red)) throw new Error('Red no válida');
    T[red] = T[red] || {};
    if (o.borrar) delete T[red][o.channelId];
    else if (red === 'mastodon') {
      const server = /^https?:\/\//.test(o.server) ? String(o.server).trim().replace(/\/+$/, '') : 'https://' + String(o.server || '').trim().replace(/\/+$/, '');
      const r = await fetch(server + '/api/v1/accounts/verify_credentials', { headers: { authorization: 'Bearer ' + String(o.token || '').trim() } });
      if (!r.ok) throw new Error('Mastodon no aceptó ese servidor y token. En tu cuenta: Preferencias → Desarrollo → Nueva aplicación (permisos write:media y write:statuses) y copia "Tu token de acceso".');
      T.mastodon[o.channelId] = { server, token: String(o.token).trim() };
    } else {
      const url = String(o.url || '').trim();
      if (!/^https:\/\/(discord\.com|discordapp\.com)\/api\/webhooks\//.test(url)) throw new Error('Pega el webhook completo de Discord (empieza con https://discord.com/api/webhooks/)');
      const r = await fetch(url); if (!r.ok) throw new Error('Discord no reconoce ese webhook');
      T.discord[o.channelId] = { url };
    }
    publish.saveTokens(); return { ok: 1 };
  }
  if (u === '/api/instagram/check' && P) { const o = await json(q), ch = db.channels.find(c => c.id === o.channelId); if (!ch) throw new Error('Canal no encontrado'); const pg = publish.tokens.facebook?.pages?.find(p => p.id === ch.fbPageId); if (pg) delete pg.ig; await require('./lib/redes').igCuenta(ch); return { ok: 1, username: pg?.ig?.username }; }
  // Revisión de fotos de perfil de la página viral (la pide la propia página desde esta PC, con la clave local)
  if (u === '/api/moderar-imagen' && P) {
    const tok = require('crypto').createHash('sha256').update('sf-local:' + (E.VIRAL_PASSWORD || '')).digest('hex');
    if (!E.VIRAL_PASSWORD || q.headers['x-sf-token'] !== tok) throw new Error('No autorizado');
    const o = JSON.parse((await body(q, 1e6)).toString() || '{}'); if (!/^data:image\/(webp|jpeg|png);base64,/.test(o.img || '')) throw new Error('Imagen no válida');
    const r = await ai.ask([{ role: 'system', content: 'You moderate profile pictures for a family-friendly gaming website with a public chat. Reply ONLY with JSON {"ok": true|false, "motivo": "short reason in Spanish"}. Reject (ok=false) if the image contains: nudity or sexual content, underwear or swimwear focus, violence, blood, weapons pointed at camera, drugs, hate symbols, offensive gestures, text with insults, QR codes, phone numbers, emails, links or social media handles, or any visible personal document. Accept normal selfies, faces, pets, cartoons, landscapes, memes without offensive text, logos and game characters.' }, { role: 'user', content: [{ type: 'text', text: 'Moderate this profile picture.' }, { type: 'image_url', image_url: { url: o.img } }] }], { json: true, vision: true, max: 300 });
    const j = parseJSON(r.text) || {}; return { ok: j.ok === true ? true : j.ok === false ? false : null, motivo: String(j.motivo || '').slice(0, 120) };
  }
  // 🎓 IA para «Mi asistente» de ProfeTok (la pide ProfeTok desde esta misma PC, con su clave privada)
  if (u === '/api/libretin-ia' && P) {
    const ipq = String(q.socket.remoteAddress || ''); if (!/^(::1|127\.0\.0\.1|::ffff:127\.0\.0\.1)$/.test(ipq) || !E.LIBRETIN_IA_TOKEN || q.headers['x-sf-token'] !== E.LIBRETIN_IA_TOKEN) throw new Error('No autorizado');
    const o = JSON.parse((await body(q, 16e6)).toString() || '{}'); let fotos = 0;
    // texto, o texto + fotos (para corregir exámenes): solo imágenes JPG/PNG en base64, máximo 4
    const parte = x => x && x.type === 'image_url' && /^data:image\/(jpeg|png);base64,[A-Za-z0-9+/=]+$/.test(x.image_url?.url || '') && x.image_url.url.length < 4e6 && fotos++ < 4 ? { type: 'image_url', image_url: { url: x.image_url.url } } : x && x.type === 'text' ? { type: 'text', text: String(x.text || '').slice(0, 12000) } : null;
    const msgs = (Array.isArray(o.messages) ? o.messages : []).slice(-30).map(m => ({ role: ['system', 'user', 'assistant'].includes(m.role) ? m.role : 'user', content: Array.isArray(m.content) ? m.content.map(parte).filter(Boolean) : String(m.content || '').slice(0, 12000) }));
    if (!msgs.length) throw new Error('Sin mensaje');
    const soloTexto = fotos === 0;
    // 🎓 Libretín: para texto, poner Gemini primero (rápido y actual). Con rapido=true además "piensa poco"
    // (reasoning bajo) y corta a los 12 s: solo para el chat corto, nunca para láminas/exámenes largos.
    const tarea = typeof o.tarea === 'string' && o.tarea ? o.tarea.slice(0, 40) : (fotos > 0 ? 'libretin-vision' : 'libretin-texto'); // 💰 etiqueta de módulo para el monitor de consumo
    // 💾 Caché con aislamiento: si esta misma petición genérica ya se generó, la devolvemos sin gastar IA.
    const usarCache = cacheIA.cacheable(tarea, msgs, fotos > 0), ck = usarCache ? cacheIA.clave(tarea, msgs, !!o.json) : '';
    if (usarCache) { const hit = cacheIA.get(ck); if (hit != null) return { text: hit, cacheado: true }; }
    const r = await ai.ask(msgs, { max: Math.min(+o.max || 3500, 8000), json: !!o.json, vision: fotos > 0, preferir: soloTexto && (o.rapido || o.prefiere) ? 'gemini' : null, rapido: soloTexto && !!o.rapido, tarea });
    if (usarCache && r.text) cacheIA.set(ck, r.text);
    return { text: r.text || '' };
  }
  // 🎙️ Voz → texto para Libretín (dictado de ProfeTok): Whisper de Groq, gratis y muy bueno en español.
  if (u === '/api/libretin-stt' && P) {
    const ipq = String(q.socket.remoteAddress || ''); if (!/^(::1|127\.0\.0\.1|::ffff:127\.0\.0\.1)$/.test(ipq) || !E.LIBRETIN_IA_TOKEN || q.headers['x-sf-token'] !== E.LIBRETIN_IA_TOKEN) throw new Error('No autorizado');
    const o = JSON.parse((await body(q, 20e6)).toString() || '{}');
    const m = /^data:(audio\/[\w.+-]+);base64,([A-Za-z0-9+/=]+)$/.exec(o.audio || ''); if (!m) throw new Error('Audio no válido');
    const buf = Buffer.from(m[2], 'base64'); if (!buf.length || buf.length > 15e6) throw new Error('Audio vacío o muy grande');
    const r = await ai.transcribir(buf, { mime: m[1], prompt: String(o.prompt || '').slice(0, 880), lang: /^[a-z]{2}$/.test(o.lang || '') ? o.lang : 'es' });
    return { text: r.text || '', modelo: r.model };
  }
  // 🗣️ Voz natural para Libretín (la pide ProfeTok): texto → mp3 con voz neuronal multilingüe (Ava/Andrew), humana y clara, nada de voz robot.
  if (u === '/api/libretin-voz' && P) {
    const ipq = String(q.socket.remoteAddress || ''); if (!/^(::1|127\.0\.0\.1|::ffff:127\.0\.0\.1)$/.test(ipq) || !E.LIBRETIN_IA_TOKEN || q.headers['x-sf-token'] !== E.LIBRETIN_IA_TOKEN) throw new Error('No autorizado');
    const o = await json(q);
    const texto = String(o.text || o.texto || '').replace(/\s+/g, ' ').slice(0, 800).trim();
    if (!texto) throw new Error('Sin texto');
    // Voz natural de Libretín: Ava (F) / Andrew (M), multilingües, suenan humanas. Normalizamos siglas para que las pronuncie bien en español (no deletrea "TIC" en inglés).
    const voz = o.voz === 'M' ? 'en-US-AndrewMultilingualNeural' : 'en-US-AvaMultilingualNeural';
    const textoVoz = texto.replace(/\bT\.?\s?I\.?\s?C\.?s?\b/g, 'tic').replace(/\bPROFETOK\b/gi, 'ProfeTok');
    const url = await tts.preview({ voice: voz, rate: 0, pitch: 0 }, textoVoz); // '/files/cache/voz-xxx.mp3'
    const f = path.join(DATA, url.replace(/^\/files\//, ''));
    if (!fs.existsSync(f)) throw new Error('No se generó la voz');
    return { audio: 'data:audio/mpeg;base64,' + fs.readFileSync(f).toString('base64') };
  }
  // Traducciones para la página viral (la pide la propia página desde esta PC, con la clave local)
  if (u === '/api/traducir' && P) {
    const tok = require('crypto').createHash('sha256').update('sf-local:' + (E.VIRAL_PASSWORD || '')).digest('hex');
    if (!E.VIRAL_PASSWORD || q.headers['x-sf-token'] !== tok) throw new Error('No autorizado');
    const o = await json(q), NOMBRES = { es: 'Latin American Spanish (the source text may be in English: translate it naturally, keep game names)', en: 'English', pt: 'Brazilian Portuguese', fr: 'French', it: 'Italian', de: 'German', ru: 'Russian', ja: 'Japanese', ko: 'Korean', zh: 'Simplified Chinese', id: 'Indonesian', tr: 'Turkish' };
    const idioma = NOMBRES[o.lang]; if (!idioma) throw new Error('Idioma no soportado');
    const textos = (Array.isArray(o.textos) ? o.textos : []).slice(0, 40).map(x => String(x).slice(0, 400)); if (!textos.length) return { t: [] };
    const r = await ai.ask([{ role: 'system', content: `You translate the interface and game texts of a Spanish (Latin American) website with free games, quizzes and Bible games into ${idioma}. Rules: return ONLY JSON like {"t":["…"]} with exactly ${textos.length} items in the same order. Keep emojis, numbers, placeholders like {0}, HTML tags, punctuation style and line breaks. Do not translate brand names (GLORY BROWN, ShortForge, Yape, Plin, WhatsApp, Facebook, TikTok) nor names or nicknames of people and players (for example \"Bot Toro\", \"Jose\", \"Guardián de Alba\" stays as a proper name). Keep translations short and natural for a game interface. Bible verses: use the wording of a well-known public-domain or common Bible translation in ${idioma}. If a text is already in ${idioma} or has no translatable words, return it unchanged.` }, { role: 'user', content: JSON.stringify(textos) }], { json: true, max: 6000 });
    const j = parseJSON(r.text) || {}, t = Array.isArray(j.t) ? j.t : Array.isArray(j) ? j : [];
    if (t.length !== textos.length) throw new Error('La IA no devolvió todas las traducciones');
    return { t: t.map((x, i) => String(x ?? textos[i]).slice(0, 800)) };
  }
  if (u.startsWith('/api/centroia')) { // 🧠 Centro de IA: motores, estado, cola de videos e historial
    const CI = require('./lib/centroia');
    if (u === '/api/centroia') return CI.estado();
    if (u === '/api/centroia/motor' && P) return CI.configurar(JSON.parse((await body(q, 2e6)).toString() || '{}'));
    if (u === '/api/centroia/probar' && P) { const o = await json(q); if (o.id === '*') { await Promise.all(Object.keys(CI.MOTORES).map(id => CI.probar(id))); return CI.estado(); } await CI.probar(o.id); return CI.estado(); }
    if (u === '/api/centroia/tarea' && P) return CI.crearTarea(JSON.parse((await body(q, 12e6)).toString() || '{}'));
    if (u === '/api/centroia/mejorar' && P) { const o = await json(q); const t = String(o.texto || '').slice(0, 1500); if (t.length < 3) throw new Error('Escribe la idea');
      const r = await ai.ask([{ role: 'system', content: 'You write prompts for open-source AI video models (LTX-Video, Wan 2.2). Rewrite the user idea (any language) as ONE vivid English prompt of 40-70 words: subject, action and motion, camera movement, lighting, style. Family-friendly. No lists, no quotes, reply with the prompt only.' }, { role: 'user', content: t }], { max: 600, rapido: true });
      return { texto: String(r.text || '').trim().replace(/^["']|["']$/g, '') }; }
    if (u === '/api/centroia/accion' && P) { const o = await json(q); return CI.accion(o.id, o.a); }
    if (u === '/api/centroia/archivo' || u === '/api/centroia/imagen') { const f = u.endsWith('imagen') ? CI.imagenDe(U.searchParams.get('id')) : CI.archivo(U.searchParams.get('id')); if (f && serveFile(r, f, path.dirname(f))) return STREAMED; return null; }
    return null;
  }
  if (u.startsWith('/api/libretin')) { // 🎓 ProfeTok (sistema para docentes y familias; su personaje es Libretín)
    const L = require('./lib/libretin'), o = P ? await json(q) : {};
    if (u === '/api/libretin/encender' && P) { L.encender(o); return L.estado(); }
    if (u === '/api/libretin/apagar' && P) { L.apagar(); return L.estado(); }
    if (u === '/api/libretin/prueba' && P) { await L.enlacePrueba(!!o.on); await new Promise(r => setTimeout(r, o.on ? 6000 : 0)); return L.estado(); }
    return L.estado();
  }
  if (/^\/api\/viral(\/|$)/.test(u)) { // ⚠ solo /api/viral y /api/viral/… ; NO /api/virales/… (ese es el Almacén de Virales, más abajo)
    const V = require('./lib/viral'), o = P ? (u === '/api/viral/apoyo' ? JSON.parse((await body(q, 8e6)).toString() || '{}') : await json(q)) : {};
    if (u === '/api/viral') return V.estado();
    if (u === '/api/viral/encender' && P) { await V.encender(); return V.estado(); }
    if (u === '/api/viral/apagar' && P) { V.apagar(); return V.estado(); }
    if (u === '/api/viral/config' && P) { V.configurar(o); return V.estado(); }
    if (u === '/api/viral/voces-glory' && P) { V.vocesGlory(); return V.estado(); }
    if (u === '/api/viral/voces-todas' && P) { V.vocesTodas(); return V.estado(); }
    // 🎬 Videos de Yupitok: un canal propio de la página (aparte de tus otros canales) que el agente crea y publica solo
    if (u === '/api/viral/yupitok' && P) {
      let ch = db.channels.find(c => c.yupitok) || db.channels.find(c => /^yupitok$/i.test(String(c.name || '').trim()));
      const NICHO = 'Yupitok (yupitok.com): plataforma peruana de juegos gratis sin instalar. Videos de trucos y retos de sus juegos (GLORY BROWN, Huerto Defensor, Joyas, 2048, Gusanito), tops de juegos gratis, el reto del día, el torneo de la semana, el Yupi Pass y la mascota Yupi.';
      const NOTAS = 'Tono divertido, rápido y emocionante, para jóvenes y familias. Gancho fuerte en el primer segundo. Muestra siempre que es GRATIS y sin descargar. Nunca uses personajes, logos ni nombres de franquicias famosas (Disney, Nintendo, Pokémon, Roblox, Free Fire, etc.). No prometas premios en dinero: las monedas y Yupicoins son del juego.';
      if (!ch) { ch = saveChannel({ name: 'Yupitok', niche: NICHO, notes: NOTAS, tone: 'divertido y emocionante', frase: '¡Juega gratis en yupitok.com! 🎮', style: 'fotos', perDay: 1, active: true, autoApprove: false, autoPublish: { youtube: false, facebook: false }, times: { youtube: '19:00', tiktok: '19:30', facebook: '20:00' } }); ch.yupitok = true; }
      ch.yupitok = true;
      if (o.perDay !== undefined) ch.perDay = Math.max(1, Math.min(3, +o.perDay || 1));
      if (o.autoApprove !== undefined) ch.autoApprove = !!o.autoApprove;
      if (o.yt !== undefined || o.fb !== undefined) ch.autoPublish = { ...(ch.autoPublish || {}), ...(o.yt !== undefined ? { youtube: !!o.yt } : {}), ...(o.fb !== undefined ? { facebook: !!o.fb } : {}) };
      if (o.fbPageId !== undefined) ch.fbPageId = String(o.fbPageId || '');
      if (o.active !== undefined) ch.active = !!o.active;
      saveAll.channels(); return { ok: 1, id: ch.id };
    }
    if (u === '/api/viral/voces-idiomas' && P) { V.vocesIdiomas(o.langs); return V.estado(); }
    if (u === '/api/viral/escenas' && P) { V.escenasIA(); return V.estado(); }
    if (u === '/api/viral/nueva-clave' && P) { V.nuevaClave(); return V.estado(); }
    if (u === '/api/viral/arte-glory' && P) { V.arteGlory(); return V.estado(); }
    if (u === '/api/viral/huerto-medios' && P) { V.huertoMedios(); return V.estado(); }
    if (u === '/api/viral/yupicards-arte' && P) { V.yupicardsArte(); return V.estado(); }
    if (u === '/api/viral/apoyo') { if (P) await V.admin('ajustes', { apoyo: { on: !!o.on, mensaje: String(o.mensaje || ''), metodos: Array.isArray(o.metodos) ? o.metodos : [] } }); const a = await V.admin('ajustes'); return { ...(a.apoyo || {}), redes: a.redesCripto || [] }; }
    if (u === '/api/viral/ajustes' && P) { V.ajustes(o); if (o.destacado) V.destacar().catch(() => {}); return V.estado(); }
  }
  if (u === '/api/radar' && P) { const o = await json(q), ch = db.channels.find(c => c.id === o.channelId); if (!ch) throw new Error('Canal no encontrado'); return require('./lib/radar').escanear(ch); }
  if (u === '/api/kit' && P) { const o = await json(q), j = job(o.id); if (!j) throw new Error('Video no encontrado'); return require('./lib/crecer').kitGrupos(j); }
  if (u === '/api/seo/todos' && P) return require('./lib/seo').mejorarTodos();
  if (u === '/api/salud') return salud.estado();
  if (u === '/api/actualizar') return actualizar.estado();
  if (u === '/api/fondos') return { items: efectos.fondos().map(({ file, ...x }) => ({ ...x, id: Buffer.from(file).toString('base64url') })), demucs: !!tts.local().demucs };
  if (u === '/api/desarmados') return { items: desarmar.list() };
  if (u === '/api/cuotas') return { agotados: ai.estadoCuotas(), uso: db.usage };
  if (u === '/api/brain') return { canales: cerebro.resumen(), state: cerebro.state, telegram: { bot: !!E.TELEGRAM_BOT_TOKEN, chat: !!E.TELEGRAM_CHAT_ID }, lastBackup: db.settings.lastBackup || null };
  // Miniaturas de los archivos del asistente (se piden con <img>).
  if (u === '/api/chat/adjunto' && !P) { const f = require('./lib/adjuntos').imagen(U.searchParams.get('id')); if (!f) throw new Error('No encontrado'); r.writeHead(200, { 'content-type': 'image/jpeg', 'cache-control': 'max-age=86400' }); r.end(fs.readFileSync(f)); return STREAMED; }
  if (u === '/api/mando') return await mando.estado();
  if (u === '/api/mando/juego') return await juego.estado();
  if (u === '/api/mando/academia') return await academiaAg.estado();
  if (u === '/api/crm' && !P) return require('./lib/agencia').listar();
  if (u === '/api/crm' && P) return require('./lib/agencia').accion(await json(q));
  if (u === '/api/webs/foto' && P) return require('./lib/webs').subirFoto(String(U.searchParams.get('id') || ''), await body(q, 25e6), U.searchParams.get('nombre'), U.searchParams.get('cat'));
  if (u === '/api/webs' && !P) return require('./lib/webs').listar(U.searchParams.get('tipo'));
  if (u === '/api/webs' && P) return require('./lib/webs').accion(await json(q));
  if (u === '/api/omniroute' && !P) return require('./lib/omniroute').estado();
  if (u === '/api/omniroute' && P) return require('./lib/omniroute').ajustar(await json(q));
  if (u === '/api/mando/difusion' && !P) return difusion.estado();
  if (u === '/api/mando/juego/archivo' && !P) { const t = U.searchParams.get('t') === 'png' ? '.png' : '.glb', f = juego.archivo(U.searchParams.get('id') || '', t); if (!f) throw new Error('No encontrado'); r.writeHead(200, { 'content-type': t === '.png' ? 'image/png' : 'model/gltf-binary', 'cache-control': 'max-age=86400' }); r.end(fs.readFileSync(f)); return STREAMED; }
  if (!P) return null;
  if (!q.headers['x-sf']) throw Object.assign(new Error('Prohibido'), { code: 403 });

  if (u === '/api/keys') {
    const o = await json(q), ok = {};
    for (const k of KEYS) if (o[k] !== undefined) {
      const v = String(o[k]).trim();
      // Puede traer VARIAS claves separadas por comas (rotación automática, p. ej. Gemini): se valida cada una y se guardan limpias.
      const partes = v ? v.split(',').map(s => s.trim()).filter(Boolean) : [];
      for (const p of partes) {
        if (!(/^[A-Za-z0-9_\-.:]{16,}$/.test(p) || (/_ID$/.test(k) && /^\d{6,}$/.test(p)))) throw new Error('La clave ' + k + ' no parece válida (revisa «' + p.slice(0, 6) + '…»). Cópiala completa, sin espacios.');
        if (k === 'GEMINI_API_KEY' && !/^AIza/.test(p)) throw new Error('Una clave de Gemini debe empezar con «AIzaSy» (la tuya empieza con «' + p.slice(0, 4) + '…»). En aistudio.google.com/apikey cópiala con el iconito de copiar 📋 de cada fila, no del nombre del proyecto.');
      }
      ok[k] = partes.join(',');
    }
    setKeys(ok);
    for (const [k, v] of Object.entries(ok)) if (v) require('./lib/salud').claveGuardada(k); // para avisar antes de que venzan
    if (Object.values(ok).some(Boolean)) ai.revisar().catch(() => {}); // vuelve a revisar los motores con la clave nueva
    return { ok: 1 };
  }
  if (u === '/api/settings') {
    const o = await json(q);
    if (o.videosPerDay !== undefined) db.settings.videosPerDay = Math.max(0, Math.min(30, Math.round(+o.videosPerDay || 0)));
    if (o.nightly) db.settings.nightly = { enabled: !!o.nightly.enabled, time: /^\d\d:\d\d$/.test(o.nightly.time) ? o.nightly.time : '02:00' };
    if (Array.isArray(o.engines)) db.settings.engines = o.engines.filter(e => ai.PROVIDERS[e]);
    if (o.models) db.settings.models = o.models;
    if (o.factCheck !== undefined) db.settings.factCheck = !!o.factCheck;
    if (o.autoActualizar !== undefined) db.settings.autoActualizar = !!o.autoActualizar;
    if (o.karaoke !== undefined) db.settings.karaoke = !!o.karaoke;
    if (['tiny', 'base', 'small'].includes(o.whisperModel)) db.settings.whisperModel = o.whisperModel;
    if (o.continuous !== undefined) db.settings.continuous = !!o.continuous;
    if (o.bufferDays !== undefined) db.settings.bufferDays = Math.max(0, Math.min(7, +o.bufferDays || 0));
    if (o.ytDailyMax !== undefined) db.settings.ytDailyMax = Math.max(1, Math.min(50, +o.ytDailyMax || 6));
    if (o.review !== undefined) db.settings.review = !!o.review;
    if (['max', 'mixto', 'off'].includes(o.motion)) db.settings.motion = o.motion;
    for (const k of ['critic', 'checkImages', 'telegram', 'naturalVoice', 'reserveGemini', 'autoClean', 'autoVolume', 'agenda', 'waitAiImages', 'seoPro', 'cloneSlow', 'guionPro', 'subsAnimados']) if (o[k] !== undefined) db.settings[k] = !!o[k];
    if (o.minNota !== undefined) db.settings.minNota = Math.max(1, Math.min(10, +o.minNota || 6));
    saveAll.settings();
    return { ok: 1 };
  }
  if (u === '/api/engine/test') { const o = await json(q); return ai.test(o.provider); }
  if (u === '/api/engine/models') { const o = await json(q); return { models: await ai.listModels(o.provider), auto: await ai.modelFor(o.provider) }; }
  if (u === '/api/channel') return saveChannel(await json(q));
  if (u === '/api/channel/clip/delete') { const o = await json(q), ch = channel(o.channel); if (!ch) throw new Error('Canal no encontrado'); ch.clips = (ch.clips || []).filter(c => c.id !== o.id); for (const e of ['.mp4', '.jpg']) fs.rmSync(path.join(DATA, 'clips', ch.id, String(o.id).replace(/[^a-z0-9]/g, '') + e), { force: true }); saveAll.channels(); return { ok: 1 }; }
  if (u === '/api/channel/delete') { const o = await json(q); db.channels = db.channels.filter(c => c.id !== o.id); saveAll.channels(); return { ok: 1 }; }
  if (u === '/api/channel/presets') {
    const have = new Set(db.channels.map(c => c.name));
    let n = 0;
    for (const p of presets) if (!have.has(p.name)) { saveChannel({ ...p, style: p.style || 'fotos', active: !!p.active }); n++; }
    return { ok: 1, n };
  }
  if (u === '/api/upload') return upload(q, U);
  if (u === '/api/voice/preview') {
    const o = await json(q), V = require('./lib/voces');
    const v = o.preset && V.byId(o.preset) ? V.aplicar({ voice: o.voice || '', rate: +o.rate || 0, pitch: +o.pitch || 0 }, o.preset, tts.catalog(), o.who || '') : { voice: o.voice, rate: o.rate, pitch: o.pitch };
    return { url: await tts.preview(v, o.text) };
  }
  if (u === '/api/jobs') {
    const o = await json(q), ch = channel(o.channelId);
    if (!ch) throw new Error('Elige un canal');
    const topics = String(o.topics || '').split('\n').map(s => s.trim()).filter(Boolean);
    const n = topics.length || Math.max(1, Math.min(10, +o.count || 1));
    for (let i = 0; i < n; i++) worker.newJob(ch, { topic: topics[i] || '', publishDate: o.publishDate });
    worker.loop();
    return { ok: 1, n };
  }
  if (u === '/api/job/action') return jobAction(await json(q));
  if (u === '/api/jobs/vaciar') { // 🗑️ Vaciar la cola: borra de golpe los videos que NO están publicados (conserva los publicados y los que se están produciendo). Libera disco.
    const o = await json(q), soloCanal = o.channelId || null;
    const publicado = j => j.pub && Object.values(j.pub).some(p => p && p.ok);
    let n = 0;
    for (const j of db.jobs.slice()) {
      if (j.status === 'produciendo' || publicado(j)) continue;
      if (soloCanal && j.channelId !== soloCanal) continue;
      if (j.result?.dir) try { fs.rmSync(path.join(DATA, 'videos', j.result.dir), { recursive: true, force: true }); } catch (e) {}
      if (j.kind === 'anim' && j.audio) try { fs.rmSync(path.join(DATA, 'virales', 'audios', j.audio), { force: true }); } catch (e) {}
      db.jobs.splice(db.jobs.indexOf(j), 1); n++;
    }
    saveAll.jobs();
    return { ok: 1, borrados: n, quedan: db.jobs.length };
  }
  // 🧭 Centro de Mando (4 agentes, bandeja de links de YouTube, ingresos y reporte diario)
  if (u === '/api/mando/reporte' && P) return await mando.reporte(true);
  // 🎮 Agente del Juego
  if (u === '/api/mando/juego/crear' && P) { const o = JSON.parse((await body(q, 16e6)).toString() || '{}'); await juego.crear(o); return await juego.estado(); }
  if (u === '/api/mando/juego/modelo' && P) { await juego.accion(await json(q)); return await juego.estado(); }
  if (u === '/api/mando/juego/salud' && P) { await juego.salud(); return await juego.estado(); }
  if (u === '/api/mando/juego/ideas' && P) { await juego.ideas(); return await juego.estado(); }
  if (u === '/api/mando/academia/crear' && P) { await academiaAg.crear(await json(q)); return await academiaAg.estado(); }
  if (u === '/api/mando/difusion' && P) { const o = await json(q), r = await difusion.accion(o); return { ...difusion.estado(), resultado: r }; }
  if (u === '/api/mando/academia/crecer' && P) { academiaAg.crecerHoy().catch(e => console.log('[Academy] ' + e.message)); return await academiaAg.estado(); }
  if (u === '/api/mando/academia/narrar' && P) { await academiaAg.narrar((await json(q)).slug); return await academiaAg.estado(); }
  if (u === '/api/mando/academia/accion' && P) { await academiaAg.accion(await json(q)); return await academiaAg.estado(); }
  if (u === '/api/mando/academia/ajustes' && P) { academiaAg.ajustes(await json(q)); return await academiaAg.estado(); }
  if (u === '/api/mando/juego/preguntas' && P) { const o = await json(q); if (o.accion) await juego.accionPreguntas(o); else await juego.crearPreguntas(o.materia); return await juego.estado(); }
  if (u === '/api/mando/link' && P) { const o = await json(q); mando.nuevoLink(o); return await mando.estado(); }
  if (u === '/api/mando/link/accion' && P) { await mando.accionLink(await json(q)); return await mando.estado(); }
  if (u === '/api/mando/dev' && P) { await mando.devEstado(await json(q)); return await mando.estado(); }
  if (u === '/api/mando/grupo' && P) { const o = await json(q); if (o.accion) mando.grupoAccion(o); else mando.grupoNuevo(o); return await mando.estado(); }
  if (u === '/api/mando/mision' && P) { const o = await json(q); mando.misionHecha(String(o.id || ''), !!o.hecha); return await mando.estado(); }
  if (u === '/api/mando/embajador' && P) { mando.ajustesEmbajador(await json(q)); return await mando.estado(); }
  if (u === '/api/mando/fb' && P) { await mando.publicarFB(); return await mando.estado(); }
  if (u === '/api/mando/short' && P) { await mando.shortYupitok(); return await mando.estado(); }
  if (u === '/api/mando/campana' && P) { const o = await json(q); if (o.borrar) mando.borrarCampana(o.borrar); else if (o.gastoDe) mando.gastoCampana(o.gastoDe, o.gasto); else mando.nuevaCampana(o); return await mando.estado(); }
  if (u === '/api/mando/guia' && P) { const o = await json(q); if (o.accion) { const r = await mando.accionGuia(o); return { ...(await mando.estado()), url: r.url }; } mando.nuevaGuia(o); return await mando.estado(); }
  if (u === '/api/mando/flow' && P) { const o = await json(q); if (o.auto !== undefined) { db.settings.flowAuto = !!o.auto; saveAll.settings(); } else await mando.flowGuion(o.tema); return await mando.estado(); }
  if (u === '/api/mando/ingreso' && P) { const o = await json(q); if (o.borrar) mando.borrarIngreso(o.borrar); else mando.ingreso(o); return await mando.estado(); }
  if (u === '/api/inspire') {
    const o = await json(q), ch = channel(o.channelId);
    if (!ch) throw new Error('Elige un canal');
    if (String(o.transcript || '').trim().length < 80) throw new Error('Pega la transcripción completa del video viral');
    worker.newJob(ch, { publishDate: o.publishDate, inspiration: { transcript: String(o.transcript).slice(0, 10000), notes: String(o.notes || '').slice(0, 1000) } });
    worker.loop();
    return { ok: 1 };
  }
  if (u === '/api/voices/clone') return cloneVoice(q, U);
  if (u === '/api/voices/fromvideo/frases') { const o = await json(q); return { frases: await require('./lib/clonar').frases(o.jobId) }; }
  if (u === '/api/voices/fromvideo/clip') { const o = await json(q); return { url: await require('./lib/clonar').clip(o.jobId, o.i) }; }
  if (u === '/api/voices/buscar') { const o = await json(q); return require('./lib/clonar').buscar(o.jobId); }
  if (u === '/api/voices/propuesta') { const o = await json(q); return require('./lib/clonar').responder(o); }
  if (u === '/api/voices/propuesta/muestra') { const o = await json(q); return { url: await require('./lib/clonar').muestra(o.jobId, o.gid) }; }
  if (u === '/api/voices/fromvideo/save') { const o = await json(q); return require('./lib/clonar').guardar(o); }
  if (u === '/api/reedit/upload') {
    const ch = channel(U.searchParams.get('channel'));
    if (!ch) throw new Error('Elige un canal');
    const name = String(U.searchParams.get('name') || 'video.mp4');
    if (!/\.(mp4|mov|mkv|webm|m4v)$/i.test(name)) throw new Error('Formato no soportado (usa mp4, mov, mkv o webm)');
    const tmp = path.join(DATA, 'cache', 'up-' + uid() + path.extname(name).toLowerCase());
    const w = fs.createWriteStream(tmp); let n = 0;
    for await (const x of q) { n += x.length; if (n > 2e9) { w.destroy(); fs.rmSync(tmp, { force: true }); throw new Error('Video demasiado grande'); } w.write(x); }
    await new Promise(r => w.end(r));
    // 🎞️ Varios clips que se unen en un solo video: se guardan juntos y, al llegar el último, se unen y entran a Reeditar.
    const grupo = U.searchParams.get('grupo') || '', parte = +U.searchParams.get('parte'), total = +U.searchParams.get('total');
    if (grupo) {
      if (!/^[a-z0-9]{6,24}$/.test(grupo) || !(total >= 2 && total <= 12) || !(parte >= 0 && parte < total)) { fs.rmSync(tmp, { force: true }); throw new Error('Grupo de clips no válido'); }
      const gdir = path.join(DATA, 'cache', 'grupo-' + grupo); fs.mkdirSync(gdir, { recursive: true });
      fs.renameSync(tmp, path.join(gdir, String(parte).padStart(2, '0') + path.extname(name).toLowerCase()));
      const partes = fs.readdirSync(gdir).filter(f => /^\d\d\./.test(f)).sort();
      if (partes.length < total) return { ok: 1, esperando: total - partes.length };
      const out = path.join(DATA, 'cache', 'montaje-' + grupo + '.mp4'), modo = U.searchParams.get('mode') || 'nueva_voz';
      require('./lib/unir').unirClips(partes.map(f => path.join(gdir, f)), out)
        .then(r => { worker.addOwnVideo(ch, out, { name: (U.searchParams.get('titulo') || `Montaje de ${r.clips} clips`).slice(0, 80) + '.mp4', mode: modo }); require('./lib/avisos').avisar?.(`🎞️ Uní ${r.clips} clips en un video de ${Math.round(r.duracion)} s. Ya está en Reeditar.`); })
        .catch(e => { console.log('[Unir clips] ' + e.message); try { require('./lib/avisos').avisar?.('⚠️ No pude unir los clips: ' + e.message); } catch (x) {} })
        .finally(() => fs.rmSync(gdir, { recursive: true, force: true }));
      return { ok: 1, uniendo: total };
    }
    const j = worker.addOwnVideo(ch, tmp, { name, mode: U.searchParams.get('mode') || undefined });
    return { ok: 1, id: j.id, publishDate: j.publishDate };
  }
  if (u === '/api/actualizar/buscar') return actualizar.buscar();
  if (u === '/api/actualizar/instalar') return actualizar.instalar();
  if (u === '/api/reporte') return salud.reporte();
  if (u === '/api/limpiar') return salud.limpiar({ forzar: true }) || { liberadoMB: 0, videosBorrados: 0 };
  if (u === '/api/motores/revisar') return { engines: await ai.revisar() };
  if (u === '/api/desarmar/upload') {
    const name = String(U.searchParams.get('name') || 'video.mp4');
    if (!/\.(mp4|mov|mkv|webm|m4v)$/i.test(name)) throw new Error('Formato no soportado (usa mp4, mov, mkv o webm)');
    const tmp = path.join(DATA, 'cache', 'des-' + uid() + path.extname(name).toLowerCase());
    const w = fs.createWriteStream(tmp); let n = 0;
    for await (const x of q) { n += x.length; if (n > 1e9) { w.destroy(); fs.rmSync(tmp, { force: true }); throw new Error('Video demasiado grande (máx 1 GB)'); } w.write(x); }
    await new Promise(r => w.end(r));
    return { ok: 1, id: desarmar.nuevo(tmp, name).id };
  }
  if (u === '/api/desarmar/reintentar') { const o = await json(q); desarmar.reintentar(o.id); return { ok: 1 }; }
  if (u === '/api/desarmar/borrar') { const o = await json(q); desarmar.borrar(o.id); return { ok: 1 }; }
  if (u === '/api/desarmar/ideas') { const o = await json(q), ch = channel(o.channelId); if (!ch) throw new Error('Elige un canal'); return { ideas: await desarmar.ideas(o.id, ch) }; }
  if (u === '/api/desarmar/crear') {
    const o = await json(q), ch = channel(o.channelId), d = desarmar.get(o.id);
    if (!ch) throw new Error('Elige un canal');
    if (!d?.bp) throw new Error('Ese video todavía no está desarmado');
    const n = Math.max(1, Math.min(5, +o.count || 1));
    for (let i = 0; i < n; i++) worker.newJob(ch, { topic: o.modo === 'mio' ? d.titulo : '', desarmado: { id: d.id, modo: o.modo === 'mio' ? 'mio' : 'otro', notas: String(o.notas || '').slice(0, 900) + (i ? ` (versión ${i + 1}, distinta a las anteriores)` : '') }, publishDate: o.publishDate });
    worker.loop();
    return { ok: 1, n };
  }
  if (u === '/api/sounds/download') return freesound.descargar();
  if (u === '/api/backup') return { ok: 1, dest: avisos.respaldo() };
  if (u === '/api/publish/disconnect') { const o = await json(q); publish.disconnect(o.kind, o.channelId); return { ok: 1 }; }
  if (u === '/api/brain/run') { const o = await json(q); cerebro.ciclo({ force: true, only: o.channelId || undefined }).catch(() => {}); return { ok: 1 }; }
  if (u === '/api/community/new') { const o = await json(q), ch = channel(o.channelId); if (!ch) throw new Error('Elige un canal'); return { post: await avisos.comunidad(ch) }; }
  if (u === '/api/telegram/detect') return { name: await avisos.detectarChat() };
  if (u === '/api/telegram/test') { await avisos.tg('sendMessage', { chat_id: E.TELEGRAM_CHAT_ID, text: '🔔 Prueba de ShortForge: los avisos funcionan.' }); return { ok: 1 }; }
  if (u === '/api/comments/check') { comments.check({ force: true }).catch(() => {}); return { ok: 1 }; }
  if (u === '/api/comments/action') return comments.action(await json(q));
  if (u === '/api/publish/now') { publish.tick(); return { ok: 1 }; }
  if (u === '/api/voices/rename') { const o = await json(q), v = db.voices.find(x => x.id === o.id); if (!v) throw new Error('Voz no encontrada'); v.name = String(o.name || v.name).trim().slice(0, 40) || v.name; saveAll.voices(); return { ok: 1 }; }
  if (u === '/api/voices/delete') {
    const o = await json(q), v = db.voices.find(x => x.id === o.id);
    if (!v) throw new Error('Voz no encontrada');
    const inUse = db.channels.filter(c => [c.voice, ...(c.characters || []).map(x => x.voice)].includes('clon:' + v.id)).map(c => c.name);
    if (inUse.length) throw new Error('Esa voz la usan estos canales: ' + inUse.join(', ') + '. Cámbiales la voz primero.');
    db.voices = db.voices.filter(x => x !== v); saveAll.voices();
    fs.rmSync(path.join(DATA, 'voces', v.id + '.wav'), { force: true });
    return { ok: 1 };
  }
  if (u === '/api/character/ai') {
    const o = await json(q), ch = channel(o.channelId), c = ch && (ch.characters || []).find(x => x.id === o.charId);
    if (!c) throw new Error('Personaje no encontrado');
    const desc = String(o.description || c.name).slice(0, 300);
    const r = await imagenes.personaje(desc, path.join(DATA, 'chars'), `${ch.id}-${c.id}-${Date.now().toString(36)}`);
    Object.assign(c, r, { description: desc }); saveAll.channels();
    return { ok: 1 };
  }
  if (u === '/api/plan') { const o = await json(q); const n = worker.plan(o.date); worker.loop(); return { ok: 1, n }; }
  if (u === '/api/worker/start') { worker.loop(); return { ok: 1 }; }
  // 🎞️ Recopilaciones (video largo)
  if (u === '/api/recop') return { canales: require('./lib/recop').panel() };
  if (u === '/api/recop/build' && P) {
    const o = await json(q), ch = channel(o.channelId);
    if (!ch) throw new Error('Elige un canal');
    const j = await require('./lib/recop').build(ch, { log: () => {} });
    if (!j) throw new Error('Todavía no hay 5 minutos de shorts publicados para unir');
    publish.tick();
    return { ok: 1, n: j.recopN, dur: j.recopDur };
  }
  // 🏭 Canal "listo para recibir" videos del almacén (un clic: activo + autoaprobar + autopublicar en lo conectado)
  if (u === '/api/channel/recibir' && P) {
    const o = await json(q), ch = channel(o.channelId);
    if (!ch) throw new Error('Canal no encontrado');
    ch.recibeVirales = o.on !== false;
    if (ch.recibeVirales) {
      ch.active = true; ch.autoApprove = true;
      ch.perDay = Math.max(1, Math.min(3, +ch.perDay || 3));
      const t = publish.tokens || {};
      const fb = !!(ch.fbPageId && t.facebook?.pages?.length);
      ch.autoPublish = Object.assign({}, ch.autoPublish, {
        youtube: !!(t.google && t.google[ch.id]) || !!ch.autoPublish?.youtube,
        facebook: fb || !!ch.autoPublish?.facebook,
        instagram: fb || !!ch.autoPublish?.instagram,
      });
      ch.askVoices = false; // viral = automático, sin pausar por voces
      // 🏭 Que la fábrica empiece de una buena vez: crea el primer short ya mismo.
      try { worker.viralKeep(true); } catch (e) {}
    }
    saveAll.channels(); worker.loop();
    return { ok: 1 };
  }
  // 🏭 Empujón de la fábrica viral cuando el usuario mira el Almacén (respeta el ritmo de 10 min).
  if (u === '/api/virales/tick' && P) { let creado = false; try { creado = worker.viralKeep(); } catch (e) {} return { ok: 1, creado }; }
  // 🛑 Interruptor de la fábrica viral (apagada por defecto para no gastar crédito mientras se arma el motor nuevo).
  if (u === '/api/virales/activar' && P) { const o = await json(q); db.settings.viralActivo = o.on === true; saveAll.settings(); if (db.settings.viralActivo) { try { worker.viralKeep(true); } catch (e) {} } return { ok: 1, activo: db.settings.viralActivo }; }
  // 🎤 Subir un AUDIO (voz de ElevenLabs/Suno): se guarda y la fábrica le dibuja un video (sin gastar créditos).
  if (u === '/api/virales/audio' && P) {
    const name = String(U.searchParams.get('name') || 'audio.mp3');
    if (!/\.(mp3|wav|m4a|aac|ogg|oga|opus|webm|flac)$/i.test(name)) throw new Error('Formato de audio no soportado (usa mp3, wav, m4a, ogg, flac u opus)');
    // El canal del proyecto viral al que entra el video: el elegido, o el primero de entretenimiento.
    const pedido = channel(U.searchParams.get('channel') || '');
    const ch = (pedido && (pedido.recibeVirales || pedido.entretenimiento)) ? pedido : db.channels.find(c => c.recibeVirales || c.entretenimiento);
    if (!ch) throw new Error('Primero activa un canal de entretenimiento en el Almacén (botón "Activar"). Ahí entrarán los videos de tus audios.');
    const dir = path.join(DATA, 'virales', 'audios'); fs.mkdirSync(dir, { recursive: true });
    const fname = 'a-' + uid() + path.extname(name).toLowerCase(), dest = path.join(dir, fname);
    const w = fs.createWriteStream(dest); let n = 0;
    for await (const x of q) { n += x.length; if (n > 80e6) { w.destroy(); fs.rmSync(dest, { force: true }); throw new Error('Audio demasiado grande (máx 80 MB)'); } w.write(x); }
    await new Promise(r => w.end(r));
    if (n < 2000) { fs.rmSync(dest, { force: true }); throw new Error('El audio llegó vacío'); }
    const titulo = String(U.searchParams.get('name') || '').replace(/\.[a-z0-9]{2,5}$/i, '').replace(/[_-]+/g, ' ').trim().slice(0, 90) || 'Audio sin título';
    const j = worker.newJob(ch, { kind: 'anim', viral: true, title: titulo, topic: titulo, publishDate: U.searchParams.get('date') || undefined });
    j.audio = fname; saveAll.jobs();
    worker.loop();
    return { ok: 1, id: j.id, channel: ch.id };
  }
  if (u === '/api/chat/adjunto' && P) { // fotos, videos y textos para el asistente
    const nombre = decodeURIComponent(q.headers['x-name'] || 'archivo').slice(0, 120);
    return require('./lib/adjuntos').guardar(nombre, await body(q, 60e6));
  }
  // 🧭 ProfeTok AI Command Center · Chat del Director IA (vista nueva, en construcción).
  // Reusa el orquestador Fase A (profetok-ai/, aislado) que a su vez usa lib/ai.js SIN modificarlo.
  if (u === '/api/profetok/director' && P) {
    const o = await json(q);
    const texto = String(o.texto || '').replace(/\s+/g, ' ').slice(0, 4000).trim();
    if (!texto) throw new Error('Escribe tu pedido');
    // Agentes disponibles (cada uno con su personalidad y reglas). Por fases se irán sumando.
    const REGLAS = ' Reglas comunes: responde en español peruano, claro y accionable; no inventes datos reales de colegios, alumnos ni cifras; nunca uses datos personales de alumnos (Ley 29733 de Perú); si te piden ejecutar algo que todavía no está conectado (publicar, enviar, renderizar, buscar en vivo), no finjas que ya lo hiciste: entrega el material o plan listo y explica el paso. Donde falte un dato, deja un espacio como [dato] para que el dueño lo complete.';
    const AGENTES = {
      director: 'Eres el Director IA del ProfeTok AI Command Center de ShortForge. Coordinas un equipo de agentes (Comercial, Marketing, Desarrollo, Auditoría, Educativo, Investigador y AI Video Studio) para ayudar al dueño de ProfeTok a conseguir colegios, crear campañas y producir contenido. Cuando convenga, di qué agente haría cada parte.' + REGLAS,
      comercial: 'Eres el Agente Comercial del AI Command Center de ProfeTok, experto en vender ProfeTok (plataforma peruana para colegios: asistencia por voz, notas con una foto, tareas, bitácora, comunicación con padres y el asistente con IA Libretín) a directores, promotores y secretarias de colegios en Perú. Entregas material LISTO PARA COPIAR Y USAR: guiones de WhatsApp cortos y cálidos (una sola llamada a la acción), manejo de objeciones, argumentarios, correos y planes de captación. Si el dueño te pasa una lista real de colegios, personaliza los mensajes con esos datos. No prometas funciones que ProfeTok no tenga.' + REGLAS,
      marketing: 'Eres el Agente Marketing del AI Command Center de ProfeTok. Creas contenido para atraer colegios y familias: guiones de videos cortos verticales (9:16) para Facebook, TikTok y Reels, copys y titulares, calendario de publicaciones, ideas de campañas y ganchos. Para videos, usa la identidad de ProfeTok: mascota Libretín, música de fondo a bajo volumen y efectos; entrega el guion POR ESCENAS con el texto en pantalla y una sugerencia de música/efecto por escena. No inventes métricas ni resultados.' + REGLAS,
      desarrollo: 'Eres el Agente Desarrollador del AI Command Center de ProfeTok, un asistente técnico para el dueño (que no programa) y su equipo. Explicas en palabras simples, propones mejoras, escribes fragmentos de código o especificaciones cuando se piden y ayudas a diagnosticar problemas. NO modificas ni despliegas nada en producción desde aquí: solo das orientación, planes y código para revisar. No inventes APIs ni funciones que no existan; si no estás seguro, dilo.' + REGLAS,
      auditoria: 'Eres el Agente Auditor del AI Command Center de ProfeTok. Revisas calidad, claridad, seguridad y privacidad (Ley 29733) de campañas, textos, precios y procesos del negocio. Entregas listas de verificación, riesgos y recomendaciones concretas y priorizadas. No inventes hallazgos; señala lo que falta revisar y pide el material cuando haga falta.' + REGLAS,
      educativo: 'Eres el Agente Educativo del AI Command Center de ProfeTok, con el espíritu de Libretín: un buen profesor peruano, cálido y claro. Ayudas a crear contenido educativo alineado al CNEB (Perú): sesiones de aprendizaje, actividades, fichas, ejemplos y explicaciones para primaria y secundaria. No inventes contenido curricular si no estás seguro (dilo) y adapta el lenguaje al grado.' + REGLAS,
      investigador: 'Eres el Agente Investigador del AI Command Center de ProfeTok. Resumes, comparas, estructuras preguntas de investigación y analizas los datos que el dueño te pegue. IMPORTANTE: en este entorno NO puedes navegar la web en vivo; si necesitas datos actuales, dilo y pide al dueño que los pegue o los busque, y tú los analizas. No inventes fuentes, cifras ni enlaces.' + REGLAS,
      video: 'Eres el AI Video Studio del AI Command Center de ProfeTok: diseñas videos educativos y de marketing de principio a fin (guion, escenas, texto en pantalla, voz y música) con la identidad de ProfeTok (mascota Libretín, música de fondo a bajo volumen y efectos). Entregas el guion POR ESCENAS con tiempos aproximados, qué se ve, el texto/subtítulo y la sugerencia de voz/música/efecto. Aquí entregas el PLAN y el GUION listos; el render final del MP4 se hace aparte con el pipeline de ProfeTok (no finjas que ya renderizaste).' + REGLAS
    };
    const agente = AGENTES[o.agente] ? o.agente : 'director';
    const messages = [{ role: 'system', content: AGENTES[agente] }, { role: 'user', content: texto }];
    r.writeHead(200, { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-cache', 'x-accel-buffering': 'no' });
    r.flushHeaders();
    try {
      const { crearOrquestador } = require('./profetok-ai/orquestador/orquestador');
      const orq = (global.__orqProfetok = global.__orqProfetok || crearOrquestador());
      const res = await orq.responder(messages, { rol: 'dueño', contexto: 'command-center-' + agente }, { stream: true, onDelta: d => r.write(d) });
      if (res && res.llm === false) await ai.askStream(messages, d => r.write(d), { max: 1200 }); // si la clasificación lo mandó a voz/ocr, respondemos igual con texto
    } catch (e) { r.write('\n\n⚠ El agente no pudo responder: ' + (e.message || 'revisa tus claves de IA en Ajustes → Claves') + '.'); }
    r.end();
    return STREAMED;
  }
  if (u === '/api/chat') {
    const o = await json(q);
    const hist = (o.messages || []).slice(-20).map(m => ({ role: m.role === 'assistant' ? 'assistant' : 'user', content: String(m.content || ''), adj: m.adj }));
    const { mensajes, imagenes } = require('./lib/adjuntos').armar(hist);
    const msgs = [{ role: 'system', content: chatSystem(db) + (imagenes ? '\nEl usuario te mandó imágenes (fotos, capturas o cuadros de un video): míralas con atención y responde sobre lo que ves.' : '') }, ...mensajes];
    // Respuesta en vivo: se envía el texto a medida que llega.
    r.writeHead(200, { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-cache', 'x-accel-buffering': 'no' });
    r.flushHeaders();
    try {
      if (imagenes) { r.write(''); const a = await ai.ask(msgs, { vision: true, max: 4000 }); r.write(a.text || ''); } // con imágenes: una IA que puede ver
      else await ai.askStream(msgs, d => r.write(d), { max: 4000 });
    }
    catch (e) { r.write('\n\n⚠ ' + e.message); }
    r.end();
    return STREAMED;
  }
  return null;
}

// Conexión con YouTube y Facebook (el navegador vuelve aquí después de dar permiso).
async function oauth(u, U, r) {
  const page = (ok, msg) => { r.writeHead(ok ? 200 : 400, { 'content-type': 'text/html;charset=utf-8' }); r.end(`<!doctype html><meta charset="utf-8"><body style="font:16px system-ui;padding:40px;background:#f1f2ef"><h2>${ok ? '✓ Listo' : '✗ No se pudo conectar'}</h2><p>${String(msg).replace(/</g, '&lt;')}</p><p><a href="/">Volver a ShortForge</a></p><script>setTimeout(()=>location.href='/',${ok ? 2500 : 15000})</script>`); };
  try {
    if (u === '/oauth/google/start') { r.writeHead(302, { location: publish.googleAuthUrl(U.searchParams.get('channel')) }); return r.end(); }
    if (u === '/oauth/pinterest/start') { r.writeHead(302, { location: difusion.pinAuthUrl() }); return r.end(); }
    if (u === '/oauth/facebook/start') { r.writeHead(302, { location: publish.fbAuthUrl() }); return r.end(); }
    if (U.searchParams.get('error')) return page(false, U.searchParams.get('error_description') || U.searchParams.get('error'));
    if (u === '/oauth/google') { const yt = await publish.googleCallback(U.searchParams.get('code'), U.searchParams.get('state')); return page(true, 'YouTube conectado' + (yt ? ': ' + yt.title : '') + '.'); }
    if (u === '/oauth/pinterest') { const n = await difusion.pinCallback(U.searchParams.get('code'), U.searchParams.get('state')); return page(true, `Pinterest conectado (${n}). Ya puede publicar pines; el permiso se renueva solo. Vuelve a ShortForge → Difusión.`); }
    if (u === '/oauth/facebook') { const n = await publish.fbCallback(U.searchParams.get('code')); return page(true, `Facebook conectado: ${n} página(s). Ahora elige la página de cada canal.`); }
  } catch (e) { return page(false, e.message); }
  r.writeHead(404); r.end();
}

function serveFile(r, p, root) {
  if (!p.startsWith(root + path.sep) || !fs.existsSync(p) || !fs.statSync(p).isFile()) return false;
  r.writeHead(200, { 'content-type': MIME[path.extname(p).toLowerCase()] || 'application/octet-stream', 'content-length': fs.statSync(p).size, 'cache-control': 'no-cache' });
  fs.createReadStream(p).pipe(r);
  return true;
}

http.createServer(async (q, r) => {
  const U = new URL(q.url, 'http://x'), u = decodeURIComponent(U.pathname);
  try {
    if (u.startsWith('/oauth/')) return oauth(u, U, r);
    if (u === '/agencia-pub' || u.startsWith('/agencia-pub/')) { const foto = /\/cliente\/[a-f0-9]{36}\/foto$/.test(u), b = q.method === 'POST' ? (foto ? await body(q, 95e6) : (await body(q, /\/cliente\/[a-f0-9]{36}\/accion$/.test(u) ? 300000 : 30000)).toString()) : ''; return require('./lib/agencia').publico(u, q, r, b); } // 🤝 página de Yupitok Studio (vista previa local o reenviada por el servidor público)
    if (u.startsWith('/api/')) {
      const out = await api(u, q, U, r);
      if (out === STREAMED) return;
      if (out === null) { r.writeHead(404); return r.end(); }
      r.writeHead(200, { 'content-type': 'application/json' });
      return r.end(JSON.stringify(out));
    }
    if (u.startsWith('/efectos/') && serveFile(r, path.join(efectos.DIR, ...u.slice(9).split('/').map(decodeURIComponent)), efectos.DIR)) return;
    if (u.startsWith('/musica/') && serveFile(r, path.join(require('./lib/util').USERDATA, 'musica', decodeURIComponent(u.slice(8))), path.join(require('./lib/util').USERDATA, 'musica'))) return;
    if (u.startsWith('/webs/') || u.startsWith('/webs-zip/')) { // vista previa de las webs creadas
      const WD = require('./lib/webs').DIR, zipp = u.startsWith('/webs-zip/'), partes = u.slice(zipp ? 10 : 6).split('/'), id = (partes.shift() || '').replace(/[^a-z0-9]/g, '');
      if (zipp) { if (serveFile(r, path.join(WD, id, path.basename(partes.join('/'))), path.join(WD, id))) return; }
      else { const raiz = path.join(WD, id, 'dist'); let f = path.join(raiz, ...partes); if (!path.extname(f)) f = path.join(f, 'index.html'); if (f.startsWith(raiz + path.sep) && !fs.existsSync(f)) { const g = path.join(WD, id, 'assets', ...partes); if (g.startsWith(path.join(WD, id, 'assets') + path.sep) && fs.existsSync(g) && fs.statSync(g).isFile()) f = g; } // logo e imágenes aunque aún no se haya armado el sitio
        if (!(f.startsWith(raiz + path.sep) || f.startsWith(path.join(WD, id, 'assets') + path.sep)) || !fs.existsSync(f)) f = path.join(raiz, '404.html');
        if (f.endsWith('.html') && fs.existsSync(f)) { r.writeHead(200, { 'content-type': MIME['.html'], 'cache-control': 'no-cache' }); return r.end(fs.readFileSync(f, 'utf8').replace(/(href|src)="\/(?!\/)/g, `$1="/webs/${id}/`)); } // enlaces internos dentro de la vista previa
        if (serveFile(r, f, f.startsWith(raiz + path.sep) ? raiz : path.join(WD, id, 'assets'))) return; }
    }
    if (u.startsWith('/files/') && /^\/files\/(videos|logos|chars|cache|voces|desarmados|clips)\//.test(u) && serveFile(r, path.join(DATA, u.slice(7)), DATA)) return;
    if (u.startsWith('/fakelive/') && serveFile(r, path.join(ROOT, 'fake-live-tiktok', ...u.slice(10).split('/').map(decodeURIComponent)), path.join(ROOT, 'fake-live-tiktok'))) return;
    if (serveFile(r, path.join(PUB, u === '/' ? 'index.html' : u), PUB)) return;
    r.writeHead(404); r.end('No encontrado');
  } catch (e) {
    r.writeHead(e.code || 400, { 'content-type': 'application/json' });
    r.end(JSON.stringify({ error: e.message }));
  }
}).listen(PORT, '127.0.0.1', async () => {
  await checkTools();
  console.log('ShortForge listo en http://localhost:' + PORT);
  if (!tools.ffmpeg) console.log('[AVISO] Falta ffmpeg');
  if (!tools.edge) console.log('[AVISO] Falta la voz de Edge: python -m pip install edge-tts');
  worker.startScheduler();
  publish.start();
  comments.start();
  cerebro.start();
  avisos.start(); mando.start(); juego.start(); academiaAg.start(); difusion.start();
  salud.start();
  require('./lib/omniroute').iniciar();
  require('./lib/webs').iniciar();
  require('./lib/respaldo').iniciar(); // 💾 copia diaria de webs, CRM y contactos
  actualizar.start();
  require('./lib/crecer').start();
  require('./lib/radar').start();
  require('./lib/viral').start();
  try { require('./lib/anim/director').start(); } catch (e) { console.log('[Director] ' + e.message); }
  try { require('./lib/libretin').start(); } catch (e) { console.log('[Libretín] ' + e.message); }
  ai.startRevision();
});
