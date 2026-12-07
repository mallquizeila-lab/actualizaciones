// Cola de producción: toma los videos pendientes uno por uno.
// Planificador nocturno: a la hora elegida crea los videos de mañana para los canales que toca.
const fs = require('fs'), path = require('path');
const { parseJSON, uid, day, addDays, pick, slug, DATA, ROOT } = require('./util');
const { db, saveAll, channel } = require('./store');
const ai = require('./ai');
const P = require('./prompts');
const { render } = require('./render');
const reeditMod = require('./reedit');
const analista = require('./analista');

const state = { running: false, current: null };

// Límite de tiempo por video: si un paso (voz, imágenes, render) se cuelga, no congela la fila entera.
function conTimeout(p, ms) {
  let to;
  const t = new Promise((_, rej) => { to = setTimeout(() => {
    const e = new Error(`El video tardó más de ${Math.round(ms / 60000)} min y se saltó para no trabar la fila (se reintenta solo).`);
    e.retryable = true; e.retryInMs = 10 * 60000; e.maxRetries = 2;
    rej(e);
  }, ms); });
  return Promise.race([p, t]).finally(() => clearTimeout(to));
}

function newJob(ch, o = {}) {
  const j = {
    id: uid(), channelId: ch.id, topic: o.topic || '', format: o.format || '', character: o.character || '', inspiration: o.inspiration || null,
    kind: o.kind || 'nuevo', ...(o.desarmado ? { desarmado: o.desarmado } : {}), source: o.source || null, segment: o.segment || null, mode: o.mode || null, ...(o.transcript !== undefined ? { transcript: o.transcript } : {}), title: o.title || '',
    // 🏭 Marca del proyecto viral: solo los shorts que nacen para un canal "listo para recibir" entran al Almacén de Virales
    // (así no se mezclan con los videos hechos en "Crear videos" / otros apartados).
    ...(ch.recibeVirales || o.viral ? { viral: true } : {}),
    status: 'cola', publishDate: o.publishDate || day(), created: new Date().toISOString(), log: [],
  };
  db.jobs.push(j);
  saveAll.jobs();
  return j;
}

// Pide temas en lote (ahorra solicitudes del plan gratis) y los guarda en el canal.
// ⭐ Guion «pro»: lo escribe el mejor motor (Gemini; si no, Claude si lo pagas) y el crítico exige 9/10
const PRO = () => db.settings.guionPro !== false ? { preferir: ['gemini'] } : {};
async function nextTopic(ch, log) {
  ch.topicBank = ch.topicBank || [];
  if (!ch.topicBank.length) {
    log('Buscando temas nuevos con potencial');
    // Sin repetir: temas de este canal + los recientes de tus otros canales (que no salgan videos gemelos).
    const used = [...db.jobs.filter(j => j.channelId === ch.id && j.topic).map(j => j.topic),
      ...db.jobs.filter(j => j.channelId !== ch.id && j.topic).slice(-40).map(j => j.topic)];
    const r = await ai.ask(P.topicsP(ch, 6, used), { json: true, log });
    ch.topicBank = (parseJSON(r.text).topics || []).filter(t => t && typeof t.topic === 'string' && t.topic.trim().length >= 12 && /\p{L}{4}/u.test(t.topic)); // nada de temas vacíos como «...»
    if (!ch.topicBank.length) throw new Error('La IA no propuso temas');
  }
  let t = ch.topicBank.shift(); while (t && !(String(t.topic || '').trim().length >= 12 && /\p{L}{4}/u.test(t.topic))) t = ch.topicBank.shift();
  if (!t) { ch.topicBank = []; saveAll.channels(); return nextTopic(ch, log); }
  saveAll.channels();
  return t;
}

// Primer día libre del canal desde `from` (para repartir videos de la bandeja, 1 por día).
// Primer día con espacio libre: cada canal publica hasta "perDay" videos por día (1 a 3, cada uno a su hora).
const porDia = ch => Math.max(1, Math.min(3, +ch.perDay || 1));
const delDia = (ch, d) => db.jobs.filter(j => j.channelId === ch.id && j.publishDate === d && j.status !== 'dividido').length;
function nextFreeDate(ch, from = day()) {
  let d = from;
  while (delDia(ch, d) >= porDia(ch)) d = addDays(d, 1);
  return d;
}

