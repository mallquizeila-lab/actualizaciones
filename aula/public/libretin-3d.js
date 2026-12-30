/* 🤖 Libretín animado — mascota oficial de ProfeTok (SVG + CSS, liviano, se ve 3D).
   Conserva su identidad: cuaderno azul con espiral, ojos grandes, lentes redondos, mejillas rosadas,
   lápiz amarillo arriba y estrella dorada. Saluda, parpadea, celebra, señala. Respeta "movimiento reducido".
   window.LIBRETIN.svg(opts) -> string SVG ; window.LIBRETIN.asistente(mensaje, opts) -> burbuja flotante. */
(function () {
  'use strict';
  var LIB_BUILD = '9.209.0'; // ← versión visible en el chat para confirmar que cargó lo nuevo
  function estilos() {
    if (document.getElementById('lib-css')) return;
    document.head.appendChild(document.createElement('style')).id = 'lib-css';
    document.getElementById('lib-css').textContent = `
.lib-wrap{display:inline-block;line-height:0}
.lib-svg{overflow:visible}
.lib-flota{animation:libFlota 3.2s ease-in-out infinite}
@keyframes libFlota{0%,100%{transform:translateY(0)}50%{transform:translateY(-7px)}}
.lib-ojo{transform-box:fill-box;transform-origin:center;animation:libBlink 4.5s infinite}
@keyframes libBlink{0%,92%,100%{transform:scaleY(1)}95%{transform:scaleY(.1)}}
.lib-brazoR{transform-box:fill-box;transform-origin:85% 10%}
.lib-saluda .lib-brazoR{animation:libSaluda 1s ease-in-out 3}
@keyframes libSaluda{0%,100%{transform:rotate(0)}25%{transform:rotate(22deg)}75%{transform:rotate(-18deg)}}
.lib-salta{animation:libSalta .6s ease 2}
@keyframes libSalta{0%,100%{transform:translateY(0)}40%{transform:translateY(-26px)}60%{transform:translateY(-18px)}}
.lib-estrella{transform-box:fill-box;transform-origin:center;animation:libGira 6s linear infinite}
@keyframes libGira{to{transform:rotate(360deg)}}
/* asistente flotante */
.lib-asis{position:fixed;z-index:4600;right:18px;bottom:18px;display:flex;align-items:flex-end;gap:10px;max-width:92vw;font-family:ui-sans-serif,system-ui,Arial}
.lib-asis.izq{right:auto;left:18px;flex-direction:row-reverse}
.lib-globo{background:#fff;border:2px solid #e0f2fe;border-radius:16px;padding:12px 14px;box-shadow:0 12px 30px -10px rgba(2,132,199,.4);max-width:260px;font-size:14px;color:#0f172a;position:relative;animation:libPop .35s ease}
@keyframes libPop{from{opacity:0;transform:translateY(8px) scale(.96)}to{opacity:1;transform:none}}
.lib-globo b{color:#0284c7}
.lib-cerrar{position:absolute;top:-8px;right:-8px;width:22px;height:22px;border:none;border-radius:50%;background:#0284c7;color:#fff;cursor:pointer;font-size:12px;line-height:1}
@media(prefers-reduced-motion:reduce){.lib-flota,.lib-ojo,.lib-saluda .lib-brazoR,.lib-salta,.lib-estrella,.lib-globo{animation:none!important}}
`;
  }

  /* ───────── VOZ (lo más natural posible con el navegador) ───────── */
  let _voces = [], _vozSel = null;
  function cargarVoces() { try { _voces = speechSynthesis.getVoices() || []; _vozSel = null; } catch (e) {} }
  try { cargarVoces(); if (window.speechSynthesis) speechSynthesis.addEventListener('voiceschanged', cargarVoces); } catch (e) {}
  function elegirVoz() {
    if (_vozSel) return _vozSel;
    let vs = _voces.length ? _voces : [];
    if (!vs.length) { try { vs = speechSynthesis.getVoices() || []; } catch (e) { vs = []; } }
    let best = null, bs = -1;
    vs.forEach(v => {
      const l = (v.lang || '').toLowerCase().replace('_', '-'), n = (v.name || '').toLowerCase();
      if (!/^es(-|$)/.test(l)) return;               // solo español
      let s = 0;
      if (/natural|neural/.test(n)) s += 130;         // voces nuevas, casi humanas
      if (/online/.test(n)) s += 60;                  // "... Online (Natural)" = las mejores
      if (v.localService === false) s += 50;          // voces online suelen ser mejores
      if (/google/.test(n)) s += 45;                  // en Android, las de Google suenan muy bien
      // voces femeninas cálidas (mejor para un asistente)
      if (/m[oó]nica|paulina|helena|sabina|dalia|camila|elvira|laura|luciana|mariana|ximena|catalina|sof[ií]a/.test(n)) s += 22;
      if (/es-pe/.test(l)) s += 25; else if (/es-(419|mx|us|co|cl|ar)/.test(l)) s += 16; else if (/es-es/.test(l)) s += 8; else s += 4;
      if (/espeak|compact|pico|robot|desktop/.test(n)) s -= 80; // voces viejas y robóticas: evitar
      if (s > bs) { bs = s; best = v; }
    });
    _vozSel = best; return best;
  }
  // limpia el texto para que NO lea emojis, asteriscos ni símbolos (eso delata a la IA)
  function limpiarVoz(t) {
    return String(t)
      .replace(/\[(.*?)\]\(.*?\)/g, '$1')
      .replace(/[*#_`>~|]/g, ' ')
      .replace(/[\u{1F000}-\u{1FAFF}]/gu, '')
      .replace(/[\u{2600}-\u{27BF}]/gu, '')
      .replace(/[\u{2190}-\u{21FF}\u{2300}-\u{23FF}\u{2B00}-\u{2BFF}]/gu, '')
      .replace(/[️‍⃣]/gu, '')
      .replace(/\s{2,}/g, ' ').trim();
  }
  // Voz del NAVEGADOR (respaldo): suena algo robótica pero siempre está.
  function decirNavegador(txt, fin) {
    const ms = Math.min(22000, Math.max(1800, (txt.length / 13) * 1000 + 1500));
    let tmr = null;
    try {
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(txt);
      const v = elegirVoz();
      u.lang = (v && v.lang) || 'es-PE';
      u.rate = 0.94; u.pitch = 1.04; u.volume = 1;
      if (v) u.voice = v;
      u.onend = () => { if (tmr) clearTimeout(tmr); fin(); };
      u.onerror = () => { if (tmr) clearTimeout(tmr); fin(); };
      tmr = setTimeout(fin, ms);
      speechSynthesis.speak(u);
    } catch (e) { if (tmr) clearTimeout(tmr); fin(); }
  }
  // Voz NATURAL del servidor (es-PE neuronal). Devuelve el audio (dataURL) o null si no está disponible.
  let _vozServ = null; // null=desconocido, false=no disponible (deja de intentar)
  async function vozServidor(txt) {
    if (_vozServ === false) return null;
    let tok = ''; try { tok = localStorage.getItem('libretin') || ''; } catch (e) {}
    if (!tok) return null;
    try {
      const r = await fetch('/api/tic/voz', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + tok }, body: JSON.stringify({ texto: txt }) });
      if (!r.ok) { const j = await r.json().catch(() => ({})); if (/no est[aá] activ/i.test(j.error || '')) _vozServ = false; return null; }
      const j = await r.json().catch(() => ({}));
      if (!j.audio) return null;
      _vozServ = true; return j.audio;
    } catch (e) { return null; }
  }
  let _audioAct = null;
  function decir(t, cb) {
    let done = false; const fin = () => { if (done) return; done = true; cb && cb(); };
    let txt = ''; try { txt = limpiarVoz(t); } catch (e) {}
    if (!txt) { fin(); return; }
    if (_vozServ === false) { decirNavegador(txt, fin); return; }
    let usado = false;
    const alNavegador = () => { if (usado) return; usado = true; decirNavegador(txt, fin); };
    const tmo = setTimeout(alNavegador, 4500); // si el servidor tarda mucho, no hacemos esperar: voz del navegador
    vozServidor(txt).then(audio => {
      if (usado) return;
      clearTimeout(tmo);
      if (!audio) { alNavegador(); return; }
      usado = true;
      try {
        try { speechSynthesis.cancel(); } catch (e) {}
        if (_audioAct) { try { _audioAct.pause(); } catch (e) {} }
        const a = new Audio(audio); _audioAct = a;
        a.onended = fin; a.onerror = () => decirNavegador(txt, fin);
        a.play().catch(() => decirNavegador(txt, fin));
      } catch (e) { decirNavegador(txt, fin); }
    }).catch(() => { clearTimeout(tmo); alNavegador(); });
  }
  // Android solo deja sonar la voz si se "desbloquea" dentro del toque del usuario.
  // Llamar a esto en el onclick (síncrono) hace que luego la voz funcione aunque hable tras una espera.
  let _vozLista = false;
  function desbloquearVoz() {
    try { speechSynthesis.resume(); } catch (e) {}
    if (_vozLista) return;
    try { const u = new SpeechSynthesisUtterance(' '); u.volume = 0; u.rate = 2; speechSynthesis.speak(u); _vozLista = true; } catch (e) {}
  }

  /* ───────── PERMISO DEL MICRÓFONO (tarjeta amable, sin tecnicismos) ───────── */
  function micSoportado() { return !!(window.SpeechRecognition || window.webkitSpeechRecognition); }
  function tipoError(err) {
    const n = (err && err.name) || '';
    if (n === 'NotFoundError' || n === 'DevicesNotFoundError' || n === 'OverconstrainedError') return 'sinmic';
    if (n === 'NotReadableError' || n === 'TrackStartError' || n === 'AbortError') return 'ocupado';
    return 'denegado';
  }
  function estadoMic() {
    return new Promise(res => {
      try {
        if (navigator.permissions && navigator.permissions.query) {
          navigator.permissions.query({ name: 'microphone' }).then(p => res(p.state || 'unknown')).catch(() => res('unknown'));
        } else res('unknown');
      } catch (e) { res('unknown'); }
    });
  }
  function micCardCss() {
    if (document.getElementById('lp-css')) return;
    document.head.appendChild(document.createElement('style')).id = 'lp-css';
    document.getElementById('lp-css').textContent = `
.lp-ov{position:fixed;inset:0;z-index:4850;background:rgba(15,23,42,.6);display:grid;place-items:center;padding:16px;font-family:ui-sans-serif,system-ui,Arial}
.lp-card{background:#fff;width:min(94vw,382px);border-radius:24px;padding:22px 22px 18px;text-align:center;box-shadow:0 24px 70px -20px rgba(0,0,0,.55);animation:lpPop .3s ease}
@keyframes lpPop{from{opacity:0;transform:translateY(10px) scale(.96)}to{opacity:1;transform:none}}
.lp-card h3{margin:6px 0 6px;color:#0284c7;font-size:20px}
.lp-card p{margin:0 0 16px;color:#334155;font-size:15px;line-height:1.5}
.lp-steps{text-align:left;background:#f0f9ff;border:1px solid #e0f2fe;border-radius:14px;padding:12px 14px;margin:0 0 16px;font-size:14px;color:#0369a1;line-height:1.7}
.lp-si{display:block;width:100%;border:none;border-radius:15px;padding:15px;font-size:16px;font-weight:800;background:linear-gradient(135deg,#22c55e,#16a34a);color:#fff;cursor:pointer;box-shadow:0 10px 22px -8px rgba(22,163,74,.6)}
.lp-si:disabled{opacity:.7;cursor:default}
.lp-no{display:block;width:100%;margin-top:10px;border:none;background:none;color:#64748b;font-size:14px;cursor:pointer;padding:6px}
@media(prefers-reduced-motion:reduce){.lp-card{animation:none}}
`;
  }
  // modo: 'pedir' (primera vez) | 'denegado' (está bloqueado). onOk()=seguir y escuchar; onNo(r)=no ahora
  function tarjetaMic(modo, onOk, onNo) {
    estilos(); micCardCss();
    const ov = document.createElement('div'); ov.className = 'lp-ov';
    const card = document.createElement('div'); card.className = 'lp-card';
    const m = mascota({ size: 92, flota: true }); card.appendChild(m);
    const cerrar = () => { if (ov.isConnected) ov.remove(); };
    const no = r => { cerrar(); onNo && onNo(r || 'no'); };
    const botonReintentar = () => { const rb = document.createElement('button'); rb.className = 'lp-si'; rb.textContent = '🔄 Reintentar'; rb.onclick = () => { cerrar(); pedirPermisoMic(onOk, onNo); }; return rb; };
    if (modo === 'sinmic') {
      card.insertAdjacentHTML('beforeend',
        `<h3>No encuentro micrófono 🎤</h3>
<p>Parece que esta <b>computadora no tiene micrófono</b> conectado, profe. 👉 En tu <b>celular</b> funciona al toque, o conéctale unos audífonos con micro a la PC. Mientras tanto, puedes escribirme. 🙂</p>`);
      card.appendChild(botonReintentar());
    } else if (modo === 'ocupado') {
      card.insertAdjacentHTML('beforeend',
        `<h3>El micrófono está ocupado 🎤</h3>
<p>Otra app lo está usando (Zoom, Meet, WhatsApp…), profe. Ciérrala y toca <b>Reintentar</b>.</p>`);
      card.appendChild(botonReintentar());
    } else if (modo === 'denegado') {
      card.insertAdjacentHTML('beforeend',
        `<h3>Activa el micrófono 🎤</h3>
<p>Tu navegador tiene el micrófono bloqueado, profe. Actívalo en 4 pasitos:</p>
<div class="lp-steps">1️⃣ Arriba, a la <b>izquierda de la dirección web</b>, toca el iconito: en la PC es ⚙️ (unos controles) y en el celular es 🔒 (un candado)<br>2️⃣ Busca <b>Micrófono</b><br>3️⃣ Cámbialo a <b>Permitir</b><br>4️⃣ Vuelve aquí y toca <b>Reintentar</b></div>`);
      card.appendChild(botonReintentar());
    } else {
      card.insertAdjacentHTML('beforeend',
        `<h3>¿Hablamos? 🎤</h3>
<p>Para escucharte y responderte con voz, Libretín necesita tu permiso para usar el micrófono. Toca el botón verde y, si tu navegador pregunta, elige <b>Permitir</b>.</p>`);
      const si = document.createElement('button'); si.className = 'lp-si'; si.textContent = '✅ Sí, activar micrófono';
      si.onclick = () => {
        const md = navigator.mediaDevices;
        if (md && md.getUserMedia) {
          si.disabled = true; si.textContent = 'Activando…';
          md.getUserMedia({ audio: true }).then(str => {
            try { str.getTracks().forEach(t => t.stop()); } catch (e) {}
            try { localStorage.setItem('lib_mic', '1'); } catch (e) {}
            cerrar(); onOk && onOk();
          }).catch(err => { cerrar(); tarjetaMic(tipoError(err), onOk, onNo); });
        } else { cerrar(); onOk && onOk(); }
      };
      card.appendChild(si);
    }
    const nb = document.createElement('button'); nb.className = 'lp-no'; nb.textContent = 'Mejor escribo ✍️'; nb.onclick = () => no('cancel');
    card.appendChild(nb);
    ov.appendChild(card); document.body.appendChild(ov);
    setTimeout(() => { try { m.saludar(); } catch (e) {} }, 200);
    return ov;
  }
  // Asegura el permiso antes de escuchar. Si ya está dado, arranca directo (nunca más molesta).
  function pedirPermisoMic(onOk, onNo) {
    if (!micSoportado()) { onNo && onNo('nosupport'); return; }
    // Pedimos el micrófono con getUserMedia: en Android/Chrome es la forma más confiable de que
    // aparezca el cuadro nativo "¿Permitir?". NO usamos permissions.query (en algunos Android miente).
    // Si lo concede, soltamos el micro y seguimos. Si falla, mostramos la ayuda correcta según el error.
    const md = navigator.mediaDevices;
    if (md && md.getUserMedia) {
      md.getUserMedia({ audio: true }).then(str => {
        try { str.getTracks().forEach(t => t.stop()); } catch (e) {}
        onOk && onOk();
      }).catch(err => { onNo && onNo(tipoError(err), (err && err.name) || 'error'); });
    } else { onNo && onNo('nogum', 'sin-getUserMedia'); }
  }

  // El personaje en SVG (identidad: cuaderno azul, espiral, lentes, mejillas, lápiz, estrella)
  function svg(opts) {
    opts = opts || {}; const s = opts.size || 150;
    return `<svg class="lib-svg" width="${s}" height="${s}" viewBox="0 0 200 200" fill="none" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Libretín, la mascota de ProfeTok">
<defs>
<linearGradient id="libCuerpo" x1="40" y1="30" x2="170" y2="180" gradientUnits="userSpaceOnUse"><stop stop-color="#38bdf8"/><stop offset="1" stop-color="#2563eb"/></linearGradient>
<linearGradient id="libLapiz" x1="120" y1="5" x2="175" y2="55" gradientUnits="userSpaceOnUse"><stop stop-color="#fde047"/><stop offset="1" stop-color="#f59e0b"/></linearGradient>
<radialGradient id="libMej" cx="0.5" cy="0.5" r="0.5"><stop stop-color="#fb7185"/><stop offset="1" stop-color="#fb7185" stop-opacity="0"/></radialGradient>
</defs>
<ellipse cx="100" cy="186" rx="52" ry="9" fill="#0f172a" opacity="0.12"/>
<!-- lápiz amarillo arriba -->
<g transform="rotate(38 150 30)"><rect x="140" y="4" width="18" height="60" rx="4" fill="url(#libLapiz)"/><polygon points="140,64 158,64 149,78" fill="#fcd34d"/><polygon points="144,72 154,72 149,78" fill="#1f2937"/><rect x="140" y="4" width="18" height="10" rx="4" fill="#f472b6"/></g>
<!-- piernas -->
<g class="lib-piernas"><rect x="78" y="150" width="12" height="26" rx="6" fill="#1d4ed8"/><rect x="110" y="150" width="12" height="26" rx="6" fill="#1d4ed8"/><ellipse cx="80" cy="178" rx="15" ry="9" fill="#facc15"/><ellipse cx="120" cy="178" rx="15" ry="9" fill="#facc15"/></g>
<!-- brazo izquierdo (sostiene estrella) -->
<g class="lib-brazoL"><rect x="26" y="96" width="30" height="12" rx="6" fill="#2563eb" transform="rotate(20 40 100)"/><g class="lib-estrella"><path d="M30 118 l5 10 11 1 -8 8 2 11 -10 -5 -10 5 2 -11 -8 -8 11 -1z" fill="#fbbf24" stroke="#f59e0b" stroke-width="1.5"/></g></g>
<!-- cuerpo (cuaderno) -->
<rect x="46" y="40" width="108" height="118" rx="20" fill="url(#libCuerpo)" stroke="#1e40af" stroke-width="2"/>
<rect x="60" y="40" width="94" height="118" rx="16" fill="#fff" opacity="0.08"/>
<!-- espiral -->
<g fill="#e5e7eb" stroke="#94a3b8" stroke-width="1">${[0, 1, 2, 3, 4, 5].map(i => `<ellipse cx="46" cy="${56 + i * 18}" rx="7" ry="5"/>`).join('')}</g>
<!-- brazo derecho (saluda) -->
<g class="lib-brazoR"><rect x="150" y="96" width="30" height="12" rx="6" fill="#2563eb" transform="rotate(-25 165 100)"/><circle cx="182" cy="86" r="9" fill="#fff"/></g>
<!-- cara -->
<g class="lib-cara">
<!-- lentes redondos -->
<circle cx="84" cy="92" r="20" fill="#fff"/><circle cx="120" cy="92" r="20" fill="#fff"/>
<circle cx="84" cy="92" r="20" fill="none" stroke="#1e3a8a" stroke-width="3"/><circle cx="120" cy="92" r="20" fill="none" stroke="#1e3a8a" stroke-width="3"/>
<line x1="104" y1="92" x2="100" y2="92" stroke="#1e3a8a" stroke-width="3"/>
<g class="lib-ojo"><circle cx="86" cy="94" r="9" fill="#1f2937"/><circle cx="89" cy="90" r="3" fill="#fff"/></g>
<g class="lib-ojo"><circle cx="118" cy="94" r="9" fill="#1f2937"/><circle cx="121" cy="90" r="3" fill="#fff"/></g>
<ellipse cx="68" cy="112" rx="11" ry="8" fill="url(#libMej)"/><ellipse cx="136" cy="112" rx="11" ry="8" fill="url(#libMej)"/>
<path d="M86 120 q14 14 28 0" stroke="#1e3a8a" stroke-width="4" stroke-linecap="round" fill="none"/>
</g>
<!-- letras AD en la estrella decorativa inferior -->
<text x="100" y="150" text-anchor="middle" font-family="Arial" font-weight="800" font-size="16" fill="#fff" opacity="0.9">ProfeTok</text>
</svg>`;
  }

  function mascota(opts) {
    estilos(); opts = opts || {};
    const w = document.createElement('div'); w.className = 'lib-wrap' + (opts.flota !== false ? ' lib-flota' : '');
    w.innerHTML = svg(opts);
    w.saludar = () => { w.classList.remove('lib-saluda'); void w.offsetWidth; w.classList.add('lib-saluda'); };
    w.celebrar = () => { w.classList.remove('lib-salta'); void w.offsetWidth; w.classList.add('lib-salta'); };
    setTimeout(() => w.saludar(), 300);
    return w;
  }

  // Asistente flotante con un mensaje (esquina). opts: {lado:'der'|'izq', segundos, celebrar}
  let actual = null;
  function asistente(mensaje, opts) {
    estilos(); opts = opts || {};
    if (actual) actual.remove();
    const box = document.createElement('div'); box.className = 'lib-asis' + (opts.lado === 'izq' ? ' izq' : '');
    const m = mascota({ size: opts.size || 96 });
    const globo = document.createElement('div'); globo.className = 'lib-globo'; globo.innerHTML = mensaje;
    const x = document.createElement('button'); x.className = 'lib-cerrar'; x.textContent = '✕'; x.onclick = () => box.remove();
    globo.appendChild(x);
    box.appendChild(globo); box.appendChild(m);
    document.body.appendChild(box); actual = box;
    if (opts.celebrar) setTimeout(() => m.celebrar(), 200);
    if (opts.segundos !== 0) setTimeout(() => { if (box.isConnected) box.remove(); }, (opts.segundos || 7) * 1000);
    return box;
  }

  function chatCss() {
    if (document.getElementById('lc-css')) return;
    document.head.appendChild(document.createElement('style')).id = 'lc-css';
    document.getElementById('lc-css').textContent = `
.lc-ov{position:fixed;inset:0;z-index:4600;background:rgba(15,23,42,.55);display:grid;place-items:center;padding:14px;font-family:ui-sans-serif,system-ui,Arial}
.lc-box{background:#f6f9ff;width:min(96vw,520px);height:min(90vh,720px);border-radius:22px;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 20px 60px -20px rgba(0,0,0,.5)}
.lc-top{display:flex;align-items:center;gap:10px;padding:12px 16px;background:linear-gradient(135deg,#0ea5e9,#2563eb);color:#fff}
.lc-top b{font-size:18px}.lc-top small{opacity:.9;display:block;font-size:12px}
.lc-top .x{margin-left:auto;border:none;background:rgba(255,255,255,.2);color:#fff;width:34px;height:34px;border-radius:50%;cursor:pointer;font-size:16px}
.lc-msgs{flex:1;overflow:auto;padding:16px;display:flex;flex-direction:column;gap:10px}
.lc-b{max-width:82%;padding:10px 14px;border-radius:16px;font-size:15px;line-height:1.4;white-space:pre-wrap;word-break:break-word}
.lc-b.user{align-self:flex-end;background:#2563eb;color:#fff;border-bottom-right-radius:5px}
.lc-b.bot{align-self:flex-start;background:#fff;color:#0f172a;border:1px solid #e0f2fe;border-bottom-left-radius:5px}
.lc-hint{color:#64748b;font-size:13px;text-align:center;padding:4px 10px}
.lc-in{display:flex;gap:8px;align-items:center;padding:12px;background:#fff;border-top:1px solid #e5e7eb}
.lc-in input{flex:1;border:1px solid #e5e7eb;border-radius:22px;padding:11px 14px;font:inherit}
.lc-mic{width:52px;height:52px;border:none;border-radius:50%;background:#0ea5e9;color:#fff;font-size:22px;cursor:pointer;flex:0 0 auto;transition:.15s}
.lc-mic.on{background:#ef4444;animation:lcPulse 1s infinite}
@keyframes lcPulse{0%,100%{box-shadow:0 0 0 0 rgba(239,68,68,.5)}50%{box-shadow:0 0 0 12px rgba(239,68,68,0)}}
.lc-send{width:46px;height:46px;border:none;border-radius:50%;background:#2563eb;color:#fff;font-size:18px;cursor:pointer;flex:0 0 auto}
.lc-chips{display:flex;gap:6px;flex-wrap:wrap;padding:0 12px 10px;background:#fff}
.lc-chip{border:1px solid #e0f2fe;background:#f0f9ff;border-radius:16px;padding:7px 12px;font-size:13px;cursor:pointer;color:#0369a1}
.lc-clip{width:46px;height:46px;border:none;border-radius:50%;background:#e0f2fe;color:#0369a1;font-size:20px;cursor:pointer;flex:0 0 auto}
.lc-img{max-width:200px;max-height:200px;border-radius:10px;display:block;margin-bottom:6px}
.lc-prev{padding:0 12px;background:#fff}
.lc-pchip{display:inline-flex;align-items:center;gap:6px;background:#f0f9ff;border:1px solid #e0f2fe;border-radius:12px;padding:6px 10px;font-size:13px;color:#0369a1;margin-bottom:6px}
.lc-pchip img{width:34px;height:34px;object-fit:cover;border-radius:7px}
.lc-pchip button{border:none;background:#0284c7;color:#fff;width:20px;height:20px;border-radius:50%;cursor:pointer;font-size:11px}
.lc-acts{align-self:flex-start;display:flex;gap:8px;margin:-4px 0 2px 2px}
.lc-act{border:1px solid #e0f2fe;background:#fff;border-radius:14px;padding:5px 12px;font-size:12.5px;cursor:pointer;color:#0369a1;font-weight:700}
.lc-act:hover{background:#f0f9ff}
@media(prefers-reduced-motion:reduce){.lc-mic.on{animation:none}}
`;
  }

  // 📝 Formatea la respuesta de Libretín (markdown) a HTML limpio y profesional: negritas, títulos, listas,
  // tablas con bordes y saltos de línea reales. Antes salía en crudo (**, |, <br>) y "parecía robot".
  function escLib(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function mdLib(t) {
    var L = escLib(t).replace(/&lt;br\s*\/?&gt;/gi, '\u0001').split('\n'); // marcamos el <br> del modelo; se vuelve salto real AL FINAL (si no, rompería las filas de la tabla)
    var h = '', lista = false, tabla = [];
    function flushT() {
      if (!tabla.length) return;
      var filas = tabla.filter(function (r) { return !/^\s*\|?\s*:?-{2,}/.test(r); });
      h += '<div style="overflow-x:auto;margin:8px 0"><table style="border-collapse:collapse;width:100%;font-size:13px">' + filas.map(function (r, i) {
        return '<tr>' + r.replace(/^\s*\||\|\s*$/g, '').split('|').map(function (c) {
          c = c.trim().replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
          return i ? '<td style="border:1px solid #e2e8f0;padding:6px 8px;vertical-align:top">' + c + '</td>'
            : '<th style="border:1px solid #cbd5e1;padding:6px 8px;background:#eff6ff;text-align:left">' + c + '</th>';
        }).join('') + '</tr>';
      }).join('') + '</table></div>';
      tabla = [];
    }
    for (var k = 0; k < L.length; k++) {
      var l = L[k];
      if (/^\s*\|.*\|\s*$/.test(l)) { if (lista) { h += '</ul>'; lista = false; } tabla.push(l); continue; }
      flushT();
      l = l.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
      if (/^#{1,4}\s/.test(l)) { if (lista) { h += '</ul>'; lista = false; } h += '<h4 style="margin:12px 0 5px;color:#1d4ed8;font-size:15px">' + l.replace(/^#+\s/, '') + '</h4>'; }
      else if (/^\s*([-*•]|\d+[.)])\s/.test(l)) { if (!lista) { h += '<ul style="margin:4px 0 8px;padding-left:20px">'; lista = true; } h += '<li style="margin:2px 0">' + l.replace(/^\s*([-*•]|\d+[.)])\s/, '') + '</li>'; }
      else { if (lista) { h += '</ul>'; lista = false; } h += l.trim() ? '<p style="margin:6px 0">' + l + '</p>' : ''; }
    }
    flushT(); if (lista) h += '</ul>';
    return (h || escLib(t)).replace(/\u0001/g, '<br>'); // ahora sí: el marcador se vuelve salto de línea real
  }

  // 🎤 Conversación por voz con Libretín. ctx = { api, nombre }
  function chat(ctx) {
    estilos(); chatCss();
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    const soportaVoz = !!SR;
    const ov = document.createElement('div'); ov.className = 'lc-ov';
    const box = document.createElement('div'); box.className = 'lc-box';
    const nombre = (ctx && ctx.nombre ? ctx.nombre.split(' ')[0] : '') || 'profe';
    box.innerHTML = `<div class="lc-top"></div><div class="lc-msgs" id="lcM"></div><div class="lc-chips" id="lcC"></div><div class="lc-prev" id="lcPrev"></div><div class="lc-in"><button class="lc-clip" id="lcClip" title="Subir foto">📎</button><button class="lc-mic" id="lcMic" title="Hablar">🎤</button><input id="lcT" placeholder="Escribe, habla o sube una foto…" autocomplete="off"><button class="lc-send" id="lcS" title="Enviar">➤</button></div>`;
    const top = box.querySelector('.lc-top');
    const mini = mascota({ size: 46, flota: false }); top.appendChild(mini);
    top.insertAdjacentHTML('beforeend', `<div><b>Libretín</b><small>Tu asistente · v${LIB_BUILD}</small></div>`);
    const callb = document.createElement('button'); callb.className = 'x'; callb.textContent = '📞'; callb.title = 'Modo llamada: hablar y escuchar'; callb.style.marginLeft = 'auto'; callb.onclick = () => llamada(ctx); top.appendChild(callb);
    const xb = document.createElement('button'); xb.className = 'x'; xb.textContent = '✕'; xb.style.marginLeft = '0'; top.appendChild(xb);
    ov.appendChild(box); document.body.appendChild(ov); document.body.style.overflow = 'hidden';
    const M = box.querySelector('#lcM'), input = box.querySelector('#lcT'), micBtn = box.querySelector('#lcMic'), sendBtn = box.querySelector('#lcS'), chips = box.querySelector('#lcC'), prevBox = box.querySelector('#lcPrev'), clipBtn = box.querySelector('#lcClip');
    let pendingImg = null;
    const cerrar = () => { try { speechSynthesis.cancel(); } catch (e) {} if (rec) try { rec.stop(); } catch (e) {} ov.remove(); document.body.style.overflow = ''; };
    xb.onclick = cerrar; ov.onclick = e => { if (e.target === ov) cerrar(); };

    const hist = [];
    const burbuja = (rol, texto, img) => { const d = document.createElement('div'); d.className = 'lc-b ' + rol; if (img) { const im = document.createElement('img'); im.src = img; im.className = 'lc-img'; d.appendChild(im); } if (texto) { const sp = document.createElement('div'); sp.textContent = texto; d.appendChild(sp); } M.appendChild(d); M.scrollTop = M.scrollHeight; return d; };
    const escD = s => String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
    const docHTML = texto => `<!doctype html><html lang="es"><meta charset="utf-8"><title>Libretín · ProfeTok</title><style>body{font-family:Georgia,'Times New Roman',serif;max-width:720px;margin:34px auto;padding:0 22px;color:#1f2937;line-height:1.6}h1{color:#0284c7;font-family:Arial,sans-serif;font-size:24px}.t{white-space:pre-wrap;font-size:16px}.f{margin-top:30px;color:#94a3b8;font-size:12px;border-top:1px solid #e5e7eb;padding-top:10px}@media print{body{margin:0}}</style><h1>🤖 Libretín · ProfeTok</h1><div class="t">${escD(texto)}</div><div class="f">Generado con Libretín, el asistente de ProfeTok.</div></html>`;
    // 📄 Documento de Word (.doc): HTML con los espacios de nombres de Office, se abre directo en Word/Google Docs.
    const wordDoc = texto => `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40"><head><meta charset="utf-8"><title>Libretín · ProfeTok</title><style>@page{margin:2.2cm}body{font-family:Calibri,Arial,sans-serif;font-size:12pt;color:#1f2937;line-height:1.5}h1{color:#0284c7;font-size:17pt}.t{white-space:pre-wrap}.f{margin-top:24pt;color:#94a3b8;font-size:9pt}</style></head><body><h1>Libretín · ProfeTok</h1><div class="t">${escD(texto)}</div><div class="f">Generado con Libretín, el asistente de ProfeTok.</div></body></html>`;
    const nombreArch = texto => { const l = String(texto || '').replace(/[#*>_`]/g, '').trim().split('\n')[0].slice(0, 40).replace(/[^\w\sáéíóúñ-]/gi, '').trim().replace(/\s+/g, '_'); return (l || 'Libretin_ProfeTok'); };
    const descargarWord = texto => { const b = new Blob(['﻿' + wordDoc(texto)], { type: 'application/msword' }); const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = nombreArch(texto) + '.doc'; document.body.appendChild(a); a.click(); setTimeout(() => { a.remove(); URL.revokeObjectURL(a.href); }, 2000); };
    const imprimir = texto => { const w = window.open('', '_blank'); if (!w) { descargarWord(texto); return; } w.document.write(docHTML(texto)); w.document.close(); setTimeout(() => { try { w.focus(); w.print(); } catch (e) {} }, 350); };
    const accionesBot = texto => { const row = document.createElement('div'); row.className = 'lc-acts'; const dl = document.createElement('button'); dl.className = 'lc-act'; dl.textContent = '⬇ Word'; dl.title = 'Descargar en Word'; dl.onclick = () => descargarWord(texto); const pr = document.createElement('button'); pr.className = 'lc-act'; pr.textContent = '🖨 PDF / Imprimir'; pr.onclick = () => imprimir(texto); row.appendChild(dl); row.appendChild(pr); M.appendChild(row); M.scrollTop = M.scrollHeight; };
    burbuja('bot', `¡Hola, ${nombre}! 👋 Soy Libretín. Pregúntame lo que necesites: una sesión de clase, un examen, ideas o cómo usar ProfeTok. ${soportaVoz ? 'Toca el 🎤 y háblame.' : 'Escríbeme aquí abajo.'}`);
    ['Hazme una sesión de Comunicación', 'Dame 5 ideas para motivar', '¿Cómo tomo asistencia?'].forEach(t => { const c = document.createElement('div'); c.className = 'lc-chip'; c.textContent = t; c.onclick = () => enviar(t); chips.appendChild(c); });

    const hablar = t => decir(t);
    let pensando = false;
    async function enviar(texto) {
      desbloquearVoz();
      texto = (texto || '').trim(); if ((!texto && !pendingImg) || pensando) return;
      const prev = hist.slice(), img = pendingImg;
      burbuja('user', texto || '📷 Foto', img); hist.push({ rol: 'user', texto: texto || '(envié una foto)' });
      pendingImg = null; prevBox.innerHTML = ''; input.value = '';
      pensando = true; const t = burbuja('bot', '…'); mini.saludar();
      // Barra de progreso: pedir una sesión/examen completo tarda; mostramos % estimado y segundos (no un "…" infinito).
      t.textContent = ''; const esLargo = /sesi[oó]n|examen|rúbrica|rubrica|ficha|planific|unidad|proyecto|lista de cotejo/i.test(texto || '');
      const prog = window.progresoIA && window.progresoIA(t, { estimado: esLargo ? 45 : 18 });
      try { const r = await ctx.api('tic/chat', { mensaje: texto || 'Ayúdame con esta foto, profe.', historial: prev, imagen: img || undefined });
        prog && prog.fin(true);
        if (r.img) { t.innerHTML = ''; const im = document.createElement('img'); im.src = r.img; im.className = 'lc-img'; t.appendChild(im); if (r.texto) { const sp = document.createElement('div'); sp.innerHTML = mdLib(r.texto); t.appendChild(sp); } M.scrollTop = M.scrollHeight; }
        else { t.innerHTML = mdLib(r.texto || '…'); accionesBot(r.texto); }
        hist.push({ rol: 'bot', texto: r.texto }); hablar(r.texto); mini.celebrar(); }
      catch (e) { prog && prog.fin(false); t.textContent = '⚠️ ' + e.message; }
      finally { pensando = false; }
    }
    clipBtn.onclick = () => { const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*'; inp.onchange = () => { const f = inp.files[0]; if (!f) return; const rd = new FileReader(); rd.onload = () => { const im = new Image(); im.onload = () => { const max = 1000, sc = Math.min(1, max / Math.max(im.width, im.height)), cw = Math.round(im.width * sc), ch = Math.round(im.height * sc); const cv = document.createElement('canvas'); cv.width = cw; cv.height = ch; cv.getContext('2d').drawImage(im, 0, 0, cw, ch); pendingImg = cv.toDataURL('image/jpeg', 0.72); prevBox.innerHTML = ''; const chip = document.createElement('div'); chip.className = 'lc-pchip'; const pi = document.createElement('img'); pi.src = pendingImg; const qx = document.createElement('button'); qx.textContent = '✕'; qx.title = 'Quitar'; qx.onclick = () => { pendingImg = null; prevBox.innerHTML = ''; }; chip.appendChild(pi); chip.appendChild(document.createTextNode(' Foto lista para enviar ')); chip.appendChild(qx); prevBox.appendChild(chip); input.focus(); }; im.src = rd.result; }; rd.readAsDataURL(f); }; inp.click(); };
    sendBtn.onclick = () => enviar(input.value);
    input.onkeydown = e => { if (e.key === 'Enter') enviar(input.value); };

    // micrófono (Web Speech API) con tarjeta de permiso amable.
    // Robusto: continuous=true para que las PAUSAS no lo corten; auto-corta tras ~2.6s de silencio;
    // si no escuchó nada reintenta solo una vez (así no hay que tocar varias veces).
    let rec = null, escuchando = false, paradoManual = false; const ph0 = input.placeholder;
    function arrancarRec() {
      try { speechSynthesis.cancel(); } catch (e) {}
      let rec0; try { rec0 = new SR(); } catch (e) { burbuja('bot', 'No pude encender el micrófono. Escríbeme aquí abajo, profe. 🙂'); return; }
      rec = rec0; rec.lang = 'es-PE'; rec.interimResults = true; rec.continuous = true; try { rec.maxAlternatives = 1; } catch (e) {}
      let fin = '', errMsg = '', huboVoz = false, reintentos = 0, silencio = null;
      const porSilencio = () => { clearTimeout(silencio); silencio = setTimeout(() => { try { rec.stop(); } catch (e) {} }, 2600); };
      rec.onresult = e => { let interim = ''; for (let i = e.resultIndex; i < e.results.length; i++) { const r = e.results[i]; if (r.isFinal) fin += r[0].transcript; else interim += r[0].transcript; } input.value = fin + interim; if ((fin + interim).trim()) huboVoz = true; porSilencio(); };
      try { rec.onspeechstart = () => { huboVoz = true; }; } catch (e) {}
      rec.onerror = ev => { errMsg = ev.error || 'error'; };
      rec.onend = () => {
        clearTimeout(silencio);
        // Reintento automático SOLO si no escuchó nada, no fue error grave y no lo paró el usuario.
        if (!paradoManual && !huboVoz && !input.value.trim() && (errMsg === 'no-speech' || errMsg === '') && escuchando && reintentos < 1) {
          reintentos++; errMsg = ''; try { rec.start(); return; } catch (e) { try { setTimeout(() => { if (escuchando) try { rec.start(); } catch (_) {} }, 300); return; } catch (_) {} }
        }
        escuchando = false; micBtn.classList.remove('on'); input.placeholder = ph0;
        try { rec.onresult = null; } catch (e) {} // evita que un resultado tardío vuelva a escribir en el cuadro
        const t = input.value.trim(); input.value = ''; if (t) { enviar(t); return; }
        if (paradoManual) return; // el usuario canceló: sin regaños
        if (errMsg === 'not-allowed' || errMsg === 'service-not-allowed') burbuja('bot', 'No pude usar el micrófono esta vez, profe. Escríbeme aquí abajo y te ayudo igual. 🙂');
        else if (errMsg === 'audio-capture') burbuja('bot', 'No encuentro micrófono en este equipo, profe. En tu celular sí funciona; o escríbeme aquí. 🙂');
        else if (errMsg === 'no-speech' || errMsg === '') burbuja('bot', 'No te escuché, profe 🙂. Toca el 🎤 y habla un poquito más cerca.');
        else if (errMsg !== 'aborted') burbuja('bot', 'El micrófono no respondió. Puedes escribirme aquí abajo mientras tanto. 🙂');
      };
      try { rec.start(); escuchando = true; paradoManual = false; micBtn.classList.add('on'); input.placeholder = '🎙️ Te escucho, habla… (me detengo solo al terminar)'; mini.saludar(); porSilencio(); }
      catch (e) { escuchando = false; micBtn.classList.remove('on'); input.placeholder = ph0; burbuja('bot', 'No pude encender el micrófono. Escríbeme aquí abajo, profe. 🙂'); }
    }
    micBtn.onclick = () => {
      desbloquearVoz();
      if (!soportaVoz) { burbuja('bot', 'Tu navegador no deja usar el micrófono, profe. Prueba con Chrome en tu celular o PC, o escríbeme aquí abajo. 🙂'); return; }
      if (escuchando) { paradoManual = true; try { rec.stop(); } catch (e) {} return; }
      pedirPermisoMic(arrancarRec, (r, nombre) => {
        if (r === 'sinmic') burbuja('bot', 'No encuentro un micrófono en este equipo, profe. En tu celular sí hay; o escríbeme aquí. 🙂');
        else if (nombre === 'NotAllowedError' || r === 'denegado') burbuja('bot', '🎤 El micrófono está apagado para Chrome en tu celular. Actívalo UNA vez así: Ajustes de Android → Aplicaciones → Chrome → Permisos → Micrófono → Permitir. Luego vuelve y toca el 🎤. (Es una sola vez.)');
        else if (r !== 'cancel') burbuja('bot', 'El micrófono no respondió (' + (nombre || r) + '). Escríbeme aquí abajo y te ayudo igual. 🙂');
      });
    };
    try { speechSynthesis.getVoices(); } catch (e) {}
    input.focus();
    return ov;
  }

  function hablar(t) { decir(t); }

  function tourCss() {
    if (document.getElementById('lt-css')) return;
    document.head.appendChild(document.createElement('style')).id = 'lt-css';
    document.getElementById('lt-css').textContent = `
.lt-spot{position:fixed;z-index:4650;border-radius:14px;box-shadow:0 0 0 9999px rgba(15,23,42,.62);pointer-events:none;transition:.28s ease;border:3px solid #38bdf8}
.lt-pop{position:fixed;z-index:4660;background:#fff;border-radius:18px;box-shadow:0 18px 44px -12px rgba(0,0,0,.45);padding:14px;max-width:310px;display:flex;gap:10px;align-items:flex-start;font-family:ui-sans-serif,system-ui,Arial;animation:ltPop .3s ease}
@keyframes ltPop{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}
.lt-pop h4{margin:0 0 4px;font-size:15px;color:#0284c7}
.lt-pop .tx{font-size:14px;color:#0f172a;line-height:1.45}
.lt-row{display:flex;gap:6px;margin-top:12px;align-items:center;flex-wrap:wrap}
.lt-b{border:none;border-radius:11px;padding:8px 13px;font-weight:800;font-size:13px;cursor:pointer;background:linear-gradient(135deg,#0ea5e9,#2563eb);color:#fff}
.lt-b.sec{background:#eef2f6;color:#334155}
.lt-skip{margin-left:auto;background:none;border:none;color:#94a3b8;cursor:pointer;font-size:12px}
.lt-cnt{font-size:11px;color:#94a3b8}
.lt-bar{height:5px;background:#e5edf5;border-radius:99px;overflow:hidden;margin-top:10px}
.lt-bar i{display:block;height:100%;width:0;background:linear-gradient(90deg,#38bdf8,#2563eb)}
@media(prefers-reduced-motion:reduce){.lt-spot,.lt-pop{transition:none;animation:none}.lt-bar i{transition:none!important}}
`;
  }

  // 🎓 Tour guiado por Libretín (con voz, avanza solo). pasos: [{sel?, titulo?, texto, al?, fin?}]
  //   al(): abre la herramienta al mostrar el paso. fin(): la cierra al pasar al siguiente.
  //   opts: { onEnd, voz, auto (def. true), min (ms mínimos por paso, def. 15000) }
  function tour(pasos, opts) {
    estilos(); tourCss(); opts = opts || {};
    const auto = opts.auto !== false, minMs = Math.max(4000, opts.min || 15000);
    let i = 0, tok = 0, cerrarActual = null;
    const spot = document.createElement('div'); spot.className = 'lt-spot';
    const pop = document.createElement('div'); pop.className = 'lt-pop';
    document.body.appendChild(spot); document.body.appendChild(pop);
    let reub = () => { };
    const limpiar = () => { if (cerrarActual) { try { cerrarActual(); } catch (e) {} cerrarActual = null; } };
    const fin = () => { tok++; limpiar(); try { speechSynthesis.cancel(); } catch (e) {} spot.remove(); pop.remove(); window.removeEventListener('resize', reub); if (opts.onEnd) opts.onEnd(); };
    function mostrar() {
      limpiar();
      const paso = pasos[i]; if (!paso) return fin();
      cerrarActual = paso.fin || null;
      try { paso.al && paso.al(); } catch (e) {}
      const target = paso.sel ? document.querySelector(paso.sel) : null;
      if (paso.sel && !target) { i++; return mostrar(); }
      if (target) try { target.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (e) {}
      setTimeout(() => pintar(target, paso), paso.al ? 480 : (target ? 340 : 220));
    }
    function pintar(target, paso) {
      const myTok = ++tok;
      pop.innerHTML = '';
      const m = mascota({ size: 50, flota: false }); pop.appendChild(m);
      const txt = document.createElement('div');
      txt.innerHTML = `${paso.titulo ? `<h4>${paso.titulo}</h4>` : ''}<div class="tx"></div><div class="lt-bar"><i></i></div><div class="lt-row"></div>`;
      txt.querySelector('.tx').textContent = paso.texto;
      pop.appendChild(txt);
      const row = txt.querySelector('.lt-row');
      if (i > 0) { const a = document.createElement('button'); a.className = 'lt-b sec'; a.textContent = '‹ Atrás'; a.onclick = () => { i--; mostrar(); }; row.appendChild(a); }
      const ultimo = i === pasos.length - 1;
      const n = document.createElement('button'); n.className = 'lt-b'; n.textContent = ultimo ? '¡Listo! 🎉' : 'Siguiente ›'; n.onclick = () => { if (ultimo) fin(); else { i++; mostrar(); } }; row.appendChild(n);
      row.appendChild(Object.assign(document.createElement('span'), { className: 'lt-cnt', textContent: (i + 1) + '/' + pasos.length }));
      const sk = document.createElement('button'); sk.className = 'lt-skip'; sk.textContent = 'Saltar'; sk.onclick = fin; row.appendChild(sk);
      reub = () => {
        if (target) { const r = target.getBoundingClientRect(); spot.style.display = 'block'; spot.style.left = (r.left - 6) + 'px'; spot.style.top = (r.top - 6) + 'px'; spot.style.width = (r.width + 12) + 'px'; spot.style.height = (r.height + 12) + 'px';
          const pw = pop.offsetWidth || 300, ph = pop.offsetHeight || 160; let top = r.bottom + 12; if (top + ph > innerHeight - 10) top = Math.max(10, r.top - ph - 12); let left = r.left + r.width / 2 - pw / 2; left = Math.max(10, Math.min(left, innerWidth - pw - 10)); pop.style.left = left + 'px'; pop.style.top = Math.max(10, top) + 'px'; }
        else { spot.style.display = 'none'; pop.style.left = (innerWidth / 2 - (pop.offsetWidth || 300) / 2) + 'px'; pop.style.top = (innerHeight / 2 - (pop.offsetHeight || 160) / 2) + 'px'; }
      };
      reub(); window.addEventListener('resize', reub);
      setTimeout(() => m.saludar(), 150);
      // barra de progreso (mínimo por paso) + voz; avanza solo cuando terminó de hablar Y pasó el mínimo
      const barra = txt.querySelector('.lt-bar i');
      if (barra) { barra.style.transition = `width ${minMs}ms linear`; requestAnimationFrame(() => { if (myTok === tok) barra.style.width = '100%'; }); }
      let vozFin = opts.voz === false, minFin = false;
      const avanzar = () => { if (myTok !== tok || !auto) return; if (ultimo) fin(); else { i++; mostrar(); } };
      const chk = () => { if (vozFin && minFin) avanzar(); };
      setTimeout(() => { minFin = true; chk(); }, minMs);
      if (opts.voz !== false) decir(paso.texto, () => { if (myTok === tok) { vozFin = true; chk(); } });
    }
    mostrar();
    return { fin };
  }

  function llamadaCss() {
    if (document.getElementById('ll-css')) return;
    document.head.appendChild(document.createElement('style')).id = 'll-css';
    document.getElementById('ll-css').textContent = `
.ll-ov{position:fixed;inset:0;z-index:4700;background:linear-gradient(160deg,#0ea5e9,#1e3a8a);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;text-align:center;color:#fff;font-family:ui-sans-serif,system-ui,Arial;padding:20px}
.ll-av{position:relative}
.ll-av.esc::after{content:"";position:absolute;inset:-14px;border-radius:50%;border:4px solid rgba(255,255,255,.6);animation:llPulse 1.2s infinite}
@keyframes llPulse{0%{transform:scale(1);opacity:.7}100%{transform:scale(1.5);opacity:0}}
.ll-estado{font-size:22px;font-weight:700}
.ll-tx{max-width:560px;font-size:17px;opacity:.95;min-height:48px;line-height:1.4}
.ll-tu{opacity:.8;font-size:15px;max-width:560px}
.ll-col{border:none;border-radius:40px;padding:14px 26px;font-size:18px;font-weight:800;cursor:pointer;background:#ef4444;color:#fff}
.ll-btns{display:flex;gap:12px;margin-top:10px;flex-wrap:wrap;justify-content:center}
.ll-mute{border:2px solid rgba(255,255,255,.7);border-radius:40px;padding:14px 24px;font-size:18px;font-weight:800;cursor:pointer;background:rgba(255,255,255,.14);color:#fff}
.ll-mute.on{background:#fff;color:#1e3a8a;border-color:#fff}
.ll-bienv{display:flex;flex-direction:column;align-items:center;gap:14px;max-width:440px}
.ll-bt{font-size:24px;font-weight:800}
.ll-bs{font-size:16px;opacity:.95;line-height:1.5}
.ll-ok{background:#22c55e!important;box-shadow:0 10px 24px -8px rgba(22,163,74,.7)}
.ll-esc{border:none;background:none;color:#fff;opacity:.9;font-size:15px;cursor:pointer;text-decoration:underline}
.ll-hint{opacity:.8;font-size:13px}
@media(prefers-reduced-motion:reduce){.ll-av.esc::after{animation:none}}
`;
  }

  // 📞 Modo llamada: conversación por voz continua (el docente habla, Libretín responde hablando y vuelve a escuchar)
  function llamada(ctx) {
    estilos(); llamadaCss();
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    const ov = document.createElement('div'); ov.className = 'll-ov';
    const avWrap = document.createElement('div'); avWrap.className = 'll-av';
    const mini = mascota({ size: 170, flota: true }); avWrap.appendChild(mini);
    const estadoEl = document.createElement('div'); estadoEl.className = 'll-estado'; estadoEl.textContent = 'Conectando…';
    const tu = document.createElement('div'); tu.className = 'll-tu';
    const resp = document.createElement('div'); resp.className = 'll-tx';
    const hint = document.createElement('div'); hint.className = 'll-hint'; hint.textContent = 'Habla normal; cuando termines, Libretín te responde. Usa 🔇 para silenciar y hablar solo cuando quieras.';
    const muteBtn = document.createElement('button'); muteBtn.className = 'll-mute'; muteBtn.textContent = '🔇 Silenciar';
    const colgar = document.createElement('button'); colgar.className = 'll-col'; colgar.textContent = '📵 Colgar';
    const btns = document.createElement('div'); btns.className = 'll-btns'; btns.appendChild(muteBtn); btns.appendChild(colgar);
    // Pantalla de bienvenida estilo Telegram: botón grande que lleva al "Permitir" del navegador.
    const bienv = document.createElement('div'); bienv.className = 'll-bienv';
    bienv.innerHTML = `<div class="ll-bt">Hablemos por voz 🎤</div><div class="ll-bs">Toca el botón y, cuando el navegador pregunte, elige <b>Permitir</b>. Luego hablas y Libretín te responde con voz.</div>`;
    const activar = document.createElement('button'); activar.className = 'll-col ll-ok'; activar.textContent = '🎤 Activar micrófono';
    const escribir = document.createElement('button'); escribir.className = 'll-esc'; escribir.textContent = 'Mejor escribo';
    bienv.appendChild(activar); bienv.appendChild(escribir);
    [estadoEl, tu, resp, hint, btns].forEach(el => el.style.display = 'none');
    ov.appendChild(avWrap); ov.appendChild(bienv); ov.appendChild(estadoEl); ov.appendChild(tu); ov.appendChild(resp); ov.appendChild(hint); ov.appendChild(btns);
    document.body.appendChild(ov); document.body.style.overflow = 'hidden';
    const fin = () => { ended = true; try { rec && rec.stop(); } catch (e) {} try { speechSynthesis.cancel(); } catch (e) {} ov.remove(); document.body.style.overflow = ''; };
    colgar.onclick = fin; escribir.onclick = fin;
    if (!SR) { bienv.querySelector('.ll-bs').textContent = 'Tu navegador no deja usar el micrófono. Usa Chrome, o escríbele a Libretín en el chat.'; activar.style.display = 'none'; return; }

    let ended = false, rec = null, pensando = false, muteado = false; const hist = [];
    const estado = (t, esc) => { estadoEl.textContent = t; avWrap.classList.toggle('esc', !!esc); };
    const hablarCb = (texto, cb) => decir(texto, cb);
    muteBtn.onclick = () => {
      muteado = !muteado; muteBtn.classList.toggle('on', muteado); muteBtn.textContent = muteado ? '🎤 Hablar' : '🔇 Silenciar';
      if (muteado) { try { rec && rec.stop(); } catch (e) {} estado('🔇 En silencio · toca «Hablar» cuando quieras', false); }
      else { desbloquearVoz(); if (!pensando) escuchar(); }
    };
    function escuchar() {
      if (ended || muteado) return; estado('🎙️ Te escucho…', true); tu.textContent = '';
      try { rec = new SR(); } catch (e) { setTimeout(() => { if (!ended) escuchar(); }, 500); return; }
      rec.lang = 'es-PE'; rec.interimResults = true; rec.continuous = false; try { rec.maxAlternatives = 1; } catch (e) {}
      let f = '', interim = '';
      rec.onresult = e => { interim = ''; for (let i = e.resultIndex; i < e.results.length; i++) { const r = e.results[i]; if (r.isFinal) f += r[0].transcript; else interim += r[0].transcript; } tu.textContent = (f + interim) ? ('Tú: ' + f + interim) : ''; };
      rec.onerror = ev => { if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') { estado('🎤 Toca "Permitir" el micrófono', false); resp.textContent = 'Cuando salga el cuadro del navegador, toca Permitir y vuelve a entrar a la llamada. 🙂'; ended = true; } else if (ev.error === 'audio-capture') { estado('🎤 No encuentro micrófono', false); resp.textContent = 'Este equipo no tiene micrófono, profe. Prueba desde tu celular 🙂.'; ended = true; } };
      rec.onend = () => { if (ended) return; const t = (f || interim).trim(); if (t) procesar(t); else setTimeout(() => { if (!ended && !muteado) escuchar(); }, 350); };
      try { rec.start(); } catch (e) { setTimeout(() => { if (!ended) escuchar(); }, 600); }
    }
    async function procesar(texto) {
      if (ended || pensando) return; pensando = true; estado('🤔 Pensando…', false); tu.textContent = 'Tú: ' + texto;
      const prev = hist.slice(); hist.push({ rol: 'user', texto });
      try { const r = await ctx.api('tic/chat', { mensaje: texto, historial: prev }); if (ended) return; hist.push({ rol: 'bot', texto: r.texto }); estado('🗣️ Libretín', false); resp.textContent = r.texto; try { mini.celebrar(); } catch (e) {} hablarCb(r.texto, () => { pensando = false; if (!ended && !muteado) escuchar(); }); }
      catch (e) { estado('⚠️ ' + e.message, false); pensando = false; setTimeout(() => { if (!ended && !muteado) escuchar(); }, 1600); }
    }
    activar.onclick = () => {
      desbloquearVoz(); // desbloquea la voz dentro del toque (Android lo exige)
      pedirPermisoMic(
        () => {
          if (ended) return;
          bienv.remove(); [estadoEl, tu, resp, hint, btns].forEach(el => el.style.display = '');
          estado('Conectando…', false);
          hablarCb('¡Hola, profe! Ya te escucho. Dime en qué te ayudo.', () => { if (!ended) escuchar(); });
        },
        (r, nombre) => {
          if (ended) return;
          bienv.remove(); [estadoEl, resp, btns].forEach(el => el.style.display = '');
          estado('🎤 No pude usar el micrófono', false);
          resp.textContent = (r === 'sinmic') ? 'Este equipo no tiene micrófono, profe. Prueba desde tu celular 🙂.' : ('Cuando el navegador pregunte, elige «Permitir» y vuelve a entrar. 🙂' + (nombre ? ' (' + nombre + ')' : ''));
        }
      );
    };
    return { fin };
  }

  // Dictado reutilizable para cualquier <input>/<textarea>. Devuelve una función para encender/apagar.
  function dictado(inputEl, opts) {
    opts = opts || {};
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    // Robusto: continuous=true (las pausas NO cortan) y, si el motor se corta solo, vuelve a arrancar
    // mientras el docente siga dictando. Se detiene al tocar de nuevo el micrófono.
    let rec = null, on = false, paro = false;
    function arranca() {
      try { speechSynthesis.cancel(); } catch (e) {}
      let r0; try { r0 = new SR(); } catch (e) { on = false; opts.onEstado && opts.onEstado(false); return; }
      rec = r0; rec.lang = 'es-PE'; rec.interimResults = true; rec.continuous = true; try { rec.maxAlternatives = 1; } catch (e) {}
      let base = inputEl.value ? inputEl.value.replace(/\s+$/, '') + ' ' : '';
      let fin = '', err = '', tIni = Date.now(), reinicios = 0;
      rec.onresult = e => { let it = ''; for (let i = e.resultIndex; i < e.results.length; i++) { const r = e.results[i]; if (r.isFinal) fin += r[0].transcript; else it += r[0].transcript; } inputEl.value = base + fin + it; try { inputEl.dispatchEvent(new Event('input', { bubbles: true })); } catch (_) {} };
      rec.onerror = ev => { err = ev.error || 'error'; };
      rec.onend = () => {
        const grave = err === 'not-allowed' || err === 'service-not-allowed' || err === 'audio-capture';
        // El motor a veces se corta solo tras una pausa: si el docente sigue grabando, reanudamos sin que tenga que tocar.
        if (on && !paro && !grave && reinicios < 40 && Date.now() - tIni > 400) {
          reinicios++; base = inputEl.value ? inputEl.value.replace(/\s+$/, '') + ' ' : ''; fin = ''; err = ''; tIni = Date.now();
          try { rec.start(); return; } catch (e) { setTimeout(() => { if (on && !paro) try { rec.start(); } catch (_) {} }, 300); return; }
        }
        on = false; opts.onEstado && opts.onEstado(false);
        if ((err === 'no-speech' || err === '') && !inputEl.value.trim() && opts.onVacio) opts.onVacio();
        else if (opts.onTexto && inputEl.value.trim()) opts.onTexto(inputEl.value.trim());
      };
      try { rec.start(); on = true; paro = false; opts.onEstado && opts.onEstado(true); } catch (e) { on = false; opts.onEstado && opts.onEstado(false); }
    }
    return function () {
      if (!SR) { opts.onNoSoporta ? opts.onNoSoporta() : alert('Tu navegador no deja usar el micrófono, profe. Prueba con Chrome.'); return; }
      if (on) { paro = true; on = false; try { rec && rec.stop(); } catch (e) {} return; }
      pedirPermisoMic(arranca, () => {});
    };
  }

  window.LIBRETIN = { svg, mascota, asistente, chat, tour, hablar, decir, llamada, dictado, pedirPermisoMic };
})();



