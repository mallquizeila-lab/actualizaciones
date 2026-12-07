// Genera un video ilustrado (estilo "rey Midas" aprobado) a partir de un AUDIO que sube el usuario.
// No gasta créditos: todo el dibujo es por código. Sincroniza las escenas con las pausas de la voz
// y mueve la boca del personaje mientras habla. Rasteriza con el navegador del sistema (browser.js).
const fs = require('fs'), path = require('path');
const { execFile, spawn } = require('child_process');
const { ff, secs } = require('../util');
const browser = require('./browser');

// 24 fps: suficiente para animación ilustrada y ~20% menos cuadros que renderizar (más rápido, menos riesgo de agotar el tiempo).
const FPS = 24, W = 1080, H = 1920;
const drawSrc = fs.readFileSync(path.join(__dirname, 'draw.js'), 'utf8').replace(/module\.exports[\s\S]*$/, '');

// Detecta los silencios de la voz para cortar escenas y animar la boca.
function silencios(audio) {
  return new Promise(res => {
    execFile('ffmpeg', ['-i', audio, '-af', 'silencedetect=noise=-30dB:d=0.3', '-f', 'null', '-'], { maxBuffer: 1 << 26 }, (e, so, se) => {
      const t = String(se || ''); const out = []; let ini = null;
      for (const m of t.matchAll(/silence_start:\s*([0-9.]+)/g)) out.push({ s: parseFloat(m[1]), e: null });
      let i = 0; for (const m of t.matchAll(/silence_end:\s*([0-9.]+)/g)) { if (out[i]) out[i].e = parseFloat(m[1]); i++; }
      res(out.filter(x => x.e != null && x.e > x.s));
    });
  });
}

// Elige PERSONAJE + ESCENARIOS según el tema (título del audio + nicho del canal). Sin IA, sin créditos.
function sinAcentos(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''); }
const TEMAS = [
  { actor: 'rey', bgs: ['throne', 'dusk'], k: ['rey', 'reina', 'mito', 'leyenda', 'dios', 'diosa', 'imperio', 'antigu', 'historia', 'faraon', 'griego', 'romano', 'medieval', 'castillo', 'guerra', 'batalla', 'civilizacion', 'rey midas', 'troya'] },
  { actor: 'sabio', bgs: ['lab', 'biblio'], k: ['ciencia', 'cientif', 'experiment', 'quimic', 'fisica', 'biolog', 'cerebro', 'cuerpo', 'salud', 'medic', 'celula', 'adn', 'estudio', 'invent', 'descubri', 'energia', 'genio', 'matematic', 'tecnolog'] },
  { actor: 'astronauta', bgs: ['espacio'], k: ['espacio', 'universo', 'planeta', 'estrella', 'galaxia', 'agujero negro', 'astronaut', 'nasa', 'luna', 'marte', 'cosmos', 'cometa', 'sistema solar', 'nave', 'extraterrestre', 'alien', 'ovni'] },
  { actor: 'sombra', bgs: ['bosque', 'night'], k: ['misterio', 'terror', 'miedo', 'paranormal', 'fantasma', 'oscuro', 'crimen', 'asesin', 'leyenda urbana', 'maldic', 'escalofri', 'aterrad', 'suspenso', 'desaparici', 'embrujad'] },
  { actor: 'criatura', bgs: ['bosque', 'dusk'], k: ['animal', 'perro', 'gato', 'mascota', 'naturaleza', 'selva', 'ave', 'pajaro', 'insecto', 'oceano', 'pez', 'tiburon', 'leon', 'tigre', 'elefante', 'abeja', 'reno', 'tucan', 'anaconda'] },
  { actor: 'reportera', bgs: ['biblio', 'dusk'], k: ['noticia', 'curiosidad', 'sabias que', 'top ', 'ranking', 'mundo', 'pais', 'ciudad', 'record', 'increible', 'el mas', 'la mas', 'datos'] },
];
function elegirTema(texto) {
  const t = sinAcentos(texto); let best = null, bn = 0;
  for (const T of TEMAS) { let n = 0; for (const w of T.k) if (t.includes(w)) n++; if (n > bn) { bn = n; best = T; } }
  return best || { actor: 'joven', bgs: ['biblio', 'dusk', 'throne'] };
}

