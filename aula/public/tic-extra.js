/* 📊🎵 Herramientas TIC extra de ProfeTok:
   - Presentaciones: Libretín arma las diapositivas de un tema (ver, proyectar, descargar, imprimir).
   - Música educativa: Libretín escribe la letra + estilo de una canción; el docente la crea en Suno con su cuenta.
   Sin librerías externas. window.TICMAS = { presenta, cancion }. */
(function () {
  'use strict';
  function css() {
    if (document.getElementById('tx-css')) return;
    document.head.appendChild(document.createElement('style')).id = 'tx-css';
    document.getElementById('tx-css').textContent = `
.tx-ov{position:fixed;inset:0;z-index:4600;background:rgba(15,23,42,.55);display:grid;place-items:center;padding:14px;font-family:ui-sans-serif,system-ui,Arial}
.tx-box{background:#f6f9ff;width:min(96vw,560px);max-height:92vh;border-radius:22px;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 20px 60px -20px rgba(0,0,0,.5)}
.tx-top{display:flex;align-items:center;gap:10px;padding:14px 16px;background:linear-gradient(135deg,#0ea5e9,#2563eb);color:#fff}
.tx-top b{font-size:18px}.tx-top .x{margin-left:auto;border:none;background:rgba(255,255,255,.2);color:#fff;width:34px;height:34px;border-radius:50%;cursor:pointer;font-size:16px}
.tx-body{padding:16px;overflow:auto}
.tx-lbl{font-weight:700;font-size:14px;margin:10px 0 4px;color:#0f172a}
.tx-in,.tx-sel{width:100%;border:1px solid #cbd5e1;border-radius:12px;padding:11px 13px;font:inherit;box-sizing:border-box}
.tx-btn{border:none;border-radius:14px;padding:13px 16px;font-size:16px;font-weight:800;cursor:pointer;background:linear-gradient(135deg,#0ea5e9,#2563eb);color:#fff;width:100%;margin-top:14px}
.tx-btn:disabled{opacity:.6;cursor:default}
.tx-chips{display:flex;gap:6px;flex-wrap:wrap;margin-top:6px}
.tx-chip{border:1px solid #e0f2fe;background:#f0f9ff;border-radius:16px;padding:7px 12px;font-size:13px;cursor:pointer;color:#0369a1}
.tx-chip.on{background:#0284c7;color:#fff;border-color:#0284c7}
.tx-acts{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}
.tx-a{border:1px solid #e0f2fe;background:#fff;border-radius:12px;padding:9px 13px;font-size:14px;font-weight:700;cursor:pointer;color:#0369a1}
.tx-a.suno{background:#16a34a;color:#fff;border-color:#16a34a}
.tx-letra{white-space:pre-wrap;background:#fff;border:1px solid #e5e7eb;border-radius:14px;padding:14px;font-size:15px;line-height:1.55;color:#0f172a;max-height:42vh;overflow:auto}
.tx-nota{background:#fff7ed;border:1px solid #fed7aa;border-radius:12px;padding:10px 12px;font-size:13.5px;color:#9a3412;margin-top:10px}
/* visor de diapositivas */
.tx-deck{position:fixed;inset:0;z-index:4700;background:#0b1220;display:flex;flex-direction:column}
.tx-slide{flex:1;display:flex;flex-direction:column;justify-content:center;gap:18px;padding:7vh 8vw;color:#fff;text-align:left}
.tx-slide.portada{align-items:center;text-align:center}
.tx-slide h2{margin:0;font-size:clamp(26px,5vw,52px);line-height:1.1}
.tx-slide ul{margin:0;padding:0;list-style:none;display:flex;flex-direction:column;gap:16px}
.tx-slide li{font-size:clamp(18px,3.2vw,30px);line-height:1.35;padding-left:38px;position:relative}
.tx-slide li::before{content:"●";position:absolute;left:0;color:#38bdf8}
.tx-sub{font-size:clamp(16px,2.6vw,26px);opacity:.9}
.tx-bar{display:flex;align-items:center;gap:10px;padding:12px 16px;background:rgba(255,255,255,.06);color:#fff}
.tx-bar button{border:none;border-radius:10px;padding:10px 16px;font-size:16px;font-weight:800;cursor:pointer;background:rgba(255,255,255,.14);color:#fff}
.tx-bar .num{opacity:.85;font-size:14px}
.tx-bar .fin{margin-left:auto;background:#ef4444}
@media print{.tx-bar{display:none}.tx-deck{position:static}.tx-slide{break-after:page;color:#111;min-height:88vh}.tx-slide li::before{color:#2563eb}}
`;
  }
  const esc = s => String(s == null ? '' : s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
  const marco = (titulo, icono) => {
    css();
    const ov = document.createElement('div'); ov.className = 'tx-ov';
    const box = document.createElement('div'); box.className = 'tx-box';
    box.innerHTML = `<div class="tx-top"><b>${icono} ${esc(titulo)}</b><button class="x" title="Cerrar">✕</button></div><div class="tx-body"></div>`;
    const cerrar = () => { ov.remove(); document.body.style.overflow = ''; };
    box.querySelector('.x').onclick = cerrar; ov.onclick = e => { if (e.target === ov) cerrar(); };
    ov.appendChild(box); document.body.appendChild(ov); document.body.style.overflow = 'hidden';
    return { ov, body: box.querySelector('.tx-body'), cerrar };
  };

  // ===== 📊 Presentaciones =====
  const PALS = [['#0ea5e9', '#1e3a8a'], ['#7c3aed', '#4c1d95'], ['#0d9488', '#134e4a'], ['#db2777', '#831843'], ['#ea580c', '#7c2d12'], ['#2563eb', '#0f172a']];
  function presenta(ctx) {
    const { body, cerrar } = marco('Presentaciones', '📊');
    body.innerHTML = `<div class="tx-lbl">¿Sobre qué tema?</div><input class="tx-in" id="txTema" placeholder="Ej: El ciclo del agua" autocomplete="off">
<div class="tx-lbl">Grado o nivel (opcional)</div><input class="tx-in" id="txGrado" placeholder="Ej: 3.° grado de primaria" autocomplete="off">
<div class="tx-lbl">¿Cuántas láminas?</div><select class="tx-sel" id="txNum"><option>5</option><option selected>7</option><option>9</option><option>12</option></select>
<button class="tx-btn" id="txGo">✨ Crear presentación</button>
<div id="txMsg" style="margin-top:10px;color:#64748b;font-size:14px"></div>`;
    const tema = body.querySelector('#txTema'), grado = body.querySelector('#txGrado'), num = body.querySelector('#txNum'), go = body.querySelector('#txGo'), msg = body.querySelector('#txMsg');
    tema.focus();
    go.onclick = async () => {
      const t = tema.value.trim(); if (!t) { msg.textContent = 'Escribe un tema, profe.'; return; }
      go.disabled = true; go.textContent = '⏳ Libretín está armando las láminas…'; msg.textContent = '';
      try {
        const r = await ctx.api('tic/presentacion', { tema: t, grado: grado.value.trim(), laminas: +num.value });
        if (r.aviso) { msg.textContent = r.aviso; go.disabled = false; go.textContent = '✨ Crear presentación'; return; }
        cerrar(); verDeck(r.titulo, r.laminas, ctx);
      } catch (e) { msg.textContent = '⚠️ ' + (e.message || e); go.disabled = false; go.textContent = '✨ Crear presentación'; }
    };
  }
  function slideHTML(l, i, total) {
    const portada = i === 0 || !(l.puntos && l.puntos.length);
    const [a, b] = PALS[i % PALS.length];
    const puntos = (l.puntos || []).map(p => `<li>${esc(p)}</li>`).join('');
    return `<div class="tx-slide ${portada ? 'portada' : ''}" style="background:linear-gradient(140deg,${a},${b})">
<h2>${esc(l.titulo)}</h2>${portada && l.puntos && l.puntos[0] ? `<div class="tx-sub">${esc(l.puntos[0])}</div>` : (puntos ? `<ul>${puntos}</ul>` : '')}</div>`;
  }
  function verDeck(titulo, laminas, ctx) {
    css();
    const deck = document.createElement('div'); deck.className = 'tx-deck';
    const cont = document.createElement('div'); cont.style.flex = '1'; cont.style.overflow = 'hidden';
    const bar = document.createElement('div'); bar.className = 'tx-bar';
    deck.appendChild(cont); deck.appendChild(bar); document.body.appendChild(deck); document.body.style.overflow = 'hidden';
    let i = 0; const total = laminas.length;
    const pintar = () => { cont.innerHTML = slideHTML(laminas[i], i, total); n.textContent = (i + 1) + ' / ' + total; };
    const prev = document.createElement('button'); prev.textContent = '‹'; prev.onclick = () => { if (i > 0) { i--; pintar(); } };
    const next = document.createElement('button'); next.textContent = '›'; next.onclick = () => { if (i < total - 1) { i++; pintar(); } };
    const n = document.createElement('span'); n.className = 'num';
    const dl = document.createElement('button'); dl.textContent = '⬇ Descargar'; dl.onclick = () => descargarDeck(titulo, laminas);
    const pr = document.createElement('button'); pr.textContent = '🖨 Imprimir'; pr.onclick = () => imprimirDeck(titulo, laminas);
    const fin = document.createElement('button'); fin.className = 'fin'; fin.textContent = '✕ Cerrar'; fin.onclick = () => { deck.remove(); document.body.style.overflow = ''; document.removeEventListener('keydown', teclas); };
    bar.appendChild(prev); bar.appendChild(next); bar.appendChild(n); bar.appendChild(dl); bar.appendChild(pr); bar.appendChild(fin);
    const teclas = e => { if (e.key === 'ArrowRight' || e.key === ' ') next.onclick(); else if (e.key === 'ArrowLeft') prev.onclick(); else if (e.key === 'Escape') fin.onclick(); };
    document.addEventListener('keydown', teclas);
    let x0 = null; cont.addEventListener('touchstart', e => { x0 = e.touches[0].clientX; }, { passive: true });
    cont.addEventListener('touchend', e => { if (x0 == null) return; const dx = e.changedTouches[0].clientX - x0; if (dx < -50) next.onclick(); else if (dx > 50) prev.onclick(); x0 = null; }, { passive: true });
    pintar();
  }
  function deckDocHTML(titulo, laminas) {
    const slides = laminas.map((l, i) => slideHTML(l, i, laminas.length)).join('');
    return `<!doctype html><html lang="es"><meta charset="utf-8"><title>${esc(titulo)} · ProfeTok</title><style>
*{box-sizing:border-box;margin:0}body{font-family:ui-sans-serif,system-ui,Arial;background:#0b1220}
.tx-slide{display:flex;flex-direction:column;justify-content:center;gap:18px;padding:8vh 9vw;color:#fff;min-height:100vh}
.tx-slide.portada{align-items:center;text-align:center}
.tx-slide h2{font-size:44px;line-height:1.1}.tx-slide ul{list-style:none;padding:0;display:flex;flex-direction:column;gap:16px}
.tx-slide li{font-size:26px;line-height:1.35;padding-left:34px;position:relative}.tx-slide li::before{content:"●";position:absolute;left:0;color:#38bdf8}
.tx-sub{font-size:24px;opacity:.9}
@media print{.tx-slide{break-after:page;min-height:96vh;color:#111}.tx-slide li::before{color:#2563eb}}
</style>${slides}</html>`;
  }
  function descargarDeck(titulo, laminas) {
    const b = new Blob([deckDocHTML(titulo, laminas)], { type: 'text/html' }); const a = document.createElement('a');
    a.href = URL.createObjectURL(b); a.download = 'Presentacion_' + (titulo || 'ProfeTok').replace(/[^\w\s-]/g, '').slice(0, 40).trim().replace(/\s+/g, '_') + '.html';
    document.body.appendChild(a); a.click(); setTimeout(() => { a.remove(); URL.revokeObjectURL(a.href); }, 2000);
  }
  function imprimirDeck(titulo, laminas) {
    const w = window.open('', '_blank'); if (!w) { descargarDeck(titulo, laminas); return; }
    w.document.write(deckDocHTML(titulo, laminas)); w.document.close(); setTimeout(() => { try { w.focus(); w.print(); } catch (e) {} }, 400);
  }

  // ===== 🎵 Música educativa (Suno) =====
  function cancion(ctx) {
    const { body } = marco('Música educativa', '🎵');
    const estilos = ['cumbia', 'reggaeton suave', 'pop alegre', 'rap educativo', 'balada', 'marinera', 'huayno', 'infantil'];
    let estilo = '';
    body.innerHTML = `<div class="tx-lbl">¿Sobre qué tema es la canción?</div><input class="tx-in" id="cTema" placeholder="Ej: Las vocales / Las tablas del 2 / El respeto" autocomplete="off">
<div class="tx-lbl">Estilo (opcional)</div><div class="tx-chips" id="cEst">${estilos.map(e => `<div class="tx-chip" data-e="${e}">${e}</div>`).join('')}</div>
<button class="tx-btn" id="cGo">🎤 Escribir la canción</button>
<div id="cMsg" style="margin-top:10px;color:#64748b;font-size:14px"></div>`;
    const tema = body.querySelector('#cTema'), go = body.querySelector('#cGo'), msg = body.querySelector('#cMsg');
    body.querySelectorAll('[data-e]').forEach(c => c.onclick = () => { const on = c.classList.contains('on'); body.querySelectorAll('[data-e]').forEach(x => x.classList.remove('on')); if (!on) { c.classList.add('on'); estilo = c.dataset.e; } else estilo = ''; });
    tema.focus();
    go.onclick = async () => {
      const t = tema.value.trim(); if (!t) { msg.textContent = 'Escribe un tema, profe.'; return; }
      go.disabled = true; go.textContent = '⏳ Libretín está componiendo…'; msg.textContent = '';
      try {
        const r = await ctx.api('tic/cancion', { tema: t, estilo });
        if (r.aviso) { msg.textContent = r.aviso; go.disabled = false; go.textContent = '🎤 Escribir la canción'; return; }
        mostrarCancion(body, r);
      } catch (e) { msg.textContent = '⚠️ ' + (e.message || e); go.disabled = false; go.textContent = '🎤 Escribir la canción'; }
    };
  }
  function copiar(txt, el) { try { navigator.clipboard.writeText(txt); const t = el.textContent; el.textContent = '✅ Copiado'; setTimeout(() => el.textContent = t, 1400); } catch (e) {} }
  function mostrarCancion(body, r) {
    body.innerHTML = `<div class="tx-lbl">🎵 ${esc(r.titulo)}</div>
<div class="tx-lbl">Estilo (pégalo en «Style» de Suno)</div><div class="tx-letra" id="cEstTxt" style="max-height:none">${esc(r.estilo)}</div>
<div class="tx-lbl">Letra (pégala en «Lyrics» de Suno)</div><div class="tx-letra" id="cLetTxt">${esc(r.letra)}</div>
<div class="tx-acts">
<button class="tx-a" id="cCopL">📋 Copiar letra</button>
<button class="tx-a" id="cCopE">📋 Copiar estilo</button>
<a class="tx-a suno" id="cSuno" href="https://suno.com/create" target="_blank" rel="noopener">🎵 Abrir Suno y crear</a>
<button class="tx-a" id="cOtra">✏️ Otra canción</button>
</div>
<div class="tx-nota">Pasos: 1) Toca <b>Abrir Suno</b> e inicia sesión con tu cuenta. 2) Pega la <b>letra</b> en «Lyrics» y el <b>estilo</b> en «Style». 3) Dale <b>Create</b> y escucha tu canción. 🎶<br>(ProfeTok nunca te pide tu contraseña de Suno: inicias sesión en la página de Suno.)</div>`;
    body.querySelector('#cCopL').onclick = e => copiar(r.letra, e.target);
    body.querySelector('#cCopE').onclick = e => copiar(r.estilo, e.target);
    body.querySelector('#cOtra').onclick = () => { const ov = body.closest('.tx-ov'); if (ov) ov.remove(); document.body.style.overflow = ''; cancion({ api: window.__ticmasApi }); };
  }

  window.TICMAS = {
    presenta: ctx => { window.__ticmasApi = ctx.api; presenta(ctx); },
    cancion: ctx => { window.__ticmasApi = ctx.api; cancion(ctx); }
  };
})();
