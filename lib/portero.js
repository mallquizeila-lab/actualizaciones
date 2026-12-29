// 🛡️ Portero de ProfeTok: mini-proxy SIEMPRE encendido delante de la app del aula.
// El túnel de Cloudflare apunta aquí (ej. localhost:3401) en vez de directo al 3400.
// Cuando la app se reinicia (al actualizar), el portero aguanta la petición y reintenta
// hasta que la nueva versión responde → el usuario no ve el 502 de Cloudflare.
// Si tras varios segundos la app sigue caída, muestra una página amable "Actualizando…".
// Corre como proceso aparte y se queda vivo aunque ShortForge se reinicie.
const http = require('http'), net = require('net');
const PUB = +process.env.PORTERO_PORT || 3401;      // puerto público (al que apunta el túnel)
const APP = +process.env.PORTERO_APP || 3400;       // puerto interno de la app del aula
const HOST = '127.0.0.1';
const ESPERA_MS = 10000;                            // cuánto aguanta una petición mientras la app reinicia
const SONDEO_MS = 300;                              // cada cuánto prueba si la app ya volvió

// ¿La app ya está escuchando en APP? (prueba una conexión TCP rápida)
const vivo = () => new Promise(ok => {
  const s = net.connect(APP, HOST);
  const fin = r => { s.destroy(); ok(r); };
  s.setTimeout(1500, () => fin(false));
  s.on('connect', () => fin(true));
  s.on('error', () => fin(false));
});

// Espera hasta ESPERA_MS a que la app vuelva; devuelve true si volvió, false si se acabó el tiempo.
const esperar = async () => { const t0 = Date.now(); while (Date.now() - t0 < ESPERA_MS) { if (await vivo()) return true; await new Promise(r => setTimeout(r, SONDEO_MS)); } return false; };

const paginaActualizando = r => {
  r.writeHead(503, { 'content-type': 'text/html; charset=utf-8', 'retry-after': '5', 'cache-control': 'no-store' });
  r.end(`<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="refresh" content="5"><title>Actualizando ProfeTok…</title>
<style>body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;font-family:system-ui,Segoe UI,Roboto,sans-serif;background:linear-gradient(135deg,#0ea5e9,#2563eb);color:#fff;text-align:center;padding:24px}
.c{max-width:420px}.s{width:54px;height:54px;border:5px solid #ffffff55;border-top-color:#fff;border-radius:50%;margin:0 auto 20px;animation:g 1s linear infinite}@keyframes g{to{transform:rotate(360deg)}}
h1{font-size:1.5rem;margin:0 0 8px}p{opacity:.92;line-height:1.5;margin:0}</style></head>
<body><div class="c"><div class="s"></div><h1>Estamos actualizando ProfeTok</h1><p>Vuelve en unos segundos. Esta página se recarga sola. 🙌</p></div></body></html>`);
};

const srv = http.createServer((q, r) => {
  const enviar = () => {
    const pr = http.request({ host: HOST, port: APP, method: q.method, path: q.url, headers: { ...q.headers, 'x-forwarded-for': q.socket.remoteAddress || '', 'x-forwarded-proto': 'https' } }, resp => {
      r.writeHead(resp.statusCode || 502, resp.headers); resp.pipe(r);
    });
    pr.on('error', async () => { if (!r.headersSent) { (await esperar()) ? enviar() : paginaActualizando(r); } });
    q.on('error', () => pr.destroy());
    q.pipe(pr);
  };
  // Prueba rápida: si la app está viva, reenvía de una; si no, espera a que vuelva y recién reenvía.
  vivo().then(v => { if (v) return enviar(); esperar().then(ok => ok ? enviar() : paginaActualizando(r)); });
});
srv.on('upgrade', (q, sock) => { const up = net.connect(APP, HOST, () => { up.write(`${q.method} ${q.url} HTTP/1.1\r\n` + Object.entries(q.headers).map(([k, v]) => `${k}: ${v}`).join('\r\n') + '\r\n\r\n'); sock.pipe(up); up.pipe(sock); }); up.on('error', () => sock.destroy()); sock.on('error', () => up.destroy()); });
srv.on('clientError', (e, sock) => { try { sock.end('HTTP/1.1 400 Bad Request\r\n\r\n'); } catch (x) {} });
srv.listen(PUB, HOST, () => console.log(`[Portero] ProfeTok protegido en http://${HOST}:${PUB} → app en :${APP}`));
srv.on('error', e => { console.log('[Portero] No pude arrancar: ' + e.message); process.exit(1); });
