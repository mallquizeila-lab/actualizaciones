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
// noCrown: dibuja al rey SIN corona (para "colgó su corona").
// point: brazo derecho estirado — 'fwd' (ordena, señala al frente) · 'up' (señala al cielo) · 'none'.
function king({ x = 540, y = 1180, s = 1, expr = 'neutral', arm = 0, gold = false, blink = false, armL = 12, armR = 12, tilt = 0, bob = 0, hideL = false, hideR = false, browR = 0, talk = 0, noCrown = false, point = 'none' } = {}) {
  const bodyFill = gold ? PAL.gold : PAL.robe;
  if (point !== 'none') hideR = true;
  const pointArm = point === 'up' ? limb(120, -6, 150, -290, 34, bodyFill, gold)
    : point === 'fwd' ? limb(120, -6, 300, -24, 34, bodyFill, gold) : '';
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
    ${pointArm}
    <!-- cabeza (se inclina con tilt) -->
    <g transform="rotate(${tilt} 0 -60)">
    <circle cx="0" cy="-108" r="70" fill="${PAL.skin}" ${stk(8)}/>
    <g transform="translate(0 -104)">
      <path d="M-38 ${-26 - browR} q14 -8 28 -2" ${stk(5)} fill="none"/><path d="M10 ${-26 - browR} q14 -6 28 2" ${stk(5)} fill="none"/>
      ${eye}${mouth}
      <path d="M-70 6 q70 70 140 0 q-4 54 -70 54 q-66 0 -70 -54 Z" fill="${PAL.beard}" ${stk(6)}/>
      <path d="M-20 10 q20 14 40 0" ${stk(4)} fill="none"/>
    </g>
    ${noCrown ? '' : `<g transform="translate(0 -168)">
      <path d="M-58 20 L-58 -6 L-34 16 L-14 -18 L0 12 L14 -18 L34 16 L58 -6 L58 20 Z" fill="${PAL.gold}" ${stk(7)}/>
      <rect x="-58" y="18" width="116" height="16" fill="${PAL.goldDark}" ${stk(6)} rx="4"/>
      <circle cx="-34" cy="12" r="5" fill="${PAL.apple}"/><circle cx="0" cy="8" r="5" fill="${PAL.green}"/><circle cx="34" cy="12" r="5" fill="${PAL.wine}"/>
    </g>`}
    </g>
  </g>`;
}

// ---- Personajes variados: misma silueta "campana" + brazos/gestos del rey, con distinta cabeza/atuendo ----
const LOOKS = {
  sabio:     { body: '#e9edf1', accent: '#2a9d8f', cuff: PAL.skin, head: 'humano', hair: '#9aa0a6', beard: '#b9bec4', glasses: true }, // científico/sabio
  joven:     { body: '#2f7d4e', accent: '#eaf3ec', cuff: PAL.skin, head: 'humano', hair: '#6b4a2f' },                                   // narrador/curiosidades
  reportera: { body: '#b4324f', accent: '#f4e9ec', cuff: PAL.skin, head: 'humano', hair: '#2b2320', fem: true },                        // noticias/datos
  criatura:  { body: '#e0883a', accent: '#f6e6cf', cuff: '#e0883a', head: 'animal', ear: '#e0883a', muzzle: '#f8ecd8', nose: '#7a3b2a' },// animales/mascotas
  sombra:    { body: '#2a2440', accent: '#1d1930', cuff: '#2a2440', head: 'hood', glow: '#8fe3ff' },                                    // misterio/terror/leyendas
  astronauta:{ body: '#eef1f5', accent: '#c94f4f', cuff: '#eef1f5', head: 'casco', visor: '#223a67' },                                  // espacio/universo
};
function ojos(expr, blink, glow) {
  if (glow) return `<ellipse cx="-22" cy="-6" rx="10" ry="12" fill="${glow}"/><ellipse cx="22" cy="-6" rx="10" ry="12" fill="${glow}"/><ellipse cx="-22" cy="-6" rx="4" ry="6" fill="${OUT}"/><ellipse cx="22" cy="-6" rx="4" ry="6" fill="${OUT}"/>`;
  return blink ? `<path d="M-34 -6 h20" ${stk(5)} fill="none"/><path d="M14 -6 h20" ${stk(5)} fill="none"/>`
    : expr === 'sad' ? `<path d="M-34 -8 q10 -8 20 0" ${stk(5)} fill="none"/><path d="M14 -8 q10 -8 20 0" ${stk(5)} fill="none"/>`
    : expr === 'happy' ? `<path d="M-36 -4 q10 9 22 0" ${stk(5)} fill="none"/><path d="M14 -4 q10 9 22 0" ${stk(5)} fill="none"/>`
    : `<circle cx="-24" cy="-6" r="6.5" fill="${OUT}"/><circle cx="24" cy="-6" r="6.5" fill="${OUT}"/>`;
}
function boca(expr, talk) {
  return talk > 0.4 ? `<ellipse cx="0" cy="34" rx="${(13 + talk * 11).toFixed(1)}" ry="${(8 + talk * 14).toFixed(1)}" fill="${PAL.wallDark}" ${stk(5)}/>`
    : expr === 'sad' ? `<path d="M-16 34 q16 -14 32 0" ${stk(5)} fill="none"/>`
    : expr === 'happy' ? `<path d="M-18 26 q18 20 36 0" ${stk(5)} fill="${PAL.wallDark}"/>`
    : `<path d="M-14 30 q14 10 28 0" ${stk(5)} fill="none"/>`;
}
// Personaje genérico. look: clave de LOOKS. Acepta los mismos parámetros de animación que king().
function humanoid({ look = 'joven', x = 540, y = 1180, s = 1, expr = 'neutral', blink = false, armL = 12, armR = 12, tilt = 0, bob = 0, hideL = false, hideR = false, browR = 0, talk = 0 } = {}) {
  const C = LOOKS[look] || LOOKS.joven, body = C.body, cuff = C.cuff;
  let cabeza;
  if (C.head === 'animal') {
    cabeza = `<path d="M-46 -150 L-70 -120 L-30 -126 Z" fill="${C.ear}" ${stk(6)}/><path d="M46 -150 L70 -120 L30 -126 Z" fill="${C.ear}" ${stk(6)}/>
      <circle cx="0" cy="-108" r="70" fill="${body}" ${stk(8)}/>
      <g transform="translate(0 -104)"><ellipse cx="0" cy="26" rx="52" ry="40" fill="${C.muzzle}" ${stk(6)}/>
        <circle cx="-26" cy="-6" r="9" fill="${OUT}"/><circle cx="26" cy="-6" r="9" fill="${OUT}"/>${blink ? `<path d="M-36 -6 h20" ${stk(5)}/><path d="M16 -6 h20" ${stk(5)}/>` : ''}
        <path d="M-12 14 L12 14 L0 26 Z" fill="${C.nose}" ${stk(5)}/>${boca(expr, talk)}
        <path d="M-52 18 h-28" ${stk(3)}/><path d="M-52 30 h-26" ${stk(3)}/><path d="M52 18 h28" ${stk(3)}/><path d="M52 30 h26" ${stk(3)}/></g>`;
  } else if (C.head === 'hood') {
    cabeza = `<path d="M-84 -60 Q-96 -200 0 -200 Q96 -200 84 -60 Q40 -92 0 -92 Q-40 -92 -84 -60 Z" fill="${body}" ${stk(8)}/>
      <ellipse cx="0" cy="-104" rx="58" ry="66" fill="#0e0b1c"/>
      <g transform="translate(0 -104)">${ojos(expr, blink, C.glow)}</g>`;
  } else if (C.head === 'casco') {
    cabeza = `<circle cx="0" cy="-108" r="74" fill="${body}" ${stk(8)}/><circle cx="0" cy="-108" r="74" fill="none" ${stk(4)}/>
      <path d="M-50 -120 Q0 -150 50 -120 Q58 -92 50 -70 Q0 -48 -50 -70 Q-58 -92 -50 -120 Z" fill="${C.visor}" ${stk(6)}/>
      <path d="M-34 -118 Q-6 -134 20 -124" ${stk(6)} fill="none" stroke="#9fc6ff" opacity="0.8"/>
      <rect x="66" y="-120" width="16" height="26" fill="${C.accent}" ${stk(5)} rx="3"/>`;
  } else { // humano (sabio, joven, reportera)
    const hair = C.fem
      ? `<path d="M-74 -108 Q-78 -196 0 -196 Q78 -196 74 -108 Q56 -150 36 -150 L36 -70 Q10 -84 0 -150 Q-10 -84 -36 -70 L-36 -150 Q-56 -150 -74 -108 Z" fill="${C.hair}" ${stk(6)}/>`
      : `<path d="M-72 -118 Q-66 -192 0 -192 Q66 -192 72 -118 Q40 -158 0 -158 Q-40 -158 -72 -118 Z" fill="${C.hair}" ${stk(6)}/>`;
    const beard = C.beard ? `<path d="M-64 6 q64 60 128 0 q-6 50 -64 50 q-58 0 -64 -50 Z" fill="${C.beard}" ${stk(6)}/>` : '';
    const glasses = C.glasses ? `<circle cx="-24" cy="-6" r="20" fill="none" ${stk(5)}/><circle cx="24" cy="-6" r="20" fill="none" ${stk(5)}/><path d="M-4 -6 h8" ${stk(5)}/>` : '';
    cabeza = `${hair}<circle cx="0" cy="-108" r="70" fill="${PAL.skin}" ${stk(8)}/>
      <g transform="translate(0 -104)"><path d="M-38 ${-26 - browR} q14 -8 28 -2" ${stk(5)} fill="none"/><path d="M10 ${-26 - browR} q14 -6 28 2" ${stk(5)} fill="none"/>
        ${ojos(expr, blink)}${glasses}${boca(expr, talk)}${beard}</g>`;
  }
  return `<g transform="translate(${x} ${y + bob}) scale(${s})">
    <path d="M-150 150 C-150 20 -95 -70 0 -70 C95 -70 150 20 150 150 Z" fill="${body}" ${stk(8)}/>
    <rect x="-14" y="-55" width="28" height="205" fill="${C.accent}" ${stk(5)} rx="4"/>
    <path d="M-52 -58 L0 -18 L52 -58 L40 -78 L-40 -78 Z" fill="${C.head === 'animal' || C.head === 'hood' || C.head === 'casco' ? body : PAL.white}" ${stk(6)}/>
    ${hideL ? '' : `<g transform="translate(-126 -4) rotate(${-armL})"><path d="M0 0 q-40 16 -34 74 q20 16 44 -2 L14 8 Z" fill="${body}" ${stk(7)}/><circle cx="-16" cy="76" r="19" fill="${cuff}" ${stk(6)}/></g>`}
    ${hideR ? '' : `<g transform="translate(126 -4) rotate(${armR})"><path d="M0 0 q40 16 34 74 q-20 16 -44 -2 L-14 8 Z" fill="${body}" ${stk(7)}/><circle cx="16" cy="76" r="19" fill="${cuff}" ${stk(6)}/></g>`}
    <g transform="rotate(${tilt} 0 -60)">${cabeza}</g>
  </g>`;
}
// Dispatcher: elige el personaje. 'rey' usa el original aprobado; el resto, un look de humanoid.
function actor(kind, opts = {}) { return (!kind || kind === 'rey') ? king(opts) : humanoid({ ...opts, look: kind }); }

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
// ---- Escenarios adicionales (fondos 1080x1920; el personaje va en el tercio inferior) ----
function estrellas(n, seed = 1) { let s = ''; for (let i = 0; i < n; i++) { const x = (Math.sin((i + seed) * 12.9) * 43758.5) % 1, y = (Math.sin((i + seed) * 78.2) * 12543.3) % 1; const px = Math.abs(x) * 1080, py = Math.abs(y) * 1180, r = 1.5 + Math.abs((x * y * 7) % 2.5); s += `<circle cx="${px.toFixed(0)}" cy="${py.toFixed(0)}" r="${r.toFixed(1)}" fill="#fff" opacity="${(0.5 + Math.abs(x) * 0.5).toFixed(2)}"/>`; } return s; }
function frasco(x, y, c) { return `<g transform="translate(${x} ${y})"><path d="M-16 -30 L-16 -6 L-30 34 Q-30 50 0 50 Q30 50 30 34 L16 -6 L16 -30 Z" fill="#dfeef2" ${stk(5)}/><path d="M-24 18 Q0 30 24 18 L30 34 Q30 50 0 50 Q-30 50 -30 34 Z" fill="${c}" ${stk(4)}/><rect x="-18" y="-38" width="36" height="12" fill="#cfe0e6" ${stk(4)}/></g>`; }
function labBG() {
  return `<defs><linearGradient id="lw" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d7e7ee"/><stop offset="1" stop-color="#8fb0c1"/></linearGradient></defs>
    <rect width="1080" height="1920" fill="url(#lw)"/>
    <rect x="620" y="250" width="380" height="250" rx="16" fill="#13243a" ${stk(7)}/>
    <path d="M650 430 L720 360 L800 400 L880 300 L960 340" fill="none" stroke="#5ad1c4" stroke-width="7" stroke-linecap="round"/>
    ${[0, 1, 2, 3].map(i => `<circle cx="${660 + i * 80}" cy="${470}" r="5" fill="#5ad1c4"/>`).join('')}
    <rect x="70" y="360" width="360" height="26" fill="#9a7b58" ${stk(6)}/>${frasco(130, 300, '#e05a6b')}${frasco(220, 300, '#4ea3e0')}${frasco(310, 300, '#86c54a')}${frasco(390, 300, '#e0b84a')}
    <rect x="70" y="620" width="360" height="26" fill="#9a7b58" ${stk(6)}/>${frasco(150, 560, '#8e6fd0')}${frasco(260, 560, '#e07f3a')}${frasco(360, 560, '#4ec9b0')}
    <rect x="0" y="1470" width="1080" height="450" fill="#aec3cd" ${stk(6)}/><rect x="0" y="1470" width="1080" height="26" fill="#90aab6"/>`;
}
function espacioBG() {
  return `<defs><linearGradient id="sp" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0a0f2a"/><stop offset="0.6" stop-color="#1b1546"/><stop offset="1" stop-color="#3a2159"/></linearGradient>
    <radialGradient id="neb" cx="0.3" cy="0.4" r="0.5"><stop offset="0" stop-color="#7b3fa0" stop-opacity="0.55"/><stop offset="1" stop-color="#7b3fa0" stop-opacity="0"/></radialGradient></defs>
    <rect width="1080" height="1920" fill="url(#sp)"/><ellipse cx="320" cy="560" rx="520" ry="420" fill="url(#neb)"/>${estrellas(90, 3)}
    <g transform="translate(760 360)"><circle cx="0" cy="0" r="120" fill="#e08a4a" ${stk(7)}/><path d="M-120 20 Q0 -40 120 20" fill="none" stroke="#f0d08a" stroke-width="7"/><ellipse cx="0" cy="0" rx="190" ry="54" fill="none" stroke="#f3cf8f" stroke-width="10" opacity="0.85" transform="rotate(-18)"/><circle cx="-44" cy="-30" r="26" fill="#c9743a"/></g>
    <circle cx="180" cy="300" r="46" fill="#cfd6e8" ${stk(6)}/><circle cx="196" cy="292" r="12" fill="#aab2c8"/>`;
}
function bosqueNocheBG() {
  return `<defs><linearGradient id="nn" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#121a3a"/><stop offset="1" stop-color="#2a3f5c"/></linearGradient></defs>
    <rect width="1080" height="1920" fill="url(#nn)"/>${estrellas(50, 7)}
    <circle cx="820" cy="320" r="90" fill="#f3efd0" ${stk(6)}/><circle cx="792" cy="300" r="76" fill="#121a3a" opacity="0.28"/>
    <path d="M0 1000 Q270 880 540 980 T1080 940 L1080 1300 L0 1300 Z" fill="#20314a" ${stk(6)}/>
    ${[120, 300, 760, 950].map((x, i) => `<path d="M${x} 1120 L${x - 70} 1120 L${x} 760 L${x + 70} 1120 Z" fill="#17263c" ${stk(6)}/><rect x="${x - 10}" y="1120" width="20" height="60" fill="#102033"/>`).join('')}
    <rect x="0" y="1180" width="1080" height="740" fill="#16314a" ${stk(6)}/>
    <rect x="0" y="1180" width="1080" height="120" fill="#1d3d59" opacity="0.5"/>`;
}
function bibliotecaBG() {
  const lomo = (x, y) => { let s = ''; for (let i = 0; i < 7; i++) { const c = ['#b4324f', '#2a6f97', '#e0a030', '#3f8f5a', '#7b4b9e', '#c05a2a', '#2f9d8f'][(x + i) % 7]; s += `<rect x="${x + i * 46}" y="${y - (70 + ((i * 37) % 40))}" width="38" height="${70 + ((i * 37) % 40)}" fill="${c}" ${stk(5)}/>`; } return s; };
  return `<defs><linearGradient id="bw" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#c98a52"/><stop offset="1" stop-color="#9c6336"/></linearGradient></defs>
    <rect width="1080" height="1920" fill="url(#bw)"/>
    <rect x="60" y="240" width="420" height="620" rx="10" fill="#7a4a28" ${stk(7)}/>
    ${[360, 520, 680].map(y => `<rect x="76" y="${y}" width="388" height="16" fill="#5e3920"/>${lomo(86, y)}`).join('')}
    <rect x="640" y="250" width="340" height="420" rx="12" fill="#bfe0ea" ${stk(7)}/><rect x="640" y="250" width="340" height="420" rx="12" fill="none" ${stk(7)}/><path d="M810 250 V670 M640 460 H980" stroke="${OUT}" stroke-width="6"/>
    <circle cx="820" cy="150" r="30" fill="#f3d26a" ${stk(6)}/><rect x="814" y="80" width="12" height="40" fill="#5e3920"/>
    <rect x="0" y="1480" width="1080" height="440" fill="#8a5630" ${stk(6)}/><ellipse cx="540" cy="1740" rx="420" ry="90" fill="#9e1f33" ${stk(6)}/>`;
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

// ---- Primer plano (capa cercana para parallax 2.5D) ----
// Siluetas oscuras y props grandes que enmarcan la escena y se mueven MÁS que el fondo con la cámara,
// creando sensación de profundidad (3D "ilustrado") sin salir del estilo ni gastar créditos.
function frente(bg) {
  if (bg === 'dusk') {
    const d = '#223047';
    const cana = (x, h) => `<path d="M${x} 1930 Q${x - 12} ${1930 - h * 0.5} ${x} ${1930 - h}" stroke="${d}" stroke-width="12" fill="none" stroke-linecap="round"/><ellipse cx="${x}" cy="${1930 - h}" rx="13" ry="36" fill="${d}" ${stk(5)}/>`;
    return `<g><path d="M-40 1680 Q280 1580 560 1650 T1120 1600 L1120 1960 L-40 1960 Z" fill="${d}" ${stk(7)}/>
      ${cana(70, 420)}${cana(120, 510)}${cana(165, 360)}${cana(930, 380)}${cana(985, 520)}${cana(1030, 430)}
      <ellipse cx="55" cy="1880" rx="130" ry="92" fill="${d}" ${stk(6)}/><ellipse cx="1035" cy="1890" rx="140" ry="96" fill="${d}" ${stk(6)}/></g>`;
  }
  if (bg === 'bosque') {
    const d = '#0e1a2b';
    const bark = (x) => [0, 1, 2].map(i => `<path d="M${x - 20 + i * 20} 760 q-8 300 0 1160" ${stk(4)} fill="none" stroke="#1b2d44"/>`).join('');
    return `<g><rect x="4" y="700" width="98" height="1230" fill="${d}" ${stk(7)}/>${bark(53)}
      <rect x="978" y="640" width="104" height="1290" fill="${d}" ${stk(7)}/>${bark(1030)}
      <ellipse cx="110" cy="1915" rx="260" ry="180" fill="${d}" ${stk(7)}/><ellipse cx="985" cy="1920" rx="270" ry="186" fill="${d}" ${stk(7)}/></g>`;
  }
  if (bg === 'espacio') {
    const d = '#0a1024';
    return `<g><path d="M-40 1960 Q140 1680 390 1800 Q480 1870 480 1960 Z" fill="${d}" ${stk(7)}/>
      <circle cx="130" cy="1770" r="26" fill="#10183a"/><circle cx="270" cy="1840" r="34" fill="#10183a"/>
      <circle cx="66" cy="1560" r="60" fill="${d}" ${stk(6)}/><circle cx="48" cy="1546" r="17" fill="#10183a"/>
      <circle cx="1022" cy="1470" r="50" fill="${d}" ${stk(6)}/><circle cx="1010" cy="1460" r="14" fill="#10183a"/></g>`;
  }
  if (bg === 'lab') {
    return `<g><rect x="-20" y="1712" width="1120" height="250" fill="#6a828f" ${stk(7)}/><rect x="-20" y="1712" width="1120" height="26" fill="#51676f"/>
      <g transform="translate(150 1724) scale(2.4)">${frasco(0, -60, '#4ec9b0')}</g>
      <g transform="translate(930 1730) scale(2.1)">${frasco(0, -60, '#e0864a')}</g></g>`;
  }
  if (bg === 'biblio') {
    const wood = '#5e3920';
    const leaf = (x, y, r, c) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}" ${stk(6)}/>`;
    const libro = (x, y, w, c) => `<rect x="${x}" y="${y}" width="${w}" height="34" fill="${c}" ${stk(5)}/>`;
    return `<g><rect x="-20" y="1742" width="1120" height="220" fill="${wood}" ${stk(7)}/><rect x="-20" y="1742" width="1120" height="22" fill="#472a18"/>
      <rect x="70" y="1622" width="132" height="130" fill="#8a5a34" ${stk(7)}/><rect x="60" y="1606" width="152" height="26" fill="#6e4426" ${stk(6)}/>
      ${leaf(136, 1560, 56, '#2f7a44')}${leaf(90, 1588, 42, '#3f9b57')}${leaf(184, 1584, 42, '#2f7a44')}${leaf(136, 1518, 42, '#3f9b57')}
      ${libro(856, 1708, 176, '#b4324f')}${libro(874, 1674, 152, '#2a6f97')}${libro(890, 1640, 132, '#e0a030')}</g>`;
  }
  // throne / night: columnas cercanas a los lados + guirnalda/dosel arriba
  const d = '#2a1c14', dr = '#5e1226';
  const ncol = (x, w) => `<rect x="${x - w / 2}" y="-40" width="${w}" height="2010" fill="${d}" ${stk(8)}/><rect x="${x - w / 2 - 18}" y="-40" width="${w + 36}" height="82" fill="${d}" ${stk(8)}/><rect x="${x - w / 2 - 18}" y="1598" width="${w + 36}" height="62" fill="${d}" ${stk(8)}/>${[0, 1, 2].map(i => `<line x1="${x - w / 3 + i * (w / 3)}" y1="60" x2="${x - w / 3 + i * (w / 3)}" y2="1580" ${stk(5)}/>`).join('')}`;
  return `<g>${ncol(58, 132)}${ncol(1022, 132)}
    <path d="M-40 -40 L1120 -40 L1120 160 Q560 320 -40 160 Z" fill="${dr}" ${stk(7)}/>
    <path d="M-40 160 Q560 320 1120 160" ${stk(6)} fill="none"/></g>`;
}

