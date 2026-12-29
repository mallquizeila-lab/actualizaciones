// ProfeTok · aplicación (docentes, directores, padres, alumnos y dueño). Sin librerías.
(() => {
  const $ = s => document.querySelector(s), app = $('#app');
  let TOK = null; try { TOK = localStorage.getItem('libretin'); } catch (e) {}
  let YO = null, _bienvDone = false;
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  // 📅 Periodos del año: 4 bimestres (como siempre), 3 trimestres o 2 semestres. Devuelve [nombre, abreviatura].
  const PERIODOS = { 2: ['Semestre', 'Sem'], 3: ['Trimestre', 'Tri'], 4: ['Bimestre', 'Bim'] };
  const perInfo = n => PERIODOS[n] || PERIODOS[4];
  const perLista = n => Array.from({ length: PERIODOS[n] ? n : 4 }, (_, i) => i + 1);
  const toast = m => { const t = $('#toast'); t.textContent = m; t.classList.add('ver'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('ver'), 3200); };
  async function api(r, body, opts) {
    const o = opts || {};
    const ctrl = (o.timeout && typeof AbortController !== 'undefined') ? new AbortController() : null;
    const tid = ctrl ? setTimeout(() => ctrl.abort(), o.timeout) : null;
    let res;
    try {
      res = await fetch('/api/' + r, { method: body ? 'POST' : 'GET', headers: { 'content-type': 'application/json', ...(TOK ? { authorization: 'Bearer ' + TOK } : {}) }, body: body ? JSON.stringify(body) : undefined, signal: ctrl ? ctrl.signal : undefined });
    } catch (e) {
      if (ctrl && e && e.name === 'AbortError') throw new Error('Tardó demasiado en responder. Revisa tu internet e inténtalo otra vez.');
      throw e;
    } finally { if (tid) clearTimeout(tid); }
    const j = await res.json().catch(() => ({ error: 'No se pudo conectar' }));
    if (res.status === 401 && TOK) { guardarTok(null); location.hash = ''; render(); }
    if (j.error) throw new Error(j.error); return j;
  }
  const guardarTok = t => { TOK = t; try { t ? localStorage.setItem('libretin', t) : localStorage.removeItem('libretin'); } catch (e) {} };
  // ====== 📴 Offline-first: bandeja de salida (outbox) en IndexedDB + sincronización. Degrada sin romper (si no hay IndexedDB, sigue online como hoy). ======
  const OFF = (() => {
    const DB = 'profetok', STORE = 'outbox'; let dbP = null;
    const soporta = () => { try { return typeof indexedDB !== 'undefined' && !!indexedDB; } catch (e) { return false; } };
    const uuid = () => { try { return crypto.randomUUID(); } catch (e) { return 'x' + Date.now().toString(16) + Math.random().toString(16).slice(2); } };
    const deviceId = () => { try { let d = localStorage.getItem('pt_dev'); if (!d) { d = uuid(); localStorage.setItem('pt_dev', d); } return d; } catch (e) { return 'dev'; } };
    const esRed = e => { const m = String((e && e.message) || '').toLowerCase(); return (e && e.name === 'TypeError') || /failed to fetch|load failed|networkerror|no se pudo conectar|sin conexión/.test(m); };
    function abrir() { if (dbP) return dbP; dbP = new Promise((ok, err) => { const r = indexedDB.open(DB, 1); r.onupgradeneeded = e => { const d = e.target.result; if (!d.objectStoreNames.contains(STORE)) { const s = d.createObjectStore(STORE, { keyPath: 'id' }); s.createIndex('porSync', 'sync'); } }; r.onsuccess = e => ok(e.target.result); r.onerror = () => err(r.error); }); return dbP; }
    async function insertar(reg) { const d = await abrir(); return new Promise((ok, err) => { const tx = d.transaction(STORE, 'readwrite'); tx.objectStore(STORE).put(reg); tx.oncomplete = () => ok(); tx.onerror = () => err(tx.error); }); }
    async function pendientes(lim = 100) { const d = await abrir(); return new Promise(ok => { const out = [], idx = d.transaction(STORE, 'readonly').objectStore(STORE).index('porSync'); idx.openCursor(IDBKeyRange.only(0)).onsuccess = e => { const c = e.target.result; if (c && out.length < lim) { out.push(c.value); c.continue(); } else ok(out); }; }); }
    async function actualizar(reg) { const d = await abrir(); return new Promise(ok => { const tx = d.transaction(STORE, 'readwrite'); tx.objectStore(STORE).put(reg); tx.oncomplete = () => ok(); tx.onerror = () => ok(); }); }
    async function contar() { if (!soporta()) return 0; try { return (await pendientes(999)).length; } catch (e) { return 0; } }
    let sincronizando = false;
    async function sincronizar() {
      if (!soporta() || sincronizando || navigator.onLine === false || !TOK) return;
      sincronizando = true;
      try {
        const ops = await pendientes(50); if (!ops.length) return;
        let r; try { r = await api('sync', { device_id: deviceId(), ops: ops.map(o => ({ id: o.id, tipo: o.tipo, op_id: o.op_id, creado_utc: o.creado_utc, payload: o.payload })) }); } catch (e) { return; }
        const byId = {}; for (const o of ops) byId[o.op_id] = o;
        for (const res of (r.resultados || [])) { const o = byId[res.op_id]; if (!o) continue; o.sync = (res.estado === 'ok' || res.estado === 'duplicado') ? 1 : 2; o.motivo = res.motivo || ''; await actualizar(o); }
      } catch (e) {} finally { sincronizando = false; pintarBadge(); }
    }
    async function encolar(tipo, payload) { await insertar({ id: uuid(), tipo, payload, op_id: uuid(), creado_utc: new Date().toISOString(), sync: 0, intentos: 0, device_id: deviceId() }); pintarBadge(); sincronizar(); }
    // Guarda online; si no hay red, a la cola local. Devuelve 'online' | 'cola'. Un error REAL del servidor (403/validación) se propaga.
    async function guardar(ruta, payload, tipo) {
      if (navigator.onLine !== false) { try { await api(ruta, payload); return 'online'; } catch (e) { if (!esRed(e)) throw e; } }
      if (!soporta()) throw new Error('Sin conexión, y este navegador no puede guardar sin internet. Intenta cuando vuelva la señal.');
      await encolar(tipo, payload); return 'cola';
    }
    function pintarBadge() { contar().then(n => { const b = document.getElementById('offBadge'); if (!b) return; b.style.display = n > 0 ? '' : 'none'; if (n > 0) b.textContent = '⏳ ' + n + ' cambio' + (n === 1 ? '' : 's') + ' sin sincronizar'; }); }
    return { guardar, sincronizar, contar, pintarBadge, soporta };
  })();
  try { window.addEventListener('online', () => OFF.sincronizar()); } catch (e) {}
  // 🔐 Entrar/registrarse con Google (el botón solo aparece si el dueño configuró el ID de cliente en Ajustes)
  let GCFG = null;
  const inicioCfg = async () => { if (GCFG) return GCFG; try { GCFG = await api('inicio-config'); } catch (e) { GCFG = {}; } return GCFG; };
  const cargarGSI = () => window.google?.accounts?.id ? Promise.resolve() : (window._gsiP || (window._gsiP = new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'https://accounts.google.com/gsi/client'; s.async = true; s.onload = ok; s.onerror = () => no(new Error('gsi')); document.head.appendChild(s); })));
  async function montarGoogle(cont, { destino, nuevo = false, extra } = {}) {
    if (!cont) return; const cfg = await inicioCfg(); if (!cfg.google || !cfg.googleId || !cont.isConnected) return;
    try { await cargarGSI(); } catch (e) { return; } if (!window.google?.accounts?.id || !cont.isConnected) return;
    google.accounts.id.initialize({ client_id: cfg.googleId, callback: async resp => {
      try { const r = await api('google', { credential: resp.credential, ...(extra ? extra() : {}) }); guardarTok(r.token); cont.closest('.modal')?.remove(); location.hash = destino || '#/inicio'; render(); toast(r.nuevo ? '🎉 ¡Bienvenido(a) a ProfeTok!' : '✅ ¡Entraste con Google!'); } catch (e) { toast('⚠️ ' + e.message); } } });
    const sep = document.createElement('div'); sep.style.cssText = 'text-align:center;color:#94a3b8;font-size:13px;margin:12px 0 10px'; sep.textContent = '— o —';
    const g = document.createElement('div'); g.style.cssText = 'display:flex;justify-content:center';
    cont.append(sep, g);
    try { google.accounts.id.renderButton(g, { theme: 'outline', size: 'large', shape: 'pill', text: nuevo ? 'signup_with' : 'signin_with', locale: 'es', width: 260 }); } catch (e) {}
  }
  const hoy = () => new Date(Date.now() - 5 * 3600e3).toISOString().slice(0, 10);
  const fmtF = f => f ? new Date(f + (f.length === 10 ? 'T12:00:00' : '')).toLocaleDateString('es-PE', { day: 'numeric', month: 'short' }) : '';
  const fotoUrl = id => `/api/foto/alumno/${id}?t=${encodeURIComponent(TOK)}`;
  const foto = (a, xl) => a.foto ? `<img class="foto${xl ? ' xl' : ''}" src="${fotoUrl(a.id)}" alt="">` : `<span class="foto${xl ? ' xl' : ''}">${esc((a.nombres || '?')[0])}</span>`;
  const RIESGO = { alto: '🔴 Riesgo alto', medio: '🟡 Atención', bajo: '🟢 Bien' };
  const colorNota = n => n == null ? '#cbd5e1' : n >= 3.5 ? '#16a34a' : n >= 2.5 ? '#0ea5e9' : n >= 1.75 ? '#f59e0b' : '#dc2626';
  const ASIS = { P: ['Presente', '#16a34a'], T: ['Tardanza', '#f59e0b'], F: ['Falta', '#dc2626'], J: ['Justificada', '#0ea5e9'] };
  const achicar = (file, max = 512) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => { const im = new Image(); im.onload = () => { const k = Math.min(1, max / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); ok(c.toDataURL('image/jpeg', .85)); }; im.onerror = () => no(new Error('No es una imagen')); im.src = r.result; }; r.readAsDataURL(file); });
  const modal = (h, alCerrar) => {
    const d = document.createElement('div'); d.className = 'modal';
    d.innerHTML = `<div class="card">${h}<button class="mx noprint" data-cerrar type="button" aria-label="Cerrar" title="Cerrar (Esc)">✕</button></div>`;
    d.onclick = e => { if (e.target === d || e.target.closest('[data-cerrar]')) { d.remove(); alCerrar?.(); } };
    // ⎋ Escape cierra el modal de arriba (reusa el mismo cierre que los botones), y no deja el listener suelto
    const onEsc = e => { if (e.key !== 'Escape') return; const ms = document.querySelectorAll('.modal'); if (ms[ms.length - 1] !== d) return; const b = d.querySelector('[data-cerrar]'); if (b) b.click(); else { d.remove(); alCerrar?.(); } };
    document.addEventListener('keydown', onEsc);
    const rm = d.remove.bind(d); d.remove = () => { document.removeEventListener('keydown', onEsc); rm(); };
    document.body.append(d); return d;
  };
  const form = el => Object.fromEntries([...el.querySelectorAll('[name]')].map(i => [i.name, i.type === 'checkbox' ? i.checked : i.value]));
  const conBoton = async (btn, fn) => { btn.disabled = true; const f = btn.closest('form, .card'); f?.querySelector('.err')?.remove(); try { await fn(); } catch (e) { toast('⚠️ ' + e.message); if (f && f.isConnected) { const p = document.createElement('p'); p.className = 'err'; p.textContent = '⚠️ ' + e.message; p.style.cssText = 'background:#fee2e2;color:#991b1b;border-radius:10px;padding:10px 12px;font-weight:700;margin:10px 0 0'; (btn.closest('.fila') || btn).after(p); p.scrollIntoView({ block: 'nearest' }); } } finally { btn.disabled = false; } }; // el error se ve en rojo dentro del formulario

  // ================= Crecimiento: origen de la visita, referidos y avisos =================
  const LS = { get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} } };
  (() => { const u = new URLSearchParams(location.search), f = u.get('utm_source') || u.get('fuente') || (u.get('fbclid') ? 'facebook' : u.get('gclid') ? 'google' : u.get('ttclid') ? 'tiktok' : '') || (/facebook|instagram/.test(document.referrer) ? 'facebook' : /google\./.test(document.referrer) ? 'google' : /tiktok/.test(document.referrer) ? 'tiktok' : /whatsapp|wa\.me/.test(document.referrer) ? 'whatsapp' : '');
    if (f && !LS.get('pt_fuente')) LS.set('pt_fuente', f.toLowerCase().replace(/[^a-z0-9_.-]/g, '').slice(0, 30)); if (u.get('ref')) LS.set('pt_ref', u.get('ref').slice(0, 20));
    const utm = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content'].map(k => u.get(k) && k.slice(4) + '=' + u.get(k)).filter(Boolean).join('&'); if (utm && !LS.get('pt_utm')) LS.set('pt_utm', utm.slice(0, 200));
    try { if (!sessionStorage.getItem('pt_v')) { sessionStorage.setItem('pt_v', 1); fetch('/api/v', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ f: f || LS.get('pt_fuente') || 'directo' }) }).catch(() => {}); } } catch (e) {} })();
  const origen = () => ({ fuente: LS.get('pt_fuente') || 'directo', utm: LS.get('pt_utm') || '', ref: LS.get('pt_ref') || '' });
  let PUB = null; const publico = async () => PUB || (PUB = await fetch('/api/publico').then(r => r.json()).catch(() => ({ recursos: [], testimonios: [] })));
  // 📲 Instalar ProfeTok como app: queda con su ícono en la pantalla del celular (Android, iPhone y PC)
  let instEv = null; const esApp = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const esIOS = /iphone|ipad|ipod/i.test(navigator.userAgent), esCel = /android|iphone|ipad|ipod/i.test(navigator.userAgent), enApp = /FBAN|FBAV|Instagram|WhatsApp|Line\//i.test(navigator.userAgent);
  const instPend = () => !esApp() && LS.get('pt_inst') !== 'ok' && Date.now() - (+LS.get('pt_inst_no') || 0) > 5 * 864e5 && (esCel || !!instEv);
  const avisoInst = () => instPend() ? `<div class="aviso-inst"><img src="/icono-192.png" alt=""><span><b>Instala ProfeTok en tu celular</b><small>Ábrelo con un toque desde tu pantalla de inicio, como cualquier app.</small></span><button class="btn sm" data-inst>📲 Instalar</button><button class="btn sec sm" data-ninst aria-label="Ahora no">✕</button></div>` : '';
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); instEv = e; if (!document.querySelector('.aviso-inst') && document.querySelector('.top')) document.querySelector('.top').insertAdjacentHTML('afterend', avisoInst()); });
  addEventListener('appinstalled', () => { LS.set('pt_inst', 'ok'); document.querySelectorAll('.aviso-inst').forEach(x => x.remove()); toast('🎉 ¡Listo! ProfeTok ya está en tu pantalla de inicio'); });
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) navigator.serviceWorker.register('/sw.js').catch(() => {});
  // 📴 Chip flotante de «cambios sin sincronizar» (offline). Al tocarlo, reintenta la sincronización.
  try { const ob = document.createElement('div'); ob.id = 'offBadge'; ob.title = 'Tocar para reintentar'; ob.style.cssText = 'display:none;position:fixed;left:50%;transform:translateX(-50%);bottom:14px;z-index:9999;background:#f59e0b;color:#fff;padding:6px 13px;border-radius:999px;font-weight:700;font-size:.82rem;box-shadow:0 4px 14px rgba(0,0,0,.22);cursor:pointer'; ob.onclick = () => { toast('🔄 Sincronizando…'); OFF.sincronizar(); }; document.body.appendChild(ob); OFF.pintarBadge(); } catch (e) {}
  // 💬 Botón flotante «Danos tu opinión» (para docentes y directores, sobre todo en el piloto).
  // 👋 Saludo de bienvenida (una sola vez, al registrarse / primer ingreso). El texto cambia según el rol.
  function bienvenida(rol) {
    const nom = (YO?.usuario?.nombre || '').split(/\s+/)[0] || '';
    const inst = YO?.colegio?.tipo === 'instituto';
    let cuerpo;
    if (rol === 'padre' || rol === 'alumno') cuerpo = `Aquí podrás seguir de cerca ${rol === 'alumno' ? 'tu' : 'el'} avance ${rol === 'alumno' ? '' : 'de tu hijo(a) '}en el colegio: notas, asistencia, tareas y los comunicados de la docente. 🔔 Activa los avisos para enterarte al instante.`;
    else if (rol === 'secretaria') cuerpo = `Desde aquí ayudas a la ${inst ? 'instituto' : 'colegio'}: asistencia con QR, carnets, enlaces para las familias y avisos. ¡Gracias por sumarte al equipo!`;
    else cuerpo = `Tu cuenta ya está lista. Empieza en 3 pasos:<br>1️⃣ Crea tu aula<br>2️⃣ Agrega a tus alumnos (o comparte el enlace a las familias)<br>3️⃣ Toma asistencia y pon notas en segundos. ¡Libretín te acompaña!`;
    modal(`<div style="text-align:center"><img src="/libretin.svg" alt="" style="width:90px"><h2 style="margin:6px 0">¡Bienvenido(a)${nom ? ', ' + esc(nom) : ''}! 🎉</h2><p style="text-align:left;line-height:1.5">${cuerpo}</p><button class="btn" data-cerrar style="width:100%;margin-top:6px">¡Empecemos! 💙</button></div>`);
  }
  function opinionFab(rol) {
    const staff = ['docente', 'director', 'secretaria'].includes(rol);
    let b = $('#opFab');
    if (!staff) { if (b) b.style.display = 'none'; return; }
    if (!b) {
      b = document.createElement('button'); b.id = 'opFab'; b.type = 'button'; b.title = 'Cuéntanos qué te gustó y qué mejorar';
      b.innerHTML = '💬 Opinión';
      b.style.cssText = 'position:fixed;right:14px;bottom:16px;z-index:9998;background:#0ea5e9;color:#fff;border:none;padding:10px 15px;border-radius:999px;font-weight:800;font-size:.9rem;box-shadow:0 6px 18px rgba(2,132,199,.35);cursor:pointer';
      b.onclick = opinionModal; document.body.appendChild(b);
    }
    b.style.display = '';
  }
  function opinionModal() {
    const d = modal(`<h2>💬 Danos tu opinión</h2>
<p class="small muted">Nos ayuda muchísimo saber qué te gustó y qué te costó. Lee <b>Libretín</b> todo lo que escribas 🐿️.</p>
<label>¿Qué tan contento(a) estás con ProfeTok?</label>
<div class="fila" id="opEstrellas" style="gap:4px;font-size:1.9rem;cursor:pointer;margin:2px 0 8px">${[1,2,3,4,5].map(i => `<span data-p="${i}" style="filter:grayscale(1);opacity:.5">⭐</span>`).join('')}</div>
<label>Tu comentario</label>
<textarea id="opTexto" rows="4" maxlength="1200" placeholder="Ej.: me encantó dictar la asistencia, pero no encontré dónde poner las notas…" style="width:100%"></textarea>
<div class="fila" style="margin-top:12px;justify-content:flex-end"><button class="btn sec" data-cerrar type="button">Cancelar</button><button class="btn" id="opEnviar" type="button">📨 Enviar</button></div>`);
    let punt = 0; const est = d.querySelectorAll('#opEstrellas span');
    d.querySelector('#opEstrellas').onclick = e => { const s = e.target.closest('[data-p]'); if (!s) return; punt = +s.dataset.p; est.forEach((x, i) => { x.style.filter = i < punt ? 'none' : 'grayscale(1)'; x.style.opacity = i < punt ? '1' : '.5'; }); };
    d.querySelector('#opTexto').focus();
    d.querySelector('#opEnviar').onclick = () => conBoton(d.querySelector('#opEnviar'), async () => {
      const texto = d.querySelector('#opTexto').value.trim(); if (texto.length < 3) throw new Error('Escribe tu comentario, por favor.');
      await api('opinion', { texto, puntaje: punt, pantalla: location.hash || '#/inicio' });
      d.remove(); toast('🙌 ¡Gracias! Tu opinión llegó a Libretín.');
    });
  }
  async function instalar() {
    if (instEv) { instEv.prompt(); const r = await instEv.userChoice.catch(() => ({})); instEv = null; if (r.outcome === 'accepted') LS.set('pt_inst', 'ok'); document.querySelectorAll('.aviso-inst').forEach(x => x.remove()); return; }
    const url = location.origin;
    modal(`<h2>📲 Instalar ProfeTok</h2>${enApp ? `<div class="alerta medio" style="margin-bottom:10px">Estás dentro de WhatsApp o Facebook. Primero <b>ábrelo en tu navegador</b>: toca los <b>⋮</b> o <b>…</b> de arriba y elige «Abrir en Chrome» (o en Safari).</div>` : ''}
${esIOS ? `<ol class="pasos-inst"><li>En <b>Safari</b>, toca el botón <b>Compartir</b> <span class="ico">⬆️</span> (abajo, al centro).</li><li>Baja y elige <b>«Agregar a inicio»</b> <span class="ico">➕</span>.</li><li>Toca <b>«Agregar»</b>. ¡Listo! El ícono de ProfeTok aparece en tu pantalla.</li></ol>`
      : `<ol class="pasos-inst"><li>En <b>Chrome</b>, toca el menú <b>⋮</b> (arriba a la derecha).</li><li>Elige <b>«Instalar aplicación»</b> o <b>«Agregar a la pantalla principal»</b>.</li><li>Confirma con <b>«Instalar»</b>. ¡Listo! El ícono de ProfeTok aparece junto a tus apps.</li></ol>`}
<p class="small muted">Es gratis y no ocupa casi espacio. Se actualiza sola.</p><div class="fila"><button class="btn sec" data-copiarurl="${esc(url)}">📋 Copiar enlace</button><button class="btn" data-cerrar>Entendido</button></div>`);
  }
  document.addEventListener('click', e => { if (e.target.closest('[data-inst]')) { e.preventDefault(); instalar(); } const n = e.target.closest('[data-ninst]'); if (n) { LS.set('pt_inst_no', Date.now()); n.closest('.aviso-inst')?.remove(); }
    const cu = e.target.closest('[data-copiarurl]'); if (cu) { navigator.clipboard?.writeText(cu.dataset.copiarurl).then(() => toast('📋 Enlace copiado')).catch(() => {}); } });
  const pushPosible = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window && (location.protocol === 'https:' || location.hostname === 'localhost');
  async function activarPush(c) { // c = token del contacto (si aún no tiene cuenta)
    if (!pushPosible()) throw new Error(/iPhone|iPad/.test(navigator.userAgent) ? 'En iPhone primero agrega ProfeTok a tu pantalla de inicio (Compartir → Agregar a inicio).' : 'Tu navegador no permite avisos');
    const reg = await navigator.serviceWorker.register('/sw.js'); if (await Notification.requestPermission() !== 'granted') throw new Error('No diste permiso para los avisos');
    const k = (await publico()).vapid, key = Uint8Array.from(atob(k.replace(/-/g, '+').replace(/_/g, '/')), x => x.charCodeAt(0));
    const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key }); await api('push-sub', { sub: sub.toJSON(), c }); LS.set('pt_push', 'si');
    if (YO?.usuario) api('push-probar', {}).catch(() => {}); // envío de prueba al instante: la familia comprueba que el celular suena aunque esté guardado
  }
  async function probarPush() { try { const r = await api('push-probar', {}); toast(r.enviados ? '📨 Te envié una notificación de prueba. Revisa tu celular 🔔' : '⚠️ Primero activa los avisos en este dispositivo.'); } catch (e) { toast('⚠️ ' + e.message); } }
  // 🎁 pedir un recurso gratis (imán de contactos)
  async function pedirRecurso(slug) {
    const P = await publico(), r = P.recursos.find(x => x.slug === slug) || P.recursos[0]; if (!r) return; LS.set('pt_pop', 1);
    const d = modal(`<div style="text-align:center"><span style="font-size:42px">${esc(r.emoji)}</span><h2 style="margin:4px 0">${esc(r.titulo)}</h2><p class="muted small">${esc(r.descripcion)}</p></div><form><label>Tu nombre</label><input name="nombre" required autocomplete="name"><label>Tu correo</label><input name="email" type="email" required autocomplete="email"><label>Nivel en el que enseñas</label><select name="nivel"><option>Inicial</option><option selected>Primaria</option><option>Secundaria</option><option>Director(a)</option><option>Otro</option></select><label>Celular / WhatsApp (opcional)</label><input name="whatsapp" inputmode="tel" placeholder="987654321">
<label class="chk"><input type="checkbox" name="novedades"> Quiero recibir más recursos gratis, consejos y novedades de ProfeTok por correo.</label><label class="chk"><input type="checkbox" name="novedadesWa"> También por WhatsApp.</label><label class="chk"><input type="checkbox" name="acepto" required> Acepto la <a href="/privacidad" target="_blank">política de privacidad</a>.</label>
<button class="btn amar" style="width:100%;margin-top:12px">📥 Descargar gratis</button></form><p class="small muted" style="text-align:center">Sin costo. Puedes darte de baja cuando quieras.</p>`);
    d.querySelector('form').onsubmit = async e => { e.preventDefault(); await conBoton(e.target.querySelector('button'), async () => { const f = form(e.target); const o = origen(); const x = await api('lead', { ...f, recurso: r.slug, fuente: o.fuente, utm: o.utm }); LS.set('pt_lead', x.token); LS.set('pt_email', f.email); LS.set('pt_nombre', f.nombre); d.remove(); listo(x, r, f); }); };
  }
  function listo(x, r, f) {
    const d = modal(`<div style="text-align:center"><img src="/libretin.svg" alt="" style="width:90px"><h2>¡Listo, ${esc(f.nombre.split(' ')[0])}! 🎉</h2><p>Tu recurso está aquí. ${f.novedades ? 'También te lo enviamos a tu correo.' : ''}</p><a class="btn amar" href="${esc(x.url)}" target="_blank" style="width:100%">${esc(r.emoji)} Abrir «${esc(r.titulo)}»</a>
${pushPosible() && LS.get('pt_push') !== 'si' ? `<div class="card" style="margin-top:14px;background:#f0f9ff;text-align:left"><b>🔔 ¿Te aviso cuando haya recursos nuevos?</b><p class="small muted" style="margin:4px 0 8px">Un aviso en tu celular o PC, sin llenar tu correo. Lo desactivas cuando quieras.</p><button class="btn sm" data-push>🔔 Sí, avísame</button></div>` : ''}
<div class="card" style="margin-top:12px;text-align:left"><b>⏱️ ¿Y si tus registros se hicieran solos?</b><p class="small muted" style="margin:4px 0 8px">Asistencia en 1 minuto, promedios automáticos y las familias informadas en su celular.</p><button class="btn sm" data-reg>🎁 Probar ProfeTok gratis</button></div><button class="btn sec" data-cerrar style="margin-top:10px">Cerrar</button></div>`);
    d.onclick = async e => { if (e.target === d || e.target.closest('[data-cerrar]')) return d.remove(); const p = e.target.closest('[data-push]'); if (p) { try { await activarPush(x.token); p.parentElement.innerHTML = '✅ ¡Listo! Te avisaré cuando haya algo nuevo.'; } catch (er) { toast('⚠️ ' + er.message); } } if (e.target.closest('[data-reg]')) { d.remove(); registro(); } };
  }
  // Ventana de recurso gratis según el comportamiento: a los 40 s o al intentar salir (una sola vez)
  function ganchoSalida() {
    // (no al bajar la página: quien baja hasta los planes quiere comprar y no hay que estorbarle)
    if (LS.get('pt_pop') || LS.get('pt_lead')) return; let hecho = false; const abrir = () => { if (hecho || TOK || LS.get('pt_pop') || LS.get('pt_plan') || document.querySelector('.modal')) return; hecho = true; quitar(); pedirRecurso(); };
    const sal = e => { if (e.clientY < 8 && !e.relatedTarget) abrir(); }, t = setTimeout(abrir, 40000);
    const quitar = () => { document.removeEventListener('mouseout', sal); clearTimeout(t); }; document.addEventListener('mouseout', sal);
  }
  async function seccionesPublicas() {
    const P = await publico(), R = $('#recursos'), T = $('#testimonios'); if (!R) return;
    R.innerHTML = P.recursos.length ? `<h2 class="cent">🎁 Recursos gratis para docentes</h2><p class="cent muted">Listos para imprimir. Déjanos tu correo y descárgalos al instante.</p><div class="grid g3">${P.recursos.map(r => `<div class="card feat rec"><span class="ic">${esc(r.emoji)}</span><div><h3>${esc(r.titulo)}</h3><p class="muted small" style="margin:0 0 10px">${esc(r.descripcion)}</p><button class="btn amar sm" data-rec="${esc(r.slug)}">📥 Descargar gratis</button></div></div>`).join('')}</div>` : '';
    if (T && P.testimonios.length) T.innerHTML = `<h2 class="cent">💬 Lo que dicen los docentes</h2><div class="grid g3">${P.testimonios.map(t => `<div class="card"><p style="margin:0 0 8px">«${esc(t.texto)}»</p><b>${esc(t.nombre)}</b><br><small class="muted">${esc(t.cargo || '')}</small></div>`).join('')}</div>`;
    const r = new URLSearchParams(location.search).get('r'); if (location.pathname.startsWith('/recursos')) { R.scrollIntoView({ behavior: 'smooth' }); pedirRecurso(r); }
  }

  // ================= Landing (sin sesión) =================
  function landing() {
    document.title = 'ProfeTok · Tu aula ordenada, tus familias informadas';
    const GRATIS = Date.now() < new Date('2027-02-01T00:00:00-05:00').getTime(); // 🎁 gratis hasta el 31 de enero de 2027
    const LIBRETIN_VIVO = `<svg class="lib" viewBox="0 0 220 240" role="img" aria-label="Libretín saludando"><defs><linearGradient id="tH" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#38bdf8"/><stop offset="1" stop-color="#0369a1"/></linearGradient><linearGradient id="hH" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#e0f2fe"/></linearGradient><radialGradient id="brH" cx=".3" cy=".2" r=".8"><stop offset="0" stop-color="#fff" stop-opacity=".45"/><stop offset=".6" stop-color="#fff" stop-opacity="0"/></radialGradient></defs><ellipse cx="112" cy="228" rx="70" ry="9" fill="#0f172a" opacity=".12"/><rect x="80" y="196" width="14" height="26" rx="7" fill="#0369a1"/><rect x="128" y="196" width="14" height="26" rx="7" fill="#0369a1"/><ellipse cx="85" cy="222" rx="15" ry="8" fill="#fbbf24"/><ellipse cx="137" cy="222" rx="15" ry="8" fill="#fbbf24"/><g class="lib-arm"><path d="M44 110 C20 96 16 70 26 58" stroke="#0369a1" stroke-width="13" fill="none" stroke-linecap="round"/><circle cx="27" cy="54" r="11" fill="#fde68a" stroke="#0369a1" stroke-width="3"/></g><rect x="40" y="36" width="144" height="168" rx="22" fill="url(#tH)"/><rect x="56" y="44" width="122" height="152" rx="16" fill="url(#hH)" opacity=".18"/><g fill="#e2e8f0" stroke="#64748b" stroke-width="2.5"><rect x="32" y="56" width="20" height="10" rx="5"/><rect x="32" y="86" width="20" height="10" rx="5"/><rect x="32" y="116" width="20" height="10" rx="5"/><rect x="32" y="146" width="20" height="10" rx="5"/><rect x="32" y="176" width="20" height="10" rx="5"/></g><rect x="40" y="36" width="144" height="168" rx="22" fill="url(#brH)"/><rect x="76" y="148" width="86" height="34" rx="10" fill="#fff"/><text x="119" y="171" text-anchor="middle" font-family="'Plus Jakarta Sans',Arial" font-weight="800" font-size="17" fill="#0369a1">LIBRETA</text><g class="lib-eyes"><circle cx="92" cy="96" r="21" fill="#fff"/><circle cx="142" cy="96" r="21" fill="#fff"/><circle cx="96" cy="99" r="10" fill="#0f172a"/><circle cx="146" cy="99" r="10" fill="#0f172a"/><circle cx="99" cy="95" r="3.5" fill="#fff"/><circle cx="149" cy="95" r="3.5" fill="#fff"/></g><g fill="none" stroke="#1e293b" stroke-width="4"><circle cx="92" cy="96" r="24"/><circle cx="142" cy="96" r="24"/><path d="M116 94 q1 -6 2 0"/></g><circle cx="76" cy="126" r="9" fill="#fb7185" opacity=".55"/><circle cx="158" cy="126" r="9" fill="#fb7185" opacity=".55"/><path d="M100 126 q17 18 34 0" fill="#7f1d1d" stroke="#1e293b" stroke-width="3" stroke-linejoin="round"/><path d="M106 131 q11 8 22 0" fill="#fb7185"/><g transform="rotate(-35 178 52)"><rect x="164" y="44" width="46" height="12" rx="3" fill="#fbbf24"/><path d="M210 44 l12 6 -12 6z" fill="#fde68a"/><path d="M218 48 l4 2 -4 2z" fill="#1e293b"/><rect x="160" y="44" width="8" height="12" rx="2" fill="#fb7185"/></g><path d="M184 128 C204 132 210 148 206 160" stroke="#0369a1" stroke-width="13" fill="none" stroke-linecap="round"/><g transform="translate(204 172)"><path d="M0 -24 L7 -8 L24 -7 L11 4 L15 21 L0 12 L-15 21 L-11 4 L-24 -7 L-7 -8Z" fill="#fbbf24" stroke="#b45309" stroke-width="3" stroke-linejoin="round"/><text x="0" y="6" text-anchor="middle" font-family="'Plus Jakarta Sans',Arial" font-weight="800" font-size="12" fill="#7c2d12">AD</text></g></svg>`;
    app.innerHTML = `<header class="hero"><span class="blob b1"></span><span class="blob b2"></span><span class="blob b3"></span><div class="nav"><div class="marca"><img src="/icono.svg" alt="">ProfeTok</div><div class="fila">${esApp() ? '' : '<button class="btn sec sm" data-inst>📲 Instalar app</button>'}<button class="btn sec sm" data-entrar>Entrar</button><button class="btn amar sm" data-reg>Probar gratis</button></div></div>
<div class="in"><div><h1>Tu aula ordenada.<br>Tus familias informadas.</h1><p>Asistencia, notas, tareas, bitácora y <b>alertas tempranas</b> en un solo lugar. Cada papá y mamá ve <b>solo a su hijo</b>, desde su celular.</p>
<div class="fila" style="margin-top:16px"><button class="btn amar" data-reg>🎁 ${GRATIS ? 'Empezar gratis' : 'Probar 15 días gratis'}</button><button class="btn sec" data-entrar>Ya tengo cuenta</button></div><p class="small" style="opacity:.95;margin:10px 0 0">🤖 Con <b>Libretín</b>, tu asistente con IA: sesiones, exámenes y rúbricas en segundos.</p><p class="small" style="opacity:.85">Sin tarjeta. Hecho para docentes de toda Latinoamérica · se adapta a tu forma de calificar (letras AD/A/B/C o notas 0–20). Nacido en el Perú (CNEB).</p></div>
<div><div class="mascota">${LIBRETIN_VIVO}<div class="globo">¡Hola! Soy <b>Libretín</b> 👋<br>Te cuento cómo va cada alumno.</div></div><div class="mock"><div class="fila"><span class="foto">M</span><div><b>María Quispe</b><br><small class="muted">3.° B · Primaria</small></div><span class="chip bajo" style="margin-left:auto">🟢 Bien</span></div><div class="barras" style="margin-top:12px">${[['Comunicación', 3.6], ['Matemática', 2.8], ['Ciencia', 3.1], ['Personal Social', 3.4]].map(([c, n]) => `<div class="barra"><span>${c}</span><i><u style="width:${n / 4 * 100}%;background:${colorNota(n)}"></u></i><b>${n >= 3.5 ? 'AD' : n >= 2.5 ? 'A' : 'B'}</b></div>`).join('')}</div><div class="fila" style="margin-top:12px"><span class="chip">✅ Asistencia 96%</span><span class="chip">📝 2 tareas</span></div></div></div></div></header>
<section class="video-l"><h2>Mira ProfeTok en acción 🎬</h2><p class="muted">Dale play: en un minuto conoces todo lo que hace por docentes, familias y directores.</p><div class="vids"><figure><div class="vmarco"><video src="/herramientas-tic.mp4?v=1" poster="/herramientas-tic.jpg?v=1" controls playsinline preload="none"></video></div><figcaption><b>🧰 5 cosas que puedes hacer GRATIS</b><span>0:29 · crea imágenes con IA, carteles, pizarra y más</span></figcaption></figure><figure><div class="vmarco"><video src="/libretin.mp4?v=1" poster="/libretin.jpg?v=1" controls playsinline preload="none"></video></div><figcaption><b>📒 ¡Conoce a Libretín!</b><span>0:30 · adiós a las noches llenando registros</span></figcaption></figure><figure><div class="vmarco"><video src="/pizarra.mp4?v=1" poster="/pizarra.jpg?v=1" controls playsinline preload="none"></video></div><figcaption><b>🧑‍🏫 La pizarra de la profe</b><span>1:11 · todo lo que hace por ti, en tiza</span></figcaption></figure><figure><div class="vmarco"><video src="/papas.mp4?v=1" poster="/papas.jpg?v=1" controls playsinline preload="none"></video></div><figcaption><b>👨‍👩‍👧 Lo que ven los papás</b><span>1:17 · y todo lo demás que hace ProfeTok</span></figcaption></figure><figure><div class="vmarco"><video src="/que-es-profetok.mp4?v=1" poster="/que-es-profetok.jpg?v=1" controls playsinline preload="none"></video></div><figcaption><b>🎵 ProfeTok en pocas palabras</b><span>1:21 · la canción de ProfeTok</span></figcaption></figure><figure><div class="vmarco"><video src="/promo.mp4?v=1" poster="/promo.jpg?v=1" controls playsinline preload="none"></video></div><figcaption><b>📱 Así se ve por dentro</b><span>1:10 · asistencia, notas, alertas y familias</span></figcaption></figure><figure><div class="vmarco"><video src="/para-familias.mp4?v=1" poster="/para-familias.jpg?v=1" controls playsinline preload="none"></video></div><figcaption><b>👨‍👩‍👧 Para las familias</b><span>2:31 · lo que ven los papás en su celular</span></figcaption></figure></div><p class="small muted vids-tip">👉 Desliza para ver los otros videos</p><div class="recorrido"><h3>🎓 Recorrido completo por dentro <span class="muted small">(8 min)</span></h3><p class="muted small">Paso a paso, como en nuestros seminarios: portería QR, asistencia, notas, alertas, libretas, comunicados, el asistente Libretín y lo que ve la familia.</p><div class="rmarco"><video src="/recorrido.mp4?v=3" poster="/recorrido.jpg?v=3" controls playsinline preload="none"></video></div></div><button class="btn amar" data-reg style="margin-top:16px">🎁 Quiero probarlo gratis</button></section>
<section class="rec-l" id="recursos"></section>
<section class="sec-l"><div class="grid g3">${[['📸', 'Corrige exámenes con una foto', 'Libretín propone la nota pregunta por pregunta con TU criterio (aprende de tus primeras correcciones) y la pasa al registro.'], ['🎙️', 'Dicta y Libretín ordena', 'Desde casa: di «faltó Diego, María sacó 18, Luis ayudó a sus compañeros» y queda registrado.'], ['✅', 'Asistencia en 1 minuto', 'Marca presente, tarde o falta con un toque. Las familias lo ven al instante.'], ['📊', 'Notas por curso', 'AD/A/B/C o vigesimal, por bimestre. Promedios y gráficos automáticos.'], ['🚦', 'Alerta temprana', 'Te avisa qué alumnos están en riesgo: notas bajas, faltas, tareas o incidencias.'], ['📒', 'Bitácora', 'Registra incidencias y logros con fecha. Tú decides qué ven los padres.'], ['👨‍👩‍👧', 'Panel para padres', 'Cada familia entra con su correo y ve solo a su hijo. Privacidad total.'], ['🖨️', 'Libreta imprimible', 'Con el logo y nombre de tu colegio, lista para entregar.']].map(([i, t, d], ix) => `<div class="card feat rv d${(ix % 4) + 1}"><span class="ic">${i}</span><div><h3>${t}</h3><p class="muted small" style="margin:0">${d}</p></div></div>`).join('')}</div>
<div id="testimonios" style="margin-top:30px"></div>${GRATIS ? `<h2 class="cent" style="margin:34px 0 14px">🎁 ¡Todo gratis!</h2><div class="card plan dest" style="max-width:580px;margin:0 auto;text-align:center;background:linear-gradient(135deg,#dcfce7,#e0f2fe)"><h3>ProfeTok completo</h3><div class="precio" style="color:#166534">S/ 0</div><p class="muted">Es <b>100% gratis hasta el 31 de enero de 2027</b>: asistencia, notas, alertas, Libretín con IA, la Pizarra Mágica, ProfeCrea, el Muro Digital y todas las Herramientas TIC. Sin tarjetas y sin límites.</p><button class="btn amar" data-reg>🎁 Empezar gratis</button></div>` : ''}
<p class="cent muted small" style="margin-top:28px">🔒 Los datos de los alumnos son privados y solo los ven su docente y su familia. Cumplimos las leyes de protección de datos personales de la región (en el Perú, la Ley 29733). <a href="/privacidad">Política de privacidad</a></p></section>`;
    app.onclick = e => { if (e.target.closest('[data-entrar]')) entrar(); const r = e.target.closest('[data-reg]'); if (r) registro(r.dataset.reg); const rc = e.target.closest('[data-rec]'); if (rc) pedirRecurso(rc.dataset.rec);
      const pg = e.target.closest('[data-pagar]'); if (pg) { LS.set('pt_plan', pg.dataset.pagar); const d = modal(`<h2>💳 Pagar el plan ${pg.dataset.pagar === 'colegio' ? 'Colegio' : 'Docente'}</h2><p class="muted">Primero crea tu cuenta (o entra si ya tienes) y pasas directo al pago con Yape, Plin o tarjeta.</p><div class="grid"><button class="btn amar" data-x="reg">🆕 Crear mi cuenta y pagar</button><button class="btn sec" data-x="ent">Ya tengo cuenta: entrar y pagar</button></div>`);
        d.addEventListener('click', ev => { const x = ev.target.closest('[data-x]'); if (!x) return; d.remove(); x.dataset.x === 'reg' ? registro(pg.dataset.pagar === 'colegio' ? 'colegio' : '', '#/plan') : entrar('#/plan'); }); } };
    seccionesPublicas(); ganchoSalida(); if ((location.hash || '').startsWith('#/registro')) registro();
    // ✨ portada «3D con vida»: aparición al hacer scroll + parallax suave (degrada con gracia)
    try {
      document.documentElement.classList.add('js');
      const red = matchMedia('(prefers-reduced-motion: reduce)').matches;
      const verTodo = () => app.querySelectorAll('.rv').forEach(el => el.classList.add('rv-on'));
      if (!red && 'IntersectionObserver' in window) {
        const io = new IntersectionObserver(es => es.forEach(x => { if (x.isIntersecting) { x.target.classList.add('rv-on'); io.unobserve(x.target); } }), { threshold: .14, rootMargin: '0px 0px -8% 0px' });
        app.querySelectorAll('.rv').forEach(el => io.observe(el));
      } else verTodo();
      if (!red) {
        const hero = app.querySelector('.hero');
        hero && hero.addEventListener('pointermove', ev => {
          const r = hero.getBoundingClientRect(), dx = (ev.clientX - r.left) / r.width - .5, dy = (ev.clientY - r.top) / r.height - .5;
          hero.querySelectorAll('.blob').forEach((b, i) => { b.style.transform = `translate(${dx * (i + 1) * 9}px,${dy * (i + 1) * 9}px)`; });
          const m = hero.querySelector('.mock'); if (m) m.style.transform = `rotate(1.5deg) translate(${dx * -8}px,${dy * -8}px)`;
        });
      }
    } catch (e) { app.querySelectorAll('.rv').forEach(el => el.classList.add('rv-on')); }
    montarAsistente();
  }
  function quitarAsistente() { document.getElementById('ptChatBtn')?.remove(); document.getElementById('ptChat')?.remove(); }
  function montarAsistente() {
    if (document.getElementById('ptChatBtn') || document.getElementById('ptChat')) return;
    let soporte = '';
    api('inicio-config').then(c => { soporte = (c && c.soporte) || ''; }).catch(() => {});
    const btn = document.createElement('button');
    btn.id = 'ptChatBtn'; btn.className = 'pt-chat-btn';
    btn.innerHTML = `<img src="/libretin.svg" alt=""><span class="pt-lbl">¿Dudas? Pregúntame</span><span class="pt-ping"></span>`;
    document.body.appendChild(btn);
    const hist = []; let panel = null;
    const esc2 = s => String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
    const abrir = () => {
      if (panel) return; btn.style.display = 'none';
      panel = document.createElement('div'); panel.id = 'ptChat'; panel.className = 'pt-chat';
      panel.innerHTML = `<div class="pt-chat-h"><img src="/libretin.svg" alt=""><div><b>Libretín</b><small>Asistente de ProfeTok</small></div><button class="pt-chat-x" title="Cerrar">✕</button></div><div class="pt-chat-body" id="ptBody"></div><div class="pt-chat-f"><input id="ptInput" placeholder="Escribe tu pregunta…" autocomplete="off" maxlength="500"><button id="ptSend" title="Enviar">➤</button></div><div class="pt-chat-foot">Asistente automático · no compartas datos personales</div>`;
      document.body.appendChild(panel);
      const body = panel.querySelector('#ptBody'), input = panel.querySelector('#ptInput'), sendB = panel.querySelector('#ptSend');
      const scroll = () => { body.scrollTop = body.scrollHeight; };
      const pinta = (role, txt, media) => {
        const d = document.createElement('div'); d.className = 'pt-msg ' + (role === 'me' ? 'me' : 'bot');
        const p = document.createElement('div'); p.innerHTML = esc2(txt); d.appendChild(p);
        if (media && media.src) {
          const fig = document.createElement('a'); fig.className = 'pt-media'; fig.href = media.video || media.src; fig.target = '_blank'; fig.rel = 'noopener';
          const im = document.createElement('img'); im.src = media.src; im.alt = media.titulo || 'ProfeTok'; im.loading = 'lazy'; fig.appendChild(im);
          const cap = document.createElement('span'); cap.className = 'pt-media-cap'; cap.textContent = (media.video ? '▶ ' : '') + (media.titulo || 'Ver'); fig.appendChild(cap);
          d.appendChild(fig);
        }
        body.appendChild(d); scroll(); return d;
      };
      const chips = arr => { const c = document.createElement('div'); c.className = 'pt-chips'; c.innerHTML = arr.map(o => `<button class="pt-chip${o.wa ? ' wa' : ''}" data-q="${esc2(o.t)}"${o.wa ? ' data-wa="1"' : ''}${o.reg ? ' data-reg="1"' : ''}>${esc2(o.t)}</button>`).join(''); body.appendChild(c); scroll(); return c; };
      pinta('bot', '¡Hola! 👋 Soy Libretín, el asistente de ProfeTok. Te muestro —con fotos reales— cómo ordeno tu aula y mantengo informadas a las familias. ¿Para quién lo quieres conocer?');
      let chipsIni = chips([{ t: 'Soy docente 👩‍🏫' }, { t: 'Soy director 🏫' }, { t: 'Soy papá/mamá 👨‍👩‍👧' }, { t: '¿Qué es ProfeTok?' }, { t: 'Precios' }]);
      let enviando = false, n = 0;
      const enviar = async texto => {
        texto = (texto || '').trim(); if (!texto || enviando) return;
        if (chipsIni) { chipsIni.remove(); chipsIni = null; }
        if (n >= 18) { pinta('bot', 'Hemos conversado bastante 🙂. Para seguir, crea tu cuenta gratis o escríbenos por WhatsApp.'); chips([{ t: '🎁 Crear cuenta gratis', reg: 1 }, ...(soporte ? [{ t: '💬 WhatsApp', wa: 1 }] : [])]); return; }
        n++; enviando = true; sendB.disabled = true; input.value = '';
        pinta('me', texto); hist.push({ role: 'user', content: texto });
        const t = document.createElement('div'); t.className = 'pt-typing'; t.innerHTML = '<i></i><i></i><i></i>'; body.appendChild(t); scroll();
        try { const r = await api('consulta', { mensaje: texto, historial: hist.slice(-6) }); t.remove(); pinta('bot', r.texto, r.media); hist.push({ role: 'assistant', content: r.texto }); if (Array.isArray(r.chips) && r.chips.length) chips(r.chips.slice(0, 3).map(s => ({ t: s }))); }
        catch (e) { t.remove(); pinta('bot', (e && e.message) || 'Uy, no pude responder ahora. Intenta de nuevo o escríbenos por WhatsApp.'); }
        chips([{ t: '🎁 Crear cuenta gratis', reg: 1 }, ...(soporte ? [{ t: '💬 WhatsApp', wa: 1 }] : [])]);
        enviando = false; sendB.disabled = false; input.focus();
      };
      body.addEventListener('click', e => {
        const q = e.target.closest('[data-q]'); if (!q) return;
        if (q.dataset.wa) { if (soporte) window.open(`https://wa.me/${soporte}?text=${encodeURIComponent('Hola, tengo una consulta sobre ProfeTok 🙂')}`, '_blank', 'noopener'); return; }
        if (q.dataset.reg) { registro(); return; }
        enviar(q.dataset.q);
      });
      sendB.onclick = () => enviar(input.value);
      input.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); enviar(input.value); } });
      panel.querySelector('.pt-chat-x').onclick = () => { panel.remove(); panel = null; btn.style.display = ''; };
      input.focus();
    };
    btn.onclick = abrir;
  }
  function entrar(destino) {
    const d = modal(`<h2>Entrar a ProfeTok</h2><form><label>Correo</label><input name="email" type="email" autocomplete="email" required><label>Contraseña</label><input name="clave" type="password" autocomplete="current-password" required><div class="fila" style="margin-top:14px"><button class="btn">Entrar</button><button class="btn sec" type="button" data-cerrar>Cancelar</button></div></form><div data-gbtn></div><p class="small" style="text-align:center;margin-top:12px"><a href="#" data-olvide>🔑 ¿Olvidaste tu contraseña?</a></p>`);
    montarGoogle(d.querySelector('[data-gbtn]'), { destino });
    d.querySelector('[data-olvide]').onclick = ev => { ev.preventDefault(); d.remove(); olvide(d.querySelector('[name=email]').value); };
    d.querySelector('form').onsubmit = async e => { e.preventDefault(); await conBoton(e.target.querySelector('button'), async () => { const r = await api('entrar', form(e.target)); guardarTok(r.token); d.remove(); location.hash = destino || '#/inicio'; render(); }); };
  }
  function olvide(email) {
    const d = modal(`<h2>🔑 ¿Olvidaste tu contraseña?</h2><p class="muted">Escribe tu correo y te enviamos un enlace para crear una nueva.</p><form><label>Tu correo</label><input name="email" type="email" required value="${esc(email || '')}"><button class="btn" style="margin-top:12px;width:100%">Enviarme el enlace</button></form>`);
    d.querySelector('form').onsubmit = async e => { e.preventDefault(); await conBoton(e.target.querySelector('button'), async () => { const r = await api('olvide', form(e.target)); const em = form(e.target).email;
      d.querySelector('.card').innerHTML = r.correo ? `<div style="text-align:center"><img src="/libretin.svg" alt="" style="width:80px"><h2>📬 Revisa tu correo</h2><p>Si <b>${esc(em)}</b> tiene una cuenta, te enviamos un enlace para crear tu nueva contraseña. Vale 1 hora.</p><p class="small muted">¿No llega? Revisa la carpeta de spam o promociones.</p>${r.soporte ? `<a class="btn wa" target="_blank" rel="noopener" href="https://wa.me/${esc(r.soporte)}?text=${encodeURIComponent('Hola, olvidé mi contraseña de ProfeTok. Mi correo es ' + em)}">💬 Pedir ayuda por WhatsApp</a>` : ''}<button class="btn sec" data-cerrar style="margin-top:8px">Cerrar</button></div>`
        : `<div style="text-align:center"><h2>💬 Te ayudamos por WhatsApp</h2><p>Escríbenos y te enviamos tu enlace para crear una nueva contraseña.</p>${r.soporte ? `<a class="btn wa" target="_blank" rel="noopener" href="https://wa.me/${esc(r.soporte)}?text=${encodeURIComponent('Hola, olvidé mi contraseña de ProfeTok. Mi correo es ' + em)}">💬 Escribir por WhatsApp</a>` : '<p class="small">Si eres familia, pídele a la docente un enlace nuevo.</p>'}<button class="btn sec" data-cerrar style="margin-top:8px">Cerrar</button></div>`; }); };
  }
  // 🔑 Modal del enlace de recuperación: copiar, WhatsApp y enviar al correo. Las contraseñas NO se muestran (van cifradas): este enlace deja crear una nueva.
  function modalClave(r, ident) {
    const tel = String(r.telefono || '').replace(/\D/g, '').slice(-9), msj = `Hola 👋, aquí tienes tu enlace para crear una nueva contraseña de ProfeTok (vale 24 horas): ${r.url}`;
    const d = modal(`<h2>🔑 Nueva contraseña · ${esc(r.nombre)}</h2><p class="small muted">Por seguridad, las contraseñas no se pueden ver (están cifradas). Este enlace de un solo uso (vale 24 h) deja que la persona cree una nueva. Su usuario sigue siendo su correo.</p><input readonly value="${esc(r.url)}" style="width:100%" onclick="this.select()"><div class="fila" style="margin-top:10px;flex-wrap:wrap">${tel ? `<a class="btn wa" target="_blank" rel="noopener" href="https://wa.me/51${tel}?text=${encodeURIComponent(msj)}">💬 WhatsApp</a>` : ''}<button class="btn" data-enviomail>📧 Enviar al correo</button><button class="btn sec" data-copiar>📋 Copiar</button><button class="btn sec" data-cerrar>Cerrar</button></div><div class="small" id="claveMailRes" style="margin-top:8px"></div>`);
    d.querySelector('[data-copiar]').onclick = () => { navigator.clipboard?.writeText(r.url); toast('📋 Enlace copiado'); };
    const mb = d.querySelector('[data-enviomail]');
    mb.onclick = () => conBoton(mb, async () => { const res = d.querySelector('#claveMailRes'); try { const e = await api('clave-correo', ident); res.innerHTML = `✅ Enviado a <b>${esc(e.email)}</b>. Avísale que revise su correo (y la carpeta de spam).`; mb.remove(); } catch (er) { res.innerHTML = `⚠️ ${esc(er.message)}`; } });
    return d;
  }
  async function nuevaClave() {
    const t = new URLSearchParams(location.hash.split('?')[1] || '').get('t') || ''; let info;
    try { info = await api('clave-reset?t=' + encodeURIComponent(t)); } catch (e) { app.innerHTML = `<main style="max-width:480px"><div class="card vacio"><h2>😕 ${esc(e.message)}</h2><a class="btn" href="/">Ir al inicio</a></div></main>`; return; }
    app.innerHTML = `<main style="max-width:480px"><div class="card"><div class="marca" style="color:var(--c)"><img src="/icono.svg" alt="" style="width:36px">ProfeTok</div><h2 style="margin-top:12px">🔑 Hola ${esc(info.nombre)}, crea tu nueva contraseña</h2><p class="small muted">Cuenta: ${esc(info.email)}</p><form><label>Nueva contraseña (mín. 8)</label><input type="password" name="clave" minlength="8" required autocomplete="new-password"><label>Repítela</label><input type="password" name="clave2" minlength="8" required autocomplete="new-password"><button class="btn" style="margin-top:12px;width:100%">Guardar y entrar</button></form></div></main>`;
    app.querySelector('form').onsubmit = async e => { e.preventDefault(); await conBoton(e.target.querySelector('button'), async () => { const f = form(e.target); if (f.clave !== f.clave2) throw new Error('Las contraseñas no coinciden'); const r = await api('clave-nueva', { t, clave: f.clave }); guardarTok(r.token); history.replaceState(null, '', '/#/inicio'); render(); toast('✅ ¡Listo! Ya entraste con tu nueva contraseña'); }); };
  }
  function registro(tipo, destino) {
    const d = modal(`<h2>🎁 Crea tu cuenta gratis</h2><form><label>¿Quién eres?</label><select name="tipo"><option value="docente">Soy docente</option><option value="colegio" ${tipo === 'colegio' ? 'selected' : ''}>Soy director(a) de un colegio</option><option value="instituto" ${tipo === 'instituto' ? 'selected' : ''}>Soy director(a) de un instituto</option></select><label>Tu nombre</label><input name="nombre" required><label data-lblcentro>Nombre del colegio o de tu aula</label><input name="colegio" placeholder="Ej: I.E. San Martín"><label>Correo</label><input name="email" type="email" required><label>Celular (opcional)</label><input name="telefono" inputmode="tel"><label>Crea una contraseña (mín. 8)</label><input name="clave" type="password" minlength="8" required>
<label class="chk"><input type="checkbox" name="novedades"> Quiero recibir recursos gratis, consejos y novedades por correo.</label><label class="chk"><input type="checkbox" name="novedadesWa"> También por WhatsApp.</label>
<div class="fila" style="margin-top:14px"><button class="btn">Crear mi cuenta</button><button class="btn sec" type="button" data-cerrar>Cancelar</button></div></form><div data-gbtn></div><p class="small muted" style="margin-top:12px">Al crear tu cuenta aceptas la <a href="/privacidad" target="_blank">política de privacidad</a> y cuidar los datos de tus alumnos según la Ley 29733.${origen().ref ? ' 🎁 Te invitó un colega: tienes <b>7 días extra</b> de prueba.' : ''}</p>`);
    const pre = new URLSearchParams(location.search); d.querySelector('[name=email]').value = pre.get('e') || LS.get('pt_email') || ''; d.querySelector('[name=nombre]').value = LS.get('pt_nombre') || '';
    const selTipo = d.querySelector('[name=tipo]'), lblC = d.querySelector('[data-lblcentro]'), inpC = d.querySelector('[name=colegio]'); const ajusteCentro = () => { const t = selTipo.value; if (t === 'instituto') { lblC.textContent = 'Nombre de tu instituto'; inpC.placeholder = 'Ej: Instituto Tecnológico Túpac Amaru'; } else if (t === 'colegio') { lblC.textContent = 'Nombre de tu colegio'; inpC.placeholder = 'Ej: I.E. San Martín'; } else { lblC.textContent = 'Nombre del colegio o de tu aula'; inpC.placeholder = 'Ej: I.E. San Martín'; } }; selTipo.onchange = ajusteCentro; ajusteCentro();
    montarGoogle(d.querySelector('[data-gbtn]'), { destino, nuevo: true, extra: () => ({ tipo: selTipo.value, colegio: inpC.value, ...origen() }) });
    d.querySelector('form').onsubmit = async e => { e.preventDefault(); await conBoton(e.target.querySelector('button'), async () => { const r = await api('registro', { ...form(e.target), ...origen() }); guardarTok(r.token); d.remove(); location.hash = destino || '#/inicio'; render(); toast(destino ? '🎉 ¡Cuenta creada! Ahora elige cómo pagar' : '🎉 ¡Bienvenido(a)! Crea tu primera aula'); }); };
  }
  async function invitacion(t) {
    let inv; try { inv = await api('invitacion?t=' + encodeURIComponent(t)); } catch (e) { app.innerHTML = `<main><div class="card vacio"><h2>😕 ${esc(e.message)}</h2><a class="btn" href="/">Ir al inicio</a></div></main>`; return; }
    const padre = inv.rol === 'padre';
    app.innerHTML = `<main style="max-width:520px"><div class="card"><div class="marca" style="color:var(--c)"><img src="/icono.svg" alt="" style="width:36px">ProfeTok</div><h2 style="margin-top:12px">${padre ? `👨‍👩‍👧 Sigue el avance de <b>${esc(inv.alumno)}</b>` : `👋 ¡Hola, ${esc(inv.alumno)}!`}</h2><p class="muted">${esc(inv.colegio)} te invitó a ProfeTok. ${padre ? 'Crea tu cuenta con tu correo: solo tú verás la información de tu hijo(a).' : 'Crea tu cuenta para ver tus tareas, notas y clases.'}</p>
<form><label>Tu nombre</label><input name="nombre" required>${padre ? '<label>Parentesco</label><select name="parentesco"><option>Mamá</option><option>Papá</option><option>Apoderado(a)</option></select><label>Celular (opcional)</label><input name="telefono" inputmode="tel">' : ''}<label>Correo</label><input name="email" type="email" required><label>Contraseña (mín. 8). Si ya tienes cuenta, escribe tu contraseña</label><input name="clave" type="password" minlength="8" required>
${padre ? `<label style="display:flex;gap:8px;align-items:flex-start;font-weight:500"><input type="checkbox" name="acepto" style="width:auto;margin-top:3px" required> Autorizo al colegio a registrar los datos y la foto de mi hijo(a) para fines educativos, según la Ley 29733. Puedo pedir que se borren cuando quiera.</label>` : '<input type="hidden" name="acepto" value="1">'}
<button class="btn" style="margin-top:14px;width:100%">Crear mi cuenta</button></form></div></main>`;
    app.querySelector('form').onsubmit = async e => { e.preventDefault(); await conBoton(e.target.querySelector('button'), async () => { const f = form(e.target); f.acepto = padre ? f.acepto : true; const r = await api('aceptar', { ...f, t }); guardarTok(r.token); history.replaceState(null, '', '/#/inicio'); render(); toast('🎉 ¡Listo! Ya puedes ver todo'); }); };
  }

  // ================= Marco de la app (encabezado institucional) =================
  function marco(menu, actual) {
    quitarAsistente(); // el asistente de ventas es solo para visitantes (landing)
    const c = YO.colegio || { nombre: 'ProfeTok', color: '#0284c7' }, m = YO.membresia;
    document.title = (c.nombre || 'ProfeTok') + ' · ProfeTok';
    const rolTxt = { dueno: 'Dueño', director: 'Dirección', secretaria: 'Secretaría', docente: 'Docente', padre: 'Familia', alumno: 'Estudiante' }[YO.usuario.rol] || '';
    const subt = rolTxt ? `${rolTxt} · ${YO.usuario.nombre}` : YO.usuario.nombre;
    return `<div class="top" style="--col:${esc(c.color || '#0284c7')}"><div class="in"><div class="logo">${c.logo ? `<img src="/api/foto/logo/${c.id}?t=${encodeURIComponent(TOK)}" alt="">` : '🎓'}</div><div class="t"><b>${esc(c.nombre)}</b><small>${esc(subt)}</small></div>${['docente', 'director'].includes(YO.usuario.rol) && m && m.gratis ? `<span class="chip" style="background:#dcfce7;color:#166534">🎁 Gratis hasta el 31 de enero</span>` : ['docente', 'director'].includes(YO.usuario.rol) && m && (m.prueba || m.dias <= 5) ? `<a class="chip" href="#/plan" style="background:#fff">${m.activa ? (m.prueba ? `🎁 Prueba: ${m.dias} día${m.dias === 1 ? '' : 's'}` : `⏳ Vence en ${m.dias} días`) : '⚠️ Membresía vencida'}</a>` : ''}${['docente', 'director'].includes(YO.usuario.rol) ? '<button class="btn sec sm" data-tour title="Aprende a usar ProfeTok">🎓</button>' : ''}<a class="btn sec sm" href="#/cuenta" title="Mi cuenta">👤</a></div></div>
${avisoInst()}${['docente', 'director', 'dueno', 'padre'].includes(YO.usuario.rol) && pushPosible() && Notification.permission === 'default' && !LS.get('pt_push') ? `<div class="aviso-push"><span>${YO.usuario.rol === 'padre' ? '🔔 Activa los avisos para enterarte al instante de las notas y logros de tu hijo(a).' : YO.usuario.rol === 'dueno' ? '🔔 Activa los avisos para enterarte al instante de cada pago por Yape o Plin.' : '🔔 Activa los avisos: te recordamos tareas pendientes, alumnos en riesgo y novedades.'}</span><button class="btn sm" data-apush>Activar</button><button class="btn sec sm" data-npush>Ahora no</button></div>` : ''}${['docente', 'director'].includes(YO.usuario.rol) && m && m.activa && !m.gratis && !YO.auto && ((!m.prueba && m.dias <= 10) || (m.prueba && m.dias <= 3)) && !location.hash.startsWith('#/plan') ? `<div class="aviso-renovar"><span>⏳ ${m.prueba ? 'Tu prueba termina' : 'Tu plan vence'} en <b>${m.dias} día${m.dias === 1 ? '' : 's'}</b>.${m.dias >= 7 ? ` 🎁 Renueva hoy y gana <b>${YO.bonoPronto} días gratis</b>.` : ' Renueva para no pausar tu registro.'}</span><a class="btn amar sm" href="#/plan?renovar=1">🔄 Renovar en 1 clic</a></div>` : ''}<nav class="menu"><div class="in">${menu.map(([h, t]) => `<a href="${h}" class="${actual === h ? 'on' : ''}">${t}</a>`).join('')}</div></nav><main id="main"><div class="vacio">Cargando…</div></main>`;
  }
  const menuStaff = () => [['#/inicio', '🏠 Inicio'], ['#/porteria', '🚪 Portería QR'], ...(['docente', 'director', 'secretaria'].includes(YO.usuario.rol) ? [['#/carnets', '🪪 Carnets']] : []), ...(esInst() && ['director', 'secretaria'].includes(YO.usuario.rol) ? [['#/matricula', '📚 Matrícula']] : []), ...(YO.usuario.rol === 'director' ? [['#/equipo', '📋 Mi equipo']] : []), ['#/recados', '📌 Recados' + (YO.recadosPend ? ` (${YO.recadosPend})` : '')], ...(['docente', 'director', 'secretaria'].includes(YO.usuario.rol) ? [['#/familias', '👨‍👩‍👧 Familias' + (YO.msjPend ? ` (${YO.msjPend})` : '')]] : []), ...(['director', 'secretaria'].includes(YO.usuario.rol) ? [['#/pagos', '💰 Pagos']] : []), ...(['director', 'secretaria'].includes(YO.usuario.rol) ? [['#/vacacional', '🏖️ Vacacional']] : []), ...(['docente', 'director'].includes(YO.usuario.rol) ? [['#/centro', '🧭 Centro de Herramientas']] : []), ['#/asistente', '🤖 Mi asistente'], ['#/tic', '🧰 Herramientas TIC'], ...(['docente', 'director'].includes(YO.usuario.rol) ? [['#/conectar-ia', '🔌 Conecta tus IA']] : []), ...(YO.aulas || []).filter(a => !a.vacacional || YO.vacacional?.activo).map(a => [`#/aula/${a.id}/alumnos`, (a.vacacional ? '🏖️ ' : '🏫 ') + a.nombre]), ...(YO.editaColegio ? [['#/colegio', '🏛️ ' + (YO.colegio?.tipo === 'instituto' ? 'Instituto' : 'Colegio')]] : []), ...(YO.usuario.rol !== 'secretaria' ? [['#/plan', '💳 Plan']] : []), ...(YO.soporte ? [['#/ayuda', '💬 Ayuda']] : [])];

  // ================= Router =================
  async function render() {
    const inv = new URLSearchParams(location.search).get('t'); if (location.pathname.startsWith('/invitacion') && inv) return invitacion(inv);
    if ((location.hash || '').startsWith('#/clave')) return nuevaClave();
    if (!TOK) return landing();
    try { YO = await api('yo'); } catch (e) { return; }
    OFF.sincronizar(); // 📴 vacía lo que haya quedado pendiente sin conexión
    const h = location.hash || '#/inicio', p = h.slice(2).split('?')[0].split('/'), rol = YO.usuario.rol;
    opinionFab(rol);
    if (YO.bienvenida && !_bienvDone) { _bienvDone = true; YO.bienvenida = 0; api('bienvenida-vista', {}).catch(() => {}); setTimeout(() => bienvenida(rol), 600); }
    if (rol === 'dueno') return dueno();
    if (p[0] === 'cuenta') return cuenta();
    if (p[0] === 'ayuda') return ayuda();
    if ((rol === 'padre' || rol === 'alumno') && YO.usuario.terminos === 0) return gateTerminos();
    if (rol === 'padre' || rol === 'alumno') { if (p[0] === 'novedades') return novedades(); if (p[0] === 'asistencia') return asistenciaFam(+p[1] || 0, p[2]); if (p[0] === 'refuerzo') { app.innerHTML = marco(menuFamilia(), '#/refuerzo'); if (window.REFUERZO) window.REFUERZO.montar($('#main'), { api, YO, TOK, esc, toast }); else $('#main').innerHTML = '<div class="card vacio">Cargando el Aula de Refuerzo…</div>'; return; } if (p[0] === 'juegos') { app.innerHTML = marco(menuFamilia(), '#/juegos'); if (window.JUEGOS) window.JUEGOS.montar($('#main'), { api, YO, TOK, esc, toast }); else $('#main').innerHTML = '<div class="card vacio">Cargando los juegos…</div>'; return; } if (p[0] === 'alumno' && p[1]) return ficha(+p[1]); if (p[0] === 'libreta' && p[1]) return libreta(+p[1]); return casa(); }
    if (p[0] === 'aula' && p[1]) return aula(+p[1], p[2] || 'alumnos');
    if (p[0] === 'alumno' && p[1]) return ficha(+p[1]);
    if (p[0] === 'expediente' && p[1]) return expedienteV(+p[1]);
    if (p[0] === 'libreta' && p[1]) return libreta(+p[1]);
    if (p[0] === 'asistente') return asistenteV();
    if (p[0] === 'tic') { app.innerHTML = marco(menuStaff(), '#/tic'); if (window.TIC) window.TIC.montar($('#main'), { api, YO, TOK, esc, toast }); else $('#main').innerHTML = '<div class="card vacio">Cargando herramientas…</div>'; return; }
    if (p[0] === 'centro' && ['docente', 'director'].includes(rol)) { app.innerHTML = marco(menuStaff(), '#/centro'); if (window.CENTRO) window.CENTRO.montar($('#main'), { api, YO, TOK, esc, toast }); else $('#main').innerHTML = '<div class="card vacio">Cargando el Centro…</div>'; return; }
    if (p[0] === 'colegio') return YO.editaColegio ? colegio() : (location.hash = '#/inicio');
    if (p[0] === 'equipo' && rol === 'director') return equipoV();
    if (p[0] === 'recados' && !['padre', 'alumno', 'dueno'].includes(rol)) return recadosV();
    if (p[0] === 'familias' && !['padre', 'alumno', 'dueno'].includes(rol)) return familiasV();
    if (p[0] === 'matricula' && ['director', 'secretaria', 'dueno'].includes(rol)) return matriculaV();
    if (p[0] === 'pagos' && ['director', 'secretaria', 'dueno'].includes(rol)) return pagosV();
    if (p[0] === 'vacacional' && ['director', 'secretaria', 'dueno'].includes(rol)) return vacacionalV();
    if (p[0] === 'porteria') return porteriaV();
    if (p[0] === 'carnets') return carnetsPanel();
    if (p[0] === 'conectar-ia' && !['padre', 'alumno', 'dueno'].includes(rol)) return conectarIA();
    if (p[0] === 'fotochecks-personal') return fotochecksPersonal();
    if (p[0] === 'fotochecks' && p[1]) return fotochecks(+p[1]);
    if (p[0] === 'plan') return plan();
    return inicio();
  }
  window.addEventListener('hashchange', render);
  document.addEventListener('play', e => { if (e.target.tagName === 'VIDEO') document.querySelectorAll('video').forEach(v => { if (v !== e.target) v.pause(); }); }, true); // un video a la vez
  document.addEventListener('click', async e => { const a = e.target.closest('[data-apush]'), n = e.target.closest('[data-npush]'); if (n) { LS.set('pt_push', 'no'); n.closest('.aviso-push').remove(); } if (a) { try { await activarPush(); a.closest('.aviso-push').remove(); toast('🔔 ¡Avisos activados!'); } catch (er) { toast('⚠️ ' + er.message); } }
    if (e.target.closest('[data-tour]')) { recorridoGlobal(); } });

  // 🔌 Conecta tus IA: el docente pega sus claves gratis; semáforos de capacidad; ProfeTok enruta cada tarea al proveedor correcto.
  async function conectarIA() {
    app.innerHTML = marco(menuStaff(), '#/conectar-ia'); const M = $('#main'); M.innerHTML = '<div class="card vacio">Cargando…</div>';
    let R; try { R = await api('ia/claves'); } catch (e) { M.innerHTML = `<div class="card">⚠️ ${esc(e.message)}</div>`; return; }
    const ICO = { texto: '📝', vision: '👁️', imagenes: '🎨', voz: '🎙️' };
    const chip = (on, txt) => `<span style="display:inline-block;padding:4px 10px;border-radius:999px;font-size:.85rem;font-weight:700;${on ? 'background:#dcfce7;color:#166534' : 'background:#f1f5f9;color:#94a3b8'}">${txt}</span>`;
    const pintar = () => {
      const cap = R.cap, falt = cap.faltan || [];
      M.innerHTML = `<div class="card">
        <div class="fila" style="align-items:flex-start"><img src="/libretin.svg" alt="" style="width:56px"><div style="flex:1"><h3 style="margin:0">🔌 Conecta tus IA (gratis)</h3><p class="small muted" style="margin:4px 0 0">Pega tus claves gratis y ProfeTok las usa para ti: tienes tu propio cupo y casi nunca te quedas sin IA. Se guardan cifradas; nadie más las ve. El dictado por voz básico funciona sin clave.</p></div></div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px">${Object.keys(ICO).map(k => chip(cap[k], `${cap[k] ? '✅' : '➖'} ${ICO[k]} ${esc(R.nomCap[k])}`)).join('')}</div>
        ${falt.length ? `<p class="small" style="margin:10px 0 0">Te falta: <b>${falt.map(f => esc(R.nomCap[f])).join(', ')}</b>. ${falt.includes('imagenes') ? 'Para <b>imágenes</b> agrega Gemini o Cloudflare. ' : ''}${falt.includes('voz') ? 'Para el <b>dictado que oye mejor</b> agrega Groq. ' : ''}${falt.includes('vision') ? 'Para <b>corregir con foto</b> agrega Gemini. ' : ''}</p>` : '<p class="small" style="margin:10px 0 0;color:#166534;font-weight:700">¡Completo! Tienes todas las capacidades cubiertas 🎉</p>'}</div>
      <div class="grid" style="margin-top:12px">${Object.entries(R.prov).map(([p, v]) => { const c = R.conf[p] || {}; return `<div class="card">
        <div class="fila entre"><b>${esc(v.nombre)}</b>${c.puesta ? chip(true, '✅ Conectada') : chip(false, 'Sin conectar')}</div>
        <p class="small muted" style="margin:4px 0 8px">Sirve para: ${v.caps.map(x => ICO[x] + ' ' + esc(R.nomCap[x])).join(' · ')}<br><a href="https://${esc(v.url)}" target="_blank" rel="noopener">🔑 Saca tu clave gratis en ${esc(v.url)} ↗</a></p>
        ${c.puesta ? `<div class="fila" style="gap:6px"><span class="small muted" style="flex:1">Conectada${c.desde ? ' desde ' + fmtF(String(c.desde).slice(0, 10)) : ''}${c.cuenta ? ' · cuenta ' + esc(c.cuenta) : ''}</span><button class="btn sec sm" data-delia="${p}">🗑 Quitar</button></div>`
          : `<div class="fila" style="gap:6px;flex-wrap:wrap">${v.cuenta ? `<input id="cu_${p}" placeholder="Account ID de Cloudflare" autocomplete="off" style="flex:1;min-width:150px">` : ''}<input id="k_${p}" type="password" placeholder="Pega tu clave de ${esc(v.nombre)}" autocomplete="off" style="flex:2;min-width:180px"><button class="btn sm" data-setia="${p}">Conectar</button></div>`}
      </div>`; }).join('')}</div>`;
      M.querySelectorAll('[data-setia]').forEach(b => b.onclick = () => conBoton(b, async () => { const p = b.dataset.setia, key = ($('#k_' + p)?.value || '').trim(), cuenta = ($('#cu_' + p)?.value || '').trim(); if (!key) return toast('Pega tu clave primero'); const r = await api('ia/clave', { proveedor: p, key, cuenta }); R.conf[p] = { puesta: true, desde: new Date().toISOString(), cuenta: cuenta ? '•••' + cuenta.slice(-4) : '' }; R.cap = r.cap; toast('✅ ' + R.prov[p].nombre + ' conectada'); pintar(); }));
      M.querySelectorAll('[data-delia]').forEach(b => b.onclick = () => conBoton(b, async () => { const p = b.dataset.delia; const r = await api('ia/clave-borrar', { proveedor: p }); R.conf[p] = { puesta: false }; R.cap = r.cap; toast('Clave quitada'); pintar(); }));
    };
    pintar();
  }

  // ================= Docente / director =================
  // 🎓 Recorrido guiado por TODA la plataforma (con voz, avanza solo, entra a cada sección)
  function recorridoGlobal() {
    if (!window.LIBRETIN || !window.LIBRETIN.tour) return toast('Un momento, cargando a Libretín…');
    const aula0 = (YO.aulas || [])[0], tab = h => `nav.menu a[href="${h}"]`;
    const pasos = [
      { titulo: '¡Bienvenida a ProfeTok! 👋', texto: 'Hola, profe. Soy Libretín. Te voy a dar un recorrido por toda la plataforma, sección por sección, para que aprendas a usar todo sin complicarte. Tranquila, que avanza solo y yo te explico cada parte. ¿Lista? ¡Vamos!', al: () => { location.hash = '#/inicio'; } },
      { sel: tab('#/inicio'), titulo: '🏠 Inicio', texto: 'Esta es tu pantalla de inicio. Aquí ves de un vistazo lo importante: tus aulas, cuántos alumnos tienes, quiénes están en riesgo y necesitan apoyo, los mensajes de las familias, y a mí, tu asistente, siempre arriba listo para ayudarte.', al: () => { location.hash = '#/inicio'; } },
      { sel: tab('#/porteria'), titulo: '🚪 Portería QR', texto: 'En Portería QR controlas la entrada y la salida con un código. Cada alumno tiene su carnet con QR; lo escaneas en la puerta y queda registrada su asistencia al instante, y las familias se enteran de que su hijo llegó bien al colegio.', al: () => { location.hash = '#/porteria'; } },
      { sel: tab('#/asistente'), titulo: '🤖 Mi asistente', texto: 'Aquí estoy yo, con inteligencia artificial. Tócame el micrófono y háblame como a una colega: pídeme una sesión de aprendizaje, un examen con respuestas, una rúbrica o ideas para motivar, y te lo dejo listo en segundos, según el currículo peruano. Y te respondo con mi voz. Además, aquí mismo puedes conectar tu propia inteligencia artificial gratis de Google en dos toques: usas tu cupo gratis y me pides todo lo que quieras sin gastar nada.', al: () => { location.hash = '#/asistente'; } },
      { sel: tab('#/tic'), titulo: '🧰 Herramientas TIC', texto: 'En Herramientas TIC tienes la Pizarra Mágica, ProfeCrea para diseñar como en Canva, Presentaciones, Música educativa, el Muro Digital y herramientas de aula como la ruleta de nombres. Aquí mismo hay un botón, Aprende a usarlo, que te muestra cada herramienta por dentro.', al: () => { location.hash = '#/tic'; } },
      ...(aula0 ? [{ sel: tab(`#/aula/${aula0.id}/alumnos`), titulo: '🏫 Tu aula', texto: 'Esta es tu aula, y adentro está todo: tomar asistencia en un toque, poner notas por curso, registrar tareas, la bitácora de incidencias y logros, enviar comunicados a las familias y hasta corregir exámenes con una foto. Todo bien ordenado en un solo lugar.', al: () => { location.hash = `#/aula/${aula0.id}/alumnos`; } }] : []),
      { sel: tab('#/colegio'), titulo: '🏛️ Colegio', texto: 'En Colegio pones los datos de tu institución: el nombre, el logo y los colores. Eso aparece en las libretas y documentos que imprimes, para que todo salga con la identidad de tu colegio, bien presentable.', al: () => { location.hash = '#/colegio'; } },
      { sel: tab('#/plan'), titulo: '💳 Plan', texto: 'En Plan ves tu suscripción. Ahora mismo ProfeTok está gratis hasta el 31 de enero de 2027, para que lo disfrutes sin pagar nada. Más adelante, aquí renuevas o cambias de plan cuando tú quieras.', al: () => { location.hash = '#/plan'; } },
      { titulo: '¡Eso es ProfeTok! 🎉', texto: 'Ya conoces toda la plataforma, profe. Tómate tu tiempo, explora con calma, y cuando necesites algo solo tócame y háblame. Estoy para ahorrarte tiempo y para que tus clases sean increíbles. ¡Nos vemos adentro!', al: () => { location.hash = '#/inicio'; } }
    ];
    window.LIBRETIN.tour(pasos, { min: 15000 });
  }
  async function inicio() {
    app.innerHTML = marco(menuStaff(), '#/inicio'); const M = $('#main'), rol = YO.usuario.rol;
    const al = await api('alertas').catch(() => ({ alertas: [] })); if (!M.isConnected) return; const tot = (YO.aulas || []).reduce((a, x) => a + x.alumnos, 0);
    M.innerHTML = `<div id="bandeja"></div><div class="fila entre"><h2>¡Hola, ${esc(YO.usuario.nombre.split(' ')[0])}! 👋</h2><div class="fila"><button class="btn sec" data-recorrido>🎓 Conoce ProfeTok</button><button class="btn" data-nueva>➕ Nueva aula</button></div></div>
${rol === 'docente' ? '<div id="miEsp"></div>' : ''}
<div class="grid g4" style="margin:10px 0 16px"><div class="card kpi"><b>${(YO.aulas || []).length}</b><span>Aulas</span></div><div class="card kpi"><b>${tot}</b><span>Alumnos</span></div><div class="card kpi"><b style="color:var(--bad)">${al.alertas.filter(a => a.nivel === 'alto').length}</b><span>En riesgo alto</span></div><div class="card kpi"><b style="color:#b45309">${al.alertas.filter(a => a.nivel === 'medio').length}</b><span>Requieren atención</span></div></div>
${(YO.aulas || []).length ? `<a class="card fila" href="#/aula/${YO.aulas[0].id}/dictar" style="text-decoration:none;color:inherit;margin-bottom:10px;background:linear-gradient(135deg,#fee2e2,#fef3c7)"><span style="font-size:44px">🎙️</span><div style="flex:1"><b>Dicta y Libretín lo ordena: asistencia, notas, conducta y tareas</b><div class="small muted">Desde casa, en 1 minuto, sin llenar planillas.</div></div><span class="btn sm">Dictar ➤</span></a>` : ''}
<div class="lib-hero"><div class="lib-hero-fig" id="libHero"></div>
<div class="lib-hero-tx"><div class="lib-hero-eyebrow">Tu asistente con IA</div><h2 style="margin:2px 0 3px">Libretín, listo para ayudarte 🎤</h2><p class="muted" style="margin:0 0 10px">Háblale o escríbele: sesiones, exámenes, rúbricas, ideas… y te responde con voz.</p>
<div class="lib-hero-tools"><button class="lib-chip" data-lib="chat">🎙️ Hablar</button><a class="lib-chip" href="#/asistente">✍️ Mi asistente</a><a class="lib-chip" href="#/tic">🪄 Pizarra</a><a class="lib-chip" href="#/tic">🎨 ProfeCrea</a><a class="lib-chip" href="#/tic">📊 Presentaciones</a><a class="lib-chip" href="#/tic">🎵 Música</a></div></div>
<button class="btn" data-lib="chat">🎙️ Hablar con Libretín</button></div>
${['docente', 'director'].includes(rol) ? `<h3 style="margin-top:4px">💳 Planes de ProfeTok ${YO.membresia?.gratis ? '<small class="muted" style="font-weight:400">· gratis hasta el 31 de enero de 2027</small>' : ''}</h3>
${YO.facturacion ? `<div class="card" style="background:linear-gradient(135deg,#ecfeff,#e0f2fe);border:1px solid #a5f3fc;margin:6px 0 10px">📊 <b>Tu cuenta hoy:</b> ${YO.facturacion.alumnos} alumno(s) → <b>S/ ${(+YO.facturacion.mensual).toFixed(2)} al mes</b>${YO.membresia?.gratis ? ' <span class="chip bajo">gratis por ahora</span>' : ''} <small class="muted">· el precio sube solo cuando registras más alumnos</small></div>` : ''}
<div class="grid g2" style="margin:6px 0 16px">
<div class="card plan${rol === 'docente' ? ' dest' : ''}"><h3>Docente</h3><div class="precio">S/ ${YO.planes.docente.precio}<small class="muted" style="font-size:1rem">/mes</small></div><p class="muted small">Incluye <b>${YO.planes.docente.incluidos ?? 25} alumnos</b>; cada alumno adicional +S/ ${(+(YO.planes.docente.porAlumno ?? 1.5)).toFixed(2)} al mes.</p><a class="btn" href="#/plan">💳 Ver / pagar mi plan</a></div>
<div class="card plan${rol === 'director' ? ' dest' : ''}"><h3>Colegio / Instituto</h3><div class="precio">S/ ${(+(YO.planes.colegio.porAlumno ?? 1.5)).toFixed(2)}<small class="muted" style="font-size:1rem">/alumno al mes</small></div><p class="muted small">Pagas solo por los alumnos registrados (instituto S/ ${(+(YO.planes.colegio.porAlumnoInst ?? 1.6)).toFixed(2)}), con un mínimo de S/ ${YO.planes.colegio.min ?? 50} al mes. Docentes y secretaria incluidos.</p><a class="btn" href="#/plan">💳 Ver / pagar mi plan</a></div>
</div>` : ''}
<div class="grid g2"><div><h3>🏫 Mis aulas</h3>${(YO.aulas || []).filter(a => !a.vacacional || YO.vacacional?.activo).length ? `<div class="grid">${(YO.aulas || []).filter(a => !a.vacacional || YO.vacacional?.activo).map(a => `<a class="card" href="#/aula/${a.id}/alumnos" style="text-decoration:none;color:inherit"><div class="fila entre"><div><b>${a.vacacional ? '🏖️ ' : ''}${esc(a.nombre)}</b><br><small class="muted">${esc([a.nivel, a.grado, a.seccion].filter(Boolean).join(' · '))}${['director', 'secretaria'].includes(rol) ? ' · ' + (a.docente ? esc(a.docente) : '⚠️ sin docente') : ''}</small></div><span class="chip">${a.alumnos} alumnos</span></div></a>`).join('')}</div>` : `<div class="card vacio"><img src="/libretin.svg" alt="" style="width:110px"><br>¡Hola! Soy Libretín. Creemos tu primera aula.<br><button class="btn" data-nueva style="margin-top:10px">➕ Crear mi primera aula</button></div>`}</div>
<div><h3>🚦 Alerta temprana</h3>${al.alertas.length ? `<div class="grid">${al.alertas.slice(0, 12).map(a => `<a class="card alerta ${a.nivel}" href="#/alumno/${a.id}" style="text-decoration:none;color:inherit"><div class="fila">${foto(a)}<div style="flex:1;min-width:0"><b>${esc(a.nombres + ' ' + (a.apellidos || ''))}</b><br><small class="muted">${esc(a.aula)} · ${esc(a.motivos.join(' · '))}</small></div><span class="chip ${a.nivel}">${RIESGO[a.nivel]}</span></div></a>`).join('')}</div>` : '<div class="card vacio">🟢 Ningún alumno en riesgo por ahora.</div>'}</div></div>
${rol === 'director' ? `<h3 style="margin-top:18px">👩‍🏫 Docentes <small class="muted" style="font-weight:400">${(YO.docentes || []).length} · incluidos en tu plan</small></h3><div class="card"><div class="lista">${(YO.docentes || []).map(d => `<div><span class="foto">${esc(d.nombre[0])}</span><div style="flex:1;min-width:0"><b>${esc(d.nombre)}</b> ${varChip(d)}<br><small class="muted">${esc(d.email)}${d.carrera ? ' · 🎓 ' + esc(d.carrera) : ''}</small></div><button class="btn sec sm" data-alcance="${d.id}" title="Rol y aulas que atiende">⚙️</button> <button class="btn sec sm" data-quitar="${d.id}" title="Quitar docente">🗑️</button></div>`).join('') || '<div class="muted">Agrega a tus docentes.</div>'}</div><button class="btn sec" data-doc style="margin-top:8px">➕ Agregar docente</button></div>
<h3 style="margin-top:18px">🧑‍💼 Secretaría</h3><div class="card"><div class="lista">${(YO.secretarias || []).map(s => `<div><span class="foto">${esc(s.nombre[0])}</span><div style="flex:1;min-width:0"><b>${esc(s.nombre)}</b><br><small class="muted">${esc(s.email)} · asistencia (QR), matrícula y familias</small></div><button class="btn sec sm" data-quitarsec="${s.id}" title="Quitar secretaria">🗑️</button></div>`).join('') || '<div class="muted">Aún no agregas una secretaria. Ella toma la asistencia (incluida la del QR), matricula alumnos y atiende a las familias. No pone notas.</div>'}</div><button class="btn sec" data-sec style="margin-top:8px">🧑‍💼 Agregar secretaria</button></div>` : ''}`;
    try { const fig = $('#libHero'); if (fig) { if (window.LIBRETIN && window.LIBRETIN.mascota) fig.appendChild(window.LIBRETIN.mascota({ size: 116 })); else fig.innerHTML = '<img src="/libretin.svg" alt="Libretín" style="width:110px">'; } } catch (e) {}
    // 🎓 Curso/especialidad del docente: si no la puso, lo invita a agregarla (las familias la ven en la ficha del alumno).
    function pintarEsp(editando) {
      const z = $('#miEsp'); if (!z) return; const esp = YO.usuario.especialidad || '';
      if (esp && !editando) z.innerHTML = `<div class="card" style="margin:6px 0 2px;padding:9px 13px;background:#f0f9ff;border:1px solid #bae6fd"><span>📘 Enseñas: <b>${esc(esp)}</b> <small class="muted">· las familias lo ven</small></span> <a href="#" data-editesp style="margin-left:6px;font-weight:700">✏️ editar</a></div>`;
      else if (editando || !esp) z.innerHTML = `<div class="card" style="margin:6px 0 2px;padding:11px 13px;background:#fffbeb;border:1px solid #fde68a">${esp ? '' : '<b>🎓 ¿Qué curso o especialidad enseñas?</b><div class="small muted" style="margin:2px 0 8px">Agrégalo para que las familias sepan de qué eres profesor(a). Ej: «Matemática», «Inicial 5 años», «Docente de aula».</div>'}<div class="fila"><input id="espInput" maxlength="60" value="${esc(esp)}" placeholder="Ej: Matemática" style="flex:1;min-width:150px"><button class="btn sm" data-saveesp>Guardar</button>${esp ? '<button class="btn sec sm" data-cancelesp>Cancelar</button>' : ''}</div><div class="fila" style="flex-wrap:wrap;gap:5px;margin-top:7px">${['Matemática', 'Comunicación', 'Ciencia y Tecnología', 'Personal Social', 'Inglés', 'Arte y Cultura', 'Educación Física', 'Religión', 'Inicial', 'Docente de aula'].map(x => `<button type="button" class="btn sec sm" data-espchip="${esc(x)}" style="padding:3px 9px">${x}</button>`).join('')}</div></div>`;
    }
    pintarEsp(false);
    M.onclick = async e => { const lb = e.target.closest('[data-lib]'); if (lb) { if (window.LIBRETIN && window.LIBRETIN.chat) window.LIBRETIN.chat({ api, nombre: YO.usuario.nombre || '' }); return; }
      if (e.target.closest('[data-editesp]')) { e.preventDefault(); pintarEsp(true); return; }
      if (e.target.closest('[data-cancelesp]')) { pintarEsp(false); return; }
      const ec = e.target.closest('[data-espchip]'); if (ec) { const inp = $('#espInput'); if (inp) inp.value = ec.dataset.espchip; return; }
      const se = e.target.closest('[data-saveesp]'); if (se) { await conBoton(se, async () => { const v = ($('#espInput')?.value || '').trim(); const r = await api('mi-especialidad', { especialidad: v }); YO.usuario.especialidad = r.especialidad || ''; toast('✅ Guardado'); pintarEsp(false); }); return; }
      if (e.target.closest('[data-recorrido]')) { recorridoGlobal(); return; } if (e.target.closest('[data-nueva]')) editarAula(); if (e.target.closest('[data-doc]')) nuevoDocente(); if (e.target.closest('[data-sec]')) return nuevoDocente('secretaria');
      const qs = e.target.closest('[data-quitarsec]'); if (qs) { const s = (YO.secretarias || []).find(x => x.id === +qs.dataset.quitarsec); if (!confirm(`¿Quitar a ${s?.nombre || 'esta secretaria'}? Ya no podrá entrar.`)) return; await api('docente', { quitar: +qs.dataset.quitarsec }); toast('Listo'); render(); return; }
      const ca = e.target.closest('[data-alcance]'); if (ca) { const d = (YO.docentes || []).find(x => x.id === +ca.dataset.alcance); if (d) configAlcance(d); return; }
      const qd = e.target.closest('[data-quitar]'); if (qd) { const d = YO.docentes.find(x => x.id === +qd.dataset.quitar); if (!confirm(`¿Quitar a ${d.nombre} del colegio?\n\nYa no podrá entrar. Sus aulas, notas y asistencia quedan guardadas en el colegio y puedes pasarlas a otro docente (✏️ en el aula). Si vuelves a agregar su correo, recupera su acceso.`)) return; await api('docente', { quitar: d.id }); toast('Listo: ' + d.nombre + ' ya no está en el equipo'); render(); } };
    bandeja();
    if (rol === 'director') api('equipo').then(E => { const Z = $('#bandeja'); if (!Z?.isConnected || !E.docentes.length) return; const r = E.resumen, x = document.createElement('a'); x.href = '#/equipo'; x.className = 'card fila'; x.style.cssText = 'text-decoration:none;color:inherit;margin-bottom:12px;background:linear-gradient(135deg,#dbeafe,#ede9fe)';
      x.innerHTML = `<span style="font-size:40px">📋</span><div style="flex:1"><b>Mi equipo hoy</b><div class="small muted">${E.habil ? `Asistencia registrada en ${r.aulasHoy} de ${r.aulasTotal} aulas` : 'Fin de semana: descansa 😊'} · 🟢 ${r.verde} · 🟡 ${r.amarillo} · 🔴 ${r.rojo}</div></div><span class="btn sm">Ver ➤</span>`; Z.after(x); }).catch(() => {});
  }
  // 📋 Mi equipo (director): cómo va cada docente y cada aula
  async function equipoV() {
    app.innerHTML = marco(menuStaff(), '#/equipo'); const M = $('#main'); M.innerHTML = '<div class="card vacio">Cargando…</div>';
    let E; try { E = await api('equipo'); } catch (e) { M.innerHTML = `<div class="card vacio">${esc(e.message)}</div>`; return; } if (!M.isConnected) return;
    const r = E.resumen, COL = { verde: '#16a34a', amarillo: '#d97706', rojo: '#dc2626' }, ICO = { verde: '🟢 Al día', amarillo: '🟡 Revisar', rojo: '🔴 Necesita apoyo' };
    const hace = t => { if (!t) return 'nunca'; const d = Math.floor((Date.now() - new Date(t)) / 864e5); return d <= 0 ? 'hoy' : d === 1 ? 'ayer' : `hace ${d} días`; };
    const barra = (v, malo, bueno) => v == null ? '<span class="muted">–</span>' : `<div style="display:flex;align-items:center;gap:6px"><div style="flex:1;min-width:40px;height:8px;background:#e2e8f0;border-radius:9px"><div style="width:${v}%;height:100%;border-radius:9px;background:${v < malo ? '#dc2626' : v < bueno ? '#d97706' : '#16a34a'}"></div></div><b style="font-size:.85rem">${v}%</b></div>`;
    const orden = { rojo: 0, amarillo: 1, verde: 2 }, docs = [...E.docentes].sort((a, b) => orden[a.nivel] - orden[b.nivel]);
    M.innerHTML = `<div class="fila entre"><div><h2 style="margin:0">📋 Mi equipo</h2><small class="muted">${new Date(E.hoy + 'T12:00:00').toLocaleDateString('es-PE', { weekday: 'long', day: 'numeric', month: 'long' })}</small></div><button class="btn sec sm" data-doc>➕ Agregar docente</button> <button class="btn sec sm" data-sec>🧑‍💼 Agregar secretaria</button></div>
<div class="grid g4" style="margin:12px 0"><div class="card kpi"><b>${E.habil ? `${r.aulasHoy}/${r.aulasTotal}` : '😊'}</b><span>${E.habil ? 'Aulas con asistencia hoy' : 'Fin de semana'}</span></div><div class="card kpi"><b>${r.asistencia ?? '–'}${r.asistencia != null ? '%' : ''}</b><span>Asistencia (30 días)</span></div><div class="card kpi"><b style="color:var(--bad)">${r.alto}</b><span>Alumnos en riesgo alto</span></div><div class="card kpi"><b>${r.familias}%</b><span>Familias conectadas</span></div></div>
<h3>👩‍🏫 Docentes <small class="muted" style="font-weight:400">🟢 ${r.verde} · 🟡 ${r.amarillo} · 🔴 ${r.rojo}</small></h3>
${docs.length ? `<div class="grid g2">${docs.map(d => `<div class="card" style="border-left:6px solid ${COL[d.nivel]}"><div class="fila entre" style="align-items:flex-start"><div style="min-width:0"><b>${esc(d.nombre)}</b>${d.rol === 'director' ? ' <small class="muted">(tú)</small>' : ''}<br><small class="muted">${esc(d.aulas.join(' · ') || 'Sin aulas')} · ${d.alumnos} alumnos</small>${d.email ? `<br><small class="muted" style="word-break:break-all">👤 ${esc(d.email)}</small>` : ''}</div><span class="chip" style="background:${COL[d.nivel]}1a;color:${COL[d.nivel]};white-space:nowrap">${ICO[d.nivel]}</span></div>
<div style="display:grid;grid-template-columns:1fr 1fr;gap:6px 12px;margin:10px 0;font-size:.88rem">
<div>📅 Asistencia: <b>${!E.habil ? '–' : !d.alumnos ? '–' : d.faltanHoy.length ? (E.hora >= 11 ? '<span style="color:#d97706">falta hoy</span>' : '<span class="muted">pendiente</span>') : '<span style="color:#16a34a">✔ hoy</span>'}</b></div><div>📊 Últimas notas: <b>${d.ultNota ? fmtF(d.ultNota) : '–'}</b></div>
<div>📬 Sin responder: <b style="color:${d.pendientes ? '#dc2626' : 'inherit'}">${d.pendientes}</b></div><div>👨‍👩‍👧 Familias: <b>${d.familias}%</b></div>
<div style="grid-column:1/-1" class="muted small">Último ingreso: ${hace(d.ultimo)}${d.faltanHoy.length && E.habil ? ` · Falta hoy: ${esc(d.faltanHoy.join(', '))}` : ''}</div></div>
${d.motivos.length ? `<div class="small" style="background:#f8fafc;border-radius:10px;padding:8px 10px">${d.motivos.map(m => '• ' + esc(m)).join('<br>')}</div>` : '<div class="small" style="color:#16a34a">✨ Todo al día. ¡Un buen momento para felicitarle!</div>'}
${d.rol === 'docente' && d.nivel !== 'verde' ? `<div class="fila" style="margin-top:10px;gap:6px;flex-wrap:wrap">${d.recordado ? '<span class="small muted">✔️ Ya le recordaste hoy</span>' : `${d.faltanHoy.length && E.habil ? `<button class="btn sec sm" data-rec="${d.id}" data-t="asistencia">🔔 Recordar asistencia</button>` : ''}${!d.ultNota || d.motivos.some(m => /notas/.test(m)) ? `<button class="btn sec sm" data-rec="${d.id}" data-t="notas">🔔 Recordar notas</button>` : ''}${d.pendientes ? `<button class="btn sec sm" data-rec="${d.id}" data-t="mensajes">🔔 Recordar mensajes</button>` : ''}`}</div>` : ''}${d.rol === 'docente' ? `<div class="fila" style="margin-top:8px"><button class="btn sec sm" data-clavestaff="${d.id}" data-nom="${esc(d.nombre)}">🔑 Nueva contraseña</button></div>` : ''}</div>`).join('')}</div>` : '<div class="card vacio">Agrega a tus docentes para ver cómo va cada uno.</div>'}
<h3 style="margin-top:18px">🧑‍💼 Secretaría</h3>
${(YO.secretarias || []).length ? `<div class="grid g2">${YO.secretarias.map(s => `<div class="card fila entre"><div style="min-width:0"><b>${esc(s.nombre)}</b><br><small class="muted" style="word-break:break-all">👤 ${esc(s.email)} · toma asistencia (QR) y matrícula</small></div><div class="fila" style="gap:6px"><button class="btn sec sm" data-clavestaff="${s.id}" data-nom="${esc(s.nombre)}">🔑 Nueva contraseña</button><button class="btn sec sm" data-quitarsec="${s.id}">Quitar</button></div></div>`).join('')}</div>` : '<div class="card vacio">Agrega una secretaria para que tome la asistencia (incluida la del QR) y matricule alumnos. No pone notas.</div>'}
<h3 style="margin-top:18px">🏫 Comparar aulas</h3>
${E.aulas.length ? `<div class="card" style="padding:0"><div style="overflow-x:auto"><table class="tabla"><tr><th>Aula</th><th>Asistencia<br><small>30 días</small></th><th>Promedio</th><th>En riesgo</th><th>Fam.</th></tr>${E.aulas.map(a => `<tr style="cursor:pointer" data-aula="${a.id}"><td><b>${esc(a.nombre)}</b><br><small class="muted">${esc((E.docentes.find(d => d.id === a.docente_id)?.nombre || '').split(' ')[0])}</small></td><td style="min-width:96px">${barra(a.asistencia, 85, 93)}</td><td><b style="color:${a.promNum == null ? 'inherit' : (a.escala === 'vigesimal' ? a.promNum * 5 < 11 : a.promNum < 1.75) ? '#dc2626' : (a.escala === 'vigesimal' ? a.promNum * 5 < 14 : a.promNum < 2.5) ? '#d97706' : '#16a34a'}">${esc(a.promedio)}</b></td><td><span style="white-space:nowrap">${a.alto ? `<span class="chip alto">${a.alto}</span>` : ''}${a.medio ? ` <span class="chip medio">${a.medio}</span>` : ''}</span>${!a.alto && !a.medio ? '<span class="muted">0</span>' : ''}</td><td><b style="color:${a.familias < 40 ? '#dc2626' : a.familias < 70 ? '#d97706' : '#16a34a'}">${a.familias}%</b></td></tr>`).join('')}</table></div></div>` : '<div class="card vacio">Aún no hay aulas.</div>'}
<p class="small muted" style="margin-top:10px">💡 Los recordatorios llegan al celular del docente con un mensaje amable de la dirección (uno por día). El semáforo mira la asistencia, las notas y los mensajes de familias.</p>`;
    M.onclick = async e => { const t = e.target.closest('[data-rec]'), au = e.target.closest('[data-aula]');
      const ck = e.target.closest('[data-clavestaff]');
      if (ck) { await conBoton(ck, async () => { const r = await api('clave-enlace', { usuario_id: +ck.dataset.clavestaff }); modalClave(r, { usuario_id: +ck.dataset.clavestaff }); }); return; }
      if (e.target.closest('[data-doc]')) return nuevoDocente();
      if (e.target.closest('[data-sec]')) return nuevoDocente('secretaria');
      const qs = e.target.closest('[data-quitarsec]'); if (qs) { const s = (YO.secretarias || []).find(x => x.id === +qs.dataset.quitarsec); if (!confirm(`¿Quitar a ${s?.nombre || 'esta secretaria'}? Ya no podrá entrar.`)) return; await api('docente', { quitar: +qs.dataset.quitarsec }); toast('Listo'); render(); return; }
      if (au) { location.hash = `#/aula/${au.dataset.aula}/alumnos`; return; }
      if (t) await conBoton(t, async () => { const r = await api('equipo-recordar', { docente_id: +t.dataset.rec, tipo: t.dataset.t }); const d = E.docentes.find(x => x.id === +t.dataset.rec);
        if (r.enviado) toast(`🔔 Listo: le llegó el recordatorio a ${r.nombre.split(' ')[0]}`); else { toast(`📧 ${r.nombre.split(' ')[0]} aún no activa las notificaciones: te abro un correo para enviárselo`); location.href = `mailto:${encodeURIComponent(d.email)}?subject=${encodeURIComponent('Un recordatorio de la dirección')}&body=${encodeURIComponent(`Hola ${r.nombre.split(' ')[0]}, cuando puedas, ${t.dataset.t === 'notas' ? 'registra las últimas notas en ProfeTok para que las familias las vean' : t.dataset.t === 'mensajes' ? 'revisa los mensajes de las familias en ProfeTok' : 'registra la asistencia de hoy en ProfeTok'}. ¡Gracias por tu trabajo! 💙`)}`; }
        equipoV(); }); };
  }
  // 📌 Recados del equipo: mensajería interna del staff (tablón + dirigido + conversación)
  const horaCorta = t => { if (!t) return ''; const d = new Date(/Z|T/.test(t) ? t : t.replace(' ', 'T') + 'Z'); const hoyS = new Date().toDateString(); return d.toDateString() === hoyS ? d.toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit' }) : d.toLocaleDateString('es-PE', { day: 'numeric', month: 'short' }); };
  async function recadosV() {
    app.innerHTML = marco(menuStaff(), '#/recados'); const M = $('#main'); M.innerHTML = '<div class="card vacio">Cargando…</div>';
    let R; try { R = await api('recados'); } catch (e) { M.innerHTML = `<div class="card vacio">${esc(e.message)}</div>`; return; } if (!M.isConnected) return;
    YO.recadosPend = R.pendientes;
    M.innerHTML = `<div class="fila entre"><div><h2 style="margin:0">📌 Recados del equipo</h2><small class="muted">Mensajes internos entre dirección, docentes y secretaría. 🔒 Privados del ${esInst() ? 'instituto' : 'colegio'}.</small></div><button class="btn sm" id="recNuevo">➕ Nuevo recado</button></div>
<div style="margin-top:12px">${R.hilos.length ? R.hilos.map(h => `<div class="card fila entre" data-hilo="${h.id}" style="cursor:pointer;align-items:flex-start;${h.noLeidos ? 'border-left:4px solid #0284c7' : ''}"><div style="min-width:0;flex:1"><div class="fila" style="gap:6px;flex-wrap:wrap"><b>${h.esEquipo ? '📣 Todo el equipo' : esc(h.titulo)}</b>${h.hecho ? '<span class="chip" style="background:#dcfce7;color:#16a34a">✅ Hecho</span>' : ''}${h.noLeidos ? `<span class="chip" style="background:#0284c7;color:#fff">${h.noLeidos} nuevo${h.noLeidos > 1 ? 's' : ''}</span>` : ''}</div><div class="small muted" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%">${esc(h.ultimo)}</div></div><small class="muted" style="white-space:nowrap;margin-left:8px">${horaCorta(h.cuando)}</small></div>`).join('') : `<div class="card vacio">Aún no hay recados. Toca «➕ Nuevo recado» para escribirle a un compañero o a todo el equipo.</div>`}</div>`;
    $('#recNuevo').onclick = () => nuevoRecado(R.equipo, () => recadosV());
    M.onclick = e => { const h = e.target.closest('[data-hilo]'); if (h) abrirHilo(+h.dataset.hilo); };
  }
  function nuevoRecado(equipo, recargar, paraFijo) {
    const d = modal(`<h2>📌 Nuevo recado</h2><form>
<label>¿Para quién?</label><select name="para_id" ${paraFijo ? 'disabled' : ''}>${paraFijo ? `<option value="${paraFijo.id}" selected>${esc(paraFijo.nombre)}</option>` : `<option value="equipo">📣 Todo el equipo</option>${(equipo || []).map(p => `<option value="${p.id}">${esc(p.nombre)} · ${p.rol === 'director' ? 'dirección' : p.rol === 'secretaria' ? 'secretaría' : 'docente'}</option>`).join('')}`}</select>
<label style="margin-top:8px">Mensaje</label><textarea name="texto" rows="4" required maxlength="2000" placeholder="Ej.: Profe, mañana reunión de coordinación 7 p. m. ¿Puede traer las notas del módulo 2?"></textarea>
<div class="fila" style="margin-top:12px"><button class="btn">📨 Enviar</button><button class="btn sec" type="button" data-cerrar>Cancelar</button></div>
<p class="small muted">Le llega un aviso al celular. ${paraFijo ? '' : 'Si eliges «Todo el equipo», lo verán todos.'}</p></form>`);
    d.querySelector('form').onsubmit = async e => { e.preventDefault(); const f = e.target;
      await conBoton(f.querySelector('button'), async () => { const r = await api('recado', { para_id: paraFijo ? paraFijo.id : f.para_id.value, texto: f.texto.value }); d.remove(); toast('📨 Recado enviado'); recargar ? recargar() : abrirHilo(r.hilo); }); };
  }
  async function abrirHilo(hiloId) {
    const d = modal('<div class="vacio">Cargando…</div>');
    const pintar = async () => {
      let R; try { R = await api('recados'); } catch (e) { d.innerHTML = `<div class="vacio">${esc(e.message)}</div><button class="btn sec" data-cerrar>Cerrar</button>`; return; }
      const h = R.hilos.find(x => x.id === hiloId); if (!h) { d.remove(); recadosV(); return; }
      api('recado-visto', { hilo: hiloId }).then(() => { YO.recadosPend = Math.max(0, (YO.recadosPend || 0) - h.noLeidos); }).catch(() => {});
      const puedeHecho = h.dirigido;
      d.innerHTML = `<div class="fila entre"><div><h2 style="margin:0">${h.esEquipo ? '📣 Todo el equipo' : esc(h.titulo)}</h2>${h.hecho ? `<small style="color:#16a34a">✅ Hecho por ${esc(h.hecho_por)}</small>` : ''}</div><button class="btn sec sm" type="button" data-cerrar>Cerrar</button></div>
<div id="hiloMsgs" style="display:flex;flex-direction:column;gap:8px;margin:12px 0;max-height:52vh;overflow:auto">${h.mensajes.map(m => `<div style="align-self:${m.mio ? 'flex-end' : 'flex-start'};max-width:85%"><div class="card" style="box-shadow:none;background:${m.mio ? '#dbeafe' : '#f1f5f9'};padding:8px 12px">${h.esEquipo && !m.mio ? `<div class="small" style="font-weight:700">${esc(m.de)}</div>` : ''}<div>${esc(m.texto)}</div><div class="small muted" style="text-align:right">${horaCorta(m.creado)}${m.mio ? ` · <a href="#" data-del="${m.id}" style="color:#dc2626">borrar</a>` : ''}</div></div></div>`).join('')}</div>
<form id="repF" class="fila" style="gap:6px"><input name="texto" placeholder="Escribe una respuesta…" autocomplete="off" required maxlength="2000" style="flex:1"><button class="btn sm">Enviar</button></form>
${puedeHecho ? `<button class="btn ${h.hecho ? 'sec' : 'verde'} sm" id="hechoBtn" style="margin-top:8px;width:100%">${h.hecho ? '↩️ Reabrir encargo' : '✅ Marcar como hecho'}</button>` : ''}`;
      const msgs = d.querySelector('#hiloMsgs'); msgs.scrollTop = msgs.scrollHeight;
      d.querySelector('#repF').onsubmit = async ev => { ev.preventDefault(); const inp = ev.target.texto; const t = inp.value.trim(); if (!t) return;
        await conBoton(ev.target.querySelector('button'), async () => { await api('recado', { hilo: hiloId, texto: t }); inp.value = ''; pintar(); }); };
      const hb = d.querySelector('#hechoBtn'); if (hb) hb.onclick = async () => { await conBoton(hb, async () => { await api('recado-hecho', { hilo: hiloId, hecho: !h.hecho }); pintar(); }); };
      msgs.onclick = async ev => { const del = ev.target.closest('[data-del]'); if (del) { ev.preventDefault(); if (!confirm('¿Borrar este mensaje?')) return; await api('recado-borrar', { id: +del.dataset.del }); pintar(); } };
    };
    d.addEventListener('click', e => { if (e.target.closest('[data-cerrar]')) { d.remove(); recadosV(); } });
    pintar();
  }
  // 📬 bandeja del docente: justificaciones y mensajes de las familias
  async function bandeja() {
    const Z = $('#bandeja'); if (!Z) return; const R = await api('bandeja').catch(() => null);
    if (R) { YO.msjPend = R.pendientes || 0; refrescarBadgeFam(); } // mantiene «Familias (N)» al día en vivo
    if (!R || !Z.isConnected || (!R.justificaciones.length && !R.mensajes.length)) return;
    // Agrupar los mensajes por familia (padre + alumno): una sola línea con el último mensaje; al tocarla se abre todo su historial.
    const mapa = new Map();
    for (const m of R.mensajes) { const k = m.padre_id + '|' + m.alumno_id; if (!mapa.has(k)) mapa.set(k, []); mapa.get(k).push(m); }
    const grupos = [...mapa.values()].map(ms => ms.slice().sort((a, b) => a.id - b.id));
    grupos.sort((A, B) => B[B.length - 1].id - A[A.length - 1].id); // la familia con el mensaje más reciente, arriba
    const icoM = m => m.tipo === 'reunion' ? '📅' : m.tipo === 'secretaria' ? '💼' : '💬';
    // Línea compacta por familia (dentro de su columna de aula). Al tocarla se abre la conversación completa en un modal grande, para leer y responder con espacio aunque el docente lleve muchas aulas.
    const grupoLinea = (g, i) => { const ult = g[g.length - 1], pend = g.some(m => !m.respuesta && !m.leido_docente), bg = i % 2 ? '#eafaf1' : '#ffffff', key = ult.padre_id + '|' + ult.alumno_id;
      return `<div class="fam-linea${pend ? ' fam-parpadea' : ''}" data-fam="${key}" style="cursor:pointer;background:${bg};border:1px solid #e2e8f0;border-radius:12px;margin:8px 0;padding:10px 12px;display:flex;gap:8px;align-items:flex-start"><span style="font-size:18px">${icoM(ult)}</span><div style="flex:1;min-width:0"><b>${esc(ult.padre)}</b> <small class="muted">(familia de ${esc(ult.nombres)} ${esc(ult.apellidos || '')})</small>${g.length > 1 ? ` <span class="chip">${g.length} mensajes</span>` : ''}${pend ? ' <span class="chip alto">● sin leer</span>' : ''}<div class="small" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%">«${esc(ult.texto)}»</div></div><small class="muted" style="white-space:nowrap">${fmtF(ult.creado.slice(0, 10))}</small></div>`;
    };
    // Conversación completa de una familia en un modal (caja grande): el historial se desplaza en su propia cajita y la caja de respuesta queda SIEMPRE visible (sin scroll para buscarla). Al abrir baja directo al último mensaje y hay una flechita ↓ para volver a bajar.
    const abrirConversacion = key => { const g = (mapa.get(key) || []).slice().sort((a, b) => a.id - b.id); if (!g.length) return;
      const ult = g[g.length - 1], pend = g.some(m => !m.respuesta && !m.leido_docente), noResp = g.filter(m => !m.respuesta).pop(), wa = ult.telefono ? `https://wa.me/51${String(ult.telefono).replace(/\D/g, '').slice(-9)}` : '';
      const d = modal(`<h3 style="margin:0 0 2px">💬 ${esc(ult.padre)}</h3><div class="small muted">Familia de ${esc(ult.nombres)} ${esc(ult.apellidos || '')}${ult.aula ? ` · 🏫 ${esc(ult.aula)}` : ''}</div>
<div style="position:relative;margin-top:10px"><div id="convoBox" style="max-height:46vh;overflow:auto;border:1px solid #e2e8f0;border-radius:12px;padding:0 12px">${g.map(m => `<div style="border-top:1px solid #0000000f;padding:9px 0"><div class="small muted">${icoM(m)} ${fmtF(m.creado.slice(0, 10))}${m.tipo === 'reunion' ? ' · 📅 pide reunión' : m.tipo === 'secretaria' ? ' · 💼 para secretaría' : ''}</div><div>«${esc(m.texto)}»</div>${m.respuesta ? `<div class="small" style="color:#15803d">↪️ Tú: ${esc(m.respuesta)}</div>` : m.leido_docente ? '<div class="small muted">✓ Leído (sin responder)</div>' : '<div class="small" style="color:#b45309">⏳ Sin responder</div>'}</div>`).join('')}</div><button type="button" data-irultimo title="Ir al último mensaje" style="position:absolute;right:10px;bottom:10px;width:38px;height:38px;border-radius:999px;border:0;background:#0284c7;color:#fff;font-size:18px;cursor:pointer;box-shadow:0 2px 6px #0004">↓</button></div>
<div style="margin-top:12px;border-top:1px solid #e2e8f0;padding-top:10px">${noResp ? `<div class="fila"><input id="convoResp" maxlength="1500" placeholder="Escribe tu respuesta a ${esc(ult.padre)}…" style="flex:1;min-width:160px"><button class="btn" data-enviarconvo="${noResp.id}">Responder</button></div>` : `<div class="small muted">✅ Ya respondiste todos sus mensajes.</div>`}<div class="fila" style="margin-top:8px;flex-wrap:wrap">${pend ? `<button class="btn sec sm" data-leidomod>✓ Marcar como leído</button>` : ''}${wa ? `<a class="btn wa sm" target="_blank" rel="noopener" href="${wa}">💬 WhatsApp</a>` : ''}</div></div>`);
      const card = d.querySelector('.card'); if (card) { card.style.maxWidth = '620px'; card.style.width = '94vw'; }
      const box = d.querySelector('#convoBox'), irUlt = suave => { if (box) box.scrollTo({ top: box.scrollHeight, behavior: suave ? 'smooth' : 'auto' }); };
      irUlt(false); // al abrir, baja directo al último mensaje
      const inp = d.querySelector('#convoResp'); if (inp) { setTimeout(() => inp.focus(), 50); inp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); d.querySelector('[data-enviarconvo]')?.click(); } }); }
      d.addEventListener('click', async e => {
        if (e.target.closest('[data-irultimo]')) { irUlt(true); return; }
        const r = e.target.closest('[data-enviarconvo]'); if (r) { await conBoton(r, async () => { const v = d.querySelector('#convoResp'); await api('mensaje-responder', { id: +r.dataset.enviarconvo, texto: v ? v.value : '' }); toast('✅ Respuesta enviada a la familia'); d.remove(); bandeja(); }); return; }
        const l = e.target.closest('[data-leidomod]'); if (l) { await conBoton(l, async () => { await api('mensaje-leido', { alumno_id: +ult.alumno_id, padre_id: +ult.padre_id }); toast('✓ Marcado como leído'); d.remove(); bandeja(); }); return; }
      });
    };
    // Dividir la bandeja por aula/sección: cada aula es su propia sub-sección con sus familias.
    const porAula = new Map();
    for (const g of grupos) { const a = g[g.length - 1].aula || '— Sin aula —'; if (!porAula.has(a)) porAula.set(a, []); porAula.get(a).push(g); }
    const ultId = gs => Math.max(...gs.map(g => g[g.length - 1].id));
    const aulasOrden = [...porAula.keys()].sort((a, b) => ultId(porAula.get(b)) - ultId(porAula.get(a)));
    Z.innerHTML = `<style>
.fam-parpadea{animation:famBlink 1.1s ease-in-out infinite}
@keyframes famBlink{0%,100%{background:#fff7d6}50%{background:#ffd98a}}
.fam-linea:hover{filter:brightness(.97)}
</style><div class="card bandeja" style="margin-bottom:12px"><h3 style="margin-top:0">📬 Mensajes de las familias ${R.pendientes ? `<span class="chip alto">${R.pendientes} pendiente${R.pendientes > 1 ? 's' : ''}</span>` : ''}</h3>
${R.justificaciones.map(j => `<div class="bj"><div style="flex:1;min-width:200px"><b>📝 ${j.fecha > hoy() ? 'Avisa que faltará' : 'Justificación'} · ${esc(j.nombres)} ${esc(j.apellidos || '')}</b><br><small class="muted">${j.fecha > hoy() ? 'Día' : 'Falta del'} ${fmtF(j.fecha)} · ${esc(j.padre)}</small><div class="small">«${esc(j.motivo)}»</div></div><div class="fila"><button class="btn verde sm" data-just="${j.id}" data-ok="1">✅ Aceptar</button><button class="btn sec sm" data-just="${j.id}" data-ok="0">No</button></div></div>`).join('')}
<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:14px;align-items:start;margin-top:12px">${aulasOrden.map(a => { const gs = porAula.get(a), np = gs.filter(g => g.some(m => !m.respuesta && !m.leido_docente)).length;
  return `<div style="min-width:0"><div style="display:flex;align-items:center;gap:8px;border-bottom:2px solid #e2e8f0;padding:0 2px 5px;margin-bottom:4px"><b style="color:#0369a1">🏫 ${esc(a)}</b><small class="muted">${gs.length} familia${gs.length > 1 ? 's' : ''}</small>${np ? `<span class="chip alto" style="margin-left:auto">${np} sin leer</span>` : `<span class="chip" style="margin-left:auto;background:#dcfce7;color:#15803d">al día</span>`}</div>${gs.map(grupoLinea).join('')}</div>`; }).join('')}</div></div>`;
    Z.onclick = async e => { const j = e.target.closest('[data-just]'); if (j) { await api('justificacion', { id: +j.dataset.just, aprobar: j.dataset.ok === '1' }); toast(j.dataset.ok === '1' ? '✅ Falta justificada' : 'Listo'); bandeja(); return; }
      const f = e.target.closest('[data-fam]'); if (f) abrirConversacion(f.dataset.fam); };
  }
  // 📚 Centro de matrícula (secretaría/director, institutos): alumnos por carrera → turno → docente, todo sincronizado
  async function matriculaV() {
    app.innerHTML = marco(menuStaff(), '#/matricula'); const M = $('#main');
    if (!esInst()) { M.innerHTML = '<div class="card vacio">La matrícula por carrera es para institutos / CETPRO.</div>'; return; }
    const st = { esp: 0, turno: '', q: '' };
    const cap = t => t ? t[0].toUpperCase() + t.slice(1) : '';
    async function pintar() {
      let R; try { R = await api('matricula'); } catch (e) { M.innerHTML = `<div class="card vacio">${esc(e.message)}</div>`; return; } if (!M.isConnected) return;
      const nEsp = id => { const e = R.especialidades.find(x => x.id === id); return e ? e.nombre : '—'; };
      const cont = {}; let sinCarrera = 0;
      for (const a of R.alumnos) a.especialidad_id ? (cont[a.especialidad_id] = (cont[a.especialidad_id] || 0) + 1) : sinCarrera++;
      const q = st.q.trim().toLowerCase();
      const lista = R.alumnos.filter(a => (!st.esp || (st.esp === -1 ? !a.especialidad_id : a.especialidad_id === st.esp)) && (!st.turno || a.turno === st.turno) && (!q || (a.apellidos + ' ' + a.nombres + ' ' + a.codigo).toLowerCase().includes(q)));
      const grupos = {}; for (const a of lista) (grupos[a.turno || ''] = grupos[a.turno || ''] || []).push(a);
      const orden = ['mañana', 'tarde', 'noche', ''];
      const optEsp = sel => R.especialidades.map(e => `<option value="${e.id}" ${sel === e.id ? 'selected' : ''}>${esc(e.nombre)}</option>`).join('');
      const optAula = a => R.aulas.map(x => `<option value="${x.id}" ${x.id === a.aula_id ? 'selected' : ''}>${esc(x.nombre)}${x.docente ? ' · ' + esc(x.docente) : ' · ⚠️ sin docente'}</option>`).join('');
      const optTurno = a => ['', 'mañana', 'tarde', 'noche'].map(t => `<option value="${t}" ${a.turno === t ? 'selected' : ''}>${t ? cap(t) : '— Sin turno —'}</option>`).join('');
      const fila = a => `<div class="card" style="padding:10px;margin:6px 0"><div class="fila entre" style="flex-wrap:wrap;gap:6px"><div style="min-width:0"><b>${esc(a.apellidos + ', ' + a.nombres)}</b>${a.codigo ? ` <small class="muted">N° ${esc(a.codigo)}</small>` : ''}<br><small class="muted">🎓 ${a.especialidad_id ? esc(nEsp(a.especialidad_id)) : '⚠️ sin carrera'} · 👩‍🏫 ${a.docente ? esc(a.docente) : '⚠️ sin docente'}</small></div><a class="btn sec sm" href="#/alumno/${a.id}">Ver ficha</a></div>
<div class="grid g3" style="margin-top:8px;gap:6px"><div><label class="small muted">Carrera</label><select data-car="${a.id}"><option value="">— Sin carrera —</option>${optEsp(a.especialidad_id)}</select></div><div><label class="small muted">Turno</label><select data-tur="${a.id}">${optTurno(a)}</select></div><div><label class="small muted">Docente / grupo</label><select data-mov="${a.id}">${optAula(a)}</select></div></div></div>`;
      M.innerHTML = `<div class="fila entre"><div><h2 style="margin:0">📚 Matrícula por carrera</h2><small class="muted">Asigna a cada alumno su carrera, turno y docente. Se sincroniza al instante con el panel del docente y la familia.</small></div><button class="btn sec sm" data-nuevo>🎓 Nuevo grupo</button></div>
<div class="fila" style="gap:6px;flex-wrap:wrap;margin:12px 0"><select id="mEsp" style="width:auto"><option value="0">Todas las carreras</option>${R.especialidades.map(e => `<option value="${e.id}" ${st.esp === e.id ? 'selected' : ''}>${esc(e.nombre)} (${cont[e.id] || 0})</option>`).join('')}<option value="-1" ${st.esp === -1 ? 'selected' : ''}>⚠️ Sin carrera (${sinCarrera})</option></select>${['', 'mañana', 'tarde', 'noche'].map(t => `<button class="btn ${st.turno === t ? '' : 'sec'} sm" data-tf="${t}">${t ? '🕗 ' + cap(t) : 'Todos los turnos'}</button>`).join('')}<input id="mQ" placeholder="🔎 Buscar alumno" value="${esc(st.q)}" style="flex:1;min-width:140px"></div>
${!R.especialidades.length ? '<div class="card vacio">Aún no hay carreras. Créalas en un aula → pestaña 🎓 Avance → ⚙️ Gestionar (o «🌱 Sembrar ejemplo»).</div>' : ''}
${lista.length ? orden.filter(t => grupos[t]?.length).map(t => `<h3 style="margin:14px 0 4px">${t ? '🕗 ' + cap(t) : '🕗 Sin turno'} <span class="muted small">(${grupos[t].length})</span></h3>${grupos[t].map(fila).join('')}`).join('') : '<div class="card vacio">No hay alumnos con ese filtro.</div>'}`;
      M.querySelector('#mEsp').onchange = e => { st.esp = +e.target.value; pintar(); };
      const qi = M.querySelector('#mQ'); qi.oninput = () => { st.q = qi.value; }; qi.onkeyup = e => { if (e.key === 'Enter') pintar(); }; qi.onchange = () => pintar();
      M.querySelector('[data-nuevo]').onclick = () => editarAula();
      M.onclick = e => { const tf = e.target.closest('[data-tf]'); if (tf) { st.turno = tf.dataset.tf; pintar(); } };
      M.onchange = async e => {
        const car = e.target.closest('[data-car]'); if (car) { car.disabled = true; try { await api('alumno-especialidad', { alumno_id: +car.dataset.car, especialidad_id: car.value ? +car.value : null }); toast('✅ Carrera actualizada'); pintar(); } catch (er) { toast('⚠️ ' + er.message); car.disabled = false; } return; }
        const tur = e.target.closest('[data-tur]'); if (tur) { tur.disabled = true; try { await api('alumno-turno', { alumno_id: +tur.dataset.tur, turno: tur.value }); toast('✅ Turno actualizado'); pintar(); } catch (er) { toast('⚠️ ' + er.message); tur.disabled = false; } return; }
        const mov = e.target.closest('[data-mov]'); if (mov) { mov.disabled = true; try { await api('matricular', { alumno_id: +mov.dataset.mov, aula_id: +mov.value }); toast('✅ Alumno movido a su docente'); pintar(); } catch (er) { toast('⚠️ ' + er.message); mov.disabled = false; } return; }
      };
    }
    pintar();
  }
  // 👨‍👩‍👧 Familias (secretaría): avisar a las familias del instituto y atender su bandeja
  async function familiasV() {
    app.innerHTML = marco(menuStaff(), '#/familias'); const M = $('#main');
    const aulas = YO.aulas || [], centro = (YO.colegio?.tipo === 'instituto') ? 'instituto' : 'colegio';
    M.innerHTML = `<div class="fila entre"><div><h2 style="margin:0">👨‍👩‍👧 Familias</h2><small class="muted">Avisa a las familias y responde sus mensajes. 🔒 Cada familia solo ve a su propio hijo(a).</small></div></div>
<div class="card" style="margin:12px 0"><h3 style="margin-top:0">📣 Avisar a las familias</h3>
<form id="fAviso"><label>¿A quién?</label><select name="aula_id">${['director', 'secretaria'].includes(YO.usuario.rol) ? `<option value="">📣 Todo el ${centro}</option>` : ''}${aulas.map(a => `<option value="${a.id}">🏫 ${esc(a.nombre)}</option>`).join('')}</select>
<label style="margin-top:8px">Título</label><input name="titulo" required maxlength="100" placeholder="Ej.: Matrícula del ciclo vacacional">
<label style="margin-top:8px">Mensaje</label><textarea name="texto" rows="4" required maxlength="3000" placeholder="Escribe el aviso para las familias…"></textarea>
<button class="btn" style="margin-top:12px">📣 Publicar aviso</button></form></div>
<div class="card" style="margin:12px 0"><h3 style="margin-top:0">🔗 Dar enlace a una familia</h3>
<p class="small muted">Crea el enlace para que el papá o la mamá cree su cuenta (cPanel de la familia) y vea <b>solo</b> a su hijo(a). Elige el aula y el alumno, y mándaselo por WhatsApp.</p>
<label>Aula</label><select id="invAula"><option value="">Elige un aula…</option>${aulas.map(a => `<option value="${a.id}">${a.vacacional ? '🏖️ ' : '🏫 '}${esc(a.nombre)}</option>`).join('')}</select>
<div id="invAls" style="margin-top:10px"></div></div>
<div id="bandeja"></div><div id="sinMsj" class="card vacio">📭 Aún no hay mensajes de las familias. Cuando una familia justifique una falta o te escriba, aparecerá aquí.</div>`;
    M.querySelector('#fAviso').onsubmit = async e => { e.preventDefault(); await conBoton(e.target.querySelector('button'), async () => { const f = form(e.target); const r = await api('comunicado', { aula_id: f.aula_id || undefined, titulo: f.titulo, texto: f.texto }); e.target.reset(); toast(`✅ Aviso enviado a ${r.familias || 0} familia${r.familias === 1 ? '' : 's'} (les llega a Novedades 🔔)`); }); };
    const invSel = M.querySelector('#invAula'), invAls = M.querySelector('#invAls');
    invSel.onchange = async () => { const id = invSel.value; if (!id) { invAls.innerHTML = ''; return; } invAls.innerHTML = '<p class="small muted">Cargando alumnos…</p>';
      let D; try { D = await api('aula?id=' + id); } catch (e) { invAls.innerHTML = `<p class="small">${esc(e.message)}</p>`; return; } if (!invSel.isConnected) return;
      invAls.innerHTML = D.alumnos.length ? `<div class="lista">${D.alumnos.map(a => `<div><div style="flex:1;min-width:0"><b>${esc(a.apellidos + ', ' + a.nombres)}</b> <small class="muted">${a.padres ? `👨‍👩‍👧 ${a.padres} familiar(es)` : '⚠️ sin familia'}</small></div><button class="btn sec sm" data-invfam="${a.id}" data-nom="${esc(a.nombres)}">🔗 Dar enlace</button></div>`).join('')}</div>` : '<p class="small muted">Este aula aún no tiene alumnos.</p>'; };
    invAls.onclick = e => { const b = e.target.closest('[data-invfam]'); if (b) invitar({ id: +b.dataset.invfam, nombres: b.dataset.nom }); };
    await bandeja(); const Z = $('#bandeja'), S = $('#sinMsj'); if (S) S.hidden = !!(Z && Z.innerHTML.trim());
  }
  // 💰 Pagos: semáforo de mensualidades por alumno (secretaria / director)
  const PAGO_COL = { verde: '#16a34a', amarillo: '#d97706', rojo: '#dc2626', negro: '#334155' };
  const PAGO_DOT = { verde: '🟢', amarillo: '🟡', rojo: '🔴', negro: '⚫' };
  const PAGO_ORD = { rojo: 0, amarillo: 1, negro: 2, verde: 3 };
  let pagoCache = {};
  async function pagosV(aulaSel = '') {
    app.innerHTML = marco(menuStaff(), '#/pagos'); const M = $('#main'); M.innerHTML = '<div class="card vacio">Cargando…</div>';
    let R; try { R = await api('cobranza' + (aulaSel ? '?aula=' + aulaSel : '')); } catch (e) { M.innerHTML = `<div class="card vacio">${esc(e.message)}</div>`; return; } if (!M.isConnected) return;
    const r = R.resumen, ed = R.puedeEditar; pagoCache = {}; R.alumnos.forEach(a => pagoCache[a.id] = a);
    const chip = (c, txt) => `<span style="display:inline-flex;align-items:center;gap:4px;background:${PAGO_COL[c]}22;color:${PAGO_COL[c]};border-radius:999px;padding:4px 11px;font-weight:700;font-size:.85rem">${txt}</span>`;
    const lista = [...R.alumnos].sort((a, b) => PAGO_ORD[a.color] - PAGO_ORD[b.color] || (a.apellidos || '').localeCompare(b.apellidos || ''));
    M.innerHTML = `<div class="fila entre"><div><h2 style="margin:0">💰 Pagos</h2><small class="muted">Mensualidad de cada alumno. 🟢 al día · 🟡 por vencer · 🔴 debe · ⚫ ya no viene / de viaje.</small></div></div>
<div class="fila" style="flex-wrap:wrap;gap:8px;margin:12px 0">${chip('verde', '🟢 ' + r.verde)}${chip('amarillo', '🟡 ' + r.amarillo)}${chip('rojo', '🔴 ' + r.rojo)}${chip('negro', '⚫ ' + r.negro)}${r.porCobrar ? chip('rojo', 'Por cobrar aprox. S/ ' + Math.round(r.porCobrar)) : ''}</div>
${R.aulas.length ? `<div class="fila" style="margin-bottom:10px;gap:8px"><select id="pAula"><option value="">Todo el ${esInst() ? 'instituto' : 'colegio'}</option>${R.aulas.map(a => `<option value="${a.id}" ${String(aulaSel) === String(a.id) ? 'selected' : ''}>${esc(a.nombre)}</option>`).join('')}</select><input id="pBuscar" placeholder="🔎 Buscar alumno…" style="flex:1;min-width:120px"></div>` : ''}
<div id="pLista">${lista.map(a => filaPago(a, ed)).join('') || '<div class="card vacio">Aún no hay alumnos. Matricúlalos primero.</div>'}</div>
${ed ? '<p class="small muted" style="margin-top:10px">💡 «Registrar pago» adelanta un mes la fecha de vencimiento y el color se actualiza solo. «⚫ Ya no viene» es manual (lo reactivas cuando regrese). Esto también sirve en el ciclo vacacional.</p>' : ''}`;
    const pA = $('#pAula'); if (pA) pA.onchange = () => pagosV(pA.value || '');
    const pB = $('#pBuscar'); if (pB) pB.oninput = () => { const t = pB.value.toLowerCase(); $('#pLista').querySelectorAll('[data-fp]').forEach(el => { el.hidden = !el.dataset.fp.includes(t); }); };
    const L = $('#pLista'); if (L) L.onclick = e => accionPago(e, () => pagosV(aulaSel));
  }
  function filaPago(a, ed) {
    const nom = `${a.nombres} ${a.apellidos || ''}`.trim();
    return `<div class="card" data-fp="${esc(nom.toLowerCase())}" style="border-left:6px solid ${PAGO_COL[a.color]}">
<div style="min-width:0"><b>${PAGO_DOT[a.color]} ${esc(nom)}</b>${a.aula ? ` <small class="muted">· ${esc(a.aula)}</small>` : ''}<br><small class="muted">${esc(a.label)}${a.monto ? ` · S/ ${a.monto} al mes` : ' · sin monto fijado'}</small></div>
${ed ? `<div class="fila" style="margin-top:8px;gap:6px;flex-wrap:wrap"><button class="btn verde sm" data-pagar="${a.id}">✅ Registrar pago</button><button class="btn sec sm" data-cfg="${a.id}">⚙️ Monto</button>${a.color === 'negro' ? `<button class="btn sec sm" data-react="${a.id}">↩️ Reactivar</button>` : `<button class="btn sec sm" data-baja="${a.id}">⚫ Ya no viene</button>`}</div>` : ''}</div>`;
  }
  async function accionPago(e, recargar) {
    const g = s => e.target.closest(s);
    const bp = g('[data-pagar]'); if (bp) return modalPagar(+bp.dataset.pagar, recargar);
    const bc = g('[data-cfg]'); if (bc) return modalConfigPago(+bc.dataset.cfg, recargar);
    const bb = g('[data-baja]'); if (bb) return modalBajaPago(+bb.dataset.baja, recargar);
    const br = g('[data-react]'); if (br) { await api('cobranza', { alumno_id: +br.dataset.react, baja: '' }); toast('↩️ Reactivado'); recargar(); }
  }
  function modalPagar(id, recargar) {
    const a = pagoCache[id] || {};
    const d = modal(`<h2>✅ Registrar pago</h2><p class="muted small">${esc(`${a.nombres || ''} ${a.apellidos || ''}`.trim())}${a.monto ? ` · S/ ${a.monto} al mes` : ''}</p><form>
<label>¿Cuántos meses paga?</label><input type="number" name="meses" value="1" min="1" max="24">
<label>Método</label><select name="metodo"><option>efectivo</option><option>yape</option><option>plin</option><option>transferencia</option></select>
<label>Nota (opcional)</label><input name="nota" placeholder="N.° de operación, mes que cubre, etc.">
<div class="fila" style="margin-top:12px"><button class="btn">Registrar</button><button class="btn sec" type="button" data-cerrar>Cancelar</button></div></form>`);
    d.querySelector('form').onsubmit = async e => { e.preventDefault(); await conBoton(e.target.querySelector('button'), async () => { const f = form(e.target); await api('cobranza', { alumno_id: id, pagar: true, meses: +f.meses || 1, metodo: f.metodo, nota: f.nota }); d.remove(); toast('✅ Pago registrado'); recargar(); }); };
    d.addEventListener('click', e => { if (e.target.closest('[data-cerrar]')) d.remove(); });
  }
  function modalConfigPago(id, recargar) {
    const a = pagoCache[id] || {};
    const d = modal(`<h2>⚙️ Mensualidad</h2><p class="muted small">${esc(`${a.nombres || ''} ${a.apellidos || ''}`.trim())}</p><form>
<label>Monto de la mensualidad (S/)</label><input type="number" name="monto" value="${a.monto || ''}" min="0" step="0.5" placeholder="Ej: 150">
<label>Día de vencimiento de cada mes</label><input type="number" name="dia" value="${a.dia || 5}" min="1" max="28">
<div class="fila" style="margin-top:12px"><button class="btn">Guardar</button><button class="btn sec" type="button" data-cerrar>Cancelar</button></div></form>`);
    d.querySelector('form').onsubmit = async e => { e.preventDefault(); await conBoton(e.target.querySelector('button'), async () => { const f = form(e.target); await api('cobranza', { alumno_id: id, config: true, monto: +f.monto || 0, dia: +f.dia || 5 }); d.remove(); toast('✅ Guardado'); recargar(); }); };
    d.addEventListener('click', e => { if (e.target.closest('[data-cerrar]')) d.remove(); });
  }
  function modalBajaPago(id, recargar) {
    const a = pagoCache[id] || {};
    const d = modal(`<h2>⚫ Ya no viene / de viaje</h2><p class="muted small">Marca así a ${esc(a.nombres || 'este alumno')} cuando dijo que ya no vendrá o está de viaje. Lo reactivas cuando regrese.</p><form>
<label>Motivo</label><select name="baja"><option value="retirado">Ya no vendrá (retirado)</option><option value="viaje">De viaje</option><option value="congelado">Matrícula congelada</option></select>
<div class="fila" style="margin-top:12px"><button class="btn">Marcar ⚫</button><button class="btn sec" type="button" data-cerrar>Cancelar</button></div></form>`);
    d.querySelector('form').onsubmit = async e => { e.preventDefault(); await conBoton(e.target.querySelector('button'), async () => { await api('cobranza', { alumno_id: id, baja: form(e.target).baja }); d.remove(); toast('Listo'); recargar(); }); };
    d.addEventListener('click', e => { if (e.target.closest('[data-cerrar]')) d.remove(); });
  }
  // 💰 Estado de mensualidad en la ficha del alumno (lo ve el propio alumno, su familia y el staff)
  async function pagoAlumnoCard(id, staff) {
    const Z = $('#pagoAlumno'); if (!Z) return;
    const p = await api('cobranza-alumno?alumno=' + id).catch(() => null); if (!p || !Z.isConnected) return;
    if (!staff && !p.monto && !p.vence && p.color === 'rojo') return; // a la familia no le mostramos nada si el centro no usa mensualidades
    const col = PAGO_COL[p.color] || '#64748b';
    Z.innerHTML = `<div class="card" style="margin-top:12px;border-left:6px solid ${col}"><div class="fila entre"><div style="min-width:0"><b>💰 Mensualidad</b><br><small class="muted">${esc(p.label)}${p.monto ? ` · S/ ${p.monto} al mes` : ''}</small></div>${staff ? '<a class="btn sec sm" href="#/pagos">Ver pagos</a>' : ''}</div></div>`;
  }
  // 🏖️ Modo Vacacional: estado de la temporada, control del director y grupos de verano
  const MES_ES = ['', 'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'setiembre', 'octubre', 'noviembre', 'diciembre'];
  async function vacacionalV() {
    app.innerHTML = marco(menuStaff(), '#/vacacional'); const M = $('#main'); M.innerHTML = '<div class="card vacio">Cargando…</div>';
    let R; try { R = await api('vacacional'); } catch (e) { M.innerHTML = `<div class="card vacio">${esc(e.message)}</div>`; return; } if (!M.isConnected) return;
    const motivo = R.manual === 'abierto' ? 'Abierto a mano por el director.' : R.manual === 'cerrado' ? 'Cerrado a mano por el director.' : `Automático: estamos en ${MES_ES[R.mes]}, ${R.activo ? 'dentro' : 'fuera'} de enero–marzo.`;
    M.innerHTML = `<div class="fila entre"><div><h2 style="margin:0">🏖️ Ciclo Vacacional</h2><small class="muted">Un “clon” de verano con matrícula nueva y aparte del año regular. Funciona solo de enero a marzo (o cuando lo abras).</small></div></div>
<div class="card" style="margin:12px 0;border-left:6px solid ${R.activo ? '#16a34a' : '#64748b'}">
<div><b style="font-size:1.1rem">${R.activo ? '🟢 Temporada abierta' : '🔴 Temporada cerrada'}</b><br><small class="muted">${motivo}</small></div>
${R.puedeControlar ? `<div class="fila" style="margin-top:10px;gap:6px;flex-wrap:wrap"><button class="btn ${R.activo ? 'sec' : 'verde'} sm" data-vac="abierto">🟢 Abrir ahora</button><button class="btn ${R.activo ? 'rojo' : 'sec'} sm" data-vac="cerrado">🔴 Cerrar ahora</button><button class="btn sec sm" data-vac="auto">🔁 Dejar automático (ene–mar)</button></div>
<p class="small muted" style="margin:8px 0 0">Cuando está cerrada, los grupos de verano se ocultan del menú y las familias del vacacional dejan de ver su panel. Tú los sigues viendo aquí para prepararlos.</p>` : '<p class="small muted" style="margin:8px 0 0">Solo el director abre o cierra la temporada.</p>'}</div>
<div class="fila entre"><h3 style="margin:0">🏫 Grupos de verano</h3><button class="btn sm" data-nuevovac>➕ Crear grupo vacacional</button></div>
<div class="grid g2" style="margin-top:10px">${R.aulas.length ? R.aulas.map(a => `<a class="card" href="#/aula/${a.id}/alumnos" style="text-decoration:none;color:inherit"><div class="fila entre"><div style="min-width:0"><b>🏖️ ${esc(a.nombre)}</b><br><small class="muted">${esc([a.nivel, a.grado, a.seccion].filter(Boolean).join(' · ')) || 'Grupo de verano'}${a.docente ? ' · ' + esc(a.docente) : ''}</small></div><span class="chip">${a.alumnos} alumnos</span></div></a>`).join('') : '<div class="card vacio">Aún no hay grupos de verano. Crea uno y matricula alumnos nuevos (por ejemplo adolescentes), aparte del año regular.</div>'}</div>`;
    M.onclick = async e => {
      const v = e.target.closest('[data-vac]'); if (v) { await conBoton(v, async () => { await api('vacacional', { estado: v.dataset.vac }); toast('✅ Listo'); render(); }); return; }
      if (e.target.closest('[data-nuevovac]')) editarAula({}, { vacacional: true });
    };
  }
  // 🎓 Institutos: carreras técnicas sugeridas y etiquetas que cambian según el tipo de centro
  const CARRERAS = ['Cosmetología', 'Barbería (Barber Shop)', 'Cosmética y Maquillaje', 'Sistemas de Uñas (Nail Art)', 'Computación e Informática', 'Secretariado Ejecutivo', 'Contabilidad', 'Administración', 'Gastronomía y Cocina', 'Enfermería Técnica', 'Diseño Gráfico', 'Marketing Digital', 'Mecánica Automotriz', 'Electricidad Industrial'];
  const esInst = () => YO?.colegio?.tipo === 'instituto';
  const LAB = () => esInst()
    ? { centro: 'Instituto', aula: 'Grupo', nivel: 'Carrera', grado: 'Ciclo', seccion: 'Turno', nombrePH: 'Ej: Cosmetología II', gradoPH: 'II', seccionPH: 'Noche' }
    : { centro: 'Colegio', aula: 'Aula', nivel: 'Nivel', grado: 'Grado', seccion: 'Sección', nombrePH: 'Ej: 3.° B Primaria', gradoPH: '3.°', seccionPH: 'B' };
  // Áreas curriculares oficiales del MINEDU (primaria + secundaria, sin repetir). Se ofrecen como
  // sugerencias pero el campo admite escribir otra (institutos/CETPRO usan sus propias áreas/carreras).
  const AREAS_MINEDU = ['Matemática', 'Comunicación', 'Personal Social', 'Ciencia y Tecnología', 'Arte y Cultura', 'Educación Física', 'Educación Religiosa', 'Inglés', 'Castellano como segunda lengua', 'Ciencias Sociales', 'Desarrollo Personal, Ciudadanía y Cívica', 'Educación para el Trabajo'];
  const areaInput = (val) => `<input name="area" value="${esc(val || 'Educación Física')}" placeholder="Ej: Matemática" list="areasMinedu" autocomplete="off"><datalist id="areasMinedu">${AREAS_MINEDU.map(a => `<option value="${esc(a)}">`).join('')}</datalist><div class="small muted" style="margin-top:3px">Áreas oficiales del MINEDU · puedes escribir otra</div>`;
  // Etiqueta visible del tipo de docente (área / auxiliar). Docente de aula = sin chip.
  const varChip = d => { let a = null; try { a = d.alcance ? JSON.parse(d.alcance) : null; } catch (e) {} return a?.tipo === 'area' ? `<span class="chip" style="background:#ede9fe;color:#6d28d9">⚽ ${esc(a.area || 'Área')}</span>` : a?.tipo === 'auxiliar' ? '<span class="chip" style="background:#fef3c7;color:#92400e">🧑‍💼 Auxiliar</span>' : ''; };
  // Lista de aulas (con casillas) para asignar a un docente de área/auxiliar
  const aulasChecks = (marcadas = []) => { const L = LAB(); const as = (YO.aulas || []).filter(a => !a.vacacional); return as.length ? `<div class="card" style="max-height:170px;overflow:auto;padding:8px">${as.map(a => `<label class="chk" style="display:flex;gap:8px;align-items:center;margin:2px 0"><input type="checkbox" name="aula" value="${a.id}" ${marcadas.includes(a.id) ? 'checked' : ''}> ${esc(a.nombre)}</label>`).join('')}</div>` : `<p class="small muted">Crea ${L.aula.toLowerCase()}s primero para poder asignarlas.</p>`; };
  const aulasElegidas = fm => [...fm.querySelectorAll('input[name="aula"]:checked')].map(x => +x.value);
  function nuevoDocente(rolNuevo) {
    const sec = rolNuevo === 'secretaria';
    const tipoHTML = sec ? '' : `<label style="margin-top:8px">Tipo de docente</label><select name="variante" id="varSel">
<option value="aula">👩‍🏫 Docente de aula (tutor de su sección)</option>
<option value="area">⚽ Docente de un área (p. ej. Educación Física) — atraviesa varias aulas</option>
<option value="auxiliar">🧑‍💼 Auxiliar de educación (asistencia y conducta, sin notas)</option></select>
<div id="varArea" style="display:none"><label>¿Qué área enseña?</label>${areaInput('Educación Física')}</div>
<div id="varAulas" style="display:none"><label>¿Qué aulas atiende?</label>${aulasChecks()}<p class="small muted" style="margin:4px 0 0">Verá y trabajará solo en estas aulas.</p></div>`;
    const d = modal(`<h2>➕ Agregar ${sec ? 'secretaria' : 'docente'}</h2>${sec ? `<p class="small muted" style="margin-top:-6px">La secretaria puede tomar asistencia (incluida la de QR), matricular alumnos y ver la información del ${LAB().centro.toLowerCase()}. No pone notas.</p>` : `<p class="small muted" style="margin-top:-6px">Agrega a todos los docentes que quieras: no tienen costo extra. Tu plan se cobra por la cantidad de alumnos registrados.</p>`}<form><label>Nombre</label><input name="nombre" required><label>Correo</label><input name="email" type="email" required>${!sec && esInst() ? `<label>¿Qué carrera enseña?</label><input name="carrera" list="carrerasDoc" placeholder="Ej: Cosmetología"><datalist id="carrerasDoc">${CARRERAS.map(c => `<option>${esc(c)}</option>`).join('')}</datalist>` : ''}${tipoHTML}<button class="btn" style="margin-top:12px">Agregar</button></form>`);
    const vs = d.querySelector('#varSel'); if (vs) { const upd = () => { const v = vs.value; d.querySelector('#varArea').style.display = v === 'area' ? '' : 'none'; d.querySelector('#varAulas').style.display = (v === 'area' || v === 'auxiliar') ? '' : 'none'; }; vs.onchange = upd; upd(); }
    d.querySelector('form').onsubmit = async e => { e.preventDefault(); await conBoton(e.target.querySelector('button'), async () => { const f = form(e.target); const body = { nombre: f.nombre, email: f.email, carrera: f.carrera, rol: rolNuevo || 'docente', variante: f.variante || 'aula', area: f.area, aulas: aulasElegidas(e.target) }; let r = await api('docente', body);
      render(); const etiqueta = r.variante === 'area' ? ' de área' : r.variante === 'auxiliar' ? ' auxiliar' : ''; d.querySelector('.card').innerHTML = `<h2>✅ ${r.volvio ? 'Reactivado(a)' : (sec ? 'Secretaria agregada' : 'Docente' + etiqueta + ' agregado')}</h2><p>Envíale estos datos para que entre (y cambie su contraseña):</p><div class="card" style="background:var(--cs)"><b>${location.origin}</b><br>Correo: <b>${esc(f.email)}</b><br>Contraseña: <b>${esc(r.clave)}</b></div><button class="btn" data-cerrar style="margin-top:12px">Listo</button>`; }); };
  }
  // ⚙️ Reconfigurar a un docente existente: su tipo (aula/área/auxiliar) y las aulas que cubre.
  function configAlcance(ddoc) {
    let alc = null; try { alc = ddoc.alcance ? JSON.parse(ddoc.alcance) : null; } catch (e) {}
    const tipo = alc?.tipo === 'area' ? 'area' : alc?.tipo === 'auxiliar' ? 'auxiliar' : 'aula';
    const marcadas = String(ddoc.coberturaAulas || '').split(',').filter(Boolean).map(Number);
    const d = modal(`<h2>⚙️ Rol de ${esc(ddoc.nombre)}</h2><form><label>Tipo de docente</label><select name="variante" id="cvSel">
<option value="aula" ${tipo === 'aula' ? 'selected' : ''}>👩‍🏫 Docente de aula (tutor)</option>
<option value="area" ${tipo === 'area' ? 'selected' : ''}>⚽ Docente de un área (E. Física…)</option>
<option value="auxiliar" ${tipo === 'auxiliar' ? 'selected' : ''}>🧑‍💼 Auxiliar (asistencia y conducta, sin notas)</option></select>
<div id="cvArea" style="display:none"><label>¿Qué área enseña?</label>${areaInput(alc?.area || 'Educación Física')}</div>
<div id="cvAulas" style="display:none"><label>¿Qué aulas atiende?</label>${aulasChecks(marcadas)}</div>
<button class="btn" style="margin-top:12px">Guardar</button></form>`);
    const vs = d.querySelector('#cvSel'); const upd = () => { const v = vs.value; d.querySelector('#cvArea').style.display = v === 'area' ? '' : 'none'; d.querySelector('#cvAulas').style.display = (v === 'area' || v === 'auxiliar') ? '' : 'none'; }; vs.onchange = upd; upd();
    d.querySelector('form').onsubmit = async e => { e.preventDefault(); await conBoton(e.target.querySelector('button'), async () => { const f = form(e.target); await api('alcance', { usuario_id: ddoc.id, variante: f.variante, area: f.area, aulas: aulasElegidas(e.target) }); d.remove(); toast('✅ Rol actualizado'); render(); }); };
  }
  function editarAula(a = {}, opts = {}) {
    const L = LAB(), inst = esInst();
    const campoNivel = inst
      ? `<input name="nivel" list="carreras" value="${esc(a.nivel || '')}" placeholder="Cosmetología"><datalist id="carreras">${CARRERAS.map(c => `<option>${esc(c)}</option>`).join('')}</datalist>`
      : `<select name="nivel">${['inicial', 'primaria', 'secundaria'].map(n => `<option ${a.nivel === n ? 'selected' : ''}>${n}</option>`).join('')}</select>`;
    // 👩‍🏫 Docente del grupo (siempre visible): dropdown si el director/secretaria ya tiene docentes; si no, un campo para escribir el nombre (aunque el docente todavía no tenga cuenta).
    const hayDoc = ['director', 'secretaria'].includes(YO.usuario.rol) && (YO.docentes || []).length;
    const docenteHTML = hayDoc
      ? `<label>Docente a cargo</label><select name="docente_id"><option value="">${YO.usuario.rol === 'director' ? 'Yo (director)' : '— Elige al docente —'}</option>${(YO.docentes || []).map(x => `<option value="${x.id}" ${a.docente_id === x.id ? 'selected' : ''}>${esc(x.nombre)}</option>`).join('')}</select>${YO.usuario.rol === 'secretaria' ? '<p class="small muted" style="margin:4px 0 0">👩‍🏫 Asígnale el docente para que el aula y sus alumnos aparezcan en el panel del docente.</p>' : ''}<label style="margin-top:6px">¿El docente aún no está en ProfeTok? Escribe su nombre <small class="muted">(opcional)</small></label><input name="docente_nombre" value="${esc(a.docente_nombre || '')}" placeholder="Nombre del docente">`
      : `<label>Docente a cargo <small class="muted">(opcional)</small></label><input name="docente_nombre" value="${esc(a.docente_nombre || '')}" placeholder="Nombre del docente">`;
    const d = modal(`<h2>${a.id ? '✏️ Editar ' + L.aula.toLowerCase() : (inst ? '🎓 Nuevo grupo' : '🏫 Nueva aula')}</h2><form><label>Nombre del ${L.aula.toLowerCase()}</label><input name="nombre" value="${esc(a.nombre || '')}" placeholder="${esc(L.nombrePH)}" required>
<div class="grid g3"><div><label>${L.nivel}</label>${campoNivel}</div><div><label>${L.grado} <small class="muted">(opcional)</small></label><input name="grado" value="${esc(a.grado || '')}" placeholder="${esc(L.gradoPH)}"></div><div><label>${L.seccion} <small class="muted">(opcional)</small></label><input name="seccion" value="${esc(a.seccion || '')}" placeholder="${esc(L.seccionPH)}"></div></div>
<div class="grid g2"><div><label>Escala de notas</label><select name="escala"><option value="letras">AD, A, B, C (CNEB)</option><option value="vigesimal" ${a.escala === 'vigesimal' ? 'selected' : ''}>0 a 20 (vigesimal)</option></select></div><div><label>Periodos del año</label><select name="periodos">${[[4, '4 bimestres'], [3, '3 trimestres'], [2, '2 semestres']].map(([v, t]) => `<option value="${v}" ${(a.periodos || 4) === v ? 'selected' : ''}>${t}</option>`).join('')}</select></div></div>
${docenteHTML}
<label>Enlace de Google Meet para clases virtuales (opcional)</label><input name="meet" value="${esc(a.meet || '')}" placeholder="https://meet.google.com/abc-defg-hij"><p class="small muted" style="margin:4px 0 0">Crea la reunión en meet.google.com con tu cuenta y pega aquí el enlace. Familias y alumnos verán el botón «Entrar a clase».</p>
<label>Horario (opcional)</label><input name="horario" value="${esc(a.horario || '')}" placeholder="Lun a Vie 8:00 a 13:00">
<label class="chk" style="margin-top:8px"><input type="checkbox" name="vacacional" ${(a.vacacional || opts.vacacional) ? 'checked' : ''}> 🏖️ Es un grupo del <b>ciclo vacacional</b> (verano, enero a marzo)</label>
<div class="fila" style="margin-top:14px"><button class="btn">Guardar</button><button class="btn sec" type="button" data-cerrar>Cancelar</button></div></form>`);
    d.querySelector('form').onsubmit = async e => { e.preventDefault(); await conBoton(e.target.querySelector('button'), async () => { const vac = e.target.querySelector('[name=vacacional]')?.checked; const r = await api('aula', { ...form(e.target), id: a.id, vacacional: vac }); d.remove(); location.hash = `#/aula/${r.id}/alumnos`; render(); toast('✅ Aula guardada'); }); };
  }

  async function aula(id, tab) {
    const sec = YO.usuario.rol === 'secretaria', alc = YO.usuario.alcance;
    // el auxiliar: asistencia + conducta (bitácora) + comunicados, SIN notas ni contenido pedagógico. El docente de área (E. Física) usa las pestañas normales (solo evalúa su área).
    const ocultar = sec ? ['dictar', 'corregir', 'notas', 'practica'] : (alc && alc.tipo === 'auxiliar') ? ['dictar', 'corregir', 'notas', 'practica', 'tareas', 'recursos', 'avance', 'horario'] : [];
    const TABS = [['dictar', '🎙️ Dictar'], ['corregir', '📝 Examen'], ['alumnos', '👧 Alumnos'], ...(esInst() ? [['avance', '🎓 Avance'], ['horario', '🕘 Horario']] : []), ['asistencia', '✅ Asistencia'], ['notas', '📊 Notas'], ['tareas', '📝 Tareas'], ['practica', '🧠 Práctica'], ['recursos', '🎮 Recursos'], ['bitacora', '📒 Bitácora'], ['comunicados', '📣 Comunicados'], ['reuniones', '📅 Reuniones'], ['correos', '📧 Correos'], ['ajustes', '⚙️ ' + (esInst() ? 'Grupo' : 'Aula')]].filter(([k]) => !ocultar.includes(k));
    if (ocultar.includes(tab)) tab = 'alumnos';
    app.innerHTML = marco(menuStaff(), `#/aula/${id}/alumnos`); const M = $('#main');
    let D; try { D = await api('aula?id=' + id); } catch (e) { M.innerHTML = `<div class="card vacio">${esc(e.message)}</div>`; return; } if (!M.isConnected) return;
    M.innerHTML = `<div class="fila entre"><div><h2 style="margin:0">${esc(D.aula.nombre)}</h2><small class="muted">${esc([D.aula.nivel, D.aula.grado, D.aula.seccion].filter(Boolean).join(' · '))} · ${D.alumnos.length} alumnos</small></div>${D.aula.meet ? `<a class="btn verde sm" href="${esc(D.aula.meet)}" target="_blank" rel="noopener">🎥 Abrir clase en Meet</a>` : ''}</div>
<div class="fila" style="margin:12px 0;overflow-x:auto;flex-wrap:nowrap">${TABS.map(([k, t]) => `<a class="btn ${k === tab ? '' : 'sec'} sm" href="#/aula/${id}/${k}">${t}</a>`).join('')}</div><div id="tab"></div>`;
    const T = $('#tab'); ({ dictar: tDictar, corregir: tCorregir, alumnos: tAlumnos, avance: tAvance, horario: tHorario, asistencia: tAsistencia, notas: tNotas, tareas: tTareas, practica: tPractica, recursos: tRecursos, bitacora: tBitacora, comunicados: tComunicados, reuniones: tReuniones, correos: tCorreos, ajustes: tAjustes }[tab] || tAlumnos)(T, D);
  }
  // 🎮 Recursos interactivos: incrustar Genially/Wordwall/YouTube/etc. de forma segura
  const PROV_R = { youtube: ['▶️', 'YouTube'], tiktok: ['🎵', 'TikTok'], genially: ['🎨', 'Genially'], wordwall: ['🧩', 'Wordwall'], learningapps: ['🧠', 'LearningApps'], liveworksheets: ['📄', 'Liveworksheets'], educaplay: ['🎲', 'Educaplay'], enlace: ['🔗', 'Enlace'] };
  function abrirRecurso(r) {
    if (!r.embed) { window.open(r.url, '_blank', 'noopener'); return; }
    const tk = r.proveedor === 'tiktok', box = tk ? 'margin:10px auto 0;position:relative;width:100%;max-width:340px;aspect-ratio:9/16;background:#000;border-radius:12px;overflow:hidden' : 'margin-top:10px;position:relative;width:100%;aspect-ratio:16/10;background:#000;border-radius:12px;overflow:hidden';
    const d = modal(`<div class="fila entre" style="padding-right:34px"><h3 style="margin:0">${(PROV_R[r.proveedor] || ['🔗'])[0]} ${esc(r.titulo)}</h3></div>
<div style="${box}"><iframe src="${esc(r.embed)}" style="position:absolute;inset:0;width:100%;height:100%;border:0" sandbox="allow-scripts allow-same-origin allow-popups allow-forms allow-presentation allow-popups-to-escape-sandbox" allow="fullscreen; autoplay; encrypted-media" referrerpolicy="no-referrer" loading="lazy"></iframe></div>
<p class="small muted" style="margin:8px 0 0">¿No carga? <a href="${esc(r.url)}" target="_blank" rel="noopener">Ábrelo en una pestaña nueva</a>.</p>`);
    d.querySelector('.card').style.maxWidth = '820px'; d.querySelector('.card').style.width = '94vw';
    api('recurso-visto', { id: r.id }).catch(() => {}); // marca "visto" (si es alumno/familia)
  }
  function formRecurso(D, pintar, r) {
    const cursosOpt = (D.cursos || []).map(c => `<option value="${c.id}" ${r && +r.curso_id === c.id ? 'selected' : ''}>${esc(c.nombre)}</option>`).join('');
    const esGrab = r ? r.tipo === 'grabacion' : false;
    const d = modal(`<h2>${r ? '✏️ Editar' : '🎮 Agregar'} ${esGrab ? 'clase grabada' : 'recurso'}</h2><form>
<label>Tipo</label><select name="tipo" id="rTipo"><option value="recurso" ${esGrab ? '' : 'selected'}>🎮 Recurso interactivo (Genially, Wordwall, juego…)</option><option value="grabacion" ${esGrab ? 'selected' : ''}>🎬 Clase grabada (video)</option></select>
<label>Título</label><input name="titulo" value="${r ? esc(r.titulo) : ''}" placeholder="Ej: Aprendemos a multiplicar" required>
<label>Enlace del video o actividad (YouTube, Vimeo, Genially, Wordwall…)</label><input name="url" value="${r ? esc(r.url) : ''}" placeholder="https://..." required inputmode="url">
<p class="small muted" style="margin:4px 0">Para clases grabadas usa un video (YouTube/Vimeo). Consejo: súbelo como <b>«No listado»</b> para que no salga en búsquedas. Pega el enlace de «Compartir».</p>
${cursosOpt ? `<label>Curso</label><select name="curso_id"><option value="">— Sin curso —</option>${cursosOpt}</select>` : ''}
<div class="fila" id="rGrabFields" style="gap:8px;${esGrab ? '' : 'display:none'}"><div style="flex:1"><label>Unidad (opcional)</label><input name="unidad" value="${r ? esc(r.unidad || '') : ''}" placeholder="Unidad 1: Números"></div><div style="flex:1"><label>Tema (opcional)</label><input name="tema" value="${r ? esc(r.tema || '') : ''}" placeholder="Multiplicación"></div></div>
<div id="rDurWrap" style="${esGrab ? '' : 'display:none'}"><label>Duración en minutos (opcional)</label><input name="durmin" type="number" min="0" max="600" value="${r && r.duracion ? Math.round(r.duracion / 60) : ''}" placeholder="12"></div>
<label>Descripción (opcional)</label><input name="descripcion" value="${r ? esc(r.descripcion || '') : ''}" placeholder="Para qué sirve, qué deben hacer…">
<div class="fila" style="margin-top:14px"><button class="btn">${r ? 'Guardar' : 'Agregar'}</button><button class="btn sec" type="button" data-cerrar>Cancelar</button></div></form>`);
    const tog = () => { const g = d.querySelector('#rTipo').value === 'grabacion'; d.querySelector('#rGrabFields').style.display = g ? '' : 'none'; d.querySelector('#rDurWrap').style.display = g ? '' : 'none'; };
    d.querySelector('#rTipo').onchange = tog;
    d.querySelector('form').onsubmit = async e => { e.preventDefault(); await conBoton(e.target.querySelector('button'), async () => {
      const f = form(e.target); await api('recurso', { aula_id: D.aula.id, id: r ? r.id : undefined, tipo: f.tipo, titulo: f.titulo, url: f.url, curso_id: f.curso_id || null, unidad: f.unidad, tema: f.tema, duracion: f.durmin ? Math.round(+f.durmin * 60) : 0, descripcion: f.descripcion }); d.remove(); toast('✅ Guardado'); pintar(); }); };
  }
  async function tRecursos(T, D) {
    async function pintar() {
      let R; try { R = await api('recursos?aula=' + D.aula.id); } catch (e) { T.innerHTML = `<div class="card vacio">${esc(e.message)}</div>`; return; } if (!T.isConnected) return;
      const tarjeta = r => { const [ic, nom] = PROV_R[r.proveedor] || ['🔗', 'Enlace']; const v = r.visto;
        return `<div class="card" style="display:flex;flex-direction:column;gap:6px"><div class="fila" style="align-items:flex-start"><span style="font-size:26px">${r.tipo === 'grabacion' ? '🎬' : ic}</span><div style="flex:1"><b>${esc(r.titulo)}</b><div>${r.tipo === 'grabacion' ? '<span class="chip" style="background:#dbeafe;color:#1e40af">🎬 Clase grabada</span> ' : ''}<span class="chip">${esc(nom)}</span>${r.embed ? '' : ' <span class="chip">pestaña nueva</span>'}${r.tema ? ` <span class="chip">${esc(r.tema)}</span>` : ''}</div></div></div>
${r.descripcion ? `<p class="small muted" style="margin:0">${esc(r.descripcion)}</p>` : ''}
${v ? `<small class="muted">👀 Abierto por ${v.n} de ${v.total}</small>` : ''}
<div class="fila" style="flex-wrap:nowrap;margin-top:2px"><button class="btn sm" data-abrir="${r.id}" style="flex:1">▶ Abrir</button>${R.gestiona ? `<button class="btn sec sm" data-edit="${r.id}">✏️</button><button class="btn sec sm" data-del="${r.id}">🗑</button>` : ''}</div></div>`; };
      T.innerHTML = `<div class="card"><div class="fila entre"><div><h3 style="margin:0">🎮 Recursos interactivos</h3><p class="small muted" style="margin:4px 0 0">Pega enlaces de YouTube, TikTok, Genially, Wordwall, LearningApps… y tus alumnos los abren aquí mismo. Es gratis.</p></div>${R.gestiona ? '<button class="btn sm" id="rAdd">➕ Agregar</button>' : ''}</div></div>
${R.recursos.length ? `<div class="grid g2" style="margin-top:12px">${R.recursos.map(tarjeta).join('')}</div>` : `<div class="card vacio" style="margin-top:12px">${R.gestiona ? 'Aún no hay recursos. Toca «➕ Agregar» y pega el enlace de una actividad que ya creaste en Genially, Wordwall o YouTube.' : 'El docente aún no agregó recursos.'}</div>`}`;
      const addBtn = $('#rAdd'); if (addBtn) addBtn.onclick = () => formRecurso(D, pintar);
      T.onclick = async e => {
        const ab = e.target.closest('[data-abrir]'); if (ab) { abrirRecurso(R.recursos.find(x => x.id === +ab.dataset.abrir)); return; }
        const ed = e.target.closest('[data-edit]'); if (ed) { formRecurso(D, pintar, R.recursos.find(x => x.id === +ed.dataset.edit)); return; }
        const dl = e.target.closest('[data-del]'); if (dl && confirm('¿Borrar este recurso?')) { await api('recurso-borrar', { id: +dl.dataset.del }); toast('🗑 Borrado'); pintar(); }
      };
    }
    pintar();
  }
  // 🧠 Práctica adaptativa (plano 05): banco de ejercicios por tema + dificultad; el alumno practica y el motor
  // sube/baja la dificultad según su dominio. Explicable (se ve POR QUÉ se eligió cada ejercicio). Sin IA, gratis.
  async function tPractica(T, D) {
    if (!D.cursos?.length) { T.innerHTML = `<div class="card vacio">Primero agrega ${esInst() ? 'módulos/áreas' : 'cursos'} en ⚙️ ${esInst() ? 'Grupo' : 'Aula'}.</div>`; return; }
    let cur = D.cursos[0].id;
    const TIPO_EJ = { multiple: '🔘', vf: '✔️', completar: '✍️', relacionar: '🔗' };
    // Vista previa del ejercicio en el banco, según su tipo (no rompe con ejercicios que no son de opción múltiple).
    const vistaItem = i => {
      if (i.tipo === 'vf') return `Respuesta: <b>${i.correcta === 0 ? 'Verdadero ✅' : 'Falso ✅'}</b>`;
      if (i.tipo === 'completar') return `Respuesta: <b>${esc((i.respuesta || '').split('|')[0].trim())}</b>`;
      if (i.tipo === 'relacionar') { let p = []; try { p = JSON.parse(i.respuesta || '[]'); } catch (e) {} return p.map(x => `${esc(x.i)}→${esc(x.d)}`).join(' &nbsp; '); }
      return (i.opciones || []).map((o, k) => `${k === i.correcta ? '✅' : '○'} ${esc(o)}`).join(' &nbsp; ');
    };
    // 📊 «Cómo va mi aula»: actividad reciente + temas flojos del grupo (datos reales; si no hay, «Sin datos suficientes»).
    const comoVaCard = R2 => {
      if (!R2) return '';
      const a = R2.actividad, hay = a.ejercicios > 0 || a.videos > 0 || R2.conDatos > 0;
      const barra = t => `<div class="refz-dom-row"><span class="refz-dom-dot" style="background:${esc(t.color || '#38bdf8')}"></span><span class="refz-dom-t">${esc(t.curso)} · ${esc(t.tema)}</span><i class="refz-dom-bar"><u style="width:${t.dominio}%;background:${t.dominio >= 70 ? '#16a34a' : t.dominio >= 40 ? '#f59e0b' : '#ef4444'}"></u></i><b>${t.dominio}</b><small class="muted">${t.alumnos}👧</small></div>`;
      return `<div class="card" style="margin-bottom:12px"><div class="fila entre"><h3 style="margin:0">📊 Cómo va mi aula</h3><span class="chip">últimos 7 días</span></div>
${hay ? `<div class="fila" style="gap:8px;flex-wrap:wrap;margin:10px 0 2px"><span class="chip">🧑‍🎓 ${a.practicaron}/${a.total} practicaron</span><span class="chip">🧩 ${a.ejercicios} ejercicios</span><span class="chip">🎬 ${a.videos} videos vistos</span></div>
${R2.conDatos ? `<h4 style="margin:12px 0 6px">Temas que más cuestan al grupo</h4><div class="refz-doms2">${R2.flojos.map(barra).join('')}</div><p class="small muted" style="margin-top:6px">Dominio estimado por la práctica (no es nota oficial). Refuérzalo con 🧠 Práctica o una clase grabada del tema.</p>` : '<p class="small muted" style="margin-top:6px">Aún no hay práctica suficiente para estimar los temas que cuestan al grupo.</p>'}`
        : '<p class="small muted" style="margin-top:8px">Sin datos suficientes todavía. Cuando tus alumnos practiquen o vean clases grabadas, aquí verás su actividad y los temas que más cuestan al grupo.</p>'}</div>`;
    };
    // 📚 Control del contenido automático (banco CNEB): el docente ve el estado y puede PAUSAR o REACTIVAR (sin aprobar ejercicio por ejercicio).
    const contenidoCard = CD => {
      if (!CD) return '';
      if (CD.elegible === false) return `<div class="card" style="margin-bottom:12px;border-left:4px solid #94a3b8"><div class="fila entre"><b>📚 Contenido automático</b><span class="chip">no disponible</span></div><p class="small muted" style="margin:6px 0 0">Aún no hay banco curado (CNEB) para este nivel/grado. Puedes crear tus propios ejercicios abajo.</p></div>`;
      const total = (CD.cursos || []).reduce((s, c) => s + (c.automaticos || 0), 0);
      const chips = (CD.cursos || []).map(c => `<span class="chip">${esc(c.nombre)}: ${c.automaticos || 0}${c.hoy ? ' · hoy ✓' : ''}</span>`).join(' ');
      return `<div class="card" style="margin-bottom:12px;border-left:4px solid ${CD.pausado ? '#f59e0b' : '#22c55e'}"><div class="fila entre" style="flex-wrap:wrap;gap:8px"><div class="fila" style="gap:8px;align-items:center"><b>📚 Contenido automático</b><span class="chip" style="background:${CD.pausado ? '#fef3c7' : '#dcfce7'};color:${CD.pausado ? '#92400e' : '#166534'}">${CD.pausado ? '⏸ En pausa' : '▶ Activo'}</span></div><button class="btn sm ${CD.pausado ? '' : 'sec'}" id="pPausa">${CD.pausado ? '▶ Reactivar' : '⏸ Pausar'}</button></div>
<p class="small muted" style="margin:8px 0 6px">El Aula de Refuerzo incorpora sola hasta <b>2 ejercicios por curso al día</b> del banco curado (CNEB), según el grado. No tienes que aprobarlos uno por uno; puedes pausar, editar o borrar cuando quieras. <b>${total}</b> ejercicio(s) automáticos hasta hoy.</p>
<div class="fila" style="gap:6px;flex-wrap:wrap">${chips}</div></div>`;
    };
    async function pintar() {
      let R; try { R = await api('items?curso=' + cur); } catch (e) { T.innerHTML = `<div class="card vacio">${esc(e.message)}</div>`; return; } if (!T.isConnected) return;
      let AV2 = null; try { AV2 = await api('aula-refuerzo?aula=' + D.aula.id); } catch (e) {} if (!T.isConnected) return;
      let CD2 = null; try { CD2 = await api('aula-contenido?aula=' + D.aula.id); } catch (e) {} if (!T.isConnected) return;
      const porTema = {}; R.items.forEach(i => (porTema[i.tema] = porTema[i.tema] || []).push(i));
      T.innerHTML = comoVaCard(AV2) + contenidoCard(CD2) + `<div class="card"><div class="fila" style="gap:8px;flex-wrap:wrap"><select id="pCur" style="width:auto">${D.cursos.map(c => `<option value="${c.id}" ${c.id === cur ? 'selected' : ''}>${esc(c.nombre)}</option>`).join('')}</select><button class="btn sm" id="pAdd">➕ Nuevo ejercicio</button><span style="flex:1"></span>${D.alumnos.length ? `<select id="pAl" style="width:auto"><option value="">— practicar con un alumno —</option>${D.alumnos.map(a => `<option value="${a.id}">${esc(nomCorto(a))}</option>`).join('')}</select>` : ''}</div>
<p class="small muted" style="margin:8px 0 0">Crea ejercicios (opción múltiple, V/F, completar o relacionar) por tema y dificultad (1–5). El alumno practica desde su ficha (botón 🧠) o el Aula de Refuerzo, Libretín lo acompaña y el motor lo reta sin frustrarlo. Tú ves su avance por tema.</p></div>
${R.items.length ? Object.entries(porTema).map(([tema, its]) => `<div class="card" style="margin-top:12px"><h3 style="margin:0 0 6px">📌 ${esc(tema)} <small class="muted">· ${its.length} ejercicio(s)</small></h3><div class="lista">${its.sort((a, b) => a.dificultad - b.dificultad).map(i => `<div style="flex-wrap:wrap;align-items:flex-start"><div style="flex:1;min-width:220px"><b>${esc(i.enunciado)}</b> <span class="chip">${TIPO_EJ[i.tipo] || '🔘'} dif ${i.dificultad}/5</span>${i.unidad ? ` <span class="chip">${esc(i.unidad)}</span>` : ''}<div class="small muted" style="margin-top:3px">${vistaItem(i)}</div></div><div class="fila" style="gap:6px"><button class="btn sec sm" data-ied="${i.id}">✏️</button><button class="btn sec sm" data-idl="${i.id}">🗑</button></div></div>`).join('')}</div></div>`).join('') : '<div class="card vacio" style="margin-top:12px">Aún no hay ejercicios. Toca «➕ Nuevo ejercicio».</div>'}`;
      $('#pCur').onchange = e => { cur = +e.target.value; pintar(); };
      $('#pAdd').onclick = () => formItem(cur, R.temas, pintar);
      const pp = $('#pPausa'); if (pp) pp.onclick = async () => { const pausar = !(CD2 && CD2.pausado); try { const r = await api('aula-contenido', { aula_id: D.aula.id, pausar }); toast(pausar ? '⏸ Contenido automático en pausa' : '▶ Contenido automático reactivado' + (r.sembrados ? ` (+${r.sembrados} hoy)` : '')); } catch (e) { toast('⚠️ ' + e.message); } pintar(); };
      const pal = $('#pAl'); if (pal) pal.onchange = e => { const aid = +e.target.value; if (aid) { const a = D.alumnos.find(x => x.id === aid); practicar(aid, cur, nomCorto(a), () => {}); e.target.value = ''; } };
      T.onclick = async e => {
        const ed = e.target.closest('[data-ied]'); if (ed) return formItem(cur, R.temas, pintar, R.items.find(x => x.id === +ed.dataset.ied));
        const dl = e.target.closest('[data-idl]'); if (dl && confirm('¿Borrar este ejercicio?')) { await api('item', { curso_id: cur, borrar: +dl.dataset.idl }); toast('🗑 Borrado'); pintar(); }
      };
    }
    pintar();
  }
  function formItem(cursoId, temas, recargar, it) {
    const tipo0 = it?.tipo || 'multiple';
    const ops = (it?.opciones && it.opciones.length ? it.opciones : ['', '']).concat(['', '', '', '']).slice(0, 6);
    const compVal = tipo0 === 'completar' ? (it?.respuesta || '') : '';
    let pares0 = []; if (tipo0 === 'relacionar') { try { pares0 = JSON.parse(it?.respuesta || '[]'); } catch (e) {} }
    pares0 = pares0.concat([{ i: '', d: '' }, { i: '', d: '' }, { i: '', d: '' }, { i: '', d: '' }, { i: '', d: '' }, { i: '', d: '' }]).slice(0, 6);
    const d = modal(`<h2>${it ? '✏️ Editar' : '➕ Nuevo'} ejercicio</h2><form>
<label>Tipo de ejercicio</label><select name="tipo" id="iTipo">
  <option value="multiple" ${tipo0 === 'multiple' ? 'selected' : ''}>🔘 Selección múltiple</option>
  <option value="vf" ${tipo0 === 'vf' ? 'selected' : ''}>✔️ Verdadero / Falso</option>
  <option value="completar" ${tipo0 === 'completar' ? 'selected' : ''}>✍️ Completar (escribir)</option>
  <option value="relacionar" ${tipo0 === 'relacionar' ? 'selected' : ''}>🔗 Relacionar (unir pares)</option>
</select>
<div class="grid g2"><div><label>Tema</label><input name="tema" list="temasDL" value="${esc(it?.tema || '')}" placeholder="Variables, Fracciones…" required maxlength="60"><datalist id="temasDL">${(temas || []).map(t => `<option value="${esc(t)}">`).join('')}</datalist></div>
<div><label>Dificultad</label><select name="dificultad">${[1, 2, 3, 4, 5].map(n => `<option value="${n}" ${((it?.dificultad) || 3) === n ? 'selected' : ''}>${n} ${['muy fácil', 'fácil', 'media', 'difícil', 'muy difícil'][n - 1]}</option>`).join('')}</select></div></div>
<label>Unidad (opcional)</label><input name="unidad" value="${esc(it?.unidad || '')}" placeholder="Unidad 1: Números" maxlength="80">
<label>Pregunta / consigna</label><textarea name="enunciado" rows="2" required maxlength="500" placeholder="Para «completar», usa ____ donde va la respuesta.">${esc(it?.enunciado || '')}</textarea>

<div id="iMul" class="iTipoBox"><label>Opciones (marca la correcta)</label>
<div id="opsBox">${ops.map((o, k) => `<label class="fila" style="gap:8px;margin:4px 0"><input type="radio" name="correcta" value="${k}" ${((it?.correcta) || 0) === k ? 'checked' : ''} style="width:auto"><input name="op${k}" value="${esc(o)}" placeholder="Opción ${k + 1}${k > 1 ? ' (opcional)' : ''}" maxlength="200" style="flex:1"></label>`).join('')}</div></div>

<div id="iVF" class="iTipoBox"><label>Respuesta correcta</label>
<label class="fila" style="gap:8px"><input type="radio" name="vf" value="0" ${tipo0 === 'vf' && it?.correcta === 0 ? 'checked' : (tipo0 !== 'vf' ? 'checked' : '')} style="width:auto"> Verdadero</label>
<label class="fila" style="gap:8px"><input type="radio" name="vf" value="1" ${tipo0 === 'vf' && it?.correcta === 1 ? 'checked' : ''} style="width:auto"> Falso</label></div>

<div id="iComp" class="iTipoBox"><label>Respuesta(s) correcta(s)</label>
<input name="respuesta" value="${esc(compVal)}" placeholder="parís | paris" maxlength="240">
<p class="small muted" style="margin:3px 0">Separa variantes con «|». No distingue mayúsculas ni tildes.</p></div>

<div id="iRel" class="iTipoBox"><label>Pares a unir (izquierda → derecha)</label>
${pares0.map((p, k) => `<div class="fila" style="gap:6px;margin:3px 0"><input name="pi${k}" value="${esc(p.i)}" placeholder="2 + 2" maxlength="80" style="flex:1"><span>→</span><input name="pd${k}" value="${esc(p.d)}" placeholder="4" maxlength="80" style="flex:1"></div>`).join('')}
<p class="small muted" style="margin:3px 0">Mínimo 2 pares. Al alumno se le muestran barajados.</p></div>

<label>💡 Pista de Libretín (opcional)</label><input name="pista" value="${esc(it?.pista || '')}" placeholder="Orienta sin dar la respuesta" maxlength="300">
<label>✅ Explicación (opcional, se ve al responder)</label><textarea name="explicacion" rows="2" maxlength="500" placeholder="Por qué la respuesta es correcta">${esc(it?.explicacion || '')}</textarea>
<div class="fila" style="margin-top:12px"><button class="btn">💾 Guardar</button><button class="btn sec" type="button" data-cerrar>Cancelar</button></div></form>
<p class="small muted">El motor elige estos ejercicios según el nivel de cada alumno y Libretín lo acompaña con pistas y explicaciones.</p>`);
    const tog = () => { const t = d.querySelector('#iTipo').value; for (const [id, k] of [['iMul', 'multiple'], ['iVF', 'vf'], ['iComp', 'completar'], ['iRel', 'relacionar']]) d.querySelector('#' + id).style.display = (t === k) ? '' : 'none'; };
    d.querySelector('#iTipo').onchange = tog; tog();
    d.querySelector('form').onsubmit = async e => { e.preventDefault(); const f = e.target; const tipo = f.tipo.value;
      const payload = { id: it?.id, curso_id: cursoId, tipo, tema: f.tema.value, unidad: f.unidad.value, dificultad: +f.dificultad.value, enunciado: f.enunciado.value, pista: f.pista.value, explicacion: f.explicacion.value };
      if (tipo === 'multiple') { const opciones = []; let correcta = 0; const marc = +f.correcta.value || 0; for (let k = 0; k < 6; k++) { const v = (f['op' + k]?.value || '').trim(); if (v) { opciones.push(v); if (k === marc) correcta = opciones.length - 1; } } if (opciones.length < 2) { toast('Pon al menos 2 opciones'); return; } payload.opciones = opciones; payload.correcta = correcta; }
      else if (tipo === 'vf') { payload.correcta = +f.vf.value || 0; }
      else if (tipo === 'completar') { if (!f.respuesta.value.trim()) { toast('Escribe la respuesta correcta'); return; } payload.respuesta = f.respuesta.value; }
      else if (tipo === 'relacionar') { const pares = []; for (let k = 0; k < 6; k++) { const i = (f['pi' + k]?.value || '').trim(), dd = (f['pd' + k]?.value || '').trim(); if (i && dd) pares.push({ i, d: dd }); } if (pares.length < 2) { toast('Pon al menos 2 pares'); return; } payload.pares = pares; }
      await conBoton(f.querySelector('button'), async () => { await api('item', payload); d.remove(); toast('✅ Guardado'); recargar && recargar(); }); };
  }
  // 🧠 Práctica adaptativa: usa el módulo compartido window.PRACTICA (mismo motor para docente, alumno y familia).
  async function practicar(alumnoId, cursoId, nombre, onClose) {
    const d = modal('<div id="prMount" class="pr-mount"><div class="vacio">Cargando…</div></div>');
    const cerrar = () => { d.remove(); onClose && onClose(); };
    d.addEventListener('click', e => { if (e.target.closest('[data-cerrar]')) cerrar(); });
    if (window.PRACTICA) window.PRACTICA.jugar({ api, mount: d.querySelector('#prMount'), alumno: alumnoId, curso: cursoId, nombre, onCerrar: cerrar });
    else d.querySelector('#prMount').innerHTML = '<div class="vacio">No se pudo cargar la práctica.</div><button class="btn sec" data-cerrar>Cerrar</button>';
  }
  // 🎙️ Dictar a Libretín: hablas, Libretín ordena (asistencia, notas, bitácora y tareas), revisas y guardas
  function tDictar(T, D) {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition, EST = { P: '✅ Presente', T: '⏰ Tardanza', F: '❌ Falta', J: '📄 Justificada' };
    const MIME = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'].find(m => window.MediaRecorder && MediaRecorder.isTypeSupported(m)) || '';
    const puedeGrabar = !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder && MIME);
    const EJ = ['Hoy faltaron Diego y Camila, Mateo llegó tarde y los demás estuvieron presentes.', `En ${D.cursos[1]?.nombre || 'Matemática'}, práctica de fracciones: ${D.alumnos.slice(0, 3).map((a, i) => a.nombres.split(' ')[0] + ' ' + (D.aula.escala === 'vigesimal' ? [18, 15, 12][i] : ['AD', 'A', 'B'][i])).join(', ')}.`, `${D.alumnos[0]?.nombres.split(' ')[0] || 'Ana'} ayudó a sus compañeros a entender el tema. ${D.alumnos[1]?.nombres.split(' ')[0] || 'Luis'} interrumpió varias veces la clase.`, `Tarea de ${D.cursos[0]?.nombre || 'Comunicación'} para el viernes: leer el cuento y dibujar la parte favorita.`];
    T.innerHTML = `<div class="card dictar"><div class="fila" style="align-items:flex-start"><img src="/libretin.svg" alt="" style="width:64px"><div style="flex:1"><h3 style="margin:0">🎙️ Dicta y yo lo ordeno</h3><p class="muted small" style="margin:4px 0 0">Cuéntame lo que pasó en clase como se lo contarías a un colega: asistencia, notas, conducta, logros y tareas. Yo lo ordeno y tú revisas antes de guardar.</p></div></div>
<div class="fila" style="margin:12px 0 6px"><label style="margin:0">Fecha</label><input type="date" id="dFecha" value="${hoy()}" style="width:auto"></div>
<div class="mic-zona"><button class="mic" id="dMic" type="button" ${(puedeGrabar || SR) ? '' : 'disabled'}>🎙️</button><div class="small muted" id="dEstado">${puedeGrabar ? 'Toca el micrófono, cuenta lo que pasó y vuelve a tocar para terminar. Libretín escucha mejor los nombres.' : SR ? 'Toca el micrófono y habla. Vuelve a tocar para terminar.' : 'Tu navegador no tiene dictado: escribe abajo o usa el micrófono de tu teclado 🎤.'}</div></div>
<textarea id="dTexto" rows="5" placeholder="Ej: Hoy faltaron Diego y Camila, Mateo llegó tarde. En Matemática: María 18, Luis 15. Sebastián ayudó a sus compañeros."></textarea>
<details style="margin:6px 0"><summary class="small" style="cursor:pointer">💡 Ejemplos de lo que puedes decir</summary>${EJ.map(e => `<button type="button" class="chip ej" data-ej="${esc(e)}" style="margin:4px 4px 0 0;cursor:pointer;text-align:left">${esc(e)}</button>`).join('')}</details>
<button class="btn" id="dOrdenar" style="width:100%;margin-top:8px">✨ Ordenar con Libretín</button></div><div id="dProp"></div>`;
    const tx = $('#dTexto'), est = $('#dEstado');
    T.querySelectorAll('[data-ej]').forEach(b => b.onclick = () => { tx.value = (tx.value ? tx.value.trim() + ' ' : '') + b.dataset.ej; });
    // ——— Dictado del navegador (respaldo gratis, sin clave). Se reinicia solo porque en el celular se corta tras una pausa. ———
    let rec = null, srActivo = false, finalTxt = '';
    const detenerSR = () => { srActivo = false; try { rec && rec.stop(); } catch (e) {} $('#dMic')?.classList.remove('on'); if (est.isConnected && !/⚠️/.test(est.textContent)) est.textContent = '✅ Listo. Revisa el texto y toca «Ordenar con Libretín».'; };
    const iniciarSR = () => { if (!SR) { est.textContent = '⚠️ Tu navegador no puede dictar. Escribe abajo.'; return; }
      srActivo = true; finalTxt = tx.value ? tx.value.trim() + ' ' : ''; $('#dMic').classList.add('on'); est.textContent = '🔴 Te escucho… habla con calma. Toca el micrófono otra vez para terminar.';
      const arrancar = () => { rec = new SR(); rec.lang = 'es-PE'; rec.continuous = true; rec.interimResults = true; try { rec.maxAlternatives = 1; } catch (e) {}
        rec.onresult = e => { let tmp = ''; for (let i = e.resultIndex; i < e.results.length; i++) { const r = e.results[i]; if (r.isFinal) finalTxt += r[0].transcript.trim() + ' '; else tmp += r[0].transcript; } tx.value = (finalTxt + tmp).replace(/[ \t]+/g, ' ').trimStart(); tx.scrollTop = tx.scrollHeight; };
        rec.onerror = ev => { if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') { srActivo = false; est.textContent = '⚠️ Da permiso al micrófono en tu navegador.'; } else if (ev.error !== 'no-speech' && ev.error !== 'aborted' && est.isConnected) { est.textContent = '🔴 Te sigo escuchando…'; } };
        rec.onend = () => { if (srActivo) { try { rec.start(); } catch (e) { setTimeout(() => { if (srActivo) try { rec.start(); } catch (_) {} }, 350); } } else { rec = null; } };
        try { rec.start(); } catch (e) {} };
      arrancar(); };
    // ——— Dictado con Whisper (oye mejor los nombres propios). Si no hay clave o falla, cae al del navegador. ———
    let mr = null, grabando = false, stream = null, chunks = [];
    const pararGrab = () => { grabando = false; try { mr && mr.state !== 'inactive' && mr.stop(); } catch (e) {} $('#dMic')?.classList.remove('on'); };
    const subirAudio = async blob => { est.textContent = '📝 Transcribiendo tu voz…';
      const b64 = await new Promise((ok, no) => { const fr = new FileReader(); fr.onload = () => ok(fr.result); fr.onerror = () => no(new Error('audio')); fr.readAsDataURL(blob); });
      try { const r = await api('dictado/transcribir', { aula_id: D.aula.id, audio: b64 });
        tx.value = (tx.value ? tx.value.trim() + ' ' : '') + (r.text || ''); tx.scrollTop = tx.scrollHeight;
        est.textContent = r.text ? '✅ Listo. Revisa el texto y toca «Ordenar con Libretín».' : '🤔 No te escuché bien. Acércate al micrófono e intenta de nuevo.';
      } catch (e) { const msg = String((e && e.message) || e || '');
        if (msg.includes('sin-stt')) { if (SR) { est.textContent = 'Usando el dictado del navegador…'; return iniciarSR(); } est.textContent = '⚠️ La transcripción por voz no está activada. Escribe abajo.'; return; }
        est.textContent = '⚠️ ' + (msg.slice(0, 80) || 'No pude transcribir') + (SR ? ' Probando con el navegador…' : ''); if (SR) iniciarSR(); } };
    const iniciarGrab = async () => { try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch (e) { est.textContent = '⚠️ Da permiso al micrófono.'; return SR && iniciarSR(); }
      chunks = []; try { mr = new MediaRecorder(stream, MIME ? { mimeType: MIME, audioBitsPerSecond: 32000 } : undefined); } catch (e) { try { stream.getTracks().forEach(t => t.stop()); } catch (_) {} return SR ? iniciarSR() : (est.textContent = '⚠️ Tu navegador no graba audio.'); }
      mr.ondataavailable = ev => { if (ev.data && ev.data.size) chunks.push(ev.data); };
      mr.onstop = () => { try { stream.getTracks().forEach(t => t.stop()); } catch (e) {} const blob = new Blob(chunks, { type: MIME || 'audio/webm' }); if (blob.size > 400) subirAudio(blob); else est.textContent = '🤔 No grabé nada. Intenta otra vez.'; };
      grabando = true; $('#dMic').classList.add('on'); est.textContent = '🔴 Grabando… habla con calma y natural. Toca otra vez para terminar.'; mr.start();
      setTimeout(() => { if (grabando) pararGrab(); }, 240000); };
    $('#dMic').onclick = () => { if (grabando) return pararGrab(); if (srActivo) return detenerSR(); if (puedeGrabar) return iniciarGrab(); if (SR) return iniciarSR(); est.textContent = '⚠️ Tu navegador no puede dictar. Escribe abajo.'; };
    $('#dOrdenar').onclick = async ev => { if (srActivo) detenerSR(); if (grabando) pararGrab(); await conBoton(ev.target, async () => {
      const P = await api('dictado/interpretar', { aula_id: D.aula.id, texto: tx.value, fecha: $('#dFecha').value }); pintar(P); }); };
    function pintar(P) {
      const Z = $('#dProp'), vacio = !P.asistencia.length && !P.notas.length && !P.bitacora.length && !P.tareas.length && !P.demas_presentes;
      Z.innerHTML = `<div class="card" style="margin-top:12px"><div class="fila entre"><h3 style="margin:0">📋 Esto entendí ${P.motor === 'basico' ? '<span class="chip">modo básico</span>' : ''}</h3><small class="muted">${fmtF(P.fecha)}</small></div>
${P.dudas.length ? `<div class="aviso-dudas">🤔 ${P.dudas.map(esc).join('<br>🤔 ')}</div>` : ''}
${P.asistencia.length || P.demas_presentes ? `<h4>✅ Asistencia</h4><div class="lista">${P.asistencia.map((x, i) => `<div><b style="flex:1">${esc(x.nombre)}</b><select data-k="asistencia" data-i="${i}" data-c="estado">${Object.entries(EST).map(([k, t]) => `<option value="${k}" ${k === x.estado ? 'selected' : ''}>${t}</option>`).join('')}</select><button class="btn sec sm" data-quitar="asistencia" data-i="${i}">✕</button></div>`).join('')}${P.demas_presentes ? `<div><label class="chk" style="margin:0"><input type="checkbox" data-demas ${P.demas_presentes ? 'checked' : ''}> Marcar a los demás (${P.presentes}) como presentes</label></div>` : ''}</div>` : ''}
${P.notas.length ? `<h4>📊 Notas</h4><div class="lista">${P.notas.map((x, i) => `<div style="flex-wrap:wrap"><b style="flex:1;min-width:140px">${esc(x.nombre)}</b><small class="muted">${esc(x.curso)} · <input data-k="notas" data-i="${i}" data-c="evaluacion" value="${esc(x.evaluacion)}" style="width:160px;padding:4px 8px"></small><input data-k="notas" data-i="${i}" data-c="valor" value="${esc(x.valor)}" style="width:64px;text-align:center;font-weight:800"><button class="btn sec sm" data-quitar="notas" data-i="${i}">✕</button></div>`).join('')}</div>` : ''}
${P.bitacora.length ? `<h4>📒 Bitácora</h4><div class="lista">${P.bitacora.map((x, i) => `<div style="flex-wrap:wrap;align-items:flex-start"><div style="flex:1;min-width:200px"><b>${esc(x.nombre)}</b> <span class="chip">${x.tipo === 'logro' ? '🌟 Logro' : x.tipo === 'conducta' ? '⚠️ Conducta' : esc(x.tipo)}</span><textarea data-k="bitacora" data-i="${i}" data-c="texto" rows="2" style="margin-top:4px">${esc(x.texto)}</textarea><label class="chk" style="margin:2px 0 0"><input type="checkbox" data-k="bitacora" data-i="${i}" data-c="visible_padre" ${x.visible_padre ? 'checked' : ''}> Lo ve la familia</label></div><button class="btn sec sm" data-quitar="bitacora" data-i="${i}">✕</button></div>`).join('')}</div>` : ''}
${P.tareas.length ? `<h4>📝 Tareas</h4><div class="lista">${P.tareas.map((x, i) => `<div style="flex-wrap:wrap;align-items:flex-start"><div style="flex:1;min-width:200px"><input data-k="tareas" data-i="${i}" data-c="titulo" value="${esc(x.titulo)}" style="font-weight:700"><small class="muted">${esc(x.curso || 'Sin curso')} · entrega <input type="date" data-k="tareas" data-i="${i}" data-c="entrega" value="${esc(x.entrega)}" style="width:auto;padding:2px 6px"></small><div class="small">${esc(x.descripcion)}</div></div><button class="btn sec sm" data-quitar="tareas" data-i="${i}">✕</button></div>`).join('')}</div>` : ''}
${vacio ? '<p class="muted">No encontré datos para guardar. Prueba nombrando a los alumnos y diciendo qué pasó con cada uno.</p>' : `<button class="btn verde" id="dGuardar" style="width:100%;margin-top:12px">💾 Guardar todo</button><p class="small muted" style="text-align:center">Puedes corregir cualquier dato o quitarlo con ✕ antes de guardar.</p>`}</div>`;
      Z.onchange = Z.oninput = e => { const el = e.target; if (el.dataset.demas !== undefined) P.demas_presentes = el.checked; else if (el.dataset.k) P[el.dataset.k][+el.dataset.i][el.dataset.c] = el.type === 'checkbox' ? el.checked : el.value; };
      Z.onclick = async e => { const qb = e.target.closest('[data-quitar]'); if (qb) { P[qb.dataset.quitar].splice(+qb.dataset.i, 1); pintar(P); return; }
        if (e.target.id === 'dGuardar') await conBoton(e.target, async () => { const r = await api('dictado/guardar', { aula_id: D.aula.id, ...P });
          const pl = (n, a, b) => `${n} ${n === 1 ? a : b}`, msg = [r.asistencia && pl(r.asistencia, 'asistencia', 'asistencias'), r.notas && pl(r.notas, 'nota', 'notas'), r.bitacora && pl(r.bitacora, 'registro en la bitácora', 'registros en la bitácora'), r.tareas && pl(r.tareas, 'tarea', 'tareas')].filter(Boolean).join(', ');
          Z.innerHTML = `<div class="card" style="margin-top:12px;text-align:center"><img src="/libretin.svg" alt="" style="width:80px"><h3>¡Listo! Guardé ${esc(msg || 'todo')} ✅</h3><p class="muted small">Las familias con acceso ya ven lo que marcaste como visible.</p><button class="btn sec sm" onclick="document.getElementById('dTexto').focus()">🎙️ Dictar otra cosa</button></div>`; tx.value = '';
          try { const v = new SpeechSynthesisUtterance('Listo, guardé ' + (msg || 'todo')); v.lang = 'es-PE'; speechSynthesis.speak(v); } catch (x) {} }); };
    }
  }
  // 📸 Corregir con Libretín: clave + criterio del docente + calibración; foto calificada al lado
  const fotoExamen = (file, tapar) => new Promise((ok, no) => { const r = new FileReader(); r.onerror = () => no(new Error('No se pudo leer la foto')); r.onload = () => { const im = new Image(); im.onerror = () => no(new Error('Foto no válida')); im.onload = () => {
    const k = Math.min(1, 1600 / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k); const g = c.getContext('2d'); g.drawImage(im, 0, 0, c.width, c.height);
    if (tapar) { g.fillStyle = '#111'; g.fillRect(0, 0, c.width, Math.round(c.height * 0.1)); g.fillStyle = '#fff'; g.font = `bold ${Math.round(c.height * 0.025)}px sans-serif`; g.fillText('🙈 nombre oculto', 16, Math.round(c.height * 0.06)); }
    ok(c.toDataURL('image/jpeg', 0.82)); }; im.src = r.result; }; r.readAsDataURL(file); });
  const MODO = { revision: '👀 Revisión', rapido: '⚡ Modo rápido' };
  async function tCorregir(T, D, vista) {
    T.oninput = null; scrollTo(0, 0);
    if (vista?.examen) return verExamen(T, D, vista.examen); if (vista?.editar !== undefined) return editarExamen(T, D, vista.editar); if (vista?.corr) return verCorreccion(T, D, vista.corr);
    const R = await api('examenes?aula=' + D.aula.id); if (!T.isConnected) return;
    T.innerHTML = `<div class="card"><div class="fila"><img src="/libretin.svg" alt="" style="width:60px"><div style="flex:1"><h3 style="margin:0">📸 Corregir con Libretín</h3><p class="small muted" style="margin:4px 0 0">Toma foto del examen y yo propongo la nota pregunta por pregunta, <b>con tu criterio</b>. Tú revisas, ajustas si hace falta y confirmas.</p></div></div>
${R.ia ? '' : '<p class="aviso-dudas">La IA se está activando: mientras tanto puedes corregir a mano y la nota pasa igual al registro.</p>'}<button class="btn" data-nuevo style="margin-top:10px">➕ Nuevo examen</button></div>
${R.examenes.map(e => `<div class="card" style="margin-top:10px"><div class="fila entre"><div><b>${esc(e.titulo)}</b><br><small class="muted">${esc(e.curso || '')} · ${e.clave.length} preguntas · ${e.total} pts</small></div><span class="chip">${MODO[e.modo]}</span></div>
${e.porPublicar ? `<div class="small" style="color:#b45309;margin-top:6px">📤 ${e.porPublicar} listo(s) para registrar y publicar</div>` : ''}<div class="small" style="margin:8px 0">✅ ${e.confirmadas} corregidos${e.coincidencia != null ? ` · Coincidencia de Libretín contigo: <b>${e.coincidencia} %</b>` : ''}</div>
<div class="fila" style="margin-top:10px"><button class="btn sm" data-ver="${e.id}">📸 Corregir</button><button class="btn sec sm" data-editar="${e.id}">✏️ Clave y criterio</button></div></div>`).join('') || '<div class="card vacio" style="margin-top:10px">Crea tu primer examen: pon la clave y tu forma de evaluar.</div>'}`;
    T.onclick = e => { const g = s => e.target.closest(s); if (g('[data-nuevo]')) tCorregir(T, D, { editar: null }); if (g('[data-ver]')) tCorregir(T, D, { examen: +g('[data-ver]').dataset.ver }); if (g('[data-editar]')) tCorregir(T, D, { editar: +g('[data-editar]').dataset.editar }); };
  }
  async function editarExamen(T, D, id) {
    const E0 = id ? (await api('examen?id=' + id)).examen : { titulo: '', curso_id: D.cursos[0]?.id, clave: [{ pregunta: '', respuesta: '', puntos: 4 }], perfil: { procedimiento: 50, ortografia: 0, caligrafia: 0, parcial: true, letra: 'flexible' } };
    const P = E0.perfil, sel = (n, op, v) => `<select data-p="${n}">${op.map((t, i) => `<option value="${i}" ${+v === i ? 'selected' : ''}>${t}</option>`).join('')}</select>`;
    const LET = k => String.fromCharCode(65 + k);
    const filas = () => E0.clave.map((p, i) => {
      const tiene = Array.isArray(p.opciones) && p.opciones.length;
      const resp = tiene
        ? `<div style="display:grid;gap:4px;margin:2px 0">${p.opciones.map((o, k) => { const ok = k === p.correcta; return `<div class="fila" style="gap:6px;align-items:center;background:${ok ? '#f0fdf4' : '#fff'};border:1px solid ${ok ? '#16a34a' : 'var(--bd)'};border-radius:8px;padding:3px 6px"><input type="radio" name="corr${i}" ${ok ? 'checked' : ''} data-correcta="${i}" data-k="${k}" title="Marcar como correcta" style="width:auto"><span style="font-weight:800;min-width:20px;text-align:center;color:${ok ? '#16a34a' : '#64748b'}">${LET(k)}</span><input data-op="${i}" data-k="${k}" value="${esc(o)}" placeholder="Alternativa ${LET(k)}" style="flex:1;${ok ? 'color:#166534;font-weight:700' : ''}">${ok ? '<span style="color:#16a34a;font-weight:800">✓</span>' : ''}<button class="btn sec sm" data-quitop="${i}:${k}" title="Quitar alternativa">✕</button></div>`; }).join('')}<div><button class="btn sec sm" data-masop="${i}">➕ Alternativa</button> <span class="small muted">Marca el círculo de la correcta → se pinta verde con su letra (${LET(p.correcta >= 0 ? p.correcta : 0)})</span></div></div>`
        : `<div style="display:flex;gap:6px;align-items:stretch">${(m => m ? `<span title="Alternativa correcta" style="display:grid;place-items:center;min-width:36px;background:#16a34a;color:#fff;font-weight:800;border-radius:8px;font-size:15px">${m[1].toUpperCase()}</span>` : '')(String(p.respuesta || '').match(/^\s*([A-Da-d])\s*[)\.\-]/))}<input data-c="respuesta" data-i="${i}" value="${esc(p.respuesta)}" placeholder="✅ Respuesta correcta" style="flex:1;border-color:#16a34a;background:#f0fdf4;color:#166534;font-weight:600"></div><div><button class="btn sec sm" data-aops="${i}">🔤 Es selección simple (A, B, C…)</button></div>`;
      return `<div class="preg"><b>P${i + 1}</b><div style="flex:1;display:grid;gap:4px"><input data-c="pregunta" data-i="${i}" value="${esc(p.pregunta)}" placeholder="Pregunta (opcional)">${resp}<input data-c="criterio" data-i="${i}" value="${esc(p.criterio || '')}" placeholder="Rúbrica (opcional): ej. la mitad si falta el procedimiento"></div><input data-c="puntos" data-i="${i}" type="number" min="0" step="0.5" value="${p.puntos}" style="width:70px" title="Puntos"><button class="btn sec sm" data-quitar="${i}">✕</button></div>`;
    }).join('');
    T.innerHTML = `<div class="card"><button class="btn sec sm" data-volver>← Volver</button><h3>${id ? '✏️ Clave y criterio' : '➕ Nuevo examen'}</h3>
<label>Nombre del examen</label><input id="eTit" value="${esc(E0.titulo)}" placeholder="Ej: Práctica de fracciones"><label>Curso</label><select id="eCur">${D.cursos.map(c => `<option value="${c.id}" ${c.id === E0.curso_id ? 'selected' : ''}>${esc(c.nombre)}</option>`).join('')}</select>
<div class="card" style="background:#f0f9ff;margin:12px 0"><b>✨ ¿Ya tienes el examen? Lo lleno por ti</b><p class="small muted" style="margin:4px 0">Pega el texto del examen, o sube una foto / archivo de texto (.txt), y leo el título y las preguntas para rellenar la clave automáticamente. Luego solo revisa.</p>
<textarea id="eTextoClave" rows="4" placeholder="Pega aquí el examen: preguntas, alternativas y respuestas…"></textarea>
<div class="fila" style="margin-top:8px;gap:8px;flex-wrap:wrap"><button class="btn" data-leertexto type="button">✨ Leer del texto</button><label class="btn sec" style="margin:0;cursor:pointer">📷 Foto o archivo<input type="file" accept="image/*,.txt,text/plain" capture="environment" id="eFotoClave" hidden></label></div></div>
<h4>🔑 Clave y puntaje</h4><div id="eFilas">${filas()}</div><button class="btn sec sm" data-mas>➕ Agregar pregunta</button> <span class="small muted" id="eTotal"></span>
<h4 style="margin-top:16px">🧑‍🏫 Mi forma de evaluar</h4>
<label>¿Qué vale más? <span class="small muted">(Resultado ⟷ Procedimiento)</span></label><input type="range" min="0" max="100" step="10" data-p="procedimiento" value="${P.procedimiento}">
<label>✏️ ¿La ortografía resta?</label>${sel('ortografia', ['No resta', 'Resta un poco', 'Sí resta'], P.ortografia)}
<label>✍️ ¿La caligrafía cuenta? <span class="small muted">(letra clara, orden y limpieza)</span></label>${sel('caligrafia', ['No cuenta', 'Cuenta un poco', 'Cuenta bastante'], P.caligrafia)}
<label>½ ¿Das puntaje parcial?</label>${sel('parcial', ['No: completo o cero', 'Sí, doy puntos parciales'], P.parcial ? 1 : 0)}
<label>🔍 Con la letra difícil de leer soy…</label>${sel('letra', ['Flexible (interpreta con buena fe)', 'Estricto (si no se lee, no vale)'], P.letra === 'estricto' ? 1 : 0)}
<button class="btn" data-guardar style="width:100%;margin-top:14px">💾 Guardar examen</button>${id ? '<button class="btn rojo sm" data-borrar style="margin-top:10px">🗑️ Borrar examen</button>' : ''}</div>`;
    const total = () => { $('#eTotal').textContent = 'Total: ' + E0.clave.reduce((s, p) => s + (+p.puntos || 0), 0) + ' pts'; }; total();
    T.oninput = e => { const el = e.target;
      if (el.dataset.c) { E0.clave[+el.dataset.i][el.dataset.c] = el.value; total(); return; }
      if (el.dataset.op != null) { const i = +el.dataset.op, k = +el.dataset.k; (E0.clave[i].opciones ||= [])[k] = el.value; if (E0.clave[i].correcta === k) E0.clave[i].respuesta = LET(k) + ') ' + el.value; } };
    const aplicarLeido = r => { if (!r.preguntas || !r.preguntas.length) { toast('No encontré preguntas. Revisa el texto o la foto.'); return; }
      E0.clave = r.preguntas.map(p => ({ ...p, puntos: p.puntos || Math.round(20 / r.preguntas.length * 2) / 2 })); if (r.titulo && !$('#eTit').value) $('#eTit').value = r.titulo; $('#eFilas').innerHTML = filas(); total(); toast(`✅ Leí ${r.preguntas.length} pregunta${r.preguntas.length === 1 ? '' : 's'}: revisa las respuestas y el puntaje`); };
    const leerDe = async payload => { try { const r = await api('examen/leer', { aula_id: D.aula.id, ...payload }); aplicarLeido(r); } catch (er) { toast('⚠️ ' + er.message); } };
    $('#eFotoClave').onchange = async e => { const f = e.target.files[0]; if (!f) return; e.target.value = '';
      if (/text\/|\.txt$/i.test((f.type || '') + ' ' + f.name)) { toast('📄 Leyendo el documento…'); let t = ''; try { t = await f.text(); } catch (x) {} if (!t.trim()) return toast('No pude leer ese archivo'); await leerDe({ texto: t }); }
      else { toast('📷 Leyendo las preguntas…'); await leerDe({ foto: await fotoExamen(f) }); } };
    T.onclick = async e => { const g = s => e.target.closest(s);
      if (g('[data-volver]')) return tCorregir(T, D);
      if (g('[data-leertexto]')) { const txt = $('#eTextoClave').value.trim(); if (!txt) return toast('Primero pega el texto del examen'); return conBoton(g('[data-leertexto]'), async () => { await leerDe({ texto: txt }); }); }
      const rad = g('[data-correcta]'); if (rad) { const i = +rad.dataset.correcta, k = +rad.dataset.k; E0.clave[i].correcta = k; E0.clave[i].respuesta = LET(k) + ') ' + (E0.clave[i].opciones[k] || ''); $('#eFilas').innerHTML = filas(); total(); return; }
      const ao = g('[data-aops]'); if (ao) { const i = +ao.dataset.aops; E0.clave[i].opciones = ['', '', '']; E0.clave[i].correcta = 0; E0.clave[i].respuesta = ''; $('#eFilas').innerHTML = filas(); total(); return; }
      const mo = g('[data-masop]'); if (mo) { const i = +mo.dataset.masop; (E0.clave[i].opciones ||= []).push(''); $('#eFilas').innerHTML = filas(); total(); return; }
      const qo = g('[data-quitop]'); if (qo) { const [i, k] = qo.dataset.quitop.split(':').map(Number); E0.clave[i].opciones.splice(k, 1);
        if (!E0.clave[i].opciones.length) { delete E0.clave[i].opciones; delete E0.clave[i].correcta; E0.clave[i].respuesta = ''; }
        else { if (E0.clave[i].correcta >= E0.clave[i].opciones.length) E0.clave[i].correcta = 0; E0.clave[i].respuesta = LET(E0.clave[i].correcta) + ') ' + (E0.clave[i].opciones[E0.clave[i].correcta] || ''); }
        $('#eFilas').innerHTML = filas(); total(); return; }
      if (g('[data-mas]')) { E0.clave.push({ pregunta: '', respuesta: '', puntos: 2 }); $('#eFilas').innerHTML = filas(); total(); }
      if (g('[data-quitar]')) { E0.clave.splice(+g('[data-quitar]').dataset.quitar, 1); $('#eFilas').innerHTML = filas(); total(); }
      if (g('[data-borrar]') && confirm('¿Borrar este examen y sus correcciones? (las notas ya pasadas al registro se quedan)')) { await api('examen-borrar', { id }); tCorregir(T, D); }
      if (g('[data-guardar]')) await conBoton(g('[data-guardar]'), async () => { const v = n => T.querySelector(`[data-p="${n}"]`).value;
        const r = await api('examen', { id, aula_id: D.aula.id, curso_id: +$('#eCur').value, titulo: $('#eTit').value, clave: E0.clave, perfil: { procedimiento: +v('procedimiento'), ortografia: +v('ortografia'), caligrafia: +v('caligrafia'), parcial: v('parcial') === '1', letra: v('letra') === '1' ? 'estricto' : 'flexible' } });
        toast('✅ Examen guardado'); tCorregir(T, D, { examen: r.id }); }); };
  }
  async function verExamen(T, D, id) {
    const R = await api('examen?id=' + id), X = R.examen, hechos = new Set(R.correcciones.filter(c => c.estado === 'confirmada').map(c => c.alumno_id)); if (!T.isConnected) return;
    T.innerHTML = `<div class="card"><button class="btn sec sm" data-volver>← Mis exámenes</button><h3 style="margin-bottom:2px">📸 ${esc(X.titulo)}</h3><small class="muted">${X.clave.length} preguntas · ${X.total} pts · ${MODO[X.modo]}${X.coincidencia != null ? ` · coincidencia ${X.coincidencia} %` : ''}</small>
<div class="modo-caja ${X.modo}">${X.modo === 'rapido' ? '⚡ <b>Modo rápido:</b> coincido contigo más del 90 %. Revisa solo lo que marque como dudoso 🤔.' : '👀 <b>Revisión:</b> yo propongo los puntos y tú confirmas o corriges. Cada corrección tuya me afina.'}</div>
${X.confirmadas || X.pendientes ? `<div class="pub-caja"><div class="small"><b>${X.confirmadas}</b> confirmados · <b>${X.pendientes}</b> en borrador · <b>${X.publicadas}</b> publicados</div>
${X.porPublicar ? `<button class="btn verde" data-publicar style="width:100%;margin-top:8px">📤 Registrar y publicar (${X.porPublicar})</button><p class="small muted" style="margin:4px 0 0">Las notas pasan al registro con el nombre de cada alumno y cada familia ve el examen corregido de su hijo.${X.pendientes ? ` ⚠️ Aún hay ${X.pendientes} en borrador (se publican cuando los confirmes).` : ''}</p>` : X.publicadas ? '<p class="small" style="margin:6px 0 0">✅ Todo lo confirmado ya está publicado.</p>' : ''}</div>` : ''}
<label>Alumno</label><select id="cAl">${D.alumnos.slice().sort((a, b) => hechos.has(a.id) - hechos.has(b.id)).map(a => `<option value="${a.id}">${hechos.has(a.id) ? '✅ ' : ''}${esc(a.apellidos ? a.apellidos + ', ' + a.nombres : a.nombres)}</option>`).join('')}</select>
<label>Fotos del examen (hasta 4 páginas) — Libretín las corrige TODAS juntas, en orden</label>
<div id="cThumbs" class="fila" style="flex-wrap:wrap;gap:8px;margin:4px 0"></div>
<input type="file" accept="image/*" capture="environment" id="cFotos" multiple hidden>
<label class="chk"><input type="checkbox" id="cTapar" checked> 🙈 Tapar la franja de arriba (donde va el nombre) para que la IA no lo vea</label>
<p class="small muted">📐 Toma una foto por página (de frente, buena luz, hoja completa). Agrega hasta 4 y se evalúan como un solo examen.</p><button class="btn" id="cIr" style="width:100%">✨ Corregir con Libretín</button></div>
${R.correcciones.length ? `<div class="card" style="margin-top:10px"><h4 style="margin-top:0">📋 Corregidos</h4><div class="lista">${R.correcciones.map(c => `<div><b style="flex:1">${esc(c.nombres)} ${esc(c.apellidos || '')}</b>${c.estado === 'confirmada' ? `<span class="chip bajo">${esc(c.nota)}</span><span class="chip ${c.publicado ? 'bajo' : ''}">${c.publicado ? '📤 Publicado' : '✅ Confirmado'}</span>` : `<span class="chip medio">💾 Borrador</span>`}<button class="btn sec sm" data-c="${c.id}">Ver</button></div>`).join('')}</div></div>` : ''}`;
    let capFotos = []; const cFotos = $('#cFotos'), cThumbs = $('#cThumbs');
    const pintarThumbs = () => { cThumbs.innerHTML = capFotos.map((c, i) => `<div style="position:relative"><img src="${c.url}" style="width:72px;height:72px;object-fit:cover;border-radius:8px;border:1px solid var(--bd)"><button class="btn rojo sm" data-quitafoto="${i}" style="position:absolute;top:-8px;right:-8px;padding:1px 7px;border-radius:50%">✕</button><span style="position:absolute;bottom:2px;left:2px;background:#0009;color:#fff;font-size:10px;padding:0 5px;border-radius:6px">Pág ${i + 1}</span></div>`).join('') + (capFotos.length < 4 ? `<button class="btn sec" data-addfoto type="button" style="width:72px;height:72px;line-height:1.1">📷<br><span style="font-size:10px">${capFotos.length ? 'Agregar' : 'Tomar foto'}</span></button>` : ''); };
    pintarThumbs();
    cFotos.onchange = () => { for (const f of [...cFotos.files]) { if (capFotos.length >= 4) break; capFotos.push({ file: f, url: URL.createObjectURL(f) }); } cFotos.value = ''; pintarThumbs(); };
    T.onclick = async e => { const g = s => e.target.closest(s); if (g('[data-volver]')) return tCorregir(T, D); if (g('[data-c]')) return tCorregir(T, D, { corr: +g('[data-c]').dataset.c });
      if (g('[data-addfoto]')) { cFotos.click(); return; }
      const qf = g('[data-quitafoto]'); if (qf) { const i = +qf.dataset.quitafoto; try { URL.revokeObjectURL(capFotos[i].url); } catch (x) {} capFotos.splice(i, 1); pintarThumbs(); return; }
      if (g('[data-publicar]')) { if (!confirm(`¿Registrar y publicar ${X.porPublicar} examen(es)? Las notas pasan a tu registro y las familias verán el examen corregido.`)) return;
        await conBoton(g('[data-publicar]'), async () => { const r = await api('examen/publicar', { id }); toast(`📤 ¡Listo! ${r.publicadas} notas registradas y publicadas para las familias`); tCorregir(T, D, { examen: id }); }); return; }
      if (e.target.id === 'cIr') await conBoton(e.target, async () => { const fs_ = capFotos.map(c => c.file); if (!fs_.length) throw new Error('Agrega al menos una foto del examen (botón 📷)');
        e.target.textContent = '⏳ Libretín está corrigiendo…'; const fotos = []; for (const f of fs_) fotos.push(await fotoExamen(f, $('#cTapar').checked));
        const r = await api('correccion', { examen_id: id, alumno_id: +$('#cAl').value, fotos }); if (r.error) toast('⚠️ ' + r.error); tCorregir(T, D, { corr: r.id }); }); };
  }
  async function verCorreccion(T, D, cid) {
    const C = await api('correccion?id=' + cid), cal = false, ia = C.ia?.preguntas || [], fin = C.final; if (!T.isConnected) return;
    const bor = C.borrador, val = n => { const d = bor?.puntos?.find(x => x.n === n); if (d && d.puntos !== '') return d.puntos; const f = fin?.find(x => x.n === n), x = ia.find(x => x.n === n); return f ? f.puntos : cal || !x ? '' : x.puntos; };
    const comDe = n => bor?.puntos?.find(x => x.n === n)?.comentario ?? fin?.find(z => z.n === n)?.comentario ?? '';
    T.innerHTML = `<div class="card"><button class="btn sec sm" data-volver>← ${esc(C.examen.titulo)}</button><h3 style="margin-bottom:0">${esc(C.alumno.nombres)} ${esc(C.alumno.apellidos || '')}</h3>
${cal ? `<div class="modo-caja calibracion">🎯 <b>Calibración ${C.confirmadas + 1} de ${C.calibrar}:</b> pon tú los puntos de cada pregunta. Si quieres, deja una nota de por qué (ej. «sin procedimiento, la mitad»): así aprendo tu criterio.</div>` : C.estado !== 'confirmada' ? `<div class="modo-caja ${C.modo}">${C.modo === 'rapido' ? '⚡ Revisa sobre todo lo marcado con 🤔.' : '👀 Revisa mi propuesta y corrige lo que haga falta.'}</div>` : ''}
<div class="corr"><div class="corr-foto"><canvas id="cCan"></canvas>${C.fotos.length > 1 ? `<div class="fila" style="margin-top:6px">${C.fotos.map(i => `<button class="btn sec sm" data-pag="${i}">Pág. ${i + 1}</button>`).join('')}</div>` : ''}<a class="btn sec sm" id="cBajar" download="examen-corregido.jpg" style="margin-top:6px">⬇️ Descargar${C.fotos.length > 1 ? ' esta página' : ' corregido'}</a>${C.fotos.length > 1 ? `<button class="btn sm" data-bajartodo style="margin-top:6px">⬇️ Descargar las ${C.fotos.length} páginas en un archivo</button>` : ''}</div>
<div class="corr-datos">${C.examen.clave.map(p => { const x = ia.find(z => z.n === p.n) || {}, f = fin?.find(z => z.n === p.n); return `<div class="preg-c ${x.dudosa && !cal ? 'duda' : ''}"><div class="fila entre"><b>P${p.n}${x.dudosa && !cal ? ' 🤔' : ''}</b><span><input type="number" min="0" max="${p.puntos}" step="0.5" data-n="${p.n}" value="${val(p.n)}" style="width:64px;text-align:center;font-weight:800"> / ${p.puntos}</span></div>
<div class="small">✅ ${esc(p.respuesta || '—')}</div>${x.leido ? `<div class="small">📝 Escribió: «${esc(x.leido)}»</div>` : ''}${!cal && x.comentario ? `<div class="small muted">🤖 ${esc(x.comentario)}</div>` : ''}
<input data-com="${p.n}" placeholder="Tu nota (opcional)" value="${esc(comDe(p.n))}" style="margin-top:4px;padding:6px 8px;font-size:.9rem"></div>`; }).join('')}
<div class="total-corr">Nota: <b id="cNota">–</b> <small id="cPts"></small></div>
<label>🌟 Lo que hizo bien</label><textarea id="cLog" rows="2">${esc(bor?.retro?.logros || C.retro?.logros || (cal ? '' : C.ia?.retro?.logros || ''))}</textarea><label>📌 Qué debe reforzar</label><textarea id="cMej" rows="2">${esc(bor?.retro?.mejorar || C.retro?.mejorar || (cal ? '' : C.ia?.retro?.mejorar || ''))}</textarea>
${C.estado === 'confirmada' ? `<p class="small muted">✅ Confirmado${C.publicado ? ' y publicado' : ' (falta «Registrar y publicar»)'}${C.coincidencia != null ? ` · Libretín coincidió ${C.coincidencia} % contigo` : ''}. Puedes corregir y volver a confirmar.</p>` : ''}
<p class="small muted" id="cBor" style="text-align:center;margin:8px 0 0">${bor ? '💾 Borrador recuperado: sigue donde te quedaste.' : '💾 Lo que escribes se guarda solo como borrador.'}</p>
<button class="btn verde" id="cOk" style="width:100%;margin-top:6px">✅ Confirmar este examen</button></div></div></div>`;
    const tot = C.examen.total, escala = D.aula.escala, nota = p => { const r = tot ? p / tot : 0; return escala === 'vigesimal' ? (Math.round(r * 200) / 10).toString() : r >= 0.9 ? 'AD' : r >= 0.7 ? 'A' : r >= 0.55 ? 'B' : 'C'; };
    let pag = 0; const img = new Image(), can = $('#cCan');
    const pts = () => C.examen.clave.map(p => ({ n: p.n, puntos: +(T.querySelector(`[data-n="${p.n}"]`).value || 0), max: p.puntos, comentario: T.querySelector(`[data-com="${p.n}"]`).value }));
    // pinta una página (im) en un lienzo cualquiera (cv), con las marcas de esa página; devuelve el puntaje total
    function dibujarPag(cv, im, p) { const w = Math.min(im.width, 1100), k = w / im.width; cv.width = w; cv.height = Math.round(im.height * k); const g = cv.getContext('2d'); g.drawImage(im, 0, 0, cv.width, cv.height);
      const P = pts(), lleno = P.every(q => T.querySelector(`[data-n="${q.n}"]`).value !== ''), s = P.reduce((a, b) => a + b.puntos, 0);
      g.textAlign = 'center'; const enPag = ia.filter(x => (x.pagina || 1) - 1 === p), sinY = P.filter(q => !enPag.find(x => x.n === q.n && x.y > 0));
      P.forEach(q => { const x = ia.find(z => z.n === q.n); if (C.fotos.length > 1 && x && (x.pagina || 1) - 1 !== p) return; if (T.querySelector(`[data-n="${q.n}"]`).value === '') return;
        const y = x && x.y > 0 ? x.y * cv.height : (0.15 + 0.8 * (sinY.indexOf(q) + 0.5) / Math.max(1, sinY.length)) * cv.height, r = Math.max(18, cv.width * 0.028), cx = cv.width - r * 2.6;
        const m = q.puntos >= q.max ? '✓' : q.puntos <= 0 ? '✗' : '½'; g.strokeStyle = g.fillStyle = '#dc2626'; g.lineWidth = Math.max(3, r * 0.15);
        g.font = `bold ${r * 1.9}px sans-serif`; g.fillText(m, cx, y + r * 0.65); g.font = `bold ${r * 0.85}px sans-serif`; g.fillText(`${q.puntos}/${q.max}`, cx + r * 1.7, y + r * 0.3); });
      if (lleno && p === 0) { const R = Math.max(46, cv.width * 0.085), cx = cv.width - R * 1.25, cy = R * 1.12; g.fillStyle = '#fff'; g.beginPath(); g.arc(cx, cy, R, 0, Math.PI * 2); g.fill(); g.strokeStyle = g.fillStyle = '#dc2626'; g.lineWidth = Math.max(4, R * 0.08);
        g.beginPath(); g.arc(cx, cy, R, 0, Math.PI * 2); g.stroke(); g.font = `bold ${R * (nota(s).length > 2 ? 0.75 : 0.95)}px sans-serif`; g.fillText(nota(s), cx, cy + R * 0.33); }
      return { s, lleno }; }
    function dibujar() { if (!img.complete || !img.width) return; const { s, lleno } = dibujarPag(can, img, pag); $('#cNota').textContent = lleno ? nota(s) : '–'; $('#cPts').textContent = `(${s} de ${tot} pts)`; $('#cBajar').href = can.toDataURL('image/jpeg', 0.88); }
    // ⬇️ arma UN SOLO JPG con TODAS las páginas corregidas, en orden
    async function descargarTodo(btn) { const cvs = []; for (let i = 0; i < C.fotos.length; i++) { const im = new Image(); await new Promise(ok => { im.onload = ok; im.onerror = ok; im.src = `/api/examen-foto/${cid}/${i}?t=${encodeURIComponent(TOK)}`; }); if (!im.width) continue; const c = document.createElement('canvas'); dibujarPag(c, im, i); cvs.push(c); }
      if (!cvs.length) return; const gap = 14, W = Math.max(...cvs.map(c => c.width)), H = cvs.reduce((a, c) => a + c.height, 0) + gap * (cvs.length - 1);
      const out = document.createElement('canvas'); out.width = W; out.height = H; const g = out.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); let y = 0; for (const c of cvs) { g.drawImage(c, 0, y); y += c.height + gap; }
      const a = document.createElement('a'); a.href = out.toDataURL('image/jpeg', 0.9); a.download = `${(C.alumno.nombres || 'examen').replace(/\s+/g, '-')}-corregido.jpg`; a.click(); }
    const cargar = i => { pag = i; img.onload = dibujar; img.src = `/api/examen-foto/${cid}/${i}?t=${encodeURIComponent(TOK)}`; }; cargar(0);
    let tBor; T.oninput = () => { dibujar(); clearTimeout(tBor); $('#cBor').textContent = '✏️ Guardando borrador…';
      tBor = setTimeout(() => api('correccion/borrador', { id: cid, puntos: C.examen.clave.map(p => ({ n: p.n, puntos: T.querySelector(`[data-n="${p.n}"]`).value, comentario: T.querySelector(`[data-com="${p.n}"]`).value })), retro: { logros: $('#cLog').value, mejorar: $('#cMej').value } })
        .then(() => { const e = $('#cBor'); if (e) e.textContent = '💾 Borrador guardado ' + new Date().toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit' }); }).catch(() => { const e = $('#cBor'); if (e) e.textContent = '⚠️ Sin conexión: no cierres esta página'; }), 900); };
    T.onclick = async e => { const g = s => e.target.closest(s); if (g('[data-volver]')) return tCorregir(T, D, { examen: C.examen.id }); if (g('[data-pag]')) cargar(+g('[data-pag]').dataset.pag);
      if (g('[data-bajartodo]')) return conBoton(g('[data-bajartodo]'), () => descargarTodo());
      if (e.target.id === 'cOk') await conBoton(e.target, async () => { const P = pts(); if (C.examen.clave.some(p => T.querySelector(`[data-n="${p.n}"]`).value === '')) throw new Error('Pon los puntos de todas las preguntas');
        const r = await api('correccion/confirmar', { id: cid, puntos: P, retro: { logros: $('#cLog').value, mejorar: $('#cMej').value } });
        const d = modal(`<div style="text-align:center"><img src="/libretin.svg" alt="" style="width:80px"><h2>Nota: ${esc(r.nota)} ✅</h2><p>Confirmado. ${r.pendientes ? `Te faltan <b>${r.pendientes}</b> por confirmar.` : ''} Cuando termines, presiona <b>«📤 Registrar y publicar»</b> para pasar las notas al registro y que las vean las familias.</p>${r.iaPuntaje != null && cal ? `<p class="small">🎯 Yo habría puesto <b>${r.iaPuntaje} de ${r.total}</b> (coincidí ${r.coincidencia} % contigo). ¡Aprendo de tu criterio!</p>` : r.coincidencia != null ? `<p class="small">Coincidí ${r.coincidencia} % contigo.</p>` : ''}
${r.modo === 'rapido' ? '<p class="small">⚡ Modo rápido: coincido contigo más del 90 %. Desde ahora solo revisas lo dudoso.</p>' : ''}<div class="fila" style="justify-content:center"><button class="btn" data-otro>📸 Corregir otro</button><button class="btn sec" data-cerrar>Cerrar</button></div></div>`);
        d.querySelector('[data-otro]').onclick = () => { d.remove(); tCorregir(T, D, { examen: C.examen.id }); }; }); };
  }
  function tAlumnos(T, D) {
    T.innerHTML = `<div class="fila" style="margin-bottom:10px"><button class="btn" data-add>➕ Agregar alumno</button><button class="btn sec" data-lote>📋 Pegar lista</button>${D.alumnos.length ? `<a class="btn sec" href="#/fotochecks/${D.aula.id}">🪪 Fotochecks con QR</a>` : ''}</div>
${YO.facturacion ? `<div class="small" style="background:#ecfeff;border:1px solid #a5f3fc;border-radius:12px;padding:9px 13px;margin-bottom:10px">💳 Tu cuenta tiene <b>${YO.facturacion.alumnos} alumno(s)</b> registrado(s)${YO.facturacion.plan === 'docente' ? ` · incluye ${YO.facturacion.incluidos}, por encima +S/ ${(+YO.facturacion.porAlumno).toFixed(2)} c/u` : ` · S/ ${(+YO.facturacion.porAlumno).toFixed(2)} por alumno${YO.facturacion.tipo === 'instituto' ? ' (instituto)' : ''}`} → <b>S/ ${(+YO.facturacion.mensual).toFixed(2)} al mes</b>${YO.membresia?.gratis ? ' <span class="chip bajo">gratis hasta el 31 de enero</span>' : ''}</div>` : ''}
${D.alumnos.length ? `<div class="card"><div class="lista">${D.alumnos.map(a => `<div>${foto(a)}<div style="flex:1;min-width:0"><a href="#/alumno/${a.id}" style="font-weight:700;text-decoration:none;color:inherit">${esc(a.apellidos + ', ' + a.nombres)}</a><div style="display:flex;flex-wrap:wrap;align-items:center;gap:4px 8px;margin-top:3px"><span class="chip ${a.riesgo?.nivel}">${RIESGO[a.riesgo?.nivel || 'bajo']}</span>${a.codigo_inst ? `<small class="muted" style="font-weight:700">N° ${esc(a.codigo_inst)}</small>` : ''}${a.turno ? `<span class="chip">🕗 ${esc(a.turno)}</span>` : ''}<small class="muted">${a.padres ? `👨‍👩‍👧 ${a.padres} familiar(es)` : '⚠️ Sin familia vinculada'}</small></div></div><button class="btn sec sm" data-inv="${a.id}" title="Invitar a la familia">👨‍👩‍👧</button><button class="btn sec sm" data-ed="${a.id}" title="Editar">✏️</button></div>`).join('')}</div></div>` : '<div class="card vacio">Agrega a tus alumnos (puedes pegar la lista completa de una vez).</div>'}`;
    T.onclick = e => { if (e.target.closest('[data-add]')) editarAlumno(D); if (e.target.closest('[data-lote]')) loteAlumnos(D); const ed = e.target.closest('[data-ed]'); if (ed) editarAlumno(D, D.alumnos.find(a => a.id === +ed.dataset.ed)); const iv = e.target.closest('[data-inv]'); if (iv) invitar(D.alumnos.find(a => a.id === +iv.dataset.inv)); };
  }
  function editarAlumno(D, a = {}) {
    let nuevaFoto = null;
    const nums = (D.alumnos || []).map(x => parseInt(x.codigo_inst, 10)).filter(n => !isNaN(n)), sugCod = a.id ? '' : (nums.length ? String(Math.max(...nums) + 1) : '');
    const codInput = `<input name="codigo_inst" value="${esc(a.codigo_inst || sugCod || '')}" placeholder="501" maxlength="20">`;
    const turnoSel = `<select name="turno">${['', 'mañana', 'tarde', 'noche'].map(t => `<option value="${t}" ${(a.turno || '') === t ? 'selected' : ''}>${t ? t[0].toUpperCase() + t.slice(1) : '— Sin turno —'}</option>`).join('')}</select>`;
    const d = modal(`<h2>${a.id ? '✏️ Editar alumno' : '➕ Nuevo alumno'}</h2><form><div class="fila"><span id="fprev">${a.id ? foto(a, true) : '<span class="foto xl">📷</span>'}</span><label class="btn sec sm" style="margin:0">📷 Foto<input type="file" accept="image/*" capture="environment" hidden id="ffile"></label>${a.foto ? '<label class="small" style="margin:0"><input type="checkbox" name="quitarFoto" style="width:auto"> Quitar foto</label>' : ''}</div>
<label>Nombres</label><input name="nombres" value="${esc(a.nombres || '')}" required><label>Apellidos</label><input name="apellidos" value="${esc(a.apellidos || '')}">${['director', 'secretaria'].includes(YO.usuario.rol) && (YO.aulas || []).length > 1 ? `<label>Aula / profesor a cargo</label><select name="aula_id">${(YO.aulas || []).map(x => `<option value="${x.id}" ${x.id === (a.aula_id || D.aula.id) ? 'selected' : ''}>${esc(x.nombre)}${x.docente ? ' · ' + esc(x.docente) : ' · ⚠️ sin docente'}</option>`).join('')}</select><p class="small muted" style="margin:4px 0 0">👩‍🏫 El profesor del alumno es el de su aula. Cambiar el aula aquí mueve al alumno a ese profesor.</p>` : ''}
<label>Código del estudiante <small class="muted">(opcional${sugCod ? `, sugerido: ${esc(sugCod)}` : ', ej. 501'})</small></label>${codInput}
<div class="grid g2"><div><label>Fecha de nacimiento</label><input type="date" name="nacimiento" value="${esc(a.nacimiento || '')}"></div><div><label>DNI (opcional)</label><input name="dni" inputmode="numeric" value="${esc(a.dni || '')}"></div></div>
<label>Turno <small class="muted">(opcional)</small></label>${turnoSel}<p class="small muted" style="margin:4px 0 0">El código del estudiante y el turno aparecen en el registro, la asistencia y el carnet. Déjalos vacíos si no los usas.</p>
<label>Salud / alergias (solo lo ve el colegio)</label><textarea name="notas_salud" rows="2"></textarea>
<div class="fila" style="margin-top:14px"><button class="btn">Guardar</button><button class="btn sec" type="button" data-cerrar>Cancelar</button>${a.id ? '<button class="btn rojo sm" type="button" data-borrar style="margin-left:auto">🗑 Borrar</button>' : ''}</div></form>`);
    d.querySelector('#ffile').onchange = async e => { try { nuevaFoto = await achicar(e.target.files[0]); d.querySelector('#fprev').innerHTML = `<img class="foto xl" src="${nuevaFoto}">`; } catch (er) { toast(er.message); } };
    d.querySelector('[data-borrar]')?.addEventListener('click', async () => { if (!confirm(`¿Borrar a ${a.nombres} y TODOS sus datos (notas, asistencia, bitácora)? No se puede deshacer.`)) return; await api('alumno-borrar', { id: a.id }); d.remove(); render(); toast('Alumno borrado'); });
    d.querySelector('form').onsubmit = async e => { e.preventDefault(); await conBoton(e.target.querySelector('button'), async () => {
      const vals = form(e.target); const r = await api('alumno', { ...vals, id: a.id, aula_id: vals.aula_id || D.aula.id, foto: nuevaFoto });
      if (a.id) { const movido = vals.aula_id && +vals.aula_id !== D.aula.id; d.remove(); render(); toast(movido ? '✅ Alumno movido a su nuevo profesor' : '✅ Alumno guardado'); return; }
      // Alumno NUEVO: ofrecer en un toque el acceso de la familia (usuario + contraseña, sin correo).
      toast('✅ Alumno guardado'); if (vals.codigo_inst) (D.alumnos || (D.alumnos = [])).push({ codigo_inst: vals.codigo_inst }); // para que el código sugerido siga avanzando
      exitoNuevoAlumno(d, D, r.id, vals.nombres || 'el alumno');
    }); };
  }
  // Panel de éxito tras crear un alumno nuevo: genera (en un toque) la cuenta de la familia sin correo.
  function exitoNuevoAlumno(d, D, alumnoId, nombre) {
    const card = d.querySelector('.card'); if (!card) { d.remove(); render(); return; }
    const quien = YO.usuario.rol === 'docente' ? `docente de ${nombre}` : YO.usuario.rol === 'secretaria' ? `de la secretaría de ${nombre}` : `del ${esInst() ? 'instituto' : 'colegio'} de ${nombre}`;
    card.innerHTML = `<h2>✅ ${esc(nombre)} guardado</h2>
      <p class="muted">¿Creamos ya el acceso de la familia? Le genero su <b>usuario y contraseña</b> (sin correo) para entregarle por WhatsApp.</p>
      <button class="btn amar" data-acc style="width:100%">👨‍👩‍👧 Generar acceso de la familia</button>
      <div id="invres"></div>
      <div class="fila" style="margin-top:14px"><button class="btn sec" data-otro>➕ Agregar otro alumno</button><button class="btn sec" data-fin style="margin-left:auto">Listo</button></div>`;
    card.querySelector('[data-fin]').onclick = () => { d.remove(); render(); };
    card.querySelector('[data-otro]').onclick = () => { d.remove(); render(); editarAlumno(D); };
    card.querySelector('[data-acc]').onclick = e => conBoton(e.target, async () => {
      const r = await api('acceso-familia', { alumno_id: alumnoId }), url = location.origin + '/';
      const txt = `Hola 👋 Soy ${YO.usuario.nombre}, ${quien}. Ya puede entrar a ProfeTok para ver las notas, asistencia y tareas de ${nombre}.\n\n🔗 Entrar: ${url}\n👤 Usuario: ${r.usuario}\n🔑 Contraseña: ${r.clave}\n\n(En el primer ingreso toque «Acepto» una vez.)`;
      card.querySelector('#invres').innerHTML = `<div class="card" style="background:var(--cs);margin-top:12px"><div class="small muted" style="margin-bottom:6px">${r.nuevo ? '✅ Cuenta creada.' : '🔄 Contraseña regenerada.'} Entrégale estos datos a la familia:</div><div style="font-family:monospace;line-height:1.9;word-break:break-all"><div>🔗 <b>${esc(url)}</b></div><div>👤 Usuario: <b>${esc(r.usuario)}</b></div><div>🔑 Contraseña: <b>${esc(r.clave)}</b></div></div></div><p class="small muted" style="margin:6px 0 0">⚠️ Anota la contraseña ahora: por seguridad no se guarda. Si se pierde, vuelve a generar otra.</p><div class="fila" style="margin-top:8px"><a class="btn wa" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(txt)}">🟢 Enviar por WhatsApp</a><button class="btn sec" data-copiar>📋 Copiar</button></div>`;
      card.querySelector('[data-copiar]').onclick = () => { navigator.clipboard?.writeText(`Entrar: ${url}\nUsuario: ${r.usuario}\nContraseña: ${r.clave}`); toast('📋 Datos copiados'); };
    });
  }
  function loteAlumnos(D) {
    const d = modal(`<h2>📋 Pegar lista de alumnos</h2><p class="muted small">Uno por línea, así: <b>Apellidos, Nombres</b> (puedes copiarla de Excel o del SIAGIE).</p><form><textarea name="lista" rows="10" placeholder="Quispe Mamani, María José&#10;Torres Ríos, Luis Alberto"></textarea><button class="btn" style="margin-top:12px">Agregar todos</button></form>`);
    d.querySelector('form').onsubmit = async e => { e.preventDefault(); await conBoton(e.target.querySelector('button'), async () => { const r = await api('alumnos-lote', { ...form(e.target), aula_id: D.aula.id }); d.remove(); render(); toast(`✅ ${r.n} alumnos agregados`); }); };
  }
  async function invitar(a) {
    const d = modal(`<h2>👨‍👩‍👧 Invitar a la familia de ${esc(a.nombres)}</h2><p class="muted">Se crea un enlace personal (vale 30 días y sirve una sola vez). Mándalo por WhatsApp al papá o la mamá: con su correo verá <b>solo</b> a ${esc(a.nombres)}.</p><div class="fila"><button class="btn" data-rol="padre">Enlace para la familia</button><button class="btn sec" data-rol="alumno">Enlace para el alumno</button></div><div style="border-top:1px solid #e2e8f0;margin:12px 0 8px"></div><button class="btn amar" data-acc style="width:100%">📵 La familia no tiene correo</button><p class="small muted" style="margin:4px 0 0">Le creo una cuenta lista (usuario y contraseña) para entregarle. No necesita correo.</p><div id="invres"></div>`);
    const quien = YO.usuario.rol === 'docente' ? `docente de ${a.nombres}` : YO.usuario.rol === 'secretaria' ? `de la secretaría del colegio de ${a.nombres}` : `del colegio de ${a.nombres}`;
    d.onclick = async e => {
      if (e.target === d || e.target.closest('[data-cerrar]')) { d.remove(); return; } // la X y el fondo cierran (este onclick reemplaza al del modal)
      const acc = e.target.closest('[data-acc]');
      if (acc) { await conBoton(acc, async () => { const r = await api('acceso-familia', { alumno_id: a.id }), url = location.origin + '/', txt = `Hola 👋 Soy ${YO.usuario.nombre}, ${quien}. Ya puede entrar a ProfeTok para ver las notas, asistencia y tareas de ${a.nombres}.\n\n🔗 Entrar: ${url}\n👤 Usuario: ${r.usuario}\n🔑 Contraseña: ${r.clave}\n\n(En el primer ingreso toque «Acepto» una vez.)`;
        d.querySelector('#invres').innerHTML = `<div class="card" style="background:var(--cs);margin-top:12px"><div class="small muted" style="margin-bottom:6px">${r.nuevo ? '✅ Cuenta creada.' : '🔄 Contraseña regenerada.'} Entrégale estos datos a la familia:</div><div style="font-family:monospace;line-height:1.9;word-break:break-all"><div>🔗 <b>${esc(url)}</b></div><div>👤 Usuario: <b>${esc(r.usuario)}</b></div><div>🔑 Contraseña: <b>${esc(r.clave)}</b></div></div></div><p class="small muted" style="margin:6px 0 0">⚠️ Anota la contraseña ahora: por seguridad no se guarda. Si se pierde, vuelve a tocar el botón para generar otra.</p><div class="fila" style="margin-top:8px"><a class="btn wa" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(txt)}">🟢 Enviar por WhatsApp</a><button class="btn sec" data-copiar>📋 Copiar</button></div>`;
        d.querySelector('[data-copiar]').onclick = () => { navigator.clipboard?.writeText(`Entrar: ${url}\nUsuario: ${r.usuario}\nContraseña: ${r.clave}`); toast('📋 Datos copiados'); }; }); return; }
      const b = e.target.closest('[data-rol]'); if (!b) return; await conBoton(b, async () => { const r = await api('invitar', { alumno_id: a.id, rol: b.dataset.rol }), link = `${location.origin}/invitacion?t=${r.token}`, txt = b.dataset.rol === 'padre' ? `Hola 👋 Soy ${YO.usuario.nombre}, ${quien}. Desde ahora puede ver sus notas, asistencia y tareas en ProfeTok. Cree su cuenta aquí: ${link}` : `Hola ${a.nombres} 👋 Entra a ProfeTok para ver tus tareas y clases: ${link}`;
      d.querySelector('#invres').innerHTML = `<div class="card" style="background:var(--cs);margin-top:12px;word-break:break-all"><small>${esc(link)}</small></div><div class="fila" style="margin-top:8px"><a class="btn wa" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(txt)}">🟢 Enviar por WhatsApp</a><button class="btn sec" data-copiar>📋 Copiar</button></div>`;
      d.querySelector('[data-copiar]').onclick = () => { navigator.clipboard?.writeText(link); toast('📋 Enlace copiado'); }; }); };
  }
  // 📵 Primer ingreso de una familia con cuenta creada por el staff (sin correo): acepta la política de privacidad una sola vez.
  function gateTerminos() {
    app.innerHTML = `<div style="min-height:100vh;display:flex;align-items:center;justify-content:center;padding:20px"><div class="card" style="max-width:420px"><h2 style="margin-top:0">👋 ¡Bienvenido(a) a ProfeTok!</h2><p>Aquí verá las notas, la asistencia y las tareas de su hijo(a). Para continuar, confirme que acepta nuestra <b>política de privacidad</b>: cuidamos los datos del alumno según la Ley N° 29733 y solo los usamos para el seguimiento escolar.</p><label class="fila" style="font-weight:500;align-items:flex-start;gap:8px"><input type="checkbox" id="gt" style="width:auto;margin-top:3px"> Acepto la política de privacidad de ProfeTok.</label><button class="btn" id="gtok" style="width:100%;margin-top:14px" disabled>Continuar</button></div></div>`;
    const ch = $('#gt'), bt = $('#gtok');
    ch.onchange = () => { bt.disabled = !ch.checked; };
    bt.onclick = () => conBoton(bt, async () => { await api('acepto-terminos', {}); YO.usuario.terminos = 1; location.hash = '#/inicio'; render(); });
  }
  async function tAsistencia(T, D) {
    let fecha = hoy(), marcas = {}, turF = '';
    const turnos = [...new Set(D.alumnos.map(a => a.turno).filter(Boolean))];
    const pintar = async () => { const r = await api(`asistencia?aula=${D.aula.id}&fecha=${fecha}`); marcas = r.marcas; const pu = r.puerta || {};
      const als = turF ? D.alumnos.filter(a => a.turno === turF) : D.alumnos;
      if (!T.isConnected) return; T.innerHTML = `<div class="fila" style="margin-bottom:10px"><input type="date" value="${fecha}" id="fch" style="width:auto"><button class="btn sec sm" data-todos>✅ Todos presentes</button>${turnos.length ? `<select id="turF" style="width:auto" title="Filtrar por turno"><option value="">Todos los turnos</option>${turnos.map(t => `<option ${t === turF ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>` : ''}<button class="btn" data-guardar>💾 Guardar</button></div><div class="card"><div class="lista">${als.map(a => `<div>${foto(a)}<b style="flex:1">${a.codigo_inst ? `<span class="muted" style="font-weight:800">${esc(a.codigo_inst)}</span> · ` : ''}${esc(a.apellidos + ', ' + a.nombres)}${a.turno ? ` <span class="chip">🕗 ${esc(a.turno)}</span>` : ''}${pu[a.id] ? `<br><small class="muted" style="font-weight:500">${pu[a.id][0] ? '🚪 entró ' + esc(pu[a.id][0]) : ''}${pu[a.id][1] ? ' · 🏠 salió ' + esc(pu[a.id][1]) : ''}</small>` : ''}</b><div class="asis" data-al="${a.id}">${Object.keys(ASIS).map(k => `<button class="${k}${marcas[a.id] === k ? ' on' : ''}" data-m="${k}" title="${ASIS[k][0]}">${k}</button>`).join('')}</div></div>`).join('') || '<div class="muted">Primero agrega alumnos.</div>'}</div></div><p class="small muted">P: presente · T: tardanza · F: falta · J: falta justificada</p>`;
      $('#fch').onchange = e => { fecha = e.target.value; pintar(); };
      const tf = $('#turF'); if (tf) tf.onchange = e => { turF = e.target.value; pintar(); }; };
    T.onclick = async e => { const m = e.target.closest('[data-m]'); if (m) { const al = m.closest('[data-al]').dataset.al; marcas[al] = m.dataset.m; m.parentNode.querySelectorAll('button').forEach(b => b.classList.toggle('on', b === m)); }
      if (e.target.closest('[data-todos]')) { D.alumnos.forEach(a => { if (!marcas[a.id]) marcas[a.id] = 'P'; }); T.querySelectorAll('[data-al]').forEach(g => { const k = marcas[g.dataset.al]; g.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.m === k)); }); }
      const g = e.target.closest('[data-guardar]'); if (g) conBoton(g, async () => { const modo = await OFF.guardar('asistencia', { aula_id: D.aula.id, fecha, marcas }, 'asistencia'); toast(modo === 'online' ? '✅ Asistencia guardada' : '📥 Guardada sin conexión: se sincroniza sola cuando vuelva la señal'); }); };
    pintar();
  }
  // 🎓 Avance por especialidad (CETPRO / institutos): Especialidad → Módulo → Curso, estado por alumno.
  async function tAvance(T, D) {
    const puedeGestionar = ['docente', 'director'].includes(YO.usuario.rol);
    const sel = { esp: 0, modulo: 0, estado: '', q: '' };
    const EST = { completado: ['✅', '#16a34a', '#dcfce7'], en_proceso: ['🟡', '#b45309', '#fef9c3'], pendiente: ['⬜', '#64748b', '#f1f5f9'] };
    const SIG = { pendiente: 'en_proceso', en_proceso: 'completado', completado: 'pendiente' };

    async function gestionar() {
      let data; try { data = await api('especialidades'); } catch (e) { return toast('⚠️ ' + e.message); }
      const dibCur = c => `<span class="chip" style="cursor:pointer" data-ecur="${c.id}" data-nom="${esc(c.nombre)}" title="Editar">${esc(c.nombre)} ✏️</span>`;
      const dibMod = m => `<div style="margin:6px 0 6px 6px;border-left:2px solid #e2e8f0;padding-left:8px"><div class="fila entre"><b class="small">📦 ${esc(m.nombre)}</b><span class="fila" style="gap:4px"><button class="btn sec sm" data-emod="${m.id}" data-nom="${esc(m.nombre)}">✏️</button><button class="btn sec sm" data-amod="${m.id}" title="Archivar">🗑</button></span></div><div class="fila" style="flex-wrap:wrap;gap:4px;margin:4px 0">${m.cursos.map(dibCur).join('') || '<span class="muted small">sin cursos</span>'} <button class="btn sec sm" data-ncur="${m.id}">➕ curso</button></div></div>`;
      const dibEsp = e => `<div class="card" style="padding:10px;margin:8px 0"><div class="fila entre"><b>🎓 ${esc(e.nombre)}</b><span class="fila" style="gap:4px"><button class="btn sec sm" data-eesp="${e.id}" data-nom="${esc(e.nombre)}">✏️</button><button class="btn sec sm" data-aesp="${e.id}" title="Archivar">🗑</button></span></div>${e.modulos.map(dibMod).join('')}<button class="btn sec sm" data-nmod="${e.id}">➕ módulo</button></div>`;
      const d = modal(`<h2>⚙️ Especialidades, módulos y cursos</h2><p class="small muted" style="margin-top:-6px">Organiza aquí tu catálogo. Archivar conserva el historial de los alumnos.</p>${data.especialidades.length ? data.especialidades.map(dibEsp).join('') : '<p class="muted">Aún no tienes especialidades.</p>'}<div class="fila" style="gap:8px;margin-top:10px;flex-wrap:wrap"><button class="btn" data-nesp>➕ Nueva especialidad</button>${data.especialidades.length ? '' : '<button class="btn sec" data-seed>🌱 Sembrar ejemplo (Computación)</button>'}<button class="btn sec" type="button" data-cerrar>Cerrar</button></div>`);
      const recar = async () => { d.remove(); await gestionar(); };
      const con = (btn, fn) => conBoton(btn, async () => { try { await fn(); } catch (e) { toast('⚠️ ' + e.message); return; } });
      d.onclick = async e => {
        if (e.target === d || e.target.closest('[data-cerrar]')) return d.remove();
        const t = e.target.closest('button,[data-ecur]'); if (!t || !d.contains(t)) return;
        const ds = t.dataset;
        if ('seed' in ds) return con(t, async () => { await api('esp-seed', {}); toast('🌱 Sembrado'); await recar(); });
        if ('nesp' in ds) { const n = prompt('Nombre de la especialidad (ej. Computación):'); if (n && n.trim()) con(t, async () => { await api('especialidad', { nombre: n.trim() }); await recar(); }); return; }
        if (ds.eesp) { const n = prompt('Nuevo nombre:', ds.nom); if (n && n.trim()) con(t, async () => { await api('especialidad', { id: +ds.eesp, nombre: n.trim() }); await recar(); }); return; }
        if (ds.aesp) { if (confirm('¿Archivar esta especialidad? No se borra el historial.')) con(t, async () => { await api('especialidad', { id: +ds.aesp, archivar: 1 }); await recar(); }); return; }
        if (ds.nmod) { const n = prompt('Nombre del módulo:'); if (n && n.trim()) con(t, async () => { await api('modulo', { especialidad_id: +ds.nmod, nombre: n.trim() }); await recar(); }); return; }
        if (ds.emod) { const n = prompt('Nuevo nombre del módulo:', ds.nom); if (n && n.trim()) con(t, async () => { await api('modulo', { id: +ds.emod, nombre: n.trim() }); await recar(); }); return; }
        if (ds.amod) { if (confirm('¿Archivar este módulo?')) con(t, async () => { await api('modulo', { id: +ds.amod, archivar: 1 }); await recar(); }); return; }
        if (ds.ncur) { const n = prompt('Nombre del curso:'); if (n && n.trim()) con(t, async () => { await api('curso-esp', { modulo_id: +ds.ncur, nombre: n.trim() }); await recar(); }); return; }
        if (ds.ecur) { const n = prompt('Nuevo nombre del curso:', ds.nom); if (n && n.trim()) con(t, async () => { await api('curso-esp', { id: +ds.ecur, nombre: n.trim() }); await recar(); }); return; }
      };
    }

    async function pintar() {
      let data; try { data = await api('esp-avance?aula=' + D.aula.id + (sel.esp ? '&especialidad=' + sel.esp : '')); } catch (e) { T.innerHTML = `<div class="card vacio">${esc(e.message)}</div>`; return; }
      sel.esp = data.especialidad?.id || 0;
      if (!data.especialidades.length) {
        T.innerHTML = `<div class="card vacio"><b>🎓 Avance por especialidad</b><p class="muted">Organiza tus cursos en <b>Especialidad → Módulo → Curso</b> y lleva el avance de cada alumno: ⬜ pendiente, 🟡 en proceso, ✅ completado. Ideal para CETPRO e institutos.</p>${puedeGestionar ? '<div class="fila" style="gap:8px;justify-content:center;flex-wrap:wrap"><button class="btn" data-seed>🌱 Sembrar ejemplo (Computación)</button><button class="btn sec" data-gest>⚙️ Crear la mía</button></div>' : '<p class="muted small">Pídele a tu docente o director que configure las especialidades.</p>'}</div>`;
        T.querySelector('[data-seed]')?.addEventListener('click', e => conBoton(e.target, async () => { try { await api('esp-seed', {}); toast('🌱 Listo'); pintar(); } catch (er) { toast('⚠️ ' + er.message); } }));
        T.querySelector('[data-gest]')?.addEventListener('click', () => gestionar());
        return;
      }
      const esp = data.especialidad;
      const mods = (esp?.modulos || []).filter(m => !sel.modulo || m.id === sel.modulo);
      const matchEstado = est => !sel.estado || (est || 'pendiente') === sel.estado;
      const q = sel.q.trim().toLowerCase();
      const inscritos = data.alumnos.filter(a => a.especialidad_id === esp.id && (!q || (a.apellidos + ' ' + a.nombre).toLowerCase().includes(q)));
      const otros = data.alumnos.filter(a => a.especialidad_id !== esp.id);
      const chip = (al, c) => { const est = al.progreso[c.id] || 'pendiente'; const [ic, col, bg] = EST[est]; return `<button class="chip" data-al="${al.id}" data-cur="${c.id}" data-est="${est}" data-nom="${esc(c.nombre)}" ${puedeGestionar ? '' : 'disabled'} style="cursor:${puedeGestionar ? 'pointer' : 'default'};background:${bg};color:${col};border:1px solid ${col}55;margin:2px">${ic} ${esc(c.nombre)}</button>`; };
      const resumen = al => { const cs = esp.modulos.flatMap(m => m.cursos); const comp = cs.filter(c => al.progreso[c.id] === 'completado').length; return { txt: `${comp}/${cs.length}`, pct: cs.length ? Math.round(comp / cs.length * 100) : 0 }; };
      const barra = pct => `<div style="height:7px;background:#e2e8f0;border-radius:999px;overflow:hidden;margin:7px 0 2px"><div style="height:100%;width:${pct}%;background:${pct >= 100 ? '#16a34a' : pct >= 50 ? '#0284c7' : '#f59e0b'};border-radius:999px;transition:width .4s"></div></div>`;
      const card = al => { const s = resumen(al); return `<div class="card" style="margin:8px 0"><div class="fila entre"><b>${esc(al.apellidos + ', ' + al.nombre)}</b><span class="chip" style="background:#ecfeff">✅ ${s.txt} · ${s.pct}%</span></div>${barra(s.pct)}${mods.map(m => { const cs = m.cursos.filter(c => matchEstado(al.progreso[c.id])); return cs.length ? `<div style="margin-top:6px"><div class="muted small" style="font-weight:700">📦 ${esc(m.nombre)}</div><div class="fila" style="flex-wrap:wrap">${cs.map(c => chip(al, c)).join('')}</div></div>` : ''; }).join('') || '<div class="muted small" style="margin-top:6px">— sin cursos en este filtro —</div>'}</div>`; };
      const espOpts = data.especialidades.map(e => `<option value="${e.id}" ${e.id === esp.id ? 'selected' : ''}>${esc(e.nombre)}</option>`).join('');
      const modOpts = ['<option value="0">Todos los módulos</option>'].concat((esp.modulos || []).map(m => `<option value="${m.id}" ${m.id === sel.modulo ? 'selected' : ''}>${esc(m.nombre)}</option>`)).join('');
      T.innerHTML = `<div class="fila entre" style="flex-wrap:wrap;gap:8px;margin-bottom:8px"><div class="fila" style="gap:6px;flex-wrap:wrap"><select id="avEsp">${espOpts}</select><select id="avMod">${modOpts}</select></div>${puedeGestionar ? '<button class="btn sec sm" id="avGest">⚙️ Gestionar</button>' : ''}</div><div class="fila" style="gap:6px;flex-wrap:wrap;margin-bottom:8px"><input id="avQ" placeholder="🔎 Buscar alumno" value="${esc(sel.q)}" style="flex:1;min-width:140px">${['', 'pendiente', 'en_proceso', 'completado'].map(s => `<button class="btn ${sel.estado === s ? '' : 'sec'} sm" data-fe="${s}">${s === '' ? 'Todos' : EST[s][0]}</button>`).join('')}</div>${inscritos.length ? inscritos.map(card).join('') : '<div class="card vacio">Ningún alumno inscrito en esta especialidad todavía. Inscríbelos abajo. 👇</div>'}${otros.length ? `<details style="margin-top:10px"><summary style="cursor:pointer"><b>➕ Inscribir alumnos en ${esc(esp.nombre)}</b> <span class="muted small">(${otros.length})</span></summary><div class="card" style="margin-top:6px">${otros.map(a => `<div class="fila entre" style="padding:4px 0"><span>${esc(a.apellidos + ', ' + a.nombre)}${a.especialidad_id ? ' <span class="muted small">(en otra especialidad)</span>' : ''}</span><button class="btn sec sm" data-insc="${a.id}">Inscribir</button></div>`).join('')}</div></details>` : ''}`;
      T.querySelector('#avEsp').onchange = e => { sel.esp = +e.target.value; sel.modulo = 0; pintar(); };
      T.querySelector('#avMod').onchange = e => { sel.modulo = +e.target.value; pintar(); };
      T.querySelector('#avGest')?.addEventListener('click', () => gestionar());
      const qi = T.querySelector('#avQ'); qi.oninput = () => { sel.q = qi.value; }; qi.onchange = () => pintar(); qi.onkeyup = e => { if (e.key === 'Enter') pintar(); };
      T.onclick = async e => {
        const fe = e.target.closest('[data-fe]'); if (fe) { sel.estado = fe.dataset.fe; return pintar(); }
        const ins = e.target.closest('[data-insc]'); if (ins) return conBoton(ins, async () => { try { await api('alumno-especialidad', { alumno_id: +ins.dataset.insc, especialidad_id: esp.id }); toast('✅ Inscrito'); pintar(); } catch (er) { toast('⚠️ ' + er.message); } });
        const ch = e.target.closest('[data-al][data-cur]'); if (ch && puedeGestionar) { const nuevo = SIG[ch.dataset.est] || 'en_proceso'; return conBoton(ch, async () => { try { const r = await api('progreso', { alumno_id: +ch.dataset.al, curso_id: +ch.dataset.cur, estado: nuevo }); const [ic, col, bg] = EST[r.estado]; ch.dataset.est = r.estado; ch.style.background = bg; ch.style.color = col; ch.style.borderColor = col + '55'; ch.innerHTML = ic + ' ' + esc(ch.dataset.nom); } catch (er) { toast('⚠️ ' + er.message); } }); }
      };
    }
    pintar();
  }
  // 🕘 Horario de clases del grupo (día → hora → curso). Lo edita la secretaría/docente/director.
  const DIAS_SEM = ['', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
  async function tHorario(T, D) {
    let R;
    const sug = () => [...new Set((R?.bloques || []).map(b => b.curso))];
    function editor(b) {
      b = b || {};
      const opts = [1, 2, 3, 4, 5, 6, 7].map(x => `<option value="${x}" ${(+b.dia || 1) === x ? 'selected' : ''}>${DIAS_SEM[x]}</option>`).join('');
      const d = modal(`<h2>${b.id ? '✏️ Editar clase' : '➕ Agregar clase'}</h2><form><label>Día</label><select name="dia">${opts}</select>
<div class="grid g2"><div><label>Hora inicio</label><input type="time" name="ini" value="${esc(b.ini || '')}"></div><div><label>Hora fin</label><input type="time" name="fin" value="${esc(b.fin || '')}"></div></div>
<label>Curso o actividad</label><input name="curso" value="${esc(b.curso || '')}" list="horCursos" placeholder="Ej: Windows" required maxlength="60"><datalist id="horCursos">${sug().map(c => `<option>${esc(c)}</option>`).join('')}</datalist>
<label>Nota: aula/salón, docente… <small class="muted">(opcional)</small></label><input name="nota" value="${esc(b.nota || '')}" maxlength="80">
<div class="fila" style="margin-top:12px"><button class="btn">Guardar</button><button class="btn sec" type="button" data-cerrar>Cancelar</button></div></form>`);
      d.querySelector('form').onsubmit = async e => { e.preventDefault(); await conBoton(e.target.querySelector('button'), async () => { try { await api('horario', { ...form(e.target), id: b.id, aula_id: D.aula.id }); d.remove(); toast('✅ Guardado'); pintar(); } catch (er) { toast('⚠️ ' + er.message); } }); };
    }
    async function pintar() {
      try { R = await api('horario?aula=' + D.aula.id); } catch (e) { T.innerHTML = `<div class="card vacio">${esc(e.message)}</div>`; return; } if (!T.isConnected) return;
      const puede = R.gestiona, porDia = {};
      for (const b of R.bloques) (porDia[b.dia] = porDia[b.dia] || []).push(b);
      const hora = b => esc((b.ini || '') + (b.fin ? '–' + b.fin : '')) || '🕘';
      T.innerHTML = `<div class="fila entre"><div><h3 style="margin:0">🕘 Horario de clases</h3><small class="muted">${esc(D.aula.nombre)} · lo ven el alumno y la familia</small></div>${puede ? '<button class="btn sm" data-add>➕ Agregar clase</button>' : ''}</div>
${R.bloques.length ? [1, 2, 3, 4, 5, 6, 7].filter(dd => porDia[dd]?.length).map(dd => `<div class="card" style="margin:8px 0"><b>${DIAS_SEM[dd]}</b><div class="lista" style="margin-top:6px">${porDia[dd].sort((a, b) => (a.ini || '').localeCompare(b.ini || '')).map(b => `<div><span style="flex:1"><b>${hora(b)}</b> · ${esc(b.curso)}${b.nota ? ` <small class="muted">· ${esc(b.nota)}</small>` : ''}</span>${puede ? `<button class="btn sec sm" data-edit="${b.id}">✏️</button><button class="btn sec sm" data-del="${b.id}">🗑</button>` : ''}</div>`).join('')}</div></div>`).join('') : `<div class="card vacio">Aún no hay horario.${puede ? ' Toca «➕ Agregar clase» para armarlo.' : ''}</div>`}`;
      T.querySelector('[data-add]')?.addEventListener('click', () => editor());
      T.onclick = async e => {
        const ed = e.target.closest('[data-edit]'); if (ed) return editor(R.bloques.find(x => x.id === +ed.dataset.edit));
        const dl = e.target.closest('[data-del]'); if (dl && confirm('¿Borrar esta clase del horario?')) { try { await api('horario', { aula_id: D.aula.id, borrar: +dl.dataset.del }); toast('🗑 Borrada'); pintar(); } catch (er) { toast('⚠️ ' + er.message); } }
      };
    }
    pintar();
  }
  async function tNotas(T, D) {
    let curso = D.cursos[0]?.id, turF = '', cohF = ''; if (!curso) { T.innerHTML = '<div class="card vacio">Agrega cursos en ⚙️ Aula.</div>'; return; }
    const turnos = [...new Set(D.alumnos.map(a => a.turno).filter(Boolean))];
    const vig = D.aula.escala === 'vigesimal', V = { AD: 4, A: 3, B: 2, C: 1 }, num = v => v == null || v === '' ? null : vig ? parseFloat(v) / 5 : V[String(v).toUpperCase()] ?? null, letra = p => p == null ? '–' : vig ? (p * 5).toFixed(1) : p >= 3.5 ? 'AD' : p >= 2.5 ? 'A' : p >= 1.75 ? 'B' : 'C';
    const nPer = D.aula.periodos || 4, [pNom, pAb] = perInfo(nPer);
    const pintar = async () => { const r = await api(`registro-notas?aula=${D.aula.id}&curso=${curso}`), N = {}; for (const n of r.notas) N[n.evaluacion_id + '|' + n.alumno_id] = n.valor;
      const coh = r.cohortes || {}, cohos = [...new Set(Object.values(coh))];
      const als0 = r.inscritos ? D.alumnos.filter(a => r.inscritos.includes(a.id)) : D.alumnos, als1 = turF ? als0.filter(a => a.turno === turF) : als0, als = cohF ? als1.filter(a => coh[a.id] === cohF) : als1;
      if (!T.isConnected) return; T.innerHTML = `<div class="fila" style="margin-bottom:10px"><select id="cur" style="width:auto">${D.cursos.filter(c => !c.curso_padre).map(c => `<option value="${c.id}" ${c.id === curso ? 'selected' : ''}>${esc(c.nombre)}</option>` + D.cursos.filter(s => s.curso_padre === c.id).map(s => `<option value="${s.id}" ${s.id === curso ? 'selected' : ''}>  ▸ ${esc(s.nombre)}</option>`).join('')).join('')}</select><button class="btn sec sm" data-ev>➕ Evaluación</button><button class="btn sec sm" data-mat title="Elige qué alumnos llevan este curso (institutos). Si no marcas a nadie, lo llevan todos.">🎟️ Matrícula${r.inscritos ? ' (' + r.inscritos.length + ')' : ''}</button>${turnos.length ? `<select id="turF" style="width:auto" title="Filtrar por turno"><option value="">Todos los turnos</option>${turnos.map(t => `<option ${t === turF ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>` : ''}${cohos.length ? `<select id="cohF" style="width:auto" title="Filtrar por cohorte/ritmo"><option value="">Todas las cohortes</option>${cohos.map(co => `<option ${co === cohF ? 'selected' : ''}>${esc(co)}</option>`).join('')}</select>` : ''}<button class="btn" data-guardar>💾 Guardar notas</button><span style="flex:1"></span><select id="siaBim" style="width:auto" title="Periodo del reporte"><option value="">Todo el año</option>${perLista(nPer).map(b => `<option value="${b}">${pAb} ${b}</option>`).join('')}</select><a class="btn sec" id="siaBtn" href="#" download title="Descarga las notas de TODAS las áreas en Excel con estructura MINEDU, lista para SIAGIE">📊 Exportar SIAGIE</a></div>
${r.evaluaciones.length ? `<div class="scroll"><table class="tabla"><tr><th>Alumno</th>${r.evaluaciones.map(ev => `<th title="${esc(ev.titulo)}">${esc(ev.titulo)}<br><small class="muted">${pAb} ${ev.bimestre} · ${fmtF(ev.fecha)}</small> <button class="btn sec sm" data-delev="${ev.id}" title="Borrar" style="padding:2px 6px">✕</button></th>`).join('')}<th>Promedio</th></tr>
${als.map(a => { const vals = r.evaluaciones.map(ev => num(N[ev.id + '|' + a.id])).filter(x => x != null), p = vals.length ? vals.reduce((x, y) => x + y, 0) / vals.length : null; return `<tr><td><b>${a.codigo_inst ? `<span class="muted" style="font-weight:800">${esc(a.codigo_inst)}</span> · ` : ''}${esc(a.apellidos + ', ' + a.nombres)}</b></td>${r.evaluaciones.map(ev => `<td><input class="nota" data-n="${ev.id}|${a.id}" value="${esc(N[ev.id + '|' + a.id] || '')}" ${vig ? 'inputmode="decimal"' : 'list="letras"'} maxlength="4"></td>`).join('')}<td><b style="color:${colorNota(p)}">${letra(p)}</b></td></tr>`; }).join('')}</table></div><datalist id="letras"><option>AD</option><option>A</option><option>B</option><option>C</option></datalist><p class="small muted">${vig ? 'Notas de 0 a 20.' : 'Escribe AD, A, B o C.'} Se guardan al pulsar «Guardar notas».${r.inscritos ? ' · 🎟️ Matrícula activa: solo ' + als.length + ' de ' + D.alumnos.length + ' alumnos.' : ''}</p>` : '<div class="card vacio">Crea la primera evaluación de este curso.</div>'}`;
      $('#cur').onchange = e => { curso = +e.target.value; pintar(); };
      const tf = $('#turF'); if (tf) tf.onchange = e => { turF = e.target.value; pintar(); };
      const cf = $('#cohF'); if (cf) cf.onchange = e => { cohF = e.target.value; pintar(); };
      const sb = $('#siaBtn'); if (sb) { const upd = () => { sb.href = `/api/reporte-siagie?aula=${D.aula.id}&bim=${$('#siaBim').value}&t=${encodeURIComponent(TOK)}`; }; upd(); $('#siaBim').onchange = upd; } };
    T.onclick = async e => {
      if (e.target.closest('[data-ev]')) { const d = modal(`<h2>➕ Evaluaciones / subtemas</h2><p class="small muted" style="margin:-4px 0 10px">Escribe <b>un subtema por línea</b> (o separados por coma) y se crean todos de una vez.</p><form><label>Subtemas</label><textarea name="titulos" rows="5" placeholder="Peinado en trenzas&#10;Peinado en moños&#10;Peinado calavera&#10;Peinado de novia" required></textarea><div class="grid g2"><div><label>Fecha</label><input type="date" name="fecha" value="${hoy()}"></div><div><label>${pNom}</label><select name="bimestre">${perLista(nPer).map(b => `<option value="${b}">${pAb} ${b}</option>`).join('')}</select></div></div><button class="btn" style="margin-top:12px">Crear</button></form>`); d.querySelector('form').onsubmit = async ev => { ev.preventDefault(); const f = form(ev.target), titulos = (f.titulos || '').split(/[\n,]+/).map(s => s.trim()).filter(Boolean); if (!titulos.length) return toast('Escribe al menos un subtema'); const r = await api('evaluacion', { titulos, fecha: f.fecha, bimestre: f.bimestre, aula_id: D.aula.id, curso_id: curso }); d.remove(); pintar(); toast(`✅ ${r.n} subtema(s) creado(s)`); }; }
      if (e.target.closest('[data-mat]')) { const cn = D.cursos.find(c => c.id === curso); const m = await api(`matricula?aula=${D.aula.id}&curso=${curso}`).catch(() => ({ inscritos: [], cohortes: {} })); const set = new Set(m.inscritos), coh = m.cohortes || {};
        const d = modal(`<h2>🎟️ Matrícula · ${esc(cn ? cn.nombre : '')}</h2><p class="small muted" style="margin:-4px 0 10px">Marca qué alumnos llevan este curso. <b>Si no marcas a nadie, lo llevan todos</b> (como siempre). La <b>cohorte</b> (opcional) separa a los que van a distinto ritmo, ej. «Avanzados» o «Empezó marzo»; luego puedes filtrar por ella en el registro.</p><form><div class="lista" style="max-height:50vh;overflow:auto">${D.alumnos.map(a => `<div class="fila" style="margin:0;gap:8px;align-items:center"><label class="fila" style="margin:0;font-weight:500;flex:1;gap:6px"><input type="checkbox" value="${a.id}" ${set.has(a.id) ? 'checked' : ''} style="width:auto"> ${esc(a.apellidos + ', ' + a.nombres)}</label><input class="cohin" data-coh="${a.id}" value="${esc(coh[a.id] || '')}" placeholder="cohorte / ritmo" style="width:132px;padding:4px 6px;font-size:.85rem"></div>`).join('') || '<div class="muted small">Este grupo aún no tiene alumnos.</div>'}</div><div class="fila" style="margin-top:12px"><button class="btn">Guardar matrícula</button><button class="btn sec" type="button" data-cerrar>Cancelar</button></div></form>`);
        d.querySelector('form').onsubmit = async ev => { ev.preventDefault(); await conBoton(ev.target.querySelector('button'), async () => { const matriculas = [...d.querySelectorAll('input[type=checkbox]:checked')].map(i => ({ alumno_id: +i.value, cohorte: (d.querySelector(`[data-coh="${i.value}"]`)?.value || '').trim() })); const r = await api('matricula', { aula_id: D.aula.id, curso_id: curso, matriculas }); d.remove(); toast(matriculas.length ? `✅ Matrícula: ${matriculas.length} alumno(s)` : '✅ Sin matrícula: lo llevan todos'); pintar(); }); }; return; }
      const del = e.target.closest('[data-delev]'); if (del && confirm('¿Borrar esta evaluación y sus notas?')) { await api('evaluacion', { aula_id: D.aula.id, curso_id: curso, id: +del.dataset.delev, borrar: 1 }); pintar(); }
      const g = e.target.closest('[data-guardar]'); if (g) conBoton(g, async () => { const notas = [...T.querySelectorAll('[data-n]')].map(i => { const [ev, al] = i.dataset.n.split('|'); return { evaluacion_id: +ev, alumno_id: +al, valor: i.value }; }); const modo = await OFF.guardar('notas', { aula_id: D.aula.id, notas }, 'nota'); if (modo === 'online') { toast('✅ Notas guardadas'); pintar(); } else toast('📥 Guardadas sin conexión: se sincronizan solas cuando vuelva la señal'); });
    };
    pintar();
  }
  async function tTareas(T, D) {
    const pintar = async () => { const r = await api('tareas?aula=' + D.aula.id), E = {}; for (const e of r.entregas) E[e.tarea_id + '|' + e.alumno_id] = e.estado;
      if (!T.isConnected) return; T.innerHTML = `<button class="btn" data-nueva style="margin-bottom:10px">➕ Nueva tarea</button>${r.tareas.length ? `<div class="grid">${r.tareas.map(t => `<details class="card"><summary class="fila entre" style="cursor:pointer"><div><b>${esc(t.titulo)}</b><br><small class="muted">${esc(t.curso || 'General')} · entrega ${fmtF(t.entrega)}</small></div><span class="chip">${t.entregadas}/${D.alumnos.length} entregaron</span></summary>${t.descripcion ? `<p>${esc(t.descripcion)}</p>` : ''}<div class="lista">${D.alumnos.map(a => `<label class="fila" style="margin:0;font-weight:500"><input type="checkbox" style="width:auto" data-ent="${t.id}|${a.id}" ${E[t.id + '|' + a.id] === 'entregada' ? 'checked' : ''}> ${esc(a.apellidos + ', ' + a.nombres)}</label>`).join('')}</div><button class="btn rojo sm" data-del="${t.id}" style="margin-top:8px">🗑 Borrar tarea</button></details>`).join('')}</div>` : '<div class="card vacio">Sin tareas. Las familias verán aquí lo que dejes.</div>'}`; };
    T.onclick = async e => {
      if (e.target.closest('[data-nueva]')) { const d = modal(`<h2>📝 Nueva tarea</h2><form><label>Título</label><input name="titulo" required><label>Curso</label><select name="curso_id"><option value="">General</option>${D.cursos.map(c => `<option value="${c.id}">${esc(c.nombre)}</option>`).join('')}</select><label>Indicaciones</label><textarea name="descripcion" rows="4"></textarea><label>Fecha de entrega</label><input type="date" name="entrega" value="${hoy()}"><label class="fila" style="font-weight:600"><input type="checkbox" name="correo" checked style="width:auto"> 📧 Enviar también por correo a las familias</label><button class="btn" style="margin-top:12px">Publicar</button></form>`); d.querySelector('form').onsubmit = async ev => { ev.preventDefault(); const r = await api('tarea', { ...form(ev.target), aula_id: D.aula.id }); d.remove(); pintar(); toast(r.correos ? `✅ Tarea publicada y enviada a ${r.correos} familia(s) 📧` : '✅ Tarea publicada'); }; }
      const del = e.target.closest('[data-del]'); if (del && confirm('¿Borrar esta tarea?')) { await api('tarea', { aula_id: D.aula.id, id: +del.dataset.del, borrar: 1 }); pintar(); }
    };
    T.onchange = async e => { const c = e.target.closest('[data-ent]'); if (!c) return; const [t, a] = c.dataset.ent.split('|'); await api('entrega', { tarea_id: +t, alumno_id: +a, estado: c.checked ? 'entregada' : 'pendiente' }).catch(er => toast(er.message)); };
    pintar();
  }
  async function tBitacora(T, D) {
    const ICON = { conducta: '⚠️', 'académica': '📚', salud: '🩺', logro: '🌟', otro: '📌' };
    const pintar = async () => { const r = await api('incidencias?aula=' + D.aula.id);
      if (!T.isConnected) return; T.innerHTML = `<button class="btn" data-nueva style="margin-bottom:10px">➕ Registrar</button>${r.incidencias.length ? `<div class="card"><div class="lista">${r.incidencias.map(i => `<div><span style="font-size:1.4rem">${ICON[i.tipo] || '📌'}</span><div style="flex:1;min-width:0"><b>${esc(i.apellidos + ', ' + i.nombres)}</b> <span class="chip">${esc(i.tipo)}</span>${i.visible_padre ? '' : ' <span class="chip">🔒 solo colegio</span>'}<br><small class="muted">${fmtF(i.fecha)}</small><div>${esc(i.descripcion)}</div></div><button class="btn sec sm" data-del="${i.id}|${i.alumno_id}">🗑</button></div>`).join('')}</div></div>` : '<div class="card vacio">La bitácora está vacía. Registra incidencias y también los logros 🌟.</div>'}`; };
    T.onclick = async e => {
      if (e.target.closest('[data-nueva]')) { const d = modal(`<h2>📒 Registrar en la bitácora</h2><form><label>Alumno</label><select name="alumno_id">${D.alumnos.map(a => `<option value="${a.id}">${esc(a.apellidos + ', ' + a.nombres)}</option>`).join('')}</select><div class="grid g2"><div><label>Tipo</label><select name="tipo">${Object.keys(ICON).map(k => `<option>${k}</option>`).join('')}</select></div><div><label>Fecha</label><input type="date" name="fecha" value="${hoy()}"></div></div><label>Descripción</label><textarea name="descripcion" rows="4" required></textarea><label class="fila" style="font-weight:500"><input type="checkbox" name="visible_padre" checked style="width:auto"> La familia puede verlo</label><button class="btn" style="margin-top:12px">Guardar</button></form>`); d.querySelector('form').onsubmit = async ev => { ev.preventDefault(); await api('incidencia', form(ev.target)); d.remove(); pintar(); toast('✅ Registrado'); }; }
      const del = e.target.closest('[data-del]'); if (del && confirm('¿Borrar este registro?')) { const [id, al] = del.dataset.del.split('|'); await api('incidencia', { id: +id, alumno_id: +al, borrar: 1 }); pintar(); }
    };
    pintar();
  }
  async function tComunicados(T, D) {
    const L = await api('comunicados?aula=' + D.aula.id).catch(() => ({ comunicados: [], familias: 0 })); if (!T.isConnected) return;
    T.innerHTML = `<div class="card"><h3>📣 Enviar comunicado a las familias de esta aula</h3><form><label>Título</label><input name="titulo" required><label>Mensaje</label><textarea name="texto" rows="4" required></textarea><label class="fila" style="font-weight:600"><input type="checkbox" name="correo" checked style="width:auto"> 📧 Enviar también por correo a las familias</label><button class="btn" style="margin-top:10px">Publicar</button></form><p class="small muted">Lo verán en su panel y en su correo. También se abre WhatsApp para mandarlo a tu grupo.</p></div>${L.comunicados.length ? `<div class="card" style="margin-top:12px"><h3>👁️ ¿Quiénes ya lo leyeron?</h3><div class="lista">${L.comunicados.map(c => `<div style="flex-wrap:wrap"><div style="flex:1;min-width:180px"><b>${esc(c.titulo)}</b><br><small class="muted">${fmtF(c.creado.slice(0, 10))}</small></div><span class="chip ${L.familias && c.leidos === L.familias ? 'bajo' : ''}">✅ ${c.leidos} de ${L.familias} enterados</span>${c.faltan.length ? `<details style="width:100%"><summary class="small">Faltan (${c.faltan.length})</summary><div class="small muted">${c.faltan.map(esc).join(', ')}</div></details>` : ''}</div>`).join('')}</div></div>` : ''}`;
    T.querySelector('form').onsubmit = async e => { e.preventDefault(); await conBoton(e.target.querySelector('button'), async () => { const f = form(e.target), r = await api('comunicado', { ...f, aula_id: D.aula.id }); e.target.reset(); toast(r.correos ? `✅ Publicado y enviado a ${r.correos} familia(s) 📧` : '✅ Comunicado publicado'); window.open('https://wa.me/?text=' + encodeURIComponent(`📣 ${f.titulo}\n\n${f.texto}\n\nVer más en ${location.origin}`), '_blank'); }); };
  }
  // 📧 Correos a las familias (un clic)
  const PLANTILLAS = {
    tarea: { e: '📝', n: 'Tarea', asunto: 'Tarea para {alumno}', cuerpo: 'Le recordamos que {alumno} tiene una tarea pendiente.\n\nGracias por acompañarlo(a) en casa 💙', boton: 'Ver la tarea' },
    reunion: { e: '🎥', n: 'Reunión', asunto: 'Reunión de padres de familia', cuerpo: 'Le invitamos a la reunión de padres de familia del aula. Su participación es muy importante para el aprendizaje de {alumno}.', boton: 'Entrar a la reunión' },
    comunicado: { e: '📣', n: 'Comunicado', asunto: 'Comunicado importante', cuerpo: 'Estimada familia:\n\n', boton: 'Más información' },
    recordatorio: { e: '⏰', n: 'Recordatorio', asunto: 'Recordatorio para mañana', cuerpo: 'Le recordamos que mañana {alumno} debe traer:\n\n', boton: '' },
    felicitacion: { e: '🌟', n: 'Felicitación', asunto: '¡Felicitaciones a {alumno}! 🌟', cuerpo: 'Queremos contarle que {alumno} tuvo un gran desempeño esta semana. ¡Gracias por su apoyo en casa!', boton: '' },
  };
  async function tCorreos(T, D) {
    const r = await api('correos?aula=' + D.aula.id), FAM = await api('familias?aula=' + D.aula.id).catch(() => ({ familias: [], sinFamilia: [] })); if (!T.isConnected) return; let tipo = 'reunion';
    const pintarForm = () => { const P = PLANTILLAS[tipo];
      return `<form id="fc"><div class="fila" style="margin-bottom:8px">${Object.entries(PLANTILLAS).map(([k, x]) => `<button type="button" class="btn ${k === tipo ? '' : 'sec'} sm" data-tipo="${k}">${x.e} ${x.n}</button>`).join('')}</div>
<label>Asunto</label><input name="asunto" value="${esc(P.asunto)}" required><label>Mensaje</label><textarea name="cuerpo" rows="6" required>${esc(P.cuerpo)}</textarea><p class="small muted" style="margin:4px 0 0">Escribe <b>{nombre}</b> y <b>{alumno}</b>: se cambian solos por el nombre del papá o mamá y de su hijo(a).</p>
${tipo === 'reunion' ? `<div class="grid g2"><div><label>Fecha</label><input type="date" name="fecha" value="${hoy()}"></div><div><label>Hora</label><input type="time" name="hora" value="19:00"></div></div><label>Enlace de la reunión (Meet o Zoom)</label><input name="url" value="${esc(D.aula.meet || '')}" placeholder="https://meet.google.com/...">` : `<label>Enlace (opcional)</label><input name="url" placeholder="https://...">`}
${P.boton !== '' ? `<label>Texto del botón</label><input name="boton" value="${esc(P.boton)}">` : ''}
<label>¿A quién?</label><select name="quien"><option value="todos">👨‍👩‍👧 Todas las familias del aula (${r.familias})</option><option value="algunos">Elegir alumnos…</option></select><div id="algunos" hidden class="card" style="margin-top:6px;max-height:220px;overflow:auto">${D.alumnos.map(a => `<label class="fila" style="margin:2px 0;font-weight:500"><input type="checkbox" value="${a.id}" style="width:auto"> ${esc(a.apellidos + ', ' + a.nombres)}</label>`).join('')}</div>
<div class="card" style="margin-top:10px;padding:10px 12px;background:#f8fbff"><b class="small">Enviar también:</b>
<label class="chk"><input type="checkbox" name="enApp" checked> 💬 Avisar dentro de ProfeTok (lo ven en su panel, aunque no revisen el correo)</label>
<label class="chk"><input type="checkbox" name="copiaMi"> 📩 Enviarme una copia a mí</label></div>
<button class="btn" style="margin-top:14px;width:100%;font-size:1.05rem">📧 Enviar con un clic</button></form>`; };
    T.innerHTML = `<div class="grid g2"><div class="card"><h3>📧 Enviar correo a las familias</h3>${r.listo ? '' : '<p class="aviso-dudas">⚠️ El envío automático aún no está activado por el administrador. Mientras tanto, usa <b>«📨 Enviar desde mi Gmail»</b>: se abre tu correo con todas las familias ya puestas.</p>'}${r.familias ? '' : '<p class="muted small">Ninguna familia tiene cuenta todavía: invítalas con el botón 👨‍👩‍👧 en Alumnos.</p>'}<div id="cf">${pintarForm()}</div><div class="fila" style="margin-top:8px"><button type="button" class="btn wa" data-wa style="flex:1">📱 Enviar por WhatsApp</button><button type="button" class="btn ${r.listo ? 'sec' : ''}" data-gmail style="flex:1">📨 Enviar desde mi Gmail</button><button type="button" class="btn sec sm" data-mailto title="Outlook, Hotmail u otro correo">✉️ Otro correo</button></div><p class="small muted">Este mes van ${r.usados} correos enviados desde tu cuenta. Con Gmail, las familias van en copia oculta (no ven los correos de las demás).</p></div>
<div><div class="card"><h3>👨‍👩‍👧 Familias conectadas (${FAM.familias.length})</h3><p class="small muted">Se suman solas cuando una familia se registra con tu enlace de invitación.</p>${FAM.familias.length ? `<div class="lista">${FAM.familias.map(f => `<div><div style="flex:1;min-width:0"><b>${esc(f.nombre)}</b> <small class="muted">${esc(f.parentesco || '')} de ${esc(f.alumno)}</small><br><small>${esc(f.email)}${f.no_correo ? ' · 🚫 no recibe correos' : ''}</small></div><button class="btn sec sm" data-clavefam="${f.id}" title="Enlace para nueva contraseña">🔑</button>${f.telefono ? `<a class="btn wa sm" target="_blank" rel="noopener" href="https://wa.me/51${esc(String(f.telefono).replace(/\D/g, '').slice(-9))}">💬</a>` : ''}</div>`).join('')}</div><button class="btn sec sm" data-copiar style="margin-top:8px">📋 Copiar todos los correos</button>` : ''}
${FAM.sinFamilia.length ? `<p class="small" style="margin-top:10px">⏳ Aún sin familia conectada (${FAM.sinFamilia.length}): ${FAM.sinFamilia.slice(0, 12).map(a => esc(a.nombres.split(' ')[0])).join(', ')}${FAM.sinFamilia.length > 12 ? '…' : ''}. <a href="#/aula/${D.aula.id}/alumnos">Invítalas desde Alumnos 👨‍👩‍👧</a></p>` : ''}</div>
<div class="card" style="margin-top:12px"><h3>🕘 Enviados</h3>${r.campanas.length ? `<div class="lista">${r.campanas.map(c => `<div><span style="font-size:1.3rem">${PLANTILLAS[c.tipo]?.e || '✉️'}</span><div style="flex:1;min-width:0"><b>${esc(c.asunto)}</b><br><small class="muted">${esc(c.creado.slice(0, 16))} · ${c.estado === 'enviada' ? '✅' : '⏳'} ${c.enviados}/${c.total} enviados${c.fallidos ? ` · ⚠️ ${c.fallidos} fallidos` : ''}</small></div></div>`).join('')}</div>` : '<p class="muted">Aún no enviaste correos.</p>'}</div></div></div>`;
    const ligar = () => { const f = $('#fc'); f.quien.onchange = () => { $('#algunos').hidden = f.quien.value !== 'algunos'; };
      f.onsubmit = async e => { e.preventDefault(); const x = form(f), alumnos = f.quien.value === 'algunos' ? [...$('#algunos').querySelectorAll('input:checked')].map(i => +i.value) : null; if (alumnos && !alumnos.length) return toast('Elige al menos un alumno');
        const detalle = tipo === 'reunion' && x.fecha ? `📅 ${new Date(x.fecha + 'T12:00:00').toLocaleDateString('es-PE', { weekday: 'long', day: 'numeric', month: 'long' })}${x.hora ? ' · 🕖 ' + x.hora : ''}` : '';
        const enApp = f.enApp?.checked, copiaMi = f.copiaMi?.checked, textoCom = String(x.cuerpo).replace(/\{nombre\}/g, 'familia').replace(/\{alumno\}/g, 'su hijo(a)');
        if (!confirm(`¿Enviar «${x.asunto}» a ${alumnos ? 'las familias elegidas' : r.familias + ' familia(s)'}?`)) return;
        await conBoton(f.querySelector('button.btn:last-child'), async () => {
          const partes = [];
          if (enApp) { try { await api('comunicado', { aula_id: D.aula.id, titulo: x.asunto, texto: textoCom, correo: false }); partes.push('💬 avisadas en su panel'); } catch (_) {} }
          try { const res = await api('correo', { aula_id: D.aula.id, tipo, asunto: x.asunto, cuerpo: x.cuerpo, url: x.url, boton: x.boton || PLANTILLAS[tipo].boton || 'Abrir', detalle, alumnos, copiaMi }); partes.push(`📧 ${res.total} por correo`); }
          catch (err) { if (!enApp) throw err; }
          toast(partes.length ? ('✅ ' + partes.join(' · ')) : '✅ Listo'); tCorreos(T, D);
        }); }; };
    const correosDe = () => { const f = $('#fc'), algunos = f.quien.value === 'algunos' ? new Set([...$('#algunos').querySelectorAll('input:checked')].map(i => D.alumnos.find(a => a.id === +i.value)).filter(Boolean).map(a => `${a.nombres} ${a.apellidos || ''}`.trim())) : null;
      return [...new Set(FAM.familias.filter(x => !x.no_correo && (!algunos || algunos.has(x.alumno.trim()))).map(x => x.email))]; };
    const textoDe = () => { const x = form($('#fc')), det = tipo === 'reunion' && x.fecha ? `\n\n📅 ${new Date(x.fecha + 'T12:00:00').toLocaleDateString('es-PE', { weekday: 'long', day: 'numeric', month: 'long' })}${x.hora ? ' · 🕖 ' + x.hora : ''}` : '';
      return { asunto: x.asunto, cuerpo: `Estimada familia:\n\n${String(x.cuerpo).replace(/\{nombre\}/g, 'familia').replace(/\{alumno\}/g, 'su hijo(a)')}${det}${x.url ? '\n\n🔗 ' + x.url : ''}\n\nAtentamente,\n${YO.usuario.nombre}\n${YO.colegio?.nombre || ''}` }; };
    const comApp = async () => { const f = $('#fc'); if (!f?.enApp?.checked) return false; const x = form(f); try { await api('comunicado', { aula_id: D.aula.id, titulo: x.asunto, texto: String(x.cuerpo).replace(/\{nombre\}/g, 'familia').replace(/\{alumno\}/g, 'su hijo(a)'), correo: false }); return true; } catch (_) { return false; } };
    T.onclick = async e => { const g = s => e.target.closest(s);
      if (g('[data-wa]')) { const t = textoDe(); window.open('https://wa.me/?text=' + encodeURIComponent(`📣 ${t.asunto}\n\n${t.cuerpo}`), '_blank'); if (await comApp()) { toast('📱 WhatsApp abierto · 💬 avisadas en ProfeTok'); tCorreos(T, D); } else toast('📱 WhatsApp abierto: elige tu grupo y envía.'); return; }
      if (g('[data-gmail]') || g('[data-mailto]')) { const f = $('#fc'), to = correosDe(); if (f?.copiaMi?.checked && YO.usuario.email && !to.includes(YO.usuario.email)) to.push(YO.usuario.email); if (!to.length) return toast('No hay familias con correo para enviar'); const t = textoDe();
        const u = g('[data-gmail]') ? `https://mail.google.com/mail/?view=cm&fs=1&bcc=${encodeURIComponent(to.join(','))}&su=${encodeURIComponent(t.asunto)}&body=${encodeURIComponent(t.cuerpo)}` : `mailto:?bcc=${encodeURIComponent(to.join(','))}&subject=${encodeURIComponent(t.asunto)}&body=${encodeURIComponent(t.cuerpo)}`;
        window.open(u, '_blank'); const app = await comApp(); toast(`📨 Listo: ${to.length} en copia oculta${app ? ' · 💬 avisadas en ProfeTok' : ''}. Revisa y presiona Enviar.`); if (app) tCorreos(T, D); return; }
      const kf = g('[data-clavefam]'); if (kf) { const r = await api('clave-enlace', { usuario_id: +kf.dataset.clavefam }); modalClave(r, { usuario_id: +kf.dataset.clavefam }); return; }
      if (g('[data-copiar]')) { navigator.clipboard?.writeText(FAM.familias.filter(x => !x.no_correo).map(x => x.email).join(', ')); toast('📋 Correos copiados'); return; }
      const b = g('[data-tipo]'); if (!b) return; tipo = b.dataset.tipo; $('#cf').innerHTML = pintarForm(); ligar(); };
    ligar();
    try { const pf = JSON.parse(sessionStorage.getItem('prefill') || 'null'); if (pf) { sessionStorage.removeItem('prefill'); tipo = 'comunicado'; $('#cf').innerHTML = pintarForm(); ligar(); $('#fc').asunto.value = pf.asunto; $('#fc').cuerpo.value = pf.cuerpo; toast('✍️ Texto de tu asistente listo: revisa y envía'); } } catch (e) {}
  }
  // 🤖 Mi asistente (IA)
  const ACCIONES = [
    ['📝', 'Sesión de aprendizaje', 'Crea una sesión de aprendizaje completa (CNEB) para {aula} del área de [área] sobre el tema: [tema]. Duración: 90 minutos.'],
    ['❓', 'Examen con respuestas', 'Crea un examen de 10 preguntas (opción múltiple y preguntas abiertas) para {aula} de [área] sobre [tema]. Incluye la clave de respuestas al final.'],
    ['📏', 'Rúbrica AD/A/B/C', 'Crea una rúbrica con niveles AD, A, B y C para evaluar [producto o evidencia] en {aula}, con criterios claros.'],
    ['📄', 'Ficha de trabajo', 'Crea una ficha de trabajo imprimible y divertida para {aula} sobre [tema], con 6 actividades variadas.'],
    ['🧮', 'Problemas de matemática', 'Crea 8 problemas de matemática contextualizados en la realidad peruana (mercado, chacra, combi, fiestas) para {aula} sobre [tema], con soluciones.'],
    ['📅', 'Unidad didáctica', 'Planifica una unidad didáctica de 4 semanas para {aula} en [área] a partir de esta situación significativa: [situación].'],
    ['📋', 'Conclusiones descriptivas', 'Redacta 3 conclusiones descriptivas para la libreta de un estudiante que está en nivel [AD/A/B/C] en [área], con fortalezas en [fortaleza] y dificultades en [dificultad].'],
    ['🚦', 'Plan de apoyo', 'Según mis aulas, ¿quiénes necesitan apoyo? Dame un plan de apoyo de 2 semanas con actividades concretas para ellos y cómo involucrar a sus familias.'],
    ['💬', 'Mensaje para padres', 'Redacta un mensaje amable y breve para las familias de {aula} sobre [tema].'],
    ['🎉', 'Dinámicas y juegos', 'Dame 5 dinámicas motivadoras de inicio de clase para {aula}, de 5 minutos cada una, con materiales sencillos.'],
    ['🧩', 'Adaptar para NEE', 'Adapta esta actividad para un estudiante con [necesidad educativa]: [describe la actividad].'],
    ['📨', 'Oficio o informe', 'Redacta un [oficio / informe / solicitud] dirigido a la dirección sobre [asunto], con formato formal.'],
  ];
  // 📄 Descargar un texto como documento Word (.doc) — mismo truco de Office que el Centro, sin librerías.
  const descargarDocWord = (titulo, htmlInterno) => {
    const t = esc(titulo || 'Documento');
    const html = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40"><head><meta charset="utf-8"><title>${t}</title><style>body{font-family:Calibri,Arial,sans-serif;color:#1e293b;line-height:1.5}h1{font-size:18pt;color:#0369a1}h3,h4,h5{color:#0369a1}table{border-collapse:collapse}td{border:1px solid #94a3b8;padding:4px 8px}</style></head><body><h1>${t}</h1>${htmlInterno}</body></html>`;
    const blob = new Blob(['﻿', html], { type: 'application/msword' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
    a.download = (titulo || 'documento').replace(/[^\w\sáéíóúñ-]+/gi, '').trim().slice(0, 60) + '.doc';
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 3000);
  };
  const tituloDe = t => (/^#+\s*(.+)$/m.exec(t || '')?.[1] || String(t || '').split('\n').find(x => x.trim()) || 'Documento de Libretín').replace(/[*#]/g, '').trim().slice(0, 80);
  // 🔊 Leer en voz alta (voz gratis del navegador, es-PE). Un toque lee; otro toque detiene.
  let _tts = null; // { btn, lbl }
  const limpiarParaVoz = t => String(t || '').replace(/```[\s\S]*?```/g, ' ').replace(/[#*_`>|]/g, ' ').replace(/^\s*[-•]\s*/gm, '. ').replace(/\s+/g, ' ').trim();
  const pararVoz = () => { try { speechSynthesis.cancel(); } catch (e) {} if (_tts && _tts.btn && _tts.btn.isConnected) _tts.btn.innerHTML = _tts.lbl; _tts = null; };
  const leerVoz = (btn, texto) => {
    if (!('speechSynthesis' in window)) return toast('Tu navegador no puede leer en voz alta, profe.');
    const activo = _tts && _tts.btn === btn; pararVoz(); if (activo) return; // tocar de nuevo = detener
    const t = limpiarParaVoz(texto); if (!t) return;
    const u = new SpeechSynthesisUtterance(t.slice(0, 6000)); u.lang = 'es-PE'; u.rate = 1;
    try { const v = speechSynthesis.getVoices().find(x => /es[-_]/i.test(x.lang)); if (v) u.voice = v; } catch (e) {}
    const lbl = btn.innerHTML; _tts = { btn, lbl }; btn.innerHTML = '⏹️ Detener';
    u.onend = u.onerror = () => { if (_tts && _tts.btn === btn) { if (btn.isConnected) btn.innerHTML = lbl; _tts = null; } };
    try { speechSynthesis.speak(u); } catch (e) { pararVoz(); }
  };
  const md = t => { const L = esc(t).split('\n'); let h = '', lista = false, tabla = [];
    const flushT = () => { if (!tabla.length) return; const filas = tabla.filter(r => !/^\s*\|?\s*:?-{2,}/.test(r)); h += `<div class="scroll" style="max-height:none;margin:8px 0"><table class="tabla">${filas.map((r, i) => `<tr>${r.replace(/^\s*\||\|\s*$/g, '').split('|').map(c => i ? `<td>${c.trim()}</td>` : `<th>${c.trim()}</th>`).join('')}</tr>`).join('')}</table></div>`; tabla = []; };
    for (let l of L) { if (/^\s*\|.*\|\s*$/.test(l)) { if (lista) { h += '</ul>'; lista = false; } tabla.push(l); continue; } flushT();
      l = l.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
      if (/^#{1,4}\s/.test(l)) { if (lista) { h += '</ul>'; lista = false; } h += `<h3 style="margin:14px 0 6px;color:var(--c)">${l.replace(/^#+\s/, '')}</h3>`; }
      else if (/^\s*([-*•]|\d+[.)])\s/.test(l)) { if (!lista) { h += '<ul style="margin:4px 0 8px;padding-left:20px">'; lista = true; } h += `<li>${l.replace(/^\s*([-*•]|\d+[.)])\s/, '')}</li>`; }
      else { if (lista) { h += '</ul>'; lista = false; } h += l.trim() ? `<p style="margin:6px 0">${l}</p>` : ''; } }
    flushT(); if (lista) h += '</ul>'; return h; };
  async function asistenteV() {
    app.innerHTML = marco(menuStaff(), '#/asistente'); const M = $('#main');
    let A; try { A = await api('asistente'); } catch (e) { M.innerHTML = `<div class="card vacio">${esc(e.message)}</div>`; return; } if (!M.isConnected) return;
    const aulaTxt = () => { const a = A.aulas.find(x => x.id === +($('#asAula')?.value || 0)); return a ? `${a.nombre} (${[a.nivel, a.grado].filter(Boolean).join(' ')})` : 'mi aula'; };
    const burbuja = m => m.rol === 'user' ? `<div style="align-self:flex-end;max-width:85%;background:var(--c);color:#fff;border-radius:16px 16px 4px 16px;padding:10px 14px;white-space:pre-wrap">${esc(m.texto)}</div>`
      : `<div class="card" data-msg="${m.id}" style="align-self:flex-start;max-width:100%;border-radius:16px 16px 16px 4px"><div class="fila" style="margin-bottom:4px"><img src="/libretin.svg" alt="" style="width:30px"><b>Libretín</b></div><div class="resp">${md(m.texto)}</div><div class="fila noprint" style="margin-top:8px;gap:6px"><button class="btn sec sm" data-copiar="${m.id}">📋 Copiar</button><button class="btn sec sm" data-leer="${m.id}">🔊 Escuchar</button><button class="btn sec sm" data-word="${m.id}">📄 Word</button><button class="btn sec sm" data-imprimir="${m.id}">🖨️ Imprimir</button><button class="btn sec sm" data-correo="${m.id}">📧 Enviar a familias</button></div></div>`;
    const EJEMPLOS = [
      ['📝', 'Una sesión de Comunicación para 3.° de primaria sobre la familia'],
      ['❓', 'Un examen de 10 preguntas de Ciencia (5.°) sobre el cuerpo humano'],
      ['💬', 'Un mensaje para las familias: reunión el viernes a las 4 p. m.'],
      ['🧮', '5 problemas de matemática con contexto de mercado para 4.°'],
    ];
    const SEG = [
      ['✂️', 'Más corto', 'Hazlo más corto, por favor.'],
      ['🧒', 'Más simple', 'Explícalo más simple, para mis estudiantes.'],
      ['📝', 'Para el cuaderno', 'Dámelo listo para copiar al cuaderno.'],
      ['🌱', 'Más ejemplos', 'Agrega 2 o 3 ejemplos más, de la realidad peruana.'],
    ];
    const vacioHTML = `<div class="card vacio" style="text-align:left">🙌 Hola, profe. Tócame un ejemplo o escríbeme lo que necesitas:<div class="fila" style="gap:6px;flex-wrap:wrap;margin-top:10px">${EJEMPLOS.map(([i, t], k) => `<button class="btn sec sm" data-ej="${k}" style="text-align:left;white-space:normal">${i} ${esc(t)}</button>`).join('')}</div></div>`;
    const segHTML = `<div class="seg-row noprint" style="display:flex;gap:6px;flex-wrap:wrap;align-self:flex-start;margin:-2px 0 2px 2px">${SEG.map((s, k) => `<button class="btn sec sm" data-seg="${k}" style="padding:5px 9px;font-size:.8rem">${s[0]} ${s[1]}</button>`).join('')}</div>`;
    M.innerHTML = `<div class="grid" style="grid-template-columns:minmax(0,1fr);gap:12px">
<div class="card" style="background:linear-gradient(135deg,#e0f2fe,#fff)"><div class="fila"><img src="/libretin.svg" alt="" style="width:76px"><div style="flex:1;min-width:220px"><h2 style="margin:0">🤖 Mi asistente</h2><p class="muted" style="margin:4px 0 0">Soy Libretín, tu ayudante con inteligencia artificial. Conozco el <b>CNEB</b>, tus aulas y cursos, y quiénes necesitan apoyo. Pídeme lo que necesites y te lo dejo <b>listo para imprimir, copiar o enviar a las familias</b>.</p></div><span class="chip">${A.suIA ? '⚡ Tu IA · sin límite' : A.uso + '/' + A.limite + ' este mes'}</span></div>
<button class="btn" data-llamar style="margin-top:12px;width:100%;font-size:1.05rem;background:linear-gradient(135deg,#0ea5e9,#2563eb);color:#fff;border:none">🎙️ Hablar con Libretín por voz</button>
<p class="small muted" style="text-align:center;margin:6px 0 0">Habla y Libretín te responde con voz, como una llamada. 🔁</p>
<details style="margin-top:10px"><summary style="cursor:pointer;font-weight:700">💡 ¿Cómo te ahorro tiempo? (toca para ver)</summary><div class="grid g3" style="margin-top:8px">${[['⏱️', 'Planifica en minutos', 'Sesiones, unidades y ...listas para tu carpeta pedagógica.'], ['📝', 'Evalúa mejor', 'Exámenes con respuestas, rúbricas AD/A/B/C y conclusiones descriptivas para la libreta.'], ['🚦', 'Apoya a tiempo', 'Te digo quiénes van mal y te doy un plan de refuerzo con actividades.'], ['💬', 'Comunica mejor', 'Mensajes amables para las familias, que envías por correo con un clic.'], ['🧩', 'Incluye a todos', 'Adapta actividades para estudiantes con necesidades educativas especiales.'], ['📨', 'Papeleo rápido', 'Oficios, informes y solicitudes con formato formal.']].map(([i, t, d]) => `<div class="feat"><span class="ic" style="width:42px;height:42px;font-size:1.3rem">${i}</span><div><b>${t}</b><div class="small muted">${d.replace(' y ...', ', fichas y problemas')}</div></div></div>`).join('')}</div></details></div>
<div class="card" id="miIA" style="background:linear-gradient(135deg,#f0fdf4,#fff)"><div class="small muted">Cargando…</div></div>
<div class="card"><div class="fila" style="margin-bottom:8px"><b>Para el aula:</b><select id="asAula" style="width:auto">${A.aulas.map(a => `<option value="${a.id}">${esc(a.nombre)}</option>`).join('') || '<option value="">(crea tu aula)</option>'}</select></div><div class="fila" style="gap:6px">${ACCIONES.map(([i, t], k) => `<button class="btn sec sm" data-acc="${k}">${i} ${t}</button>`).join('')}</div></div>
<div id="asAviso"></div>
<div id="chat" style="display:flex;flex-direction:column;gap:10px">${A.historial.length ? A.historial.map(burbuja).join('') : vacioHTML}</div>
<style>
.gbar{position:sticky;bottom:8px;display:flex;flex-direction:column;gap:6px;z-index:5}
.gbar .adj{display:flex;gap:6px;flex-wrap:wrap}
.gbar .chip-adj{display:flex;align-items:center;gap:6px;background:#eef2ff;border:1px solid #c7d2fe;border-radius:12px;padding:4px 8px;font-size:.85rem;max-width:230px}
.gbar .chip-adj img{width:30px;height:30px;object-fit:cover;border-radius:6px}
.gbar .chip-adj b{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.gbar .chip-adj .qx{cursor:pointer;border:none;background:none;font-size:1rem;color:#475569;padding:0 2px}
.gbar .pill{display:flex;align-items:flex-end;gap:4px;background:#fff;border:1px solid #cbd5e1;border-radius:26px;padding:6px 6px 6px 8px;box-shadow:0 2px 10px rgba(2,8,23,.06)}
.gbar textarea{flex:1;border:none;outline:none;resize:none;max-height:150px;font:inherit;padding:9px 4px;background:transparent;color:inherit}
.gbar .ic{flex:0 0 auto;width:42px;height:42px;border-radius:50%;border:none;background:#f1f5f9;font-size:1.3rem;line-height:1;cursor:pointer;display:flex;align-items:center;justify-content:center}
.gbar .ic:hover{background:#e2e8f0}
.gbar .send{flex:0 0 auto;width:44px;height:44px;border-radius:50%;border:none;background:linear-gradient(135deg,#0ea5e9,#2563eb);color:#fff;font-size:1.2rem;cursor:pointer}
.gbar .send:disabled{opacity:.5}
.gmenu{position:fixed;z-index:60;background:#fff;border:1px solid #e2e8f0;border-radius:14px;box-shadow:0 10px 34px rgba(2,8,23,.2);padding:6px;min-width:216px}
.gmenu button{display:flex;align-items:center;gap:10px;width:100%;border:none;background:none;padding:11px 12px;border-radius:10px;font:inherit;cursor:pointer;text-align:left;color:#0f172a}
.gmenu button:hover{background:#f1f5f9}
.gmenu .em{font-size:1.35rem;width:26px;text-align:center}
.gmenu small{display:block;color:#64748b;font-size:.78rem}
</style>
<form id="asF" class="gbar">
  <div class="adj" id="asAdj"></div>
  <div class="pill">
    <button type="button" class="ic" id="asMas" title="Adjuntar foto, imagen o archivo" aria-label="Adjuntar">＋</button>
    <textarea name="mensaje" rows="1" placeholder="Pregúntale a Libretín…"></textarea>
    <button type="button" class="ic" id="asMic" title="Dictar con el micrófono" aria-label="Dictar">🎤</button>
    <button class="send" title="Enviar" aria-label="Enviar">➤</button>
  </div>
  <input type="file" id="asFoto" accept="image/*" capture="environment" hidden>
  <input type="file" id="asArch" accept=".txt,.md,.csv,.rtf,.json,text/plain" hidden>
</form>
<div class="cent" style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap"><button class="btn sec sm" data-llamar>📞 Hablar con Libretín</button><button class="btn sec sm" data-borrar>🗑 Borrar conversación</button>${A.listo ? '' : '<p class="small muted">⏳ El asistente se está activando.</p>'}</div></div>`;
    montarMiIA();
    const chat = $('#chat'), F = $('#asF'), textos = Object.fromEntries(A.historial.map(m => [m.id, m.texto]));
    const pintarSeg = () => { if (!chat) return; chat.querySelector('.seg-row')?.remove(); const last = chat.lastElementChild; if (last && last.matches && last.matches('[data-msg]')) chat.insertAdjacentHTML('beforeend', segHTML); };
    // ⚡ Aviso cuando quedan pocas consultas gratis: invita a conectar su Gemini (sin límite).
    const pintarAviso = (uso, limite) => {
      const box = $('#asAviso'); if (!box) return;
      if (A.suIA || !limite || uso / limite < 0.7) { box.innerHTML = ''; return; }
      const restan = Math.max(0, limite - uso);
      box.innerHTML = `<div class="card" style="background:linear-gradient(135deg,#fef9c3,#fff);border-color:#fde68a"><div class="fila" style="gap:10px"><span style="font-size:26px">⚡</span><div style="flex:1;min-width:190px"><b>${restan === 0 ? 'Usaste tus consultas gratis de este mes' : 'Te ' + (restan === 1 ? 'queda 1 consulta gratis' : 'quedan ' + restan + ' consultas gratis') + ' este mes'}</b><div class="small muted">Conecta tu propio Gemini (gratis) y pídele a Libretín <b>sin límite</b>.</div></div><button class="btn sm" data-iraconectar>🔑 Conectar gratis</button></div></div>`;
    };
    const ctxLib = { api, nombre: (YO.usuario && YO.usuario.nombre) || '' };
    const asMic = $('#asMic');
    if (asMic && window.LIBRETIN && window.LIBRETIN.dictado) {
      const toggleMic = window.LIBRETIN.dictado(F.mensaje, { onEstado: on => { asMic.textContent = on ? '⏹️' : '🎤'; asMic.style.background = on ? '#ef4444' : ''; asMic.style.color = on ? '#fff' : ''; }, onTexto: () => F.mensaje.focus() });
      asMic.onclick = toggleMic;
    } else if (asMic) { asMic.style.display = 'none'; }
    // 📎 Adjuntos estilo Gemini: 📷 Foto (Libretín la lee), 🖼️ Imagen (la genera) y 📄 Texto/archivo.
    let pend = null; // {tipo:'foto',url,nombre} | {tipo:'texto',nombre,contenido}
    const asAdj = $('#asAdj'), asMas = $('#asMas'), asFoto = $('#asFoto'), asArch = $('#asArch'), ta = F.mensaje;
    const autoGrow = () => { ta.style.height = 'auto'; ta.style.height = Math.min(150, ta.scrollHeight) + 'px'; };
    ta.addEventListener('input', autoGrow);
    const renderAdj = () => {
      if (!pend) { asAdj.innerHTML = ''; return; }
      asAdj.innerHTML = `<div class="chip-adj">${pend.tipo === 'foto' ? `<img src="${pend.url}" alt="">` : '📄'} <b>${esc(pend.nombre || (pend.tipo === 'foto' ? 'Foto' : 'Documento'))}</b> <button type="button" class="qx" title="Quitar">✕</button></div>`;
      asAdj.querySelector('.qx').onclick = () => { pend = null; renderAdj(); };
    };
    const comprimirFoto = file => new Promise((res, rej) => {
      const fr = new FileReader();
      fr.onload = () => { const img = new Image(); img.onload = () => {
        let w = img.naturalWidth, h = img.naturalHeight; const MX = 1280; if (w > MX || h > MX) { const s = MX / Math.max(w, h); w = Math.round(w * s); h = Math.round(h * s); }
        const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(img, 0, 0, w, h);
        try { res(c.toDataURL('image/jpeg', 0.82)); } catch (e) { rej(e); }
      }; img.onerror = rej; img.src = fr.result; };
      fr.onerror = rej; fr.readAsDataURL(file);
    });
    const cerrarMenu = () => { document.querySelector('.gmenu')?.remove(); document.removeEventListener('click', fueraMenu, true); };
    function fueraMenu(e) { if (!e.target.closest('.gmenu') && e.target !== asMas) cerrarMenu(); }
    asMas.onclick = () => {
      if (document.querySelector('.gmenu')) return cerrarMenu();
      const m = document.createElement('div'); m.className = 'gmenu';
      m.innerHTML = `<button data-m="foto"><span class="em">📷</span><span>Foto<small>Libretín la lee y te ayuda</small></span></button>
        <button data-m="imagen"><span class="em">🖼️</span><span>Imagen<small>Crea una imagen con IA</small></span></button>
        <button data-m="arch"><span class="em">📄</span><span>Texto o archivo<small>Sube un .txt para trabajarlo</small></span></button>`;
      document.body.appendChild(m);
      const r = asMas.getBoundingClientRect(); m.style.left = Math.max(8, Math.min(r.left, innerWidth - m.offsetWidth - 8)) + 'px'; m.style.top = (r.top - m.offsetHeight - 8) + 'px';
      m.onclick = ev => { const b = ev.target.closest('[data-m]'); if (!b) return; const k = b.dataset.m; cerrarMenu(); if (k === 'foto') asFoto.click(); else if (k === 'arch') asArch.click(); else generarImagenChat(); };
      setTimeout(() => document.addEventListener('click', fueraMenu, true), 0);
    };
    asFoto.onchange = async () => { const f = asFoto.files[0]; asFoto.value = ''; if (!f) return; if (!/^image\//.test(f.type)) return toast('Elige una imagen'); try { const url = await comprimirFoto(f); pend = { tipo: 'foto', url, nombre: f.name }; renderAdj(); toast('🙏 Evita fotos con nombres o caras de alumnos'); ta.focus(); } catch (e) { toast('No pude leer la foto'); } };
    asArch.onchange = () => { const f = asArch.files[0]; asArch.value = ''; if (!f) return; if (f.size > 600000) return toast('El archivo es muy grande (máx ~500 KB de texto)'); const fr = new FileReader(); fr.onload = () => { pend = { tipo: 'texto', nombre: f.name, contenido: String(fr.result || '').slice(0, 12000) }; renderAdj(); ta.focus(); }; fr.onerror = () => toast('No pude leer el archivo'); fr.readAsText(f); };
    const generarImagenChat = async () => {
      let p = ta.value.trim(); if (!p) { p = (prompt('¿Qué imagen quieres que cree Libretín?') || '').trim(); if (!p) return; }
      if (p.length < 3) return toast('Describe la imagen, profe');
      ta.value = ''; autoGrow(); chat.querySelector('.vacio')?.remove(); chat.querySelector('.seg-row')?.remove();
      chat.insertAdjacentHTML('beforeend', burbuja({ rol: 'user', texto: '🖼️ ' + p }) + '<div class="card" id="pensando" style="align-self:flex-start"><img src="/libretin.svg" alt="" style="width:30px;vertical-align:middle;animation:flota 1s ease-in-out infinite alternate"> Libretín está dibujando…</div>'); $('#pensando').scrollIntoView({ block: 'end' });
      try { const r = await api('tic/imagen-ia', { prompt: p, w: 1024, h: 1024 }, { timeout: 90000 }); $('#pensando')?.remove();
        if (r.img) { chat.insertAdjacentHTML('beforeend', `<div class="card" style="align-self:flex-start;max-width:100%;border-radius:16px 16px 16px 4px"><div class="fila" style="margin-bottom:4px"><img src="/libretin.svg" alt="" style="width:30px"><b>Libretín</b></div><img src="${r.img}" alt="imagen" style="max-width:100%;border-radius:12px"><div class="fila noprint" style="margin-top:8px;gap:6px"><a class="btn sec sm" href="${r.img}" download="imagen-profetok.png">⬇️ Descargar</a></div></div>`); chat.lastElementChild.scrollIntoView({ block: 'start', behavior: 'smooth' }); }
        else toast(r.aviso || 'No se pudo generar la imagen'); } catch (e) {
        $('#pensando')?.remove(); chat.querySelector('#imgErr')?.remove();
        chat.insertAdjacentHTML('beforeend', `<div class="card" id="imgErr" style="align-self:flex-start;border-color:#fecaca;background:#fef2f2"><b>⚠️ No pude crear la imagen.</b> <span class="small muted">${esc(e.message || '')}</span><div style="margin-top:8px"><button class="btn sec sm" id="imgReint">↻ Reintentar</button></div></div>`);
        const rb = $('#imgReint'); if (rb) rb.onclick = () => { $('#imgErr')?.remove(); ta.value = p; generarImagenChat(); };
        chat.lastElementChild.scrollIntoView({ block: 'end' });
      }
    };
    pintarSeg(); pintarAviso(A.uso, A.limite);
    setTimeout(() => chat.lastElementChild?.scrollIntoView({ block: 'end' }), 50);
    M.onclick = async e => {
      if (e.target.closest('[data-iraconectar]')) { const mi = $('#miIA'); if (mi) { mi.scrollIntoView({ behavior: 'smooth', block: 'center' }); const d = mi.querySelector('details'); if (d) d.open = true; setTimeout(() => mi.querySelector('#iaF [name="clave"]')?.focus(), 500); } return; }
      const ej = e.target.closest('[data-ej]'); if (ej) { const t = EJEMPLOS[+ej.dataset.ej][1]; F.mensaje.value = t; F.mensaje.focus(); autoGrow(); try { F.mensaje.setSelectionRange(t.length, t.length); } catch (_) {} return; }
      const sg = e.target.closest('[data-seg]'); if (sg) { if (F.querySelector('.send').disabled) return toast('Espera la respuesta anterior…'); F.mensaje.value = SEG[+sg.dataset.seg][2]; F.requestSubmit(); return; }
      if (e.target.closest('[data-llamar]')) { if (window.LIBRETIN && window.LIBRETIN.llamada) window.LIBRETIN.llamada(ctxLib); else toast('Actualiza la página, profe'); return; }
      const a = e.target.closest('[data-acc]'); if (a) { const t = ACCIONES[+a.dataset.acc][2].replace('{aula}', aulaTxt()); F.mensaje.value = t; F.mensaje.focus(); const i = t.indexOf('['); if (i >= 0) F.mensaje.setSelectionRange(i, t.indexOf(']', i) + 1); return; }
      const c = e.target.closest('[data-copiar]'); if (c) { navigator.clipboard?.writeText(textos[c.dataset.copiar] || ''); toast('📋 Copiado'); }
      const w = e.target.closest('[data-word]'); if (w) { const t = textos[w.dataset.word] || ''; descargarDocWord(tituloDe(t), md(t)); toast('📄 Descargando en Word…'); }
      const lv = e.target.closest('[data-leer]'); if (lv) { leerVoz(lv, textos[lv.dataset.leer] || ''); return; }
      const p = e.target.closest('[data-imprimir]'); if (p) { const col = YO.colegio || {}; const w = window.open('', '_blank'); w.document.write(`<!doctype html><meta charset="utf-8"><title>${esc(col.nombre || 'ProfeTok')}</title><style>body{font-family:Arial,sans-serif;max-width:800px;margin:24px auto;padding:0 16px;color:#0f172a;line-height:1.5}h3{color:${esc(col.color || '#0284c7')}}table{border-collapse:collapse;width:100%}td,th{border:1px solid #cbd5e1;padding:6px;text-align:left}.enc{border-bottom:3px solid ${esc(col.color || '#0284c7')};margin-bottom:14px;padding-bottom:8px}</style><div class="enc"><b style="font-size:1.2rem">${esc(col.nombre || '')}</b><br><small>${esc(YO.usuario.nombre)} · ${new Date().toLocaleDateString('es-PE')}</small></div>${md(textos[p.dataset.imprimir] || '')}<script>print()<\/script>`); w.document.close(); }
      const co = e.target.closest('[data-correo]'); if (co) { const t = textos[co.dataset.correo] || '', aula = +($('#asAula')?.value || 0); if (!aula) return toast('Primero crea tu aula'); const tit = (/^#+\s*(.+)$/m.exec(t)?.[1] || 'Mensaje de tu docente').replace(/\*/g, '').slice(0, 100); sessionStorage.setItem('prefill', JSON.stringify({ asunto: tit, cuerpo: t.replace(/^#+\s*/gm, '').replace(/\*\*/g, '').slice(0, 3800) })); location.hash = `#/aula/${aula}/correos`; }
      if (e.target.closest('[data-borrar]') && confirm('¿Borrar toda la conversación?')) { pararVoz(); await api('asistente-borrar', {}); asistenteV(); }
    };
    const esTactil = (() => { try { return matchMedia('(pointer:coarse)').matches; } catch (e) { return false; } })();
    F.mensaje.onkeydown = e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey || (!e.shiftKey && !esTactil))) { e.preventDefault(); F.requestSubmit(); } };
    F.onsubmit = async e => { e.preventDefault(); pararVoz(); const t = F.mensaje.value.trim();
      if (!t && !pend) return;
      const envio = { mensaje: t }; let userHTML;
      if (pend && pend.tipo === 'foto') { envio.imagen = pend.url; userHTML = `<div style="align-self:flex-end;max-width:85%;background:var(--c);color:#fff;border-radius:16px 16px 4px 16px;padding:8px"><img src="${pend.url}" alt="" style="max-width:220px;border-radius:10px;display:block">${t ? `<div style="padding:6px 4px 2px;white-space:pre-wrap">${esc(t)}</div>` : ''}</div>`; }
      else if (pend && pend.tipo === 'texto') { envio.mensaje = (t ? t + '\n\n' : '') + `--- Documento adjunto («${pend.nombre}») ---\n` + pend.contenido; userHTML = burbuja({ rol: 'user', texto: (t || '(documento adjunto)') + `\n📄 ${pend.nombre}` }); }
      else { if (/\[[^\]]+\]/.test(t) && !confirm('Todavía hay partes entre [corchetes]. ¿Enviar así?')) return; userHTML = burbuja({ rol: 'user', texto: t }); }
      const pendPrev = pend; pend = null; renderAdj();
      chat.querySelector('.vacio')?.remove(); chat.querySelector('.seg-row')?.remove(); chat.insertAdjacentHTML('beforeend', userHTML + '<div class="card" id="pensando" style="align-self:flex-start"><img src="/libretin.svg" alt="" style="width:30px;vertical-align:middle;animation:flota 1s ease-in-out infinite alternate"> Libretín está ' + (envio.imagen ? 'mirando la foto…' : 'escribiendo…') + '</div>'); F.mensaje.value = ''; autoGrow(); $('#pensando').scrollIntoView({ block: 'end' });
      const progAs = window.progresoIA && window.progresoIA($('#pensando'), { estimado: envio.imagen ? 30 : 22 });
      await conBoton(F.querySelector('.send'), async () => { try { const r = await api('asistente', envio, { timeout: 90000 }); progAs && progAs.fin(true); textos[r.id] = r.texto; $('#pensando')?.remove(); chat.insertAdjacentHTML('beforeend', burbuja({ id: r.id, rol: 'bot', texto: r.texto })); M.querySelector('.chip').textContent = r.limite === 0 ? '⚡ Tu IA · sin límite' : `${r.uso}/${r.limite} este mes`; pintarAviso(r.uso, r.limite); if (A.suIA && r.motor === 'profetok') toast('ℹ️ Tu Gemini personal no contestó esta vez (quizá tu cupo del día); te respondí con el Gemini de ProfeTok. Si se repite, toca «Probar» en «Conecta tu IA».'); const bot = chat.lastElementChild; pintarSeg(); bot.scrollIntoView({ block: 'start', behavior: 'smooth' }); } catch (er) {
        // ⚠️ Falló (o tardó demasiado): devuelvo el texto/adjunto al cuadro y ofrezco Reintentar, sin perder nada.
        progAs && progAs.fin(false); $('#pensando')?.remove(); F.mensaje.value = t; pend = pendPrev; renderAdj();
        chat.querySelector('#asErr')?.remove();
        chat.insertAdjacentHTML('beforeend', `<div class="card" id="asErr" style="align-self:flex-start;border-color:#fecaca;background:#fef2f2"><b>⚠️ No pude responder.</b> <span class="small muted">${esc(er.message)}</span><div style="margin-top:8px"><button class="btn sec sm" id="asReint">↻ Reintentar</button></div></div>`);
        const rb = $('#asReint'); if (rb) rb.onclick = () => { $('#asErr')?.remove(); if (F.requestSubmit) F.requestSubmit(); else F.dispatchEvent(new Event('submit', { cancelable: true })); };
        chat.lastElementChild.scrollIntoView({ block: 'end' });
      } }); };
  }
  // ⚡ Conectar mi IA (Gemini): el docente pega su clave gratis y Libretín usa su cupo (sin costo para ProfeTok).
  async function montarMiIA() {
    const box = $('#miIA'); if (!box) return;
    let S; try { S = await api('tic/ia-estado'); } catch (e) { box.style.display = 'none'; return; }
    const pintar = () => {
      if (!box.isConnected) return;
      const ops = Object.entries(S.modelos || {}).map(([v, t]) => `<option value="${v}"${v === (S.modelo || S.def) ? ' selected' : ''}>${esc(t)}</option>`).join('');
      box.innerHTML = `<div class="fila" style="align-items:flex-start;gap:10px"><span style="font-size:30px">⚡</span><div style="flex:1;min-width:200px"><h3 style="margin:0">Conecta tu propia IA <span class="chip" style="background:#dcfce7;color:#166534">gratis</span></h3>
<p class="small muted" style="margin:4px 0 0">${S.conectada ? `✅ <b>Conectada</b> con Google Gemini (clave ····${esc(S.cola || '')}). Libretín y las Herramientas TIC usan <b>tu</b> cupo gratis.${S.etiqueta ? ' Modelo: <b>' + esc(S.etiqueta) + '</b>.' : ''}` : 'Conecta el cupo <b>gratis</b> de Google Gemini para que Libretín te responda sin gastar tus consultas del plan. Tu clave queda en el servidor de tu colegio.'}</p></div>${S.conectada ? '<div class="fila" style="gap:6px;flex-wrap:wrap"><button class="btn sec sm" id="iaProbar">🔍 Probar</button><button class="btn sec sm" id="iaNuevo">✨ Modelo más nuevo</button><button class="btn sec sm" id="iaDesc">Desconectar</button></div>' : ''}</div>${S.conectada ? '<div id="iaProbaR" class="small" style="margin-top:8px"></div>' : ''}
<details${S.conectada ? '' : ' open'} style="margin-top:10px"><summary style="cursor:pointer;font-weight:700">${S.conectada ? '🔁 Cambiar clave o modelo' : '🔌 Conectar ahora (2 minutos, es gratis)'}</summary>
${S.conectada ? '' : '<a class="btn sec" href="https://aistudio.google.com/apikey" target="_blank" rel="noopener" style="margin:10px 0 2px;width:100%">🔑 Abrir Google AI Studio (gratis) ↗</a>'}
<ol class="small muted" style="margin:8px 0;padding-left:20px;line-height:1.7">
<li>Abre <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener"><b>aistudio.google.com/apikey</b></a> con tu cuenta de Google (gratis).</li>
<li>Toca <b>«Crear clave de API»</b> («Create API key»), acepta y <b>copia</b> la clave (empieza con <code>AIza…</code>).</li>
<li>Pégala aquí abajo, elige el modelo y toca <b>${S.conectada ? 'Actualizar' : 'Conectar'}</b>.</li>
</ol>
<form id="iaF" style="margin-top:2px"><div class="fila" style="gap:8px;flex-wrap:wrap;align-items:center"><input name="clave" type="password" autocomplete="off" spellcheck="false" autocapitalize="off" placeholder="Pega tu clave AIza…" style="flex:1;min-width:170px;font-family:ui-monospace,monospace" required><button type="button" class="btn sec sm" id="iaPegar">📋 Pegar</button><select name="modelo" style="width:auto">${ops}</select><button class="btn" id="iaOk">${S.conectada ? 'Actualizar' : 'Conectar'}</button></div><div class="small" id="iaHint" style="margin:6px 0 0;min-height:18px"></div></form>
<p class="small muted" style="margin:6px 0 0">🔒 Tu clave se guarda <b>cifrada</b> en el servidor de tu colegio; nunca la mostramos completa ni la compartimos. A la IA nunca se envían apellidos ni datos de tus alumnos.${S.compartida ? ' Si algún día falla tu clave, Libretín sigue funcionando con la IA de ProfeTok.' : ''}</p></details>`;
      const F2 = $('#iaF');
      if (F2) {
        const inp = F2.clave, hint = $('#iaHint'), ok = $('#iaOk');
        const revisar = () => {
          const t = (inp.value || '').trim();
          if (!t) { hint.textContent = ''; ok.disabled = false; return; }
          if (/\s/.test(t)) { hint.innerHTML = '⚠️ La clave no lleva espacios — bórralos.'; hint.style.color = '#b45309'; ok.disabled = true; return; }
          if (t.length < 20) { hint.innerHTML = 'Sigue pegando… la clave es larga (empieza con <code>AIza…</code>).'; hint.style.color = '#64748b'; ok.disabled = true; return; }
          if (/^AIza[\w-]{20,}$/.test(t)) { hint.innerHTML = '✅ Se ve bien. Toca <b>' + (S.conectada ? 'Actualizar' : 'Conectar') + '</b>.'; hint.style.color = '#166534'; }
          else { hint.innerHTML = '👍 Lista para probar. (Normalmente empieza con <code>AIza…</code>.)'; hint.style.color = '#64748b'; }
          ok.disabled = false;
        };
        inp.addEventListener('input', revisar);
        const peg = $('#iaPegar');
        if (peg) peg.onclick = async () => {
          try { const t = ((await navigator.clipboard.readText()) || '').trim(); if (!t) return toast('No hay nada copiado. Copia tu clave en AI Studio.'); inp.value = t; revisar(); inp.focus(); toast('📋 Clave pegada'); }
          catch (e) { toast('Toca el recuadro y pega tu clave (mantén presionado → Pegar).'); inp.focus(); }
        };
        F2.onsubmit = async e => {
          e.preventDefault(); const clave = (inp.value || '').trim(); if (!clave) return;
          await conBoton(ok, async () => { const r = await api('tic/ia-conectar', { clave, modelo: F2.modelo.value }); S = Object.assign({}, S, { conectada: true, modelo: r.modelo, cola: r.cola }); toast(r.aviso || '🎉 ¡Gemini conectado! Libretín ya usa tu cupo gratis, sin límite.'); pintar(); });
        };
      }
      const d = $('#iaDesc');
      if (d) d.onclick = async () => { if (!confirm('¿Desconectar tu IA? Libretín volverá a usar la IA de ProfeTok.')) return; await conBoton(d, async () => { await api('tic/ia-desconectar', {}); S = Object.assign({}, S, { conectada: false, cola: '' }); toast('IA desconectada'); pintar(); }); };
      const nv = $('#iaNuevo');
      if (nv) nv.onclick = () => conBoton(nv, async () => { const out = $('#iaProbaR'); if (out) out.innerHTML = '⏳ Buscando el modelo más nuevo de tu Gemini…'; const r = await api('tic/ia-actualizar', {}); S = Object.assign({}, S, { modelo: r.modelo, etiqueta: r.etiqueta }); toast('✨ Ahora usas ' + r.etiqueta); pintar(); });
      const pr = $('#iaProbar');
      if (pr) pr.onclick = async () => { await conBoton(pr, async () => { const out = $('#iaProbaR'); if (out) out.innerHTML = '⏳ Probando tu IA (Gemini)…'; try { const r = await api('tic/ia-probar', {}); if (out) out.innerHTML = `✅ <b>¡Tu Gemini funciona!</b> <span class="muted">(${esc(r.modelo)})</span><br>${esc(r.texto)}`; } catch (e) { if (out) out.innerHTML = `⚠️ <b>Tu IA no respondió:</b> ${esc(e.message)}<br><span class="muted">Revisa tu clave o prueba otro modelo (arriba, en «Cambiar clave o modelo»).</span>`; } }); };
    };
    pintar();
  }
  async function tAjustes(T, D) {
    const editor = ['director', 'secretaria', 'dueno'].includes(YO.usuario.rol), UN = esInst() ? 'grupo' : 'aula';
    const tops = D.cursos.filter(c => !c.curso_padre), hijos = p => D.cursos.filter(c => c.curso_padre === p);
    let cat = { cursos: [] }; try { cat = await api('catalogo'); } catch (e) { } if (!T.isConnected) return;
    const yaTengo = new Set(D.cursos.map(c => (c.nombre || '').trim().toLowerCase()));
    const dispo = cat.cursos.filter(c => c.activo && !yaTengo.has(c.nombre.trim().toLowerCase())), activos = cat.cursos.filter(c => c.activo).length;
    T.innerHTML = `<div class="grid g2"><div class="card"><h3>🏫 Datos del ${UN}</h3><p class="muted small">${esc(D.aula.nombre)} · escala ${D.aula.escala === 'vigesimal' ? '0–20' : 'AD/A/B/C'}${D.aula.meet ? ' · Meet ✅' : ''}</p><button class="btn" data-ed>✏️ Editar ${UN} y enlace de Meet</button></div>
<div class="card"><h3>📚 Cursos de este ${UN}</h3><p class="muted small" style="margin:-4px 0 8px">Un curso puede tener <b>subcursos</b> (ej. Ofimática ▸ Excel, Word). Las notas van en el curso o subcurso de más abajo.</p><div class="lista">${tops.length ? tops.map(c => `<div><span class="chip" style="background:${c.color}22;color:${c.color}">●</span><b style="flex:1">${esc(c.nombre)}</b><button class="btn sec sm" data-addsub="${c.id}" title="Agregar subcurso">➕ sub</button><button class="btn sec sm" data-delc="${c.id}">🗑</button></div>${hijos(c.id).map(s => `<div style="padding-left:20px"><span class="muted">▸</span><b style="flex:1">${esc(s.nombre)}</b><button class="btn sec sm" data-delc="${s.id}">🗑</button></div>`).join('')}`).join('') : '<div class="muted small">Aún no hay cursos. Agrégalos abajo o desde el catálogo del colegio.</div>'}</div><form class="fila fnew" style="margin-top:8px"><input name="nombre" placeholder="Nuevo curso" required style="flex:1"><button class="btn sm">➕</button></form></div></div>
<div class="card" style="margin-top:12px"><h3>📋 Cursos del colegio</h3><p class="muted small" style="margin:-4px 0 10px">Lista común del colegio. Agrega a tu ${UN} los que dictas, sin reescribirlos.</p>
${dispo.length ? `<div class="fila" style="flex-wrap:wrap;gap:6px">${dispo.map(c => `<button class="btn sec sm" data-add="${esc(c.nombre)}">➕ ${esc(c.nombre)}</button>`).join('')}</div>` : `<div class="muted small">${activos ? 'Ya agregaste todos los cursos activos del colegio.' : 'El colegio aún no tiene cursos en el catálogo.'}</div>`}
${editor ? `<hr style="border:none;border-top:1px solid rgba(0,0,0,.08);margin:12px 0"><p class="small" style="font-weight:600;margin:0 0 6px">Gestionar el catálogo (director / secretaría)</p><div class="lista">${cat.cursos.map(c => `<div><b style="flex:1${c.activo ? '' : ';opacity:.5'}">${esc(c.nombre)}${c.activo ? '' : ' <span class="chip">oculto</span>'}</b><button class="btn sec sm" data-togg="${c.id}" data-act="${c.activo ? 0 : 1}">${c.activo ? '🙈 Ocultar' : '👁️ Activar'}</button><button class="btn sec sm" data-delcat="${c.id}">🗑</button></div>`).join('') || '<div class="muted small">Catálogo vacío.</div>'}</div><form class="fila fcat" style="margin-top:8px"><input name="nombre" placeholder="Agregar curso al catálogo" required style="flex:1"><button class="btn sm">➕</button></form>` : ''}</div>`;
    T.onclick = async e => {
      if (e.target.closest('[data-ed]')) return editarAula(D.aula);
      const as = e.target.closest('[data-addsub]'); if (as) { const padre = +as.dataset.addsub, cn = D.cursos.find(c => c.id === padre);
        const d = modal(`<h2>➕ Subcursos de ${esc(cn ? cn.nombre : '')}</h2><p class="small muted" style="margin:-4px 0 10px">Uno por línea (o separados por coma). Ej: Windows, Excel, Access, PowerPoint, Prácticas.</p><form><textarea name="subs" rows="5" placeholder="Windows&#10;Excel&#10;Access&#10;PowerPoint&#10;Prácticas" required></textarea><button class="btn" style="margin-top:12px">Crear</button></form>`);
        d.querySelector('form').onsubmit = async ev => { ev.preventDefault(); const subs = (form(ev.target).subs || '').split(/[\n,]+/).map(s => s.trim()).filter(Boolean); if (!subs.length) return toast('Escribe al menos un subcurso'); await conBoton(ev.target.querySelector('button'), async () => { for (const nombre of subs) await api('curso', { aula_id: D.aula.id, nombre, curso_padre: padre }); d.remove(); toast(`✅ ${subs.length} subcurso(s) creado(s)`); render(); }); }; return; }
      const dc = e.target.closest('[data-delc]'); if (dc && confirm('¿Quitar este curso del ' + UN + ' (y sus subcursos)? No borra el catálogo del colegio.')) { await api('curso', { aula_id: D.aula.id, id: +dc.dataset.delc, borrar: 1 }); return render(); }
      const ad = e.target.closest('[data-add]'); if (ad) { await api('curso', { aula_id: D.aula.id, nombre: ad.dataset.add }); toast('✅ Curso agregado'); return render(); }
      const tg = e.target.closest('[data-togg]'); if (tg) { await api('catalogo', { id: +tg.dataset.togg, activo: +tg.dataset.act }); return render(); }
      const dk = e.target.closest('[data-delcat]'); if (dk && confirm('¿Borrar del catálogo del colegio? (no quita los cursos ya agregados a las aulas)')) { await api('catalogo', { id: +dk.dataset.delcat, borrar: 1 }); return render(); }
    };
    T.querySelector('.fnew').onsubmit = async e => { e.preventDefault(); await api('curso', { ...form(e.target), aula_id: D.aula.id }); render(); };
    const fc = T.querySelector('.fcat'); if (fc) fc.onsubmit = async e => { e.preventDefault(); try { await api('catalogo', form(e.target)); toast('✅ Agregado al catálogo'); render(); } catch (er) { toast(er.message); } };
  }

  // ================= Ficha del alumno (docente y familia) =================
  async function ficha(id) {
    const staff = !['padre', 'alumno'].includes(YO.usuario.rol);
    app.innerHTML = marco(staff ? menuStaff() : menuFamilia(), staff ? '' : ((YO.hijos || []).length === 1 ? '#/inicio' : `#/alumno/${id}`)); const M = $('#main');
    let F; try { F = await api('alumno?id=' + id); } catch (e) { M.innerHTML = `<div class="card vacio">${esc(e.message)}</div>`; return; } if (!M.isConnected) return;
    const r = F.riesgo, nums = F.cursos.map(c => c.num).filter(x => x != null), prom = nums.length ? nums.reduce((a, b) => a + b, 0) / nums.length : null, vig = F.aula.escala === 'vigesimal';
    const pend = F.tareas.filter(t => t.estado !== 'entregada' && t.entrega >= hoy()).length, wa = (F.colegio.whatsapp || '').replace(/\D/g, '');
    const puedeCalif = ['docente', 'director', 'dueno'].includes(YO.usuario.rol), topsF = F.cursos.filter(c => !c.curso_padre), hijosF = p => F.cursos.filter(c => c.curso_padre === p);
    const pAbF = perInfo(F.aula.periodos || 4)[1];
    const inputNota = e => `<input class="nota califn" data-ev="${e.id}" value="${esc(e.valor || '')}" ${vig ? 'inputmode="decimal"' : 'list="fletras"'} maxlength="4" style="width:64px;padding:4px 6px;text-align:center">`;
    const critList = evs => evs.length ? `<div class="lista">${evs.map(e => `<div><span style="flex:1">${esc(e.titulo)} <small class="muted">${pAbF} ${e.bimestre}</small></span>${inputNota(e)}</div>`).join('')}</div>` : '<p class="small muted" style="margin:4px 0">Sin criterios. Agrégalos en 📊 Notas.</p>';
    const bloqueCalif = c => `<div style="margin:6px 0 12px"><div class="fila entre"><b>${esc(c.nombre)}</b><span class="chip" style="color:${colorNota(c.num)}">${esc(c.promedio)}</span></div>${critList(c.evaluaciones)}${hijosF(c.id).map(s => `<div style="padding-left:12px;border-left:2px solid #e2e8f0;margin:6px 0 0 4px"><div class="fila entre"><b class="small">▸ ${esc(s.nombre)}</b><span class="chip" style="color:${colorNota(s.num)}">${esc(s.promedio)}</span></div>${critList(s.evaluaciones)}</div>`).join('')}</div>`;
    const califHTML = puedeCalif ? `<div class="card noprint" id="fCalif" style="margin-top:12px"><h3>✏️ Calificar a ${esc(F.alumno.nombres)}</h3><p class="small muted" style="margin:-2px 0 8px">Sus cursos asignados y criterios. Escribe la nota (${vig ? '0–20' : 'AD/A/B/C'}) y se guarda sola.</p>${topsF.length ? topsF.map(bloqueCalif).join('') : '<p class="muted">Aún no tiene cursos. Agrégalos en ⚙️ Aula o matricúlalo en 📊 Notas.</p>'}<datalist id="fletras"><option>AD</option><option>A</option><option>B</option><option>C</option></datalist></div>` : '';
    const comunicadosHTML = `<div class="card" style="margin:0"><h3>📣 Comunicados</h3><div class="lista" style="max-height:230px;overflow:auto">${F.comunicados.slice(0, 8).map(c => `<div data-com="${c.id}" style="flex-wrap:wrap"><div style="flex:1;min-width:0"><b>${esc(c.titulo)}</b><br><small class="muted">${fmtF(c.creado.slice(0, 10))}</small><div class="small">${esc(c.texto)}</div></div></div>`).join('') || '<p class="muted">Sin comunicados.</p>'}</div></div>`;
    M.innerHTML = `${staff ? `<a class="btn sec sm noprint" href="#/aula/${F.aula.id}/alumnos">← ${esc(F.aula.nombre)}</a>` : ''}
${!staff ? '<div class="grid g2" style="margin:10px 0;align-items:start">' : ''}<div class="card" style="margin:${staff ? '10px 0' : '0'}"><div class="fila">${!staff ? `<label id="fFotoBtn" title="Toca para ${F.alumno.foto ? 'cambiar' : 'poner'} la foto de ${esc(F.alumno.nombres)}" style="position:relative;cursor:pointer;flex:0 0 auto">${foto({ ...F.alumno }, true)}<span style="position:absolute;right:-2px;bottom:-2px;background:#0284c7;color:#fff;border-radius:999px;width:26px;height:26px;display:flex;align-items:center;justify-content:center;font-size:14px;border:2px solid #fff">📷</span><input type="file" accept="image/*" capture="user" id="fFotoFile" hidden></label>` : foto({ ...F.alumno }, true)}<div style="flex:1;min-width:0"><h2 style="margin:0">${esc(F.alumno.nombres + ' ' + (F.alumno.apellidos || ''))}</h2><div class="muted">${esc(F.aula.nombre)} · Docente: ${esc(F.docente || '')}${F.docenteEsp ? ` · 📘 ${esc(F.docenteEsp)}` : ''}</div><span class="chip ${r.nivel}" style="margin-top:6px">${RIESGO[r.nivel]}</span>${!staff ? `<div class="small muted noprint" style="margin-top:6px">📷 Toca la foto para ${F.alumno.foto ? 'cambiarla' : 'ponerla'}${F.alumno.foto ? ' · <a href="#" id="fFotoQuitar">quitar</a>' : ''}</div>` : ''}</div></div><div id="pagoAlumno"></div>
<div class="fila noprint" style="margin-top:12px">${F.aula.meet ? `<a class="btn verde" href="${esc(F.aula.meet)}" target="_blank" rel="noopener">🎥 Entrar a clase (Meet)</a>` : ''}${wa ? `<a class="btn wa" target="_blank" rel="noopener" href="https://wa.me/${wa}?text=${encodeURIComponent('Hola, escribo por ' + F.alumno.nombres + ' (' + F.aula.nombre + ')')}">💬 Escribir al colegio</a>` : ''}<a class="btn sec" href="#/libreta/${id}">🖨️ Libreta</a>${['docente', 'director', 'dueno'].includes(YO.usuario.rol) ? `<a class="btn sec" href="#/expediente/${id}">🗂️ Expediente</a>` : ''}</div>${F.aula.horario ? `<p class="small muted" style="margin:8px 0 0">🕘 ${esc(F.aula.horario)}</p>` : ''}</div>${!staff ? comunicadosHTML + '</div>' : ''}
<div class="grid g4"><div class="card kpi"><b style="color:${colorNota(prom)}">${prom == null ? '–' : vig ? (prom * 5).toFixed(1) : prom >= 3.5 ? 'AD' : prom >= 2.5 ? 'A' : prom >= 1.75 ? 'B' : 'C'}</b><span>Promedio general</span></div><div class="card kpi"><b>${r.asistencia == null ? '–' : r.asistencia + '%'}</b><span>Asistencia (30 días)</span></div><div class="card kpi"><b>${pend}</b><span>Tareas por entregar</span></div><div class="card kpi"><b>${F.incidencias.filter(i => i.tipo === 'logro').length} 🌟</b><span>Logros</span></div></div>
${r.motivos.length ? `<div class="card alerta ${r.nivel}" style="margin-top:12px"><b>🚦 ${r.nivel === 'alto' ? 'Necesita apoyo' : 'Para tener en cuenta'}:</b> ${esc(r.motivos.join(' · '))}</div>` : ''}
${F.logros ? (L => `<div class="card" style="margin-top:12px;background:linear-gradient(135deg,#fef9c3,#e0f2fe);border:none">
<div class="fila entre" style="align-items:flex-end"><div><h3 style="margin:0">${L.nivelEmoji} Nivel ${L.nivel}: ${esc(L.nivelNombre)}</h3><small class="muted">${L.xp} puntos de esfuerzo${L.siguiente ? ` · faltan ${L.siguiente.faltan} para ${L.siguiente.emoji} ${esc(L.siguiente.nombre)}` : ' · ¡nivel máximo! 🎉'}</small></div><div style="font-weight:800;color:#b45309;white-space:nowrap">${L.ganadas}/${L.insignias.length} 🏅</div></div>
<div style="height:10px;background:#e2e8f0;border-radius:999px;margin:10px 0;overflow:hidden"><div style="height:100%;width:${L.progreso}%;background:#f59e0b;border-radius:999px"></div></div>
<div style="display:flex;gap:6px;flex-wrap:wrap;justify-content:center">${L.insignias.map(b => `<div title="${esc(b.desc)}" style="opacity:${b.logrado ? 1 : .4};filter:${b.logrado ? 'none' : 'grayscale(1)'};text-align:center;width:74px"><div style="font-size:26px">${b.emoji}</div><div class="small" style="font-weight:700;line-height:1.1">${esc(b.nombre)}</div><div class="small muted" style="font-size:10px;line-height:1.1">${b.logrado ? '¡logrado!' : esc(b.desc)}</div></div>`).join('')}</div></div>`)(F.logros) : ''}
${califHTML}
<div id="fFam">${!staff ? `<div class="card" style="margin-top:12px"><h3>💬 Canal con la docente<span id="fFamSec"></span></h3><p class="small muted" style="margin:-6px 0 8px">Conversación privada entre tú y la docente sobre ${esc(F.alumno.nombres)}. Queda guardada aquí.</p><div class="fila" id="mTipoCaja"><select id="mTipo" style="width:auto"><option value="mensaje">👩‍🏫 Mensaje a la docente</option></select></div><textarea id="mTexto" rows="2" placeholder="Escribe con confianza: dudas, avisos o lo que necesites sobre ${esc(F.alumno.nombres)} ${esc(F.alumno.apellidos || '')}…" style="margin-top:6px"></textarea><button class="btn" data-msj style="margin-top:6px">Enviar</button><div id="fFamMsgs"></div></div>` : ''}</div><div id="fExam"></div><div id="fVoz"></div><div id="fRec"></div><div id="fEsp"></div><div id="fHorario"></div><div id="fPract"></div><div id="fCert"></div>
${staff ? comunicadosHTML : ''}
<div class="grid g2" style="margin-top:12px"><div class="card"><h3>📊 Rendimiento por curso</h3><div class="barras">${F.cursos.map(c => `<div class="barra"><span>${esc(c.nombre)}</span><i><u style="width:${c.num == null ? 0 : c.num / 4 * 100}%;background:${colorNota(c.num)}"></u></i><b>${esc(c.promedio)}</b></div>`).join('') || '<p class="muted">Aún no hay notas.</p>'}</div></div>
<div class="card"><h3>✅ Asistencia</h3><div id="fFaltas"></div>${F.asistencia.length ? `<div id="fAsisRng" class="noprint" style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px">${[[7, '7 días'], [30, '30 días'], [90, '3 meses']].map(([d, n], i) => `<button data-d="${d}" style="border:1px solid #cbd5e1;background:${i === 1 ? '#0284c7' : '#fff'};color:${i === 1 ? '#fff' : '#334155'};border-radius:999px;padding:5px 13px;font-size:13px;font-weight:700;cursor:pointer">${n}</button>`).join('')}</div><div id="fAsisMet"></div>` : '<p class="muted">Aún no hay registros.</p>'}</div>
<div class="card"><h3>📝 Tareas</h3><div class="lista">${F.tareas.slice(0, 12).map(t => `<div><span>${t.estado === 'entregada' ? '✅' : t.entrega < hoy() ? '⏰' : '📌'}</span><div style="flex:1"><b>${esc(t.titulo)}</b><br><small class="muted">${esc(t.curso || 'General')} · ${fmtF(t.entrega)}</small>${t.descripcion ? `<div class="small">${esc(t.descripcion)}</div>` : ''}</div></div>`).join('') || '<p class="muted">Sin tareas.</p>'}</div></div>
<div class="card"><h3>📒 Bitácora</h3><div class="lista">${F.incidencias.slice(0, 15).map(i => `<div><span>${{ conducta: '⚠️', 'académica': '📚', salud: '🩺', logro: '🌟' }[i.tipo] || '📌'}</span><div><small class="muted">${fmtF(i.fecha)} · ${esc(i.tipo)}</small><div>${esc(i.descripcion)}</div></div></div>`).join('') || '<p class="muted">Sin registros.</p>'}</div></div>
${staff ? `<div class="card"><h3>👨‍👩‍👧 Familia vinculada</h3><div class="lista">${(F.familia || []).map(f => `<div><div><b>${esc(f.nombre)}</b> <span class="chip">${esc(f.parentesco)}</span><br><small class="muted">${esc(f.email)} ${esc(f.telefono || '')}</small></div></div>`).join('') || '<p class="muted">Nadie aún. Usa el botón 👨‍👩‍👧 en la lista de alumnos para invitar.</p>'}</div>${F.alumno.notas_salud ? `<p class="small">🩺 ${esc(F.alumno.notas_salud)}</p>` : ''}<p class="small muted">${F.alumno.consentimiento ? '✅ La familia autorizó el uso de datos (Ley 29733).' : '⚠️ Falta la autorización de la familia (se da al crear su cuenta).'}</p></div>` : ''}</div>`;
    const calZ = $('#fCalif'); if (calZ) calZ.addEventListener('change', async e => { const inp = e.target.closest('.califn'); if (!inp) return; inp.disabled = true;
      try { await api('notas', { aula_id: F.aula.id, sinAviso: 1, notas: [{ evaluacion_id: +inp.dataset.ev, alumno_id: id, valor: inp.value }] }); inp.style.background = '#dcfce7'; setTimeout(() => { inp.style.background = ''; }, 800); } catch (er) { toast('⚠️ ' + er.message); } inp.disabled = false; });
    // 📷 La familia pone/cambia/quita la foto de su hijo(a) tocando el círculo del avatar.
    if (!staff) { const ff = $('#fFotoFile'); if (ff) ff.onchange = async e => { const f = e.target.files[0]; if (!f) return; if (f.size > 12e6) return toast('La foto pesa más de 12 MB'); try { toast('📷 Subiendo la foto…'); const dataUrl = await achicar(f); await api('alumno-foto', { id, foto: dataUrl }); toast('✅ ¡Foto lista!'); ficha(id); } catch (er) { toast('⚠️ ' + er.message); } };
      const fq = $('#fFotoQuitar'); if (fq) fq.onclick = async ev => { ev.preventDefault(); if (!confirm('¿Quitar la foto?')) return; try { await api('alumno-foto', { id, quitarFoto: 1 }); toast('Foto quitada'); ficha(id); } catch (er) { toast('⚠️ ' + er.message); } }; }
    examenesAlumno(id); recursosAlumno(F); notasVozAlumno(F); avanceEspAlumno(F); horarioAlumno(F); avanceAlumno(F); certsAlumno(F); pagoAlumnoCard(id, staff); if (!staff) familiaExtra(id, F); else familiaDocente(id, F); if (F.asistencia.length) pintarAsistencia(F.asistencia);
  }
  // 🎤 Notas de voz: la familia las escucha; el docente las graba y envía
  async function notasVozAlumno(F) {
    const Z = $('#fVoz'); if (!Z || !F.alumno?.id) return;
    let R; try { R = await api('notas-voz-alumno?id=' + F.alumno.id); } catch (e) { return; } if (!Z.isConnected) return;
    if (!R.notas.length && !R.gestiona) return; // familia sin notas: no mostrar nada
    Z.innerHTML = `<div class="card" style="margin-top:12px"><div class="fila entre"><h3 style="margin:0">🎤 Notas de voz</h3>${R.gestiona ? '<button class="btn sm" id="vozAdd">🎙️ Grabar y enviar</button>' : ''}</div>
${R.notas.length ? `<div class="lista" style="margin-top:8px">${R.notas.map(n => `<div style="flex-wrap:wrap;align-items:flex-start"><div style="flex:1;min-width:200px"><small class="muted">${fmtF(String(n.fecha).slice(0, 10))}${n.autor ? ' · ' + esc(n.autor) : ''}${n.publicado ? '' : ' · <b>borrador</b>'}${n.duracion ? ' · ' + n.duracion + 's' : ''}</small><audio controls preload="none" src="/api/nota-voz-audio/${n.id}?t=${encodeURIComponent(TOK)}" style="width:100%;margin:4px 0"></audio>${n.transcripcion ? `<div class="small">${esc(n.transcripcion)}</div>` : ''}${n.traduccion ? `<div class="small muted">🌐 ${esc(n.traduccion)}</div>` : ''}</div>${R.gestiona ? `<button class="btn sec sm" data-vdel="${n.id}">🗑</button>` : ''}</div>`).join('')}</div>` : '<p class="muted" style="margin:8px 0 0">Aún no enviaste notas de voz. Toca «🎙️ Grabar y enviar».</p>'}</div>`;
    const add = $('#vozAdd'); if (add) add.onclick = () => grabarVoz(F, () => notasVozAlumno(F));
    Z.onclick = async e => { const dl = e.target.closest('[data-vdel]'); if (dl && confirm('¿Borrar esta nota de voz?')) { await api('nota-voz-borrar', { id: +dl.dataset.vdel }); toast('🗑 Borrada'); notasVozAlumno(F); } };
  }
  function grabarVoz(F, recargar) {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    const d = modal(`<h2>🎤 Nota de voz para la familia de ${esc(F.alumno.nombres)}</h2>
<div class="mic-zona"><button class="mic" id="vMic" type="button">🎙️</button><div class="small muted" id="vEst">Toca el micrófono y habla. Vuelve a tocar para terminar.</div></div>
<audio id="vPrev" controls style="width:100%;display:none;margin:8px 0"></audio>
<label>Texto del mensaje (${SR ? 'se escribe solo mientras hablas; corrígelo si hace falta' : 'escríbelo aquí'})</label><textarea id="vTxt" rows="3"></textarea>
<div class="fila" style="margin-top:12px"><button class="btn" id="vSend" disabled>📨 Enviar a la familia</button><button class="btn sec" type="button" data-cerrar>Cancelar</button></div>
<p class="small muted">La familia escuchará tu voz y leerá el texto; recibirá un aviso. 🔒 Privado de tu aula. Máximo 90 segundos.</p>`);
    let rec = null, chunks = [], blob = null, dur = 0, t0 = 0, sr = null, base = '', tope = null;
    const txt = d.querySelector('#vTxt'), est = d.querySelector('#vEst'), prev = d.querySelector('#vPrev'), send = d.querySelector('#vSend'), mic = d.querySelector('#vMic');
    const mime = ['audio/webm', 'audio/mp4', 'audio/ogg'].find(m => window.MediaRecorder && MediaRecorder.isTypeSupported(m)) || '';
    const parar = () => { if (rec && rec.state !== 'inactive') rec.stop(); if (sr) try { sr.stop(); } catch (e) {} clearTimeout(tope); };
    mic.onclick = async () => {
      if (rec && rec.state !== 'inactive') { parar(); return; }
      if (!window.MediaRecorder) { est.textContent = '⚠️ Tu navegador no graba audio. Prueba con Chrome.'; return; }
      let stream; try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch (e) { est.textContent = '⚠️ Da permiso al micrófono en tu navegador.'; return; }
      chunks = []; rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined); t0 = Date.now();
      rec.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
      rec.onstop = () => { dur = Math.round((Date.now() - t0) / 1000); blob = new Blob(chunks, { type: mime || 'audio/webm' }); prev.src = URL.createObjectURL(blob); prev.style.display = 'block'; mic.classList.remove('on'); est.textContent = `✅ Grabado (${dur}s). Escúchalo, corrige el texto y envía.`; stream.getTracks().forEach(t => t.stop()); if (blob.size) send.disabled = false; };
      rec.start(); mic.classList.add('on'); est.textContent = '🔴 Grabando… toca otra vez para terminar.';
      tope = setTimeout(parar, 90000);
      if (SR) { sr = new SR(); sr.lang = 'es-PE'; sr.continuous = true; sr.interimResults = true; base = txt.value ? txt.value.trim() + ' ' : ''; sr.onresult = e => { let fin = '', tmp = ''; for (let i = 0; i < e.results.length; i++) (e.results[i].isFinal ? (fin += e.results[i][0].transcript + ' ') : (tmp += e.results[i][0].transcript)); txt.value = base + fin + tmp; }; sr.onerror = () => {}; try { sr.start(); } catch (e) {} }
    };
    send.onclick = async () => { if (!blob) return; await conBoton(send, async () => {
      const audio = await new Promise(r => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(blob); });
      await api('nota-voz', { alumno_id: F.alumno.id, audio, duracion: dur, transcripcion: txt.value, idioma: 'es-PE' });
      d.remove(); toast('📨 Nota de voz enviada a la familia'); recargar && recargar(); }); };
  }
  // 🎮 Recursos interactivos visibles en la ficha del alumno (familias, alumnos y docente)
  async function recursosAlumno(F) {
    const Z = $('#fRec'); if (!Z || !F.aula?.id) return;
    let R; try { R = await api('recursos?aula=' + F.aula.id); } catch (e) { return; } if (!R.recursos.length || !Z.isConnected) return;
    Z.innerHTML = `<div class="card" style="margin-top:12px"><h3>🎮 Recursos interactivos</h3><div class="grid g2">${R.recursos.map(r => { const [ic, nom] = PROV_R[r.proveedor] || ['🔗', 'Enlace']; return `<div class="card" style="box-shadow:none;border:1px solid var(--bd)"><div class="fila" style="align-items:flex-start"><span style="font-size:24px">${ic}</span><div style="flex:1;min-width:0"><b>${esc(r.titulo)}</b><div><span class="chip">${esc(nom)}</span></div>${r.descripcion ? `<p class="small muted" style="margin:4px 0 0">${esc(r.descripcion)}</p>` : ''}</div></div><button class="btn sm" data-ra="${r.id}" style="width:100%;margin-top:6px">▶ Abrir</button></div>`; }).join('')}</div></div>`;
    Z.onclick = e => { const b = e.target.closest('[data-ra]'); if (b) abrirRecurso(R.recursos.find(x => x.id === +b.dataset.ra)); };
  }
  // 🎓 Avance de la especialidad (CETPRO/institutos) en la ficha: la familia/alumno ve su progreso; el staff también.
  async function avanceEspAlumno(F) {
    const Z = $('#fEsp'); if (!Z || !F.alumno?.id) return;
    let R; try { R = await api('mi-avance?alumno=' + F.alumno.id); } catch (e) { return; }
    if (!Z.isConnected || !R.especialidad) return; // sin especialidad asignada: no mostrar nada
    const E = R.especialidad, ICO = { completado: '✅', en_proceso: '🟡', pendiente: '⬜' };
    const bar = (pct, h) => `<div style="height:${h}px;background:#e2e8f0;border-radius:999px;overflow:hidden"><div style="height:100%;width:${pct}%;background:${pct >= 100 ? '#16a34a' : pct >= 50 ? '#0284c7' : '#f59e0b'};border-radius:999px;transition:width .4s"></div></div>`;
    Z.innerHTML = `<div class="card" style="margin-top:12px"><div class="fila entre" style="align-items:flex-end"><div><h3 style="margin:0">🎓 ${esc(E.nombre)}</h3><small class="muted">Avance de la especialidad</small></div><div style="font-weight:800;color:#0369a1;white-space:nowrap">${E.completados}/${E.total} · ${E.pct}%</div></div>
${bar(E.pct, 12)}
<div style="margin-top:4px">${E.modulos.map(m => `<div style="margin-top:12px"><div class="fila entre"><b class="small">📦 ${esc(m.nombre)}</b><span class="muted small">${m.completados}/${m.total}${m.pct >= 100 ? ' ✅' : ''}</span></div>${bar(m.pct, 8)}<div class="fila" style="flex-wrap:wrap;gap:4px;margin-top:6px">${m.cursos.map(c => `<span class="chip" style="background:${c.estado === 'completado' ? '#dcfce7' : c.estado === 'en_proceso' ? '#fef9c3' : '#f1f5f9'}">${ICO[c.estado]} ${esc(c.nombre)}</span>`).join('')}</div></div>`).join('')}</div>
<p class="small muted" style="margin:12px 0 0">${ICO.completado} completado · ${ICO.en_proceso} en proceso · ${ICO.pendiente} pendiente. Lo va marcando tu profesor(a) a medida que avanzas.</p></div>`;
  }
  // 🕘 Horario de clases en la ficha (solo lectura): lo ve el alumno y la familia
  async function horarioAlumno(F) {
    const Z = $('#fHorario'); if (!Z || !F.alumno?.id) return;
    let R; try { R = await api('horario?alumno=' + F.alumno.id); } catch (e) { return; }
    if (!Z.isConnected || !R.bloques.length) return;
    const porDia = {}; for (const b of R.bloques) (porDia[b.dia] = porDia[b.dia] || []).push(b);
    const hora = b => esc((b.ini || '') + (b.fin ? '–' + b.fin : '')) || '🕘';
    Z.innerHTML = `<div class="card" style="margin-top:12px"><h3 style="margin:0 0 4px">🕘 Horario de clases</h3>${[1, 2, 3, 4, 5, 6, 7].filter(dd => porDia[dd]?.length).map(dd => `<div style="margin-top:8px"><b class="small">${DIAS_SEM[dd]}</b><div class="lista" style="margin-top:2px">${porDia[dd].sort((a, b) => (a.ini || '').localeCompare(b.ini || '')).map(b => `<div><span><b>${hora(b)}</b> · ${esc(b.curso)}${b.nota ? ` <small class="muted">· ${esc(b.nota)}</small>` : ''}</span></div>`).join('')}</div></div>`).join('')}</div>`;
  }
  // 🧠 Avance de práctica adaptativa en la ficha: dominio por tema + botón para practicar
  async function avanceAlumno(F) {
    const Z = $('#fPract'); if (!Z || !F.alumno?.id) return;
    let R; try { R = await api('avance?alumno=' + F.alumno.id); } catch (e) { return; } if (!R.cursos.length || !Z.isConnected) return;
    const barra = t => `<div class="fila" style="gap:8px;align-items:center;margin:3px 0"><span style="width:110px;flex:none" class="muted small">${esc(t.tema)}</span><i style="flex:1;height:9px;background:#e2e8f0;border-radius:99px;overflow:hidden"><u style="display:block;height:100%;width:${t.valor}%;background:${t.valor >= 70 ? '#16a34a' : t.valor >= 40 ? '#f59e0b' : '#ef4444'}"></u></i><b class="small" style="width:52px;text-align:right">${t.valor}/100</b></div>`;
    Z.innerHTML = `<div class="card" style="margin-top:12px"><h3 style="margin:0 0 4px">🧠 Práctica adaptativa</h3>${R.cursos.map(c => `<div style="margin-top:8px"><div class="fila entre"><b>${esc(c.nombre)}</b>${R.practicar ? `<button class="btn sm" data-prac="${c.id}">🧠 Practicar</button>` : ''}</div>${c.dominio.map(barra).join('')}</div>`).join('')}
<p class="small muted" style="margin:10px 0 0">El dominio de cada tema (0–100) sube con los aciertos y baja con los errores. El motor elige ejercicios que reten sin frustrar. 🔒 Cálculo local, sin IA.</p></div>`;
    Z.onclick = e => { const b = e.target.closest('[data-prac]'); if (b) { const c = R.cursos.find(x => x.id === +b.dataset.prac); practicar(F.alumno.id, c.id, F.alumno.nombres, () => avanceAlumno(F)); } };
  }
  // 🎓 Certificados verificables (firma Ed25519): el staff los emite; la familia/alumno los ve, descarga e imprime
  async function certsAlumno(F) {
    const Z = $('#fCert'); if (!Z || !F.alumno?.id) return;
    let R; try { R = await api('certificados?alumno=' + F.alumno.id); } catch (e) { return; } if (!Z.isConnected) return;
    if (!R.certificados.length && !R.gestiona) return; // familia sin certificados: no mostrar nada
    const cUrl = c => (c.url && /^https?:/.test(c.url)) ? c.url : location.origin + '/verificar?c=' + c.id;
    Z.innerHTML = `<div class="card" style="margin-top:12px"><div class="fila entre"><h3 style="margin:0">🎓 Certificados verificables</h3>${R.gestiona ? '<button class="btn sm" id="certAdd">➕ Emitir certificado</button>' : ''}</div>
${R.certificados.length ? `<div class="lista" style="margin-top:8px">${R.certificados.map(c => `<div style="flex-wrap:wrap;align-items:flex-start"><div style="flex:1;min-width:200px"><b${c.anulado ? ' style="text-decoration:line-through;opacity:.6"' : ''}>${esc(c.titulo)}</b>${c.horas ? ` <span class="chip">${c.horas} h</span>` : ''}${c.anulado ? ' <span class="chip bajo">anulado</span>' : ''}<br><small class="muted">Emitido ${fmtF(String(c.emitido).slice(0, 10))} · código ${esc(c.id)}</small></div><div class="fila" style="gap:6px"><button class="btn sec sm" data-cver="${c.id}">📄 Ver / imprimir</button>${R.gestiona && (R.director || c.mio) ? `<button class="btn sec sm" data-canu="${c.id}" data-anu="${c.anulado ? 0 : 1}">${c.anulado ? '↩️ Reactivar' : '🚫 Anular'}</button>` : ''}</div></div>`).join('')}</div>` : `<p class="muted" style="margin:8px 0 0">${R.gestiona ? 'Aún no emitiste certificados. Toca «➕ Emitir certificado».' : ''}</p>`}
${R.gestiona ? '<p class="small muted" style="margin:8px 0 0">🔒 Cada certificado se firma digitalmente (Ed25519). Cualquiera puede comprobar que es auténtico escaneando el QR o entrando al enlace de verificación. No se puede falsificar ni alterar.</p>' : ''}</div>`;
    const add = $('#certAdd'); if (add) add.onclick = () => formCert(F, () => certsAlumno(F));
    Z.onclick = async e => {
      const v = e.target.closest('[data-cver]'); if (v) { const c = R.certificados.find(x => x.id === v.dataset.cver); return verCertificado(c, F, cUrl(c)); }
      const a = e.target.closest('[data-canu]'); if (a) { const anu = a.dataset.anu === '1'; if (anu && !confirm('¿Anular este certificado? Al verificarlo aparecerá como anulado (no se borra).')) return;
        await conBoton(a, async () => { await api('certificado-anular', { id: a.dataset.canu, anular: anu }); toast(anu ? '🚫 Certificado anulado' : '↩️ Certificado reactivado'); certsAlumno(F); }); }
    };
  }
  function formCert(F, recargar) {
    const nom = esc(F.alumno.nombres + ' ' + (F.alumno.apellidos || '')).trim();
    const d = modal(`<h2>🎓 Emitir certificado</h2><p class="muted small" style="margin-top:0">Para <b>${nom}</b>. Se firmará digitalmente y será verificable por QR.</p>
<form><label>Curso o reconocimiento</label><input name="titulo" placeholder="Ofimática Avanzada · Taller de Robótica · Primer Puesto" required maxlength="140">
<div class="grid g2"><div><label>Horas (opcional)</label><input type="number" name="horas" min="0" max="100000" placeholder="120"></div></div>
<label>Detalle (opcional)</label><textarea name="detalle" rows="2" maxlength="600" placeholder="Word, Excel y PowerPoint nivel intermedio. Promedio sobresaliente."></textarea>
<div class="fila" style="margin-top:12px"><button class="btn">🖊️ Emitir y firmar</button><button class="btn sec" type="button" data-cerrar>Cancelar</button></div></form>
<p class="small muted">🔒 El certificado no contiene datos sensibles ni biometría (Ley 29733): solo el nombre, el curso y las horas.</p>`);
    d.querySelector('form').onsubmit = async e => { e.preventDefault(); await conBoton(e.target.querySelector('button'), async () => {
      const r = await api('certificado', { alumno_id: F.alumno.id, ...form(e.target) });
      d.remove(); toast('🎓 Certificado emitido'); recargar && recargar();
      verCertificado({ ...r.datos, url: r.url }, F, (r.url && /^https?:/.test(r.url)) ? r.url : location.origin + '/verificar?c=' + r.id);
    }); };
  }
  async function verCertificado(c, F, vurl) {
    await libJS('/lib/qrcode.js');
    // Si solo tenemos el resumen de la lista (sin alumno/centro), lo completamos desde la verificación pública
    let d = c;
    if (!c.alumno) { try { const r = await api('verificar?c=' + c.id); d = { ...r.datos, url: vurl }; } catch (e) { d = c; } }
    const centro = esc(d.centro || YO.colegio?.nombre || 'Centro educativo'), alumno = esc(d.alumno || (F.alumno.nombres + ' ' + (F.alumno.apellidos || '')).trim());
    const qr = (() => { try { const x = qrcode(0, 'M'); x.addData(vurl); x.make(); return x.createSvgTag({ cellSize: 4, margin: 1, scalable: true }); } catch (e) { return ''; } })();
    const m = modal(`<div class="noprint fila entre"><h2 style="margin:0">📄 Certificado</h2><div class="fila" style="gap:6px"><button class="btn sm" onclick="print()">🖨️ Imprimir / PDF</button><button class="btn sec sm" type="button" data-cerrar>Cerrar</button></div></div>
<div class="diploma" style="border:3px double var(--pri,#0284c7);border-radius:14px;padding:26px 24px;text-align:center;margin-top:12px;background:#fff">
<img src="/libretin.svg" width="78" alt="" style="margin-bottom:4px">
<div style="font-size:1.05rem;color:#64748b;letter-spacing:.5px">${centro}</div>
<h1 style="margin:10px 0 2px;font-size:1.5rem">Certificado</h1>
<p style="margin:2px 0;color:#475569">Se otorga el presente certificado a</p>
<div style="font-size:1.7rem;font-weight:800;color:var(--pri,#0284c7);margin:8px 0">${alumno}</div>
<p style="margin:2px 0;color:#475569">por haber culminado satisfactoriamente</p>
<div style="font-size:1.2rem;font-weight:700;margin:8px 0">${esc(d.titulo)}</div>
${d.horas ? `<p style="margin:2px 0">con una duración de <b>${esc(d.horas)} horas</b></p>` : ''}
${d.detalle ? `<p style="margin:8px auto;max-width:460px;color:#475569">${esc(d.detalle)}</p>` : ''}
<p style="margin:10px 0 0;color:#64748b">Emitido el ${esc(String(d.emitido || '').slice(0, 10))}</p>
<div class="fila" style="justify-content:center;gap:18px;align-items:center;margin-top:16px;flex-wrap:wrap">
<div style="width:110px;height:110px">${qr}</div>
<div style="text-align:left;max-width:240px"><div class="small" style="font-weight:700">Verifica su autenticidad</div><div class="small muted" style="word-break:break-all">${esc(vurl)}</div><div class="small muted">Código: <b style="font-family:monospace">${esc(d.id)}</b></div><div class="small muted" style="margin-top:4px">🔒 Firma digital Ed25519</div></div>
</div></div>`);
    m.classList.add('mcert');
  }
  // 🗂️ Expediente integral: resumen de riesgo, seguimiento socioemocional (cifrado) y línea de tiempo
  const CATI_EXP = { emocional: ['💗', 'Emocional'], familiar: ['🏠', 'Familiar'], conducta: ['⚠️', 'Conducta'], salud: ['🩺', 'Salud'], apoyo: ['🤝', 'Apoyo'], logro: ['🌟', 'Logro'] };
  async function expedienteV(id) {
    app.innerHTML = marco(menuStaff(), ''); const M = $('#main');
    async function pintar() {
      let X; try { X = await api('expediente?alumno=' + id); } catch (e) { M.innerHTML = `<div class="card vacio">${esc(e.message)}</div>`; return; } if (!M.isConnected) return;
      const r = X.riesgo;
      M.innerHTML = `<a class="btn sec sm noprint" href="#/alumno/${id}">← Ficha de ${esc(X.alumno.nombres)}</a>
<div class="card" style="margin:10px 0"><div class="fila entre" style="align-items:flex-start"><div><h2 style="margin:0">🗂️ Expediente de ${esc(X.alumno.nombres + ' ' + (X.alumno.apellidos || ''))}</h2><span class="chip ${r.nivel}" style="margin-top:6px">${RIESGO[r.nivel]}</span></div><button class="btn sm" id="segAdd">➕ Nota de seguimiento</button></div>
<p class="small muted" style="margin:10px 0 0">🔒 El seguimiento socioemocional se guarda <b>cifrado</b> y solo lo ven docente y dirección. No se comparte con las familias ni con ninguna IA (Ley 29733).</p></div>
${r.motivos.length ? `<div class="card alerta ${r.nivel}" style="margin-bottom:12px"><b>🚦 ${r.nivel === 'alto' ? 'Necesita apoyo' : 'Para tener en cuenta'}:</b> ${esc(r.motivos.join(' · '))}</div>` : ''}
<div class="grid g2">
<div class="card"><h3 style="margin-top:0">💗 Seguimiento socioemocional</h3>${X.seguimiento.length ? `<div class="lista">${X.seguimiento.map(s => { const [ic, nom] = CATI_EXP[s.categoria] || ['📝', s.categoria]; return `<div style="align-items:flex-start;flex-wrap:wrap"><span>${ic}</span><div style="flex:1;min-width:160px"><small class="muted">${fmtF(s.fecha)} · ${esc(nom)}${s.autor ? ' · ' + esc(s.autor) : ''}</small><div>${esc(s.nota)}</div>${s.plan ? `<div class="small" style="margin-top:2px"><b>📌 Plan:</b> ${esc(s.plan)}</div>` : ''}</div><button class="btn sec sm" data-edit="${s.id}">✏️</button><button class="btn sec sm" data-del="${s.id}">🗑</button></div>`; }).join('')}</div>` : '<p class="muted">Aún no hay notas. Usa «➕ Nota de seguimiento» para registrar observaciones socioemocionales, acuerdos con la familia o planes de apoyo.</p>'}</div>
<div class="card"><h3 style="margin-top:0">🕒 Línea de tiempo</h3><div class="lista">${X.timeline.map(t => `<div style="align-items:flex-start"><span>${t.icono}</span><div style="flex:1"><small class="muted">${fmtF(t.fecha)}</small><div class="small">${esc(t.texto)}</div></div></div>`).join('') || '<p class="muted">Sin actividad aún.</p>'}</div></div>
</div>`;
      $('#segAdd').onclick = () => formSeg();
      M.onclick = e => { const ed = e.target.closest('[data-edit]'); if (ed) { formSeg(X.seguimiento.find(s => s.id === +ed.dataset.edit)); return; } const dl = e.target.closest('[data-del]'); if (dl && confirm('¿Borrar esta nota de seguimiento?')) api('seguimiento-borrar', { id: +dl.dataset.del }).then(() => { toast('🗑 Borrado'); pintar(); }).catch(er => toast('⚠️ ' + er.message)); };
      function formSeg(s) {
        const d = modal(`<h2>${s ? '✏️ Editar' : '➕ Nueva'} nota de seguimiento</h2><form>
<label>Categoría</label><select name="categoria">${X.categorias.map(c => { const [ic, nom] = CATI_EXP[c] || ['', c]; return `<option value="${c}" ${s && s.categoria === c ? 'selected' : ''}>${ic} ${nom}</option>`; }).join('')}</select>
<label>Fecha</label><input type="date" name="fecha" value="${s ? esc(s.fecha) : hoy()}">
<label>Observación</label><textarea name="nota" rows="3" placeholder="Qué observaste (hechos, no diagnósticos)…">${s ? esc(s.nota) : ''}</textarea>
<label>Plan de apoyo (opcional)</label><textarea name="plan" rows="2" placeholder="Acción acordada, derivación, seguimiento…">${s ? esc(s.plan) : ''}</textarea>
<div class="fila" style="margin-top:12px"><button class="btn">Guardar</button><button class="btn sec" type="button" data-cerrar>Cancelar</button></div></form>
<p class="small muted">🔒 Se guarda cifrado. Registra hechos y acuerdos; evita datos médicos detallados.</p>`);
        d.querySelector('form').onsubmit = async e => { e.preventDefault(); await conBoton(e.target.querySelector('button'), async () => { const f = form(e.target); await api('seguimiento', { alumno_id: id, id: s ? s.id : undefined, categoria: f.categoria, fecha: f.fecha, nota: f.nota, plan: f.plan }); d.remove(); toast('✅ Guardado'); pintar(); }); };
      }
    }
    pintar();
  }
  // 📊 Métricas de asistencia por rango (7 / 30 / 90 días), calculadas desde los registros del alumno
  function pintarAsistencia(arr) {
    const cont = $('#fAsisMet'), rng = $('#fAsisRng'); if (!cont) return;
    const calc = dias => { const corte = new Date(Date.now() - dias * 864e5).toISOString().slice(0, 10); const en = arr.filter(a => a.fecha >= corte); const c = { P: 0, T: 0, F: 0, J: 0 }; en.forEach(a => { if (c[a.estado] != null) c[a.estado]++; }); const pct = en.length ? Math.round((c.P + c.T) / en.length * 100) : null; return { en, c, pct, total: en.length }; };
    const pintar = dias => {
      const { en, c, pct, total } = calc(dias);
      if (!total) { cont.innerHTML = '<p class="muted">Sin registros en este periodo.</p>'; return; }
      const col = pct >= 90 ? '#16a34a' : pct >= 75 ? '#d97706' : '#dc2626';
      const dots = en.slice().reverse().slice(-45).map(a => `<span style="background:${ASIS[a.estado]?.[1] || '#cbd5e1'}" title="${fmtF(a.fecha)}: ${ASIS[a.estado]?.[0]}">${a.estado}</span>`).join('');
      const chip = (bg, tx, n, et) => n ? `<span style="background:${bg};color:#fff;border-radius:999px;padding:3px 10px;font-size:12.5px;font-weight:700;white-space:nowrap">${et} ${n} ${tx}</span>` : '';
      cont.innerHTML = `<div style="display:flex;align-items:center;gap:12px;margin-bottom:10px"><div style="font-size:34px;font-weight:800;color:${col};line-height:1">${pct}%</div><div><div style="font-weight:700">asistencia</div><div class="small muted">${total} día(s) con registro</div></div></div>
<div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px">${chip('#16a34a', 'presente(s)', c.P, '✅')}${chip('#f59e0b', 'tardanza(s)', c.T, '🟡')}${chip('#dc2626', 'falta(s)', c.F, '🔴')}${chip('#2563eb', 'justificada(s)', c.J, '🔵')}</div>
<div class="cal">${dots}</div>`;
    };
    rng.onclick = e => { const b = e.target.closest('[data-d]'); if (!b) return; rng.querySelectorAll('[data-d]').forEach(x => { x.style.background = x === b ? '#0284c7' : '#fff'; x.style.color = x === b ? '#fff' : '#334155'; }); pintar(+b.dataset.d); };
    pintar(30);
  }
  // 📸 exámenes corregidos y publicados (familia y docente), con la foto calificada
  // 🔔 Novedades para las familias: stickers animados de Libretín y el tono del colegio
  const STK = { felicita: ['🎉', '🎊'], logro: ['🌟', '✨'], animo: ['💪', '📘'], apoyo: ['🤝', '💜'], info: ['📒', '🔔'] };
  const sticker = (st, grande) => { const [a, b] = STK[st] || STK.info; return `<div class="stk stk-${st} ${grande ? 'xl' : ''}"><img src="/libretin.svg" alt="" class="stk-l"><span class="stk-e">${a}</span>${st === 'felicita' || st === 'logro' ? Array.from({ length: 10 }, (_, i) => `<i style="--x:${(i * 37) % 100}%;--d:${(i % 5) * 0.25}s;--c:${['#f97316', '#facc15', '#22c55e', '#3b82f6', '#ec4899'][i % 5]}"></i>`).join('') : `<span class="stk-e2">${b}</span>`}</div>`; };
  const tono = () => { try { const a = new Audio(LS.get('pt_tono') === 'campana' ? '/tono-profetok.mp3' : '/tono-profetok-voz.mp3?v=3'); a.volume = 0.9; a.play().catch(() => {}); } catch (e) {} };
  let _ultTono = 0; const sonar = () => { const t = Date.now(); if (t - _ultTono < 4000) return; _ultTono = t; tono(); }; // evita doble campanita si push y sondeo coinciden
  // 🔓 El navegador solo deja sonar audio tras un toque del usuario. Al primer toque reproducimos la campanita en mudo para «desbloquear» el audio, así el sonido AL LLEGAR (sondeo/push) sí se oye sin tocar nada.
  let _audioOk = false; const desbloquearAudio = () => { if (_audioOk) return; _audioOk = true; try { const a = new Audio('/tono-profetok-voz.mp3?v=3'); a.volume = 0; a.play().then(() => { a.pause(); a.currentTime = 0; }).catch(() => {}); } catch (e) {} };
  ['pointerdown', 'keydown', 'touchstart'].forEach(ev => document.addEventListener(ev, desbloquearAudio, { once: true, passive: true }));
  const CON_SONIDO = ['padre', 'alumno', 'docente', 'director', 'secretaria']; // a quiénes les suena la campanita al llegar un aviso
  // 🔔 Actualiza el contador «Novedades (N)» del menú al instante, sin tener que refrescar la página.
  const refrescarBadgeNov = () => { document.querySelectorAll('.menu a[href="#/novedades"]').forEach(a => { a.textContent = '🔔 Novedades' + (YO.noLeidos ? ` (${YO.noLeidos})` : ''); }); };
  // 👨‍👩‍👧 Contador del menú «Familias (N)» para el staff: se actualiza en vivo al responder o marcar leído, sin refrescar la página.
  const refrescarBadgeFam = () => { document.querySelectorAll('.menu a[href="#/familias"]').forEach(a => { a.textContent = '👨‍👩‍👧 Familias' + (YO.msjPend ? ` (${YO.msjPend})` : ''); }); };
  // 📌 Contador del menú «Recados (N)» para el staff: al día en vivo, sin recargar la página.
  const refrescarBadgeRec = () => { document.querySelectorAll('.menu a[href="#/recados"]').forEach(a => { a.textContent = '📌 Recados' + (YO.recadosPend ? ` (${YO.recadosPend})` : ''); }); };
  // mantiene los badges del staff sincronizados con el servidor en cada sondeo
  const sincronizarPend = r => { if (!YO || !YO.usuario || ['padre', 'alumno'].includes(YO.usuario.rol)) return; if (r.msj != null) { YO.msjPend = r.msj; refrescarBadgeFam(); } if (r.rec != null) { YO.recadosPend = r.rec; refrescarBadgeRec(); } };
  let _pend = { msj: 0, rec: 0 };
  const alLlegarAviso = async r => { if (!YO || !YO.usuario || !CON_SONIDO.includes(YO.usuario.rol)) return; if (!r || typeof r !== 'object') { try { r = await api('pendientes'); } catch (e) { r = {}; } } sonar();
    if (['padre', 'alumno'].includes(YO.usuario.rol)) { if (r.n != null) YO.noLeidos = r.n; else YO.noLeidos = (YO.noLeidos || 0) + 1; toast('🔔 Tienes una novedad nueva'); refrescarBadgeNov(); if (location.hash.startsWith('#/novedades')) novedades(); return; }
    const subioRec = (r.rec || 0) > (_pend.rec || 0); sincronizarPend(r); // staff: refresca badges y recarga la vista al instante
    if (subioRec) { toast('📌 Nuevo recado del equipo'); if (location.hash.startsWith('#/recados')) recadosV(); else bandeja(); }
    else { toast('🔔 Nuevo mensaje de una familia'); bandeja(); } };
  // 🔔 Cuando llega un aviso (push) y ProfeTok está abierto: suena la campanita AL LLEGAR.
  navigator.serviceWorker?.addEventListener('message', ev => { if (ev.data?.pt === 'aviso') alLlegarAviso(); });
  // 🔁 Respaldo sin push: con ProfeTok abierto, revisa cada 3 s si llegó algo nuevo (familias: avisos; staff: mensajes/justificaciones/recados), suena al instante y mantiene los badges al día.
  let _nAv = null, _revisando = false;
  setInterval(async () => {
    if (_revisando || document.visibilityState !== 'visible' || !YO || !YO.usuario || !CON_SONIDO.includes(YO.usuario.rol)) return;
    _revisando = true;
    try { const r = await api('pendientes'); if (_nAv != null && r.n > _nAv) { await alLlegarAviso(r); } else { sincronizarPend(r); } _nAv = r.n; _pend = { msj: r.msj || 0, rec: r.rec || 0 }; } catch (e) {} finally { _revisando = false; }
  }, 3000);
  async function novedades() {
    app.innerHTML = marco(menuFamilia(), '#/novedades'); const M = $('#main'), R = await api('avisos'); if (!M.isConnected) return; const P = R.prefs;
    const android = /Android/i.test(navigator.userAgent), iOS = /iPhone|iPad/.test(navigator.userAgent);
    M.innerHTML = `<div class="fila entre"><h2 style="margin:0">🔔 Novedades</h2>${R.noLeidos ? '<button class="btn sec sm" data-todos>✔️ Marcar todo como leído</button>' : ''}</div>
<div class="lista-nov">${R.avisos.map(a => `<button class="nov ${a.leido ? '' : 'nueva'}" data-av="${a.id}">${sticker(a.detalle.sticker)}<div style="flex:1;min-width:0;text-align:left"><b>${esc(a.titulo)}</b><div class="small muted">${esc(a.detalle.privado ? 'Toca para leerla' : a.cuerpo).slice(0, 110)}${a.cuerpo.length > 110 ? '…' : ''}</div><small class="muted">${fmtF(a.creado.slice(0, 10))}</small></div>${a.leido ? '' : '<span class="punto"></span>'}</button>`).join('') || '<div class="card vacio">Aquí llegarán las notas, logros y avisos de tu hijo(a) 💙</div>'}</div>
<div class="card" style="margin-top:14px"><h3>🎵 El tono de tu colegio</h3><p class="small muted">Cada novedad de ProfeTok suena con esta campanita, para que la reconozcas apenas la escuches.</p><div class="tonos">${[['voz', '🗣️ «¡ProfeTok, ProfeTok, ProfeTok, ProfeTooook!»', '/tono-profetok-voz.mp3?v=3'], ['campana', '🔔 Campanita', '/tono-profetok.mp3']].map(([k, t, f]) => `<div class="tono ${(LS.get('pt_tono') || 'voz') === k ? 'on' : ''}"><label class="chk" style="margin:0;flex:1"><input type="radio" name="tono" data-tsel="${k}" ${(LS.get('pt_tono') || 'voz') === k ? 'checked' : ''}> <b>${t}</b></label><button class="btn sm" data-oir="${f}">▶️</button><a class="btn sec sm" href="${f}" download="Tono ProfeTok${k === 'voz' ? '' : ' campanita'}.mp3">⬇️</a></div>`).join('')}</div>
${android ? `<details style="margin-top:10px" open><summary class="small"><b>📱 Ponlo como sonido de los avisos (Android)</b></summary><ol class="small" style="margin:6px 0 0;padding-left:18px"><li>Descarga el tono (botón de arriba).</li><li>Abre <b>Ajustes del celular → Aplicaciones → Chrome → Notificaciones</b> y busca <b>${esc(location.hostname)}</b>.</li><li>Toca <b>Sonido</b> y elige <b>«Tono ProfeTok»</b>. ¡Listo! Cada aviso dirá «¡ProfeTok!» 🎵</li></ol></details>` : iOS ? '<p class="small muted">En iPhone, los avisos suenan con el tono del sistema; al abrir cada novedad suena la campanita de ProfeTok. Para recibir avisos, primero agrega ProfeTok a tu pantalla de inicio (Compartir → Agregar a inicio).</p>' : '<p class="small muted">En la computadora los avisos suenan con el tono del sistema; al abrir cada novedad suena la campanita de ProfeTok.</p>'}
${pushPosible() && Notification.permission !== 'granted' ? '<button class="btn verde" data-push style="margin-top:10px;width:100%">🔔 Activar avisos en este celular</button>' : pushPosible() ? '<p class="small" style="margin-top:8px">✅ Los avisos están activados en este celular.</p><button class="btn sec sm" data-probarpush style="width:100%">📨 Enviarme una notificación de prueba</button>' : ''}</div>
<div class="card" style="margin-top:12px"><h3>⚙️ ¿Qué avisos quieres recibir?</h3>${[['notas', '📊 Notas nuevas'], ['examenes', '📸 Exámenes corregidos'], ['logros', '🌟 Logros'], ['observaciones', '📒 Notas de la docente'], ['asistencia', '📅 Faltas del día'], ['silencio', '🌙 No avisarme de noche (21:00 a 7:00)']].map(([k, t]) => `<label class="chk"><input type="checkbox" data-pref="${k}" ${P[k] ? 'checked' : ''}> ${t}</label>`).join('')}</div>`;
    const T_on = () => M.querySelectorAll('.tono').forEach(x => x.classList.toggle('on', x.querySelector('input').checked));
    const abrir = a => { const d = a.detalle; if (!a.leido) { api('avisos/leido', { id: a.id }).catch(() => {}); a.leido = 1; YO.noLeidos = Math.max(0, (YO.noLeidos || 1) - 1); }
      const dm = modal(`<div style="text-align:center">${sticker(d.sticker, true)}<h2 style="margin:10px 0 6px">${esc(a.titulo)}</h2><p style="font-size:1.05rem">${esc(a.cuerpo)}</p>
${d.mejorar ? `<p class="small" style="background:#f0f9ff;border-radius:10px;padding:8px">📌 <b>La docente sugiere:</b> ${esc(d.mejorar)}</p>` : ''}${d.ideas ? `<div style="text-align:left;background:#f5f3ff;border-radius:12px;padding:10px 14px;margin:8px 0"><b>💡 Ideas para acompañar en casa</b><ul class="small" style="margin:6px 0 0;padding-left:18px">${d.ideas.map(i => `<li>${esc(i)}</li>`).join('')}</ul></div>` : ''}
<div class="fila" style="justify-content:center;margin-top:8px"><a class="btn" data-veral href="#/alumno/${a.alumno_id}">Ver a ${esc(String(a.alumno || '').split(' ')[0])}</a><button class="btn sec" data-cerrar>Cerrar</button></div></div>`, () => novedades());
      dm.querySelector('[data-veral]')?.addEventListener('click', () => dm.remove()); }; // cerrar el modal al ir a la ficha (si no, queda tapando y «no hace nada»)
    M.onclick = async e => { const g = s => e.target.closest(s); if (g('[data-av]')) abrir(R.avisos.find(x => x.id === +g('[data-av]').dataset.av)); if (g('[data-oir]')) { try { new Audio(g('[data-oir]').dataset.oir).play(); } catch (x) {} }
      if (g('[data-todos]')) { await api('avisos/leido', { todos: 1 }); YO.noLeidos = 0; novedades(); }
      if (g('[data-push]')) { try { await activarPush(); toast('🔔 ¡Avisos activados!'); novedades(); } catch (er) { toast('⚠️ ' + er.message); } }
      if (g('[data-probarpush]')) await probarPush(); };
    M.onchange = async e => { if (e.target.dataset.tsel) { LS.set('pt_tono', e.target.dataset.tsel); tono(); T_on(); return; } const k = e.target.dataset.pref; if (!k) return; P[k] = e.target.checked; await api('avisos/prefs', P); toast('✅ Guardado'); };
  }
  // 👨‍👩‍👧 la familia: «Enterado» en comunicados, justificar faltas y hablar con la docente
  async function familiaExtra(id, F) {
    const X = await api('familia-extra?alumno=' + id).catch(() => null); if (!X || !$('#fFam')) return; const leidos = new Set(X.leidos), n1 = F.alumno.nombres.split(' ')[0];
    document.querySelectorAll('[data-com]').forEach(el => { const cid = +el.dataset.com; el.insertAdjacentHTML('beforeend', leidos.has(cid) ? '<span class="chip bajo">✔️ Enterado</span>' : `<button class="btn verde sm" data-ent="${cid}">✅ Enterado</button>`); });
    const fal = X.faltas.filter(f => f.estado === 'F'); $('#fFaltas').innerHTML = `<button class="btn sec sm" data-avisar style="margin-bottom:8px">📝 Avisar o justificar una inasistencia</button>` + (fal.length ? `<div class="lista" style="margin-bottom:8px">${fal.map(f => `<div><span>❌</span><div style="flex:1"><b>Falta del ${fmtF(f.fecha)}</b>${f.just ? `<br><small class="muted">${f.just === 'pendiente' ? '⏳ Justificación enviada' : f.just === 'rechazada' ? 'La docente la revisó' : ''}</small>` : ''}</div>${f.just ? '' : `<button class="btn sec sm" data-jf="${f.fecha}">📝 Justificar</button>`}</div>`).join('')}</div>` : '');
    // La caja de conversación es fija (se dibuja al cargar la pantalla); aquí solo le agregamos la opción de Secretaría y el historial, así nunca desaparece.
    const docs = X.docentes || []; const mt = $('#mTipo');
    if (mt) { const opts = [];
      if (docs.length <= 1) { const d = docs[0]; opts.push(`<option value="${d ? 'd:' + d.id : 'mensaje'}">👩‍🏫 Mensaje a la docente${d && d.especialidad ? ' · ' + esc(d.especialidad) : ''}</option>`); }
      else for (const d of docs) opts.push(`<option value="d:${d.id}">👩‍🏫 ${esc(d.nombre)}${d.especialidad ? ' · ' + esc(d.especialidad) : d.tutor ? ' · Tutor(a)' : ''}</option>`);
      if (X.secretaria) opts.push('<option value="secretaria">💼 Mensaje a Secretaría</option>');
      mt.innerHTML = opts.join(''); }
    const sec = $('#fFamSec'); if (sec) sec.textContent = docs.length > 1 ? ' · elige a quién escribir' : (X.secretaria ? ' o la secretaría' : '');
    { const mt = $('#mTipo'), caja = $('#mTipoCaja'); if (mt && caja && mt.options.length < 2) caja.style.display = 'none'; } // una sola opción: no mostrar el selector
    const msgsBox = $('#fFamMsgs'); if (msgsBox) msgsBox.innerHTML = X.mensajes.length ? `<div class="small muted" style="margin:10px 0 4px">🗂️ Historial del canal (el último arriba; se guarda, no se borra)</div><div class="lista">${X.mensajes.map(m => { const doc = m.de === 'docente'; return `<div style="align-items:flex-start"><span>${doc ? '👩‍🏫' : m.tipo === 'reunion' ? '📅' : m.tipo === 'secretaria' ? '💼' : '💬'}</span><div style="flex:1"><small class="muted">${doc ? '👩‍🏫 Docente' : '🧑 Tú'}${!doc && (X.docentes || []).length > 1 && m.docenteNombre ? ' → 👩‍🏫 ' + esc(String(m.docenteNombre).split(' ')[0]) + (m.docenteEsp ? ' (' + esc(m.docenteEsp) + ')' : '') : ''} · ${fmtF(m.creado.slice(0, 10))}</small><div class="small">${esc(m.texto)}</div>${m.respuesta ? `<div class="resp">${doc ? '🧑 Tú' : '👩‍🏫 Docente'}: ${esc(m.respuesta)}</div>` : doc ? '' : '<small class="muted">⏳ Esperando respuesta</small>'}</div></div>`; }).join('')}</div>` : '';
    const MM = $('#main'); if (MM._fam) return; MM._fam = true; // un solo «oído» por pantalla (evita envíos dobles)
    MM.addEventListener('click', async e => { const g = s => e.target.closest(s);
      const en = g('[data-ent]'); if (en) { await api('comunicado-leido', { id: +en.dataset.ent }); en.outerHTML = '<span class="chip bajo">✔️ Enterado</span>'; toast('✅ ¡Gracias! La docente sabrá que lo leíste'); }
      const jf = g('[data-jf]'), av = g('[data-avisar]'); if (jf || av) { const MOT = ['🩺 Salud / cita médica', '👨‍👩‍👧 Asunto familiar', '🚌 Viaje', '🌧️ Clima o transporte', '✍️ Otro motivo'];
        const d = modal(`<h2>📝 ${jf ? 'Justificar la falta' : 'Avisar una inasistencia'}</h2><p class="muted">${jf ? `Falta de ${esc(n1)} del <b>${fmtF(jf.dataset.jf)}</b>.` : `¿${esc(n1)} faltó o va a faltar? Avísale a la docente: así sabrá el motivo y podrá ser más flexible con tareas y evaluaciones.`}</p><form>${jf ? '' : `<label>¿Qué día?</label><input type="date" name="fecha" value="${hoy()}" required>`}
<label>Motivo</label><div class="fila" style="flex-wrap:wrap;gap:6px">${MOT.map(m => `<button type="button" class="chip" data-mot="${esc(m)}" style="cursor:pointer;border:1px solid var(--bd)">${m}</button>`).join('')}</div><textarea name="motivo" rows="3" required placeholder="Cuéntale brevemente qué pasó (no hace falta dar detalles médicos)" style="margin-top:6px"></textarea><button class="btn" style="margin-top:10px;width:100%">Enviar a la docente</button></form>`);
        d.addEventListener('click', ev => { const m = ev.target.closest('[data-mot]'); if (m) { const t = d.querySelector('[name=motivo]'); t.value = m.dataset.mot.replace(/^\S+\s/, '') + (t.value ? ': ' + t.value.replace(/^[^:]*:\s*/, '') : ': '); t.focus(); } });
        d.querySelector('form').onsubmit = async ev => { ev.preventDefault(); await conBoton(ev.target.querySelector('button'), async () => { const f = form(ev.target); await api('justificar', { alumno_id: id, fecha: jf ? jf.dataset.jf : f.fecha, motivo: f.motivo }); d.remove(); toast('✅ Enviado a la docente. ¡Gracias por avisar!'); familiaExtra(id, F); }); }; }
      const ms = g('[data-msj]'); if (ms) await conBoton(ms, async () => { const v = $('#mTipo').value, esSec = v === 'secretaria'; const body = { alumno_id: id, texto: $('#mTexto').value, tipo: esSec ? 'secretaria' : 'mensaje' }; if (!esSec && v.startsWith('d:')) body.docente_id = +v.slice(2); await api('mensaje', body); toast(esSec ? '✅ Enviado a Secretaría' : '✅ Mensaje enviado a la docente'); familiaExtra(id, F); });
    }, { once: false });
  }
  // ✍️ el docente escribe a la familia desde la ficha del alumno (canal del alumno, mismo historial)
  async function familiaDocente(id, F) {
    const Z = $('#fFam'); if (!Z) return; const R = await api('mensajes-alumno?alumno=' + id).catch(() => null); if (!R || !Z.isConnected) return;
    const n1 = F.alumno.nombres.split(' ')[0];
    if (!R.familia.length) { Z.innerHTML = `<div class="card" style="margin-top:12px"><h3>💬 Escribir a la familia</h3><p class="muted">${esc(n1)} aún no tiene una familia vinculada. Usa el botón 👨‍👩‍👧 en la lista de alumnos para invitarla.</p></div>`; return; }
    const quienes = R.familia.map(f => esc(f.nombre)).join(', ');
    const chat = L => L.length ? `<div class="small muted" style="margin:10px 0 4px">🗂️ Historial del canal (el último arriba; se guarda, no se borra)</div><div class="lista">${L.map(m => { const doc = m.de === 'docente'; return `<div style="align-items:flex-start"><span>${doc ? '👩‍🏫' : '🧑'}</span><div style="flex:1"><small class="muted">${doc ? '👩‍🏫 Tú' : '🧑 Familia'} · ${fmtF(m.creado.slice(0, 10))}</small><div class="small">${esc(m.texto)}</div>${m.respuesta ? `<div class="resp">${doc ? '🧑 Familia' : '👩‍🏫 Tú'}: ${esc(m.respuesta)}</div>` : ''}</div></div>`; }).join('')}</div>` : '<p class="small muted">Aún no hay mensajes. Escribe el primero 👆</p>';
    Z.innerHTML = `<div class="card" style="margin-top:12px"><h3>💬 Hablar con la familia de ${esc(n1)}</h3><p class="small muted" style="margin:-6px 0 8px">Le llega al instante a ${quienes}. Conversa sobre ${esc(n1)}; el historial queda guardado aquí.</p><textarea id="dTexto" rows="2" placeholder="Escríbele a la familia sobre ${esc(n1)}…"></textarea><button class="btn" data-dmsj style="margin-top:6px">Enviar a la familia</button><div id="dMsgs" style="margin-top:10px">${chat(R.mensajes)}</div></div>`;
    Z.querySelector('[data-dmsj]').onclick = async () => { const ta = $('#dTexto'), t = (ta.value || '').trim(); if (t.length < 2) return toast('Escribe tu mensaje'); await conBoton(Z.querySelector('[data-dmsj]'), async () => { await api('mensaje-docente', { alumno_id: id, texto: t }); toast('✅ Mensaje enviado a la familia'); familiaDocente(id, F); }); };
  }
  // 📅 asistencia para la familia: Alumnos (por mes, con hora) y Padres (reuniones y eventos)
  const EST_A = { P: ['✅', 'Presente', '#16a34a'], T: ['⏰', 'Tardanza', '#d97706'], F: ['❌', 'Falta', '#dc2626'], J: ['📄', 'Justificada', '#0284c7'] };
  async function asistenciaFam(hid, pest) {
    const H = YO.hijos || []; if (!H.length) { app.innerHTML = marco(menuFamilia(), '#/asistencia'); $('#main').innerHTML = '<div class="card vacio">Aún no tienes hijos vinculados.</div>'; return; }
    const id = H.some(h => h.id === hid) ? hid : H[0].id, mes = /^\d{4}-\d{2}$/.test(pest || '') ? pest : null, padres = pest === 'padres';
    app.innerHTML = marco(menuFamilia(), '#/asistencia'); const M = $('#main');
    M.innerHTML = `<h2 style="margin:0">Control de asistencia</h2><p class="muted small" style="margin:2px 0 10px">La asistencia de tus hijos y tu asistencia a reuniones y eventos.</p><div class="pest"><a class="${padres ? '' : 'on'}" href="#/asistencia/${id}">🎒 Alumnos</a><a class="${padres ? 'on' : ''}" href="#/asistencia/${id}/padres">👨‍👩‍👧 Padres</a></div><div id="asZ"><div class="vacio">Cargando…</div></div>`;
    const Z = $('#asZ');
    if (padres) { const R = await api('mis-eventos'); if (!Z.isConnected) return; const T = R.totales;
      Z.innerHTML = `<div class="grid g3" style="margin:10px 0"><div class="card kpi"><b style="color:#16a34a">${T.asistio || 0}</b><span>Asistí</span></div><div class="card kpi"><b style="color:#dc2626">${T.falto || 0}</b><span>No asistí</span></div><div class="card kpi"><b>${T.proximos || 0}</b><span>Próximos</span></div></div>
${R.eventos.map(e => { const fut = e.fecha >= hoy(); return `<div class="card ev" style="margin-bottom:8px"><div class="fila entre" style="align-items:flex-start"><div><b>📅 ${esc(e.titulo)}</b><br><small class="muted">${new Date(e.fecha + 'T12:00:00').toLocaleDateString('es-PE', { weekday: 'long', day: 'numeric', month: 'long' })}${e.hora ? ' · ' + esc(e.hora) : ''} · ${esc(e.aula)}</small>${e.lugar ? `<div class="small">📍 ${/^https:/.test(e.lugar) ? `<a href="${esc(e.lugar)}" target="_blank" rel="noopener">Entrar a la reunión</a>` : esc(e.lugar)}</div>` : ''}${e.detalle ? `<div class="small muted">${esc(e.detalle)}</div>` : ''}</div>
${fut ? '' : `<span class="chip ${e.asistio === 1 ? 'bajo' : e.asistio === 0 ? 'alto' : ''}">${e.asistio === 1 ? '✅ Asististe' : e.asistio === 0 ? '❌ No asististe' : '⏳ Sin registrar'}</span>`}</div>
${fut ? `<div class="fila" style="margin-top:8px"><button class="btn ${e.rsvp === 'si' ? 'verde' : 'sec'} sm" data-rsvp="${e.id}" data-v="si">✅ Asistiré</button><button class="btn ${e.rsvp === 'no' ? 'rojo' : 'sec'} sm" data-rsvp="${e.id}" data-v="no">No podré</button></div>` : ''}</div>`; }).join('') || '<div class="card vacio">Aún no hay reuniones ni eventos 📅</div>'}`;
      Z.onclick = async e => { const b = e.target.closest('[data-rsvp]'); if (b) { await api('evento-rsvp', { evento_id: +b.dataset.rsvp, rsvp: b.dataset.v }); toast(b.dataset.v === 'si' ? '✅ ¡Gracias! La docente sabrá que irás' : 'Gracias por avisar'); asistenciaFam(id, 'padres'); } }; return; }
    const R = await api(`asistencia-alumno?id=${id}${mes ? '&mes=' + mes : ''}`); if (!Z.isConnected) return; const nomMes = m => new Date(m + '-15T12:00:00').toLocaleDateString('es-PE', { month: 'long', year: 'numeric' });
    Z.innerHTML = `<div class="as-head"><span class="foto">${esc(R.alumno.nombres[0])}</span><div><b>${esc((R.alumno.apellidos || '').toUpperCase())} ${esc(R.alumno.nombres)}</b><br><small>${esc([R.alumno.nivel, R.alumno.grado, R.alumno.seccion].filter(Boolean).join(' · '))} · ${esc(nomMes(R.mes))}</small></div></div>
<div class="grid g2" style="margin:10px 0"><select id="asHijo">${H.map(h => `<option value="${h.id}" ${h.id === id ? 'selected' : ''}>${esc(h.nombres)}</option>`).join('')}</select><select id="asMes">${R.meses.map(m => `<option value="${m}" ${m === R.mes ? 'selected' : ''}>${esc(nomMes(m))}</option>`).join('')}</select></div>
<div class="grid g4">${Object.entries(EST_A).map(([k, [i, t, c]]) => `<div class="card kpi"><b style="color:${c}">${R.totales[k]}</b><span>${i} ${t}${k === 'J' ? 's' : k === 'F' ? 's' : k === 'T' ? 's' : 's'}</span></div>`).join('')}</div>
<div class="card" style="margin-top:12px"><h3 style="margin-top:0">📋 Día por día</h3>${R.dias.length ? `<div class="lista">${R.dias.map(d => `<div><span class="dia-n">${new Date(d.fecha + 'T12:00:00').getDate()}</span><div style="flex:1"><b style="color:${EST_A[d.estado]?.[2]}">${EST_A[d.estado]?.[0]} ${EST_A[d.estado]?.[1]}</b><br><small class="muted">${new Date(d.fecha + 'T12:00:00').toLocaleDateString('es-PE', { weekday: 'long', day: 'numeric', month: 'short' })}${d.hora ? ' · 🎒 entrada ' + esc(d.hora) : ''}${d.salida ? ' · 🏠 salida ' + esc(d.salida) : ''}${d.just ? ` · 📝 ${d.just === 'pendiente' ? 'justificación enviada' : d.just === 'aprobada' ? 'justificación aceptada' : 'justificación revisada'}` : ''}</small></div>${d.estado === 'F' && !d.just ? `<button class="btn sec sm" data-jf2="${d.fecha}">📝 Justificar</button>` : ''}</div>`).join('')}</div>` : '<p class="muted">Sin registros este mes.</p>'}</div>`;
    $('#asHijo').onchange = e => { location.hash = `#/asistencia/${e.target.value}`; }; $('#asMes').onchange = e => { location.hash = `#/asistencia/${id}/${e.target.value}`; };
    Z.onclick = async e => { const b = e.target.closest('[data-jf2]'); if (!b) return; const d = modal(`<h2>📝 Justificar la falta</h2><p class="muted">Falta del <b>${fmtF(b.dataset.jf2)}</b>. Cuéntale a la docente qué pasó.</p><form><textarea name="motivo" rows="3" required placeholder="Ej: tuvo cita médica"></textarea><button class="btn" style="margin-top:10px;width:100%">Enviar a la docente</button></form>`);
      d.querySelector('form').onsubmit = async ev => { ev.preventDefault(); await conBoton(ev.target.querySelector('button'), async () => { await api('justificar', { alumno_id: id, fecha: b.dataset.jf2, motivo: form(ev.target).motivo }); d.remove(); toast('✅ Enviado a la docente'); asistenciaFam(id, R.mes); }); }; };
  }
  // 🚪 Portería: en la puerta se escanea el QR del fotocheck (entrada o salida) y la familia recibe la hora al instante
  const libJS = src => new Promise((ok, no) => { if (document.querySelector(`script[src="${src}"]`)) return ok(); const sc = document.createElement('script'); sc.src = src; sc.onload = ok; sc.onerror = () => no(new Error('No se pudo cargar. Revisa tu internet.')); document.head.append(sc); });
  const nomCorto = a => `${a.nombres.trim().split(/\s+/)[0]} ${(a.apellidos || '').trim().split(/\s+/).filter(Boolean).map(x => x[0].toUpperCase() + '.').join(' ')}`.trim();
  const pitido = ok => { try { const c = new (window.AudioContext || window.webkitAudioContext)(), o = c.createOscillator(), g = c.createGain(); o.frequency.value = ok ? 1046 : 330; g.gain.value = .2; o.connect(g).connect(c.destination); o.start(); o.stop(c.currentTime + (ok ? .15 : .4)); navigator.vibrate?.(ok ? 80 : [200, 80, 200]); } catch (e) {} };
  async function porteriaV() {
    app.innerHTML = marco(menuStaff(), '#/porteria'); const M = $('#main');
    let modo = new Date().getHours() < 11 ? 'entrada' : 'salida', stream = null, ultimo = ['', 0], ocupado = false;
    M.innerHTML = `<div class="card puerta"><div class="fila entre"><h2 style="margin:0">🚪 Portería QR</h2><span class="chip" id="pCont">…</span></div>
<p class="small muted" style="margin:4px 0 10px">Escanea el fotocheck del alumno (o el carnet del personal): la asistencia se marca sola. A la familia del alumno le llega la hora al instante en su celular. <a href="#/fotochecks-personal">🪪 Carnets del personal</a></p>
<div class="pest" id="pModo"><a href="javascript:" data-modo="entrada">🎒 Entrada</a><a href="javascript:" data-modo="salida">🏠 Salida</a></div>
<div class="pcam"><video id="pVid" playsinline muted></video><i></i><button class="btn" data-cam>📷 Encender cámara</button></div>
<form id="pMan" class="fila" style="margin-top:10px"><input name="codigo" placeholder="O escribe el código (o usa un lector USB)" autocomplete="off" style="flex:1"><button class="btn sec">✔</button></form>
<div id="pRes"></div></div>
<div class="card" style="margin-top:12px"><div class="fila entre"><h3 style="margin:0">📋 Hoy</h3><span class="small muted" id="pHora"></span></div><div class="lista" id="pLista" style="margin-top:8px"></div></div>
<div class="card" style="margin-top:12px" id="pConf"></div>`;
    const pintaModo = () => M.querySelectorAll('[data-modo]').forEach(a => a.classList.toggle('on', a.dataset.modo === modo));
    const ini = n => esc(String(n || '?').trim()[0] || '?').toUpperCase();
    const avPers = n => `<span class="foto" style="display:grid;place-items:center;background:#0ea5e9;color:#fff;font-weight:800">${ini(n)}</span>`;
    const resumen = async () => { const R = await api('porteria/hoy'); if (!M.isConnected) return;
      $('#pCont').textContent = `🎒 ${R.llegaron}/${R.total} alumnos · 👤 ${R.personalLlegaron}/${R.totalPersonal} personal · 🏠 ${R.salieron} salieron`;
      $('#pHora').textContent = `Entrada ${R.entrada} · tolerancia ${R.tolerancia} min`;
      const fA = R.ultimos.map(r => `<div>${foto(r.alumno)}<div style="flex:1;min-width:0"><b>${esc(nomCorto(r.alumno))}</b><br><small class="muted">${esc(r.alumno.aula)}</small></div><div style="text-align:right"><small>${r.hora ? `${r.estado === 'T' ? '⏰' : '✅'} ${esc(r.hora)}` : ''}${r.salida ? `<br>🏠 ${esc(r.salida)}` : ''}</small></div></div>`).join('');
      const fP = (R.personal || []).map(p => `<div>${avPers(p.nombre)}<div style="flex:1;min-width:0"><b>${esc(p.nombre)}</b><br><small class="muted">👤 ${esc(p.rolN || p.rol)}</small></div><div style="text-align:right"><small>${p.hora ? `${p.estado === 'T' ? '⏰' : '✅'} ${esc(p.hora)}` : ''}${p.salida ? `<br>🏠 ${esc(p.salida)}` : ''}</small></div></div>`).join('');
      $('#pLista').innerHTML = (fA + fP) || '<p class="muted">Aún nadie escaneado hoy.</p>';
      $('#pConf').innerHTML = R.ajusta ? `<h3 style="margin-top:0">⚙️ Hora de entrada</h3><form class="fila" id="pCfg"><label class="small">Entrada <input type="time" name="entrada" value="${esc(R.entrada)}" style="width:auto"></label><label class="small">Tolerancia (min) <input type="number" name="tolerancia" min="0" max="120" value="${R.tolerancia}" style="width:80px"></label><button class="btn sec sm">Guardar</button></form><p class="small muted">Quien llega después de la entrada + tolerancia queda con ⏰ tardanza.</p>` : '<p class="small muted" style="margin:0">La dirección define la hora de entrada y la tolerancia.</p>';
      $('#pCfg')?.addEventListener('submit', ev => { ev.preventDefault(); conBoton(ev.target.querySelector('button'), async () => { await api('porteria/config', form(ev.target)); toast('✅ Guardado'); resumen(); }); }); };
    const mostrar = r => { const ent = r.modo === 'entrada', cl = r.repetido ? 'rep' : ent && r.estado === 'T' ? 'tarde' : 'ok',
        linea = r.repetido ? `Ya registrado: ${ent ? 'entró' : 'salió'} ${esc(r.hora)}` : ent ? (r.estado === 'T' ? `⏰ Tardanza · ${esc(r.hora)}` : `✅ Entrada · ${esc(r.hora)}`) : `🏠 Salida · ${esc(r.hora)}`;
      if (r.personal) { const P = r.personal;
        $('#pRes').innerHTML = `<div class="pres ${cl}"><span class="foto xl" style="display:grid;place-items:center;background:#0ea5e9;color:#fff;font-weight:800;font-size:1.8rem">${ini(P.nombre)}</span><div><b>${esc(P.nombre)}</b><div>👤 ${esc(P.rolN)}</div><div class="big">${linea}</div></div></div>`; return; }
      const A = r.alumno;
      $('#pRes').innerHTML = `<div class="pres ${cl}">${foto(A, true)}<div><b>${esc(nomCorto(A))}</b><div>${esc([A.grado, A.seccion && `"${A.seccion}"`].filter(Boolean).join(' ') || A.aula)}</div><div class="big">${linea}</div>${r.repetido ? '' : '<small>📲 Aviso enviado a la familia</small>'}</div></div>`; };
    const escanear = async cod => { cod = String(cod || '').trim(); if (!cod || ocupado || (cod === ultimo[0] && Date.now() - ultimo[1] < 4000)) return; ultimo = [cod, Date.now()]; ocupado = true;
      try { const r = await api('porteria/escanear', { codigo: cod, modo }); if (r.nuevo) { pitido(false); vincular(r.codigo); } else { pitido(!r.repetido); mostrar(r); resumen(); } }
      catch (e) { pitido(false); toast('⚠️ ' + e.message); } finally { ocupado = false; } };
    const vincular = cod => { const d = modal(`<h2>🪪 Fotocheck nuevo</h2><p class="muted small">Este código aún no es de ningún alumno. Busca de quién es y queda vinculado para siempre.</p><input id="vBus" placeholder="Escribe su nombre" autocomplete="off"><div class="lista" id="vLis" style="margin-top:8px"></div><button class="btn sec" data-cerrar style="margin-top:10px;width:100%">Cancelar</button>`);
      const I = d.querySelector('#vBus'); I.focus(); let t; I.oninput = () => { clearTimeout(t); t = setTimeout(async () => { const R = await api('porteria/buscar?q=' + encodeURIComponent(I.value)); d.querySelector('#vLis').innerHTML = R.alumnos.map(a => `<div data-v="${a.id}" style="cursor:pointer">${foto(a)}<div><b>${esc(a.nombres + ' ' + (a.apellidos || ''))}</b><br><small class="muted">${esc(a.aula)}</small></div></div>`).join('') || '<p class="muted small">Sin resultados.</p>'; }, 250); };
      d.querySelector('#vLis').onclick = async e => { const v = e.target.closest('[data-v]'); if (!v) return; try { await api('porteria/vincular', { alumno_id: +v.dataset.v, codigo: cod }); d.remove(); toast('✅ Fotocheck vinculado'); ultimo = ['', 0]; escanear(cod); } catch (er) { toast('⚠️ ' + er.message); } }; };
    const camara = async () => { const V = $('#pVid');
      try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false }); } catch (e) { return toast('⚠️ No se pudo abrir la cámara. Revisa el permiso del navegador.'); }
      V.srcObject = stream; await V.play(); M.querySelector('[data-cam]').remove();
      let det = null; try { if ('BarcodeDetector' in window && (await BarcodeDetector.getSupportedFormats()).includes('qr_code')) det = new BarcodeDetector({ formats: ['qr_code'] }); } catch (e) {}
      if (!det) await libJS('/lib/jsQR.js');
      const cv = document.createElement('canvas'), cx = cv.getContext('2d', { willReadFrequently: true });
      const ciclo = async () => { if (!V.isConnected) return stream.getTracks().forEach(t => t.stop());
        if (V.readyState >= 2 && !ocupado && !document.querySelector('.modal')) { try {
          if (det) { const [c] = await det.detect(V); if (c) await escanear(c.rawValue); }
          else { const w = 480, h = Math.round(V.videoHeight / V.videoWidth * w) || 360; cv.width = w; cv.height = h; cx.drawImage(V, 0, 0, w, h); const c = jsQR(cx.getImageData(0, 0, w, h).data, w, h, { inversionAttempts: 'dontInvert' }); if (c) await escanear(c.data); } } catch (e) {} }
        setTimeout(ciclo, 200); };
      ciclo(); };
    M.onclick = e => { const m = e.target.closest('[data-modo]'); if (m) { modo = m.dataset.modo; pintaModo(); ultimo = ['', 0]; } if (e.target.closest('[data-cam]')) camara(); };
    $('#pMan').onsubmit = ev => { ev.preventDefault(); const i = ev.target.codigo; escanear(i.value); i.value = ''; i.focus(); };
    pintaModo(); resumen().catch(e => toast('⚠️ ' + e.message));
  }
  // 🪪 fotochecks con QR para imprimir (foto, nombre con iniciales, grado y QR)
  // 🪪 un carnet QR tamaño DNI (compartido por alumnos y personal)
  const qrSvg = t => { const x = qrcode(0, 'M'); x.addData(t); x.make(); return x.createSvgTag({ cellSize: 4, margin: 2, scalable: true }); };
  const carnetHTML = o => {
    const logoTile = o.logo && o.cid
      ? `<button type="button" class="cn-logo" ${o.puedeLogo ? 'data-logo' : 'disabled'} title="Logo del colegio"><img src="/api/foto/logo/${o.cid}?t=${encodeURIComponent(TOK)}" alt=""></button>`
      : (o.puedeLogo ? '<button type="button" class="cn-logo cn-logo-add" data-logo title="Subir logo del colegio"><b>🏫</b>Logo</button>' : '<span></span>');
    const foto = o.foto ? `<img src="${o.fotoUrl}" alt="">` : '<span class="cn-ph"><b>📷</b>Agregar foto</span>';
    return `<div class="carnet${o.staff ? ' staff' : ''}"><span class="cn-star" style="top:12mm;left:1.3mm"></span><span class="cn-star s2" style="top:2mm;right:33mm"></span>` +
      `<div class="cn-head">${logoTile}<div class="cn-brand"><b class="cn-cap">🎓</b>Profe<i>Tok</i><span>Tu aula ordenada en un minuto</span></div></div>` +
      `<div class="cn-body"><button type="button" class="cn-photo" ${o.dataAttr}="${o.id}" title="Poner foto">${foto}</button><img class="cn-mas" src="/libretin.svg" alt="">` +
      `<div class="cn-info"><div class="cn-name">${o.name}</div><div class="cn-grade">${o.rolIcon} ${o.rolLabel}</div>` +
      `<div class="cn-row"><span class="i">🏫</span><span>${o.school}</span></div>${o.line3 ? `<div class="cn-row"><span class="i">${o.line3Icon || '🎓'}</span><span>${o.line3}</span></div>` : ''}</div>` +
      `<div class="cn-qrcol"><div class="cn-bubble"><span class="cn-meg">📣</span>¡Escanea y marca tu <b>asistencia</b>!</div><div class="cn-qr">${o.code ? qrSvg(o.code) : '<div style="aspect-ratio:1;display:grid;place-items:center;color:#1d4ed8;font-size:5pt;font-weight:800;text-align:center;line-height:1.3">QR se genera<br>al imprimir</div>'}</div></div></div>` +
      `<div class="cn-motto">${o.motto}</div>` +
      `${o.inst ? `<span class="cn-cod" style="position:absolute;right:1.6mm;bottom:5.2mm;font-size:5.2pt;font-weight:800;color:#1d4ed8;background:rgba(255,255,255,.92);border-radius:3px;padding:0 2px;line-height:1.5;z-index:3">N° ${esc(o.inst)}</span>` : ''}</div>`;
  };
  // 🪪 reverso profesional del carnet: validez (año escolar), instrucciones de uso, QR de respaldo + folio y aviso de devolución
  const carnetReverso = o => { const anio = new Date().getFullYear();
    const fol = (o.code || '').replace(/^P[TP]/i, '').replace(/[^A-Za-z0-9]/g, '').slice(-6).toUpperCase();
    return `<div class="carnet rev"><div class="rv-head"><span class="rv-brand"><b>🎓</b>Profe<i>Tok</i></span><span class="rv-year">Año escolar ${anio}</span></div>` +
      `<div class="rv-body"><div class="rv-qrcol"><div class="rv-qr">${o.code ? qrSvg(o.code) : '<div class="rv-noqr">QR al<br>imprimir</div>'}</div><div class="rv-fol">N.° ${fol || '—'}</div></div>` +
      `<div class="rv-txt"><b class="rv-tt">Carné de asistencia</b><div class="rv-steps"><span><b>1</b> Escanéalo en la puerta al entrar y al salir.</span><span><b>2</b> Tu familia recibe el aviso al instante.</span></div>` +
      `<div class="rv-ret">Documento personal e intransferible. Si lo encuentras, devuélvelo a <b>${o.school}</b>.</div></div></div>` +
      `<div class="rv-foot"><span class="rv-sign">Firma del titular</span><span class="rv-val">Válido el año escolar ${anio} · profetok.com</span></div></div>`;
  };
  // 🪪 unidad plegable para imprimir: reverso (arriba, invertido) + frente, se dobla por la línea y se plastifica
  const carnetDoble = o => `<div class="cn-fold">${carnetReverso(o)}<div class="cn-foldline">✂ · · · · · · · ·  dobla aquí  · · · · · · · · ✂</div>${carnetHTML(o)}</div>`;
  // 🪪 Panel «Carnets Institucionales» (Etapa 1): resumen, pestañas, buscador, filtros y vista previa. Lo administra la secretaría/dirección.
  async function carnetsPanel() {
    app.innerHTML = marco(menuStaff(), '#/carnets'); const M = $('#main'); M.innerHTML = '<div class="vacio">Cargando…</div>';
    let R, D;
    try { [R, D] = await Promise.all([api('carnets/resumen'), api('carnets?tipo=todos')]); } catch (e) { M.innerHTML = `<div class="card vacio">⚠️ ${esc(e.message)}</div>`; return; }
    if (!M.isConnected) return;
    const c = R.colegio || {}, cid = (YO.colegio || {}).id, motto = esc(c.lema || 'Juntos por una mejor educación'), soloA = !!R.soloAlumnos;
    const EST = { listo: ['✅', 'Listo', '#16a34a'], pendiente: ['🕓', 'Falta foto', '#d97706'], emitido: ['🖨️', 'Emitido', '#2563eb'], desactivado: ['🚫', 'Desactivado', '#64748b'] };
    let fTipo = 'todos', fGrado = '', fSeccion = '', fEstado = '', fQ = '';
    const tarjeta = (n, t, col) => `<div style="flex:1;min-width:88px;background:${col}14;border:1px solid ${col}33;border-radius:14px;padding:9px 10px;text-align:center"><div style="font-size:1.45rem;font-weight:800;color:${col};line-height:1">${n}</div><div class="small muted">${t}</div></div>`;
    const thumb = p => p.foto ? `<img class="foto" src="${p.tipo === 'alumno' ? fotoUrl(p.id) : '/api/foto/usuario/' + p.id + '?t=' + encodeURIComponent(TOK)}" alt="">` : `<span class="foto" style="display:grid;place-items:center;background:${p.tipo === 'alumno' ? '#0ea5e9' : '#7c3aed'};color:#fff;font-weight:800">${esc((p.nombre || '?')[0] || '?').toUpperCase()}</span>`;
    M.innerHTML = `<div class="card"><h2 style="margin:0">🪪 ${soloA ? 'Carnets de mis alumnos' : 'Carnets Institucionales'}</h2><p class="small muted" style="margin:4px 0 0">${soloA ? '<b>El carnet de cada alumno con su QR de asistencia.</b> Desde aquí generas y reimprimes los carnets de los alumnos de <b>tus aulas</b>: súbeles la foto, genera su QR y márcalo como emitido. La foto, el QR y los datos se guardan al instante.' : '<b>Una institución, una identidad.</b> Desde aquí la secretaría administra e imprime los carnets de toda la institución. Cada carnet lleva la foto, los datos y el QR de asistencia de la persona.'}</p></div>
<div class="fila" style="gap:8px;margin:12px 0;flex-wrap:wrap">${tarjeta(R.total, soloA ? 'Mis alumnos' : 'Personas', '#2563eb')}${soloA ? '' : tarjeta(R.alumnos, 'Alumnos', '#0ea5e9')}${soloA ? '' : tarjeta(R.personal, 'Personal', '#7c3aed')}${tarjeta(R.conFoto, 'Con foto', '#16a34a')}${tarjeta(R.sinFoto, 'Falta foto', '#d97706')}${tarjeta(R.desactivados, 'Baja', '#64748b')}</div>
<div class="card"><div class="pest" id="cTipo"${soloA ? ' style="display:none"' : ''}>${[['todos', 'Todos'], ['alumno', 'Alumnos'], ['docente', 'Docentes'], ['director', 'Dirección'], ['secretaria', 'Secretaría']].map(([k, t]) => `<a href="javascript:" data-t="${k}"${k === 'todos' ? ' class="on"' : ''}>${t}</a>`).join('')}</div>
<div class="fila" style="gap:8px;margin-top:10px;flex-wrap:wrap"><input id="cQ" placeholder="🔎 Buscar por nombre…" autocomplete="off" style="flex:1;min-width:150px">
<select id="cGrado" style="width:auto"><option value="">Todos los grados</option>${(R.grados || []).map(g => `<option>${esc(g)}</option>`).join('')}</select>
<select id="cSeccion" style="width:auto"><option value="">Sección</option>${(R.secciones || []).map(s => `<option>${esc(s)}</option>`).join('')}</select>
<select id="cEstado" style="width:auto"><option value="">Estado</option><option value="listo">✅ Listo</option><option value="pendiente">🕓 Falta foto</option><option value="emitido">🖨️ Emitido</option><option value="desactivado">🚫 Baja</option></select></div>
<div class="fila" style="gap:8px;margin-top:10px;flex-wrap:wrap"><span class="small muted">🖨️ Imprimir:</span>${(YO.aulas || []).map(a => `<a class="btn sec sm" href="#/fotochecks/${a.id}">🎒 ${esc(a.nombre)}</a>`).join('')}${soloA ? '' : '<a class="btn sec sm" href="#/fotochecks-personal">👤 Personal</a>'}</div>
<div class="small muted" id="cTotal" style="margin-top:10px"></div><div class="lista" id="cLista" style="margin-top:6px"></div></div>`;
    const recomputar = p => { if (p.estado === 'desactivado' || p.estado === 'emitido') return; p.estado = p.foto ? 'listo' : 'pendiente'; };
    // ✏️ Etapa 2: editor con vista previa en vivo (foto, QR, especialidad, baja/alta, emitido)
    const editar = key => { const p = D.lista.find(x => x.tipo + ':' + x.id === key); if (!p) return;
      const esAl = p.tipo === 'alumno'; let rev = Date.now(), cara = 'frente';
      const o = () => esAl
        ? { staff: false, logo: c.logo, cid, puedeLogo: false, foto: p.foto, fotoUrl: fotoUrl(p.id) + '&r=' + rev, dataAttr: 'data-x', id: p.id, name: esc(p.nombre), rolIcon: '🎒', rolLabel: esc([p.grado, p.seccion].filter(Boolean).join(' ') || '—'), school: esc(c.nombre || 'ProfeTok'), line3: p.nivel ? 'Nivel: ' + esc(p.nivel) : '', line3Icon: '🎓', code: p.codigo, motto }
        : { staff: true, logo: c.logo, cid, puedeLogo: false, foto: p.foto, fotoUrl: '/api/foto/usuario/' + p.id + '?t=' + encodeURIComponent(TOK) + '&r=' + rev, dataAttr: 'data-x', id: p.id, name: esc(p.nombre), rolIcon: '👤', rolLabel: esc(p.cargo), school: esc(c.nombre || 'ProfeTok'), line3: p.carrera ? esc(p.carrera) : '', line3Icon: '🎓', code: p.codigo, motto };
      const baja = () => p.estado === 'desactivado';
      const cuerpo = () => { const e = EST[p.estado] || EST.pendiente; return `<h3 style="margin:0 0 4px">✏️ Carnet de ${esc(p.nombre)}</h3>
<div class="small" style="margin:0 0 10px"><span class="chip" style="background:${e[2]}1a;color:${e[2]}">${e[0]} ${e[1]}</span></div>
<div style="overflow:auto"><div class="carnets" style="grid-template-columns:85.6mm;justify-content:center;${baja() ? 'opacity:.55;filter:grayscale(.4)' : ''}">${cara === 'reverso' ? carnetReverso(o()) : carnetHTML(o())}</div></div>
<div class="fila" style="gap:8px;margin-top:8px;justify-content:center"><button class="btn sec sm" data-flip>🔄 Ver ${cara === 'reverso' ? 'frente' : 'reverso'}</button></div>
<div class="fila" style="gap:8px;margin-top:10px;flex-wrap:wrap">
<button class="btn sec sm" data-foto>📷 ${p.foto ? 'Cambiar' : 'Agregar'} foto</button>${p.foto ? '<button class="btn sec sm" data-quitarfoto>🗑️ Quitar foto</button>' : ''}
<button class="btn sec sm" data-qr>🔄 Regenerar QR</button></div>
${esAl ? '' : `<div class="fila" style="gap:8px;margin-top:8px"><input id="cEdCar" value="${esc(p.carrera || '')}" maxlength="60" placeholder="Especialidad o cargo (ej. Docente de Matemática)" style="flex:1"><button class="btn sec sm" data-guardar>💾</button></div>`}
<div class="fila" style="gap:8px;margin-top:8px;flex-wrap:wrap">${baja() ? '<button class="btn sec sm" data-estado="activo">✅ Reactivar carnet</button>' : `<button class="btn sec sm" data-estado="emitido">🖨️ Marcar emitido</button><button class="btn sec sm" data-estado="desactivado" style="color:#dc2626">🚫 Dar de baja</button>`}</div>
<p class="small muted" style="margin:10px 0 0">${p.foto ? '' : '🕓 Falta la foto. '}La foto, el QR y los datos se guardan al instante en la institución.</p>
<button class="btn" data-cerrar style="margin-top:10px;width:100%">Cerrar</button>`; };
      const d = modal(cuerpo());
      const card = d.querySelector('.card');
      const file = document.createElement('input'); file.type = 'file'; file.accept = 'image/*'; file.hidden = true; d.append(file);
      const refresh = () => { card.innerHTML = cuerpo(); };
      file.onchange = async () => { const f = file.files[0]; if (!f) return;
        try { const foto = await achicar(f, 600); await api(esAl ? 'porteria/foto' : 'porteria/foto-personal', esAl ? { alumno_id: p.id, foto } : { usuario_id: p.id, foto });
          p.foto = true; recomputar(p); rev = Date.now(); toast('✅ Foto guardada'); refresh(); pintar(); } catch (er) { toast('⚠️ ' + er.message); } };
      card.addEventListener('click', async e => {
        if (e.target.closest('[data-flip]')) { cara = cara === 'reverso' ? 'frente' : 'reverso'; refresh(); return; }
        if (e.target.closest('[data-foto]')) { file.value = ''; file.click(); return; }
        const qf = e.target.closest('[data-quitarfoto]'); if (qf) { if (!confirm('¿Quitar la foto de ' + p.nombre + '?')) return;
          try { await api(esAl ? 'porteria/foto' : 'porteria/foto-personal', esAl ? { alumno_id: p.id, quitar: 1 } : { usuario_id: p.id, quitar: 1 });
            p.foto = false; recomputar(p); rev = Date.now(); toast('🗑️ Foto quitada'); refresh(); pintar(); } catch (er) { toast('⚠️ ' + er.message); } return; }
        if (e.target.closest('[data-qr]')) { if (!confirm('Se generará un QR nuevo. El carnet anterior ya impreso dejará de servir y habrá que reimprimirlo. ¿Continuar?')) return;
          try { const r = await api('carnets/qr', { tipo: p.tipo, id: p.id }); p.codigo = r.codigo; if (p.estado === 'emitido') recomputar(p); toast('🔄 QR regenerado'); refresh(); pintar(); } catch (er) { toast('⚠️ ' + er.message); } return; }
        const g = e.target.closest('[data-guardar]'); if (g) { const v = $('#cEdCar').value.trim();
          try { await api('carnets/datos', { tipo: p.tipo, id: p.id, carrera: v }); p.carrera = v; toast('💾 Guardado'); refresh(); pintar(); } catch (er) { toast('⚠️ ' + er.message); } return; }
        const es = e.target.closest('[data-estado]'); if (es) { const nv = es.dataset.estado;
          if (nv === 'desactivado' && !confirm('Dar de baja el carnet de ' + p.nombre + ' (p. ej. porque se retiró). Podrás reactivarlo cuando quieras. ¿Continuar?')) return;
          try { const r = await api('carnets/estado', { tipo: p.tipo, id: p.id, estado: nv });
            p.estado = r.estado === 'activo' ? (p.foto ? 'listo' : 'pendiente') : r.estado;
            toast(nv === 'emitido' ? '🖨️ Marcado como emitido' : nv === 'desactivado' ? '🚫 Carnet dado de baja' : '✅ Carnet reactivado'); refresh(); pintar(); } catch (er) { toast('⚠️ ' + er.message); } return; }
      });
    };
    const pintar = () => {
      let L = D.lista.filter(p => fTipo === 'todos' || p.tipo === fTipo);
      if (fGrado) L = L.filter(p => p.grado === fGrado);
      if (fSeccion) L = L.filter(p => p.seccion === fSeccion);
      if (fEstado) L = L.filter(p => p.estado === fEstado);
      if (fQ) { const s = fQ.toLowerCase(); L = L.filter(p => p.nombre.toLowerCase().includes(s)); }
      $('#cTotal').textContent = `${L.length} ${L.length === 1 ? 'carnet' : 'carnets'}`;
      $('#cLista').innerHTML = L.slice(0, 400).map(p => { const e = EST[p.estado] || EST.pendiente; return `<div>${thumb(p)}<div style="flex:1;min-width:0"><b>${esc(p.nombre)}</b><br><small class="muted">${p.tipo === 'alumno' ? esc([p.grado, p.seccion].filter(Boolean).join(' ')) + (p.nivel ? ' · ' + esc(p.nivel) : '') : esc(p.cargo) + (p.carrera ? ' · ' + esc(p.carrera) : '')}</small></div><span class="chip" style="background:${e[2]}1a;color:${e[2]};white-space:nowrap">${e[0]} ${e[1]}</span><button class="btn sec sm" data-ver="${p.tipo}:${p.id}">✏️</button></div>`; }).join('') || '<p class="muted" style="padding:10px">No hay carnets con ese filtro.</p>';
    };
    M.querySelector('#cTipo').onclick = e => { const a = e.target.closest('[data-t]'); if (!a) return; fTipo = a.dataset.t; M.querySelectorAll('#cTipo a').forEach(x => x.classList.toggle('on', x === a)); pintar(); };
    $('#cQ').oninput = e => { fQ = e.target.value.trim(); pintar(); };
    $('#cGrado').onchange = e => { fGrado = e.target.value; pintar(); };
    $('#cSeccion').onchange = e => { fSeccion = e.target.value; pintar(); };
    $('#cEstado').onchange = e => { fEstado = e.target.value; pintar(); };
    $('#cLista').onclick = e => { const v = e.target.closest('[data-ver]'); if (v) editar(v.dataset.ver); };
    await libJS('/lib/qrcode.js'); pintar();
  }
  async function fotochecks(aid) {
    app.innerHTML = marco(menuStaff(), '#/porteria'); const M = $('#main'); M.innerHTML = '<div class="vacio">Cargando…</div>';
    const [R] = await Promise.all([api('porteria/fotochecks?aula=' + aid), libJS('/lib/qrcode.js')]); if (!M.isConnected) return;
    const c = R.colegio || YO.colegio || {}, cid = (YO.colegio || {}).id;
    const grado = esc([R.aula.grado, R.aula.seccion].filter(Boolean).join(' ') || R.aula.nombre);
    const nivel = R.aula.nivel ? `Nivel: ${esc(R.aula.nivel)}` : '';
    const motto = esc(c.lema || 'Juntos por una mejor educación');
    M.innerHTML = `<div class="noprint"><a class="btn sec sm" href="#/aula/${aid}/alumnos">← ${esc(R.aula.nombre)}</a><div class="card" style="margin:10px 0"><h2 style="margin:0">🪪 Carnets QR (tamaño DNI)</h2><p class="small muted">Imprímelos (mejor en cartulina), recórtalos y enmícalos: salen tamaño credencial. En la puerta se escanean desde <b>🚪 Portería QR</b>. ¿Tus alumnos ya tienen un carnet con QR de otro sistema? Escanéalo en Portería y lo vinculas una sola vez.</p><p class="small" style="background:#fef9c3;border-radius:10px;padding:8px 10px">📸 <b>Todo editable:</b> toca el <b>recuadro de la foto</b> de cada alumno para ponérsela${R.puedeLogo ? ', y el <b>logo</b> de arriba para subir el del colegio/instituto' : ''}. El nombre, grado y nivel salen de la ficha del alumno y del aula.</p><button class="btn" onclick="print()">🖨️ Imprimir</button><label class="small" style="display:inline-flex;align-items:center;gap:6px;margin-left:10px;cursor:pointer"><input type="checkbox" id="ckRev"> 🪪 Con reverso (doblar y plastificar)</label>${R.puedeLogo ? '<button class="btn sec" data-logo style="margin-left:8px">🏫 Logo del colegio</button>' : ''}<input type="file" accept="image/*" capture="environment" hidden id="fckFile"><input type="file" accept="image/*" hidden id="fckLogo"></div></div>
<div class="carnets" id="cGrid"></div>`;
    const alO = a => ({ staff: false, logo: c.logo, cid, puedeLogo: R.puedeLogo, foto: a.foto, fotoUrl: fotoUrl(a.id), dataAttr: 'data-ff', id: a.id, name: esc((a.nombres + ' ' + (a.apellidos || '')).trim()), rolIcon: '🎒', rolLabel: grado, school: esc(c.nombre || 'ProfeTok'), line3: nivel, line3Icon: '🎓', code: a.codigo, inst: a.codigo_inst, motto });
    const pinta = () => { const rv = $('#ckRev').checked, g = $('#cGrid'); g.className = 'carnets' + (rv ? ' doble' : ''); g.innerHTML = R.alumnos.map(a => rv ? carnetDoble(alO(a)) : carnetHTML(alO(a))).join('') || '<div class="card vacio">Primero agrega alumnos.</div>'; };
    pinta(); $('#ckRev').onchange = pinta;
    let quien = 0; const FI = $('#fckFile'), FL = $('#fckLogo');
    M.onclick = e => { if (e.target.closest('[data-logo]')) { FL.value = ''; FL.click(); return; } const b = e.target.closest('[data-ff]'); if (b) { quien = +b.dataset.ff; FI.value = ''; FI.click(); } };
    FI.onchange = async () => { const f = FI.files[0]; if (!f || !quien) return; const b = M.querySelector(`[data-ff="${quien}"]`); b.style.opacity = .4;
      try { await api('porteria/foto', { alumno_id: quien, foto: await achicar(f, 600) }); b.innerHTML = `<img src="${fotoUrl(quien)}&r=${Date.now()}" alt="">`; toast('✅ Foto guardada'); } catch (er) { toast('⚠️ ' + er.message); } b.style.opacity = 1; };
    FL.onchange = async () => { const f = FL.files[0]; if (!f) return; try { await api('porteria/logo', { foto: await achicar(f, 400) }); toast('✅ Logo guardado'); fotochecks(aid); } catch (er) { toast('⚠️ ' + er.message); } };
  }
  // 🪪 carnets con QR para el personal (docentes, dirección, secretaría): mismo modelo y también marcan su asistencia
  async function fotochecksPersonal() {
    app.innerHTML = marco(menuStaff(), '#/porteria'); const M = $('#main'); M.innerHTML = '<div class="vacio">Cargando…</div>';
    const [R] = await Promise.all([api('porteria/fotochecks-personal'), libJS('/lib/qrcode.js')]); if (!M.isConnected) return;
    const c = R.colegio || {}, cid = (YO.colegio || {}).id, motto = esc(c.lema || 'Juntos por una mejor educación');
    const linea3 = p => p.carrera ? { t: esc(p.carrera), i: '🎓' } : { t: '', i: '' };
    M.innerHTML = `<div class="noprint"><a class="btn sec sm" href="#/porteria">← Portería</a><div class="card" style="margin:10px 0"><h2 style="margin:0">🪪 Carnets del personal</h2><p class="small muted">Cada docente, el director y la secretaría también marcan su asistencia: imprime estos carnets (tamaño DNI, mejor en cartulina), enmícalos y escanéalos en <b>🚪 Portería QR</b>, igual que los de los alumnos. El código es único y no se puede adivinar.</p><p class="small" style="background:#fef9c3;border-radius:10px;padding:8px 10px">📸 <b>Todo editable:</b> toca el <b>recuadro de la foto</b> para ponerla${R.puedeLogo ? ', y el <b>logo</b> de arriba para el del colegio/instituto' : ''}. El nombre y el cargo salen de la cuenta de cada persona.</p><button class="btn" onclick="print()">🖨️ Imprimir</button><label class="small" style="display:inline-flex;align-items:center;gap:6px;margin-left:10px;cursor:pointer"><input type="checkbox" id="ckRev"> 🪪 Con reverso (doblar y plastificar)</label>${R.puedeLogo ? '<button class="btn sec" data-logo style="margin-left:8px">🏫 Logo del colegio</button>' : ''}<input type="file" accept="image/*" capture="environment" hidden id="fckFile"><input type="file" accept="image/*" hidden id="fckLogo"></div></div>
<div class="carnets" id="cGrid"></div>`;
    const pO = p => { const l3 = linea3(p); return { staff: true, logo: c.logo, cid, puedeLogo: R.puedeLogo, foto: p.foto, fotoUrl: `/api/foto/usuario/${p.id}?t=${encodeURIComponent(TOK)}`, dataAttr: 'data-pf', id: p.id, name: esc(p.nombre), rolIcon: '👤', rolLabel: esc(p.rolN), school: esc(c.nombre || 'ProfeTok'), line3: l3.t, line3Icon: l3.i, code: p.codigo, motto }; };
    const pinta = () => { const rv = $('#ckRev').checked, g = $('#cGrid'); g.className = 'carnets' + (rv ? ' doble' : ''); g.innerHTML = R.personal.map(p => rv ? carnetDoble(pO(p)) : carnetHTML(pO(p))).join('') || '<div class="card vacio">Sin personal registrado todavía.</div>'; };
    pinta(); $('#ckRev').onchange = pinta;
    let quien = 0; const FI = $('#fckFile'), FL = $('#fckLogo');
    M.onclick = e => { if (e.target.closest('[data-logo]')) { FL.value = ''; FL.click(); return; } const b = e.target.closest('[data-pf]'); if (b) { quien = +b.dataset.pf; FI.value = ''; FI.click(); } };
    FI.onchange = async () => { const f = FI.files[0]; if (!f || !quien) return; const b = M.querySelector(`[data-pf="${quien}"]`); b.style.opacity = .4;
      try { await api('porteria/foto-personal', { usuario_id: quien, foto: await achicar(f, 600) }); b.innerHTML = `<img src="/api/foto/usuario/${quien}?t=${encodeURIComponent(TOK)}&r=${Date.now()}" alt="">`; toast('✅ Foto guardada'); } catch (er) { toast('⚠️ ' + er.message); } b.style.opacity = 1; };
    FL.onchange = async () => { const f = FL.files[0]; if (!f) return; try { await api('porteria/logo', { foto: await achicar(f, 400) }); toast('✅ Logo guardado'); fotochecksPersonal(); } catch (er) { toast('⚠️ ' + er.message); } };
  }
  // 📅 docente: reuniones y eventos con asistencia de las familias
  async function tReuniones(T, D) {
    const R = await api('eventos?aula=' + D.aula.id); if (!T.isConnected) return;
    T.innerHTML = `<div class="card"><h3>📅 Nueva reunión o evento</h3><form><label>Nombre</label><input name="titulo" placeholder="Reunión de padres del 2.° bimestre" required><div class="grid g2"><div><label>Fecha</label><input type="date" name="fecha" value="${hoy()}" required></div><div><label>Hora</label><input type="time" name="hora" value="19:00"></div></div><label>Lugar o enlace (Meet/Zoom)</label><input name="lugar" placeholder="Aula 3.° B · o https://meet.google.com/…"><label>Detalle (opcional)</label><textarea name="detalle" rows="2"></textarea><button class="btn" style="margin-top:10px;width:100%">📣 Crear y avisar a ${R.familias === 1 ? '1 familia' : `las ${R.familias} familias`}</button></form></div>
${R.eventos.map(e => { const si = e.lista.filter(x => x.rsvp === 'si').length, no = e.lista.filter(x => x.rsvp === 'no').length, fue = e.lista.filter(x => x.asistio === 1).length; return `<div class="card" style="margin-top:12px"><div class="fila entre"><div><b>📅 ${esc(e.titulo)}</b><br><small class="muted">${fmtF(e.fecha)}${e.hora ? ' · ' + esc(e.hora) : ''}${e.lugar ? ' · ' + esc(e.lugar).slice(0, 40) : ''}</small></div><button class="btn sec sm" data-borrar="${e.id}">🗑️</button></div>
<div class="small" style="margin:6px 0">✅ ${si} irán · ❌ ${no} no podrán · ${e.lista.length - si - no} sin responder${e.fecha <= hoy() ? ` · <b>${fue} de ${e.lista.length} asistieron</b>` : ''}</div>
<details ${e.fecha <= hoy() ? 'open' : ''}><summary class="small">Lista de familias${e.fecha <= hoy() ? ' · marca quién asistió' : ''}</summary><div class="lista">${e.lista.map(x => `<div><label class="chk" style="margin:0;flex:1"><input type="checkbox" data-ev="${e.id}" data-p="${x.padre_id}" ${x.asistio === 1 ? 'checked' : ''}> <span><b>${esc(x.nombre)}</b> <small class="muted">· ${esc(x.alumno)}</small></span></label><small>${x.rsvp === 'si' ? '✅ Irá' : x.rsvp === 'no' ? '❌ No podrá' : '—'}</small></div>`).join('')}</div><button class="btn verde sm" data-guardar-ev="${e.id}" style="margin-top:8px">💾 Guardar asistencia</button></details></div>`; }).join('')}`;
    T.querySelector('form').onsubmit = async e => { e.preventDefault(); await conBoton(e.target.querySelector('button'), async () => { await api('evento', { ...form(e.target), aula_id: D.aula.id }); toast('📣 Creado: las familias recibirán el aviso'); tReuniones(T, D); }); };
    T.onclick = async e => { const g = s => e.target.closest(s); if (g('[data-borrar]') && confirm('¿Borrar este evento?')) { await api('evento', { aula_id: D.aula.id, borrar: +g('[data-borrar]').dataset.borrar }); tReuniones(T, D); }
      const gv = g('[data-guardar-ev]'); if (gv) await conBoton(gv, async () => { const id = gv.dataset.guardarEv, marcas = {}; T.querySelectorAll(`[data-ev="${id}"]`).forEach(c => { marcas[c.dataset.p] = c.checked; }); await api('evento-asistio', { evento_id: +id, marcas }); toast('✅ Asistencia de familias guardada'); tReuniones(T, D); }); };
  }
  async function examenesAlumno(id) {
    const Z = $('#fExam'); if (!Z) return; const R = await api('examenes-alumno?id=' + id).catch(() => null); if (!R?.examenes.length || !Z.isConnected) return;
    Z.innerHTML = `<div class="card" style="margin-top:12px"><h3>📸 Exámenes corregidos</h3><div class="lista">${R.examenes.map((x, i) => `<div style="flex-wrap:wrap"><div style="flex:1;min-width:180px"><b>${esc(x.titulo)}</b><br><small class="muted">${esc(x.curso || '')} · ${fmtF(String(x.fecha || '').slice(0, 10))} · ${x.puntaje} de ${x.total} pts</small></div><span class="chip bajo" style="font-size:1.05rem">${esc(x.nota)}</span><button class="btn sec sm" data-vx="${i}">Ver examen</button></div>`).join('')}</div></div>`;
    Z.onclick = e => { const b = e.target.closest('[data-vx]'); if (!b) return; const x = R.examenes[+b.dataset.vx];
      const d = modal(`<h2 style="margin-bottom:0">📸 ${esc(x.titulo)}</h2><p class="muted small">${esc(x.curso || '')} · Nota: <b>${esc(x.nota)}</b> (${x.puntaje} de ${x.total} pts)</p><canvas id="vxCan" style="width:100%;border-radius:10px"></canvas>${x.paginas > 1 ? `<div class="fila">${Array.from({ length: x.paginas }, (_, i) => `<button class="btn sec sm" data-vp="${i}">Pág. ${i + 1}</button>`).join('')}</div>` : ''}
${x.retro.logros ? `<p>🌟 <b>Lo que hizo bien:</b> ${esc(x.retro.logros)}</p>` : ''}${x.retro.mejorar ? `<p>📌 <b>Para reforzar:</b> ${esc(x.retro.mejorar)}</p>` : ''}${x.preguntas.some(p => p.comentario) ? `<div class="small">${x.preguntas.filter(p => p.comentario).map(p => `P${p.n}: ${esc(p.comentario)}`).join('<br>')}</div>` : ''}<div class="fila" style="margin-top:10px">${!['padre', 'alumno'].includes(YO.usuario.rol) ? `<button class="btn" data-reenv="${x.id}">📨 Reenviar a la familia</button>` : ''}<button class="btn sec" data-cerrar>Cerrar</button></div>`);
      const can = d.querySelector('#vxCan'), img = new Image(); let pag = 0;
      const pintar = () => { const w = Math.min(img.width, 1000), k = w / img.width; can.width = w; can.height = Math.round(img.height * k); const g = can.getContext('2d'); g.drawImage(img, 0, 0, can.width, can.height); g.textAlign = 'center'; g.strokeStyle = g.fillStyle = '#dc2626';
        const sinY = x.preguntas.filter(p => !(p.y > 0)); x.preguntas.forEach(p => { if ((p.pagina || 1) - 1 !== pag) return; const r = Math.max(16, can.width * 0.028), y = p.y > 0 ? p.y * can.height : (0.15 + 0.8 * (sinY.indexOf(p) + 0.5) / Math.max(1, sinY.length)) * can.height, cx = can.width - r * 2.6;
          g.font = `bold ${r * 1.9}px sans-serif`; g.fillText(p.puntos >= p.max ? '✓' : p.puntos <= 0 ? '✗' : '½', cx, y + r * 0.65); g.font = `bold ${r * 0.85}px sans-serif`; g.fillText(`${p.puntos}/${p.max}`, cx + r * 1.7, y + r * 0.3); });
        if (pag === 0) { const R2 = Math.max(40, can.width * 0.085), cx = can.width - R2 * 1.25, cy = R2 * 1.12; g.fillStyle = '#fff'; g.beginPath(); g.arc(cx, cy, R2, 0, Math.PI * 2); g.fill(); g.fillStyle = '#dc2626'; g.lineWidth = Math.max(4, R2 * 0.08); g.stroke(); g.font = `bold ${R2 * (String(x.nota).length > 2 ? 0.75 : 0.95)}px sans-serif`; g.fillText(x.nota, cx, cy + R2 * 0.33); } };
      const cargar = i => { pag = i; img.onload = pintar; img.src = `/api/examen-foto/${x.id}/${i}?t=${encodeURIComponent(TOK)}`; }; cargar(0);
      d.addEventListener('click', async ev => { const p = ev.target.closest('[data-vp]'); if (p) { cargar(+p.dataset.vp); return; } const rb = ev.target.closest('[data-reenv]'); if (rb) await conBoton(rb, async () => { const r = await api('correccion/reenviar', { id: +rb.dataset.reenv }); toast(r.enviados ? '📨 Reenviado a la familia' : '⚠️ Esta familia aún no está vinculada'); }); }); };
  }
  async function libreta(id) {
    let F; try { F = await api('alumno?id=' + id); } catch (e) { toast(e.message); return; }
    const c = YO.colegio || F.colegio;
    const nPerL = F.aula.periodos || 4, pAbL = perInfo(nPerL)[1];
    const vigL = F.aula.escala === 'vigesimal', VL = { AD: 4, A: 3, B: 2, C: 1 };
    const porBof = (cu, b) => { const vs = cu.evaluaciones.filter(e => e.bimestre === b && e.valor).map(e => vigL ? parseFloat(e.valor) / 5 : VL[e.valor]).filter(x => x != null); if (!vs.length) return ''; const p = vs.reduce((x, y) => x + y, 0) / vs.length; return vigL ? (p * 5).toFixed(1) : p >= 3.5 ? 'AD' : p >= 2.5 ? 'A' : p >= 1.75 ? 'B' : 'C'; };
    const filaL = (cu, sub) => `<tr><td style="${sub ? 'padding-left:22px' : 'font-weight:700'}">${sub ? '▸ ' : ''}${esc(cu.nombre)}</td>${perLista(nPerL).map(b => `<td>${esc(porBof(cu, b))}</td>`).join('')}<td><b>${esc(cu.promedio)}</b></td></tr>`;
    const topsL = F.cursos.filter(c => !c.curso_padre), hijosL = p => F.cursos.filter(c => c.curso_padre === p);
    app.innerHTML = `<div class="noprint fila" style="padding:12px;justify-content:center;gap:8px"><a class="btn sec" href="#/alumno/${id}">← Volver</a><button class="btn" onclick="print()">🖨️ Imprimir / Guardar PDF</button></div>
<div class="hoja" style="--col:${esc(F.colegio.color || '#0284c7')}"><div class="enc"><div class="logo" style="width:64px;height:64px;border:1px solid var(--bd)">${F.colegio.logo && YO.colegio?.id ? `<img src="/api/foto/logo/${YO.colegio.id}?t=${encodeURIComponent(TOK)}">` : '🎓'}</div><div><h2 style="margin:0">${esc(F.colegio.nombre)}</h2><div class="muted">${esc(F.colegio.lema || '')}</div><b>Informe de progreso del estudiante</b></div></div>
<div class="fila">${foto(F.alumno, true)}<div><b style="font-size:1.2rem">${esc(F.alumno.apellidos + ', ' + F.alumno.nombres)}</b><br>${esc(F.aula.nombre)} · ${esc(F.aula.nivel || '')} · Docente: ${esc(F.docente || '')}${F.docenteEsp ? ` · ${esc(F.docenteEsp)}` : ''}<br><small class="muted">Emitido el ${new Date().toLocaleDateString('es-PE', { dateStyle: 'long' })}</small></div></div>
<table class="tabla" style="margin-top:16px"><tr><th>Área / curso</th>${perLista(nPerL).map(b => `<th>${pAbL} ${b}</th>`).join('')}<th>Promedio</th></tr>${topsL.map(t => filaL(t) + hijosL(t.id).map(s => filaL(s, true)).join('')).join('')}</table>
<p><b>Asistencia (30 días):</b> ${F.riesgo.asistencia ?? '–'}% · Faltas: ${F.riesgo.faltas} · Tardanzas: ${F.riesgo.tardanzas}</p>
<p><b>Logros:</b> ${esc(F.incidencias.filter(i => i.tipo === 'logro').map(i => i.descripcion).slice(0, 4).join(' · ') || '—')}</p>
<div class="fila" style="justify-content:space-around;margin-top:60px"><div class="cent">______________________<br>Docente</div><div class="cent">______________________<br>Padre / madre / apoderado</div></div></div>`;
  }

  // ================= Familia =================
  // Con UN solo hijo, «🏠 Inicio» ya lleva a su ficha: no agregamos la pestaña con su nombre (evita el duplicado). Con 2+ hijos sí, para poder elegir.
  const menuFamilia = () => [['#/inicio', '🏠 Inicio'], ['#/novedades', '🔔 Novedades' + (YO.noLeidos ? ` (${YO.noLeidos})` : '')], ['#/asistencia', '📅 Asistencia'], ['#/refuerzo', '🎓 Aula de Refuerzo'], ['#/juegos', '🎮 Juegos'], ...((YO.hijos || []).length > 1 ? YO.hijos.map(h => [`#/alumno/${h.id}`, '👧 ' + h.nombres]) : []), ...(YO.soporte ? [['#/ayuda', '💬 Ayuda']] : [])];
  function casa() {
    const H = YO.hijos || []; if (H.length === 1) { location.hash = `#/alumno/${H[0].id}`; return; }
    app.innerHTML = marco(menuFamilia(), '#/inicio'); $('#main').innerHTML = `<h2>¡Hola, ${esc(YO.usuario.nombre.split(' ')[0])}! 👋</h2>${H.length ? `<div class="grid g3">${H.map(h => `<a class="card fila" href="#/alumno/${h.id}" style="text-decoration:none;color:inherit">${foto(h, true)}<div><b>${esc(h.nombres + ' ' + (h.apellidos || ''))}</b><br><small class="muted">${esc(h.aula)}</small></div></a>`).join('')}</div>` : '<div class="card vacio">Aún no tienes alumnos vinculados. Pide al docente tu enlace de invitación.</div>'}`;
  }

  // ================= Colegio, plan, cuenta, ayuda =================
  function colegio() {
    app.innerHTML = marco(menuStaff(), '#/colegio'); const c = YO.colegio; let logo = null;
    $('#main').innerHTML = `<div class="card" style="max-width:620px"><h2>🏛️ Datos del colegio</h2><p class="muted small">Aparecen arriba en todas las pantallas, en la libreta y en el panel de las familias.</p><form><div class="fila"><div class="logo" id="lprev" style="width:72px;height:72px;border:1px solid var(--bd)">${c.logo ? `<img src="/api/foto/logo/${c.id}?t=${encodeURIComponent(TOK)}">` : '🎓'}</div><label class="btn sec sm" style="margin:0">🖼️ Subir logo<input type="file" accept="image/*" hidden id="lfile"></label></div>
<label>Nombre</label><input name="nombre" value="${esc(c.nombre)}" required><label>Lema o frase</label><input name="lema" value="${esc(c.lema || '')}" placeholder="Ej: Educando con amor"><div class="grid g2"><div><label>Color</label><input type="color" name="color" value="${esc(c.color || '#0284c7')}" style="height:46px"></div><div><label>WhatsApp del colegio (con código, ej. 51987654321)</label><input name="whatsapp" value="${esc(c.whatsapp || '')}" inputmode="tel"></div></div>
<label>Tipo de centro</label><select name="tipo"><option value="colegio" ${c.tipo !== 'instituto' ? 'selected' : ''}>🏫 Colegio (inicial / primaria / secundaria)</option><option value="instituto" ${c.tipo === 'instituto' ? 'selected' : ''}>🎓 Instituto (carreras técnicas)</option></select><p class="small muted" style="margin:4px 0 0">En «Instituto» las aulas se manejan como grupos de carrera (Carrera · Ciclo · Turno), ideal para Cosmetología, Barbería, Computación, Secretariado, Contabilidad, Uñas y más.</p>
<button class="btn" style="margin-top:14px">💾 Guardar</button></form></div>`;
    $('#lfile').onchange = async e => { try { logo = await achicar(e.target.files[0], 400); $('#lprev').innerHTML = `<img src="${logo}">`; } catch (er) { toast(er.message); } };
    $('#main form').onsubmit = async e => { e.preventDefault(); await conBoton(e.target.querySelector('button'), async () => { await api('colegio', { ...form(e.target), logo }); toast('✅ Guardado'); render(); }); };
  }
  async function plan() {
    scrollTo(0, 0); app.innerHTML = marco(menuStaff(), '#/plan'); const m = YO.membresia, P = YO.planes, M = $('#main'), qs = new URLSearchParams((location.hash.split('?')[1] || ''));
    const DM = { 1: 0, 3: 10, 6: 15, 12: 25 };
    M.innerHTML = `<div class="card" style="margin-bottom:12px"><h2>${m.gratis ? '🎁 ProfeTok es gratis' : '💳 Tu membresía'}</h2><p>${m.gratis ? '🎉 <b>Tienes todo ProfeTok gratis hasta el 31 de enero de 2027.</b> No necesitas pagar nada: usa el registro, las notas, Libretín y las Herramientas TIC sin límites. ¡Aprovéchalo!' : m.activa ? (m.prueba ? `🎁 Estás en tu <b>prueba gratis</b>: te quedan <b>${m.dias} días</b>.` : `✅ Plan <b>${esc(P[m.plan]?.nombre || m.plan)}</b> activo hasta el <b>${new Date(m.vence).toLocaleDateString('es-PE')}</b>.`) : '⚠️ Tu membresía venció. Tus datos están a salvo: renueva para seguir registrando.'}</p><div id="estadoPago"></div></div>
<style>
.planes3{display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin-bottom:12px}
@media(max-width:720px){.planes3{grid-template-columns:1fr}}
.plan3{position:relative;background:#fff;border:1px solid #e5eef5;border-radius:16px;padding:18px 16px;box-shadow:0 4px 14px rgba(14,165,233,.08);transition:transform .15s,box-shadow .15s}
.plan3:hover{transform:translateY(-3px);box-shadow:0 10px 24px rgba(14,165,233,.16)}
.plan3.dest{border-color:#0ea5e9;box-shadow:0 8px 22px rgba(14,165,233,.22)}
.plan3-badge{position:absolute;top:-10px;left:50%;transform:translateX(-50%);background:#0ea5e9;color:#fff;font-size:.72rem;font-weight:700;padding:3px 12px;border-radius:999px;white-space:nowrap}
.plan3-top{display:flex;align-items:center;gap:8px;margin-bottom:4px}
.plan3-top h3{margin:0;font-size:1.05rem}
.plan3-ic{font-size:1.5rem}
.plan3-precio{font-size:1.7rem;font-weight:800;color:#0284c7;line-height:1.1}
.plan3-precio small{font-size:.9rem;font-weight:600;color:#64748b}
.plan3-sub{font-size:.82rem;color:#64748b;margin:4px 0 10px}
.plan3-lista{list-style:none;padding:0;margin:0;font-size:.86rem;line-height:1.7}
.plan3-lista li{color:#334155}
.plan3-hoy{background:#ecfeff;border:1px solid #a5f3fc;border-radius:12px;padding:10px 14px;font-size:.9rem;margin:0 0 12px}
</style>
<div class="planes3">
  <div class="plan3"><div class="plan3-top"><span class="plan3-ic">🎁</span><h3>Gratis</h3></div><div class="plan3-precio">S/ 0</div><p class="plan3-sub">hasta el 31 de enero de 2027</p><ul class="plan3-lista"><li>✓ Todo ProfeTok sin límites</li><li>✓ Notas, asistencia y Libretín</li><li>✓ Herramientas TIC y Centro</li><li>✓ Panel para las familias</li></ul></div>
  <div class="plan3 dest"><div class="plan3-badge">El más usado</div><div class="plan3-top"><span class="plan3-ic">👩‍🏫</span><h3>Docente</h3></div><div class="plan3-precio">S/ ${(+(P.docente?.precio ?? 20)).toFixed(0)}<small>/mes</small></div><p class="plan3-sub">incluye ${P.docente?.incluidos ?? 25} alumnos · +S/ ${(+(P.docente?.porAlumno ?? 1.5)).toFixed(2)} por alumno adicional</p><ul class="plan3-lista"><li>✓ Hasta ${P.docente?.aulas ?? 2} aulas</li><li>✓ Alumnos y familias ilimitados</li><li>✓ Libretín y notas con foto</li><li>✓ Alertas a los apoderados</li></ul></div>
  <div class="plan3"><div class="plan3-top"><span class="plan3-ic">🏫</span><h3>Colegio / Instituto</h3></div><div class="plan3-precio">S/ ${(+(P.colegio?.porAlumno ?? 1.5)).toFixed(2)}<small>/alumno al mes</small></div><p class="plan3-sub">Instituto S/ ${(+(P.colegio?.porAlumnoInst ?? 1.6)).toFixed(2)} por alumno · mínimo S/ ${P.colegio?.min ?? 50} al mes</p><ul class="plan3-lista"><li>✓ Docentes y secretaria incluidos</li><li>✓ Panel del director y reportes</li><li>✓ Todas las aulas del centro</li><li>✓ Soporte prioritario</li></ul></div>
</div>
${YO.facturacion ? `<p class="plan3-hoy">📊 Tu cuenta hoy: <b>${YO.facturacion.alumnos} alumno(s)</b> → <b>S/ ${(+YO.facturacion.mensual).toFixed(2)} al mes</b>${m.gratis ? ' · <span class="chip bajo">gratis hasta el 31 de enero</span>' : ''}<br><small class="muted">El precio sube solo cuando registras más alumnos. Puedes verlo siempre en la pestaña de Alumnos.</small></p>` : ''}
${YO.ultimoPago && m.activa && !m.prueba ? `<div class="card renovar" style="margin-bottom:12px"><h3 style="margin:0 0 4px">🔄 Renovar como la última vez</h3><p class="small" style="margin:0 0 8px">${esc(P[YO.ultimoPago.plan]?.nombre || YO.ultimoPago.plan)} · ${YO.ultimoPago.meses || 1} mes${(YO.ultimoPago.meses || 1) > 1 ? 'es' : ''}${m.dias >= 7 ? ` · 🎁 <b>+${YO.bonoPronto} días gratis</b> por renovar antes` : ''}. Los días que te quedan no se pierden: se suman.</p><button class="btn verde" data-renovar style="width:100%">🔄 Renovar ahora</button></div>` : m.activa && m.dias >= 7 ? `<p class="small" style="background:#fef9c3;border-radius:10px;padding:8px 12px;margin:0 0 12px">🎁 Si pagas con ${m.dias} días de anticipación ganas <b>${YO.bonoPronto} días gratis</b>, y no pierdes los que te quedan.</p>` : ''}
<div class="card saldo" id="saldoCard" style="margin-bottom:12px"><p class="muted">Cargando tu saldo…</p></div>
${YO.mp ? `<div class="card" style="margin-bottom:12px"><h3 style="margin:0 0 4px">💳 Renovación automática</h3>${YO.auto && !YO.auto.pendiente ? `<p class="small" style="margin:0 0 8px">✅ <b>Activada:</b> se cobra S/ ${Number(YO.auto.monto).toFixed(2)} cada mes en tu tarjeta y tu plan se renueva solo. Puedes cancelarla cuando quieras.</p><button class="btn sec sm" data-autooff>Cancelar renovación automática</button>` : YO.auto?.pendiente ? '<p class="small" style="margin:0">⏳ Esperando la confirmación de Mercado Pago…</p>' : `<p class="small" style="margin:0 0 8px">Actívala una vez y olvídate de las fechas: se cobra cada mes con tu tarjeta (vía Mercado Pago). Puedes cancelarla cuando quieras.</p><button class="btn sec" data-autoon>💳 Activar renovación automática</button>`}</div>` : ''}
<div class="card" style="margin-bottom:12px"><div class="grid g3" style="align-items:end"><div><label>Plan</label><select id="pPlan">${Object.entries(P).map(([k, p]) => `<option value="${k}" ${k === (LS.get('pt_plan') || (YO.usuario.rol === 'director' ? 'colegio' : 'docente')) ? 'selected' : ''}>${k === 'docente' ? `Docente · S/ ${p.precio}/mes (incluye ${p.incluidos ?? 25} alumnos)` : `Colegio / Instituto · desde S/ ${p.min ?? 50}/mes`}</option>`).join('')}</select></div>
<div><label>¿Cuántos meses?</label><select id="pMeses">${[1, 3, 6, 12].map(n => `<option value="${n}" ${n === 6 ? 'selected' : ''}>${n} mes${n > 1 ? 'es' : ''}${DM[n] ? ` · ahorras ${DM[n]} %` : ''}</option>`).join('')}</select></div>
<div><label>Cupón de descuento</label><input id="pCupon" value="${esc(qs.get('cupon') || '')}" placeholder="Opcional" style="text-transform:uppercase"></div></div>
<div class="total-pago" id="pTotal">Calculando…</div>
<div class="fila" style="margin-top:6px"><button class="btn verde" data-consaldo hidden>👛 Pagar con mi saldo</button>${YO.izipay ? '<button class="btn yape" data-izi>📱 Pagar con QR · Yape, Plin o tarjeta</button>' : ''}${YO.mp ? `<button class="btn ${YO.izipay ? 'sec' : ''}" data-mp>💳 Pagar con tarjeta o Yape (Mercado Pago)</button>` : ''}<button class="btn ${YO.mp || YO.izipay ? 'sec' : 'yape'}" data-yape>📲 ${YO.izipay ? 'Yape o Plin manual (n.° de operación)' : 'Pagar con Yape o Plin'}</button></div>
<p class="small muted">${YO.izipay ? '📱 Con el QR, el plan se activa <b>solo, al instante</b>: escanéalo con Yape, Plin o la app de tu banco. ' : YO.mp ? 'Con Mercado Pago tu plan se activa al instante. ' : ''}Con Yape o Plin manual tienes acceso al momento y confirmamos tu pago en pocas horas.</p></div>
<div class="card" id="refCard"><p class="muted">Cargando…</p></div>`;
    let pr = null; let calc = async () => { const t = $('#pTotal'); try { pr = await api(`precio?plan=${$('#pPlan').value}&meses=${$('#pMeses').value}&cupon=${encodeURIComponent($('#pCupon').value.trim())}`);
      const desglose = pr.plan === 'docente'
        ? `👩‍🏫 Base S/ ${(+pr.base).toFixed(2)} (incluye ${pr.incluidos} alumnos)${pr.extras ? ` + ${pr.extras} alumno(s) extra × S/ ${(+pr.porAlumno).toFixed(2)} = S/ ${(+pr.extraMes).toFixed(2)}` : ''} → <b>S/ ${(+pr.mensual).toFixed(2)} al mes</b>`
        : `🏫 ${pr.alumnos} alumno(s) × S/ ${(+pr.porAlumno).toFixed(2)}${pr.tipo === 'instituto' ? ' (instituto)' : ''} = S/ ${(+pr.extraMes).toFixed(2)}${pr.mensual > pr.extraMes + 0.001 ? ` · se aplica el mínimo de S/ ${pr.minimo}` : ''} → <b>S/ ${(+pr.mensual).toFixed(2)} al mes</b>`;
      t.innerHTML = `Total: <b>S/ ${pr.total.toFixed(2)}</b>${pr.total < pr.bruto ? ` <s class="muted">S/ ${pr.bruto.toFixed(2)}</s> <span class="chip bajo">Ahorras S/ ${(pr.bruto - pr.total).toFixed(2)}</span>` : ''}${pr.cupon ? ` <span class="chip">🎟️ ${esc(pr.cupon.codigo)} −${pr.cupon.pct} %</span>` : ''} <small class="muted">· S/ ${(pr.total / pr.meses).toFixed(2)} al mes${pr.meses > 1 ? ` × ${pr.meses} meses` : ''}</small><div class="small" style="margin-top:6px">${desglose}</div>`; } catch (e) { pr = null; t.innerHTML = `<span style="color:var(--bad)">⚠️ ${esc(e.message)}</span>`; } };
    const verSaldo = () => { const b = M.querySelector('[data-consaldo]'); if (!b || !pr) return; b.hidden = !(YO.saldo > 0); b.disabled = YO.saldo + 0.001 < pr.total; b.textContent = YO.saldo + 0.001 >= pr.total ? `👛 Pagar con mi saldo (tienes S/ ${(+YO.saldo).toFixed(2)})` : `👛 Saldo insuficiente (S/ ${(+YO.saldo).toFixed(2)})`; };
    const calc0 = calc; calc = async () => { await calc0(); verSaldo(); };
    ['pPlan', 'pMeses'].forEach(id => $('#' + id).onchange = calc); $('#pCupon').oninput = () => { clearTimeout(calc.t); calc.t = setTimeout(calc, 500); }; calc();
    M.onclick = async e => {
      const mpB = e.target.closest('[data-mp]'), y = e.target.closest('[data-yape]');
      if (mpB) await conBoton(mpB, async () => { const r = await api('checkout', { plan: $('#pPlan').value, meses: +$('#pMeses').value, cupon: $('#pCupon').value.trim() }); location.href = r.url; });
      if (y) { await calc(); if (!pr) return; billetera(pr); }
      const iz = e.target.closest('[data-izi]'); if (iz) { await calc(); if (pr) pagoQR(pr); }
      const cp = e.target.closest('[data-copiar]'); if (cp) { navigator.clipboard?.writeText(cp.dataset.copiar); toast('📋 Enlace copiado'); }
      if (e.target.closest('[data-renovar]')) renovar1clic();
      const cs = e.target.closest('[data-consaldo]'); if (cs && pr && confirm(`¿Pagar S/ ${pr.total.toFixed(2)} con tu saldo?`)) await conBoton(cs, async () => { const r = await api('pagar-saldo', { plan: pr.plan, meses: pr.meses, cupon: pr.cupon?.codigo || '' }); YO = await api('yo'); toast(`✅ ¡Plan renovado! Te quedan S/ ${r.saldo.toFixed(2)} de saldo`); plan(); });
      if (e.target.closest('[data-recargar]')) recargar();
      const sa = e.target.closest('[data-sauto]'); if (sa) { await api('saldo-auto', { on: sa.checked }); toast(sa.checked ? '✅ Renovaremos con tu saldo un día antes de vencer' : 'Listo: no se usará tu saldo automáticamente'); }
      const ao = e.target.closest('[data-autoon]'); if (ao) await conBoton(ao, async () => { const r = await api('suscripcion', { plan: $('#pPlan').value }); location.href = r.url; });
      const af = e.target.closest('[data-autooff]'); if (af && confirm('¿Cancelar la renovación automática? Tu plan sigue activo hasta su fecha.')) await conBoton(af, async () => { await api('suscripcion-cancelar', {}); YO = await api('yo'); toast('Renovación automática cancelada'); plan(); });
    };
    // 👛 saldo
    async function pintarSaldo() { const S = await api('saldo').catch(() => null), box = $('#saldoCard'); if (!S || !box) return; YO.saldo = S.saldo; verSaldo();
      box.innerHTML = `<div class="fila entre"><div><small class="muted">👛 Mi saldo</small><div class="saldo-n">S/ ${S.saldo.toFixed(2)}</div></div><button class="btn" data-recargar>➕ Recargar</button></div>
<p class="small muted" style="margin:6px 0">Recarga cuando quieras y paga tu membresía desde tu saldo. 🎁 ${S.bonos.map(b => `Desde S/ ${b.desde} te regalamos ${b.pct} %`).join(' · ')}.</p>
<label class="chk" style="margin:4px 0"><input type="checkbox" data-sauto ${S.auto ? 'checked' : ''}> Renovar mi plan con mi saldo automáticamente (1 día antes de vencer)</label>
${S.pendientes.length ? `<p class="small">⏳ Recarga en revisión: ${S.pendientes.map(x => 'S/ ' + x.monto).join(', ')}</p>` : ''}${S.movimientos.length ? `<details><summary class="small">Movimientos</summary><div class="lista small">${S.movimientos.map(x => `<div><span style="flex:1">${esc(x.detalle)}<br><small class="muted">${fmtF(x.creado.slice(0, 10))}</small></span><b style="color:${x.monto >= 0 ? 'var(--ok)' : 'var(--bad)'}">${x.monto >= 0 ? '+' : ''}S/ ${(+x.monto).toFixed(2)}</b></div>`).join('')}</div></details>` : ''}`; }
    function recargar() { const d = modal(`<h2>👛 Recargar saldo</h2><p class="muted small">Elige el monto. Se suma a tu saldo y lo usas cuando quieras para pagar tu plan.</p><div class="montos">${[20, 50, 100, 200].map(m => `<button type="button" class="monto" data-m="${m}">S/ ${m}${m >= 100 ? `<small>🎁 +${m >= 200 ? 8 : 5} %</small>` : ''}</button>`).join('')}</div><label>Otro monto (S/)</label><input id="rOtro" type="number" min="10" max="2000" step="1" placeholder="Ej: 30"><div class="fila" style="margin-top:12px;flex-direction:column;align-items:stretch">${YO.izipay ? '<button class="btn yape" data-rm="izi">📱 Recargar con QR · Yape, Plin o tarjeta</button>' : ''}${YO.mp ? '<button class="btn" data-rm="mp">💳 Recargar con tarjeta (Mercado Pago)</button>' : ''}<button class="btn sec" data-rm="yape">📲 Recargar con Yape o Plin</button></div>`);
      let monto = 0; d.addEventListener('click', async e => { const m = e.target.closest('[data-m]'); if (m) { monto = +m.dataset.m; d.querySelectorAll('.monto').forEach(x => x.classList.toggle('on', x === m)); $('#rOtro').value = ''; }
        const b = e.target.closest('[data-rm]'); if (!b) return; const v = +$('#rOtro').value || monto; if (!(v >= 10 && v <= 2000)) return toast('Elige un monto de S/ 10 a S/ 2000'); const x = { total: v, recarga: v }; d.remove();
        if (b.dataset.rm === 'izi') pagoQR(x); else if (b.dataset.rm === 'mp') { try { const r = await api('checkout', { recarga: v }); location.href = r.url; } catch (er) { toast('⚠️ ' + er.message); } } else billetera(x); }); }
    pintarSaldo();
    // 🔄 renovar en 1 clic: mismo plan, meses y forma de pago que la última vez
    async function renovar1clic() { const u = YO.ultimoPago; if (u) { if (P[u.plan]) $('#pPlan').value = u.plan; if ([1, 3, 6, 12].includes(+u.meses)) $('#pMeses').value = String(u.meses); } await calc(); if (!pr) return;
      if (YO.saldo + 0.001 >= pr.total) return M.querySelector('[data-consaldo]')?.click(); // con saldo suficiente, se paga con el saldo
      if (u?.metodo === 'izipay' && YO.izipay) return pagoQR(pr); if (u?.metodo === 'mercadopago' && YO.mp) return M.querySelector('[data-mp]')?.click();
      if (['yape', 'plin', 'transferencia'].includes(u?.metodo)) return billetera(pr); if (YO.izipay) return pagoQR(pr); if (YO.mp) return M.querySelector('[data-mp]')?.click(); billetera(pr); }
    if (qs.get('renovar')) setTimeout(renovar1clic, 300);
    if (qs.get('auto')) api('suscripcion').then(async r => { YO = await api('yo'); toast(r.auto && !r.auto.pendiente ? '✅ ¡Renovación automática activada!' : '⏳ Mercado Pago está confirmando tu tarjeta'); }).catch(() => {});
    // al volver de Mercado Pago: confirmar el pago
    const idPago = qs.get('pago'); if (idPago) { const box = $('#estadoPago'); box.innerHTML = '<p>⏳ Confirmando tu pago con Mercado Pago…</p>';
      for (let i = 0; i < 12 && box.isConnected; i++) { const r = await api('checkout-estado?id=' + idPago).catch(() => ({})); if (r.estado === 'aprobado') { box.innerHTML = '<p style="color:var(--ok);font-weight:800">🎉 ¡Pago aprobado! Tu plan ya está activo.</p>'; YO = await api('yo'); setTimeout(() => { location.hash = '#/inicio'; }, 2500); return; } if (r.estado === 'rechazado') { box.innerHTML = '<p style="color:var(--bad)">❌ El pago fue rechazado. Prueba con otra tarjeta o con Yape/Plin.</p>'; break; } await new Promise(ok => setTimeout(ok, 3000)); }
      if (box.isConnected && !box.textContent.includes('rechazado')) box.innerHTML = '<p>⏳ Tu pago aún está en proceso. Apenas Mercado Pago lo confirme, tu plan se activará solo (te llegará un correo).</p>'; }
    const R = await api('referidos').catch(() => null), rc = $('#refCard'); if (!rc || !R) return; if (R.enlace.startsWith('/')) R.enlace = location.origin + R.enlace;
    rc.innerHTML = `<h3>🎁 Invita a tus colegas y gana meses gratis</h3><p class="muted">Cuando <b>${R.meta} colegas</b> que invitaste <b>se suscriban</b> (paguen su plan), ganas <b>1 mes gratis</b>. Luego el contador vuelve a cero y puedes ganar otro mes con ${R.meta} nuevos. Ellos reciben <b>7 días extra</b> de prueba.</p>
<div class="ref-prog"><div class="fila entre small"><b>${R.progreso} de ${R.meta} colegas</b><span>${R.meses ? `🏆 Ya ganaste ${R.meses} mes${R.meses > 1 ? 'es' : ''}` : ''}</span></div><div class="barra-cal" style="height:12px"><i style="width:${Math.min(100, R.progreso / R.meta * 100)}%"></i></div><div class="ref-pasos">${Array.from({ length: R.meta }, (_, i) => `<span class="${i < R.progreso ? 'on' : ''}">${i < R.progreso ? '✅' : '👤'}</span>`).join('')}<span class="meta">🎁</span></div></div>
<div class="fila"><input readonly value="${esc(R.enlace)}" style="flex:1;min-width:200px"><button class="btn sec sm" data-copiar="${esc(R.enlace)}">📋 Copiar</button><a class="btn wa sm" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent('Colega, te recomiendo ProfeTok: asistencia en 1 minuto, notas automáticas, dictado por voz y las familias informadas en su celular. Con mi enlace tienes 7 días extra de prueba gratis 👉 ' + R.enlace)}">🟢 Enviar por WhatsApp</a></div>${R.colegas.length ? `<div class="lista ref-lista" style="margin-top:10px">${R.colegas.map(c => `<div><span class="ref-luz ${c.pago ? 'ok' : 'no'}"></span><b style="flex:1">${esc(c.nombre)}</b><small class="${c.pago ? '' : 'muted'}">${c.pago ? '🟢 Se suscribió: cuenta' : '🔴 Solo se registró: aún no cuenta'}</small></div>`).join('')}</div>` : ''}<p class="small muted" style="margin-top:8px">Invitados: <b>${R.invitados}</b> · Ya se suscribieron: <b>${R.activos}</b>. 🔴 = solo se registró · 🟢 = ya pagó y cuenta. Para que pase a verde, tu colega debe suscribirse.</p>`;
  }
  // 📱 QR dinámico de Izipay: el monto va dentro del QR y el plan se activa solo con el aviso de Izipay
  const cargarScript = src => new Promise((ok, no) => { if (document.querySelector(`script[src="${src}"]`) && window.Izipay) return ok(); const sc = document.createElement('script'); sc.src = src; sc.onload = ok; sc.onerror = () => no(new Error('No se pudo cargar Izipay. Revisa tu internet.')); document.head.append(sc); });
  function pagoQR(pr) {
    const d = modal(`<h2>📱 ${pr.recarga ? 'Recargar' : 'Pagar'} S/ ${pr.total.toFixed(2)} con QR</h2><p class="small muted">Se abrirá la ventana segura de <b>Izipay</b> con un QR con el monto exacto. Escanéalo con <b>Yape, Plin o la app de tu banco</b> (o paga con tarjeta) y tu plan se activa solo.</p><form><label>DNI (o RUC) para el comprobante</label><input name="documento" inputmode="numeric" maxlength="11" required><label>Celular</label><input name="celular" inputmode="tel" maxlength="12" value="${esc((YO.usuario.telefono || '').replace(/\D/g, '').slice(-9))}" required><button class="btn yape" style="width:100%;margin-top:12px">Continuar al QR ➤</button></form><p class="small muted" style="text-align:center">🔒 ProfeTok no ve ni guarda los datos de tu tarjeta.</p>`);
    d.querySelector('form').onsubmit = async ev => { ev.preventDefault(); await conBoton(ev.target.querySelector('button'), async () => {
      const r = await api('izipay/iniciar', { ...form(ev.target), ...(pr.recarga ? { recarga: pr.recarga } : { plan: pr.plan, meses: pr.meses, cupon: pr.cupon?.codigo || '' }) }); await cargarScript(r.script); d.remove();
      const listoPago = async res => { let est = 'pendiente'; try { if (res?.payloadHttp) est = (await api('izipay/respuesta', { id: r.id, payloadHttp: res.payloadHttp, signature: res.signature })).estado; } catch (e) {}
        for (let i = 0; i < 8 && est === 'pendiente'; i++) { await new Promise(ok => setTimeout(ok, 2500)); est = (await api('izipay/estado?id=' + r.id).catch(() => ({}))).estado || 'pendiente'; }
        if (est === 'aprobado') { YO = await api('yo'); modal(`<div style="text-align:center"><img src="/libretin.svg" alt="" style="width:90px"><h2>¡Pago aprobado! 🎉</h2><p>Tu plan ya está <b>activo</b>. Te enviamos el comprobante a tu correo.</p><button class="btn" data-cerrar>Seguir</button></div>`, () => { location.hash = '#/inicio'; }); }
        else if (est === 'rechazado') toast('❌ El pago no se completó. Puedes intentarlo otra vez.');
        else toast('⏳ Tu pago está en proceso: apenas Izipay lo confirme, tu plan se activará solo.'); };
      try { const ck = new window.Izipay({ config: r.config }); ck.LoadForm({ authorization: r.authorization, keyRSA: r.keyRSA, callbackResponse: listoPago }); }
      catch (er) { throw new Error(er?.message || 'Izipay no pudo abrir el pago'); } }); };
  }
  // 📲 Pago con Yape o Plin: QR, número para copiar, monto exacto, n.° de operación y captura (opcional)
  async function billetera(pr) {
    const W = await api('billeteras'), TB = ['yape', 'plin'].filter(t => W[t].numero || W[t].qr), d = modal(`<h2>📲 Pagar S/ ${pr.total.toFixed(2)}</h2><div class="billeteras">${TB.map((t, i) => `<button type="button" class="bt ${t} ${i ? '' : 'on'}" data-bt="${t}">${t === 'yape' ? '💜 Yape' : '💙 Plin'}</button>`).join('')}</div><div id="btZona"></div>
<form><input type="hidden" name="metodo" value="yape"><label>N.° de operación (sale en tu constancia)</label><input name="operacion" required inputmode="numeric" autocomplete="off" placeholder="Ej: 12345678"><label>Captura de la constancia (opcional, ayuda a confirmar más rápido)</label><input type="file" accept="image/*" name="cap"><button class="btn" style="margin-top:12px;width:100%">✅ Ya pagué, enviar</button></form><p class="small muted" style="text-align:center">Tu plan se activa al momento por 48 horas y lo dejamos confirmado apenas revisemos tu pago.</p>`);
    const ver = t => { const w = W[t]; d.querySelector('[name=metodo]').value = t; d.querySelectorAll('[data-bt]').forEach(b => b.classList.toggle('on', b.dataset.bt === t));
      d.querySelector('#btZona').innerHTML = `<div class="bt-caja ${t}">${w.qr ? `<img src="/api/qr/${t}.img?t=${encodeURIComponent(TOK)}" alt="QR de ${t}">` : ''}<ol><li>Abre tu app <b>${t === 'yape' ? 'Yape' : 'Plin (o la app de tu banco)'}</b> y ${w.qr ? 'escanea el QR o ' : ''}busca el número:</li></ol><div class="num"><b>${esc((w.numero || '').replace(/(\d{3})(\d{3})(\d{3})/, '$1 $2 $3') || 'Pídelo a soporte')}</b>${w.numero ? `<button type="button" class="btn sec sm" data-cnum="${esc(w.numero)}">📋 Copiar</button>` : ''}</div><div class="small">A nombre de: <b>${esc(w.titular)}</b> · Monto exacto: <b>S/ ${pr.total.toFixed(2)}</b></div>${t === 'plin' ? '<p class="small muted" style="margin:6px 0 0">Plin funciona desde BBVA, Interbank, Scotiabank, BanBif y otras apps.</p>' : ''}</div>`; };
    if (!TB.length) { d.querySelector('#btZona').innerHTML = `<p class="bt-caja yape">Escríbenos por WhatsApp (💬 Ayuda) y te pasamos el número para yapear o plinear.</p>`; d.querySelector('[name=metodo]').value = 'yape'; } else ver(TB[0]); d.addEventListener('click', e => { const b = e.target.closest('[data-bt]'); if (b) ver(b.dataset.bt); const c = e.target.closest('[data-cnum]'); if (c) { navigator.clipboard?.writeText(c.dataset.cnum); toast('📋 Número copiado'); } });
    d.querySelector('form').onsubmit = async ev => { ev.preventDefault(); await conBoton(ev.target.querySelector('button'), async () => { const f = form(ev.target), file = ev.target.querySelector('[name=cap]').files[0]; delete f.cap;
      const r = await api('pago', { ...f, comprobante: file ? await achicar(file, 1100) : undefined, ...(pr.recarga ? { recarga: pr.recarga } : { plan: pr.plan, meses: pr.meses, cupon: pr.cupon?.codigo || '' }) }); d.remove();
      modal(`<div style="text-align:center"><img src="/libretin.svg" alt="" style="width:90px"><h2>¡Gracias! 🎉</h2><p>${r.recarga ? `Recibimos tu recarga de S/ ${r.recarga}. Se suma a tu saldo apenas la confirmemos (pocas horas) 👛.` : r.provisional ? 'Tu plan ya está <b>activo</b>. Confirmaremos tu pago en pocas horas y quedará listo por todo el periodo.' : 'Recibimos tu pago. Lo confirmamos en pocas horas y te avisamos.'}</p><button class="btn" data-cerrar>Seguir</button></div>`, () => render()); }); };
  }
  function cuenta() {
    const staff = !['padre', 'alumno'].includes(YO.usuario.rol);
    app.innerHTML = marco(YO.usuario.rol === 'dueno' ? [] : staff ? menuStaff() : menuFamilia(), '#/cuenta');
    $('#main').innerHTML = `<div class="card" style="max-width:520px"><h2>👤 Mi cuenta</h2><p><b>${esc(YO.usuario.nombre)}</b><br><span class="muted">${esc(YO.usuario.email)}</span></p><form><h3>Cambiar contraseña</h3><label>Contraseña actual</label><input type="password" name="actual" required><label>Nueva (mín. 8)</label><input type="password" name="nueva" minlength="8" required><button class="btn" style="margin-top:12px">Cambiar</button></form><hr style="border:0;border-top:1px solid var(--bd);margin:18px 0"><button class="btn rojo" data-salir>🚪 Cerrar sesión</button></div>`;
    $('#main form').onsubmit = async e => { e.preventDefault(); await conBoton(e.target.querySelector('button'), async () => { await api('clave', form(e.target)); e.target.reset(); toast('✅ Contraseña cambiada'); }); };
    $('#main [data-salir]').onclick = async () => { await api('salir', {}).catch(() => {}); guardarTok(null); location.hash = ''; render(); };
  }
  function ayuda() {
    const staff = !['padre', 'alumno'].includes(YO.usuario.rol); app.innerHTML = marco(staff ? menuStaff() : menuFamilia(), '#/ayuda');
    $('#main').innerHTML = `<div class="card" style="max-width:520px"><h2>💬 ¿Necesitas ayuda?</h2><p class="muted">Escríbenos por WhatsApp y te respondemos.</p><a class="btn wa" target="_blank" rel="noopener" href="https://wa.me/${esc(YO.soporte.replace(/\D/g, ''))}?text=${encodeURIComponent('Hola, necesito ayuda con ProfeTok (' + YO.usuario.email + ')')}">🟢 Abrir WhatsApp de soporte</a></div>`;
  }

  // ☁️ respaldo cifrado en la nube (panel del dueño)
  async function nubeCfg() {
    const N = await api('nube').catch(() => null), box = $('#nubecfg'); if (!N || !box) return; const e = N.estado || {};
    box.innerHTML = `<h3>☁️ Copia de seguridad en la nube ${N.listo ? (e.ok ? '<span class="chip bajo">✅ Activa</span>' : '<span class="chip alto">⚠️ Revisar</span>') : '<span class="chip alto">Sin configurar</span>'}</h3>
<p class="small">${e.fecha ? (e.ok ? `✅ Último respaldo: <b>${new Date(e.fecha).toLocaleString('es-PE')}</b> · ${esc(e.nombre)} (${e.kb} KB)` : `⚠️ Último intento falló: ${esc(e.error || '')}`) : 'Todavía no hay respaldos en la nube.'} Se sube solo cada día, <b>cifrado</b> (nadie puede leerlo sin tu clave), y se guardan 30 días.</p>
<details ${N.listo ? '' : 'open'}><summary class="small"><b>Cómo activarlo gratis con Cloudflare R2 (10 GB gratis)</b></summary><ol class="small"><li>En <b>dash.cloudflare.com</b> → <b>R2</b> → «Create bucket» (nombre: <code>profetok-respaldos</code>).</li><li>R2 → <b>Manage R2 API Tokens</b> → «Create API token» con permiso <b>Object Read & Write</b> solo para ese bucket.</li><li>Copia aquí el <b>Access Key ID</b>, el <b>Secret Access Key</b> y el <b>endpoint</b> (https://TU_ID.r2.cloudflarestorage.com).</li><li>Inventa tu <b>clave de respaldo</b> y <b>guárdala en un lugar seguro</b> (papel o tu gestor de claves): sin ella no se puede restaurar.</li></ol><p class="small muted">También sirve Backblaze B2 (endpoint https://s3.REGION.backblazeb2.com) o Amazon S3.</p></details>
<form id="fNube"><div class="grid g2"><div><label>Endpoint</label><input name="endpoint" value="${esc(N.endpoint)}" placeholder="https://xxxx.r2.cloudflarestorage.com"></div><div><label>Bucket</label><input name="bucket" value="${esc(N.bucket)}" placeholder="profetok-respaldos"></div>
<div><label>Access Key ID ${N.tieneClave ? '(guardada)' : ''}</label><input name="clave" type="password" autocomplete="off"></div><div><label>Secret Access Key ${N.tieneSecreto ? '(guardada)' : ''}</label><input name="secreto" type="password" autocomplete="off"></div>
<div><label>Clave de respaldo (mín. 10) ${N.tieneCifrado ? '(guardada)' : ''}</label><input name="cifrado" type="password" autocomplete="new-password"></div><div><label>Región</label><input name="region" value="${esc(N.region)}"></div></div><input type="hidden" name="carpeta" value="${esc(N.carpeta)}">
<div class="fila" style="margin-top:10px"><button class="btn">💾 Guardar</button><button class="btn verde" type="button" data-nprobar>☁️ Respaldar ahora</button><a class="btn sec" href="/api/nube-descargar?t=${encodeURIComponent(TOK)}">⬇️ Descargar respaldo a mi PC</a></div></form>
<p class="small muted">🛟 Para restaurar: <code>node restaurar.js archivo.db.gz.enc "tu clave" aula.db</code> (en la carpeta de ProfeTok).</p>`;
    $('#fNube').onsubmit = async ev => { ev.preventDefault(); await conBoton(ev.target.querySelector('button'), async () => { await api('nube', form(ev.target)); toast('✅ Guardado'); nubeCfg(); }); };
    box.querySelector('[data-nprobar]').onclick = async ev => { await conBoton(ev.target, async () => { await api('nube', form($('#fNube'))); const r = await api('nube', { probar: 1 }); toast(`☁️ ¡Respaldo subido! (${r.estado.kb} KB)`); nubeCfg(); }); };
  }
  // ================= Dueño de la plataforma =================
  async function dueno() {
    const hd = location.hash || ''; app.innerHTML = marco([['#/inicio', '📊 Panel'], ['#/crecer', '🚀 Crecimiento'], ['#/cuenta', '👤 Cuenta']], hd.startsWith('#/crecer') ? '#/crecer' : hd.startsWith('#/cuenta') ? '#/cuenta' : '#/inicio'); if (hd.startsWith('#/cuenta')) return cuenta();
    if (hd.startsWith('#/crecer')) return window.crecerV?.({ api, esc, toast, modal, form, conBoton, $, M: $('#main'), achicar, TOK });
    const M0 = $('#main'), D = await api('dueno'); if (!M0?.isConnected) return; const M = M0, pend = D.pagos.filter(p => p.estado === 'pendiente');
    M.innerHTML = `<h2>📊 Panel de ProfeTok</h2><div class="grid g4" style="margin-bottom:12px"><div class="card kpi"><b>${D.colegios.length}</b><span>Cuentas (docentes y colegios)</span></div><div class="card kpi"><b>${D.colegios.filter(c => c.plan !== 'prueba' && new Date(c.vence) > new Date()).length}</b><span>Pagando</span></div><div class="card kpi"><b>${D.colegios.reduce((a, c) => a + c.alumnos, 0)}</b><span>Alumnos</span></div><div class="card kpi"><b style="color:var(--warn)">${pend.length}</b><span>Pagos por revisar</span></div></div>
${(m => `<div class="card" style="margin-bottom:12px"><h3>📈 Uso (últimos 7 días)</h3><div class="grid g4">
<div class="card kpi"><b>${m.docentesActivos}</b><span>Docentes activos<br><small class="muted">de ${m.docentesTotal} en total</small></span></div>
<div class="card kpi"><b>${m.cuentasNuevas}</b><span>Cuentas nuevas</span></div>
<div class="card kpi"><b>${m.aulasNuevas}</b><span>Aulas nuevas</span></div>
<div class="card kpi"><b>${m.alumnosNuevos}</b><span>Alumnos nuevos</span></div>
<div class="card kpi"><b>${m.asistencias}</b><span>Asistencias marcadas</span></div>
<div class="card kpi"><b>${m.evaluaciones}</b><span>Evaluaciones creadas</span></div>
<div class="card kpi"><b>${m.comunicados}</b><span>Mensajes a familias</span></div>
<div class="card kpi"><b>${m.consultasIA}</b><span>Consultas al asistente</span></div>
</div><p class="small muted" style="margin:10px 0 0">⚡ Gemini propio conectado por <b>${m.geminiConectados}</b> docente(s). «Activos» = entraron en los últimos 7 días. No cuenta la cuenta demo.</p></div>`)(D.metricas || { docentesActivos: 0, docentesTotal: 0, cuentasNuevas: 0, aulasNuevas: 0, alumnosNuevos: 0, asistencias: 0, evaluaciones: 0, comunicados: 0, consultasIA: 0, geminiConectados: 0 })}
${(O => `<div class="card" style="margin-bottom:12px"><div class="fila entre"><h3>💬 Opiniones de docentes ${D.opinionesNuevas ? `<span class="chip alto">${D.opinionesNuevas} nueva${D.opinionesNuevas === 1 ? '' : 's'}</span>` : ''}</h3>${D.opinionesNuevas ? '<button class="btn sec sm" data-opvistas>✓ Marcar leídas</button>' : ''}</div>${O.length ? `<div class="lista" style="margin-top:6px">${O.map(o => `<div style="display:block;${o.visto ? '' : 'background:#eff6ff;'}border-radius:10px;padding:8px 10px"><div class="fila entre"><b>${esc(o.nombre || 'Docente')} ${o.puntaje ? '<span style="color:#f59e0b">' + '⭐'.repeat(o.puntaje) + '</span>' : ''}</b><small class="muted">${esc((o.creado || '').slice(0, 16).replace('T', ' '))}</small></div><div style="white-space:pre-wrap;margin-top:3px">${esc(o.texto || '')}</div><small class="muted">${esc(o.colegio || '')}${o.rol ? ' · ' + esc(o.rol) : ''}${o.pantalla ? ' · 📍' + esc(o.pantalla) : ''}</small></div>`).join('')}</div>` : '<p class="muted" style="margin-top:6px">Aún no hay opiniones. Aparecerán aquí cuando los docentes toquen el botón 💬 «Opinión» dentro de la app.</p>'}</div>`)(D.opiniones || [])}
<div class="card" style="margin-bottom:12px"><h3>💸 Pagos</h3>${D.pagos.length ? `<div class="scroll"><table class="tabla"><tr><th>Fecha</th><th>Cuenta</th><th>Plan</th><th>Monto</th><th>Operación</th><th></th></tr>${D.pagos.map(p => `<tr><td>${esc(p.creado.slice(0, 16))}</td><td>${esc(p.colegio)}</td><td>${esc(p.plan)}</td><td>S/ ${p.monto}</td><td>${esc(p.metodo)} ${esc(p.operacion)}${p.comprobante ? ` <a href="/api/comprobante/${p.id}?t=${encodeURIComponent(TOK)}" target="_blank">🧾 ver captura</a>` : ''}${p.provisional && p.estado === 'pendiente' ? ' <span class="chip">acceso provisional 48 h</span>' : ''}</td><td>${p.estado === 'pendiente' ? `<button class="btn verde sm" data-ap="${p.id}">✅ Aprobar</button> <button class="btn rojo sm" data-re="${p.id}">✕</button>` : esc(p.estado)}</td></tr>`).join('')}</table></div>` : '<p class="muted">Aún no hay pagos.</p>'}</div>
${(S => `<div class="card" style="margin-bottom:12px"><h3>🛡️ Seguridad</h3><p class="small muted">Intentos de entrar con contraseña equivocada. Unos pocos son normales (gente que se olvida su clave). Muchos desde la misma IP o contra la misma cuenta = alguien probando contraseñas: el sistema lo bloquea solo.</p><div class="grid g2"><div class="card kpi"><b style="color:${S.dia > 30 ? '#dc2626' : '#16a34a'}">${S.dia}</b><span>Fallidos en 24 h</span></div><div class="card kpi"><b>${S.semana}</b><span>Fallidos en 7 días</span></div></div>${S.semana ? `<p class="small" style="margin-top:10px"><b>IPs con más fallos:</b> ${S.ips.map(([i, n]) => esc(i) + ' (' + n + ')').join(' · ')}<br><b>Cuentas más atacadas:</b> ${S.cuentas.map(([c, n]) => esc(c) + ' (' + n + ')').join(' · ')}</p>` : '<p class="small" style="margin-top:10px">✅ Sin intentos fallidos esta semana.</p>'}</div>`)(D.seguridad || { dia: 0, semana: 0, ips: [], cuentas: [] })}<div class="card" style="margin-bottom:12px;background:linear-gradient(135deg,#dbeafe,#fef9c3)"><h3>🎓 Cuenta demo para seminarios</h3><p class="small muted">I.E. Cepriano · 6.° A de primaria · Prof. Emanuel Fernández · 40 alumnos y 40 mamás con un bimestre de actividad. Todo es inventado y no envía correos ni avisos a nadie. Reiníciala antes de cada seminario: quedará con fechas de esta semana y contraseñas nuevas.</p><div class="fila"><button class="btn" data-demo>${D.demo ? '🔄 Reiniciar demo' : '✨ Crear demo'}</button>${D.demo ? '<button class="btn sec" data-demob>🗑 Borrar demo</button>' : ''}</div><div id="demoR"></div></div>
<div class="card" style="margin-bottom:12px"><h3>🏫 Cuentas</h3><div class="scroll"><table class="tabla"><tr><th>Nombre</th><th>Correo</th><th>Plan</th><th>Vence</th><th>Docentes</th><th>Alumnos</th><th></th></tr>${D.colegios.map(c => `<tr><td>${esc(c.nombre)}</td><td>${esc(c.email || '')}</td><td>${esc(c.plan)}</td><td>${c.vence ? new Date(c.vence).toLocaleDateString('es-PE') : '–'}</td><td>${c.docentes}</td><td>${c.alumnos}</td><td class="fila" style="flex-wrap:nowrap"><button class="btn sec sm" data-ext="${c.id}">+30 días</button>${c.email ? `<button class="btn sec sm" data-clave="${esc(c.email)}" title="Enlace para nueva contraseña">🔑</button>` : ''}</td></tr>`).join('')}</table></div></div>
<div class="grid g2"><form class="card" data-f="planes"><h3>💲 Precios (cobro por alumno)</h3><label>Docente: base mensual (S/)</label><input name="docente" type="number" step="0.5" value="${D.planes.docente.precio}"><label>Docente: alumnos incluidos</label><input name="incluidos" type="number" value="${D.planes.docente.incluidos ?? 25}"><label>Docente: por alumno adicional (S/)</label><input name="porAlumnoDoc" type="number" step="0.1" value="${D.planes.docente.porAlumno ?? 1.5}"><label>Colegio: por alumno (S/)</label><input name="porAlumno" type="number" step="0.1" value="${D.planes.colegio.porAlumno ?? 1.5}"><label>Instituto: por alumno (S/)</label><input name="porAlumnoInst" type="number" step="0.1" value="${D.planes.colegio.porAlumnoInst ?? 1.6}"><label>Colegio/Instituto: mínimo mensual (S/)</label><input name="min" type="number" value="${D.planes.colegio.min ?? 50}"><button class="btn" style="margin-top:10px">Guardar</button></form>
<div class="card" id="mailcfg" style="grid-column:1/-1"><p class="muted">Cargando correos…</p></div>
<div class="card" id="nubecfg" style="grid-column:1/-1"><p class="muted">Cargando respaldo…</p></div>
<form class="card" data-f="soporte"><h3>💬 WhatsApp de soporte</h3><label>Número (con código, ej. 51987654321)</label><input name="whatsapp" value="${esc(D.soporte)}"><p class="small muted">Se usa en el botón de ayuda. Tus números de Yape y Plin y sus QR se configuran en 🚀 Crecimiento → 💳 Pagos.</p><button class="btn" style="margin-top:10px">Guardar</button></form>
<form class="card" data-f="google"><h3>🔐 Entrar con Google ${D.google ? '<span class="chip bajo">✅ Activo</span>' : '<span class="chip">Opcional</span>'}</h3><p class="small muted">Deja que los docentes entren y se registren con un clic usando su cuenta de Google. Es <b>gratis</b>. Pasos: entra a <b>console.cloud.google.com</b> con tu cuenta → crea un proyecto → «APIs y servicios» → «Credenciales» → «Crear credenciales» → «ID de cliente de OAuth» → tipo <b>Aplicación web</b>. En «Orígenes de JavaScript autorizados» pon la dirección de ProfeTok (ej. <code>https://libretin.pe</code>). Copia el <b>ID de cliente</b> (termina en <code>.apps.googleusercontent.com</code>) y pégalo aquí. No es secreto.</p>
<label>ID de cliente de Google</label><input name="googleId" value="${esc(D.google)}" placeholder="123456789-abc.apps.googleusercontent.com" ${D.googleFijo ? 'disabled' : ''}>${D.googleFijo ? '<p class="small muted">Está fijado por variable de entorno (AULA_GOOGLE_ID).</p>' : '<p class="small muted">Déjalo vacío para desactivar el botón de Google.</p>'}<button class="btn" style="margin-top:10px" ${D.googleFijo ? 'disabled' : ''}>Guardar</button></form></div>`;
    M.addEventListener('click', async e => { const dm = e.target.closest('[data-demo],[data-demob]'); if (!dm) return; if (dm.dataset.demob !== undefined) { if (!confirm('¿Borrar la cuenta demo?')) return; await api('demo', { borrar: 1 }); toast('🗑 Demo borrada'); return dueno(); }
      await conBoton(dm, async () => { dm.textContent = '⏳ Armando el bimestre…'; const r = await api('demo', {}); $('#demoR').innerHTML = `<div class="card" style="margin-top:10px;background:#fff"><b>✅ Lista: ${esc(r.colegio)}</b> (${r.alumnos} alumnos, ${r.dias} días de clase)<p style="margin:8px 0 4px">👨‍🏫 <b>Profesor:</b> ${esc(r.docente.email)} · contraseña <code>${esc(r.docente.clave)}</code></p><p style="margin:4px 0">👩 <b>Mamá de ejemplo</b> (${esc(r.mama.nombre)}, mamá de ${esc(r.mama.hijo)}): ${esc(r.mama.email)} · contraseña <code>${esc(r.mama.clave)}</code></p><p class="small muted" style="margin:6px 0 0">Anótalas: se muestran solo ahora. Las 40 mamás comparten esa misma contraseña. Al reiniciar se cambian.</p></div>`; dm.textContent = '🔄 Reiniciar demo'; }); });
    M.onclick = async e => { if (e.target.closest('[data-opvistas]')) { await api('dueno', { accion: 'opiniones-vistas' }); toast('✓ Opiniones marcadas como leídas'); return dueno(); }
      const kc = e.target.closest('[data-clave]'); if (kc) { try { const r = await api('clave-enlace', { email: kc.dataset.clave }); modalClave(r, { email: kc.dataset.clave }); } catch (er) { toast('⚠️ ' + er.message); } return; }
      const a = e.target.closest('[data-ap]'), r = e.target.closest('[data-re]'), x = e.target.closest('[data-ext]'); if (a) { await api('dueno', { accion: 'aprobar', id: +a.dataset.ap }); toast('✅ Plan activado'); dueno(); } if (r) { await api('dueno', { accion: 'rechazar', id: +r.dataset.re }); dueno(); } if (x) { await api('dueno', { accion: 'extender', id: +x.dataset.ext, dias: 30 }); toast('✅ +30 días'); dueno(); } };
    M.querySelectorAll('form[data-f]').forEach(f => f.onsubmit = async e => { e.preventDefault(); await api('dueno', { accion: f.dataset.f, ...form(f) }); toast('✅ Guardado'); dueno(); });
    nubeCfg();
    const C = await api('correo-config'), box = $('#mailcfg'); if (!box) return;
    const falta = []; if (!C.remitente) falta.push('el correo remitente verificado'); if (!C.tieneClave && C.proveedor !== 'smtp') falta.push('la API key de Brevo'); if (!C.urlPublica) falta.push('la dirección pública (URL)');
    box.innerHTML = `<h3>📧 Correos y email marketing ${C.listo && C.urlPublica ? '<span class="chip bajo">✅ Activo</span>' : '<span class="chip alto">Sin configurar</span>'}</h3>${falta.length ? `<div class="card" style="background:#fffbeb;border:1px solid #fde68a;margin-bottom:10px"><b>⚠️ Los correos todavía no se envían.</b> Falta: ${falta.join(', ')}. Sin esto, la recuperación de contraseña y los avisos a familias <b>no salen</b>. Complétalo abajo y guarda.</div>` : ''}<div class="grid g2"><form id="mcfg"><p class="small muted">Recomendado: <b>Brevo</b> (gratis 300 correos al día). Crea tu cuenta en brevo.com → verifica tu remitente → SMTP y API → crea una «API key» y pégala aquí. Se guarda solo en tu servidor.</p>
<label>Proveedor</label><select name="proveedor"><option value="brevo">Brevo (API)</option><option value="smtp" ${C.proveedor === 'smtp' ? 'selected' : ''}>SMTP (Gmail o correo de tu dominio, puerto 465)</option></select>
<label>Correo remitente (verificado)</label><input name="remitente" value="${esc(C.remitente)}" placeholder="hola@libretin.pe"><label>Nombre del remitente</label><input name="nombre" value="${esc(C.nombre)}">
<label>API key de Brevo ${C.tieneClave ? '(ya guardada: déjala vacía para no cambiarla)' : ''}</label><input name="apiKey" type="password" autocomplete="off">
<details><summary class="small">Datos SMTP (solo si no usas Brevo)</summary><label>Servidor</label><input name="host" value="${esc(C.host)}" placeholder="smtp.gmail.com"><label>Puerto</label><input name="port" value="${C.port}"><label>Usuario</label><input name="user" value="${esc(C.user)}"><label>Contraseña (de aplicación)</label><input name="pass" type="password" autocomplete="off"></details>
<label>Dirección pública de ProfeTok (para los enlaces de recuperación) <b style="color:#b45309">· obligatorio</b></label><input name="urlPublica" value="${esc(C.urlPublica || location.origin)}" placeholder="https://profetok.yupitok.com"><p class="small muted" style="margin:2px 0 0">Sin esto, el enlace de "¿Olvidaste tu contraseña?" no se envía aunque el correo esté bien.</p>
<div class="fila" style="margin-top:10px"><button class="btn">💾 Guardar</button><button class="btn sec" type="button" data-probar>📨 Guardar y enviarme una prueba</button></div></form>
<form id="mcamp"><h3>📣 Campaña a docentes</h3><label>¿A quiénes?</label><select name="segmento"><option value="todos">Todos los docentes y directores</option><option value="prueba">En prueba gratis (para que se suscriban)</option><option value="vencidos">Con membresía vencida (para que renueven)</option><option value="pagando">Clientes activos</option></select><label>Asunto</label><input name="asunto" placeholder="🎁 Tu prueba de ProfeTok termina pronto" required><label>Mensaje</label><textarea name="cuerpo" rows="6" placeholder="Hola {nombre}, ..." required></textarea><label>Enlace del botón</label><input name="url" value="${esc(C.urlPublica ? C.urlPublica + '/#/plan' : '')}"><label>Texto del botón</label><input name="boton" value="Ver planes"><button class="btn" style="margin-top:10px">🚀 Enviar campaña</button>
${C.campanas.length ? `<div class="lista" style="margin-top:10px">${C.campanas.map(c => `<div><small>${esc(c.creado.slice(0, 16))} · <b>${esc(c.asunto)}</b> · ${c.enviados}/${c.total}${c.fallidos ? ' · ⚠️' + c.fallidos : ''}</small></div>`).join('')}</div>` : ''}</form></div>`;
    const guardar = async prueba => { await api('correo-config', { ...form($('#mcfg')), prueba }); toast(prueba ? '📨 Enviado: revisa tu correo (y la carpeta de spam)' : '✅ Guardado'); dueno(); };
    $('#mcfg').onsubmit = e => { e.preventDefault(); guardar(false).catch(er => toast('⚠️ ' + er.message)); };
    box.querySelector('[data-probar]').onclick = () => guardar(true).catch(er => toast('⚠️ ' + er.message));
    $('#mcamp').onsubmit = async e => { e.preventDefault(); if (!confirm('¿Enviar esta campaña?')) return; try { const r = await api('campana', form(e.target)); toast(`🚀 Enviando a ${r.total} docente(s)`); dueno(); } catch (er) { toast('⚠️ ' + er.message); } };
  }

  render();
})();
