// Motor de dibujo vectorial estilo "rey Midas": contornos negros gruesos, formas planas,
// personaje de silueta redondeada tipo campana, escenarios clásicos ilustrados.
// Cada asset es una función que devuelve SVG; se componen en escenas.
const OUT = '#14121a';      // contorno oscuro grueso
const SW = 7;               // grosor de contorno base
const PAL = {
  robe: '#2f55a4', robeDark: '#24418079', gold: '#f3c53b', goldDark: '#d99a24',
  skin: '#e7b58a', skinSh: '#d79a6f', white: '#f4efe6', beard: '#9c6a3f',
  wall: '#b5572f', wallDark: '#8f3f22', wallLite: '#c9683b', floor: '#e4c38e',
  curtain: '#9e1f33', curtainDark: '#7a142440', col: '#efe4cf', colSh: '#d8c7a8',
  candle: '#ffe08a', flame: '#ffcf5e', apple: '#d33a33', grape: '#7b4b9e',
  bread: '#caa15a', wine: '#8e1f3a', jug: '#b5651f', green: '#3f9b57', greenDk: '#2f7a44',
  sky1: '#ffd9a0', sky2: '#f4a06b', sky3: '#6d6aa8', hill: '#8a9bbf', hillDk: '#6f82aa',
  stone: '#e9ddc4', cloud: '#fff4e0', water: '#5aa9d6',
};
const stk = (w = SW) => `stroke="${OUT}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"`;

// ---- Personaje: rey de silueta "campana" ----
function king({ x = 540, y = 1180, s = 1, expr = 'neutral', arm = 0, gold = false, blink = false, armL = 12, armR = 12, tilt = 0, bob = 0, hideL = false, hideR = false, browR = 0, talk = 0 } = {}) {
  const bodyFill = gold ? PAL.gold : PAL.robe;
  // ojos según expresión
  const eye = blink ? `<path d="M-34 -6 h20" ${stk(5)} fill="none"/><path d="M14 -6 h20" ${stk(5)} fill="none"/>`
    : expr === 'sad' ? `<path d="M-34 -8 q10 -8 20 0" ${stk(5)} fill="none"/><path d="M14 -8 q10 -8 20 0" ${stk(5)} fill="none"/>`
    : expr === 'happy' ? `<path d="M-36 -4 q10 9 22 0" ${stk(5)} fill="none"/><path d="M14 -4 q10 9 22 0" ${stk(5)} fill="none"/>`
    : `<circle cx="-24" cy="-6" r="6.5" fill="${OUT}"/><circle cx="24" cy="-6" r="6.5" fill="${OUT}"/>`;
  const mouth = talk > 0.4 ? `<ellipse cx="0" cy="34" rx="${(13 + talk * 11).toFixed(1)}" ry="${(8 + talk * 14).toFixed(1)}" fill="${PAL.wallDark}" ${stk(5)}/>`
    : expr === 'sad' ? `<path d="M-16 34 q16 -14 32 0" ${stk(5)} fill="none"/>`
    : expr === 'happy' ? `<path d="M-18 26 q18 20 36 0" ${stk(5)} fill="${PAL.wallDark}"/>`
    : `<path d="M-14 30 q14 10 28 0" ${stk(5)} fill="none"/>`;
  return `<g transform="translate(${x} ${y + bob}) scale(${s})">
    <!-- cuerpo campana -->
    <path d="M-150 150 C-150 20 -95 -70 0 -70 C95 -70 150 20 150 150 Z" fill="${bodyFill}" ${stk(8)}/>
    <!-- franja dorada central y cinturón -->
    <rect x="-16" y="-55" width="32" height="205" fill="${PAL.gold}" ${stk(5)}/>
    <rect x="-150" y="70" width="300" height="34" fill="${PAL.gold}" ${stk(6)} rx="6"/>
    <!-- cuello/collar blanco -->
    <path d="M-52 -58 L0 -18 L52 -58 L40 -78 L-40 -78 Z" fill="${PAL.white}" ${stk(6)}/>
    <!-- brazos (pivote en el hombro, se mueven con armL/armR; se ocultan con hideL/hideR para dibujar un brazo que alcanza) -->
    ${hideL ? '' : `<g transform="translate(-126 -4) rotate(${-armL})"><path d="M0 0 q-40 16 -34 74 q20 16 44 -2 L14 8 Z" fill="${bodyFill}" ${stk(7)}/>
      <circle cx="-16" cy="76" r="19" fill="${gold ? PAL.gold : PAL.skin}" ${stk(6)}/></g>`}
    ${hideR ? '' : `<g transform="translate(126 -4) rotate(${armR})"><path d="M0 0 q40 16 34 74 q-20 16 -44 -2 L-14 8 Z" fill="${bodyFill}" ${stk(7)}/>
      <circle cx="16" cy="76" r="19" fill="${gold ? PAL.gold : PAL.skin}" ${stk(6)}/></g>`}
    <!-- cabeza (se inclina con tilt) -->
    <g transform="rotate(${tilt} 0 -60)">
    <circle cx="0" cy="-108" r="70" fill="${PAL.skin}" ${stk(8)}/>
    <g transform="translate(0 -104)">
      <path d="M-38 ${-26 - browR} q14 -8 28 -2" ${stk(5)} fill="none"/><path d="M10 ${-26 - browR} q14 -6 28 2" ${stk(5)} fill="none"/>
      ${eye}${mouth}
      <path d="M-70 6 q70 70 140 0 q-4 54 -70 54 q-66 0 -70 -54 Z" fill="${PAL.beard}" ${stk(6)}/>
      <path d="M-20 10 q20 14 40 0" ${stk(4)} fill="none"/>
    </g>
    <g transform="translate(0 -168)">
      <path d="M-58 20 L-58 -6 L-34 16 L-14 -18 L0 12 L14 -18 L34 16 L58 -6 L58 20 Z" fill="${PAL.gold}" ${stk(7)}/>
      <rect x="-58" y="18" width="116" height="16" fill="${PAL.goldDark}" ${stk(6)} rx="4"/>
      <circle cx="-34" cy="12" r="5" fill="${PAL.apple}"/><circle cx="0" cy="8" r="5" fill="${PAL.green}"/><circle cx="34" cy="12" r="5" fill="${PAL.wine}"/>
    </g>
    </g>
  </g>`;
}

