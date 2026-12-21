// Prueba unitaria: la dificultad del cálculo mental de los juegos sube con el GRADO y, sobre todo,
// con el NIVEL. Un alumno de secundaria NO debe recibir operaciones de primaria baja. Sin servidor ni DB.
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const J = require('../juegos.js');

let fallos = 0;
const ok = (cond, msg) => { if (!cond) { fallos++; console.log('❌ ' + msg); } else console.log('✅ ' + msg); };

const noop = () => {};
const m = J.crear({ db: { exec: noop }, q: () => [], q1: () => null, run: () => ({ changes: 0 }), veAlumno: () => true, alumnosVisibles: () => new Set(), esStaff: () => false });
const op = m._opGrado;
ok(typeof op === 'function', 'se expone _opGrado(nivel, grado)');

// Muestreo: resolvemos muchas operaciones y medimos el valor del resultado como proxy de dificultad.
const muestra = (nivel, grado, n = 400) => { let max = 0, suma = 0, tieneMult = false, tieneCuadrado = false; for (let i = 0; i < n; i++) { const o = op(nivel, grado); const v = Math.abs(o.res); max = Math.max(max, v); suma += v; if (/[×÷]/.test(o.texto)) tieneMult = true; if (/²|10% de/.test(o.texto)) tieneCuadrado = true; } return { max, prom: suma / n, tieneMult, tieneCuadrado }; };

const prim1 = muestra('primaria', '1.°');
const prim6 = muestra('primaria', '6.°');
const sec1 = muestra('secundaria', '1.°');
const sec5 = muestra('secundaria', '5.°');

// 1.° de primaria: solo sumas/restas pequeñas, nada de × ÷ ² ni %.
ok(!prim1.tieneMult && !prim1.tieneCuadrado, 'primaria 1.° es solo suma/resta simple');
ok(prim1.max <= 40, 'primaria 1.° usa números pequeños (≤40)');

// Secundaria 1.° debe ser claramente MÁS difícil que primaria 1.° (y que 6.° de primaria).
ok(sec1.prom > prim1.prom * 2, 'secundaria 1.° es bastante más difícil que primaria 1.°');
ok(sec1.prom > prim6.prom, 'secundaria 1.° es más difícil que primaria 6.°');
ok(sec1.tieneMult, 'secundaria 1.° incluye multiplicación/división');
ok(sec1.max > prim6.max, 'secundaria alcanza números mayores que primaria 6.°');

// Toda secundaria entra al tramo exigente (incluye cuadrados o %).
ok(sec1.tieneCuadrado || sec5.tieneCuadrado, 'secundaria incluye cuadrados o porcentajes');

if (fallos) { console.log(`\n❌ ${fallos} fallo(s)`); process.exit(1); }
console.log('\n✅ TODO BIEN (juegos: la dificultad respeta grado y nivel; secundaria no recibe operaciones de primaria)');
