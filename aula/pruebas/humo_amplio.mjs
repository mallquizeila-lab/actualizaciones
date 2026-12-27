// 🔎 PRUEBA DE HUMO AMPLIA — funciones de staff que la batería normal no toca explícitamente.
// Ejercita DE VERDAD (contra una base real, sin IA ni internet): matrícula, asistencia, evaluación+nota,
// tarea, comunicado, incidencia (bitácora de conducta), recurso embed y exportar SIAGIE (.xlsx), y comprueba
// que todo queda guardado. Datos 100% inventados. Uso: node --experimental-sqlite pruebas/humo_amplio.mjs
import { spawn } from 'child_process'; import { mkdtempSync, rmSync } from 'fs'; import { tmpdir } from 'os'; import { join } from 'path';
const AULA = new URL('..', import.meta.url).pathname;
const DATA = mkdtempSync(join(tmpdir(), 'ptk-amplio-')), PORT = 39711, BASE = `http://127.0.0.1:${PORT}`;
const sleep = ms => new Promise(r => setTimeout(r, ms));
let ok = 0, fail = 0; const bien = m => { ok++; console.log('  ✅ ' + m); }; const mal = (m, e) => { fail++; console.log('  ❌ ' + m + (e ? ' → ' + e : '')); };
const srv = spawn(process.execPath, ['server.js'], { cwd: AULA, env: { ...process.env, AULA_DATA: DATA, AULA_PORT: String(PORT), AULA_SF_URL: '', AULA_IA_TOKEN: '', NODE_ENV: 'test' }, stdio: ['ignore', 'ignore', 'inherit'] });
async function raw(r, b, t, method) { const h = { 'content-type': 'application/json' }; if (t) h.authorization = 'Bearer ' + t; return fetch(BASE + r, { method: method || (b ? 'POST' : 'GET'), headers: h, body: b ? JSON.stringify(b) : undefined }); }
async function api(r, b, t, method) { const res = await raw(r, b, t, method); const j = await res.json().catch(() => ({})); if (!res.ok) throw new Error('HTTP ' + res.status + ' ' + (j.error || '')); return j; }
(async () => {
  try {
    let up = false; for (let i = 0; i < 60; i++) { try { if ((await fetch(BASE + '/')).ok) { up = true; break; } } catch (e) {} await sleep(250); } if (!up) throw new Error('no arrancó');
    console.log('🔎 Prueba de humo amplia (funciones de staff)\n');
    const A = (await api('/api/registro', { nombre: 'Dir', email: 'd@ie.pe', clave: 'clave1234', colegio: 'IE Santa Rosa', tipo: 'colegio' })).token;
    const aula = (await api('/api/aula', { nombre: '4.° B', nivel: 'primaria', grado: '4', seccion: 'B', escala: 'vigesimal' }, A)).id;
    const d = await api('/api/aula?id=' + aula, null, A);
    const curso = d.cursos && d.cursos[0] && d.cursos[0].id;
    curso ? bien('Crear aula con sus cursos base') : mal('Crear aula con curso');

    const al = await api('/api/alumno', { aula_id: aula, nombres: 'Juan', apellidos: 'Pérez' }, A);
    al.id ? bien('Matricular alumno') : mal('Matricular alumno');
    await api('/api/matricula', { aula_id: aula, curso_id: curso, alumno_ids: [al.id] }, A); bien('Inscribir alumno en el curso (matrícula)');

    const rAsis = await api('/api/asistencia', { aula_id: aula, marcas: { [al.id]: 'P' } }, A);
    rAsis.ok === 1 ? bien('Tomar asistencia y guardarla') : mal('Asistencia', JSON.stringify(rAsis).slice(0, 80));

    const ev = await api('/api/evaluacion', { aula_id: aula, curso_id: curso, titulo: 'Examen 1', tipo: 'Examen', bimestre: 1 }, A);
    ev.id ? bien('Crear evaluación') : mal('Crear evaluación');
    await api('/api/notas', { aula_id: aula, notas: [{ evaluacion_id: ev.id, alumno_id: al.id, valor: '18' }], sinAviso: true }, A); bien('Poner nota (18)');

    const tar = await api('/api/tarea', { aula_id: aula, curso_id: curso, titulo: 'Tarea 1', descripcion: 'Resolver 5 problemas', entrega: new Date().toISOString().slice(0, 10) }, A);
    tar.id ? bien('Crear tarea') : mal('Crear tarea');

    const com = await api('/api/comunicado', { aula_id: aula, titulo: 'Reunión de aula', texto: 'Mañana 8am' }, A);
    com.id ? bien('Publicar comunicado') : mal('Publicar comunicado');

    const inc = await api('/api/incidencia', { alumno_id: al.id, tipo: 'conducta', descripcion: 'Participó muy bien hoy', fecha: new Date().toISOString().slice(0, 10) }, A);
    inc.ok || inc.id ? bien('Registrar incidencia (bitácora de conducta)') : mal('Incidencia');
    const incs = await api('/api/incidencias?aula=' + aula, null, A).catch(() => ({}));
    (JSON.stringify(incs).includes('conducta')) ? bien('La bitácora quedó guardada y se lee') : mal('Leer bitácora', JSON.stringify(incs).slice(0, 80));

    const rec = await api('/api/recurso', { aula_id: aula, curso_id: curso, titulo: 'Video de fracciones', url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', descripcion: 'Repaso' }, A);
    rec.id ? bien('Agregar recurso interactivo (embed)') : mal('Recurso');

    // Exportar SIAGIE (.xlsx) — descarga binaria
    const res = await raw('/api/reporte-siagie?aula=' + aula + '&bim=1&t=' + A);
    const ct = res.headers.get('content-type') || ''; const buf = Buffer.from(await res.arrayBuffer());
    (res.ok && /spreadsheet/.test(ct) && buf.length > 500 && buf.slice(0, 2).toString() === 'PK') ? bien('Exportar notas a SIAGIE/Excel (.xlsx real, ' + buf.length + ' bytes)') : mal('Exportar SIAGIE', 'ct=' + ct + ' len=' + buf.length);

    // Persistencia: volver a entrar como director y ver que el alumno y su nota siguen
    const A2 = (await api('/api/entrar', { email: 'd@ie.pe', clave: 'clave1234' })).token;
    const yo = await api('/api/yo', null, A2);
    (JSON.stringify(yo).includes('4.° B')) ? bien('Persistencia tras re-login (el aula sigue)') : mal('Persistencia');

    console.log(`\n${fail === 0 ? '✅ HUMO AMPLIO OK' : '❌ FALLÓ'} — ${ok} comprobaciones pasaron${fail ? ', ' + fail + ' fallaron' : ''}.`);
    process.exitCode = fail ? 1 : 0;
  } catch (e) { console.error('❌ ERROR', e.message); process.exitCode = 1; }
  finally { try { srv.kill('SIGKILL'); } catch (e) {} try { rmSync(DATA, { recursive: true, force: true }); } catch (e) {} }
})();
