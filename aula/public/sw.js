// ProfeTok · service worker: funciona sin internet (cascarón en caché), muestra avisos (push) y abre ProfeTok al tocarlos.
const V = 'pt-9256'; // sube con cada despliegue que cambie archivos estáticos (limpia cachés viejas)
const SIN_RED = '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>ProfeTok</title><body style="font-family:system-ui;background:#f0f9ff;color:#0b2a5b;display:grid;place-items:center;min-height:100vh;margin:0;text-align:center;padding:20px"><div><img src="/icono-192.png" width="96" alt=""><h2>Sin conexión a internet</h2><p>Puedes seguir tomando asistencia y notas: se guardan en tu dispositivo y se sincronizan solas al volver la señal.</p><button onclick="location.reload()" style="font:700 1rem system-ui;background:#0284c7;color:#fff;border:0;border-radius:12px;padding:12px 22px">🔄 Reintentar</button></div>';

self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(V).then(c => c.addAll(['/', '/icono-192.png']).catch(() => {}))); });
self.addEventListener('activate', e => e.waitUntil((async () => { for (const k of await caches.keys()) if (k !== V) await caches.delete(k); await self.clients.claim(); })()));

const esEstatico = u => u.pathname === '/' || /\.(?:js|css|png|svg|ico|jpg|jpeg|webp|gif|woff2?|json|webmanifest)$/.test(u.pathname);

self.addEventListener('fetch', e => {
  const req = e.request; if (req.method !== 'GET') return;
  const url = new URL(req.url); if (url.origin !== self.location.origin) return;
  // Navegación: red primero (para traer la última versión); si no hay red, el cascarón cacheado y, si no, el aviso.
  if (req.mode === 'navigate') {
    e.respondWith((async () => {
      try { const r = await fetch(req); const c = await caches.open(V); c.put('/', r.clone()).catch(() => {}); return r; }
      catch (x) { const c = await caches.open(V); return (await c.match('/')) || new Response(SIN_RED, { headers: { 'content-type': 'text/html; charset=utf-8' } }); }
    })()); return;
  }
  // NO cacheamos /api/ (datos de alumnos): siempre red. Sin red, el cliente usa su copia en memoria y la bandeja offline.
  if (url.pathname.startsWith('/api/')) return;
  // Estáticos (app.js, css, íconos…): de la caché al instante y se actualizan en segundo plano.
  if (esEstatico(url)) {
    e.respondWith((async () => {
      const c = await caches.open(V), hit = await c.match(req);
      const net = fetch(req).then(r => { if (r && r.ok) c.put(req, r.clone()).catch(() => {}); return r; }).catch(() => null);
      return hit || (await net) || new Response('', { status: 504 });
    })());
  }
});

self.addEventListener('push', e => {
  let d = {}; try { d = e.data ? e.data.json() : {}; } catch (x) { d = { title: 'ProfeTok', body: e.data ? e.data.text() : '' }; }
  // PRIMERO avisamos a la app para que suene la campanita AL LLEGAR (antes de dibujar la notificación); luego mostramos la notificación.
  e.waitUntil(Promise.all([
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(cs => cs.forEach(c => c.postMessage({ pt: 'aviso', title: d.title || '', url: d.url || '/' }))).catch(() => {}),
    self.registration.showNotification(d.title || 'ProfeTok', { body: d.body || '', icon: d.icon || '/icono-192.png', badge: '/icono-192.png', image: d.image, tag: d.tag, renotify: !!d.tag, vibrate: d.vibrate || [120, 80, 120, 80, 320], data: { url: d.url || '/' }, lang: 'es' }) // vibración «corta-corta-larga»: el ritmo de ProfeTok
  ]));
});
self.addEventListener('notificationclick', e => {
  e.notification.close(); const url = e.notification.data?.url || '/';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(l => { for (const c of l) if (c.url.startsWith(self.location.origin) && 'focus' in c) { c.navigate(url); return c.focus(); } return self.clients.openWindow(url); }));
});
