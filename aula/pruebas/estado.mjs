// 🩺 PRUEBA DEL ESTADO DEL SISTEMA (FASE 9). Base desechable, datos ficticios.
//   node aula/pruebas/estado.mjs  →  "✅ ESTADO OK" (0) / "❌ FALLÓ" (1)
import { spawn } from 'node:child_process';
import { rmSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const AULA = dirname(dirname(fileURLToPath(import.meta.url)));
const DATA = mkdtempSync(join(tmpdir(), 'profetok-estado-'));
const PORT = 39519, BASE = `http://127.0.0.1:${PORT}`;
const sleep = ms => new Promise(r => setTimeout(r, ms));
let ok = 0, fallos = 0;
const paso = (n, v) => { if (v) { ok++; console.log('  ✅ ' + n); } else { fallos++; console.log('  ❌ ' + n); } };

const srv = spawn(process.execPath, ['server.js'], {
  cwd: AULA,
  env: { ...process.env, AULA_DATA: DATA, AULA_PORT: String(PORT), AULA_SF_URL: '', AULA_IA_TOKEN: '', NODE_ENV: 'test', AULA_OWNER_EMAIL: 'dueno@test.pe', AULA_OWNER_PASS: 'claveDueno1' },
  stdio: ['ignore', 'ignore', 'inherit'],
});
const api = async (ruta, body, tok) => {
  const h = { 'content-type': 'application/json' }; if (tok) h.authorization = 'Bearer ' + tok;
  const res = await fetch(BASE + ruta, { method: body ? 'POST' : 'GET', headers: h, body: body ? JSON.stringify(body) : undefined });
  return { status: res.status, body: await res.json().catch(() => ({})) };
};

(async () => {
  try {
    let arriba = false;
    for (let i = 0; i < 48; i++) { try { const r = await fetch(BASE + '/'); if (r.ok) { arriba = true; break; } } catch (e) {} await sleep(250); }
    if (!arriba) throw new Error('el servidor no arrancó');
    console.log('🩺 Prueba del estado del sistema\n');

    const dueno = (await api('/api/entrar', { email: 'dueno@test.pe', clave: 'claveDueno1' })).body.token;
    paso('El dueño puede iniciar sesión', !!dueno);

    const e = await api('/api/estado-sistema', null, dueno);
    paso('El dueño obtiene el estado (HTTP 200)', e.status === 200);
    paso('Trae conteos (colegios, aulas, alumnos)', e.body && typeof e.body.colegios === 'number' && typeof e.body.aulas === 'number' && typeof e.body.alumnos === 'number');
    paso('Trae usuarios por rol (incluye dueño)', e.body.usuarios && e.body.usuarios.dueno >= 1);
    paso('Trae tamaño de la base de datos', e.body.bd && typeof e.body.bd.kb === 'number' && e.body.bd.kb > 0);
    paso('Trae estado de respaldos (local y nube)', e.body.respaldoLocal && 'ultimo' in e.body.respaldoLocal && typeof e.body.respaldoNube === 'object');
    paso('Trae salud del proceso (uptime, memoria, node)', typeof e.body.uptimeHoras === 'number' && typeof e.body.memoriaMB === 'number' && !!e.body.node);

    const dir = (await api('/api/registro', { nombre: 'Dir Prueba', email: 'dir@colegio.pe', clave: 'claveDir12', colegio: 'Colegio X', tipo: 'colegio' })).body.token;
    const neg = await api('/api/estado-sistema', null, dir);
    paso('Un director NO puede ver el estado del sistema (rechazado)', neg.status !== 200);

    console.log('');
    if (fallos === 0) console.log(`✅ ESTADO OK — ${ok} comprobaciones pasaron.`);
    else console.log(`❌ FALLÓ — ${fallos} problema(s) de ${ok + fallos}.`);
  } catch (e) {
    console.log('\n❌ FALLÓ — ' + (e.message || e)); fallos = fallos || 1;
  } finally {
    try { srv.kill('SIGKILL'); } catch (e) {}
    try { rmSync(DATA, { recursive: true, force: true }); } catch (e) {}
    process.exit(fallos ? 1 : 0);
  }
})();
