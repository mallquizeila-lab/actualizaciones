// Rasterizador de frames SIN dependencias npm: maneja un navegador Chromium (Edge/Chrome/Chromium,
// que Windows/Mac/Linux ya traen) por el DevTools Protocol usando el WebSocket nativo de Node 22.
// Así el mismo motor de dibujo que aprobó el usuario se renderiza en su PC sin instalar paquetes.
const { spawn, spawnSync } = require('child_process');
const fs = require('fs'), os = require('os'), path = require('path');

// —— Buscar ejecutables de navegador Chromium (devuelve TODOS los que existan, para probar varios) ——
function existe(p) { try { return p && fs.existsSync(p) && p; } catch (e) { return false; } }
function desdeComando(cmd) { try { const r = spawnSync(process.platform === 'win32' ? 'where' : 'which', [cmd], { encoding: 'utf8' }); return (r.stdout || '').split(/\r?\n/).map(s => s.trim()).filter(Boolean).map(existe).filter(Boolean); } catch (e) { return []; } }
function listarNavegadores() {
  const found = [];
  const add = p => { const e = existe(p); if (e && !found.includes(e)) found.push(e); };
  if (process.env.SHORTFORGE_CHROME) add(process.env.SHORTFORGE_CHROME);
  const P = process.platform;
  if (P === 'win32') {
    const PF = process.env['ProgramFiles'] || 'C:\\Program Files', PFx = process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)', LA = process.env['LOCALAPPDATA'] || '';
    // Chrome primero (suele ser más estable en modo headless), luego Edge, luego Chromium.
    [
      PF + '\\Google\\Chrome\\Application\\chrome.exe', PFx + '\\Google\\Chrome\\Application\\chrome.exe', LA + '\\Google\\Chrome\\Application\\chrome.exe',
      PF + '\\Microsoft\\Edge\\Application\\msedge.exe', PFx + '\\Microsoft\\Edge\\Application\\msedge.exe', LA + '\\Microsoft\\Edge\\Application\\msedge.exe',
      PF + '\\Chromium\\Application\\chrome.exe', LA + '\\Chromium\\Application\\chrome.exe',
    ].forEach(add);
  } else if (P === 'darwin') {
    ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge', '/Applications/Chromium.app/Contents/MacOS/Chromium'].forEach(add);
  } else {
    ['/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/microsoft-edge', '/snap/bin/chromium'].forEach(add);
  }
  for (const c of ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser', 'microsoft-edge', 'chrome']) desdeComando(c).forEach(add);
  // Chromium descargado por Playwright/Lemo-Opuscar (caché local)
  const caches = [path.join(os.homedir(), '.cache', 'ms-playwright'), path.join(os.homedir(), 'AppData', 'Local', 'ms-playwright'), '/opt/pw-browsers', process.env.PLAYWRIGHT_BROWSERS_PATH].filter(Boolean);
  for (const base of caches) { try {
    for (const d of fs.readdirSync(base)) { if (!/chromium/i.test(d)) continue;
      for (const sub of ['chrome-linux/chrome', 'chrome-linux64/chrome', 'chrome-win/chrome.exe', 'chrome-mac/Chromium.app/Contents/MacOS/Chromium']) add(path.join(base, d, sub)); }
  } catch (e) {} }
  return found;
}
function buscarNavegador() { return listarNavegadores()[0] || null; }

// —— Conexión CDP mínima sobre el WebSocket nativo ——
class CDP {
  constructor(ws) { this.ws = ws; this.id = 0; this.pend = new Map(); this.sess = new Map();
    ws.addEventListener('message', ev => { let m; try { m = JSON.parse(ev.data); } catch (e) { return; }
      if (m.id && this.pend.has(m.id)) { const { res, rej } = this.pend.get(m.id); this.pend.delete(m.id); m.error ? rej(new Error(m.error.message || 'CDP error')) : res(m.result); }
      else if (m.method) { const h = this.sess.get(m.sessionId || '*'); if (h) h(m); } }); }
  send(method, params = {}, sessionId) { const id = ++this.id; return new Promise((res, rej) => { this.pend.set(id, { res, rej });
    this.ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
    setTimeout(() => { if (this.pend.has(id)) { this.pend.delete(id); rej(new Error('CDP timeout: ' + method)); } }, 60000); }); }
}
const wsOpen = ws => new Promise((res, rej) => { if (ws.readyState === 1) return res(); ws.addEventListener('open', () => res(), { once: true }); ws.addEventListener('error', e => rej(new Error('No pude conectar al navegador (CDP)')), { once: true }); });

