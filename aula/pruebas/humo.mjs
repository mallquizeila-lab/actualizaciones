// 🔥 PRUEBA DE HUMO de ProfeTok — red de seguridad de la actualización nocturna.
//
// Qué hace: levanta el servidor con una base de datos DESECHABLE (no toca tus datos),
// recorre el camino principal que usa un docente de verdad y, si algo básico está roto,
// termina con error (código de salida 1). Si todo pasa, termina con código 0.
//
// Camino que verifica: arranque → registro → sesión → crear aula (con cursos) →
// crear alumno → marcar asistencia → crear evaluación → poner nota → acceso de la familia →
// pantalla «Mi asistente» → que carguen los archivos del sitio (app.js, centro.js, estilos, sw).
//
// Cómo usarlo (y cómo debe usarlo el actualizador del VPS):
//   node aula/pruebas/humo.mjs
//   - Si imprime "✅ TODO BIEN" y sale con código 0  → es seguro cambiar VERSION y reiniciar.
//   - Si imprime "❌ FALLÓ" y sale con código 1      → NO actualices: deja la versión anterior.
// En el actualizador (ejemplo): corre esto con la versión NUEVA ya descargada, en una carpeta
// aparte; solo si sale 0, recién copias los archivos a producción y reinicias. Así un bug nunca
// llega a los docentes.
//
// No necesita instalar nada (solo Node). No llama a internet ni a la IA.

import { spawn } from 'node:child_process';
import { rmSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const AULA = dirname(dirname(fileURLToPath(import.meta.url))); // .../aula
const DATA = mkdtempSync(join(tmpdir(), 'profetok-humo-'));
const PORT = 39517;
const BASE = `http://127.0.0.1:${PORT}`;
const sleep = ms => new Promise(r => setTimeout(r, ms));

let ok = 0, fallos = 0;
const paso = async (nombre, fn) => {
  try { const r = await fn(); if (r === false) throw new Error('condición no cumplida'); ok++; console.log('  ✅ ' + nombre); }
  catch (e) { fallos++; console.log('  ❌ ' + nombre + '  →  ' + (e && e.message ? e.message : e)); }
};

// Arranca el servidor con datos desechables; sin IA ni correo (no hace falta para el camino base).
const srv = spawn(process.execPath, ['server.js'], {
  cwd: AULA,
  env: { ...process.env, AULA_DATA: DATA, AULA_PORT: String(PORT), AULA_SF_URL: '', AULA_IA_TOKEN: '', NODE_ENV: 'test' },
  stdio: ['ignore', 'ignore', 'inherit'],
});

let TOK = null;
const api = async (ruta, body, { raw = false } = {}) => {
  const h = { 'content-type': 'application/json' };
  if (TOK) h.authorization = 'Bearer ' + TOK;
  const res = await fetch(BASE + ruta, { method: body ? 'POST' : 'GET', headers: h, body: body ? JSON.stringify(body) : undefined });
  if (raw) return res;
  const j = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error('HTTP ' + res.status + ' ' + (j.error || JSON.stringify(j)).slice(0, 120));
  return j;
};

(async () => {
  try {
    // Espera a que el servidor conteste (hasta ~12 s)
    let arriba = false;
    for (let i = 0; i < 48; i++) { try { const r = await fetch(BASE + '/'); if (r.ok) { arriba = true; break; } } catch (e) {} await sleep(250); }
    if (!arriba) { console.log('  ❌ el servidor no arrancó'); fallos++; throw new Error('sin arranque'); }
    console.log('🔥 Prueba de humo de ProfeTok\n');

    let aulaId, alumnoId, cursoId, evalId;

    await paso('El servidor responde en la página principal', async () => {
      const r = await fetch(BASE + '/'); return r.ok;
    });
    await paso('Registro de un docente/director nuevo', async () => {
      const r = await api('/api/registro', { nombre: 'Prof Humo', email: 'humo@prueba.pe', clave: 'clave1234', colegio: 'IE Prueba', tipo: 'colegio' });
      TOK = r.token; return !!TOK;
    });
    await paso('La sesión funciona (datos del usuario)', async () => {
      const yo = await api('/api/yo'); return !!(yo.usuario && yo.usuario.rol);
    });
    await paso('Entrega la configuración académica del tipo de institución', async () => {
      const yo = await api('/api/yo'); return !!(yo.academico && yo.academico.grupo && Array.isArray(yo.academico.escalas) && yo.academico.escalas.length);
    });
    await paso('Crear un aula (y sus cursos base)', async () => {
      const r = await api('/api/aula', { nombre: '3.° B', nivel: 'primaria', grado: '3', seccion: 'B', escala: 'vigesimal' });
      aulaId = r.id; return !!aulaId;
    });
    await paso('El aula trae sus cursos', async () => {
      const d = await api('/api/aula?id=' + aulaId); cursoId = d.cursos && d.cursos[0] && d.cursos[0].id;
      return Array.isArray(d.cursos) && d.cursos.length > 0 && !!cursoId;
    });
    await paso('Matricular un alumno', async () => {
      const r = await api('/api/alumno', { aula_id: aulaId, nombres: 'María', apellidos: 'Quispe', codigo_inst: '501' });
      alumnoId = r.id; return !!alumnoId;
    });
    await paso('Marcar asistencia (presente)', async () => {
      const r = await api('/api/asistencia', { aula_id: aulaId, marcas: { [alumnoId]: 'P' } }); return r.ok === 1;
    });
    await paso('Crear una evaluación', async () => {
      const r = await api('/api/evaluacion', { aula_id: aulaId, curso_id: cursoId, titulo: 'Prueba de humo', tipo: 'Prueba', bimestre: 1 });
      evalId = r.id; return !!evalId;
    });
    await paso('Poner una nota y que quede guardada', async () => {
      await api('/api/notas', { aula_id: aulaId, notas: [{ evaluacion_id: evalId, alumno_id: alumnoId, valor: '15' }], sinAviso: true });
      const rn = await api('/api/registro-notas?aula=' + aulaId + '&curso=' + cursoId);
      return Array.isArray(rn.notas) && rn.notas.some(n => String(n.valor) === '15' && n.alumno_id === alumnoId);
    });
    await paso('Generar el acceso de la familia', async () => {
      const r = await api('/api/acceso-familia', { alumno_id: alumnoId });
      return !!(r.usuario && r.clave);
    });
    await paso('Carga la pantalla «Mi asistente»', async () => {
      const a = await api('/api/asistente');
      return Array.isArray(a.historial) && Array.isArray(a.aulas);
    });
    for (const f of ['/app.js', '/centro.js', '/estilos.css', '/sw.js', '/index.html']) {
      await paso('El sitio sirve ' + f, async () => { const r = await fetch(BASE + f); return r.ok; });
    }

    console.log('');
    if (fallos === 0) { console.log(`✅ TODO BIEN — ${ok} comprobaciones pasaron. Es seguro actualizar.`); }
    else { console.log(`❌ FALLÓ — ${fallos} problema(s) de ${ok + fallos}. NO actualices: deja la versión anterior.`); }
  } catch (e) {
    console.log('\n❌ FALLÓ — error inesperado: ' + (e && e.message ? e.message : e));
    fallos = fallos || 1;
  } finally {
    try { srv.kill('SIGKILL'); } catch (e) {}
    try { rmSync(DATA, { recursive: true, force: true }); } catch (e) {}
    process.exit(fallos ? 1 : 0);
  }
})();
