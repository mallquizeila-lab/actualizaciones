// Rasterizador de frames SIN dependencias npm: maneja un navegador Chromium (Edge/Chrome/Chromium,
// que Windows/Mac/Linux ya traen) por el DevTools Protocol usando el WebSocket nativo de Node 22.
// Así el mismo motor de dibujo que aprobó el usuario se renderiza en su PC sin instalar paquetes.
const { spawn, spawnSync } = require('child_process');
const fs = require('fs'), os = require('os'), path = require('path');

// —— Buscar un ejecutable de navegador Chromium ——
function existe(p) { try { return p && fs.existsSync(p) && p; } catch (e) { return false; } }
function desdeComando(cmd) { try { const r = spawnSync(process.platform === 'win32' ? 'where' : 'which', [cmd], { encoding: 'utf8' }); const l = (r.stdout || '').split(/\r?\n/).map(s => s.trim()).filter(Boolean)[0]; return existe(l); } catch (e) { return false; } }
function buscarNavegador() {
  if (process.env.SHORTFORGE_CHROME && existe(process.env.SHORTFORGE_CHROME)) return process.env.SHORTFORGE_CHROME;
  const P = process.platform;
  const cands = [];
  if (P === 'win32') {
    const PF = process.env['ProgramFiles'] || 'C:\\Program Files', PFx = process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)', LA = process.env['LOCALAPPDATA'] || '';
    cands.push(
      PF + '\\Microsoft\\Edge\\Application\\msedge.exe', PFx + '\\Microsoft\\Edge\\Application\\msedge.exe',
      PF + '\\Google\\Chrome\\Application\\chrome.exe', PFx + '\\Google\\Chrome\\Application\\chrome.exe',
      LA + '\\Google\\Chrome\\Application\\chrome.exe', LA + '\\Microsoft\\Edge\\Application\\msedge.exe',
      LA + '\\Chromium\\Application\\chrome.exe');
  } else if (P === 'darwin') {
    cands.push('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
      '/Applications/Chromium.app/Contents/MacOS/Chromium');
  } else {
    cands.push('/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/microsoft-edge', '/snap/bin/chromium');
  }
  for (const c of cands) if (existe(c)) return c;
  for (const c of ['chromium', 'chromium-browser', 'google-chrome', 'google-chrome-stable', 'microsoft-edge', 'chrome']) { const r = desdeComando(c); if (r) return r; }
  // Chromium descargado por Playwright/Lemo-Opuscar (caché local)
  const caches = [path.join(os.homedir(), '.cache', 'ms-playwright'), path.join(os.homedir(), 'AppData', 'Local', 'ms-playwright'), '/opt/pw-browsers', process.env.PLAYWRIGHT_BROWSERS_PATH].filter(Boolean);
  for (const base of caches) { try {
    for (const d of fs.readdirSync(base)) { if (!/chromium/i.test(d)) continue;
      for (const sub of ['chrome-linux/chrome', 'chrome-linux64/chrome', 'chrome-win/chrome.exe', 'chrome-mac/Chromium.app/Contents/MacOS/Chromium']) { const p = path.join(base, d, sub); if (existe(p)) return p; } }
  } catch (e) {} }
  return null;
}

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

// Lanza el navegador, abre una página WxH y devuelve un objeto para renderizar frames.
async function abrir({ width, height, html }) {
  const exe = buscarNavegador();
  if (!exe) { const e = new Error('No encontré un navegador Chromium (Edge/Chrome). En Windows suele venir Edge; instala Google Chrome o define SHORTFORGE_CHROME con la ruta del .exe.'); e.code = 'NO_BROWSER'; throw e; }
  const userDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sf-chrome-'));
  const args = ['--headless=new', '--disable-gpu', '--no-sandbox', '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--disable-dev-shm-usage', '--hide-scrollbars', '--force-color-profile=srgb', '--mute-audio', '--remote-debugging-port=0', '--user-data-dir=' + userDir, 'about:blank'];
  const proc = spawn(exe, args, { stdio: ['ignore', 'ignore', 'pipe'] });
  const wsUrl = await new Promise((res, rej) => {
    let buf = ''; const to = setTimeout(() => rej(new Error('El navegador no respondió a tiempo')), 30000);
    proc.stderr.on('data', d => { buf += d; const m = buf.match(/ws:\/\/[^\s]+\/devtools\/browser\/[a-f0-9-]+/i); if (m) { clearTimeout(to); res(m[0]); } });
    proc.on('exit', c => { clearTimeout(to); rej(new Error('El navegador se cerró (código ' + c + ')')); });
  });
  const ws = new WebSocket(wsUrl); await wsOpen(ws);
  const cdp = new CDP(ws);
  // Adjuntar a la página about:blank existente (flatten → usamos sessionId)
  const { targetInfos } = await cdp.send('Target.getTargets');
  let tgt = targetInfos.find(t => t.type === 'page');
  if (!tgt) { const r = await cdp.send('Target.createTarget', { url: 'about:blank', width, height }); tgt = { targetId: r.targetId }; }
  const { sessionId } = await cdp.send('Target.attachToTarget', { targetId: tgt.targetId, flatten: true });
  await cdp.send('Page.enable', {}, sessionId);
  await cdp.send('Runtime.enable', {}, sessionId);
  await cdp.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false }, sessionId);
  // Cargar el HTML del motor
  const loaded = new Promise(res => { cdp.sess.set(sessionId, m => { if (m.method === 'Page.loadEventFired') res(); }); });
  await cdp.send('Page.setDocumentContent', { frameId: (await cdp.send('Page.getFrameTree', {}, sessionId)).frameTree.frame.id, html }, sessionId);
  await Promise.race([loaded, new Promise(r => setTimeout(r, 1500))]);
  await cdp.send('Runtime.evaluate', { expression: 'typeof renderFrame', returnByValue: true }, sessionId);
  return {
    exe,
    async frame(f, file) {
      await cdp.send('Runtime.evaluate', { expression: 'renderFrame(' + f + ')', returnByValue: true }, sessionId);
      // JPEG (calidad alta) es MUCHO más rápido de codificar/transferir que PNG → menos tiempo de render
      // (clave para que las narraciones largas no agoten el tiempo límite). PNG solo si el archivo lo pide.
      const jpg = /\.jpe?g$/i.test(file);
      const shot = jpg ? { format: 'jpeg', quality: 92, captureBeyondViewport: false, optimizeForSpeed: true }
                       : { format: 'png', captureBeyondViewport: false, optimizeForSpeed: true };
      const { data } = await cdp.send('Page.captureScreenshot', shot, sessionId);
      fs.writeFileSync(file, Buffer.from(data, 'base64'));
    },
    async cerrar() { try { ws.close(); } catch (e) {} try { proc.kill(); } catch (e) {} try { fs.rmSync(userDir, { recursive: true, force: true }); } catch (e) {} },
  };
}

module.exports = { abrir, buscarNavegador };