// Emojis virales: por lo que se dice en cada frase (local, sin IA ni créditos) + uno de énfasis por escena.
const EMOJI_MAP = [
  [/guerra|batalla|soldad|espada|ejercito|\barma|pele|combat/, '⚔️'],
  [/\brey\b|reina|coron|trono|imperi|monarc|principe|princesa|castillo/, '👑'],
  [/muert|murio|cadaver|tumba|morir|falleci/, '💀'],
  [/miedo|terror|aterr|fantasma|espant|escalofri|horror|susto|maldi/, '😱'],
  [/amor|corazon|enamor|\bbeso|romanc|querer/, '❤️'],
  [/dinero|\boro\b|rico|millon|tesoro|fortuna|riqueza|moneda/, '💰'],
  [/secreto|misterio|oculto|enigma|nadie sab/, '🤫'],
  [/fuego|incendi|llama|quem|ardi|volcan/, '🔥'],
  [/\bmar\b|oceano|\brio\b|\bola|tormenta|lluvia|naveg/, '🌊'],
  [/noche|luna|estrella fugaz|oscur/, '🌙'],
  [/leon/, '🦁'], [/perro|lobo/, '🐺'], [/gato\b|felin/, '🐱'], [/serpiente|anaconda|viboral/, '🐍'], [/ave\b|pajaro|aguila|tucan/, '🦅'], [/animal|bestia|criatura|selva/, '🐾'],
  [/espacio|planeta|universo|galaxia|cosmos|marte|agujero negro|estrella/, '🪐'], [/nave|cohete|astronaut|nasa/, '🚀'],
  [/ciencia|experiment|quimic|laboratorio|cientif/, '🧪'], [/cerebro|mente|inteligen|pensar/, '🧠'],
  [/increible|asombros|sorprend|impresion|\bwow|jamas/, '😮'],
  [/peligro|cuidado|advert|amenaza|riesgo/, '⚠️'],
  [/siglo|antigu|historia|hace.*años|epoca/, '⏳'],
  [/victoria|triunf|\bgano|ganar|campeon|exito|logr/, '🏆'],
  [/feliz|alegr|celebr|fiesta|sonri/, '🎉'],
  [/triste|llor|dolor|\bpena|sufri/, '😢'],
  [/rayo|trueno|electric|energia|poder/, '⚡'],
  [/diamante|\bjoya|brillant/, '💎'],
];
const GEN_EMO = ['🔥', '😱', '👀', '✨', '💥', '🤯', '🙌', '😮'];

// Subtítulos que salen CONFORME se narra: arma trozos cortos (máx ~5 palabras / ~2.4 s) con los tiempos
// por palabra de Groq. Si no hay palabras, reparte cada frase en el tiempo. Así nunca sale todo el texto junto.
function hacerSubs(palabras, frases) {
  const MAXW = 5, MAXDUR = 2.4, GAP = 0.55;
  let words = [];
  if (palabras && palabras.length) words = palabras.map(w => ({ t: w.texto, a: +w.inicio, b: +w.fin })).filter(w => w.t);
  else if (frases && frases.length) {
    for (const f of frases) { const ws = String(f.texto).split(/\s+/).filter(Boolean); const d = (f.fin - f.inicio) / Math.max(1, ws.length);
      ws.forEach((w, i) => words.push({ t: w, a: +f.inicio + i * d, b: +f.inicio + (i + 1) * d })); }
  }
  if (!words.length) return [];
  const subs = []; let cur = [];
  const push = () => { if (cur.length) { subs.push([+cur[0].a.toFixed(2), +cur[cur.length - 1].b.toFixed(2), cur.map(w => w.t).join(' ')]); cur = []; } };
  for (const w of words) {
    if (cur.length) { const gap = w.a - cur[cur.length - 1].b; if (cur.length >= MAXW || (w.b - cur[0].a) > MAXDUR || gap > GAP) push(); }
    cur.push(w);
    if (/[.?!…]$/.test(w.t)) push();   // corta al terminar una oración
  }
  push();
  return subs;
}
function emojisDe(frases, scenes) {
  const ev = [];
  if (frases) for (const f of frases) { const t = sinAcentos(f.texto); for (const [re, em] of EMOJI_MAP) if (re.test(t)) { ev.push([+(+f.inicio + 0.18).toFixed(2), em]); break; } }
  scenes.forEach((S, i) => ev.push([+(S.a + 0.08).toFixed(2), GEN_EMO[i % GEN_EMO.length]])); // énfasis al cambiar de escena
  let i = 0;
  return ev.sort((a, b) => a[0] - b[0]).map(([t0, em]) => {
    const side = i % 2, band = i % 3; i++;
    const x = side ? 770 + (i * 37 % 120) : 150 + (i * 53 % 120);   // esquinas superiores (cielo), lejos de cara y subtítulos
    const y = 330 + band * 150 + (i * 29 % 70);
    return [t0, em, x, y];
  });
}