// ---- Escenario de PLAYA con marea que sube ----
// waterY = línea de la orilla (la espuma). Cuanto mayor, más cerca del espectador llega el mar (marea alta).
function playaBG(waterY = 1360) {
  const horizon = 1010;
  return `<defs><linearGradient id="pbsky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#bfe0f0"/><stop offset="0.55" stop-color="#ffe3b0"/><stop offset="1" stop-color="#ffcf94"/></linearGradient>
    <linearGradient id="pbsea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3f86bb"/><stop offset="1" stop-color="#6fc0e0"/></linearGradient></defs>
    <rect width="1080" height="1920" fill="url(#pbsky)"/>
    <rect x="0" y="${horizon - 10}" width="1080" height="${1930 - horizon}" fill="#e8d5a6" ${stk(6)}/>
    <path d="M0 ${horizon} L1080 ${horizon} L1080 ${waterY} C810 ${(waterY + 24).toFixed(0)} 270 ${(waterY - 24).toFixed(0)} 0 ${waterY} Z" fill="url(#pbsea)" ${stk(6)}/>
    ${[0, 1, 2, 3].map(i => `<path d="M${90 + i * 260} ${horizon + 60 + i * 60} q70 -16 140 0 q70 16 140 0" stroke="#eaf6ff" stroke-width="6" fill="none" opacity="0.5" stroke-linecap="round"/>`).join('')}
    <path d="M0 ${waterY} Q270 ${(waterY - 22).toFixed(0)} 540 ${waterY} T1080 ${waterY}" stroke="#ffffff" stroke-width="11" fill="none" opacity="0.85" stroke-linecap="round"/>
    <path d="M0 ${(waterY + 10).toFixed(0)} Q300 ${(waterY + 30).toFixed(0)} 600 ${(waterY + 10).toFixed(0)} T1080 ${(waterY + 10).toFixed(0)}" stroke="#ffffff" stroke-width="6" fill="none" opacity="0.45" stroke-linecap="round"/>`;
}
// Trono-silla (para "puso su trono en la orilla"); el personaje se dibuja encima.
function trono(cx = 540, seatY = 1440, s = 1) {
  return `<g transform="translate(${cx} ${seatY}) scale(${s})">
    <rect x="-150" y="-470" width="300" height="506" rx="22" fill="${PAL.curtain}" ${stk(8)}/>
    <rect x="-150" y="-470" width="300" height="46" rx="18" fill="${PAL.gold}" ${stk(6)}/>
    <circle cx="0" cy="-474" r="26" fill="${PAL.gold}" ${stk(6)}/>
    <rect x="-186" y="-120" width="42" height="156" rx="14" fill="${PAL.gold}" ${stk(7)}/>
    <rect x="144" y="-120" width="42" height="156" rx="14" fill="${PAL.gold}" ${stk(7)}/>
    <rect x="-172" y="0" width="344" height="60" rx="12" fill="${PAL.goldDark}" ${stk(7)}/>
    <rect x="-150" y="56" width="34" height="120" fill="${PAL.goldDark}" ${stk(6)}/>
    <rect x="116" y="56" width="34" height="120" fill="${PAL.goldDark}" ${stk(6)}/></g>`;
}
// Botas del rey (se ven mojadas con 'wet': ondas de agua alrededor).
function botas(cx = 540, y = 1500, s = 1, wet = false) {
  const b = dx => `<g transform="translate(${dx} 0)"><path d="M-22 -54 h30 v54 h28 v22 h-58 Z" fill="#3a2a1c" ${stk(6)}/><rect x="-26" y="16" width="64" height="14" fill="#241a10" ${stk(5)} rx="4"/></g>`;
  return `<g transform="translate(${cx} ${y}) scale(${s})">${b(-42)}${b(42)}${wet ? `<path d="M-130 20 q130 -22 260 0" stroke="#cfeeff" stroke-width="7" fill="none" opacity="0.85" stroke-linecap="round"/><path d="M-104 34 q104 18 208 0" stroke="#ffffff" stroke-width="5" fill="none" opacity="0.6" stroke-linecap="round"/>` : ''}</g>`;
}
// Corona colgada de un gancho (para "colgó su corona y no volvió a usarla").
function coronaColgada(x = 858, y = 940, s = 1) {
  return `<g transform="translate(${x} ${y}) scale(${s})">
    <rect x="-11" y="0" width="22" height="380" fill="${PAL.jug}" ${stk(7)}/>
    <rect x="-11" y="0" width="96" height="22" fill="${PAL.jug}" ${stk(7)}/>
    <path d="M78 22 q16 0 16 18" ${stk(6)} fill="none"/>
    <g transform="translate(90 92)">
      <path d="M-52 18 L-52 -6 L-30 14 L-12 -16 L0 10 L12 -16 L30 14 L52 -6 L52 18 Z" fill="${PAL.gold}" ${stk(7)}/>
      <rect x="-52" y="16" width="104" height="14" fill="${PAL.goldDark}" ${stk(6)} rx="4"/>
      <circle cx="-30" cy="10" r="4.5" fill="${PAL.apple}"/><circle cx="0" cy="6" r="4.5" fill="${PAL.green}"/><circle cx="30" cy="10" r="4.5" fill="${PAL.wine}"/></g></g>`;
}

