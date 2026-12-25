// 🎓 PRUEBA DEL MOTOR ACADÉMICO CONFIGURABLE (FASE 4). Sin servidor ni IA.
//   node aula/pruebas/academico.mjs  →  "✅ ACADÉMICO OK" (0) / "❌ FALLÓ" (1)
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const AULA = dirname(dirname(fileURLToPath(import.meta.url)));
const require = createRequire(import.meta.url);
const ac = require(join(AULA, 'academico.js'));

let ok = 0, fallos = 0;
const paso = (n, v) => { if (v) { ok++; console.log('  ✅ ' + n); } else { fallos++; console.log('  ❌ ' + n); } };

console.log('🎓 Prueba del motor académico configurable\n');

const colegio = ac.config('colegio');
paso('Colegio usa «Aula»/«Grado» y bimestres por defecto', colegio.grupo === 'Aula' && colegio.nivel === 'Grado' && colegio.periodoDefecto === 'bimestre');
paso('Colegio ofrece escala vigesimal resuelta (0 a 20)', colegio.escalas.some(e => e.id === 'vigesimal' && e.max === 20));

const inst = ac.config('instituto');
paso('Instituto usa «Ciclo» y maneja carrera', inst.nivel === 'Ciclo' && inst.usaCarrera === true);
paso('Instituto sugiere semestres', inst.periodos.some(p => p.id === 'semestre'));

const aca = ac.config('academia');
paso('Academia usa niveles y periodo mensual por defecto', aca.nivel === 'Nivel' && aca.periodoDefecto === 'mensual');

const cet = ac.config('cetpro');
paso('CETPRO usa «Taller»/«Instructor» y módulos', cet.grupo === 'Taller' && cet.terminos.docente === 'Instructor' && cet.periodoDefecto === 'modular');

const cap = ac.config('capacitacion');
paso('Capacitación evalúa por defecto Aprobado/Desaprobado', cap.escalaDefecto === 'binaria' && cap.escalas.some(e => e.id === 'binaria'));

paso('Un tipo desconocido cae en «colegio» (no rompe lo actual)', ac.config('loquesea').tipo === 'colegio' && ac.config(null).tipo === 'colegio' && ac.config(undefined).grupo === 'Aula');
paso('Están los 5 tipos disponibles', ac.TIPOS.length === 5 && ['colegio', 'instituto', 'academia', 'cetpro', 'capacitacion'].every(t => ac.TIPOS.includes(t)));
paso('Cada config trae periodos y escalas como objetos listos', [colegio, inst, aca, cet, cap].every(c => Array.isArray(c.periodos) && c.periodos.length && Array.isArray(c.escalas) && c.escalas.length && c.terminos.estudiante));

console.log('');
if (fallos === 0) console.log(`✅ ACADÉMICO OK — ${ok} comprobaciones pasaron.`);
else console.log(`❌ FALLÓ — ${fallos} problema(s) de ${ok + fallos}.`);
process.exit(fallos ? 1 : 0);
