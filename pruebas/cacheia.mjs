// 💾 PRUEBA DE LA CACHÉ DE LIBRETÍN (con aislamiento) — FASE 3.
// No usa IA ni red: prueba la lógica de la caché y su aislamiento con datos ficticios.
//   node pruebas/cacheia.mjs   →  "✅ CACHÉ OK" (código 0) / "❌ FALLÓ" (código 1)
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const DIR = mkdtempSync(join(tmpdir(), 'profetok-cache-'));
process.env.SHORTFORGE_DATA = DIR;               // la caché escribe en DIR/data, no en tu home
const require = createRequire(import.meta.url);
const cache = require(join(ROOT, 'lib', 'cacheia.js'));

let ok = 0, fallos = 0;
const paso = (n, fn) => { try { if (fn() === false) throw new Error('condición no cumplida'); ok++; console.log('  ✅ ' + n); } catch (e) { fallos++; console.log('  ❌ ' + n + ' → ' + (e.message || e)); } };

const generico = [{ role: 'system', content: 'Eres un asistente pedagógico.' }, { role: 'user', content: 'Sesión de aprendizaje sobre fracciones, 3.° de primaria, área Matemática.' }];
const otroTema = [{ role: 'system', content: 'Eres un asistente pedagógico.' }, { role: 'user', content: 'Sesión de aprendizaje sobre el ciclo del agua, 4.° de primaria, área Ciencia.' }];
const conPersonal = [{ role: 'user', content: 'Informe de Juan Pérez, apellido Pérez, DNI 45678912.' }];

try {
  console.log('💾 Prueba de la caché de Libretín\n');

  paso('Una sesión genérica SÍ es cacheable', () => cache.cacheable('centro-sesion', generico, false) === true);
  paso('Una tarea fuera de la lista blanca (correccion) NO es cacheable', () => cache.cacheable('correccion', generico, false) === false);
  paso('Con fotos (examen) NUNCA se cachea', () => cache.cacheable('centro-sesion', generico, true) === false);
  paso('Texto con datos personales (DNI/apellido) NO se cachea', () => cache.cacheable('centro-sesion', conPersonal, false) === false);

  const k1 = cache.clave('centro-sesion', generico, true);
  const k2 = cache.clave('centro-sesion', generico, true);
  const k3 = cache.clave('centro-sesion', otroTema, true);
  paso('La misma petición da la misma clave', () => k1 === k2);
  paso('Una petición distinta da clave distinta (no se sirve cruzado)', () => k1 !== k3);

  paso('Antes de guardar, no hay acierto', () => cache.get(k1) === null);
  cache.set(k1, 'CONTENIDO-SESION-FRACCIONES');
  paso('Después de guardar, devuelve el contenido', () => cache.get(k1) === 'CONTENIDO-SESION-FRACCIONES');
  paso('Otro tema (otra clave) sigue sin acierto → no recibe lo de la otra', () => cache.get(k3) === null);

  // Aislamiento: dos instituciones con la MISMA petición genérica comparten (ahorro, sin datos privados);
  // una petición con datos propios tendría otro texto → otra clave → jamás llega a otra institución.
  paso('Dos instituciones con input idéntico genérico comparten la misma clave (ahorro seguro)', () => {
    const colegioA = cache.clave('centro-sesion', generico, true);
    const institutoB = cache.clave('centro-sesion', generico, true);
    return colegioA === institutoB && cache.get(colegioA) === 'CONTENIDO-SESION-FRACCIONES';
  });

  const s = cache.stats();
  paso('Las estadísticas cuentan aciertos y fallos', () => typeof s.hits === 'number' && typeof s.miss === 'number' && s.entradas >= 1);

  console.log('');
  if (fallos === 0) console.log(`✅ CACHÉ OK — ${ok} comprobaciones pasaron (lógica y aislamiento).`);
  else console.log(`❌ FALLÓ — ${fallos} problema(s) de ${ok + fallos}.`);
} catch (e) {
  console.log('\n❌ FALLÓ — error inesperado: ' + (e.message || e)); fallos = fallos || 1;
} finally {
  try { rmSync(DIR, { recursive: true, force: true }); } catch (e) {}
  process.exit(fallos ? 1 : 0);
}
