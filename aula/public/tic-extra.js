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
/* temas de presentación */
.tx-temas{display:flex;gap:8px;flex-wrap:wrap;margin-top:4px}
.tx-tema{width:42px;height:42px;border-radius:12px;cursor:pointer;border:3px solid transparent;box-shadow:0 2px 6px rgba(0,0,0,.15)}
.tx-tema.on{border-color:#0f172a;transform:scale(1.06)}
/* visor de diapositivas */
.tx-deck{position:fixed;inset:0;z-index:4700;background:#0b1220;display:flex;flex-direction:column;font-family:ui-sans-serif,system-ui,'Segoe UI',Arial}
.tx-stage{flex:1;overflow:hidden;position:relative}
.tx-slide{position:absolute;inset:0;display:flex;flex-direction:column;justify-content:center;gap:20px;padding:8vh 9vw;box-sizing:border-box}
.tx-slide.portada,.tx-slide.cierre{align-items:center;justify-content:center;text-align:center;color:#fff;gap:16px}
.tx-eyebrow{font-size:clamp(11px,1.5vw,15px);font-weight:800;letter-spacing:.16em;text-transform:uppercase}
.tx-slide h2{margin:0;font-size:clamp(26px,4.6vw,50px);line-height:1.08;font-weight:800}
.tx-head{display:flex;align-items:center;gap:16px}
.tx-emoji{font-size:clamp(30px,4.8vw,54px);line-height:1}
.tx-slide ul{margin:0;padding:0;list-style:none;display:flex;flex-direction:column;gap:14px;max-width:1000px}
.tx-slide li{font-size:clamp(17px,2.8vw,27px);line-height:1.34;padding-left:32px;position:relative;font-weight:500}
.tx-slide li::before{content:"";position:absolute;left:0;top:.5em;width:13px;height:13px;border-radius:4px;background:var(--mk,#38bdf8)}
.tx-sub{font-size:clamp(16px,2.5vw,25px);opacity:.92;max-width:760px}
.tx-accent{position:absolute;left:0;top:0;bottom:0;width:12px}
.tx-foot{position:absolute;left:9vw;right:9vw;bottom:3vh;display:flex;justify-content:space-between;font-size:13px;opacity:.55}
.tx-notas{flex:0 0 auto;background:#0f172a;color:#e2e8f0;padding:12px 9vw;font-size:clamp(13px,1.9vw,17px);line-height:1.4;display:none;border-top:2px solid #334155}
.tx-notas.on{display:block}.tx-notas b{color:#7dd3fc}
.tx-bar{display:flex;align-items:center;gap:8px;padding:12px 16px;background:#0f172a;color:#fff;flex-wrap:wrap}
.tx-bar button{border:none;border-radius:10px;padding:10px 15px;font-size:15px;font-weight:800;cursor:pointer;background:rgba(255,255,255,.14);color:#fff}
.tx-bar button.on{background:#0ea5e9}
.tx-bar .num{opacity:.85;font-size:14px}
.tx-bar .fin{margin-left:auto;background:#ef4444}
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

  // ===== 📊 Presentaciones (profesional, con temas) =====
  const TEMAS = [
    { id: 'oceano', c1: '#0ea5e9', c2: '#1e3a8a', accent: '#0284c7', soft: '#eff6ff' },
    { id: 'esmeralda', c1: '#10b981', c2: '#065f46', accent: '#059669', soft: '#ecfdf5' },
    { id: 'atardecer', c1: '#fb923c', c2: '#b45309', accent: '#ea580c', soft: '#fff7ed' },
    { id: 'violeta', c1: '#a78bfa', c2: '#5b21b6', accent: '#7c3aed', soft: '#f5f3ff' },
    { id: 'minimal', c1: '#475569', c2: '#0f172a', accent: '#0ea5e9', soft: '#f8fafc' }
  ];
  function presenta(ctx) {
    const { body, cerrar } = marco('Presentaciones', '📊');
    body.innerHTML = `<div class="tx-lbl">¿Sobre qué tema?</div><input class="tx-in" id="txTema" placeholder="Ej: El ciclo del agua" autocomplete="off">
<div class="tx-lbl">Grado o nivel (opcional)</div><input class="tx-in" id="txGrado" placeholder="Ej: 3.° grado de primaria" autocomplete="off">
<div class="tx-lbl">Tema visual</div><div class="tx-temas" id="txTemas">${TEMAS.map((t, k) => `<div class="tx-tema${k === 0 ? ' on' : ''}" data-t="${k}" style="background:linear-gradient(140deg,${t.c1},${t.c2})" title="${t.id}"></div>`).join('')}</div>
<div class="tx-lbl">¿Cuántas láminas?</div><select class="tx-sel" id="txNum"><option>5</option><option selected>7</option><option>9</option><option>12</option></select>
<button class="tx-btn" id="txGo">✨ Crear presentación</button>
<div id="txMsg" style="margin-top:10px;color:#64748b;font-size:14px"></div>`;
    const tema = body.querySelector('#txTema'), grado = body.querySelector('#txGrado'), num = body.querySelector('#txNum'), go = body.querySelector('#txGo'), msg = body.querySelector('#txMsg');
    let temaIdx = 0;
    body.querySelectorAll('[data-t]').forEach(c => c.onclick = () => { body.querySelectorAll('[data-t]').forEach(x => x.classList.remove('on')); c.classList.add('on'); temaIdx = +c.dataset.t; });
    tema.focus();
    go.onclick = async () => {
      const t = tema.value.trim(); if (!t) { msg.textContent = 'Escribe un tema, profe.'; return; }
      go.disabled = true; go.textContent = '⏳ Libretín está armando las láminas…'; msg.textContent = '';
      try {
        const r = await ctx.api('tic/presentacion', { tema: t, grado: grado.value.trim(), laminas: +num.value });
        if (r.aviso) { msg.textContent = r.aviso; go.disabled = false; go.textContent = '✨ Crear presentación'; return; }
        cerrar(); verDeck(r, TEMAS[temaIdx]);
      } catch (e) { msg.textContent = '⚠️ ' + (e.message || e); go.disabled = false; go.textContent = '✨ Crear presentación'; }
    };
  }
  // Arma el arreglo completo: portada + láminas de contenido
  const armarDeck = r => [{ __portada: true, titulo: r.titulo, subtitulo: r.subtitulo, emoji: '📚' }].concat(r.laminas || []);
  function slideHTML(T, l, idx, totalCont) {
    const grad = `linear-gradient(140deg,${T.c1},${T.c2})`;
    if (l.__portada) return `<div class="tx-slide portada" style="background:${grad}">
<div class="tx-emoji" style="font-size:66px">${esc(l.emoji || '📚')}</div><h2>${esc(l.titulo)}</h2>${l.subtitulo ? `<div class="tx-sub">${esc(l.subtitulo)}</div>` : ''}
<div class="tx-foot" style="position:static;opacity:.8;justify-content:center;margin-top:16px">ProfeTok · creado con Libretín 🤖</div></div>`;
    const puntos = (l.puntos || []).map(p => `<li>${esc(p)}</li>`).join('');
    return `<div class="tx-slide" style="background:${T.soft};color:#0f172a;--mk:${T.accent}">
<div class="tx-accent" style="background:${grad}"></div>
<div class="tx-eyebrow" style="color:${T.accent}">Lámina ${idx} de ${totalCont}</div>
<div class="tx-head">${l.emoji ? `<div class="tx-emoji">${esc(l.emoji)}</div>` : ''}<h2>${esc(l.titulo)}</h2></div>
${puntos ? `<ul>${puntos}</ul>` : ''}
<div class="tx-foot"><span>${esc(l.__deckTitle || '')}</span><span>ProfeTok</span></div></div>`;
  }
  function verDeck(r, T) {
    css();
    const full = armarDeck(r), totalCont = (r.laminas || []).length;
    const deck = document.createElement('div'); deck.className = 'tx-deck';
    const stage = document.createElement('div'); stage.className = 'tx-stage';
    const notas = document.createElement('div'); notas.className = 'tx-notas';
    const bar = document.createElement('div'); bar.className = 'tx-bar';
    deck.appendChild(stage); deck.appendChild(notas); deck.appendChild(bar); document.body.appendChild(deck); document.body.style.overflow = 'hidden';
    let i = 0, verNotas = false;
    const pintar = () => {
      const l = Object.assign({ __deckTitle: r.titulo }, full[i]);
      stage.innerHTML = slideHTML(T, l, i, totalCont);
      n.textContent = (i + 1) + ' / ' + full.length;
      notas.innerHTML = (verNotas && full[i].nota) ? ('<b>🗒️ Para explicar:</b> ' + esc(full[i].nota)) : (verNotas ? '<b>🗒️</b> (sin nota en esta lámina)' : '');
    };
    const prev = document.createElement('button'); prev.textContent = '‹'; prev.onclick = () => { if (i > 0) { i--; pintar(); } };
    const next = document.createElement('button'); next.textContent = '›'; next.onclick = () => { if (i < full.length - 1) { i++; pintar(); } };
    const n = document.createElement('span'); n.className = 'num';
    const nb = document.createElement('button'); nb.textContent = '🗒️ Notas'; nb.onclick = () => { verNotas = !verNotas; nb.classList.toggle('on', verNotas); notas.classList.toggle('on', verNotas); pintar(); };
    const dl = document.createElement('button'); dl.textContent = '⬇ Descargar'; dl.onclick = () => descargarDeck(r, T);
    const pr = document.createElement('button'); pr.textContent = '🖨 Imprimir'; pr.onclick = () => imprimirDeck(r, T);
    const fin = document.createElement('button'); fin.className = 'fin'; fin.textContent = '✕ Cerrar'; fin.onclick = () => { deck.remove(); document.body.style.overflow = ''; document.removeEventListener('keydown', teclas); };
    bar.appendChild(prev); bar.appendChild(next); bar.appendChild(n); bar.appendChild(nb); bar.appendChild(dl); bar.appendChild(pr); bar.appendChild(fin);
    const teclas = e => { if (e.key === 'ArrowRight' || e.key === ' ') next.onclick(); else if (e.key === 'ArrowLeft') prev.onclick(); else if (e.key === 'Escape') fin.onclick(); };
    document.addEventListener('keydown', teclas);
    let x0 = null; stage.addEventListener('touchstart', e => { x0 = e.touches[0].clientX; }, { passive: true });
    stage.addEventListener('touchend', e => { if (x0 == null) return; const dx = e.changedTouches[0].clientX - x0; if (dx < -50) next.onclick(); else if (dx > 50) prev.onclick(); x0 = null; }, { passive: true });
    pintar();
  }
  function deckDocHTML(r, T) {
    const full = armarDeck(r), totalCont = (r.laminas || []).length;
    const slides = full.map((l, i) => slideHTML(T, Object.assign({ __deckTitle: r.titulo }, l), i, totalCont)).join('');
    return `<!doctype html><html lang="es"><meta charset="utf-8"><title>${esc(r.titulo)} · ProfeTok</title><style>
*{box-sizing:border-box;margin:0}body{font-family:ui-sans-serif,system-ui,'Segoe UI',Arial;background:#0b1220}
.tx-slide{position:relative;display:flex;flex-direction:column;justify-content:center;gap:20px;padding:8vh 9vw;min-height:100vh;overflow:hidden}
.tx-slide.portada{align-items:center;text-align:center;color:#fff;gap:16px}
.tx-eyebrow{font-size:15px;font-weight:800;letter-spacing:.16em;text-transform:uppercase}
.tx-slide h2{font-size:46px;line-height:1.08;font-weight:800}
.tx-head{display:flex;align-items:center;gap:16px}.tx-emoji{font-size:54px}
.tx-slide ul{list-style:none;padding:0;display:flex;flex-direction:column;gap:14px}
.tx-slide li{font-size:27px;line-height:1.34;padding-left:32px;position:relative;font-weight:500}
.tx-slide li::before{content:"";position:absolute;left:0;top:.5em;width:13px;height:13px;border-radius:4px;background:var(--mk,#38bdf8)}
.tx-sub{font-size:25px;opacity:.92}.tx-accent{position:absolute;left:0;top:0;bottom:0;width:12px}
.tx-foot{position:absolute;left:9vw;right:9vw;bottom:3vh;display:flex;justify-content:space-between;font-size:14px;opacity:.55}
@media print{.tx-slide{break-after:page;min-height:96vh}}
</style>${slides}</html>`;
  }
  const nombreArch = r => 'Presentacion_' + (r.titulo || 'ProfeTok').replace(/[^\w\s-]/g, '').slice(0, 40).trim().replace(/\s+/g, '_');
  function descargarDeck(r, T) {
    const b = new Blob([deckDocHTML(r, T)], { type: 'text/html' }); const a = document.createElement('a');
    a.href = URL.createObjectURL(b); a.download = nombreArch(r) + '.html';
    document.body.appendChild(a); a.click(); setTimeout(() => { a.remove(); URL.revokeObjectURL(a.href); }, 2000);
  }
  function imprimirDeck(r, T) {
    const w = window.open('', '_blank'); if (!w) { descargarDeck(r, T); return; }
    w.document.write(deckDocHTML(r, T)); w.document.close(); setTimeout(() => { try { w.focus(); w.print(); } catch (e) {} }, 400);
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