// Figura divina (Dioniso): brilla con rayos, flota arriba
function deity(x, y, s = 1, f = 0) {
  let rays = '';
  for (let a = 0; a < 360; a += 30) { const r = a * Math.PI / 180, ln = 120 + Math.sin(f * 0.2 + a) * 18; rays += `<line x1="0" y1="0" x2="${Math.cos(r) * ln}" y2="${Math.sin(r) * ln}" stroke="#fff6cf" stroke-width="10" opacity="0.5"/>`; }
  return `<g transform="translate(${x} ${y}) scale(${s})">
    <circle cx="0" cy="0" r="150" fill="#fff3b0" opacity="0.30"/>
    <g>${rays}</g>
    <path d="M-60 120 Q-70 -10 0 -40 Q70 -10 60 120 Z" fill="${PAL.white}" ${stk(7)}/>
    <path d="M-60 120 Q0 100 60 120 L60 150 Q0 170 -60 150 Z" fill="${PAL.gold}" ${stk(6)}/>
    <circle cx="0" cy="-70" r="46" fill="${PAL.skin}" ${stk(7)}/>
    <circle cx="-16" cy="-74" r="5" fill="${OUT}"/><circle cx="16" cy="-74" r="5" fill="${OUT}"/>
    <path d="M-12 -58 q12 8 24 0" ${stk(4)} fill="none"/>
    <path d="M-46 -96 q46 -26 92 0" fill="${PAL.green}" ${stk(5)}/>
    <path d="M-70 10 q-40 -20 -30 -70" ${stk(7)} fill="none"/><path d="M70 10 q40 -20 30 -70" ${stk(7)} fill="none"/>
  </g>`;
}

