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
.tx-file{display:inline-flex;align-items:center;gap:6px;margin-top:8px;border:1px dashed #94a3b8;background:#fff;border-radius:12px;padding:10px 13px;font-size:13.5px;font-weight:700;color:#0369a1;cursor:pointer;width:100%;justify-content:center;box-sizing:border-box}
.tx-file:hover{background:#f0f9ff}
textarea.tx-in{min-height:62px;line-height:1.4}
.tx-logo{position:absolute;top:3vh;right:4vw;height:clamp(34px,6vh,58px);max-width:130px;object-fit:contain;background:#fff;border-radius:9px;padding:4px 6px;box-shadow:0 2px 8px rgba(0,0,0,.18);z-index:3}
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
  const GRADOS = ['Inicial 3 años', 'Inicial 4 años', 'Inicial 5 años', '1.° grado de primaria', '2.° grado de primaria', '3.° grado de primaria', '4.° grado de primaria', '5.° grado de primaria', '6.° grado de primaria', '1.° de secundaria', '2.° de secundaria', '3.° de secundaria', '4.° de secundaria', '5.° de secundaria', 'Educación superior', 'Docentes / capacitación'];
  // Carga una librería externa SOLO cuando se usa (leer archivos o exportar a PPT). El núcleo sigue sin dependencias.
  function cargarLib(global, url) { return new Promise((ok, err) => { if (window[global]) return ok(); const s = document.createElement('script'); s.src = url; s.onload = () => ok(); s.onerror = () => err(new Error('No se pudo cargar (revisa tu internet)')); document.head.appendChild(s); }); }
  async function extraerTexto(file) {
    const ext = (file.name.split('.').pop() || '').toLowerCase();
    if (ext === 'txt') return (await file.text()).slice(0, 20000);
    if (ext === 'docx') { await cargarLib('mammoth', 'https://cdnjs.cloudflare.com/ajax/libs/mammoth/1.8.0/mammoth.browser.min.js'); const r = await window.mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() }); return String(r.value || '').slice(0, 20000); }
    if (ext === 'pdf') { await cargarLib('pdfjsLib', 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js'); window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js'; const pdf = await window.pdfjsLib.getDocument({ data: await file.arrayBuffer() }).promise; let t = ''; for (let p = 1; p <= Math.min(pdf.numPages, 40) && t.length < 20000; p++) { const pg = await pdf.getPage(p); const c = await pg.getTextContent(); t += c.items.map(i => i.str).join(' ') + '\n'; } return t.slice(0, 20000); }
    throw new Error('Solo Word (.docx), PDF o texto (.txt)');
  }
  async function logoDataURL(ctx) {
    try { const c = ctx.YO && ctx.YO.colegio; if (!c || !c.logo || !c.id || !ctx.TOK) return null; const resp = await fetch('/api/foto/logo/' + c.id + '?t=' + encodeURIComponent(ctx.TOK)); if (!resp.ok) return null; const blob = await resp.blob(); return await new Promise(ok => { const fr = new FileReader(); fr.onload = () => ok(fr.result); fr.onerror = () => ok(null); fr.readAsDataURL(blob); }); } catch (e) { return null; }
  }
  function presenta(ctx) {
    const { body, cerrar } = marco('Presentaciones', '📊');
    body.innerHTML = `<div class="tx-lbl">¿Sobre qué tema?</div><input class="tx-in" id="txTema" placeholder="Ej: El ciclo del agua" autocomplete="off">
<div class="tx-lbl">Grado o nivel (opcional)</div><input class="tx-in" id="txGrado" list="txGrados" placeholder="Elige de la lista o escribe…" autocomplete="off"><datalist id="txGrados">${GRADOS.map(g => `<option value="${esc(g)}"></option>`).join('')}</datalist>
<div class="tx-lbl">Detalles o contenido (opcional)</div><textarea class="tx-in" id="txDet" rows="3" placeholder="Escribe qué debe incluir, o pega tu texto. También puedes subir un archivo 👇"></textarea>
<label class="tx-file" id="txFileLbl">📎 Subir Word, PDF o texto (.docx · .pdf · .txt)<input type="file" id="txFile" accept=".pdf,.docx,.txt" hidden></label>
<div class="tx-lbl">Tema visual</div><div class="tx-temas" id="txTemas">${TEMAS.map((t, k) => `<div class="tx-tema${k === 0 ? ' on' : ''}" data-t="${k}" style="background:linear-gradient(140deg,${t.c1},${t.c2})" title="${t.id}"></div>`).join('')}</div>
<div class="tx-lbl">¿Cuántas láminas?</div><select class="tx-sel" id="txNum"><option>5</option><option selected>7</option><option>9</option><option>12</option></select>
<button class="tx-btn" id="txGo">✨ Crear presentación</button>
<div id="txMsg" style="margin-top:10px;color:#64748b;font-size:14px"></div>`;
    const tema = body.querySelector('#txTema'), grado = body.querySelector('#txGrado'), det = body.querySelector('#txDet'), num = body.querySelector('#txNum'), go = body.querySelector('#txGo'), msg = body.querySelector('#txMsg'), file = body.querySelector('#txFile'), fileLbl = body.querySelector('#txFileLbl');
    let temaIdx = 0;
    body.querySelectorAll('[data-t]').forEach(c => c.onclick = () => { body.querySelectorAll('[data-t]').forEach(x => x.classList.remove('on')); c.classList.add('on'); temaIdx = +c.dataset.t; });
    file.onchange = async () => {
      const f = file.files[0]; if (!f) return;
      if (f.size > 12e6) { msg.textContent = 'El archivo pesa mucho (máx 12 MB).'; file.value = ''; return; }
      const orig = fileLbl.textContent; fileLbl.textContent = '⏳ Leyendo ' + f.name + '…'; msg.textContent = '';
      try { const txt = (await extraerTexto(f)).trim(); if (!txt) throw new Error('No encontré texto en el archivo'); det.value = (det.value ? det.value + '\n\n' : '') + txt; fileLbl.textContent = '✅ ' + f.name.slice(0, 32) + ' — texto agregado'; if (!tema.value.trim()) tema.value = f.name.replace(/\.[^.]+$/, '').slice(0, 60); }
      catch (e) { fileLbl.textContent = orig; msg.textContent = '⚠️ ' + e.message; }
      file.value = '';
    };
    tema.focus();
    go.onclick = async () => {
      const t = tema.value.trim(); if (!t && !det.value.trim()) { msg.textContent = 'Escribe un tema o sube un archivo, profe.'; return; }
      go.disabled = true; go.textContent = '⏳ Libretín está armando las láminas…'; msg.textContent = '';
      const prog = window.progresoIA && window.progresoIA(msg.parentNode, { estimado: 12 + (+num.value || 6) * 4 }); // ~4 s por lámina
      try {
        const r = await ctx.api('tic/presentacion', { tema: t || det.value.trim().slice(0, 60), grado: grado.value.trim(), laminas: +num.value, detalle: det.value.trim().slice(0, 8000) });
        if (r.aviso) { prog && prog.fin(false); msg.textContent = r.aviso; go.disabled = false; go.textContent = '✨ Crear presentación'; return; }
        prog && prog.fin(true);
        const logo = await logoDataURL(ctx);
        cerrar(); verDeck(r, TEMAS[temaIdx], logo);
      } catch (e) { prog && prog.fin(false); msg.textContent = '⚠️ ' + (e.message || e); go.disabled = false; go.textContent = '✨ Crear presentación'; }
    };
  }
  // Arma el arreglo completo: portada + láminas de contenido
  const armarDeck = r => [{ __portada: true, titulo: r.titulo, subtitulo: r.subtitulo, emoji: '📚' }].concat(r.laminas || []);
  function slideHTML(T, l, idx, totalCont, logo) {
    const grad = `linear-gradient(140deg,${T.c1},${T.c2})`;
    const lg = logo ? `<img class="tx-logo" src="${logo}" alt="">` : '';
    if (l.__portada) return `<div class="tx-slide portada" style="background:${grad}">${lg}
<div class="tx-emoji" style="font-size:66px">${esc(l.emoji || '📚')}</div><h2>${esc(l.titulo)}</h2>${l.subtitulo ? `<div class="tx-sub">${esc(l.subtitulo)}</div>` : ''}
<div class="tx-foot" style="position:static;opacity:.8;justify-content:center;margin-top:16px">ProfeTok · creado con Libretín 🤖</div></div>`;
    const puntos = (l.puntos || []).map(p => `<li>${esc(p)}</li>`).join('');
    return `<div class="tx-slide" style="background:${T.soft};color:#0f172a;--mk:${T.accent}">${lg}
<div class="tx-accent" style="background:${grad}"></div>
<div class="tx-eyebrow" style="color:${T.accent}">Lámina ${idx} de ${totalCont}</div>
<div class="tx-head">${l.emoji ? `<div class="tx-emoji">${esc(l.emoji)}</div>` : ''}<h2>${esc(l.titulo)}</h2></div>
${puntos ? `<ul>${puntos}</ul>` : ''}
<div class="tx-foot"><span>${esc(l.__deckTitle || '')}</span><span>ProfeTok</span></div></div>`;
  }
  function verDeck(r, T, logo) {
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
      stage.innerHTML = slideHTML(T, l, i, totalCont, logo);
      n.textContent = (i + 1) + ' / ' + full.length;
      notas.innerHTML = (verNotas && full[i].nota) ? ('<b>🗒️ Para explicar:</b> ' + esc(full[i].nota)) : (verNotas ? '<b>🗒️</b> (sin nota en esta lámina)' : '');
    };
    const prev = document.createElement('button'); prev.textContent = '‹'; prev.onclick = () => { if (i > 0) { i--; pintar(); } };
    const next = document.createElement('button'); next.textContent = '›'; next.onclick = () => { if (i < full.length - 1) { i++; pintar(); } };
    const n = document.createElement('span'); n.className = 'num';
    const nb = document.createElement('button'); nb.textContent = '🗒️ Notas'; nb.onclick = () => { verNotas = !verNotas; nb.classList.toggle('on', verNotas); notas.classList.toggle('on', verNotas); pintar(); };
    const pdf = document.createElement('button'); pdf.textContent = '⬇ PDF'; pdf.title = 'Descargar/Imprimir como PDF'; pdf.onclick = () => imprimirDeck(r, T, logo);
    const ppt = document.createElement('button'); ppt.textContent = '⬇ PPT'; ppt.title = 'Descargar como PowerPoint'; ppt.onclick = () => pptxDeck(r, T, logo, ppt);
    const web = document.createElement('button'); web.textContent = '🌐 Web'; web.title = 'Descargar como página web'; web.onclick = () => descargarDeck(r, T, logo);
    const fin = document.createElement('button'); fin.className = 'fin'; fin.textContent = '✕ Cerrar'; fin.onclick = () => { deck.remove(); document.body.style.overflow = ''; document.removeEventListener('keydown', teclas); };
    bar.appendChild(prev); bar.appendChild(next); bar.appendChild(n); bar.appendChild(nb); bar.appendChild(pdf); bar.appendChild(ppt); bar.appendChild(web); bar.appendChild(fin);
    const teclas = e => { if (e.key === 'ArrowRight' || e.key === ' ') next.onclick(); else if (e.key === 'ArrowLeft') prev.onclick(); else if (e.key === 'Escape') fin.onclick(); };
    document.addEventListener('keydown', teclas);
    let x0 = null; stage.addEventListener('touchstart', e => { x0 = e.touches[0].clientX; }, { passive: true });
    stage.addEventListener('touchend', e => { if (x0 == null) return; const dx = e.changedTouches[0].clientX - x0; if (dx < -50) next.onclick(); else if (dx > 50) prev.onclick(); x0 = null; }, { passive: true });
    pintar();
  }
  function deckDocHTML(r, T, logo) {
    const full = armarDeck(r), totalCont = (r.laminas || []).length;
    const slides = full.map((l, i) => slideHTML(T, Object.assign({ __deckTitle: r.titulo }, l), i, totalCont, logo)).join('');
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
.tx-logo{position:absolute;top:3vh;right:4vw;height:58px;max-width:140px;object-fit:contain;background:#fff;border-radius:9px;padding:4px 6px;box-shadow:0 2px 8px rgba(0,0,0,.18)}
@media print{.tx-slide{break-after:page;min-height:96vh}}
</style>${slides}</html>`;
  }
  const nombreArch = r => 'Presentacion_' + (r.titulo || 'ProfeTok').replace(/[^\w\s-]/g, '').slice(0, 40).trim().replace(/\s+/g, '_');
  function descargarDeck(r, T, logo) {
    const b = new Blob([deckDocHTML(r, T, logo)], { type: 'text/html' }); const a = document.createElement('a');
    a.href = URL.createObjectURL(b); a.download = nombreArch(r) + '.html';
    document.body.appendChild(a); a.click(); setTimeout(() => { a.remove(); URL.revokeObjectURL(a.href); }, 2000);
  }
  function imprimirDeck(r, T, logo) {
    const w = window.open('', '_blank'); if (!w) { descargarDeck(r, T, logo); return; }
    w.document.write(deckDocHTML(r, T, logo)); w.document.close(); setTimeout(() => { try { w.focus(); w.print(); } catch (e) {} }, 400);
  }
  // 📥 Exportar a PowerPoint real (.pptx). Carga PptxGenJS solo al pulsar (no pesa en el resto de la app).
  async function pptxDeck(r, T, logo, btn) {
    const txt0 = btn ? btn.textContent : ''; if (btn) { btn.disabled = true; btn.textContent = '⏳ PPT…'; }
    try {
      await cargarLib('PptxGenJS', 'https://cdnjs.cloudflare.com/ajax/libs/pptxgenjs/3.12.0/pptxgen.bundle.min.js');
      const P = new window.PptxGenJS(); P.defineLayout({ name: 'HD', width: 13.333, height: 7.5 }); P.layout = 'HD';
      const hex = c => String(c || '').replace('#', '').toUpperCase();
      const full = armarDeck(r), totalCont = (r.laminas || []).length;
      full.forEach((l, i) => {
        const s = P.addSlide();
        if (l.__portada) {
          s.background = { color: hex(T.c2) };
          s.addText(l.emoji || '📚', { x: 0, y: 1.5, w: '100%', align: 'center', fontSize: 54 });
          s.addText(String(l.titulo || ''), { x: 0.6, y: 2.7, w: 12.1, align: 'center', fontSize: 40, bold: true, color: 'FFFFFF' });
          if (l.subtitulo) s.addText(String(l.subtitulo), { x: 1, y: 4.3, w: 11.3, align: 'center', fontSize: 22, color: 'FFFFFF' });
          s.addText('ProfeTok · creado con Libretín', { x: 0, y: 6.7, w: '100%', align: 'center', fontSize: 12, color: 'FFFFFF' });
        } else {
          s.background = { color: hex(T.soft) };
          s.addShape(P.ShapeType.rect, { x: 0, y: 0, w: 0.18, h: 7.5, fill: { color: hex(T.c1) } });
          s.addText('Lámina ' + i + ' de ' + totalCont, { x: 0.6, y: 0.35, w: 9, fontSize: 12, bold: true, color: hex(T.accent) });
          s.addText(((l.emoji ? l.emoji + '  ' : '') + String(l.titulo || '')), { x: 0.6, y: 0.75, w: 11.4, fontSize: 30, bold: true, color: '0F172A' });
          const bullets = (l.puntos || []).map(p => ({ text: String(p), options: { bullet: { code: '2022' }, fontSize: 20, color: '0F172A', paraSpaceAfter: 10 } }));
          if (bullets.length) s.addText(bullets, { x: 0.9, y: 1.9, w: 11.5, h: 4.9, valign: 'top' });
        }
        if (logo) { try { s.addImage({ data: logo, x: 11.5, y: 0.3, w: 1.5, h: 0.75, sizing: { type: 'contain', w: 1.5, h: 0.75 } }); } catch (e) {} }
      });
      await P.writeFile({ fileName: nombreArch(r) + '.pptx' });
    } catch (e) { alert('No se pudo crear el PPT: ' + (e.message || e)); }
    finally { if (btn) { btn.disabled = false; btn.textContent = txt0; } }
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
      const prog = window.progresoIA && window.progresoIA(msg.parentNode, { estimado: 20 });
      try {
        const r = await ctx.api('tic/cancion', { tema: t, estilo });
        if (r.aviso) { prog && prog.fin(false); msg.textContent = r.aviso; go.disabled = false; go.textContent = '🎤 Escribir la canción'; return; }
        prog && prog.fin(true);
        mostrarCancion(body, r);
      } catch (e) { prog && prog.fin(false); msg.textContent = '⚠️ ' + (e.message || e); go.disabled = false; go.textContent = '🎤 Escribir la canción'; }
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
