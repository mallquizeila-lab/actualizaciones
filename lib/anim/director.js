// 🧠 Director IA: el "cerebro" que planifica el video. Lee la transcripción y arma, por cada frase,
// una escena (personaje, escenario, pose, props) ELIGIENDO de la paleta que el motor sabe dibujar.
// - Usa la clave Groq del usuario (GRATIS). Si no hay clave/internet, devuelve null y el motor usa las reglas.
// - NUNCA inventa código: solo escoge elementos conocidos; lo que no existe se valida y se ignora.
// - Aprende: guarda cada plan en memoria (reutiliza y es instantáneo) y anota en una "lista de deseos"
//   los dibujos que pidió y aún no existen, para que los agreguemos (revisados) después.
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const { DATA, E } = require('../util');

const DIR = path.join(DATA, 'director');
const F_MEM = path.join(DIR, 'memoria.json');
const F_FALTAN = path.join(DIR, 'faltan.json');
const F_LOG = path.join(DIR, 'director.log');

// —— Paleta: TODO lo que el motor puede dibujar hoy. El cerebro solo puede elegir de aquí. ——
const SETS = ['batalla', 'playa', 'throne', 'dusk', 'espacio', 'bosque', 'biblio', 'lab', 'night'];
const HEROES = ['rey', 'guerrero', 'sabio', 'astronauta', 'reportera', 'criatura', 'sombra', 'joven'];
const POSES = { quieto: 'idle', ordena: 'order', depie: 'stand', alcielo: 'sky', caido: 'fallen' };
// Plano = encuadre de cámara (para que las escenas no se vean iguales).
const PLANOS = { general: 'wide', grupo: 'few', primerplano: 'cerca', heroe: 'heroe', paso: 'paso', monumento: 'monumento' };

const clamp = (x, a, b) => { x = +x; return isNaN(x) ? a : Math.max(a, Math.min(b, x)); };
const leerJSON = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return {}; } };
const escribir = (f, o) => { try { fs.mkdirSync(DIR, { recursive: true }); fs.writeFileSync(f, JSON.stringify(o, null, 0)); } catch (e) {} };
const log = m => { try { fs.mkdirSync(DIR, { recursive: true }); fs.appendFileSync(F_LOG, new Date().toISOString() + ' ' + m + '\n'); } catch (e) {} };

// Une frases muy cortas (igual que el guion de reglas) para que cada escena respire.
function unir(frases, dur) {
  const F = [];
  for (const f of frases) { const p = F[F.length - 1];
    if (p && (f.fin - f.inicio) < 1.9 && (p.fin - p.inicio) < 5.5) { p.fin = f.fin; p.texto += ' ' + f.texto; }
    else F.push({ inicio: f.inicio, fin: f.fin, texto: f.texto }); }
  if (F.length) { F[0].inicio = 0; F[F.length - 1].fin = dur; }
  return F;
}

function bannerLimpio(s) {
  if (!s) return null;
  const t = String(s).toUpperCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Z0-9 ¡!¿?]/g, '').trim().slice(0, 16);
  return t.length >= 2 ? t : null;
}

// Convierte UN item del plan de la IA en un "beat" validado (solo valores que el motor entiende).
function aBeat(x) {
  x = x || {};
  const set = SETS.includes(x.escenario) ? x.escenario : (SETS.includes(x.set) ? x.set : 'dusk');
  const heroRaw = x.personaje ?? x.hero;
  const hero = (heroRaw == null || heroRaw === 'ninguno' || heroRaw === 'nadie') ? null : (HEROES.includes(heroRaw) ? heroRaw : 'joven');
  const pose = POSES[x.pose] || POSES[x.postura] || 'idle';
  const plano = PLANOS[x.plano] || PLANOS[x.encuadre] || null;
  const efecto = x.efecto || '';
  const b = { set, hero, pose, plano, army: 0, pass: 0, squad: 0, tide: 0.16, throne: false, boots: 'none', crownHung: false, crown: true, god: !!x.luz || efecto === 'luz', dark: efecto === 'oscuro' ? 0.42 : 0, banner: bannerLimpio(x.banner || x.texto_grande) };
  if (set === 'batalla') { b.army = clamp(x.ejercito, 0, 2); b.pass = !!x.paso; b.squad = clamp(x.grupo, 0, 6); }
  if (set === 'playa') { b.tide = clamp(x.marea, 0, 0.85) || 0.16; b.throne = !!x.trono; b.boots = x.botas === 'mojada' ? 'wet' : (x.botas === 'seca' ? 'dry' : 'none'); b.crownHung = !!x.corona_colgada; b.crown = !b.crownHung; }
  return b;
}

function anotarFaltan(faltan) {
  if (!Array.isArray(faltan) || !faltan.length) return;
  const w = leerJSON(F_FALTAN);
  for (const it of faltan.slice(0, 12)) { const k = String(it).toLowerCase().slice(0, 40).trim(); if (!k) continue; w[k] = (w[k] || 0) + 1; }
  escribir(F_FALTAN, w);
}

