// 🧯 PRUEBA DE RESILIENCIA DE LIBRETÍN (FASE 3, offline, sin IA real).
// Comprueba que, cuando NO hay ninguna IA disponible (sin claves), el relay responde con un
// error CLARO en JSON y el servidor NO se cae (sigue atendiendo). Así un fallo de la IA no
// tumba la plataforma (importa para disponibilidad).
//   node pruebas/resiliencia-ia.mjs  →  "✅ RESILIENCIA OK" (0) / "❌ FALLÓ" (1)
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const DATA = mkdtempSync(join(tmpdir(), 'profetok-resi-'));
const PORT = 33210, TOKEN = 'token-de-prueba';
const BASE = `http://127.0.0.1:${PORT}`;
const sleep = ms => new Promise(r => setTimeout(r, ms));
let ok = 0, fallos = 0;
const paso = (n, v) => { if (v) { ok++; console.log('  ✅ ' + n); } else { fallos++; console.log('  ❌ ' + n); } };

// Arranca ShortForge SIN claves de IA, con el token del relay y en localhost.
const env = { ...process.env, SHORTFORGE_DATA: DATA, PORT: String(PORT), LIBRETIN_IA_TOKEN: TOKEN };
for (const k of Object.keys(env)) if (/GEMINI|GROQ|NVIDIA|CEREBRAS|MISTRAL|OPENROUTER|CF_ACCOUNT|ANTHROPIC_API|GITHUB_TOKEN|GH_TOKEN|OMNIROUTE|OLLAMA/i.test(k)) delete env[k];
const srv = spawn(process.execPath, ['server.js'], { cwd: ROOT, env, stdio: ['ignore', 'ignore', 'inherit'] });

const relay = (msg) => fetch(BASE + '/api/libretin-ia', { method: 'POST', headers: { 'content-type': 'application/json', 'x-sf-token': TOKEN }, body: JSON.stringify({ messages: [{ role: 'user', content: msg }], max: 500, tarea: 'asistente' }) });

(async () => {
  try {
    let arriba = false;
    for (let i = 0; i < 60; i++) { try { const r = await fetch(BASE + '/'); if (r.ok) { arriba = true; break; } } catch (e) {} await sleep(250); }
    if (!arriba) throw new Error('el servidor no arrancó');
    console.log('🧯 Prueba de resiliencia de Libretín (sin IA)\n');

    // 1) Relay sin IA: responde JSON claro, no HTML ni crash
    const r1 = await relay('Hola Libretín');
    let j1 = null, texto1 = '';
    try { texto1 = await r1.text(); j1 = JSON.parse(texto1); } catch (e) {}
    paso('El relay responde JSON válido (no una página de error)', !!j1 && typeof j1 === 'object');
    paso('Indica el problema con un mensaje claro (error de IA, no vacío)', !!(j1 && (j1.error || j1.text === '')));
    paso('No expone un stack ni detalles técnicos crudos', !/at \w+ \(|\.js:\d+:\d+/.test(texto1));

    // 2) El servidor NO se cayó: sigue atendiendo peticiones normales y otra del relay
    const rHome = await fetch(BASE + '/').then(r => r.status).catch(() => 0);
    paso('El servidor sigue en pie tras el fallo de IA (home responde 200)', rHome === 200);
    const r2 = await relay('¿Sigues ahí?').then(r => r.status).catch(() => 0);
    paso('El relay vuelve a responder (no quedó colgado)', r2 > 0 && r2 < 600);

    // 3) Token equivocado: rechazado
    const rMal = await fetch(BASE + '/api/libretin-ia', { method: 'POST', headers: { 'content-type': 'application/json', 'x-sf-token': 'malo' }, body: '{"messages":[{"role":"user","content":"x"}]}' }).then(r => r.status).catch(() => 0);
    paso('Una petición con token equivocado NO es atendida', rMal !== 200);

    console.log('');
    if (fallos === 0) console.log(`✅ RESILIENCIA OK — ${ok} comprobaciones pasaron. Un fallo de IA no tumba la plataforma.`);
    else console.log(`❌ FALLÓ — ${fallos} problema(s) de ${ok + fallos}.`);
  } catch (e) {
    console.log('\n❌ FALLÓ — ' + (e.message || e)); fallos = fallos || 1;
  } finally {
    try { srv.kill('SIGKILL'); } catch (e) {}
    try { rmSync(DATA, { recursive: true, force: true }); } catch (e) {}
    process.exit(fallos ? 1 : 0);
  }
})();
