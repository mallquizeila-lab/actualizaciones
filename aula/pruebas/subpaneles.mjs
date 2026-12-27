// 🧑‍🏫 PRUEBA de los subpaneles: Docente de Educación Física (variante de área) y Auxiliar de educación.
// Verifica los permisos NUEVOS y, sobre todo, que el AISLAMIENTO entre colegios siga intacto.
// Datos 100% inventados y base desechable. No llama a internet ni a la IA.  Uso:  node pruebas/subpaneles.mjs
import { spawn } from 'node:child_process';
import { rmSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const AULA = dirname(dirname(fileURLToPath(import.meta.url)));
const DATA = mkdtempSync(join(tmpdir(), 'ptk-sub-'));
const PORT = 39544, BASE = `http://127.0.0.1:${PORT}`;
const sleep = ms => new Promise(r => setTimeout(r, ms));
let ok = 0, fallos = 0;
const paso = async (n, fn) => { try { const r = await fn(); if (r === false) throw new Error('condición no cumplida'); ok++; console.log('  ✅ ' + n); } catch (e) { fallos++; console.log('  ❌ ' + n + '  →  ' + (e?.message || e)); } };

const srv = spawn(process.execPath, ['server.js'], { cwd: AULA, env: { ...process.env, AULA_DATA: DATA, AULA_PORT: String(PORT), AULA_SF_URL: '', AULA_IA_TOKEN: '', NODE_ENV: 'test' }, stdio: ['ignore', 'ignore', 'inherit'] });

const api = async (ruta, body, tok) => {
  const h = { 'content-type': 'application/json' }; if (tok) h.authorization = 'Bearer ' + tok;
  const res = await fetch(BASE + ruta, { method: body ? 'POST' : 'GET', headers: h, body: body ? JSON.stringify(body) : undefined });
  const j = await res.json().catch(() => ({})); if (!res.ok) { const e = new Error(j.error || ('HTTP ' + res.status)); e.status = res.status; throw e; } return j;
};
// Espera que una llamada sea RECHAZADA (aislamiento/permiso). Pasa solo si lanza error.
const rechazado = async (fn) => { try { await fn(); return false; } catch (e) { return true; } };

(async () => {
  try {
    let up = false; for (let i = 0; i < 60; i++) { try { if ((await fetch(BASE + '/')).ok) { up = true; break; } } catch (e) {} await sleep(250); }
    if (!up) { console.log('  ❌ el servidor no arrancó'); process.exit(1); }
    console.log('🧑‍🏫 Prueba de subpaneles (E. Física + Auxiliar) y aislamiento\n');

    // ---------- Colegio A ----------
    const A = (await api('/api/registro', { nombre: 'Directora A', email: 'dirA@p.pe', clave: 'clave1234', colegio: 'IE Alfa', tipo: 'colegio' })).token;
    const aula1 = (await api('/api/aula', { nombre: '3.° A', nivel: 'primaria', grado: '3', seccion: 'A', escala: 'vigesimal' }, A)).id;
    const aula2 = (await api('/api/aula', { nombre: '4.° A', nivel: 'primaria', grado: '4', seccion: 'A', escala: 'vigesimal' }, A)).id;
    const d1 = await api('/api/aula?id=' + aula1, null, A);
    const efCurso = d1.cursos.find(c => /Física/i.test(c.nombre)).id;
    const matCurso = d1.cursos.find(c => /Matemática/i.test(c.nombre)).id;
    const alumno1 = (await api('/api/alumno', { aula_id: aula1, nombres: 'Lucía', apellidos: 'Ríos' }, A)).id;

    // Docente de E. Física (área) que cubre aula1 y aula2
    const ef = await api('/api/docente', { nombre: 'Prof EF', email: 'ef@p.pe', variante: 'area', area: 'Educación Física', aulas: [aula1, aula2] }, A);
    // Auxiliar que cubre aula1
    const aux = await api('/api/docente', { nombre: 'Aux Juan', email: 'aux@p.pe', variante: 'auxiliar', aulas: [aula1] }, A);
    const efTok = (await api('/api/entrar', { email: 'ef@p.pe', clave: ef.clave })).token;
    const auxTok = (await api('/api/entrar', { email: 'aux@p.pe', clave: aux.clave })).token;

    // ---------- Colegio B (para el aislamiento) ----------
    const B = (await api('/api/registro', { nombre: 'Director B', email: 'dirB@p.pe', clave: 'clave1234', colegio: 'IE Beta', tipo: 'colegio' })).token;
    const aulaB = (await api('/api/aula', { nombre: '1.° B', nivel: 'primaria', grado: '1', seccion: 'B', escala: 'vigesimal' }, B)).id;
    const alumnoB = (await api('/api/alumno', { aula_id: aulaB, nombres: 'Mateo', apellidos: 'Soto' }, B)).id;

    console.log('— Docente de Educación Física —');
    await paso('Su alcance es "área"', async () => (await api('/api/yo', null, efTok)).usuario.alcance?.tipo === 'area');
    await paso('Ve sus 2 aulas de cobertura en el menú', async () => { const a = (await api('/api/yo', null, efTok)).aulas.map(x => x.id); return a.includes(aula1) && a.includes(aula2); });
    await paso('Puede evaluar SU área (Educación Física)', async () => !!(await api('/api/evaluacion', { aula_id: aula1, curso_id: efCurso, titulo: 'Motricidad', tipo: 'Prueba', bimestre: 1 }, efTok)).id);
    await paso('NO puede evaluar otra área (Matemática)', async () => rechazado(() => api('/api/evaluacion', { aula_id: aula1, curso_id: matCurso, titulo: 'Sumas', tipo: 'Prueba', bimestre: 1 }, efTok)));
    await paso('Puede tomar asistencia en su aula', async () => (await api('/api/asistencia', { aula_id: aula1, marcas: { [alumno1]: 'P' } }, efTok)).ok === 1);

    console.log('\n— Auxiliar de educación —');
    await paso('Su alcance es "auxiliar"', async () => (await api('/api/yo', null, auxTok)).usuario.alcance?.tipo === 'auxiliar');
    await paso('Ve su aula de cobertura', async () => (await api('/api/yo', null, auxTok)).aulas.some(x => x.id === aula1));
    await paso('Toma asistencia', async () => (await api('/api/asistencia', { aula_id: aula1, marcas: { [alumno1]: 'T' } }, auxTok)).ok === 1);
    await paso('Registra incidencia de conducta (bitácora)', async () => !!(await api('/api/incidencia', { alumno_id: alumno1, tipo: 'conducta', descripcion: 'Llegó tarde 3 veces' }, auxTok)).id);
    await paso('NO pone notas/evaluaciones', async () => rechazado(() => api('/api/evaluacion', { aula_id: aula1, curso_id: efCurso, titulo: 'x', tipo: 'Prueba', bimestre: 1 }, auxTok)));
    await paso('NO crea tareas (contenido)', async () => rechazado(() => api('/api/tarea', { aula_id: aula1, titulo: 'Tarea', descripcion: 'x', entrega: '2027-01-10' }, auxTok)));
    await paso('NO crea recursos (contenido)', async () => rechazado(() => api('/api/recurso', { aula_id: aula1, titulo: 'Video', url: 'https://youtu.be/abc' }, auxTok)));

    console.log('\n— AISLAMIENTO entre colegios (lo crítico) —');
    await paso('E. Física de A NO toma asistencia en aula de B', async () => rechazado(() => api('/api/asistencia', { aula_id: aulaB, marcas: { [alumnoB]: 'P' } }, efTok)));
    await paso('E. Física de A NO ve datos del aula de B', async () => rechazado(() => api('/api/aula?id=' + aulaB, null, efTok)));
    await paso('Auxiliar de A NO ve al alumno de B', async () => rechazado(() => api('/api/alumno?id=' + alumnoB, null, auxTok)));
    await paso('El director A NO puede asignarle a E. Física un aula de B', async () => {
      await api('/api/alcance', { usuario_id: (await api('/api/yo', null, A)).docentes.find(x => x.email === 'ef@p.pe').id, variante: 'area', area: 'Educación Física', aulas: [aula1, aulaB] }, A);
      const aulas = (await api('/api/yo', null, efTok)).aulas.map(x => x.id);
      return !aulas.includes(aulaB) && aulas.includes(aula1); // el aula ajena fue ignorada; la propia sigue
    });
    await paso('Un docente de A no entra con token a /api/dueno', async () => rechazado(() => api('/api/dueno', null, efTok)));

    console.log('');
    if (fallos === 0) console.log(`✅ TODO BIEN — ${ok} comprobaciones pasaron.`);
    else console.log(`❌ FALLÓ — ${fallos} de ${ok + fallos}.`);
  } catch (e) { console.log('\n❌ error inesperado: ' + (e?.message || e)); fallos = fallos || 1; }
  finally { try { srv.kill('SIGKILL'); } catch (e) {} try { rmSync(DATA, { recursive: true, force: true }); } catch (e) {} process.exit(fallos ? 1 : 0); }
})();