async function produceReedit(j, ch, log) {
  const info = await reeditMod.probe(j.source);
  if (!j.segment && info.dur > 75 && ch.cutLong !== false) {
    log(`Video largo (${Math.round(info.dur)} s): la IA elige los mejores tramos para Shorts`);
    const shorts = await reeditMod.chooseShorts({ ch, j, log });
    let date = j.publishDate;
    shorts.forEach((x, k) => {
      if (k) date = nextFreeDate(ch, addDays(date, 1));
      const nj = newJob(ch, { kind: 'reedit', source: j.source, segment: { inicio: x.inicio, fin: x.fin }, mode: j.mode, transcript: j.transcript, title: x.titulo, topic: x.titulo, publishDate: date });
      if (j.warning) nj.warning = j.warning;
    });
    log(`Dividido en ${shorts.length} Shorts (quedaron en la cola)`);
    return 'dividido';
  }
  // Antes de reeditar, te pregunta qué voz ponerle a cada personaje (si el canal lo tiene activado).
  if (ch.askVoices !== false && !j.preparado && !j.revoice) {
    const pre = await reeditMod.preparar({ ch, j, log });
    j.preparado = true;
    if (pre.personajes.length) { j.pre = pre; log(`🎭 Encontré ${pre.personajes.length} personaje(s). Elige sus voces en Videos para seguir.`); return 'esperando'; }
  }
  const { s, result } = await reeditMod.reedit({ ch, j, log });
  if (j.pre) { try { fs.rmSync(path.join(DATA, 'videos', 'pre-' + j.id), { recursive: true, force: true }); } catch (e) {} delete j.pre; }
  j.script = s; j.seo = s.seo || {}; j.result = result;
  j.title = j.seo.youtube?.title || s.title || j.title; j.topic = j.topic || j.title;
  if (j.transcript?.frases) {
    j.spoken = j.transcript.frases.map(f => f.texto).join(' ').slice(0, 3000); // para el analista
    const a = j.segment?.inicio || 0, b = j.segment?.fin || Infinity;
    j.vozFrases = j.vozFrases || j.transcript.frases.filter(f => f.fin > a && f.inicio < b && f.fin - f.inicio >= 0.6).map(f => ({ inicio: +f.inicio.toFixed(2), fin: +f.fin.toFixed(2), texto: String(f.texto).trim() })).slice(0, 80);
  }
  if (!j.revoice) { await require('./seo').optimizar(j, ch, log); j.title = j.seo.youtube?.title || j.title; }
  delete j.transcript; // ya no hace falta guardarla
  writeTexts(j, ch);
  finRevoice(j);
  // Clonación automática de las voces del video (si el canal lo activó con su confirmación de permiso)
  if (j.vozFrases?.length) {
    try {
      if (ch.autoClone) await require('./clonar').auto(j, ch, log);
      else if (ch.askClone !== false) await require('./clonar').proponer(j, ch, log); // te pregunta antes de clonar
    } catch (e) { log('Voces del video: ' + e.message.slice(0, 100)); }
  }
}

// Después de rehacer las voces se borra el video anterior.
function finRevoice(j) {
  if (!j.revoice) return;
  const old = j.revoice.prevDir;
  if (old && old !== j.result?.dir) try { fs.rmSync(path.join(DATA, 'videos', old), { recursive: true, force: true }); } catch (e) {}
  delete j.revoice;
}