// ---- Arquitectura interior ----
function greekBorder(w = 1080, y = 0, h = 70) {
  let keys = '';
  const u = 70;
  for (let x = -u; x < w + u; x += u) {
    keys += `<path d="M${x} ${y + 14} h${u * 0.62} v${h * 0.5} h-${u * 0.34} v-${h * 0.24} h${u * 0.12}" fill="none" ${stk(6)}/>`;
  }
  return `<g><rect x="0" y="${y}" width="${w}" height="${h}" fill="${PAL.gold}" ${stk(6)}/>${keys}</g>`;
}
function column(x, top = 90, bot = 1500) {
  const w = 110;
  return `<g>
    <rect x="${x - w / 2}" y="${top}" width="${w}" height="${bot - top}" fill="${PAL.col}" ${stk(7)}/>
    <rect x="${x - w / 2 - 14}" y="${top}" width="${w + 28}" height="40" fill="${PAL.colSh}" ${stk(7)}/>
    <rect x="${x - w / 2 - 14}" y="${bot - 40}" width="${w + 28}" height="40" fill="${PAL.colSh}" ${stk(7)}/>
    ${[0, 1, 2].map(i => `<line x1="${x - 30 + i * 30}" y1="${top + 50}" x2="${x - 30 + i * 30}" y2="${bot - 50}" ${stk(4)}/>`).join('')}
  </g>`;
}
function curtain(x, flip = 1) {
  return `<g transform="translate(${x} 70) scale(${flip} 1)">
    <path d="M0 0 q140 60 90 720 q-60 40 -120 0 L-30 0 Z" fill="${PAL.curtain}" ${stk(7)}/>
    ${[0, 1, 2].map(i => `<path d="M${10 + i * 22} 20 q40 300 10 680" ${stk(4)} fill="none"/>`).join('')}
  </g>`;
}
function candle(x, y) {
  return `<g transform="translate(${x} ${y})">
    <ellipse cx="0" cy="-40" rx="60" ry="80" fill="${PAL.flame}" opacity="0.28"/>
    <rect x="-9" y="0" width="18" height="60" fill="${PAL.candle}" ${stk(5)}/>
    <path d="M0 -26 q-14 10 0 26 q14 -16 0 -26 Z" fill="${PAL.flame}" ${stk(4)}/>
    <rect x="-22" y="58" width="44" height="14" fill="${PAL.goldDark}" ${stk(5)} rx="4"/>
  </g>`;
}
function prop(type, x, y, s = 1, gold = false) {
  const g = (c) => `<g transform="translate(${x} ${y}) scale(${s})">${c}</g>`;
  const G = PAL.gold;
  if (type === 'apple') return g(`<circle cx="0" cy="4" r="30" fill="${gold ? G : PAL.apple}" ${stk(6)}/><path d="M0 -26 q6 -16 20 -18" ${stk(5)} fill="none"/><ellipse cx="18" cy="-30" rx="12" ry="7" fill="${gold ? PAL.goldDark : PAL.green}" ${stk(4)}/>`);
  if (type === 'grape') return g([[0,0],[-18,6],[18,6],[-9,22],[9,22],[0,38]].map(([a,b])=>`<circle cx="${a}" cy="${b}" r="13" fill="${gold ? G : PAL.grape}" ${stk(4)}/>`).join('') + `<path d="M0 -12 q14 -8 10 -22" ${stk(4)} fill="none"/>`);
  if (type === 'bread') return g(`<ellipse cx="0" cy="6" rx="42" ry="22" fill="${gold ? G : PAL.bread}" ${stk(6)}/>${[-20,0,20].map(a=>`<line x1="${a-8}" y1="-6" x2="${a+8}" y2="-14" ${stk(4)}/>`).join('')}`);
  if (type === 'wine') return g(`<path d="M-20 -34 L20 -34 Q22 -2 0 2 Q-22 -2 -20 -34 Z" fill="${gold ? G : PAL.wine}" ${stk(5)}/><rect x="-4" y="2" width="8" height="34" fill="${gold ? PAL.goldDark : PAL.stone}" ${stk(4)}/><rect x="-18" y="36" width="36" height="8" fill="${gold ? PAL.goldDark : PAL.stone}" ${stk(4)} rx="3"/>`);
  if (type === 'jug') return g(`<path d="M-26 -20 Q-34 30 0 36 Q34 30 26 -20 Q0 -34 -26 -20 Z" fill="${PAL.jug}" ${stk(6)}/><path d="M24 -8 q24 4 10 30" ${stk(6)} fill="none"/><rect x="-16" y="-30" width="32" height="14" fill="${PAL.jug}" ${stk(5)} rx="4"/>`);
  return '';
}
function throneWall(w = 1080, h = 1920) {
  return `<defs><linearGradient id="wg" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${PAL.wallLite}"/><stop offset="1" stop-color="${PAL.wallDark}"/></linearGradient>
    <radialGradient id="halo" cx="0.5" cy="0.42" r="0.6"><stop offset="0" stop-color="#ffdf9e" stop-opacity="0.5"/><stop offset="1" stop-color="#ffdf9e" stop-opacity="0"/></radialGradient></defs>
    <rect x="0" y="0" width="${w}" height="${h}" fill="url(#wg)"/>
    <!-- arco/nicho central -->
    <path d="M300 1500 L300 640 Q540 420 780 640 L780 1500 Z" fill="${PAL.wallDark}" ${stk(8)}/>
    <ellipse cx="540" cy="820" rx="560" ry="520" fill="url(#halo)"/>`;
}
function floorTiles(w = 1080, yTop = 1500, h = 420) {
  let t = `<rect x="0" y="${yTop}" width="${w}" height="${h}" fill="${PAL.floor}" ${stk(6)}/>`;
  for (let i = -2; i < 10; i++) t += `<line x1="${i * 160}" y1="${yTop}" x2="${i * 160 - 260}" y2="${yTop + h}" ${stk(4)}/>`;
  for (let j = 1; j < 4; j++) t += `<line x1="0" y1="${yTop + j * 110}" x2="${w}" y2="${yTop + j * 110}" ${stk(4)}/>`;
  return t;
}
function ledge(w = 1080, y = 1430) {
  return `<rect x="-20" y="${y}" width="${w + 40}" height="36" fill="${PAL.curtain}" ${stk(6)}/><rect x="-20" y="${y + 30}" width="${w + 40}" height="22" fill="${PAL.curtainDark}"/>`;
}

