#!/usr/bin/env node
// 💰 Monitor de consumo de IA de ProfeTok/ShortForge.
// Muestra, por MÓDULO y por MODELO, cuántos tokens y cuánto GASTO (estimado) se consume, para saber
// qué optimizar primero (p. ej. qué conviene cachear). No modifica nada: solo lee el registro.
//
// Uso:
//   node consumo.js            → últimos 7 días
//   node consumo.js 30         → últimos 30 días
//   node consumo.js hoy        → solo hoy
//   node consumo.js --json     → datos crudos (para otros scripts)
//
// El gasto es ESTIMADO: para los motores gratis se usa el precio del modelo de pago equivalente,
// así ves cuánto costaría de verdad al escalar a miles de docentes.

const fs = require('fs'), path = require('path');
let DATA;
try { DATA = require('./lib/util').DATA; } catch (e) { DATA = process.env.SHORTFORGE_DATA || path.join(require('os').homedir(), 'ShortForge-datos'); }
const file = path.join(DATA, 'consumo.json');

let db = {};
try { db = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) {
  console.log('\n📊 Todavía no hay datos de consumo.');
  console.log('   (Se registran solos cuando los docentes usan la IA. Archivo: ' + file + ')\n');
  process.exit(0);
}

const args = process.argv.slice(2);
if (args.includes('--json')) { console.log(JSON.stringify(db, null, 1)); process.exit(0); }

const dias = Object.keys(db).sort();
let ventana;
if (args.includes('hoy')) ventana = dias.slice(-1);
else { const n = parseInt(args.find(a => /^\d+$/.test(a)), 10) || 7; ventana = dias.slice(-n); }

// Agregar la ventana: por módulo, por modelo, y totales.
const porModulo = {}, porModelo = {}, tot = { n: 0, in: 0, out: 0, usd: 0 };
for (const d of ventana) {
  const dia = db[d] || {};
  for (const tarea of Object.keys(dia)) {
    for (const mk of Object.keys(dia[tarea])) {
      const r = dia[tarea][mk];
      const M = porModulo[tarea] = porModulo[tarea] || { n: 0, in: 0, out: 0, usd: 0 };
      M.n += r.n; M.in += r.in; M.out += r.out; M.usd += r.usd;
      const G = porModelo[mk] = porModelo[mk] || { n: 0, in: 0, out: 0, usd: 0 };
      G.n += r.n; G.in += r.in; G.out += r.out; G.usd += r.usd;
      tot.n += r.n; tot.in += r.in; tot.out += r.out; tot.usd += r.usd;
    }
  }
}

const K = n => n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1e3 ? (n / 1e3).toFixed(1) + 'k' : String(n);
const usd = x => '$' + (x < 0.01 ? x.toFixed(4) : x.toFixed(2));
const pad = (s, n) => (s + ' '.repeat(n)).slice(0, n);
const barra = (p) => { const b = Math.round(p / 5); return '█'.repeat(b) + '·'.repeat(20 - b); };

if (!tot.n) { console.log('\n📊 Sin consumo en el periodo elegido.\n'); process.exit(0); }

console.log('\n' + '═'.repeat(64));
console.log('  💰 CONSUMO DE IA · ' + (ventana.length === 1 ? ventana[0] : ventana[0] + ' → ' + ventana[ventana.length - 1]) + '  (' + ventana.length + ' día' + (ventana.length > 1 ? 's' : '') + ')');
console.log('═'.repeat(64));
console.log('  Llamadas: ' + tot.n + '   ·   Tokens: ' + K(tot.in) + ' entrada / ' + K(tot.out) + ' salida   ·   Gasto estimado: ' + usd(tot.usd));
if (ventana.length > 1) console.log('  Promedio por día: ' + usd(tot.usd / ventana.length) + '   ·   Proyección 30 días: ' + usd(tot.usd / ventana.length * 30));

console.log('\n  🧩 POR MÓDULO (lo que más gasta primero — candidatos a cachear):');
const mods = Object.entries(porModulo).sort((a, b) => b[1].usd - a[1].usd);
for (const [t, r] of mods) {
  const p = tot.usd ? r.usd / tot.usd * 100 : 0;
  console.log('   ' + pad(t, 16) + ' ' + barra(p) + ' ' + pad(p.toFixed(0) + '%', 4) + ' ' + pad(usd(r.usd), 9) + ' ' + pad(r.n + ' llam.', 11) + ' ' + K(r.in + r.out) + ' tok');
}

console.log('\n  🤖 POR MODELO:');
const mods2 = Object.entries(porModelo).sort((a, b) => b[1].usd - a[1].usd).slice(0, 12);
for (const [m, r] of mods2) console.log('   ' + pad(m, 30) + ' ' + pad(usd(r.usd), 9) + ' ' + pad(r.n + ' llam.', 11) + ' ' + K(r.in + r.out) + ' tok');

// Recomendación simple: el módulo top es el mejor candidato a caché.
const top = mods[0];
if (top) {
  console.log('\n  💡 RECOMENDACIÓN:');
  console.log('   «' + top[0] + '» es el que más gasta (' + (tot.usd ? (top[1].usd / tot.usd * 100).toFixed(0) : 0) + '% del total).');
  console.log('   Si cacheas sus respuestas repetidas, podrías bajar gran parte de ese gasto.');
  const avgOut = top[1].n ? Math.round(top[1].out / top[1].n) : 0;
  if (avgOut > 2500) console.log('   Además genera respuestas largas (~' + K(avgOut) + ' tok/llamada): revisa si pides más de lo necesario.');
}
// 💾 Ahorro de la caché de Libretín (si hay datos)
try {
  const c = JSON.parse(fs.readFileSync(path.join(require('./lib/util').DATA, 'cache-ia.json'), 'utf8'));
  const h = c.hits || 0, m = c.miss || 0, tot2 = h + m;
  if (tot2 > 0) {
    console.log('  💾 CACHÉ DE LIBRETÍN (ahorro):');
    console.log('   ' + h + ' aciertos de ' + tot2 + ' (' + Math.round(100 * h / tot2) + '%) · ' + (c.items ? c.items.length : 0) + ' respuestas guardadas');
    console.log('   Cada acierto es una generación que NO gastó IA.');
    console.log('\n' + '═'.repeat(64) + '\n');
  } else console.log('\n' + '═'.repeat(64) + '\n');
} catch (e) { console.log('\n' + '═'.repeat(64) + '\n'); }