// ================= BATALLA / historia épica (Esparta, guerras, héroes) =================
const BR = { bronze: '#b5832e', bronzeDk: '#8a6220', tunic: '#9e2a2b', tunicDk: '#7c1f20', crest: '#c6352a', steel: '#c9d2da', steelDk: '#8d99a4', cliff: '#6f6256', cliffDk: '#574b41' };
// Casco corintio con penacho rojo; deja ver los ojos. cx,cy = centro de la cabeza.
function cascoGriego(cx = 0, cy = -108, blink = false) {
  return `<g transform="translate(${cx} ${cy})">
    <path d="M-8 -118 Q0 -150 8 -118 L34 -40 Q0 -54 -34 -40 Z" fill="${BR.crest}" ${stk(6)}/>
    <path d="M-70 -54 Q-86 10 -70 44 L70 44 Q86 10 70 -54 Q70 -116 0 -116 Q-70 -116 -70 -54 Z" fill="${BR.bronze}" ${stk(8)}/>
    <path d="M-70 -54 Q-86 10 -70 44 Q-40 30 -40 -10 Q-40 -56 -6 -70 L-6 44 Q0 50 6 44 L6 -70 Q40 -56 40 -10 Q40 30 70 44 Q86 10 70 -54 Q70 -116 0 -116 Q-70 -116 -70 -54 Z" fill="${BR.bronzeDk}" opacity="0.5"/>
    <path d="M-6 -60 L-6 40 L6 40 L6 -60 Z" fill="${BR.bronzeDk}" ${stk(5)}/>
    ${blink ? `<path d="M-40 -14 h22" ${stk(5)}/><path d="M18 -14 h22" ${stk(5)}/>` : `<circle cx="-29" cy="-12" r="7" fill="${OUT}"/><circle cx="29" cy="-12" r="7" fill="${OUT}"/>`}
  </g>`;
}
// Escudo hoplita redondo con la lambda (Λ) de Esparta.
function escudoLambda(x, y, r = 92) {
  return `<g transform="translate(${x} ${y})"><circle r="${r}" fill="${BR.bronze}" ${stk(8)}/><circle r="${r - 14}" fill="none" ${stk(5)}/>
    <path d="M0 ${-r * 0.55} L${r * 0.5} ${r * 0.5} L${r * 0.28} ${r * 0.5} L0 ${-r * 0.08} L${-r * 0.28} ${r * 0.5} L${-r * 0.5} ${r * 0.5} Z" fill="${OUT}"/></g>`;
}
// Lanza vertical (asta + punta).
function lanza(x, y, h = 300) {
  return `<g><line x1="${x}" y1="${y}" x2="${x}" y2="${y - h}" stroke="#6b4a2a" stroke-width="12" stroke-linecap="round"/><path d="M${x} ${y - h - 36} L${x - 12} ${y - h} L${x + 12} ${y - h} Z" fill="${BR.steel}" ${stk(5)}/></g>`;
}
// Guerrero espartano: cuerpo campana (túnica roja) + casco corintio + escudo + lanza.
function guerrero({ x = 540, y = 1300, s = 1, blink = false, bob = 0, tilt = 0, talk = 0, armR = 12, armL = 12, shield = true, spear = true } = {}) {
  return `<g transform="translate(${x} ${y + bob}) scale(${s})">
    ${spear ? lanza(150, 150, 420) : ''}
    <path d="M-150 150 C-150 20 -95 -70 0 -70 C95 -70 150 20 150 150 Z" fill="${BR.tunic}" ${stk(8)}/>
    <path d="M-150 150 C-150 70 -120 30 -120 30 L120 30 C120 30 150 70 150 150 Z" fill="${BR.tunicDk}" opacity="0.5"/>
    <rect x="-150" y="54" width="300" height="30" fill="${BR.bronze}" ${stk(6)} rx="6"/>
    <path d="M-52 -58 L0 -18 L52 -58 L40 -78 L-40 -78 Z" fill="${BR.bronze}" ${stk(6)}/>
    <g transform="translate(126 -4) rotate(${armR})"><path d="M0 0 q40 16 34 74 q-20 16 -44 -2 L-14 8 Z" fill="${BR.tunic}" ${stk(7)}/><circle cx="16" cy="76" r="19" fill="${PAL.skin}" ${stk(6)}/></g>
    <g transform="rotate(${tilt} 0 -60)"><circle cx="0" cy="-108" r="70" fill="${PAL.skin}" ${stk(8)}/>${cascoGriego(0, -108, blink)}</g>
    ${shield ? escudoLambda(-96, 70, 96) : ''}</g>`;
}
// Ejército que avanza: bosque de lanzas + cascos en silueta sobre una loma (al fondo). dir -1 mira a la izq.
function ejercito(cx = 760, baseY = 1180, filas = 3, dir = 1, t = 0) {
  let g = '';
  for (let f = 0; f < filas; f++) {
    const y = baseY - f * 46, op = (0.9 - f * 0.18).toFixed(2), col = f === 0 ? '#2b2535' : '#3a3346';
    const marcha = Math.abs(Math.sin(t * 2.2 + f)) * 5;          // suben y bajan al marchar
    const avance = Math.sin(t * 0.7 + f * 0.5) * 10 * dir;       // oscilan avanzando
    for (let i = 0; i < 7; i++) {
      const x = cx + (i - 3) * 64 + f * 22 * dir + avance, yy = y - marcha, sp = Math.sin(t * 1.8 + i + f) * 6;
      g += `<line x1="${x + 16 * dir}" y1="${yy}" x2="${x + 30 * dir + sp}" y2="${yy - 150}" stroke="${col}" stroke-width="7" opacity="${op}"/>`;
      g += `<path d="M${x - 20} ${yy} Q${x - 20} ${yy - 44} ${x} ${yy - 44} Q${x + 20} ${yy - 44} ${x + 20} ${yy} Z" fill="${col}" opacity="${op}"/>`;
      g += `<path d="M${x - 6} ${yy - 44} Q0 ${yy - 60} ${x + 6} ${yy - 44}" stroke="#7c2d28" stroke-width="7" opacity="${op}"/>`;
    }
  }
  return `<g>${g}</g>`;
}
// Paso estrecho: dos acantilados con un hueco al centro (Termópilas).
function pasoEstrecho(w = 1080, h = 1920) {
  return `<g><path d="M0 0 L430 0 Q470 500 350 900 Q300 1200 0 1300 Z" fill="${BR.cliff}" ${stk(8)}/>
    <path d="M0 0 L300 0 Q320 420 220 760 Q160 1040 0 1120 Z" fill="${BR.cliffDk}"/>
    <path d="M1080 0 L650 0 Q610 500 730 900 Q780 1200 1080 1300 Z" fill="${BR.cliff}" ${stk(8)}/>
    <path d="M1080 0 L780 0 Q760 420 860 760 Q920 1040 1080 1120 Z" fill="${BR.cliffDk}"/></g>`;
}
// Hoplita de CUERPO ENTERO (más realista): piernas con grebas y sandalias, falda de pteruges,
// coraza musculada, capa roja, casco corintio con penacho, escudo con lambda y lanza.
function hoplita({ x = 540, y = 1330, s = 1, blink = false, bob = 0, tilt = 0, pose = 'idle', cape = true, t = 0 } = {}) {
  const T = BR.tunic, Td = BR.tunicDk, B = BR.bronze, sk = PAL.skin;
  const sway = (Math.sin(t * 1.1) * 1.5).toFixed(2);          // balanceo del cuerpo (respira/se mueve)
  const spSway = (Math.sin(t * 1.7) * 2.8).toFixed(2);        // la lanza oscila
  const up = pose === 'order';
  const spear = up ? lanza(154, -90, 300) : lanza(154, 130, 450);
  const rightArm = up
    ? `<path d="M78 -148 Q150 -150 154 -86" stroke="${T}" stroke-width="32" fill="none" stroke-linecap="round"/><circle cx="154" cy="-86" r="21" fill="${sk}" ${stk(6)}/>`
    : `<path d="M78 -148 Q122 -84 154 122" stroke="${T}" stroke-width="32" fill="none" stroke-linecap="round"/><circle cx="154" cy="124" r="21" fill="${sk}" ${stk(6)}/>`;
  const legs = `<path d="M-46 58 L-12 58 L-15 152 L-49 152 Z" fill="${sk}" ${stk(7)}/><path d="M12 58 L46 58 L49 152 L15 152 Z" fill="${sk}" ${stk(7)}/>
    <path d="M-49 150 L-15 150 L-17 246 L-51 246 Z" fill="${B}" ${stk(7)}/><path d="M15 150 L49 150 L51 246 L17 246 Z" fill="${B}" ${stk(7)}/>
    <path d="M-62 240 L-10 240 L-10 266 L-68 266 Z" fill="#5a3a22" ${stk(6)}/><path d="M10 240 L62 240 L68 266 L4 266 Z" fill="#5a3a22" ${stk(6)}/>`;
  return `<g transform="translate(${x} ${y + bob}) scale(${s}) rotate(${sway} 0 250)">
    ${cape ? `<path d="M-74 -148 Q-158 20 -98 184 L-42 162 Q-72 20 -44 -138 Z" fill="${Td}" ${stk(7)}/><path d="M74 -148 Q158 20 98 184 L42 162 Q72 20 44 -138 Z" fill="${Td}" ${stk(7)}/>` : ''}
    <g transform="rotate(${spSway} 154 120)">${spear}</g>${rightArm}${legs}
    <path d="M-58 0 L58 0 L66 48 L-66 48 Z" fill="${T}" ${stk(7)}/>
    ${[-50, -30, -10, 10, 30, 50].map(px => `<rect x="${px}" y="42" width="16" height="42" rx="6" fill="${Td}" ${stk(5)}/>`).join('')}
    <path d="M-78 -148 Q-88 -64 -56 8 L56 8 Q88 -64 78 -148 Q40 -168 0 -168 Q-40 -168 -78 -148 Z" fill="${B}" ${stk(8)}/>
    <line x1="0" y1="-148" x2="0" y2="4" ${stk(5)}/><path d="M-48 -56 Q0 -36 48 -56" ${stk(5)} fill="none"/><path d="M-44 -96 Q0 -80 44 -96" ${stk(5)} fill="none"/>
    <circle cx="-78" cy="-148" r="27" fill="${T}" ${stk(7)}/><circle cx="78" cy="-148" r="27" fill="${T}" ${stk(7)}/>
    <rect x="-16" y="-186" width="32" height="34" fill="${sk}" ${stk(6)}/>
    <g transform="rotate(${tilt} 0 -200)"><circle cx="0" cy="-214" r="48" fill="${sk}" ${stk(7)}/><g transform="translate(0 -214) scale(0.74)">${cascoGriego(0, 0, blink)}</g></g>
    ${escudoLambda(-70, -14, 98)}</g>`;
}
// Falange: fila de hoplitas detrás del héroe (sugiere "los 300"). Comparsas con escudo+casco+lanza.
function falangeAmiga(cx = 540, baseY = 1330, n = 4, s = 1, t = 0) {
  const pos = []; for (let i = 1; i <= Math.ceil(n / 2); i++) { pos.push(-i); pos.push(i); } pos.length = n;
  pos.sort((a, b) => Math.abs(b) - Math.abs(a));
  let g = '';
  for (const p of pos) { const x = cx + p * 92 * s, sc = s * (0.9 - Math.min(0.22, Math.abs(p) * 0.06)),
      y = baseY + 34 + Math.abs(p) * 8 + Math.sin(t * 1.9 + p) * 4, sw = (Math.sin(t * 1.5 + p * 1.3) * 2.2).toFixed(2);
    g += `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${sc.toFixed(3)}) rotate(${sw} 0 150)">${lanza(74, 20, 400)}
      <path d="M-120 150 C-120 40 -78 -44 0 -44 C78 -44 120 40 120 150 Z" fill="${BR.tunicDk}" ${stk(7)}/>
      <circle cx="0" cy="-98" r="56" fill="${PAL.skin}" ${stk(7)}/><g transform="translate(0 -98) scale(0.82)">${cascoGriego(0, 0)}</g>
      ${escudoLambda(-68, 52, 76)}</g>`; }
  return `<g>${g}</g>`;
}
// Corona de laurel (para el cierre épico / leyenda).
function laurel(cx, cy, r = 150) {
  let L = '';
  for (let i = 0; i < 9; i++) { const a = Math.PI * (0.62 + i * 0.1); const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r; L += `<ellipse cx="${x.toFixed(0)}" cy="${y.toFixed(0)}" rx="20" ry="9" fill="${PAL.green}" ${stk(4)} transform="rotate(${(a * 180 / Math.PI + 90).toFixed(0)} ${x.toFixed(0)} ${y.toFixed(0)})"/>`;
    const a2 = Math.PI * (0.38 - i * 0.1); const x2 = cx + Math.cos(a2) * r, y2 = cy + Math.sin(a2) * r; L += `<ellipse cx="${x2.toFixed(0)}" cy="${y2.toFixed(0)}" rx="20" ry="9" fill="${PAL.green}" ${stk(4)} transform="rotate(${(a2 * 180 / Math.PI - 90).toFixed(0)} ${x2.toFixed(0)} ${y2.toFixed(0)})"/>`; }
  return `<g>${L}</g>`;
}

module.exports = { OUT, SW, PAL, stk, king, humanoid, actor, LOOKS, deity, greekBorder, column, curtain, candle, prop, throneWall, floorTiles, ledge,
  skyDusk, sun, hills, cypress, tree, temple, cityscape, river, spark, limb, orb,
  labBG, espacioBG, bosqueNocheBG, bibliotecaBG, estrellas, frasco, frente, playaBG, trono, botas, coronaColgada,
  BR, cascoGriego, escudoLambda, lanza, guerrero, hoplita, falangeAmiga, ejercito, pasoEstrecho, laurel };
