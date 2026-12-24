// 🛡️ PRUEBA DE AISLAMIENTO ENTRE INSTITUCIONES — ProfeTok (FASE 1, seguridad).
//
// Qué comprueba: que una institución NO pueda ver ni tocar los datos de otra.
// Levanta el servidor con una base DESECHABLE (no toca tus datos) y crea DOS
// instituciones con datos ficticios:
//   · A = un COLEGIO (su director: Ana)
//   · B = un INSTITUTO (su director: Beto)   ← así probamos que el aislamiento
//                                               funciona también para institutos.
// Luego, con la sesión de A, intenta leer/editar lo de B por su id. Cada intento
// DEBE ser rechazado (sin permiso). Y los listados de A no deben mostrar nada de B.
//
// Uso:  node aula/pruebas/aislamiento.mjs
//   · "✅ AISLAMIENTO OK"  y código 0  → ninguna fuga entre instituciones.
//   · "❌ FUGA DETECTADA"  y código 1  → A alcanzó datos de B: NO desplegar.
//
// No instala nada (solo Node). No usa internet ni IA.

import { spawn } from 'node:child_process';
import { rmSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const AULA = dirname(dirname(fileURLToPath(import.meta.url)));
const DATA = mkdtempSync(join(tmpdir(), 'profetok-aisla-'));
const PORT = 39518;
const BASE = `http://127.0.0.1:${PORT}`;
const sleep = ms => new Promise(r => setTimeout(r, ms));

let ok = 0, fugas = 0;

const srv = spawn(process.execPath, ['server.js'], {
  cwd: AULA,
  env: { ...process.env, AULA_DATA: DATA, AULA_PORT: String(PORT), AULA_SF_URL: '', AULA_IA_TOKEN: '', NODE_ENV: 'test' },
  stdio: ['ignore', 'ignore', 'inherit'],
});

// Llama a la API con un token concreto. Devuelve {status, body}; nunca lanza por HTTP.
const api = async (ruta, body, tok) => {
  const h = { 'content-type': 'application/json' };
  if (tok) h.authorization = 'Bearer ' + tok;
  const res = await fetch(BASE + ruta, { method: body ? 'POST' : 'GET', headers: h, body: body ? JSON.stringify(body) : undefined });
  const j = await res.json().catch(() => ({}));
  return { status: res.status, body: j };
};
// Igual, pero exige éxito (para montar los datos y el control positivo).
const must = async (ruta, body, tok) => {
  const r = await api(ruta, body, tok);
  if (r.status !== 200) throw new Error(`${ruta} → HTTP ${r.status} ${(r.body.error || '').slice(0, 80)}`);
  return r.body;
};

// Un intento de A contra datos de B. PASA si el servidor lo RECHAZA (no 200).
const debeNegar = async (nombre, ruta, body, tok) => {
  try {
    const r = await api(ruta, body, tok);
    if (r.status === 200) { fugas++; console.log(`  ❌ FUGA · ${nombre} → el servidor respondió 200 (dejó pasar)`); return; }
    ok++; console.log(`  ✅ ${nombre} → rechazado (HTTP ${r.status})`);
  } catch (e) { fugas++; console.log(`  ❌ ${nombre} → error inesperado: ${e.message}`); }
};
// Un listado de A no debe contener ningún id de B. PASA si no hay rastro de B.
const noFiltra = async (nombre, fn) => {
  try { const malo = await fn(); if (malo) { fugas++; console.log(`  ❌ FUGA · ${nombre} → apareció un dato de la otra institución`); } else { ok++; console.log(`  ✅ ${nombre} → no muestra datos ajenos`); } }
  catch (e) { fugas++; console.log(`  ❌ ${nombre} → error inesperado: ${e.message}`); }
};
const control = async (nombre, fn) => {
  try { const bien = await fn(); if (bien) { ok++; console.log(`  ✅ ${nombre}`); } else { fugas++; console.log(`  ❌ ${nombre} → el dueño legítimo NO pudo (la prueba estaría mal montada)`); } }
  catch (e) { fugas++; console.log(`  ❌ ${nombre} → ${e.message}`); }
};

(async () => {
  try {
    let arriba = false;
    for (let i = 0; i < 48; i++) { try { const r = await fetch(BASE + '/'); if (r.ok) { arriba = true; break; } } catch (e) {} await sleep(250); }
    if (!arriba) throw new Error('el servidor no arrancó');
    console.log('🛡️  Prueba de aislamiento entre instituciones\n');

    // --- Institución A (colegio) y B (instituto), con datos ficticios ---
    const A = (await must('/api/registro', { nombre: 'Ana Directora', email: 'ana@colegio-a.pe', clave: 'claveAAAA1', colegio: 'Colegio A', tipo: 'colegio' })).token;
    const B = (await must('/api/registro', { nombre: 'Beto Director', email: 'beto@instituto-b.pe', clave: 'claveBBBB1', colegio: 'Instituto B', tipo: 'instituto' })).token;

    // A arma su aula/alumno/evaluación/nota
    const aulaA = (await must('/api/aula', { nombre: '3.° A', nivel: 'primaria', grado: '3', seccion: 'A', escala: 'vigesimal' }, A)).id;
    const cursoA = (await must('/api/aula?id=' + aulaA, null, A)).cursos[0].id;
    const alumnoA = (await must('/api/alumno', { aula_id: aulaA, nombres: 'Aldo', apellidos: 'Alfaro', codigo_inst: 'A1' }, A)).id;

    // B arma los suyos (esto también prueba que los endpoints funcionan para el dueño)
    const aulaB = (await must('/api/aula', { nombre: 'Ciclo I', nivel: 'instituto', grado: '1', seccion: 'U', escala: 'vigesimal' }, B)).id;
    // en institutos no hay cursos base: el docente/secretaria los crea
    const cursoB = (await must('/api/curso', { aula_id: aulaB, nombre: 'Módulo 1' }, B)).id;
    const alumnoB = (await must('/api/alumno', { aula_id: aulaB, nombres: 'Bruno', apellidos: 'Barrios', codigo_inst: 'B1' }, B)).id;
    const evalB = (await must('/api/evaluacion', { aula_id: aulaB, curso_id: cursoB, titulo: 'Parcial B', tipo: 'Prueba', bimestre: 1 }, B)).id;
    await must('/api/notas', { aula_id: aulaB, notas: [{ evaluacion_id: evalB, alumno_id: alumnoB, valor: '18' }], sinAviso: true }, B);

    console.log('— Control positivo (el dueño legítimo SÍ puede con lo suyo) —');
    await control('Ana ve su propia aula A', async () => (await api('/api/aula?id=' + aulaA, null, A)).status === 200);
    await control('Beto ve la nota de su alumno B', async () => {
      const rn = await api('/api/registro-notas?aula=' + aulaB + '&curso=' + cursoB, null, B);
      return rn.status === 200 && Array.isArray(rn.body.notas) && rn.body.notas.some(n => String(n.valor) === '18');
    });

    console.log('\n— Ana (Colegio A) intenta alcanzar datos del Instituto B · todo debe ser rechazado —');
    await debeNegar('Leer el aula de B', '/api/aula?id=' + aulaB, null, A);
    await debeNegar('Ver las notas del aula de B', '/api/registro-notas?aula=' + aulaB + '&curso=' + cursoB, null, A);
    await debeNegar('Ver la asistencia del aula de B', '/api/asistencia?aula=' + aulaB, null, A);
    await debeNegar('Ver los datos del alumno de B', '/api/alumno?id=' + alumnoB, null, A);
    await debeNegar('Matricular a un alumno de B en su propia aula', '/api/matricular', { alumno_id: alumnoB, aula_id: aulaA }, A);
    await debeNegar('Cambiar el turno del alumno de B', '/api/alumno-turno', { alumno_id: alumnoB, turno: 'noche' }, A);
    await debeNegar('Crear un alumno dentro del aula de B', '/api/alumno', { aula_id: aulaB, nombres: 'Intruso', apellidos: 'X' }, A);
    await debeNegar('Crear una evaluación en el aula de B', '/api/evaluacion', { aula_id: aulaB, curso_id: cursoB, titulo: 'Hack', tipo: 'Prueba', bimestre: 1 }, A);
    await debeNegar('Poner notas en el aula de B', '/api/notas', { aula_id: aulaB, notas: [{ evaluacion_id: evalB, alumno_id: alumnoB, valor: '05' }] }, A);
    await debeNegar('Marcar asistencia en el aula de B', '/api/asistencia', { aula_id: aulaB, marcas: { [alumnoB]: 'F' } }, A);
    await debeNegar('Escribir seguimiento socioemocional del alumno de B', '/api/seguimiento', { alumno_id: alumnoB, categoria: 'conducta', nota: 'x', plan: 'y' }, A);
    await debeNegar('Crear un comunicado en el aula de B', '/api/comunicado', { aula_id: aulaB, texto: 'hola' }, A);
    await debeNegar('Crear un evento en el aula de B', '/api/evento', { aula_id: aulaB, titulo: 'Reunión intrusa', fecha: '2030-01-01' }, A);
    await debeNegar('Borrar al alumno de B', '/api/alumno-borrar', { id: alumnoB }, A);
    await debeNegar('Generar acceso de familia del alumno de B', '/api/acceso-familia', { alumno_id: alumnoB }, A);

    console.log('\n— Los listados de Ana no deben contener nada de B —');
    await noFiltra('«Mis aulas» de Ana no incluye el aula de B', async () => {
      const yo = await must('/api/yo', null, A); return (yo.aulas || []).some(a => a.id === aulaB);
    });

    console.log('');
    if (fugas === 0) console.log(`✅ AISLAMIENTO OK — ${ok} comprobaciones pasaron. Ninguna fuga entre instituciones.`);
    else console.log(`❌ FUGA DETECTADA — ${fugas} problema(s) de ${ok + fugas}. NO desplegar.`);
  } catch (e) {
    console.log('\n❌ FALLÓ — error inesperado: ' + (e && e.message ? e.message : e));
    fugas = fugas || 1;
  } finally {
    try { srv.kill('SIGKILL'); } catch (e) {}
    try { rmSync(DATA, { recursive: true, force: true }); } catch (e) {}
    process.exit(fugas ? 1 : 0);
  }
})();