async function produce(j) {
  const ch = channel(j.channelId);
  if (!ch) throw new Error('El canal ya no existe');
  // Cada línea del registro lleva el tiempo transcurrido: así se ve qué paso es el lento.
  const t0 = Date.now(), mmss = () => { const s = Math.round((Date.now() - t0) / 1000); return `[${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}] `; };
  const log = m => { j.log.push(mmss() + m); saveAll.jobs(); };
  const prog = p => { j.progress = Math.max(j.progress || 0, p); saveAll.jobs(); }; // % de avance visible en el Almacén
  if (j.kind === 'reedit') return produceReedit(j, ch, log);
  if (j.kind === 'anim') return produceAnim(j, ch, log, prog); // 🎨 video dibujado a partir de un audio subido (sin créditos)
  // Continuar después de que elegiste las voces (videos desde cero).
  if (j.borrador) {
    const s = j.borrador; delete j.borrador; delete j.pre;
    if (j.ovPre) {
      s._ov = j.ovPre;
      for (const c of ch.characters || []) { const x = j.ovPre[c.name]; if (x && String(x).startsWith('clon:')) { c.voice = x; c.voicePreset = ''; } else if (x) c.voicePreset = x; }
      saveAll.channels();
    }
    log('Sigo con las voces que elegiste');
    return terminarNuevo(j, ch, s, log);
  }
  // Rehacer solo las voces: mismo guion y mismas imágenes, voces elegidas a mano.
  if (j.revoice && j.script) {
    log('Rehaciendo el video con las voces elegidas (mismo guion e imágenes)');
    const s = JSON.parse(JSON.stringify(j.script)); s._ov = j.revoice.map;
    for (const c of ch.characters || []) { // el personaje se queda con esa voz
      const x = j.revoice.map[c.name];
      if (x && String(x).startsWith('clon:')) { c.voice = x; c.voicePreset = ''; } else if (x) c.voicePreset = x;
    }
    saveAll.channels();
    const prev = j.result;
    const out = await render({ ch, s, log, reuseDir: j.revoice.prevDir, fondo: j.fondo });
    out.credits = prev?.credits || out.credits; out.aiImages = prev?.aiImages ?? out.aiImages;
    j.result = out; writeTexts(j, ch);
    finRevoice(j);
    return;
  }
  let r;
  if (j.desarmado) {
    const bp = require('./desarmar').get(j.desarmado.id);
    if (!bp?.bp) throw new Error('El video desarmado ya no existe');
    log(j.desarmado.modo === 'mio' ? 'Recreando tu video desde cero, mejorado' : 'Creando un video original con la técnica del video desarmado');
    r = await ai.ask(require('./desarmar').recrearP(ch, bp.bp, j.desarmado.modo, j.desarmado.notas), { json: true, log, max: 8000, ...PRO() });
  } else if (j.inspiration) {
    log('Analizando el viral y creando un guion original con su técnica');
    r = await ai.ask(P.inspireP(ch, j.inspiration.transcript, j.inspiration.notes), { json: true, log, ...PRO() });
  } else {
    if (!j.topic) Object.assign(j, await nextTopic(ch, log));
    if (!j.format) j.format = pick(P.FORMATS);
    log('Tema: ' + j.topic + ' (' + j.format + ')');
    log('Escribiendo guion, título, descripción y etiquetas');
    r = await ai.ask(P.scriptP(ch, j), { json: true, log, ...PRO() });
  }
  const s = parseJSON(r.text);
  if (j.desarmado) { j.topic = j.topic || s.title; }
  if (j.inspiration) { j.topic = s.topic || s.title; j.analysis = s.analysis || ''; log('Tema nuevo: ' + j.topic); }
  s.character = s.character || j.character;
  prog(25);
  log('Guion listo (' + (ai.PROVIDERS[r.provider]?.label || 'IA') + ')');

  // Crítico: si el guion no llega a 8/10, se mejora antes de hacer el video.
  if (db.settings.critic !== false) {
    try {
      const c = parseJSON((await ai.ask(P.criticP(ch, s), { json: true, log, evitar: r.provider })).text); // el crítico es OTRO motor: segunda opinión de verdad
      j.critic = { nota: Math.round(+c.nota || 0), motivo: String(c.motivo || '').slice(0, 300) };
      if (j.critic.nota && j.critic.nota < (db.settings.guionPro !== false ? 9 : 8) && Array.isArray(c.scenes) && c.scenes.length === s.scenes.length && c.scenes.every(t => typeof t === 'string' && t.trim())) {
        c.scenes.forEach((t, i) => { s.scenes[i].text = t; });
        if (c.hook) s.hook = String(c.hook);
        j.critic.mejorado = true;
        log(`Crítico: el guion sacó ${j.critic.nota}/10 (${j.critic.motivo}). Lo mejoré.`);
      } else log(`Crítico: guion aprobado con ${j.critic.nota}/10`);
    } catch (e) { log('Crítico no disponible (' + e.message.slice(0, 80) + ')'); }
  }

  prog(35);
  j.issues = [];
  if (db.settings.factCheck) {
    log('Verificando datos');
    try {
      const f = parseJSON((await ai.ask(P.factP(ch, s), { json: true, log })).text);
      j.issues = (f.issues || []).filter(x => x && x.claim);
      const cambia = Array.isArray(f.scenes) && f.scenes.length === s.scenes.length ? f.scenes.filter((t, i) => typeof t === 'string' && t.trim() && t.trim() !== String(s.scenes[i].text).trim()).length : 0;
      // Protección: si dice que es ficción o quiere reescribir más de la mitad de las escenas, no se toca la historia
      // (rehacer todo rompe la coherencia con las imágenes y las voces). Solo se avisa.
      if (f.ficcion === true && !/salud|remedio|nutri|medic/i.test(ch.niche || '')) { j.issues = j.issues.filter(x => /salud|cura|dosis|peligro|médic|medic/i.test(x.problem + x.claim)); log('Es una historia de ficción: no se cambian las escenas'); }
      else if (cambia > Math.max(2, s.scenes.length / 2)) { log(`La verificación quería reescribir ${cambia} escenas: no se cambia la historia, solo se avisa`); }
      else if (cambia) f.scenes.forEach((t, i) => { if (typeof t === 'string' && t.trim()) s.scenes[i].text = t; });
      log(j.issues.length ? `${cambia && f.ficcion !== true ? 'Se corrigieron' : 'Hay'} ${j.issues.length} frases para revisar` : 'Datos verificados sin problemas');
    } catch (e) { log('No se pudo verificar (' + e.message + '). Revisa el guion con cuidado.'); j.issues = [{ scene: 0, claim: 'Verificación no realizada', problem: e.message }]; }
  }

  prog(45);
  // Antes de crear las imágenes y las voces, te pregunta qué voz ponerle a cada personaje que habla.
  if (ch.askVoices !== false && !j.preparado) {
    j.borrador = s; j.preparado = true;
    j.pre = { personajes: hablantes(ch, s), teniaVoces: false, audio: false, nuevo: true, descripcion: 'Guion listo: «' + (s.title || j.topic || '') + '»' };
    log(`🎭 Guion listo con ${j.pre.personajes.length} voz(ces). Elige cómo suena cada uno en Videos para seguir.`);
    return 'esperando';
  }
  return terminarNuevo(j, ch, s, log);
}

// Quién habla en el guion (con su imagen) para elegir su voz antes de crear el video.
function hablantes(ch, s) {
  const out = [], vistos = new Set();
  // Igual que al armar el video: en canales de personajes, una escena sin hablante la dice el personaje principal.
  const cs = ch.style === 'personaje' ? (ch.characters || []).filter(c => c.closed) : [];
  const by = n => cs.find(k => k.name.toLowerCase() === String(n || '').toLowerCase());
  const main = by(s.character) || cs[0] || null;
  for (const x of s.scenes || []) {
    const c = cs.length ? (by(x.speaker) || main) : null;
    const nombre = c ? c.name : 'Narrador';
    if (vistos.has(nombre)) continue; vistos.add(nombre);
    const auto = s.voces?.[nombre] || s.voces?.[nombre.toLowerCase()] || (nombre === 'Narrador' ? s.voces?.narrador : '');
    const sug = c ? (String(c.voice || '').startsWith('clon:') && !c.voicePreset ? c.voice : (c.voicePreset && c.voicePreset !== 'auto' ? c.voicePreset : auto)) : (ch.voicePreset && ch.voicePreset !== 'auto' ? ch.voicePreset : auto);
    out.push({ nombre, descripcion: c ? (c.description || 'Personaje del canal') : 'Voz que narra el video', genero: 'M', img: c?.closed ? '/files/chars/' + c.closed : fs.existsSync(path.join(DATA, 'logos', ch.id + '.png')) ? '/files/logos/' + ch.id + '.png' : '', sugerida: sug || 'hombre' });
  }
  return out;
}

