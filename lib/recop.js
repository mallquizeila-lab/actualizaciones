// 🎞️ Recopilaciones: une los shorts YA PUBLICADOS de un canal en un video largo (≥5 min)
// con una portadita entre cada historia, y lo deja listo para publicarse en YouTube.
// No gasta voz ni imágenes: reutiliza los shorts tal cual. El short no se borra, solo queda marcado.
const fs = require('fs'), path = require('path');
const { execFileSync } = require('child_process');
const { DATA, uid, day, slug } = require('./util');
const { db, saveAll } = require('./store');

const FONT = ['/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', '/usr/share/fonts/dejavu/DejaVuSans-Bold.ttf', '/usr/share/fonts/TTF/DejaVuSans-Bold.ttf']
  .find(f => { try { fs.accessSync(f); return true; } catch (e) { return false; } }) || '';
const CARD = 1.4; // duración de cada portada (segundos)
const lock = { on: false };

// Objetivo en segundos (5 min por defecto; se puede ajustar en Ajustes con recopMin en minutos).
const META = () => Math.max(120, Math.min(1200, Math.round((+db.settings.recopMin || 5) * 60)));
// Solo los canales del proyecto viral (entretenimiento), aparte de Yupitok/ProfeTok/etc.
const esViral = ch => !!(ch.entretenimiento || ch.recibeVirales);

