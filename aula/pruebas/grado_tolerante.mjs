// Prueba: la detección de grado del contenido automático y de los juegos es TOLERANTE al formato con que
// el docente escribió el grado ("3", "3.°", "3°", "3ro", "tercero", "III"…). Sin esto, un aula con grado
// "3.°" se quedaría sin contenido automático. No necesita servidor ni DB real.
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const C = require('../contenido_cneb.js');

let fallos = 0;
const ok = (cond, msg) => { if (!cond) { fallos++; console.log('❌ ' + msg); } else console.log('✅ ' + msg); };

const noop = () => {};
const m = C.crear({ db: { exec: noop }, q: () => [], q1: () => null, run: () => ({ changes: 0 }), veAlumno: () => true, alumnosVisibles: () => new Set() });

const casos = { '3': '3', '3.°': '3', '3°': '3', '3ro': '3', 'tercero': '3', 'III': '3', 'grado 3': '3', '  3 ': '3', '1.°': '1', 'primero': '1', '6to': '6', 'sexto': '6' };
for (const [k, v] of Object.entries(casos)) ok(m.gradoClave(k) === v, `gradoClave("${k}") → "${v}"`);

ok(m.elegible('primaria', '3.°'), 'aula primaria "3.°" es elegible');
ok(m.elegible('Primaria', 'tercero'), 'aula primaria "tercero" es elegible');
ok(!m.elegible('primaria', '9'), 'grado inexistente (9) NO es elegible');
ok(m.curadosDe('primaria', '3.°', 'Matemática').length > 0, 'hay banco de Matemática para "3.°" (con acento/mayúscula)');
ok(m.curadosDe('primaria', '3°', 'Comunicación').length > 0, 'hay banco de Comunicación para "3°"');

// bank_id estable sin importar el formato del grado (dedupe no se rompe por "3" vs "3.°")
// (se valida indirectamente: ambos formatos resuelven al mismo banco de 3.°)
ok(m.curadosDe('primaria', '3', 'Matemática').length === m.curadosDe('primaria', '3.°', 'Matemática').length, '"3" y "3.°" resuelven el mismo banco');

// Secundaria 1.°–5.° con banco de Matemática y Comunicación (sin cruce de grados).
for (const g of ['1', '2', '3', '4', '5']) {
  ok(m.elegible('secundaria', g + '.°'), `aula secundaria "${g}.°" es elegible`);
  ok(m.curadosDe('secundaria', g + '.°', 'Matemática').length > 0, `hay banco de Matemática para ${g}.° de secundaria`);
  ok(m.curadosDe('secundaria', g + '.°', 'Comunicación').length > 0, `hay banco de Comunicación para ${g}.° de secundaria`);
}
ok(!m.elegible('secundaria', '6'), 'secundaria 6.° (no existe) NO es elegible');
// Aislamiento de nivel: 1.° de secundaria ≠ 1.° de primaria.
ok(m.curadosDe('secundaria', '1.°', 'Matemática')[0].enunciado !== m.curadosDe('primaria', '1.°', 'Matemática')[0].enunciado, 'secundaria 1.° no trae contenido de primaria 1.°');

if (fallos) { console.log(`\n❌ ${fallos} fallo(s)`); process.exit(1); }
console.log('\n✅ TODO BIEN (grado tolerante: el contenido automático llega aunque el grado se escriba "3.°", "tercero", "III"…)');
