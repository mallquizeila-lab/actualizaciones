import { spawn } from 'node:child_process';
import { rmSync, mkdtempSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const AULA = dirname(dirname(fileURLToPath(import.meta.url))); // .../aula
const DATA = mkdtempSync(join(tmpdir(), 'profetok-asist-'));
const PORT = 39620;
const BASE = `http://127.0.0.1:${PORT}`;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const srv = spawn(process.execPath, ['server.js'], {
  cwd: AULA,
  env: { ...process.env, AULA_DATA: DATA, AULA_PORT: String(PORT), AULA_SF_URL: '', AULA_IA_TOKEN: '', NODE_ENV: 'test' },
  stdio: ['ignore', 'ignore', 'inherit'],
});
let ok = 0, fallos = 0;
const paso = (n, c) => { if (c) { ok++; console.log('  ✅ ' + n); } else { fallos++; console.log('  ❌ ' + n); } };
const consulta = async (mensaje, historial = []) => {
  const res = await fetch(BASE + '/api/consulta', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ mensaje, historial }) });
  return res.json();
};
(async () => {
  try {
    let arriba = false;
    for (let i = 0; i < 48; i++) { try { const r = await fetch(BASE + '/'); if (r.ok) { arriba = true; break; } } catch (e) {} await sleep(250); }
    if (!arriba) { console.log('❌ el servidor no arrancó'); process.exit(1); }
    console.log('🤖 Prueba del asistente Libretín\n');

    // 1) Respuesta base: sin IA, el respaldo trae FOTO: general → imagen real + chips, y sin "FOTO:" en el texto.
    const r1 = await consulta('¿Qué es ProfeTok?');
    paso('devuelve texto', typeof r1.texto === 'string' && r1.texto.length > 10);
    paso('el texto NO deja la etiqueta FOTO:', !/FOTO:/i.test(r1.texto));
    paso('adjunta imagen real (/...jpg)', !!r1.media && /^\/[\w-]+\.jpg$/.test(r1.media.src || ''));
    paso('la imagen existe en public', !!r1.media && existsSync(join(AULA, 'public', (r1.media.src || '').replace(/^\//, ''))));
    paso('la imagen trae enlace a video .mp4', !!r1.media && /\.mp4/.test(r1.media.video || ''));
    paso('devuelve chips de seguimiento', Array.isArray(r1.chips) && r1.chips.length >= 1);

    // 2) Respaldo por palabras clave: pregunta por familias → foto "familias" (papas.jpg).
    const r2 = await consulta('¿qué ven los papás?');
    paso('familias → papas.jpg', r2.media && r2.media.src === '/papas.jpg');

    // 3) Pizarra → pizarra.jpg
    const r3 = await consulta('muéstrame la pizarra mágica');
    paso('pizarra → pizarra.jpg', r3.media && r3.media.src === '/pizarra.jpg');

    // 4) Precios → chips contextuales incluyen "cómo empiezo"
    const r4 = await consulta('¿cuánto cuesta?');
    paso('precios → chips contextuales', Array.isArray(r4.chips) && r4.chips.join(' ').toLowerCase().includes('empiezo'));

    // 5) Libretín → libretin.jpg
    const r5 = await consulta('cuéntame del asistente con inteligencia artificial');
    paso('IA/asistente → libretin.jpg', r5.media && r5.media.src === '/libretin.jpg');

    // 6) La base de conocimiento se auto-alimenta: el prompt de sistema incluye las novedades reales.
    //    (indirecto: NOVEDADES.txt se lee desde ../; verificamos que el archivo es visible y tiene cabeceras de versión)
    const nov = (await import('node:fs')).readFileSync(join(AULA, '..', 'NOVEDADES.txt'), 'utf8');
    paso('NOVEDADES legible y con versiones', /^\d+\.\d+\.\d+\s*·/m.test(nov));

    console.log(`\n${fallos === 0 ? '✅ TODO BIEN' : '❌ FALLÓ'} — ${ok} ok, ${fallos} fallos`);
  } catch (e) { console.log('❌ error: ' + (e && e.message)); fallos++; }
  finally { srv.kill(); try { rmSync(DATA, { recursive: true, force: true }); } catch (e) {} process.exit(fallos ? 1 : 0); }
})();