// Lanza UN ejecutable y espera a que esté listo. Usa el archivo DevToolsActivePort (fiable en todas las
// plataformas) y, como respaldo, el ws:// que imprime por stderr. Si el navegador se cierra, adjunta su
// salida real al error para poder diagnosticar.
function lanzar(exe, headlessArg) {
  const userDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sf-chrome-'));
  const portFile = path.join(userDir, 'DevToolsActivePort');
  const args = [headlessArg, '--disable-gpu', '--disable-software-rasterizer', '--no-sandbox', '--no-first-run',
    '--no-default-browser-check', '--disable-extensions', '--disable-dev-shm-usage', '--disable-background-networking',
    '--disable-features=Translate,BackForwardCache', '--hide-scrollbars', '--force-color-profile=srgb', '--mute-audio',
    '--remote-allow-origins=*', '--remote-debugging-port=0', '--user-data-dir=' + userDir, 'about:blank'];
  const proc = spawn(exe, args, { stdio: ['ignore', 'pipe', 'pipe'] });
  let out = '';
  const grab = d => { out += d; if (out.length > 12000) out = out.slice(-12000); };
  proc.stdout.on('data', grab); proc.stderr.on('data', grab);
  return new Promise((res, rej) => {
    let done = false;
    const limpiar = () => { try { fs.rmSync(userDir, { recursive: true, force: true }); } catch (e) {} };
    const fail = (msg, extra) => { if (done) return; done = true; clearTimeout(to); clearInterval(iv); try { proc.kill(); } catch (e) {} limpiar(); rej(Object.assign(new Error(msg), extra || {})); };
    const ok = wsUrl => { if (done) return; done = true; clearTimeout(to); clearInterval(iv); res({ proc, userDir, wsUrl, exe }); };
    const to = setTimeout(() => fail('El navegador no quedó listo a tiempo (' + path.basename(exe) + ')', { stderr: out }), 30000);
    proc.on('error', e => fail('No pude ejecutar ' + path.basename(exe) + ': ' + e.message));
    proc.on('exit', c => fail('El navegador se cerró (código ' + c + ') · ' + path.basename(exe), { stderr: out }));
    const iv = setInterval(() => {
      const m = out.match(/ws:\/\/[^\s]+\/devtools\/browser\/[a-f0-9-]+/i); if (m) return ok(m[0]);
      try { const t = fs.readFileSync(portFile, 'utf8').split('\n'); const port = (t[0] || '').trim(), p2 = (t[1] || '').trim(); if (port && p2) return ok('ws://127.0.0.1:' + port + p2); } catch (e) {}
    }, 120);
  });
}

// Lanza el navegador, abre una página WxH y devuelve un objeto para renderizar frames.
async function abrir({ width, height, html }) {
  const exes = listarNavegadores();
  if (!exes.length) { const e = new Error('No encontré un navegador Chromium (Edge/Chrome). En Windows suele venir Edge; instala Google Chrome o define SHORTFORGE_CHROME con la ruta del .exe.'); e.code = 'NO_BROWSER'; throw e; }
  // Prueba cada navegador con modo headless nuevo y, si falla, el clásico.
  let launched = null, last = null;
  for (const exe of exes) {
    for (const modo of ['--headless=new', '--headless']) {
      try { launched = await lanzar(exe, modo); break; }
      catch (e) { last = e; }
    }
    if (launched) break;
  }
  if (!launched) {
    const detalle = ((last && (last.stderr || last.message)) || 'sin detalle').toString().replace(/\s+/g, ' ').trim().slice(-300);
    const e = new Error('No pude abrir el navegador para dibujar el video. Probé: ' + exes.map(x => path.basename(x)).join(', ') + '. Detalle: ' + detalle);
    e.code = 'BROWSER_FAIL'; throw e;
  }
  const { proc, userDir, wsUrl, exe } = launched;
  const ws = new WebSocket(wsUrl); await wsOpen(ws);
  const cdp = new CDP(ws);
  const { targetInfos } = await cdp.send('Target.getTargets');
  let tgt = targetInfos.find(t => t.type === 'page');
  if (!tgt) { const r = await cdp.send('Target.createTarget', { url: 'about:blank', width, height }); tgt = { targetId: r.targetId }; }
  const { sessionId } = await cdp.send('Target.attachToTarget', { targetId: tgt.targetId, flatten: true });
  await cdp.send('Page.enable', {}, sessionId);
  await cdp.send('Runtime.enable', {}, sessionId);
  await cdp.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false }, sessionId);
  const loaded = new Promise(res => { cdp.sess.set(sessionId, m => { if (m.method === 'Page.loadEventFired') res(); }); });
  await cdp.send('Page.setDocumentContent', { frameId: (await cdp.send('Page.getFrameTree', {}, sessionId)).frameTree.frame.id, html }, sessionId);
  await Promise.race([loaded, new Promise(r => setTimeout(r, 1500))]);
  await cdp.send('Runtime.evaluate', { expression: 'typeof renderFrame', returnByValue: true }, sessionId);
  // Dibuja el frame f y devuelve su JPEG (alta calidad). JPEG codifica/transfiere mucho más rápido que PNG.
  async function shot(f, jpg) {
    await cdp.send('Runtime.evaluate', { expression: 'renderFrame(' + f + ')', returnByValue: true }, sessionId);
    const opt = jpg ? { format: 'jpeg', quality: 92, captureBeyondViewport: false, optimizeForSpeed: true }
                    : { format: 'png', captureBeyondViewport: false, optimizeForSpeed: true };
    const { data } = await cdp.send('Page.captureScreenshot', opt, sessionId);
    return Buffer.from(data, 'base64');
  }
  return {
    exe,
    async frameBuf(f) { return shot(f, true); },                              // para streaming a ffmpeg (sin tocar disco)
    async frame(f, file) { fs.writeFileSync(file, await shot(f, !/\.png$/i.test(file))); },
    async cerrar() { try { ws.close(); } catch (e) {} try { proc.kill(); } catch (e) {} try { fs.rmSync(userDir, { recursive: true, force: true }); } catch (e) {} },
  };
}

module.exports = { abrir, buscarNavegador, listarNavegadores };