// ---- Exteriores ----
function skyDusk(w = 1080, h = 1200) {
  return `<defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="${PAL.sky1}"/><stop offset="0.5" stop-color="${PAL.sky2}"/><stop offset="1" stop-color="${PAL.sky3}"/></linearGradient>
    <radialGradient id="sun" cx="0.5" cy="0.35" r="0.5"><stop offset="0" stop-color="#fff3c4" stop-opacity="0.95"/><stop offset="1" stop-color="#fff3c4" stop-opacity="0"/></radialGradient></defs>
    <rect x="0" y="0" width="${w}" height="${h}" fill="url(#sky)"/>`;
}
function sun(cx = 540, cy = 430, r = 90, rays = true) {
  let ray = '';
  if (rays) for (let a = 0; a < 360; a += 22.5) { const rad = a * Math.PI / 180; ray += `<line x1="${cx}" y1="${cy}" x2="${cx + Math.cos(rad) * 520}" y2="${cy + Math.sin(rad) * 520}" stroke="#fff6d0" stroke-width="18" opacity="0.18"/>`; }
  return `<g>${ray}<circle cx="${cx}" cy="${cy}" r="${r + 60}" fill="url(#sun)"/><circle cx="${cx}" cy="${cy}" r="${r}" fill="#ffe9a3" ${stk(6)}/></g>`;
}
function hills(w = 1080, y = 980) {
  return `<path d="M0 ${y} Q270 ${y - 120} 540 ${y - 40} T1080 ${y - 80} L1080 1300 L0 1300 Z" fill="${PAL.hillDk}" ${stk(6)}/>
    <path d="M0 ${y + 90} Q320 ${y - 10} 680 ${y + 70} T1080 ${y + 40} L1080 1300 L0 1300 Z" fill="${PAL.hill}" ${stk(6)}/>`;
}
function cypress(x, y, s = 1) { return `<g transform="translate(${x} ${y}) scale(${s})"><path d="M0 -150 Q28 -70 20 40 L-20 40 Q-28 -70 0 -150 Z" fill="${PAL.greenDk}" ${stk(6)}/><rect x="-7" y="36" width="14" height="30" fill="${PAL.jug}" ${stk(5)}/></g>`; }
function tree(x, y, s = 1, gold = false) { const f1 = gold ? PAL.gold : PAL.green, f2 = gold ? PAL.goldDark : PAL.greenDk; return `<g transform="translate(${x} ${y}) scale(${s})"><rect x="-12" y="-40" width="24" height="90" fill="${PAL.jug}" ${stk(6)}/><circle cx="0" cy="-70" r="70" fill="${f1}" ${stk(7)}/><circle cx="-45" cy="-40" r="45" fill="${f2}" ${stk(6)}/><circle cx="45" cy="-40" r="45" fill="${f2}" ${stk(6)}/></g>`; }
function temple(x, y, s = 1) {
  return `<g transform="translate(${x} ${y}) scale(${s})">
    <path d="M-150 -70 L0 -150 L150 -70 Z" fill="${PAL.stone}" ${stk(7)}/>
    <rect x="-150" y="-70" width="300" height="20" fill="${PAL.colSh}" ${stk(6)}/>
    ${[-120,-60,0,60,120].map(cx=>`<rect x="${cx-14}" y="-50" width="28" height="120" fill="${PAL.col}" ${stk(5)}/>`).join('')}
    <rect x="-160" y="70" width="320" height="24" fill="${PAL.colSh}" ${stk(6)}/></g>`;
}
function cityscape(w = 1080, y = 1010) {
  let c = '';
  for (let x = -40; x < w + 40; x += 76) { const hh = 70 + ((x * 37) % 90); c += `<rect x="${x}" y="${y - hh}" width="60" height="${hh + 60}" fill="${PAL.stone}" ${stk(5)}/><rect x="${x + 10}" y="${y - hh + 16}" width="14" height="16" fill="${PAL.sky3}"/><rect x="${x + 34}" y="${y - hh + 16}" width="14" height="16" fill="${PAL.sky3}"/>`; }
  return `<g>${c}</g>`;
}
function river(w = 1080, y = 1300, h = 620) {
  return `<rect x="0" y="${y}" width="${w}" height="${h}" fill="${PAL.water}" ${stk(6)}/>${[0,1,2,3].map(i=>`<path d="M${120+i*260} ${y+70+i*120} q60 -18 120 0 q60 18 120 0" stroke="#fff" stroke-width="7" fill="none" opacity="0.5" stroke-linecap="round"/>`).join('')}`;
}
// chispa/brillo de "oro"
function spark(x, y, s = 1) { return `<g transform="translate(${x} ${y}) scale(${s})"><path d="M0 -16 L4 -4 L16 0 L4 4 L0 16 L-4 4 L-16 0 L-4 -4 Z" fill="#fff7cf" ${stk(3)}/></g>`; }