function dur(file) {
  try { return parseFloat(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nk=1:nw=1', file]).toString().trim()) || 0; }
  catch (e) { return 0; }
}
// Archivo de video (vertical) de un short.
function fileOf(j) {
  if (!j.result?.dir || !j.result?.files?.youtube) return null;
  const f = path.join(DATA, 'videos', j.result.dir, j.result.files.youtube);
  return fs.existsSync(f) ? f : null;
}
// ¿Short ya publicado y aún no usado en una recopilación?
function esShort(j, chId) {
  return j.channelId === chId && j.kind !== 'recop' && j.viral && !j.recopId && j.result
    && (j.status === 'publicado' || (j.pub && Object.values(j.pub).some(p => p && p.ok)))
    && !!fileOf(j);
}
// La pila de un canal (shorts en orden de publicación). Cachea la duración en j.dur.
function pila(ch) {
  const shorts = db.jobs.filter(j => esShort(j, ch.id))
    .sort((a, b) => String(a.pub?.youtube?.when || a.created).localeCompare(String(b.pub?.youtube?.when || b.created)));
  let changed = false;
  for (const j of shorts) if (!j.dur) { const f = fileOf(j); j.dur = +dur(f).toFixed(2); changed = true; }
  if (changed) saveAll.jobs();
  return { shorts, total: shorts.reduce((t, j) => t + (j.dur || 0), 0) };
}

const fmt = s => { s = Math.round(s); const m = Math.floor(s / 60); return `${m}:${String(s % 60).padStart(2, '0')}`; };
function wrap(s, n) { const w = String(s).split(/\s+/); const L = []; let c = ''; for (const x of w) { if ((c + ' ' + x).trim().length > n && c) { L.push(c); c = x; } else c = (c + ' ' + x).trim(); } if (c) L.push(c); return L.slice(0, 3).join('\n'); }
const titulo = j => String(j.topic || j.title || j.seo?.youtube?.title || 'Historia').replace(/[#|]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 64);

function mkCard(out, textfile) {
  execFileSync('ffmpeg', ['-y', '-f', 'lavfi', '-i', 'color=c=0x0f2419:s=1080x1920:r=30', '-f', 'lavfi', '-i', 'anullsrc=r=44100:cl=stereo',
    '-vf', `drawtext=fontfile=${FONT}:textfile=${textfile}:reload=0:fontcolor=white:fontsize=76:box=1:boxcolor=0x14532d@0.95:boxborderw=46:x=(w-text_w)/2:y=(h-text_h)/2:line_spacing=22`,
    '-t', String(CARD), '-r', '30', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-ar', '44100', '-ac', '2', out], { stdio: 'ignore' });
}
function normalize(inp, out) {
  execFileSync('ffmpeg', ['-y', '-i', inp, '-vf', 'scale=1080:1920:force_original_aspect_ratio=decrease,pad=1080:1920:(ow-iw)/2:(oh-ih)/2,fps=30,setsar=1',
    '-r', '30', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '21', '-c:a', 'aac', '-ar', '44100', '-ac', '2', out], { stdio: 'ignore' });
}

// SEO del video largo: viral y CON EMOJIS.
function recopSEO(ch, shorts, n, caps) {
  const name = ch.name || 'Mi canal';
  const title = `😱 ${name}: ${shorts.length} historias que no vas a creer 🤯 | Recopilación #${n}`.slice(0, 100);
  const chapters = caps.length ? '\n\n⏱️ CAPÍTULOS:\n' + caps.join('\n') : '';
  const desc = `🔥 Recopilación #${n} de ${name}. Junté ${shorts.length} de las mejores historias cortas en un solo video para que lo disfrutes de corrido. 👇 Déjalo de fondo y no te pierdas ninguna. 🍿${chapters}\n\n✅ Suscríbete y activa la campanita 🔔 para más recopilaciones.`;
  const base = ['historias', 'recopilación', 'curiosidades', 'historias reales', 'datos curiosos', String(name).toLowerCase()].filter(Boolean);
  const cap = `🔥 ${shorts.length} historias que no vas a creer 🤯 | Recopilación #${n} de ${name}. Déjalo de fondo 🍿👇`;
  return {
    youtube: { title, description: desc, tags: base, hashtags: ['historias', 'viral', 'recopilacion', 'curiosidades'], alt_titles: [], keywords: base, pinned_comment: '¿Cuál historia te gustó más? 👇🔥' },
    facebook: { caption: cap, hashtags: ['historias', 'viral', 'recopilacion'] },
    tiktok: { caption: cap.slice(0, 150), hashtags: ['historias', 'viral', 'recopilacion', 'parati'] },
  };
}

// Arma el video largo de un canal. auto=true solo arma si ya llegó a la meta (5 min).
async function build(ch, { log = () => {}, auto = false } = {}) {
  if (lock.on) throw new Error('Ya se está armando otra recopilación, espera a que termine');
  const { shorts, total } = pila(ch), meta = META();
  if (!shorts.length) { if (auto) return null; throw new Error('Aún no hay shorts publicados de este canal para unir'); }
  if (total < meta && auto) return null;
  // Toma shorts en orden hasta pasar la meta; si a mano y no llega, toma todos los que haya.
  const use = []; let acc = 0;
  for (const j of shorts) { use.push(j); acc += j.dur || 0; if (acc >= meta) break; }
  if (acc < meta && auto) return null;

  lock.on = true;
  try {
    const n = db.jobs.filter(j => j.channelId === ch.id && j.kind === 'recop').length + 1;
    const dir = `recop_${slug(ch.name || 'canal')}_${n}_${uid().slice(0, 6)}`;
    const outDir = path.join(DATA, 'videos', dir), tmp = path.join(outDir, 'tmp');
    fs.mkdirSync(tmp, { recursive: true });
    log(`Uniendo ${use.length} shorts (~${fmt(acc)}) de «${ch.name}»…`);
    const list = [], caps = []; let tsec = 0;
    for (let i = 0; i < use.length; i++) {
      const j = use[i], tf = path.join(tmp, `t${i}.txt`);
      fs.writeFileSync(tf, `${i + 1}\n${wrap(titulo(j), 22)}`);
      const card = path.join(tmp, `c${i}.mp4`), norm = path.join(tmp, `n${i}.mp4`);
      mkCard(card, tf); normalize(fileOf(j), norm);
      list.push(card, norm);
      caps.push(`${fmt(tsec)} ${titulo(j)}`);
      tsec += CARD + (j.dur || dur(norm));
    }
    const listFile = path.join(tmp, 'list.txt');
    fs.writeFileSync(listFile, list.map(f => `file '${f.replace(/'/g, "'\\''")}'`).join('\n'));
    const out = path.join(outDir, 'largo.mp4');
    execFileSync('ffmpeg', ['-y', '-f', 'concat', '-safe', '0', '-i', listFile, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '21', '-c:a', 'aac', '-ar', '44100', '-ac', '2', out], { stdio: 'ignore' });
    try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) {}
    const totalSec = Math.round(dur(out));
    const seo = recopSEO(ch, use, n, caps);
    const jobR = {
      id: uid(), channelId: ch.id, kind: 'recop', status: 'aprobado',
      title: seo.youtube.title, topic: `Recopilación #${n}`,
      publishDate: day(), created: new Date().toISOString(),
      horaFija: /^\d\d:\d\d$/.test(ch.times?.largo || '') ? ch.times.largo : (db.settings.recopHora || '21:00'),
      // Se publica en TODAS las redes conectadas del canal (YouTube, Facebook, Instagram…); TikTok queda manual como siempre.
      result: { dir, files: { youtube: 'largo.mp4', social: 'largo.mp4' }, credits: [], aiImages: 0 },
      seo, recopShorts: use.map(j => j.id), recopDur: totalSec, recopN: n,
      log: [`🎞️ Recopilación #${n}: ${use.length} shorts unidos (${fmt(totalSec)}).`],
    };
    db.jobs.push(jobR);
    for (const j of use) j.recopId = jobR.id;
    saveAll.jobs();
    log(`✓ Recopilación #${n} lista (${fmt(totalSec)}). Se publicará en YouTube a las ${jobR.horaFija} (hora Perú).`);
    try { require('./avisos').avisar(`🎞️ ${ch.name}: recopilación #${n} lista (${fmt(totalSec)}), se publicará en YouTube a las ${jobR.horaFija}.`); } catch (e) {}
    return jobR;
  } finally { lock.on = false; }
}

// Datos para el apartado "Recopilaciones" del panel.
function panel() {
  const meta = META();
  return db.channels.filter(esViral).map(ch => {
    const { shorts, total } = pila(ch);
    const recops = db.jobs.filter(j => j.channelId === ch.id && j.kind === 'recop')
      .sort((a, b) => (b.recopN || 0) - (a.recopN || 0))
      .map(j => ({ id: j.id, n: j.recopN, dur: j.recopDur || 0, title: j.title, status: j.status, count: (j.recopShorts || []).length, date: j.publishDate, yt: j.pub?.youtube?.ok ? (j.pub.youtube.url || '') : '' }));
    return {
      id: ch.id, name: ch.name || 'Canal', meta, totalSec: Math.round(total), count: shorts.length, listo: total >= meta,
      shorts: shorts.slice(0, 12).map(j => ({ id: j.id, t: titulo(j), dur: Math.round(j.dur || 0) })),
      recops,
    };
  });
}

// Lo llama el programador: arma solo las que ya llegaron a 5 min.
async function auto(log = () => {}) {
  if (db.settings.recopAuto === false || lock.on) return;
  for (const ch of db.channels) {
    if (!ch.active || !esViral(ch)) continue;
    try { const { total } = pila(ch); if (total >= META()) await build(ch, { auto: true, log }); }
    catch (e) { console.log('[Recop] ' + (e.message || e)); }
  }
}

module.exports = { build, pila, panel, auto, META, fmt };