// 🎨 Video dibujado por código a partir de un AUDIO que subió el usuario (voz de ElevenLabs/Suno).
// No usa IA ni gasta créditos: solo el motor ilustrado (lib/anim) + ffmpeg.
async function produceAnim(j, ch, log, prog) {
  if (!j.audio) throw new Error('Este trabajo no tiene audio asociado');
  const src = path.join(DATA, 'virales', 'audios', j.audio);
  if (!fs.existsSync(src)) throw new Error('No encuentro el audio subido (¿se borró?)');
  const anim = require('./anim/render');
  const dir = 'anim-' + j.id, out = path.join(DATA, 'videos', dir);
  fs.mkdirSync(out, { recursive: true });
  log('🎨 Dibujando el video a partir de tu audio (sin gastar créditos)…');
  prog(8);
  const r = await anim.render({ audio: src, outDir: out, titulo: j.title || j.topic || '', niche: ch.niche || ch.name || '', onProgress: p => prog(Math.max(8, Math.min(99, p))) });
  if (r.subtitulado) log('👂 Transcribí el audio: el video sigue lo que dice la voz (subtítulos sincronizados + escena según el contenido).');
  else log('ℹ️ Sin transcripción (agrega tu clave de Groq en Ajustes para subtítulos). Hice el video siguiendo las pausas de la voz.');
  log('🎭 Personaje elegido según el tema: ' + (r.actor || '—'));
  j.result = { dir, files: { youtube: 'video.mp4', ...(r.cover ? { cover: 'cover.jpg' } : {}) }, credits: [], aiImages: 0, dur: r.dur, dibujado: true, subtitulado: !!r.subtitulado };
  j.title = j.title || j.topic || 'Video dibujado';
  // SEO mínimo LOCAL (sin IA): título del usuario; si transcribí, uso el texto narrado como descripción.
  const t = j.title, desc = (r.guion && r.guion.length > 20) ? r.guion.slice(0, 480) : t;
  j.seo = { youtube: { title: t, alt_titles: [], description: desc, hashtags: [], tags: [], keywords: [], pinned_comment: '' }, tiktok: { caption: t, hashtags: [] }, facebook: { caption: t, hashtags: [] } };
  try { writeTexts(j, ch); } catch (e) { log('No pude escribir los textos para subir: ' + e.message); }
  ch.lastProduced = new Date().toISOString(); saveAll.channels();
  prog(100);
  log(`✅ Video dibujado listo (${r.scenes} escenas, ${Math.round(r.dur)} s)`);
}

async function terminarNuevo(j, ch, s, log) {
  const prog = p => { j.progress = Math.max(j.progress || 0, p); saveAll.jobs(); };
  prog(50);
  // Sin cupo de imágenes con IA, las fotos de stock no coinciden con el guion: mejor esperar al día siguiente.
  const im = require('./imagenes'), modo = ch.images || 'mixto', escenas = (s.scenes || []).length;
  if (db.settings.waitAiImages !== false && modo !== 'stock' && im.ready() && im.cupo().quedanAprox < Math.min(escenas, modo === 'mixto' ? 3 : escenas)) {
    j.borrador = s; // se guarda el guion: mañana sigue desde aquí
    throw Object.assign(new Error(`Hoy se acabó el cupo de imágenes con IA (quedan ${im.cupo().quedanAprox}). Lo termino cuando se renueve para que las imágenes coincidan con el guion.`), { retryable: true, retryInMs: 4 * 3600000, maxRetries: 8 });
  }
  // Director visual: cada imagen debe mostrar exactamente lo que se dice en esa escena.
  if (db.settings.checkImages !== false) await require('./coherencia').dirigir(ch, s, log);

  prog(62);
  const out = await render({ ch, s, log, fondo: j.fondo });
  prog(90);
  if (s._coherencia) { j.coherencia = s._coherencia; delete s._coherencia; }
  j.script = s;
  j.seo = s.seo || {};
  j.result = out;
  j.title = j.seo.youtube?.title || s.title;
  await require('./seo').optimizar(j, ch, log); j.title = j.seo.youtube?.title || j.title;
  writeTexts(j, ch);
  ch.lastProduced = new Date().toISOString();
  prog(100);
  saveAll.channels();
}