// Reparte el audio en escenas cortando en pausas (mínimo ~2.4 s, máximo ~6 s por escena), rotando los escenarios del tema.
function escenas(dur, sil, bgs) {
  const cortes = [0];
  for (const s of sil) { const mid = (s.s + s.e) / 2; if (mid - cortes[cortes.length - 1] >= 2.4) cortes.push(mid); }
  cortes.push(dur);
  const fin = [];
  for (let i = 0; i < cortes.length - 1; i++) { let a = cortes[i], b = cortes[i + 1];
    while (b - a > 6.2) { fin.push([a, a + 5]); a += 5; } fin.push([a, b]); }
  const BG = (bgs && bgs.length) ? bgs : ['throne', 'dusk'];
  return fin.filter(([a, b]) => b - a > 0.3).map(([a, b], i) => ({ a, b, bg: BG[i % BG.length] }));
}

// Con transcripción: corta las escenas en los límites REALES de las frases habladas (quedan sincronizadas
// con la narración), de ~4.6 s a ~7 s, rotando los escenarios del tema.
function escenasDeFrases(frases, dur, bgs) {
  const BG = (bgs && bgs.length) ? bgs : ['throne', 'dusk'];
  const cortes = [0]; let a = 0;
  for (const f of frases) { if (f.fin - a >= 4.6) { cortes.push(f.fin); a = f.fin; } }
  if (dur - cortes[cortes.length - 1] > 0.6) cortes.push(dur); else cortes[cortes.length - 1] = dur;
  const fin = [];
  for (let i = 0; i < cortes.length - 1; i++) { let s = cortes[i], e = cortes[i + 1];
    while (e - s > 7) { fin.push([s, s + 5.5]); s += 5.5; } fin.push([s, e]); }
  return fin.filter(([s, e]) => e - s > 0.3).map(([s, e], i) => ({ a: s, b: e, bg: BG[i % BG.length] }));
}