// Brazo que se ESTIRA del hombro (x1,y1) a la mano (x2,y2): manga con contorno + mano.
function limb(x1, y1, x2, y2, w = 38, fill = PAL.robe, gold = false) {
  return `<g>
    <line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${OUT}" stroke-width="${w + 10}" stroke-linecap="round"/>
    <line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${fill}" stroke-width="${w}" stroke-linecap="round"/>
    <circle cx="${x2}" cy="${y2}" r="23" fill="${gold ? PAL.gold : PAL.skin}" ${stk(6)}/></g>`;
}
// Orbe divino del "don": pulsa y lanza rayos (viaja de la mano del dios a las del rey).
function orb(x, y, r = 42, f = 0) {
  const p = (1 + Math.sin(f * 0.35) * 0.09).toFixed(3);
  let rays = '';
  for (let a = 0; a < 360; a += 45) { const rad = a * Math.PI / 180; rays += `<line x1="${x}" y1="${y}" x2="${(x + Math.cos(rad) * r * 2.3).toFixed(1)}" y2="${(y + Math.sin(rad) * r * 2.3).toFixed(1)}" stroke="#fff6cf" stroke-width="7" opacity="0.55"/>`; }
  return `<g>${rays}<circle cx="${x}" cy="${y}" r="${(r * 1.9).toFixed(1)}" fill="#fff3b0" opacity="0.32"/><circle cx="${x}" cy="${y}" r="${(r * p).toFixed(1)}" fill="${PAL.gold}" ${stk(5)}/><circle cx="${(x - r * 0.3).toFixed(1)}" cy="${(y - r * 0.3).toFixed(1)}" r="${(r * 0.3).toFixed(1)}" fill="#fff7cf"/></g>`;
}

module.exports = { OUT, SW, PAL, stk, king, deity, greekBorder, column, curtain, candle, prop, throneWall, floorTiles, ledge,
  skyDusk, sun, hills, cypress, tree, temple, cityscape, river, spark, limb, orb };