const tagsLine = a => (a || []).map(t => '#' + String(t).replace(/^#/, '').replace(/\s+/g, '')).join(' ');

// Textos listos para copiar y pegar en cada plataforma.
function writeTexts(j, ch) {
  const y = j.seo.youtube || {}, t = j.seo.tiktok || {}, f = j.seo.facebook || {};
  const cred = j.result.credits.length ? '\n\nImágenes: ' + j.result.credits.join(', ') : '';
  // Las plataformas piden marcar el contenido realista hecho con IA.
  const aiNote = j.result.aiImages ? '\n\nAVISO: este video tiene imágenes generadas con IA. Si se ven realistas, marca "Contenido alterado o sintético" en YouTube Studio y la etiqueta "Contenido generado por IA" en TikTok.' : '';
  const P = require('./publish');
  j.horas = { youtube: P.horaDe(j, ch, 'youtube'), tiktok: P.horaDe(j, ch, 'tiktok'), facebook: P.horaDe(j, ch, 'facebook') }; // hora de cada plataforma para este video
  const d = path.join(DATA, 'videos', j.result.dir);
  fs.writeFileSync(path.join(d, 'subir_youtube.txt'),
    `TÍTULO:\n${y.title}\n\nOTROS TÍTULOS:\n${(y.alt_titles || []).join('\n')}\n\nDESCRIPCIÓN:\n${y.description}\n\n${tagsLine(y.hashtags)}${cred}\n\nETIQUETAS (separadas por comas):\n${(y.tags || []).join(', ')}\n\nPALABRAS CLAVE:\n${(y.keywords || []).join(', ')}\n\nCOMENTARIO FIJADO:\n${y.pinned_comment}\n\nHORA: ${j.publishDate} ${j.horas.youtube}${aiNote}\n`);
  fs.writeFileSync(path.join(d, 'subir_tiktok.txt'), `${t.caption}\n\n${tagsLine(t.hashtags)}\n\nHORA: ${j.publishDate} ${j.horas.tiktok}${aiNote}\n`);
  fs.writeFileSync(path.join(d, 'subir_facebook.txt'), `${f.caption}\n\n${tagsLine(f.hashtags)}${cred}\n\nHORA: ${j.publishDate} ${j.horas.facebook}\n`);
}

async function loop() {
  if (state.running) return;
  state.running = true;
  try {
    let j;
    while ((j = db.jobs.find(x => x.status === 'cola' && !(x.notBefore && Date.now() < x.notBefore) && !(x.viral && x.kind !== 'anim' && db.settings.viralActivo !== true)))) {
      state.current = j.id;
      j.status = 'produciendo'; j.log = []; j.error = null; j.inicio = Date.now(); j.progress = 1; saveAll.jobs();
      try {
        const rv = !!j.revoice, t0 = Date.now();
        // Los videos dibujados (anim) son trabajo LOCAL gratis (dibujo + ffmpeg): una narración larga puede
        // tardar varios minutos, así que les damos más tiempo para que no se corten por el límite normal.
        const tmoMin = j.kind === 'anim' ? Math.max(60, +db.settings.jobTimeoutMin || 20) : (+db.settings.jobTimeoutMin || 20);
        const r = await conTimeout(produce(j), tmoMin * 60000);
        j.minutos = +((Date.now() - t0) / 60000).toFixed(1);
        // 🎨 Video dibujado desde audio: no pasa por el analista ni gasta IA; va directo al Almacén listo para ver/publicar.
        if (j.kind === 'anim') { j.status = 'aprobado'; j.log.push(`🎨 Video dibujado listo · ${j.minutos} min`); saveAll.jobs(); try { require('./avisos').job(j); } catch (e) {} continue; }
        const ch = channel(j.channelId);
        // El analista mira cada video terminado, le pone nota y alimenta el manual del canal.
        if (r !== 'dividido' && r !== 'esperando' && ch && db.settings.review !== false && !rv) {
          try { await analista.analizar(ch, j, m => { j.log.push(m); saveAll.jobs(); }); }
          catch (e) { j.log.push('Analista: no se pudo revisar (' + e.message + ')'); }
        }
        // "Aprobar solo" solo si el analista lo revisó y salió bien (nota y coherencia), y no salió con fotos de stock.
        const min = +db.settings.minNota || 6, R = j.result || {};
        const stock = j.kind !== 'reedit' && R.credits?.length && (R.aiImages || 0) < (j.script?.scenes?.length || 0) / 2;
        const motivo = !j.review ? 'el analista no pudo revisarlo (IA sin cuota)' : j.review.nota < min ? `nota ${j.review.nota}/10 (mínimo ${min})` : (j.review.coherencia || 10) < min ? `coherencia ${j.review.coherencia}/10: lo que se ve no coincide bien con lo que se dice` : stock ? 'usó fotos de stock en la mayoría de escenas' : '';
        const marcas = j.review?.marcas?.length ? `posible parecido con personajes con derechos de autor (${j.review.marcas.map(m => (m.momento ? m.momento + ': ' : '') + m.parecido).join('; ')}). Cambia o quita ese clip antes de publicar` : '';
        // 🔎 Revisión técnica (negro, congelado, audio) antes de aprobar o publicar solo
        let tecnico = '';
        if (r !== 'dividido' && r !== 'esperando' && j.result?.files && db.settings.revisarVideo !== false) {
          try { const RV = require('./revisarvideo'), path = require('path'), F = j.result.files, vistos = new Set(), P = [];
            for (const k of ['youtube', 'social']) { const f = F[k]; if (!f || vistos.has(f)) continue; vistos.add(f);
              const x = await RV.revisar(path.join(DATA, 'videos', j.result.dir, f), { congelado: j.kind === 'reedit' ? 8 : 4, ritmo: j.kind !== 'reedit' }); j.tecnico = { ...(j.tecnico || {}), [k]: x }; P.push(...x.problemas); }
            if (P.length) { tecnico = [...new Set(P)].join('; '); j.log.push('🔎 Revisión técnica: ' + tecnico); } else j.log.push('🔎 Revisión técnica: sin pantallas negras, sin imágenes congeladas y audio bien nivelado ✓');
          } catch (e) { j.log.push('🔎 Revisión técnica: no se pudo hacer (' + e.message.slice(0, 120) + ')'); }
        }
        const low = !!motivo || !!marcas;
        if (r === 'esperando') { j.status = 'elegir'; j.eligeDesde = Date.now(); saveAll.jobs(); try { require('./avisos').avisar(`🎭 ${ch?.name || ''}: elige las voces de los personajes para seguir con «${j.title || 'tu video'}»`); } catch (e) {} continue; }
        if (r === 'dividido') j.status = 'dividido';
        else if (tecnico) { j.status = 'revisar'; j.warning = '🔎 ' + tecnico; j.log.push('⚠️ No se aprobó solo por la revisión técnica. Pulsa Rehacer o revísalo.'); try { require('./avisos').avisar(`🔎 ${ch?.name || ''}: «${j.title || 'un video'}» quedó en revisión: ${tecnico}.`); } catch (e) {} }
        else if (marcas) { j.status = 'revisar'; j.warning = '⚠️ ' + marcas; j.log.push(`⚠️ No se aprobó solo: ${marcas}.`); try { require('./avisos').avisar(`⚠️ ${ch?.name || ''}: «${j.title || 'un video'}» quedó en revisión por ${marcas}.`); } catch (e) {} }
        else if (ch?.autoApprove && low) { j.status = 'revisar'; j.log.push(`No se aprobó solo: ${motivo}. Revísalo o pulsa Rehacer.`); }
        else if (ch?.autoApprove) { j.status = 'aprobado'; j.log.push('Aprobado automáticamente (canal con autoaprobación)'); }
        else { j.status = 'revisar'; j.log.push('Listo para revisar'); }
        j.log.push(`⏱ Tiempo total: ${j.minutos} min`);
      }
      catch (e) {
        if (process.env.SF_DEBUG) console.log(e.stack);
        // Errores pasajeros (cuotas agotadas): se reintenta solo más tarde, hasta 4 veces.
        if (e.retryable && (j.retries || 0) < (e.maxRetries || 4)) { j.retries = (j.retries || 0) + 1; j.status = 'cola'; j.notBefore = Date.now() + (e.retryInMs || 2 * 3600000); j.log.push('⏳ ' + e.message); }
        else { j.status = 'error'; j.error = e.message; j.log.push('Error: ' + e.message); }
      }
      saveAll.jobs();
      try { require('./avisos').job(j); } catch (e) {}
    }
  } finally { state.running = false; state.current = null; }
}

// Elige los canales que toca: los que hace más tiempo no producen, hasta "videos por día".
function plan(date) {
  const ya = db.jobs.filter(j => j.publishDate === date && j.status !== 'dividido').length;
  // Volumen automático: la suma de "publicaciones por día" de tus canales activos.
  const total = db.settings.autoVolume !== false ? db.channels.filter(c => c.active).reduce((t, c) => t + porDia(c), 0) : db.settings.videosPerDay;
  let n = Math.max(0, total - ya);
  const chs = db.channels.filter(c => c.active)
    .sort((a, b) => (b.priority || 0) - (a.priority || 0) || String(a.lastProduced || '').localeCompare(String(b.lastProduced || '')));
  // Se reparten por turnos: primero 1 por canal, luego el 2.º y 3.º de los canales que publican más veces al día.
  let made = 0;
  for (let ronda = 0; ronda < 3 && n > 0; ronda++)
    for (const c of chs) { if (n <= 0) break; if (delDia(c, date) <= ronda && delDia(c, date) < porDia(c)) { newJob(c, { publishDate: date }); n--; made++; } }
  return made;
}

// Bandeja de entrada: entrada/<Nombre del canal>/ — los videos que sueltes ahí se reeditan solos.
const INBOX = path.join(require('./util').USERDATA, 'entrada');
const seen = new Map();
function scanInbox() {
  fs.mkdirSync(INBOX, { recursive: true });
  for (const ch of db.channels) {
    const dir = path.join(INBOX, ch.name.replace(/[<>:"/\\|?*]/g, '').trim());
    fs.mkdirSync(dir, { recursive: true });
    for (const f of fs.readdirSync(dir)) {
      if (!/\.(mp4|mov|mkv|webm|m4v)$/i.test(f)) continue;
      const p = path.join(dir, f), size = fs.statSync(p).size;
      if (seen.get(p) !== size) { seen.set(p, size); continue; } // espera a que termine de copiarse
      seen.delete(p);
      addOwnVideo(ch, p, { name: f, move: true });
    }
    scanUnir(ch, dir);
  }
}
// 🎞️ entrada/<canal>/unir/: descarga ahí tus clips (por ejemplo, de Google Flow). Cuando pasan 3 minutos sin clips nuevos,
// se unen solos en orden por nombre en UN video y entran a Reeditar con guion y voz nuevos.
let uniendo = false;
function scanUnir(ch, dir) {
  const u = path.join(dir, 'unir'); fs.mkdirSync(u, { recursive: true });
  if (uniendo) return;
  const fs2 = fs.readdirSync(u).filter(f => /\.(mp4|mov|mkv|webm|m4v)$/i.test(f)).map(f => { const p = path.join(u, f), st = fs.statSync(p); return { f, p, size: st.size, mt: st.mtimeMs }; });
  if (!fs2.length) return;
  let estable = true; for (const x of fs2) { if (seen.get(x.p) !== x.size) { seen.set(x.p, x.size); estable = false; } }
  const ultimo = Math.max(...fs2.map(x => x.mt));
  if (!estable || Date.now() - ultimo < 3 * 60000) return; // todavía están llegando clips
  const L = fs2.sort((a, b) => a.f.localeCompare(b.f, 'es', { numeric: true })).slice(0, 12);
  for (const x of L) seen.delete(x.p);
  if (L.length === 1) { addOwnVideo(ch, L[0].p, { name: L[0].f, move: true, mode: 'nueva_voz' }); return; }
  const g = path.join(DATA, 'cache', 'unir-' + uid()); fs.mkdirSync(g, { recursive: true });
  const partes = L.map((x, i) => { const d = path.join(g, String(i).padStart(2, '0') + path.extname(x.f).toLowerCase()); try { fs.renameSync(x.p, d); } catch (e) { fs.copyFileSync(x.p, d); fs.rmSync(x.p, { force: true }); } return d; });
  const out = path.join(DATA, 'cache', 'montaje-' + uid() + '.mp4'); uniendo = true;
  require('./unir').unirClips(partes, out)
    .then(r => { addOwnVideo(ch, out, { name: `Montaje de ${r.clips} clips.mp4`, move: true, mode: 'nueva_voz' }); try { require('./avisos').avisar(`🎞️ Uní ${r.clips} clips de la carpeta "unir" (${ch.name}) en un video de ${Math.round(r.duracion)} s. Ya se está reeditando.`); } catch (e) {} })
    .catch(e => { console.log('[Unir carpeta] ' + e.message); try { require('./avisos').avisar('⚠️ No pude unir los clips de la carpeta "unir": ' + e.message); } catch (x) {} })
    .finally(() => { uniendo = false; fs.rmSync(g, { recursive: true, force: true }); });
}

// Registra un video propio para reeditar (desde la bandeja o subido en el panel).
function addOwnVideo(ch, file, { name, move, mode } = {}) {
  const dir = path.join(DATA, 'originales'); fs.mkdirSync(dir, { recursive: true });
  const dest = path.join(dir, uid() + path.extname(file).toLowerCase());
  if (move) { try { fs.renameSync(file, dest); } catch (e) { fs.copyFileSync(file, dest); fs.rmSync(file, { force: true }); } }
  else fs.renameSync(file, dest);
  let title = String(name || '').replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
  // Nombres automáticos (Facebook/TikTok/WhatsApp: "AQMAfOm7Jn...", "VID-2026..."): se cambian por uno legible.
  if (!title || /^\S{20,}$/.test(title.replace(/ /g, '')) && !/[aeiou]{2}.*[aeiou]{2}/i.test(title.slice(0, 12)) || /^(vid|video|img|snaptik|ssstik)\s*\d/i.test(title))
    title = 'Video subido el ' + new Date().toLocaleDateString('es', { day: '2-digit', month: '2-digit' }) + ' ' + new Date().toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' });
  const j = newJob(ch, { kind: 'reedit', source: dest, mode: mode || ch.reeditMode || 'mejorar', title, topic: title, publishDate: nextFreeDate(ch) });
  loop();
  return j;
}

// Producción continua: mantiene la cola llena para los próximos días, todo el día.
function keepBuffer() {
  const s = db.settings;
  // 🏭 Si hay un canal "listo para recibir", la fábrica viral produce siempre, aunque la producción
  // continua general esté apagada o el canal se activara antes de esta versión.
  const viralOn = db.channels.some(c => c.active && c.recibeVirales);
  if (!(s.continuous || s.agenda || viralOn) || state.running || db.jobs.some(j => j.status === 'cola')) return;
  for (let k = 0; k <= (s.bufferDays ?? 1); k++) if (plan(addDays(day(), k))) break;
  loop();
}

// 🏭 Fábrica viral: crea UN short cada 10 minutos (configurable), repartido por turnos entre los
// canales "listo para recibir". Cada short se publica solo a la hora de su canal (lo hace publish.js).
// No depende de la agenda general ni de que otros canales tengan trabajos en cola.
const EN_VUELO = ['cola', 'produciendo', 'elegir', 'revisar', 'aprobado'];
function viralKeep(force) {
  // 🛑 Interruptor de seguridad: la fábrica viral solo produce si está ACTIVADA a propósito.
  // Por defecto queda en pausa (no gasta ElevenLabs ni imágenes) hasta que el motor ilustrado esté listo.
  if (db.settings.viralActivo !== true) return false;
  const activos = db.channels.filter(c => c.active && c.recibeVirales);
  if (!activos.length) return false;
  // El proyecto viral es 100% automático: no se pausa para elegir voces y se aprueba solo.
  let chg = false;
  for (const ch of activos) {
    if (ch.askVoices !== false) { ch.askVoices = false; chg = true; }
    if (ch.autoApprove !== true) { ch.autoApprove = true; chg = true; }
  }
  if (chg) saveAll.channels();
  // No apilar: si ya hay shorts virales esperando en la cola, no se crean más (la fábrica se auto-regula
  // según lo que tarde cada video en hacerse). Así nunca se juntan 12 sin hacer.
  const maxCola = Math.max(1, +db.settings.viralColaMax || 2);
  const enCola = db.jobs.filter(j => j.viral && j.status === 'cola' && !j.recopId).length;
  if (enCola >= maxCola) return false;
  // Ritmo: un video cada 15 minutos (ajustable con viralCadaMin). Si un video tarda más, el siguiente entra al terminar.
  const cadaMs = Math.max(1, +db.settings.viralCadaMin || 15) * 60000;
  if (!force && Date.now() - (+db.settings.viralLast || 0) < cadaMs) return false;
  // Tope de seguridad: no acumular demasiados shorts sin publicar por canal (no llenar el disco).
  const maxStock = Math.max(3, +db.settings.viralMaxStock || 60);
  // Turno: el canal activo que lleva más tiempo sin crear un short y que no pasó su tope.
  const cand = activos.map(ch => ({
    ch,
    stock: db.jobs.filter(j => j.viral && j.channelId === ch.id && !j.recopId && EN_VUELO.includes(j.status)).length,
    ult: db.jobs.filter(j => j.viral && j.channelId === ch.id).map(j => j.created).sort().at(-1) || '',
  })).filter(x => x.stock < maxStock).sort((a, b) => String(a.ult).localeCompare(String(b.ult)));
  if (!cand.length) return false;
  const ch = cand[0].ch;
  newJob(ch, { viral: true, publishDate: nextFreeDate(ch) }); // publishDate = primer día con hueco; la hora la pone el canal
  db.settings.viralLast = Date.now(); saveAll.settings();
  loop();
  return true;
}

// Revisa cada minuto si ya es la hora de la producción nocturna.
function startScheduler() {
  // Al arrancar/reiniciar, ningún video puede estar "produciendo" de verdad: los que quedaron a medias
  // (por un reinicio o un cuelgue) vuelven a la cola para que se terminen en vez de quedar atascados.
  const zombies = db.jobs.filter(x => x.status === 'produciendo');
  if (zombies.length) { for (const x of zombies) { x.status = 'cola'; x.progress = 0; x.notBefore = 0; } saveAll.jobs(); }
  state.running = false; state.current = null;
  // 🛑 Si la fábrica viral está en pausa, BORRA los shorts virales que nunca llegaron a hacerse
  // (no tienen video = no gastaron crédito). Deja solo los videos reales ya producidos/publicados.
  if (db.settings.viralActivo !== true) {
    let quitados = 0;
    for (let i = db.jobs.length - 1; i >= 0; i--) {
      const j = db.jobs[i];
      if (j.viral && j.kind !== 'anim' && !j.result && j.status !== 'publicado') { db.jobs.splice(i, 1); quitados++; }
    }
    if (quitados) { saveAll.jobs(); console.log('[Viral] Fábrica en pausa: ' + quitados + ' shorts sin hacer borrados (no gastaron crédito).'); }
  }
  setInterval(() => { try { scanInbox(); } catch (e) { console.log('[Bandeja] ' + e.message); } }, 30 * 1000);
  // 🏭 Fábrica viral: cada minuto mantiene llena la cola de los canales "listo para recibir".
  setInterval(() => { try { viralKeep(); } catch (e) { console.log('[Viral] ' + (e.message || e)); } }, 60 * 1000);
  try { viralKeep(true); } catch (e) {}
  setInterval(() => {
    try { keepBuffer(); } catch (e) {}
    // 🎞️ Arma solo las recopilaciones (video largo) de los canales que ya juntaron 5 min de shorts.
    try { require('./recop').auto().catch(() => {}); } catch (e) {}
    // Si no eliges las voces en 12 horas, sigue solo con las sugeridas (para que la producción no se detenga).
    for (const x of db.jobs.filter(x => x.status === 'elegir' && x.eligeDesde && Date.now() - x.eligeDesde > 12 * 3600000)) { x.status = 'cola'; x.log.push('Pasaron 12 horas sin elegir voces: sigo con las sugeridas'); saveAll.jobs(); }
    if (db.jobs.some(x => x.status === 'cola')) loop();
  }, 10 * 60 * 1000);
  setInterval(() => {
    const s = db.settings, now = new Date(), hm = now.toTimeString().slice(0, 5), today = day(now);
    if (!s.nightly.enabled || s.lastPlanned === today || hm < s.nightly.time) return;
    s.lastPlanned = today; saveAll.settings();
    // Antes del mediodía se prepara lo de hoy; si la hora elegida es de tarde/noche, lo de mañana.
    plan(s.nightly.time < '12:00' ? today : addDays(today, 1));
    loop();
  }, 60 * 1000);
  loop();
}

module.exports = { state, newJob, loop, plan, viralKeep, startScheduler, writeTexts, addOwnVideo, nextFreeDate, INBOX };