// —— Llamada a Groq (gratis con la clave del usuario). Devuelve el plan como objeto, o lanza. ——
async function pedirGroq(F, ctx) {
  const modelo = E.DIRECTOR_MODELO || 'llama-3.3-70b-versatile';
  const lista = F.map((f, i) => `${i}. "${f.texto.replace(/"/g, "'")}"`).join('\n');
  const sys = `Eres el DIRECTOR de un canal de videos cortos ilustrados (estilo caricatura plana, estilo "los 300"/historia).
Para CADA frase del guion eliges UNA escena, usando SOLO estos elementos que el dibujante sabe hacer:
- escenario (uno): ${SETS.join(', ')}.  (batalla=campo griego épico; playa=orilla con mar; throne=sala del trono; dusk=atardecer; espacio; bosque; biblio=biblioteca; lab=laboratorio; night=noche).
- personaje (uno o "ninguno"): ${HEROES.join(', ')}.  (guerrero=hoplita espartano; rey; sabio=científico; astronauta; reportera; criatura=animal; sombra=misterio/terror; joven=narrador).
- pose: quieto, ordena, depie, alcielo, caido.
- plano (encuadre de cámara, VARÍALO entre frases para que no se vean iguales): general (campo lejano, sin héroe), grupo (varios aliados de medio cuerpo), heroe (el personaje de cuerpo entero), primerplano (el rostro/torso del personaje, muy cerca), paso (desfiladero defendido), monumento (cierre épico/homenaje).
- efecto: "" | "oscuro" (tristeza/derrota) | "luz" (divino/épico).
- banner: SOLO en el cierre, una palabra épica en mayúsculas (ej. "ESPARTA"), si no null.
- Si escenario=batalla: ejercito (0-2, enemigos que avanzan), paso (true/false, desfiladero), grupo (0-6, aliados detrás).
- Si escenario=playa: marea (0-1, sube con el relato), trono (true/false), botas ("seca"/"mojada"), corona_colgada (true/false).
Reglas: coherencia con lo que dice la frase; varía escenas; el escenario encaja con el tema de TODO el guion.
Si necesitas algo que NO está en la paleta, NO lo inventes: agrégalo al arreglo "faltan" (ej. "barco","dragon").
Responde SOLO JSON: {"escenas":[{...} por cada frase, en orden],"faltan":[...]}. Devuelve EXACTAMENTE ${F.length} escenas.`;
  const usr = `Título: ${ctx.titulo || '(sin título)'}\nFrases:\n${lista}`;
  const r = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST', headers: { authorization: 'Bearer ' + E.GROQ_API_KEY, 'content-type': 'application/json' },
    body: JSON.stringify({ model: modelo, temperature: 0.4, max_tokens: 2000, response_format: { type: 'json_object' }, messages: [{ role: 'system', content: sys }, { role: 'user', content: usr }] }),
    signal: AbortSignal.timeout(45000),
  });
  if (!r.ok) throw new Error('Groq ' + r.status + ': ' + (await r.text()).slice(0, 160));
  const j = await r.json();
  const txt = j.choices?.[0]?.message?.content || '';
  return require('../util').parseJSON(txt);
}

// Planifica el video. Devuelve scenes [{a,b,beat}] o null (para que el motor use las reglas).
async function planear(frases, dur, ctx = {}) {
  try { const { db } = require('../store'); if (db.settings && db.settings.directorIA === false) return null; } catch (e) {}  // apagable
  if (!E.GROQ_API_KEY) return null;              // sin clave: el motor cae a las reglas
  if (!frases || !frases.length) return null;
  const F = unir(frases, dur);
  const hash = crypto.createHash('sha1').update(F.map(f => f.texto).join('|')).digest('hex').slice(0, 16);
  // Memoria: si ya planeamos este guion, reusar (instantáneo y consistente).
  const mem = leerJSON(F_MEM);
  if (mem[hash] && Array.isArray(mem[hash].beats) && mem[hash].beats.length === F.length) {
    log('memoria ' + hash);
    return F.map((f, i) => ({ a: f.inicio, b: f.fin, beat: mem[hash].beats[i] }));
  }
  let plan;
  try { plan = await pedirGroq(F, ctx); }
  catch (e) { log('Groq falló: ' + String(e.message || e).slice(0, 120)); return null; }
  let arr = plan && (plan.escenas || plan.scenes);
  if (!Array.isArray(arr) || !arr.length) { log('plan sin escenas'); return null; }
  // Ajusta la cantidad a las frases (recorta o rellena repitiendo la última).
  while (arr.length < F.length) arr.push(arr[arr.length - 1] || {});
  arr = arr.slice(0, F.length);
  const beats = arr.map(aBeat);
  anotarFaltan(plan.faltan);
  // Guarda en memoria (máx ~200 guiones).
  mem[hash] = { beats, at: Date.now() };
  const keys = Object.keys(mem); if (keys.length > 200) { keys.sort((a, b) => (mem[a].at || 0) - (mem[b].at || 0)); for (const k of keys.slice(0, keys.length - 200)) delete mem[k]; }
  escribir(F_MEM, mem);
  log('plan IA ' + hash + ' (' + F.length + ' escenas)');
  return F.map((f, i) => ({ a: f.inicio, b: f.fin, beat: beats[i] }));
}

// 🌙 Resumen diario: junta la "lista de deseos" en un reporte legible (para agregar dibujos nuevos, revisados).
function resumenMejoras() {
  const w = leerJSON(F_FALTAN); const items = Object.entries(w).sort((a, b) => b[1] - a[1]);
  if (!items.length) return '';
  const txt = 'Dibujos que el Director pidió y aún no existen (más pedidos primero):\n' +
    items.map(([k, n]) => `- ${k} (${n})`).join('\n') + '\n';
  try { fs.writeFileSync(path.join(DIR, 'mejoras-sugeridas.txt'), txt); } catch (e) {}
  return txt;
}

// Repaso diario: consolida la lista de deseos en un reporte legible (no toca código; solo aprende/anota).
function start() {
  setTimeout(() => { try { resumenMejoras(); } catch (e) {} }, 120000);
  setInterval(() => { try { resumenMejoras(); } catch (e) {} }, 12 * 3600000);
}

module.exports = { planear, resumenMejoras, start, SETS, HEROES, POSES };