function paginaHTML(scenes, sil, dur, actorKind, subs, palabras, emojis) {
  const anim = `
const W=${W},H=${H},FPS=${FPS},DUR=${dur};
const ACTOR=${JSON.stringify(actorKind || 'joven')};
const SCENES=${JSON.stringify(scenes)};
const SIL=${JSON.stringify(sil.map(s => [s.s, s.e]))};
const SUBS=${JSON.stringify((subs || []).map(s => [+(+s[0]).toFixed(2), +(+s[1]).toFixed(2), String(s[2] || '').trim()]).filter(s => s[2]))};
const PALS=${JSON.stringify((palabras || []).map(w => [+(+w.inicio).toFixed(2), +(+w.fin).toFixed(2)]))};
const EMO=${JSON.stringify(emojis || [])};
// Emoji viral: salta (rebota), sube un poco y se desvanece.
function emojiHTML(t){let s='';for(const e of EMO){const dt=t-e[0];if(dt<0||dt>1.7)continue;
  let sc;if(dt<0.28)sc=1.3*ease(dt/0.28);else sc=1.3-0.3*ease(Math.min(1,(dt-0.28)/0.35));
  const up=(46*ease(Math.min(1,dt/1.7))).toFixed(1);
  const op=(dt>1.15?Math.max(0,1-(dt-1.15)/0.55):1).toFixed(2);
  s+='<span style="position:absolute;left:'+e[2]+'px;top:'+(e[3]-up)+'px;font-size:118px;opacity:'+op+';transform:translate(-50%,-50%) scale('+sc.toFixed(2)+');filter:drop-shadow(0 6px 10px rgba(0,0,0,.45))">'+e[1]+'</span>';}
  return s;}
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const ease=t=>t<.5?2*t*t:1-Math.pow(-2*t+2,2)/2;
const L=(a,b,t)=>a+(b-a)*t;
let _f=0;
// Mueve la boca EXACTO cuando se dice cada palabra (si hay transcripción); si no, por los silencios del audio.
function hablando(t){if(PALS.length){for(const[a,b]of PALS){if(t>=a-0.03&&t<=b+0.05)return true;}return false;}for(const[a,b]of SIL){if(t>=a&&t<=b)return false;}return t<DUR-0.15;}
// Subtítulo activo: el trozo corto que se está diciendo en el segundo t (sale conforme se narra).
function subtituloDe(t){let s='';for(const f of SUBS){if(t>=f[0]-0.08&&t<=f[1]+0.18)s=f[2];}return s;}
function cam(inner,z,fx,fy,px,py){px=px||0;py=py||0;return '<g transform="translate('+(fx+px)+' '+(fy+py)+') scale('+z+') translate('+(-fx)+' '+(-fy)+')">'+inner+'</g>';}
function candles(){const fl=(1+Math.sin(_f*0.5)*0.07).toFixed(3);return candle(250,560).replace('<path d="M0 -26','<path transform="translate(0 -26) scale(1 '+fl+') translate(0 26)" d="M0 -26')+candle(830,560);}
function sparks(list,amp){let s='';for(const a of list){const[x,y,ph]=a;const tw=(amp*(0.4+0.6*Math.abs(Math.sin(_f*0.4+ph)))).toFixed(2);s+='<g opacity="'+tw+'">'+spark(x,y,1.3)+'</g>';}return s;}
function blinkAt(){return (Math.floor(_f)%110)<5;}
function fondo(bg,t){
  if(bg==='dusk'){const sun2=sun(720,430,86,true).replace(/opacity="0.18"/g,'opacity="'+(0.12+0.06*Math.sin(_f*0.3)).toFixed(2)+'"');
    return skyDusk()+sun2+hills()+temple(540,760,0.8)+cityscape(1080,1010)+cypress(150,1040,1.2)+tree(930,1030,1.1)+river()+ledge(1080,1500);}
  if(bg==='lab')return labBG();
  if(bg==='biblio')return bibliotecaBG();
  if(bg==='espacio')return espacioBG();
  if(bg==='bosque')return bosqueNocheBG();
  const base=throneWall()+greekBorder(1080,0,72)+column(120)+column(960)+curtain(150,1)+curtain(930,-1)+candles()+floorTiles()+ledge(1080,1480)
    +prop('jug',150,1448,1.1)+prop('bread',320,1456,1.1)+prop('apple',470,1452,1.1)+prop('wine',660,1448,1.0)+prop('grape',820,1452,1.0)+prop('jug',960,1448,1.0);
  if(bg==='night')return base+'<rect x="0" y="0" width="1080" height="1920" fill="#101633" opacity="0.46"/>';
  return base;
}
const EXTER={dusk:1,bosque:1,espacio:1};
// Narrador en 2.5D: el fondo, el personaje y el primer plano van en TRES capas que se mueven a distinta
// velocidad con la cámara (parallax) → sensación de profundidad. Además: sombra en el piso, neblina de
// profundidad y viñeta (ésta se dibuja fija encima del escenario). El personaje cuenta la historia con gestos.
function escena(S,t){const lc=clamp((t-S.a)/(S.b-S.a),0,1);
  const talk=hablando(t)?(0.5+0.5*Math.abs(Math.sin(_f*1.5))):0;
  const bob=Math.sin(t*2.1)*6,tl=Math.sin(t*0.8)*3;
  const wave=(Math.floor(t)%7===4);const wp=wave?Math.sin(t*7)*18:0;
  const expr=talk>0.4?'neutral':(Math.floor(t)%11<4?'happy':'neutral');
  const yk=S.bg==='dusk'?1330:(S.bg==='bosque'?1290:(S.bg==='espacio'?1270:1230));
  const k=actor(ACTOR,{x:540,y:yk,s:1.28,expr:expr,blink:blinkAt(),bob:bob,tilt:tl,talk:talk,armR:wave?54+wp:14,armL:14,browR:talk>0.5?2:0});
  const amb=S.bg==='throne'?sparks([[540,560,0],[760,720,2],[330,700,4]],0.6):(EXTER[S.bg]?sparks([[200,280,0],[880,340,2],[520,220,4]],0.4):sparks([[160,300,0],[900,320,2]],0.35));
  const ext=EXTER[S.bg];
  const punch=1+0.055*Math.exp(-lc*16);          // 💥 golpe de zoom al empezar la escena (efecto viral)
  const z=L(1.03,1.11,ease(lc))*punch;           // la cámara se acerca despacio
  const p=ext?L(30,-30,ease(lc)):L(13,-13,ease(lc)); // y hace paneo (exteriores se mueven más)
  const vy=Math.sin(t*0.5)*5;                     // leve deriva vertical
  const sk=lc<0.14?Math.sin(_f*2.3)*(1-lc/0.14)*4:0; // leve sacudida al cambiar de escena
  const cx=540,cy=yk-40;
  const cool=(S.bg==='espacio'||S.bg==='bosque'||S.bg==='night');
  const sh=(S.bg==='espacio')?'':'<ellipse cx="540" cy="'+(yk+196+bob*0.4).toFixed(1)+'" rx="208" ry="40" fill="#000" opacity="'+(cool?0.17:0.22)+'"/>';
  const veil='<rect x="0" y="0" width="'+W+'" height="'+H+'" fill="url(#'+(cool?'hazeC':'hazeW')+')" opacity="0.13"/>';
  const far=cam(fondo(S.bg,t)+amb,z*0.97,cx,cy,p*0.35,vy*0.3+sk*0.5);  // capa lejana: se mueve poco
  const mid=cam(sh+k,z,cx,cy,p*0.8,vy*0.7+sk);                          // capa media: personaje + su sombra
  const near=cam(frente(S.bg),z*1.07,cx,cy,p*1.6,vy*1.25+sk*1.4);       // capa cercana: se mueve mucho
  return far+veil+mid+near;
}
globalThis.renderFrame=function(f){_f=f;const t=f/FPS;const fo=0.3;let out='';
  for(const S of SCENES){if(t<S.a-fo||t>S.b+fo)continue;
    let op=1;if(t<S.a)op=(t-(S.a-fo))/fo;else if(t>S.b)op=1-(t-S.b)/fo;op=clamp(op,0,1);
    out+='<g opacity="'+op.toFixed(3)+'">'+escena(S,clamp(t,S.a,S.b))+'</g>';}
  document.getElementById('stage').innerHTML=out;
  if(EMO.length){var fx=document.getElementById('fx');if(fx)fx.innerHTML=emojiHTML(t);}
  if(SUBS.length){var sb=document.getElementById('sub');if(sb){var tx=subtituloDe(t);if(sb.textContent!==tx)sb.textContent=tx;
    var fr=null;for(const f of SUBS){if(t>=f[0]-0.08&&t<=f[1]+0.18)fr=f;}var st=fr?t-fr[0]:9;var ps=(st>=0&&st<0.18)?(1+0.12*(1-ease(clamp(st/0.18,0,1)))):1;sb.style.transform='scale('+ps.toFixed(3)+')';}}};
`;
  return `<!doctype html><html><head><meta charset="utf-8"><style>*{margin:0;padding:0}html,body{width:${W}px;height:${H}px;overflow:hidden;background:#000}
body{position:relative;font-family:Arial,Helvetica,sans-serif}
#fx{position:absolute;inset:0;overflow:hidden;pointer-events:none}
#sub{position:absolute;left:7%;right:7%;bottom:9.5%;text-align:center;font-weight:800;font-size:50px;line-height:1.18;color:#fff;letter-spacing:.3px;white-space:pre-wrap;transform-origin:center bottom;
  text-shadow:-2.4px -2.4px 0 #111,2.4px -2.4px 0 #111,-2.4px 2.4px 0 #111,2.4px 2.4px 0 #111,0 2.4px 0 #111,0 -2.4px 0 #111,2.4px 0 0 #111,-2.4px 0 0 #111,0 6px 14px rgba(0,0,0,.6)}</style></head>
<body><svg id="svg" xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
<defs>
  <radialGradient id="vig" cx="0.5" cy="0.46" r="0.72"><stop offset="0.52" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="0.44"/></radialGradient>
  <linearGradient id="hazeW" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe6c0" stop-opacity="0"/><stop offset="0.52" stop-color="#ffe6c0" stop-opacity="0.9"/><stop offset="1" stop-color="#ffe6c0" stop-opacity="0"/></linearGradient>
  <linearGradient id="hazeC" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9fb6e0" stop-opacity="0"/><stop offset="0.5" stop-color="#9fb6e0" stop-opacity="0.9"/><stop offset="1" stop-color="#9fb6e0" stop-opacity="0"/></linearGradient>
</defs>
<rect width="${W}" height="${H}" fill="#111"/><g id="stage"></g><rect width="${W}" height="${H}" fill="url(#vig)"/></svg>
<div id="fx"></div><div id="sub"></div>
<script>${drawSrc}
${anim}
</script></body></html>`;
}

