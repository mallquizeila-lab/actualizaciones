// Genera un video ilustrado (estilo "rey Midas" aprobado) a partir de un AUDIO que sube el usuario.
// No gasta créditos: todo el dibujo es por código. Sincroniza las escenas con las pausas de la voz
// y mueve la boca del personaje mientras habla. Rasteriza con el navegador del sistema (browser.js).
const fs = require('fs'), path = require('path');
const { execFile } = require('child_process');
const { ff, secs } = require('../util');
const browser = require('./browser');

const FPS = 30, W = 1080, H = 1920;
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

function paginaHTML(scenes, sil, dur, actorKind) {
  const anim = `
const W=${W},H=${H},FPS=${FPS},DUR=${dur};
const ACTOR=${JSON.stringify(actorKind || 'joven')};
const SCENES=${JSON.stringify(scenes)};
const SIL=${JSON.stringify(sil.map(s => [s.s, s.e]))};
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const ease=t=>t<.5?2*t*t:1-Math.pow(-2*t+2,2)/2;
const L=(a,b,t)=>a+(b-a)*t;
let _f=0;
function hablando(t){for(const[a,b]of SIL){if(t>=a&&t<=b)return false;}return t<DUR-0.15;}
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
// Narrador: el personaje del tema cuenta la historia, con gestos y la boca moviéndose al hablar.
function escena(S,t){const lc=clamp((t-S.a)/(S.b-S.a),0,1);
  const talk=hablando(t)?(0.5+0.5*Math.abs(Math.sin(_f*1.5))):0;
  const bob=Math.sin(t*2.1)*6,tl=Math.sin(t*0.8)*3;
  const wave=(Math.floor(t)%7===4);const wp=wave?Math.sin(t*7)*18:0;
  const expr=talk>0.4?'neutral':(Math.floor(t)%11<4?'happy':'neutral');
  const yk=S.bg==='dusk'?1330:(S.bg==='bosque'?1290:(S.bg==='espacio'?1270:1230));
  const k=actor(ACTOR,{x:540,y:yk,s:1.28,expr:expr,blink:blinkAt(),bob:bob,tilt:tl,talk:talk,armR:wave?54+wp:14,armL:14,browR:talk>0.5?2:0});
  const amb=S.bg==='throne'?sparks([[540,560,0],[760,720,2],[330,700,4]],0.6):(EXTER[S.bg]?sparks([[200,280,0],[880,340,2],[520,220,4]],0.4):sparks([[160,300,0],[900,320,2]],0.35));
  const pan=(S.bg==='dusk'||S.bg==='bosque')?L(22,-22,ease(lc)):0;
  return cam(fondo(S.bg,t)+amb+k,L(1.02,1.09,ease(lc)),540,yk-40,pan,0);
}
globalThis.renderFrame=function(f){_f=f;const t=f/FPS;const fo=0.3;let out='';
  for(const S of SCENES){if(t<S.a-fo||t>S.b+fo)continue;
    let op=1;if(t<S.a)op=(t-(S.a-fo))/fo;else if(t>S.b)op=1-(t-S.b)/fo;op=clamp(op,0,1);
    out+='<g opacity="'+op.toFixed(3)+'">'+escena(S,clamp(t,S.a,S.b))+'</g>';}
  document.getElementById('stage').innerHTML=out;};
`;
  return `<!doctype html><html><head><meta charset="utf-8"><style>*{margin:0;padding:0}html,body{width:${W}px;height:${H}px;overflow:hidden;background:#000}</style></head>
<body><svg id="svg" xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><rect width="${W}" height="${H}" fill="#111"/><g id="stage"></g></svg>
<script>${drawSrc}
${anim}
</script></body></html>`;
}

// render({audio, outDir, onProgress, titulo, niche}) → {file, cover, dur, actor}
async function render({ audio, outDir, onProgress, titulo, niche }) {
  if (!fs.existsSync(audio)) throw new Error('No encuentro el audio');
  const dur = await secs(audio);
  if (!(dur > 0.5)) throw new Error('El audio es demasiado corto o no se pudo leer');
  const tema = elegirTema((titulo || '') + ' ' + (niche || ''));
  const sil = await silencios(audio).catch(() => []);
  const scenes = escenas(dur, sil, tema.bgs);
  const total = Math.max(1, Math.round(dur * FPS));
  const html = paginaHTML(scenes, sil, dur, tema.actor);
  const frdir = path.join(outDir, 'frames'); fs.rmSync(frdir, { recursive: true, force: true }); fs.mkdirSync(frdir, { recursive: true });
  const b = await browser.abrir({ width: W, height: H, html });
  try {
    for (let f = 0; f < total; f++) {
      await b.frame(f, path.join(frdir, 'f' + String(f).padStart(5, '0') + '.png'));
      if (onProgress && f % 15 === 0) onProgress(Math.round((f / total) * 100));
    }
  } finally { await b.cerrar(); }
  const file = path.join(outDir, 'video.mp4');
  await ff(['-framerate', String(FPS), '-i', path.join(frdir, 'f%05d.png'), '-i', audio,
    '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '20', '-r', String(FPS),
    '-c:a', 'aac', '-b:a', '160k', '-shortest', '-movflags', '+faststart', file]);
  const cover = path.join(outDir, 'cover.jpg');
  await ff(['-ss', String(Math.min(1.2, dur / 2)), '-i', file, '-frames:v', '1', '-vf', 'scale=405:720', cover]).catch(() => {});
  fs.rmSync(frdir, { recursive: true, force: true });
  if (onProgress) onProgress(100);
  return { file, cover: fs.existsSync(cover) ? cover : null, dur, scenes: scenes.length, actor: tema.actor };
}

module.exports = { render, FPS, elegirTema };