// render({audio, outDir, onProgress, titulo, niche}) → {file, cover, dur, actor}
async function render({ audio, outDir, onProgress, titulo, niche }) {
  if (!fs.existsSync(audio)) throw new Error('No encuentro el audio');
  const dur = await secs(audio);
  if (!(dur > 0.5)) throw new Error('El audio es demasiado corto o no se pudo leer');
  // 👂 "Escucha" el audio: lo transcribe (Groq Whisper, gratis con la clave del usuario) para que el video
  // SIGA lo que dice la voz → subtítulos sincronizados, escena/personaje según el contenido y boca al hablar.
  if (onProgress) onProgress(4);
  let tr = null;
  try { tr = await require('../transcribe').transcribir(audio, () => {}); } catch (e) { tr = null; }
  const frases = (tr && tr.frases && tr.frases.length) ? tr.frases : null;
  const palabras = (tr && tr.palabras && tr.palabras.length) ? tr.palabras : null;
  const contenido = (tr && tr.texto) ? tr.texto : '';
  const tema = elegirTema((contenido + ' ' + (titulo || '') + ' ' + (niche || '')).trim());
  const sil = await silencios(audio).catch(() => []);
  const scenes = frases ? escenasDeFrases(frases, dur, tema.bgs) : escenas(dur, sil, tema.bgs);
  const subs = hacerSubs(palabras, frases);   // subtítulos en trozos cortos, conforme se narra
  const emojis = emojisDe(frases, scenes);
  const total = Math.max(1, Math.round(dur * FPS));
  const html = paginaHTML(scenes, sil, dur, tema.actor, subs, palabras, emojis);
  const file = path.join(outDir, 'video.mp4');
  const b = await browser.abrir({ width: W, height: H, html });
  try {
    // Transmitimos cada cuadro (JPEG) directo a ffmpeg por stdin: NO se guardan miles de imágenes en disco
    // (clave si queda poco espacio) y es más rápido. ffmpeg arma el mp4 con el audio original.
    const ffArgs = ['-y', '-f', 'image2pipe', '-framerate', String(FPS), '-i', 'pipe:0', '-i', audio,
      '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '20', '-r', String(FPS),
      '-c:a', 'aac', '-b:a', '160k', '-shortest', '-movflags', '+faststart', file];
    const enc = spawn('ffmpeg', ffArgs, { stdio: ['pipe', 'ignore', 'pipe'] });
    let ffErr = ''; enc.stderr.on('data', d => { ffErr += d; if (ffErr.length > 8000) ffErr = ffErr.slice(-8000); });
    let ffMuerto = false; enc.stdin.on('error', () => { ffMuerto = true; });
    const done = new Promise((res, rej) => {
      enc.on('error', e => rej(new Error('No pude iniciar ffmpeg: ' + e.message)));
      enc.on('exit', c => c === 0 ? res() : rej(new Error('ffmpeg falló (' + c + '): ' + ffErr.replace(/\s+/g, ' ').trim().slice(-300))));
    });
    done.catch(() => { ffMuerto = true; }); // si ffmpeg muere, dejamos de alimentarlo
    for (let f = 0; f < total && !ffMuerto; f++) {
      const buf = await b.frameBuf(f);
      if (!enc.stdin.write(buf)) await new Promise(r => enc.stdin.once('drain', r)); // respeta la contrapresión
      if (onProgress && f % 15 === 0) onProgress(Math.round((f / total) * 100));
    }
    try { enc.stdin.end(); } catch (e) {}
    await done; // lanza el error de ffmpeg (con su detalle) si algo salió mal
  } finally { await b.cerrar(); }
  const cover = path.join(outDir, 'cover.jpg');
  await ff(['-ss', String(Math.min(1.2, dur / 2)), '-i', file, '-frames:v', '1', '-vf', 'scale=405:720', cover]).catch(() => {});
  if (onProgress) onProgress(100);
  return { file, cover: fs.existsSync(cover) ? cover : null, dur, scenes: scenes.length, actor: tema.actor, guion: contenido, subtitulado: !!frases };
}

module.exports = { render, FPS, elegirTema, paginaHTML, escenas, escenasDeFrases, emojisDe, hacerSubs };
