/* 🧰 Herramientas TIC para docente — ProfeTok Interactivo
   Motor de Canvas PROPIO (sin librerías externas, offline-first).
   Expone window.TIC.montar(contenedor, ctx). ctx = { api, YO, TOK, esc, toast }.
   Incluye: Pizarra Mágica, Estudio de Diseño (reemplazo libre de Canva) y Asistente IA.
   Todo gratis. Nada de alumnos se envía a la IA (solo el tema que escribe el docente). */
(function () {
  'use strict';
  let CTX = null;

  // ---------- utilidades ----------
  const el = (t, p = {}, h = '') => { const e = document.createElement(t); Object.assign(e, p); if (h) e.innerHTML = h; return e; };
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const toast = m => CTX && CTX.toast ? CTX.toast(m) : null;
  const api = (...a) => CTX.api(...a);
  const clone = o => JSON.parse(JSON.stringify(o, (k, v) => k === '_img' ? undefined : v));

  // paleta rápida de colores (bonitos y con buen contraste)
  const PALETA = ['#0f172a', '#ffffff', '#e11d48', '#f97316', '#f59e0b', '#22c55e', '#0ea5e9', '#2563eb', '#8b5cf6', '#ec4899', '#14b8a6', '#92400e'];
  // degradados para fondos de diseño
  const GRAD = { grad1: ['#0ea5e9', '#6366f1'], grad2: ['#f97316', '#ec4899'], grad3: ['#22c55e', '#0ea5e9'], grad4: ['#8b5cf6', '#ec4899'], grad5: ['#f59e0b', '#ef4444'], grad6: ['#0f766e', '#042f2e'] };

  // ---- pintado unificado (misma lógica para la pizarra en pantalla y para exportar a PNG/PDF) ----
  function bgFill(g, S) {
    g.save(); g.beginPath(); g.rect(0, 0, S.W, S.H); g.clip();
    if (GRAD[S.bg]) { const gr = g.createLinearGradient(0, 0, S.W, S.H); gr.addColorStop(0, GRAD[S.bg][0]); gr.addColorStop(1, GRAD[S.bg][1]); g.fillStyle = gr; }
    else if (S.bg === 'negro') g.fillStyle = '#0f2419';
    else if (S.bg === 'bgcolor') g.fillStyle = S.bgColor;
    else g.fillStyle = '#ffffff';
    g.fillRect(0, 0, S.W, S.H);
    const line = (col, step, from = 0, dir = 'both') => { g.strokeStyle = col; g.lineWidth = 1; g.beginPath(); if (dir !== 'h') for (let x = from; x <= S.W; x += step) { g.moveTo(x, 0); g.lineTo(x, S.H); } if (dir !== 'v') for (let y = from; y <= S.H; y += step) { g.moveTo(0, y); g.lineTo(S.W, y); } g.stroke(); };
    if (S.bg === 'cuadriculado') line('#dbe3ea', 32);
    else if (S.bg === 'matematica') { line('#e6eef5', 20); line('#c7d6e5', 100); }
    else if (S.bg === 'rayado') line('#dbe3ea', 40, 40, 'v');
    else if (S.bg === 'caligrafia') { for (let y = 60; y <= S.H; y += 80) { g.strokeStyle = '#cbd5e1'; g.lineWidth = 1; g.beginPath(); g.moveTo(0, y - 24); g.lineTo(S.W, y - 24); g.moveTo(0, y); g.lineTo(S.W, y); g.stroke(); g.strokeStyle = '#2563eb'; g.beginPath(); g.moveTo(0, y - 12); g.lineTo(S.W, y - 12); g.stroke(); } }
    else if (S.bg === 'cartesiano') { line('#e6eef5', 20); g.strokeStyle = '#94a3b8'; g.lineWidth = 2; g.beginPath(); g.moveTo(S.W / 2, 0); g.lineTo(S.W / 2, S.H); g.moveTo(0, S.H / 2); g.lineTo(S.W, S.H / 2); g.stroke(); }
    g.restore();
  }
  function rrr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
  // ---- formas extra (estrella, corazón, globo de diálogo) ----
  function starPath(g, cx, cy, rx, ry, picos) { const n = picos || 5; g.beginPath(); for (let i = 0; i < n * 2; i++) { const a = -Math.PI / 2 + i * Math.PI / n, rr = i % 2 ? .42 : 1; const px = cx + Math.cos(a) * rx * rr, py = cy + Math.sin(a) * ry * rr; i ? g.lineTo(px, py) : g.moveTo(px, py); } g.closePath(); }
  function heartPath(g, x, y, w, h) { const cx = x + w / 2; g.beginPath(); g.moveTo(cx, y + h * .32); g.bezierCurveTo(x + w * .5, y + h * .06, x, y + h * .06, x, y + h * .36); g.bezierCurveTo(x, y + h * .62, cx, y + h * .78, cx, y + h); g.bezierCurveTo(cx, y + h * .78, x + w, y + h * .62, x + w, y + h * .36); g.bezierCurveTo(x + w, y + h * .06, x + w * .5, y + h * .06, cx, y + h * .32); g.closePath(); }
  function bubblePath(g, x, y, w, h) { const r = Math.min(26, w / 4, h / 4), bh = Math.max(1, h - h * .22); g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + bh, r); g.arcTo(x + w, y + bh, x, y + bh, r); g.lineTo(x + w * .34, y + bh); g.lineTo(x + w * .20, y + h); g.lineTo(x + w * .24, y + bh); g.arcTo(x, y + bh, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
  function wrapTxt(g, txt, x, y, maxW, lh) { const words = String(txt).split(/\s+/); let line = '', yy = y; for (const w of words) { const test = line ? line + ' ' + w : w; if (g.measureText(test).width > maxW && line) { g.fillText(line, x, yy); line = w; yy += lh; } else line = test; } if (line) g.fillText(line, x, yy); }
  // Filtros CSS para imágenes (se aplican con g.filter; salen igual en pantalla/PNG/PDF).
  function filtroCss(f) {
    if (!f) return 'none';
    const p = [];
    if (f.brillo != null && +f.brillo !== 100) p.push('brightness(' + (+f.brillo) + '%)');
    if (f.contraste != null && +f.contraste !== 100) p.push('contrast(' + (+f.contraste) + '%)');
    if (f.saturacion != null && +f.saturacion !== 100) p.push('saturate(' + (+f.saturacion) + '%)');
    if (f.bn) p.push('grayscale(100%)');
    if (f.sepia) p.push('sepia(80%)');
    if (f.blur) p.push('blur(' + (+f.blur) + 'px)');
    return p.length ? p.join(' ') : 'none';
  }
  // Pinta un objeto de texto con efectos (sombra, contorno, resaltado, MAYÚS, espaciado) y curva.
  function pintaTexto(g, o) {
    const sz = o.size || 28, fam = o.font || 'Arial, sans-serif', ef = o.efecto || {};
    g.font = `${o.bold ? '700 ' : ''}${sz}px ${fam}`;
    let txt = String(o.text || ''); if (ef.mayus) txt = txt.toUpperCase();
    const lh = sz * 1.25, esp = +o.espaciado || 0, col = o.color || '#000';
    const lineW = ln => { if (!esp) return g.measureText(ln).width; let w = 0; for (const ch of ln) w += g.measureText(ch).width + esp; return Math.max(0, w - esp); };
    const putLine = (ln, x, y) => {
      g.textBaseline = 'top';
      if (esp) { let cx = x; for (const ch of ln) { if (ef.contorno) { g.lineWidth = Math.max(2, sz * 0.09); g.strokeStyle = ef.contornoCol || '#ffffff'; g.lineJoin = 'round'; g.strokeText(ch, cx, y); } g.fillStyle = col; g.fillText(ch, cx, y); cx += g.measureText(ch).width + esp; } }
      else { if (ef.contorno) { g.lineWidth = Math.max(2, sz * 0.09); g.strokeStyle = ef.contornoCol || '#ffffff'; g.lineJoin = 'round'; g.strokeText(ln, x, y); } g.fillStyle = col; g.fillText(ln, x, y); }
    };
    const lines = txt.split('\n');
    if (ef.resalte) { g.save(); g.fillStyle = ef.resalteCol || '#fde68a'; for (let i = 0; i < lines.length; i++) { const w = lineW(lines[i]); if (w > 0) { rrr(g, o.x - 6, o.y + i * lh - 2, w + 12, sz + 8, 8); g.fill(); } } g.restore(); }
    if (ef.sombra) { g.shadowColor = 'rgba(0,0,0,.4)'; g.shadowBlur = sz * 0.16; g.shadowOffsetX = sz * 0.04; g.shadowOffsetY = sz * 0.09; }
    if (o.curva) { pintaTextoCurva(g, o, txt.replace(/\n/g, ' '), sz, esp, ef, col); return; }
    for (let i = 0; i < lines.length; i++) putLine(lines[i], o.x, o.y + i * lh);
  }
  // Texto sobre un arco (curva > 0 = arco hacia arriba tipo arcoíris; < 0 = valle).
  function pintaTextoCurva(g, o, txt, sz, esp, ef, col) {
    const chars = [...txt]; const widths = chars.map(c => g.measureText(c).width + esp);
    const total = widths.reduce((a, b) => a + b, 0) || 1;
    const bend = Math.max(-100, Math.min(100, o.curva)) / 100;
    const ang = bend * Math.PI * 0.9; const R = total / Math.max(0.0001, Math.abs(ang));
    const up = bend > 0, sgn = up ? 1 : -1;
    const cx = o.x + total / 2, cy = o.y + sz / 2 + sgn * R;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    let a = sgn * (-total / R / 2);
    for (let i = 0; i < chars.length; i++) {
      a += sgn * (widths[i] / 2) / R;
      g.save(); g.translate(cx, cy); g.rotate(a); g.translate(0, -sgn * R);
      if (ef.contorno) { g.lineWidth = Math.max(2, sz * 0.09); g.strokeStyle = ef.contornoCol || '#ffffff'; g.lineJoin = 'round'; g.strokeText(chars[i], 0, 0); }
      g.fillStyle = col; g.fillText(chars[i], 0, 0); g.restore();
      a += sgn * (widths[i] / 2) / R;
    }
    g.textAlign = 'left';
  }
  // ---------- Biblioteca de recursos SVG (dibujos propios, sin licencias de terceros) ----------
  const _c = (x, y, r) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${r * 2} 0a${r} ${r} 0 1 0 ${-r * 2} 0Z`;
  const _pl = a => 'M' + a.map(p => p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join('L') + 'Z';
  const _rc = (x, y, w, h, r = 0) => r ? `M${x + r} ${y}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${h - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}h${-(w - 2 * r)}a${r} ${r} 0 0 1 ${-r} ${-r}v${-(h - 2 * r)}a${r} ${r} 0 0 1 ${r} ${-r}Z` : `M${x} ${y}h${w}v${h}h${-w}Z`;
  const _star = (cx, cy, ro, ri, n = 5) => { const a = []; for (let i = 0; i < n * 2; i++) { const r = i % 2 ? ri : ro, ang = -Math.PI / 2 + i * Math.PI / n; a.push([cx + Math.cos(ang) * r, cy + Math.sin(ang) * r]); } return _pl(a); };
  const _sunRays = () => { const o = []; for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, r1 = 27, r2 = 42, w = .13; o.push({ d: _pl([[50 + Math.cos(a - w) * r1, 50 + Math.sin(a - w) * r1], [50 + Math.cos(a) * r2, 50 + Math.sin(a) * r2], [50 + Math.cos(a + w) * r1, 50 + Math.sin(a + w) * r1]]), fill: '#f59e0b' }); } return o; };
  const _flor = () => { const o = []; for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + i * 2 * Math.PI / 5; o.push({ d: _c(50 + Math.cos(a) * 16, 44 + Math.sin(a) * 16, 12), fill: '#f472b6' }); } o.push({ d: _rc(47, 54, 6, 30), fill: '#16a34a' }); o.push({ d: _c(50, 44, 10), fill: '#fde047' }); return o; };
  const RECURSOS = [
    { c: 'Útiles', n: 'Lápiz', kw: 'lapiz escribir utiles', p: [{ d: _rc(37, 14, 26, 8, 3), fill: '#f9a8d4' }, { d: _rc(37, 21, 26, 8), fill: '#9ca3af' }, { d: _rc(37, 29, 26, 39), fill: '#fbbf24' }, { d: _pl([[37, 68], [63, 68], [50, 86]]), fill: '#d9a066' }, { d: _pl([[45, 79], [55, 79], [50, 86]]), fill: '#374151' }] },
    { c: 'Útiles', n: 'Libro', kw: 'libro leer lectura', p: [{ d: _pl([[12, 22], [50, 28], [88, 22], [88, 80], [50, 84], [12, 80]]), fill: '#2563eb' }, { d: _pl([[50, 32], [18, 27], [18, 74], [50, 79]]), fill: '#ffffff' }, { d: _pl([[50, 32], [82, 27], [82, 74], [50, 79]]), fill: '#eff6ff' }] },
    { c: 'Útiles', n: 'Regla', kw: 'regla medir centimetros', p: [{ d: _rc(16, 40, 68, 20, 3), fill: '#34d399' }, { d: _rc(26, 40, 2.5, 9), fill: '#065f46' }, { d: _rc(38, 40, 2.5, 9), fill: '#065f46' }, { d: _rc(50, 40, 2.5, 9), fill: '#065f46' }, { d: _rc(62, 40, 2.5, 9), fill: '#065f46' }, { d: _rc(74, 40, 2.5, 9), fill: '#065f46' }] },
    { c: 'Útiles', n: 'Idea', kw: 'bombilla idea foco luz', p: [..._sunRays().slice(0, 0), { d: _c(50, 42, 22), fill: '#fde68a' }, { d: _rc(42, 60, 16, 9, 2), fill: '#9ca3af' }, { d: _rc(44, 69, 12, 6, 2), fill: '#6b7280' }] },
    { c: 'Útiles', n: 'Globo', kw: 'globo mundo mapa geografia tierra', p: [{ d: _c(50, 50, 30), fill: '#38bdf8' }, { d: _pl([[40, 34], [56, 31], [61, 46], [47, 51]]), fill: '#22c55e' }, { d: _pl([[55, 58], [69, 55], [66, 71], [51, 69]]), fill: '#22c55e' }] },
    { c: 'Útiles', n: 'Mochila', kw: 'mochila escolar', p: [{ d: _rc(34, 20, 8, 18, 4), fill: '#db2777' }, { d: _rc(58, 20, 8, 18, 4), fill: '#db2777' }, { d: _rc(28, 34, 44, 50, 12), fill: '#f472b6' }, { d: _rc(28, 34, 44, 22, 12), fill: '#ec4899' }, { d: _rc(38, 58, 24, 22, 6), fill: '#fbcfe8' }] },
    { c: 'Naturaleza', n: 'Sol', kw: 'sol dia clima verano', p: [..._sunRays(), { d: _c(50, 50, 22), fill: '#fbbf24' }] },
    { c: 'Naturaleza', n: 'Nube', kw: 'nube clima cielo', p: [{ d: _rc(30, 56, 48, 18, 9), fill: '#bae6fd' }, { d: _c(40, 56, 16), fill: '#bae6fd' }, { d: _c(58, 52, 20), fill: '#bae6fd' }, { d: _c(70, 58, 13), fill: '#bae6fd' }] },
    { c: 'Naturaleza', n: 'Árbol', kw: 'arbol planta bosque naturaleza', p: [{ d: _rc(45, 60, 10, 26), fill: '#92400e' }, { d: _c(50, 42, 24), fill: '#22c55e' }, { d: _c(36, 52, 15), fill: '#16a34a' }, { d: _c(64, 52, 15), fill: '#16a34a' }] },
    { c: 'Naturaleza', n: 'Flor', kw: 'flor primavera naturaleza', p: _flor() },
    { c: 'Naturaleza', n: 'Hoja', kw: 'hoja planta', p: [{ d: 'M50 16C72 28 72 62 50 84C28 62 28 28 50 16Z', fill: '#22c55e' }, { d: 'M50 24L50 76', fill: 'none', stroke: '#15803d', sw: 3 }] },
    { c: 'Naturaleza', n: 'Gota', kw: 'gota agua lluvia', p: [{ d: 'M50 16C66 40 72 52 72 62a22 22 0 1 1 -44 0C28 52 34 40 50 16Z', fill: '#38bdf8' }] },
    { c: 'Formas', n: 'Flecha', kw: 'flecha direccion derecha', p: [{ d: _pl([[20, 42], [58, 42], [58, 30], [82, 50], [58, 70], [58, 58], [20, 58]]), fill: '#6366f1' }] },
    { c: 'Formas', n: 'Visto', kw: 'check visto correcto bien ok', p: [{ d: 'M24 52L44 72L80 28', fill: 'none', stroke: '#22c55e', sw: 12 }] },
    { c: 'Formas', n: 'Corazón', kw: 'corazon amor', p: [{ d: 'M50 82C18 58 20 28 40 28C48 28 50 38 50 40C50 38 52 28 60 28C80 28 82 58 50 82Z', fill: '#ef4444' }] },
    { c: 'Formas', n: 'Rayo', kw: 'rayo energia idea', p: [{ d: _pl([[54, 14], [30, 56], [46, 56], [42, 86], [72, 40], [54, 40]]), fill: '#f59e0b' }] },
    { c: 'Estímulo', n: 'Estrella', kw: 'estrella premio excelente', p: [{ d: _star(50, 50, 32, 14), fill: '#fbbf24' }, { d: _star(50, 50, 16, 7), fill: '#fde68a' }] },
    { c: 'Estímulo', n: 'Carita', kw: 'carita feliz sonrisa emoji', p: [{ d: _c(50, 50, 32), fill: '#fde047' }, { d: _c(40, 44, 4), fill: '#1f2937' }, { d: _c(60, 44, 4), fill: '#1f2937' }, { d: 'M36 58Q50 74 64 58', fill: 'none', stroke: '#1f2937', sw: 5 }] },
    { c: 'Estímulo', n: 'Medalla', kw: 'medalla ganador logro premio', p: [{ d: _pl([[38, 18], [50, 46], [44, 48], [32, 22]]), fill: '#ef4444' }, { d: _pl([[62, 18], [68, 22], [56, 48], [50, 46]]), fill: '#3b82f6' }, { d: _c(50, 60, 22), fill: '#fbbf24' }, { d: _c(50, 60, 14), fill: '#fde68a' }, { d: _star(50, 60, 9, 4), fill: '#f59e0b' }] },
    { c: 'Estímulo', n: 'Banderín', kw: 'banderin banner cartel excelente aviso', p: [{ d: _pl([[20, 40], [12, 51], [20, 62]]), fill: '#7c3aed' }, { d: _pl([[80, 40], [88, 51], [80, 62]]), fill: '#7c3aed' }, { d: _rc(20, 38, 60, 26, 6), fill: '#8b5cf6' }] }
  ];
  const svgThumb = (r, px = 46) => { let s = `<svg viewBox="0 0 100 100" width="${px}" height="${px}" xmlns="http://www.w3.org/2000/svg">`; for (const pa of r.p) s += `<path d="${pa.d}" fill="${pa.fill || 'none'}"${pa.stroke ? ` stroke="${pa.stroke}" stroke-width="${pa.sw || 2}" stroke-linecap="round" stroke-linejoin="round"` : ''}/>`; return s + '</svg>'; };
  function objPaint(g, o) {
    g.save(); g.globalAlpha = o.alpha != null ? o.alpha : 1; g.strokeStyle = o.color || '#000'; g.fillStyle = o.color || '#000'; g.lineWidth = o.width || 2; g.lineCap = 'round'; g.lineJoin = 'round';
    if (o.t === 'path') {
      const pts = o.pts || [];
      if (window.PerfectFreehand && pts.length > 1) { // trazo natural (grosor variable), como en papel
        const out = window.PerfectFreehand.getStroke(pts.map(p => [p.x, p.y]), { size: (o.width || 3) * 2.1, thinning: 0.62, smoothing: 0.5, streamline: 0.5, simulatePressure: true });
        if (out.length) { g.beginPath(); g.moveTo(out[0][0], out[0][1]); for (let i = 1; i < out.length; i++) g.lineTo(out[i][0], out[i][1]); g.closePath(); g.fill(); }
      } else { g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)); g.stroke(); }
    }
    else if (o.t === 'line' || o.t === 'arrow') { g.beginPath(); g.moveTo(o.x1, o.y1); g.lineTo(o.x2, o.y2); g.stroke(); if (o.t === 'arrow') { const a = Math.atan2(o.y2 - o.y1, o.x2 - o.x1), L = 12 + (o.width || 2) * 1.5; g.beginPath(); g.moveTo(o.x2, o.y2); g.lineTo(o.x2 - L * Math.cos(a - .4), o.y2 - L * Math.sin(a - .4)); g.moveTo(o.x2, o.y2); g.lineTo(o.x2 - L * Math.cos(a + .4), o.y2 - L * Math.sin(a + .4)); g.stroke(); } }
    else if (o.t === 'rect') { if (o.fill) g.fillRect(o.x, o.y, o.w, o.h); g.strokeRect(o.x, o.y, o.w, o.h); }
    else if (o.t === 'ellipse') { g.beginPath(); g.ellipse(o.x + o.w / 2, o.y + o.h / 2, Math.abs(o.w / 2), Math.abs(o.h / 2), 0, 0, 7); if (o.fill) g.fill(); g.stroke(); }
    else if (o.t === 'triangle') { g.beginPath(); g.moveTo(o.x + o.w / 2, o.y); g.lineTo(o.x, o.y + o.h); g.lineTo(o.x + o.w, o.y + o.h); g.closePath(); if (o.fill) g.fill(); g.stroke(); }
    else if (o.t === 'rrect') { rrr(g, o.x, o.y, o.w, o.h, Math.min(o.r || 24, o.w / 2, o.h / 2)); if (o.fill) g.fill(); g.stroke(); }
    else if (o.t === 'star') { starPath(g, o.x + o.w / 2, o.y + o.h / 2, o.w / 2, o.h / 2, o.picos || 5); if (o.fill) g.fill(); g.stroke(); }
    else if (o.t === 'heart') { heartPath(g, o.x, o.y, o.w, o.h); if (o.fill) g.fill(); g.stroke(); }
    else if (o.t === 'bubble') { bubblePath(g, o.x, o.y, o.w, o.h); if (o.fill) g.fill(); g.stroke(); }
    else if (o.t === 'text') { pintaTexto(g, o); }
    else if (o.t === 'note') { g.fillStyle = o.color || '#fde68a'; g.shadowColor = 'rgba(0,0,0,.15)'; g.shadowBlur = 8; g.shadowOffsetY = 3; rrr(g, o.x, o.y, o.w, o.h, 10); g.fill(); g.shadowColor = 'transparent'; g.fillStyle = '#1f2937'; g.font = '16px Arial, sans-serif'; g.textBaseline = 'top'; wrapTxt(g, o.text || '', o.x + 10, o.y + 10, o.w - 20, 20); }
    else if (o.t === 'svg' && o.paths) { const vb = o.vb || [0, 0, 100, 100]; g.translate(o.x, o.y); g.scale(o.w / vb[2], o.h / vb[3]); g.translate(-vb[0], -vb[1]); for (const pa of o.paths) { const p2 = new Path2D(pa.d); if (pa.fill && pa.fill !== 'none') { g.fillStyle = pa.fill; g.fill(p2); } if (pa.stroke) { g.strokeStyle = pa.stroke; g.lineWidth = pa.sw || 2; g.stroke(p2); } } }
    else if (o.t === 'image' && o._img) { try { if (o.filtro) { g.filter = filtroCss(o.filtro); g.drawImage(o._img, o.x, o.y, o.w, o.h); g.filter = 'none'; } else g.drawImage(o._img, o.x, o.y, o.w, o.h); } catch (e) {} }
    g.restore();
  }

  // estilos propios (una sola vez)
  function estilos() {
    if (document.getElementById('tic-css')) return;
    document.head.appendChild(el('style', { id: 'tic-css' }, `
.tic-hub{max-width:980px}
.tic-cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:14px;margin:14px 0}
.tic-card{border:1px solid #e5e7eb;border-radius:18px;padding:20px;cursor:pointer;background:#fff;transition:.15s;display:flex;flex-direction:column;gap:6px}
.tic-card:hover{transform:translateY(-2px);box-shadow:0 10px 30px -14px rgba(2,132,199,.5);border-color:#7dd3fc}
.tic-card .ic{font-size:40px}
.tic-card b{font-size:17px}
.tic-card small{color:#64748b}
.tic-list{display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:12px;margin-top:8px}
.tic-mini{border:1px solid #e5e7eb;border-radius:14px;overflow:hidden;background:#fff;cursor:pointer;transition:.15s}
.tic-mini:hover{border-color:#7dd3fc;transform:translateY(-2px)}
.tic-mini .th{height:104px;background:#f1f5f9 center/cover no-repeat;display:grid;place-items:center;color:#94a3b8;font-size:30px}
.tic-mini .bo{padding:8px 10px}
.tic-mini .bo b{font-size:13px;display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.tic-mini .bo small{color:#94a3b8;font-size:11px}
/* editor a pantalla completa */
.tic-ed{position:fixed;inset:0;height:100vh;height:100dvh;max-height:100dvh;overflow:hidden;z-index:4000;background:#eef2f6;display:flex;flex-direction:column;touch-action:none;-webkit-user-select:none;user-select:none}
.tic-bar{display:flex;align-items:center;gap:6px;padding:8px 10px;background:#fff;border-bottom:1px solid #e5e7eb;flex-wrap:wrap}
.tic-bar .sep{width:1px;height:26px;background:#e5e7eb;margin:0 2px}
.tic-tool{width:40px;height:40px;border:1px solid transparent;border-radius:11px;background:#f1f5f9;cursor:pointer;font-size:19px;display:grid;place-items:center;line-height:1}
.tic-tool:hover{background:#e2e8f0}
.tic-tool.on{background:#0284c7;color:#fff}
.tic-bar input[type=color]{width:34px;height:34px;border:none;background:none;cursor:pointer;padding:0}
.tic-bar .ti{font-weight:700;border:1px solid #e5e7eb;border-radius:9px;padding:7px 10px;max-width:190px;min-width:120px}
.tic-bar .btn2{border:1px solid #e5e7eb;background:#fff;border-radius:10px;padding:8px 12px;cursor:pointer;font-weight:700;font-size:14px}
.tic-bar .btn2.pri{background:#0284c7;color:#fff;border-color:#0284c7}
.tic-bar .btn2:hover{filter:brightness(.97)}
.tic-stage{flex:1;min-height:0;min-width:0;position:relative;overflow:hidden}
.tic-canvas{position:absolute;inset:0;width:100%;height:100%;touch-action:none;cursor:crosshair;background:#eef2f6}
@media (max-width:820px){.tic-bar{flex-wrap:nowrap;overflow-x:auto;overflow-y:hidden;-webkit-overflow-scrolling:touch}.tic-bar::-webkit-scrollbar{height:0}.tic-bar>*{flex:0 0 auto}.tic-bar .ti{min-width:80px;max-width:120px}}
.tic-side{position:absolute;top:10px;right:10px;width:250px;max-height:calc(100% - 20px);overflow:auto;background:#fff;border:1px solid #e5e7eb;border-radius:14px;box-shadow:0 10px 30px -14px rgba(0,0,0,.3);padding:12px;font-size:14px}
.tic-side h4{margin:4px 0 8px;font-size:14px}
.tic-grid{display:grid;grid-template-columns:1fr 1fr;gap:7px}
.tic-chip{border:1px solid #e5e7eb;border-radius:9px;padding:8px;cursor:pointer;text-align:center;font-size:12.5px;background:#f8fafc}
.tic-chip:hover{border-color:#7dd3fc}
.tic-chip.on{background:#0284c7;color:#fff;border-color:#0284c7}
.tic-side textarea{width:100%;border:1px solid #e5e7eb;border-radius:9px;padding:8px;font:inherit;resize:vertical;min-height:62px}
.tic-side .btn2{width:100%;border:1px solid #0284c7;background:#0284c7;color:#fff;border-radius:9px;padding:9px;cursor:pointer;font-weight:700;margin-top:7px}
.tic-side .btn2.sec{background:#fff;color:#0284c7}
.tic-side-cab{position:sticky;top:0;z-index:3;display:flex;align-items:center;justify-content:space-between;gap:8px;margin:-12px -12px 6px;padding:8px 8px 6px;background:#fff;border-radius:14px 14px 0 0;border-bottom:1px solid #f1f5f9}
.tic-side-cab b{font-size:13px;color:#64748b;padding-left:4px}
.tic-side-x{width:30px;height:30px;border:1px solid #e5e7eb;background:#f1f5f9;border-radius:9px;cursor:pointer;font-size:15px;font-weight:700;color:#334155;line-height:1;flex:none}
.tic-side-x:hover{background:#e2e8f0}
.tic-float{position:absolute;left:10px;bottom:10px;display:flex;gap:6px;background:#fff;border:1px solid #e5e7eb;border-radius:12px;padding:5px}
.tic-float button{width:34px;height:34px;border:none;background:#f1f5f9;border-radius:8px;cursor:pointer;font-size:16px}
.tic-edit-in{position:absolute;z-index:5;border:2px solid #0284c7;border-radius:6px;padding:2px 4px;font-family:inherit;outline:none;background:rgba(255,255,255,.95);min-width:40px}
.tic-pal{display:flex;gap:3px;align-items:center;flex-wrap:wrap;max-width:200px}
.tic-sw{width:22px;height:22px;border-radius:6px;border:2px solid #fff;box-shadow:0 0 0 1px #cbd5e1;cursor:pointer;padding:0;transition:.12s}
.tic-sw:hover{transform:scale(1.18)}
.tic-bar{background:linear-gradient(#ffffff,#f1f5f9)}
.tic-bar .btn2.pri{background:linear-gradient(135deg,#0ea5e9,#2563eb);border-color:#0284c7;box-shadow:0 2px 8px -2px rgba(37,99,235,.5)}
.tic-tool.on{background:linear-gradient(135deg,#0ea5e9,#2563eb)}
.tic-card:nth-child(1){background:linear-gradient(135deg,#eff6ff,#e0f2fe)}
.tic-card:nth-child(2){background:linear-gradient(135deg,#faf5ff,#fce7f3)}
.tic-card:nth-child(3){background:linear-gradient(135deg,#ecfeff,#f0fdfa)}
.tic-chip.on{background:linear-gradient(135deg,#0ea5e9,#2563eb)}
.tic-font{border:1px solid #e5e7eb;border-radius:9px;padding:7px 6px;font-size:13px;background:#fff;cursor:pointer;max-width:96px}
@media(max-width:680px){.tic-side{width:200px}.tic-tool{width:36px;height:36px;font-size:17px}}
`));
  }

  // ================= HUB =================
  async function montar(M, ctx) {
    CTX = ctx; estilos();
    M.innerHTML = `<div class="tic-hub">
      <div class="fila entre"><h2>🧰 Herramientas TIC para docente</h2><button class="btn sm" data-tour-tic>🎓 Aprende a usarlo</button></div>
      <p class="muted" style="margin-top:-6px">Crea, dibuja y diseña para tus clases. <b>Gratis</b>, funciona en celular, tablet y PC, y se guarda solo.</p>
      <div id="ticIA" style="display:none"></div>
      <div class="tic-cards">
        <div class="tic-card" data-abrir="pizarra"><div class="ic">🪄</div><b>Pizarra Mágica</b><small>Dibuja, escribe y explica. Fondos, figuras, imágenes y exporta a PNG/PDF.</small></div>
        <div class="tic-card" data-abrir="diseno"><div class="ic">🎨</div><b>ProfeCrea Studio · Estudio de diseño</b><small>Carteles, diplomas, horarios y portadas. Capas, opacidad, marca de agua PROFETOK, tamaños para redes y exporta PNG, SVG y PDF. Como Canva, gratis y dentro de ProfeTok.</small></div>
        <div class="tic-card" data-asis><div class="ic">🤖</div><b>Asistente Libretín 🎤</b><small>Háblale por el micrófono o escríbele: sesiones, exámenes, ideas y dudas. Te responde hablando.</small></div>
        <div class="tic-card" data-muro><div class="ic">📌</div><b>Muro Digital</b><small>Tablero de tarjetas (como Padlet) con texto, color e imágenes. Compártelo por un enlace.</small></div>
        <div class="tic-card" data-presenta><div class="ic">📊</div><b>Presentaciones</b><small>Dale un tema y Libretín arma las diapositivas listas para proyectar, descargar o imprimir.</small></div>
        <div class="tic-card" data-cancion><div class="ic">🎵</div><b>Música educativa</b><small>Libretín escribe la letra y el estilo de una canción; la creas en Suno con tu cuenta.</small></div>
        <div class="tic-card" data-ext="https://www.canva.com/"><div class="ic">🖌️</div><b>Canva ↗</b><small>Diseño gráfico avanzado: fichas, infografías y presentaciones. Se abre en una pestaña nueva con tu cuenta de Canva; tu trabajo en ProfeTok no se pierde.</small></div>
        <div class="tic-card" data-ext="https://www.capcut.com/"><div class="ic">🎬</div><b>CapCut ↗</b><small>Edición de video para clase: reels, tutoriales y material audiovisual. Se abre en una pestaña nueva con tu cuenta de CapCut.</small></div>
      </div>
      <h3 style="margin-top:18px">⏱️ Herramientas de aula</h3>
      <p class="muted" style="margin-top:-6px">Para el día a día en clase. <b>Gratis.</b></p>
      <div class="tic-cards">
        <div class="tic-card" data-aula="temporizador"><div class="ic">⏱️</div><b>Temporizador</b><small>Cuenta regresiva y cronómetro gigantes para la pizarra.</small></div>
        <div class="tic-card" data-aula="ruleta"><div class="ic">🎡</div><b>Ruleta de nombres</b><small>Elige un alumno al azar. Guarda tu lista.</small></div>
        <div class="tic-card" data-aula="grupos"><div class="ic">👥</div><b>Armar grupos</b><small>Divide a la clase en equipos al azar.</small></div>
        <div class="tic-card" data-aula="dados"><div class="ic">🎲</div><b>Dado y moneda</b><small>Para dinámicas y sorteos rápidos.</small></div>
        <div class="tic-card" data-aula="semaforo"><div class="ic">🔇</div><b>Semáforo del ruido</b><small>Mide el volumen del aula con el micrófono.</small></div>
        <div class="tic-card" data-aula="puntos"><div class="ic">⭐</div><b>Puntos de la clase</b><small>Premia con estrellitas a cada alumno (como ClassDojo). Trae tu lista real y se guarda sola.</small></div>
        <div class="tic-card" data-aula="qr"><div class="ic">🔳</div><b>Generador de QR</b><small>Convierte un enlace o texto en un QR para proyectar o imprimir. Gratis y al instante.</small></div>
        <div class="tic-card" data-aula="lector"><div class="ic">🔊</div><b>Lector por voz</b><small>Escribe un texto y Libretín lo lee en voz alta. Ideal para instrucciones o dictados.</small></div>
        <div class="tic-card" data-puntero><div class="ic">🖊️</div><b>Puntero · Anotar pantalla</b><small>Dibuja sobre la pantalla: lápiz, flechas, figuras y texto. Ideal para explicar o proyectar.</small></div>
      </div>
      <h3 style="margin-top:18px">🗂️ Mis trabajos</h3>
      <div id="ticList" class="tic-list"><div class="muted small">Cargando…</div></div>
    </div>`;
    M.querySelectorAll('[data-abrir]').forEach(c => c.onclick = () => abrirEditor(c.dataset.abrir));
    M.querySelectorAll('[data-ext]').forEach(c => c.onclick = () => window.open(c.dataset.ext, '_blank', 'noopener')); // Canva, CapCut: apps externas en pestaña nueva con su propia sesión
    M.querySelector('[data-asis]').onclick = () => { if (window.LIBRETIN && window.LIBRETIN.chat) window.LIBRETIN.chat({ api: CTX.api, nombre: (CTX.YO && CTX.YO.usuario && CTX.YO.usuario.nombre) || '' }); else abrirEditor('pizarra', null, true); };
    M.querySelectorAll('[data-aula]').forEach(c => c.onclick = () => { const f = window.HAULA && window.HAULA[c.dataset.aula]; if (f) f({ api: CTX.api }); else toast('Cargando…'); });
    M.querySelector('[data-puntero]').onclick = () => { if (window.PUNTERO) window.PUNTERO.abrir(); else toast('Cargando…'); };
    M.querySelector('[data-muro]').onclick = () => { if (window.MURO) window.MURO.abrir({ api: CTX.api, toast: CTX.toast, nombre: (CTX.YO && CTX.YO.usuario && CTX.YO.usuario.nombre) || '' }); else toast('Cargando…'); };
    M.querySelector('[data-presenta]').onclick = () => { if (window.TICMAS && window.TICMAS.presenta) window.TICMAS.presenta({ api: CTX.api, toast: CTX.toast, YO: CTX.YO, TOK: CTX.TOK }); else toast('Cargando…'); };
    M.querySelector('[data-cancion]').onclick = () => { if (window.TICMAS && window.TICMAS.cancion) window.TICMAS.cancion({ api: CTX.api, toast: CTX.toast }); else toast('Cargando…'); };
    // 🧭 Si llegamos desde el Centro de Herramientas con una herramienta elegida, la abrimos sola.
    try { const _ct = sessionStorage.getItem('centro_tool'); if (_ct) { sessionStorage.removeItem('centro_tool');
      const _m = { pizarra: '[data-abrir="pizarra"]', diseno: '[data-abrir="diseno"]', asistente: '[data-asis]', muro: '[data-muro]', presenta: '[data-presenta]', cancion: '[data-cancion]', puntero: '[data-puntero]' };
      const _sel = _ct.indexOf('aula:') === 0 ? '[data-aula="' + _ct.slice(5).replace(/[^a-z]/g, '') + '"]' : _m[_ct];
      const _el = _sel && M.querySelector(_sel); if (_el) setTimeout(function () { _el.click(); }, 80); } } catch (e) {}
    const bt = M.querySelector('[data-tour-tic]'); if (bt) bt.onclick = () => {
      if (!window.LIBRETIN) return;
      const nombre = (CTX.YO && CTX.YO.usuario && CTX.YO.usuario.nombre) || '';
      const cerrarOv = s => { document.querySelectorAll(s).forEach(e => e.remove()); document.body.style.overflow = ''; };
      window.LIBRETIN.tour([
        { titulo: '¡Hola, profe! 👋', texto: 'Soy Libretín, tu asistente. Te voy a mostrar una por una tus Herramientas TIC: para qué sirve cada una y cómo la usas en clase. Todas son gratis y funcionan en tu celular, tu tablet y tu computadora. Relájate, que yo te explico; el recorrido avanza solito.' },
        { sel: '[data-abrir="pizarra"]', titulo: '🪄 Pizarra Mágica', texto: 'Esta es tu pizarra para explicar en clase. Dibujas a mano, escribes, pones figuras, flechas, imágenes y fondos de colores. Trae plantillas listas para empezar rápido, y cuando terminas la guardas o la exportas a imagen o PDF para imprimirla o compartirla con tus alumnos.' },
        { sel: '[data-abrir="diseno"]', titulo: '🎨 ProfeCrea', texto: 'ProfeCrea es tu estudio de diseño gratis, como Canva pero dentro de ProfeTok. Crea diplomas, carteles, horarios y portadas con cientos de plantillas listas. Y si no sabes por dónde empezar, me escribes un tema y yo te armo el diseño completo, con sus textos y colores.' },
        { titulo: '📊 Presentaciones', texto: 'Mira: aquí solo escribes un tema, por ejemplo el ciclo del agua para tercer grado, y yo te armo las diapositivas completas, ordenadas y con íconos. Las proyectas a pantalla completa en clase, las descargas o las imprimes. Te ahorro toda la tarde preparando la clase.', al: () => { try { window.TICMAS && window.TICMAS.presenta({ api: CTX.api, toast: CTX.toast }); } catch (e) {} }, fin: () => cerrarOv('.tx-ov,.tx-deck') },
        { titulo: '🎵 Música educativa', texto: 'Con esta herramienta hago canciones para enseñar. Me das el tema, como las vocales o las tablas de multiplicar, y yo escribo la letra y el estilo; luego la creas en Suno con tu cuenta. Una canción pegajosa hace que tus alumnos aprendan jugando y no se olviden.', al: () => { try { window.TICMAS && window.TICMAS.cancion({ api: CTX.api, toast: CTX.toast }); } catch (e) {} }, fin: () => cerrarOv('.tx-ov,.tx-deck') },
        { sel: '[data-muro]', titulo: '📌 Muro Digital', texto: 'El Muro es un tablero de tarjetas, como Padlet. Pegas notas con texto, color e imágenes, y lo compartes con un enlace por WhatsApp para que tus alumnos o las familias también pongan sus tarjetas. Es perfecto para una lluvia de ideas o para trabajos en grupo.' },
        { sel: '[data-aula="ruleta"]', titulo: '🎡 Herramientas de aula', texto: 'Aquí tienes ayudas para el día a día: un temporizador gigante, una ruleta que elige un alumno al azar de tu lista, armar grupos, dado y moneda, y el semáforo del ruido. Son esos detalles que hacen tu clase más dinámica, divertida y ordenada.' },
        { sel: '[data-aula="puntos"]', titulo: '⭐ Puntos de la clase', texto: 'Esto es como ClassDojo, pero gratis y dentro de ProfeTok. Trae tu lista real de alumnos y les das estrellitas por participar o portarse bien; se ordenan solos y todo se guarda. Es ideal para premiar y motivar a tu clase.' },
        { sel: '[data-aula="qr"]', titulo: '🔳 Generador de QR', texto: 'Escribe un enlace o un texto y te armo un código QR al instante, para proyectarlo o imprimirlo. Perfecto para que tus alumnos o las familias entren a un formulario, un video o tu Muro Digital con solo apuntar la cámara.' },
        { sel: '[data-aula="lector"]', titulo: '🔊 Lector por voz', texto: 'Escribes un texto y yo lo leo en voz alta, con velocidad que tú eliges. Sirve para dictados, para dar instrucciones mientras haces otra cosa, o para apoyar a los alumnos que todavía están aprendiendo a leer.' },
        { titulo: '🤖 ¡Y este soy yo!', texto: 'Soy tu asistente Libretín. Tócame el micrófono y háblame como a un colega: pídeme una sesión de aprendizaje, un examen con respuestas, una rúbrica, ideas para motivar o cualquier duda, y te respondo al instante y con mi voz. Estoy para ahorrarte tiempo todos los días.', al: () => { try { window.LIBRETIN.chat({ api: CTX.api, nombre }); } catch (e) {} }, fin: () => cerrarOv('.lc-ov') },
        { titulo: '¡Eso es todo, profe! 🎉', texto: 'Ya conoces tus Herramientas TIC. Toca cualquier tarjeta y empieza a usarla; todo se guarda solo. Y recuerda: cuando necesites algo, solo tócame y háblame. ¡Vamos a hacer clases increíbles juntos!' }
      ]);
    };
    cargarLista(M.querySelector('#ticList'));
    pintarTicIA(M);
  }

  // ⚡ Banner «Conecta tu propia IA»: estas herramientas usan el cupo gratis de Gemini del docente.
  // El formulario para conectar vive en «Mi asistente» (#/asistente); aquí mostramos el estado y un acceso.
  async function pintarTicIA(M) {
    const box = M.querySelector('#ticIA'); if (!box) return;
    let S; try { S = await api('tic/ia-estado'); } catch (e) { return; }
    if (!box.isConnected) return;
    box.style.cssText = 'display:block;margin:4px 0 2px;padding:10px 12px;border-radius:12px;background:linear-gradient(135deg,#f0fdf4,#e0f2fe);border:1px solid #bbf7d0';
    box.innerHTML = `<div class="fila entre" style="gap:10px;flex-wrap:wrap"><div style="flex:1;min-width:190px"><b>⚡ ${S.conectada ? 'Tu IA está conectada' : 'Conecta tu propia IA (gratis)'}</b><div class="small muted">${S.conectada ? `Estas herramientas y Libretín usan <b>tu</b> cupo gratis de Gemini (clave ····${esc(S.cola || '')}).` : 'Con tu clave <b>gratis</b> de Google Gemini, estas herramientas y Libretín usan <b>tu</b> cupo, sin gastar las consultas de tu plan.'}</div></div><button class="btn sm" data-iair>${S.conectada ? '⚙️ Gestionar' : '🔌 Conectar'}</button></div>`;
    const b = box.querySelector('[data-iair]'); if (b) b.onclick = () => { location.hash = '#/asistente'; };
  }

  async function cargarLista(cont) {
    try {
      const { items } = await api('tic/pizarras');
      if (!cont.isConnected) return;
      if (!items.length) { cont.innerHTML = '<div class="muted small">Aún no tienes trabajos. ¡Crea tu primera pizarra! 🪄</div>'; return; }
      cont.innerHTML = '';
      for (const it of items) {
        const card = el('div', { className: 'tic-mini' }, `<div class="th">${it.tipo === 'diseno' ? '🎨' : '🪄'}</div><div class="bo"><b>${esc(it.titulo)}</b><small>${it.tipo === 'diseno' ? 'Diseño' : 'Pizarra'} · ${fecha(it.actualizado)}</small></div><button class="tic-mini-del" title="Borrar" aria-label="Borrar" style="position:absolute;top:6px;right:6px;background:#fff;border:1px solid #e5e7eb;border-radius:8px;cursor:pointer;font-size:14px;line-height:1;padding:4px 7px;opacity:.75">🗑</button>`);
        card.style.position = 'relative';
        card.onclick = () => abrirEditor(it.tipo, it.id);
        card.querySelector('.tic-mini-del').onclick = async e => {
          e.stopPropagation(); // no abrir el editor al borrar
          if (!confirm(`¿Borrar «${it.titulo}»? No se puede deshacer.`)) return;
          try { await api('tic/borrar', { id: it.id }); card.remove(); toast('🗑 Borrado'); if (!cont.querySelector('.tic-mini')) cont.innerHTML = '<div class="muted small">Aún no tienes trabajos. ¡Crea tu primera pizarra! 🪄</div>'; }
          catch (err) { toast('⚠️ ' + (err.message || err)); }
        };
        cont.appendChild(card);
      }
    } catch (e) { if (cont.isConnected) cont.innerHTML = '<div class="muted small">No se pudo cargar.</div>'; }
  }
  const fecha = s => { try { return new Date(s).toLocaleDateString('es-PE', { day: '2-digit', month: 'short' }); } catch (e) { return ''; } };

  // ================= EDITOR =================
  function abrirEditor(tipo, id, abrirAsistente, colabTok) {
    const diseno = tipo === 'diseno';
    const esInvitado = !!colabTok; // abierto desde un enlace compartido (alumno, sin cuenta)
    const S = {
      id: id || null, tipo: diseno ? 'diseno' : 'pizarra', titulo: diseno ? 'Mi diseño' : 'Mi pizarra',
      bg: diseno ? 'blanco' : 'blanco', bgColor: '#ffffff', W: diseno ? 1080 : 1280, H: diseno ? 1080 : 800,
      objs: [], tool: 'pen', color: diseno ? '#0f172a' : '#e11d48', width: 4, size: 32, fill: false, font: 'Arial, sans-serif', bold: false,
      view: { s: 1, x: 0, y: 0 }, sel: -1, undo: [], redo: [], noteIdx: 0,
      marca: { on: diseno, texto: 'PROFETOK', pos: 'br', tam: 3, op: 0.5 }, alpha: 1, dirty: false
    };
    let autosaveT = null;

    const root = el('div', { className: 'tic-ed' });
    document.body.appendChild(root);
    document.body.style.overflow = 'hidden';

    // --- barra superior ---
    const tools = diseno
      ? [['select', '➚', 'Seleccionar'], ['text', '🅰️', 'Texto'], ['rect', '▭', 'Rectángulo'], ['rrect', '▢', 'Caja redondeada'], ['ellipse', '⬭', 'Círculo'], ['triangle', '🔺', 'Triángulo'], ['star', '⭐', 'Estrella'], ['heart', '❤️', 'Corazón'], ['bubble', '💬', 'Globo de diálogo'], ['line', '╱', 'Línea'], ['arrow', '↗', 'Flecha'], ['pen', '✏️', 'Lápiz'], ['image', '🖼️', 'Imagen'], ['note', '🗒️', 'Nota'], ['hand', '✋', 'Mover lienzo']]
      : [['select', '➚', 'Seleccionar'], ['pen', '✏️', 'Lápiz'], ['marker', '🖊️', 'Marcador'], ['highlighter', '🖍️', 'Resaltador'], ['eraser', '🧽', 'Borrador'], ['line', '╱', 'Línea'], ['arrow', '↗', 'Flecha'], ['rect', '▭', 'Rectángulo'], ['ellipse', '⬭', 'Círculo'], ['triangle', '🔺', 'Triángulo'], ['text', '🅰️', 'Texto'], ['note', '🗒️', 'Nota'], ['image', '🖼️', 'Imagen'], ['hand', '✋', 'Mover']];
    const bar = el('div', { className: 'tic-bar' });
    bar.appendChild(btn2('‹ Salir', () => cerrar()));
    bar.appendChild(sep());
    const titIn = el('input', { className: 'ti', value: S.titulo, title: 'Título' });
    titIn_onchange(titIn, S); bar.appendChild(titIn);
    bar.appendChild(sep());
    const toolBtns = {};
    for (const [k, ic, t] of tools) { const b = el('button', { className: 'tic-tool', title: t, textContent: ic }); b.onclick = () => setTool(k); toolBtns[k] = b; bar.appendChild(b); }
    bar.appendChild(sep());
    const colorIn = el('input', { type: 'color', value: S.color, title: 'Color personalizado' }); colorIn.oninput = () => { S.color = colorIn.value; applySel('color'); }; bar.appendChild(colorIn);
    const pal = el('div', { className: 'tic-pal' }); for (const col of PALETA) { const sw = el('button', { className: 'tic-sw', title: col }); sw.style.background = col; sw.onclick = () => { S.color = col; colorIn.value = col; applySel('color'); }; pal.appendChild(sw); } bar.appendChild(pal);
    const widthIn = el('input', { type: 'range', min: 1, max: 40, value: S.width, title: 'Grosor', style: 'width:90px' }); widthIn.oninput = () => { S.width = +widthIn.value; applySel('width'); }; bar.appendChild(widthIn);
    const fillBtn = el('button', { className: 'tic-tool', title: 'Relleno', textContent: '🩹' }); fillBtn.onclick = () => { S.fill = !S.fill; fillBtn.classList.toggle('on', S.fill); applySel('fill'); }; bar.appendChild(fillBtn);
    const boldBtn = el('button', { className: 'tic-tool', title: 'Negrita', textContent: 'B', style: 'font-weight:800' }); boldBtn.onclick = () => { S.bold = !S.bold; boldBtn.classList.toggle('on', S.bold); applySel('bold'); }; bar.appendChild(boldBtn);
    const fontSel = el('select', { className: 'tic-font', title: 'Tipo de letra' }); for (const [v, n] of [['Arial, sans-serif', 'Arial'], ['Verdana, sans-serif', 'Verdana'], ['Tahoma, sans-serif', 'Tahoma'], ['Trebuchet MS, sans-serif', 'Trebuchet'], ['Georgia, serif', 'Georgia'], ['Palatino Linotype, Palatino, serif', 'Palatino'], ['Garamond, serif', 'Garamond'], ['Comic Sans MS, cursive', 'Comic'], ['Brush Script MT, cursive', 'Script'], ['Impact, sans-serif', 'Impact'], ['Courier New, monospace', 'Mono']]) fontSel.appendChild(el('option', { value: v, textContent: n })); fontSel.onchange = () => { S.font = fontSel.value; applySel('font'); }; bar.appendChild(fontSel);
    if (diseno) { const opacIn = el('input', { type: 'range', min: 10, max: 100, value: 100, title: 'Opacidad del objeto', style: 'width:80px' }); opacIn.oninput = () => { S.alpha = +opacIn.value / 100; applySel('alpha'); }; bar.appendChild(opacIn); }
    bar.appendChild(sep());
    bar.appendChild(btn2('↶', () => undo(), 'Deshacer'));
    bar.appendChild(btn2('↷', () => redo(), 'Rehacer'));
    bar.appendChild(btn2('🗑', () => { if (S.sel >= 0) { snap(); S.objs.splice(S.sel, 1); S.sel = -1; draw(); } }, 'Borrar seleccionado'));
    if (diseno) bar.appendChild(btn2('⧉', () => duplicarSel(), 'Duplicar seleccionado (Ctrl+D)'));
    if (diseno) bar.appendChild(btn2('⊹', () => centrarSel(), 'Centrar en el lienzo'));
    bar.appendChild(sep());
    bar.appendChild(btn2('🔷 Formas', () => togglePanel('formas')));
    bar.appendChild(btn2('🎨 Fondos', () => togglePanel('fondos')));
    bar.appendChild(btn2('📑 Plantillas', () => togglePanel('plantillas')));
    bar.appendChild(btn2('😀 Clipart', () => togglePanel('clipart')));
    bar.appendChild(btn2('🧩 Recursos', () => togglePanel('recursos'), 'Dibujos y stickers (se exportan a SVG/PDF)'));
    if (diseno) bar.appendChild(btn2('🗂️ Capas', () => togglePanel('capas'), 'Capas'));
    if (diseno) bar.appendChild(btn2('⬄ Alinear', () => togglePanel('alinear'), 'Alinear al lienzo'));
    if (diseno) bar.appendChild(btn2('✨ Texto', () => togglePanel('texto'), 'Efectos de texto y texto curvo'));
    if (diseno) bar.appendChild(btn2('🎞️ Filtros', () => togglePanel('filtros'), 'Filtros de imagen'));
    if (diseno) bar.appendChild(btn2('🏷️ Marca', () => togglePanel('marca'), 'Marca de agua PROFETOK'));
    if (diseno && !esInvitado) bar.appendChild(btn2('💬 Edita hablando', () => togglePanel('chat'), 'Dile a la IA qué cambiar'));
    if (diseno && !esInvitado) bar.appendChild(btn2('🎨 Mi marca', () => togglePanel('kit'), 'Tu Brand Kit: colores, fuentes y logo'));
    if (diseno && !esInvitado) bar.appendChild(btn2('🖼️ Imagen IA', () => togglePanel('imagen'), 'Crea una imagen describiéndola (gratis, 15 al día)'));
    if (diseno) bar.appendChild(btn2('✂️ Quitar fondo', () => abrirQuitarFondo(), 'Quitar el fondo de la imagen seleccionada'));
    if (!esInvitado) bar.appendChild(btn2(diseno ? '✨ Diseña con IA' : '🤖 Asistente', () => togglePanel('asistente')));
    bar.appendChild(sep());
    bar.appendChild(btn2('⬇ PNG', () => exportar('png'), 'Descargar PNG'));
    if (diseno) bar.appendChild(btn2('⬇ SVG', () => exportar('svg'), 'Descargar SVG (vectorial)'));
    bar.appendChild(btn2('⬇ PDF', () => exportar('pdf'), 'Descargar PDF'));
    if (!esInvitado) bar.appendChild(btn2('💾 Guardar', () => guardar(), 'Guardar', true));
    const guardoChip = el('span', { className: 'tic-guardo' }); guardoChip.style.cssText = 'margin-left:6px;font-size:12px;color:#64748b;white-space:nowrap'; if (diseno && !esInvitado) bar.appendChild(guardoChip);
    const setGuardo = t => { guardoChip.textContent = t; };
    if (!diseno && !esInvitado) bar.appendChild(btn2('🔗 Compartir', () => compartirPiz(), 'Compartir para editar en equipo', true));
    const vivoChip = el('span', { className: 'tic-vivo', title: 'Personas editando ahora mismo' });
    vivoChip.style.cssText = 'display:none;align-items:center;gap:4px;margin-left:6px;padding:4px 10px;border-radius:999px;background:#dcfce7;color:#166534;font-weight:700;font-size:13px;white-space:nowrap';
    bar.appendChild(vivoChip);
    root.appendChild(bar);

    // --- escenario ---
    const stage = el('div', { className: 'tic-stage' });
    const canvas = el('canvas', { className: 'tic-canvas' });
    stage.appendChild(canvas);
    const floats = el('div', { className: 'tic-float' });
    floats.appendChild(fbtn('＋', () => zoom(1.2)));
    floats.appendChild(fbtn('－', () => zoom(1 / 1.2)));
    floats.appendChild(fbtn('⤢', () => ajustar()));
    stage.appendChild(floats);
    root.appendChild(stage);
    const g = canvas.getContext('2d');
    let side = null, panel = '';

    // --- helpers de barra ---
    function sep() { return el('div', { className: 'sep' }); }
    function btn2(txt, fn, title, pri) { const b = el('button', { className: 'btn2' + (pri ? ' pri' : ''), textContent: txt, title: title || txt }); b.onclick = fn; return b; }
    function fbtn(txt, fn) { const b = el('button', { textContent: txt }); b.onclick = fn; return b; }
    function titIn_onchange(input, St) { input.onchange = () => St.titulo = input.value.slice(0, 80) || 'Sin título'; }
    function setTool(k) { S.tool = k; for (const kk in toolBtns) toolBtns[kk].classList.toggle('on', kk === k); canvas.style.cursor = k === 'hand' ? 'grab' : (k === 'select' ? 'default' : 'crosshair'); }
    setTool(S.tool);

    // ---------- resize canvas a DPR ----------
    function resize() {
      // Fijamos la altura del lienzo con JS (pantalla menos la barra): evita bugs de layout en celular.
      const barH = bar.offsetHeight || 0;
      stage.style.height = Math.max(140, window.innerHeight - barH) + 'px';
      const r = stage.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = Math.max(1, Math.min(r.width, window.innerWidth)), h = Math.max(1, Math.min(r.height, window.innerHeight)); // red de seguridad: nunca mayor que la pantalla
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
      g.setTransform(dpr, 0, 0, dpr, 0, 0); draw();
    }
    const ro = new ResizeObserver(resize); ro.observe(stage);

    // ---------- transform lienzo ----------
    const toLocal = (cx, cy) => { const r = canvas.getBoundingClientRect(); return { x: (cx - r.left - S.view.x) / S.view.s, y: (cy - r.top - S.view.y) / S.view.s }; };
    function zoom(f) { S.view.s = Math.max(.2, Math.min(5, S.view.s * f)); draw(); }
    function ajustar() { const r = stage.getBoundingClientRect(), s = Math.min((r.width - 40) / S.W, (r.height - 40) / S.H); S.view.s = s; S.view.x = (r.width - S.W * s) / 2; S.view.y = (r.height - S.H * s) / 2; draw(); }

    // ---------- pintar en pantalla (usa el motor unificado bgFill/objPaint) ----------
    function drawBg() { bgFill(g, S); }
    function drawObj(o, ghost) {
      objPaint(g, o);
      if (!ghost && S.sel >= 0 && S.objs[S.sel] === o) { const bb = bbox(o); g.save(); g.strokeStyle = '#0284c7'; g.setLineDash([5, 4]); g.lineWidth = 1.5 / S.view.s; g.strokeRect(bb.x - 4, bb.y - 4, bb.w + 8, bb.h + 8); g.setLineDash([]); g.fillStyle = '#0284c7'; g.fillRect(bb.x + bb.w, bb.y + bb.h, 10 / S.view.s, 10 / S.view.s); g.restore(); }
    }

    function draw() {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, canvas.width, canvas.height);
      g.save(); g.translate(S.view.x, S.view.y); g.scale(S.view.s, S.view.s);
      g.fillStyle = '#fff'; g.shadowColor = 'rgba(0,0,0,.18)'; g.shadowBlur = 18; g.fillRect(0, 0, S.W, S.H); g.shadowBlur = 0;
      drawBg();
      for (const o of S.objs) if (!o.oculto) drawObj(o);
      if (tempObj) drawObj(tempObj, true);
      dibujarMarca(g, S);
      if (snapGuides.length) { g.save(); g.strokeStyle = '#ec4899'; g.lineWidth = 1 / S.view.s; g.setLineDash([6 / S.view.s, 4 / S.view.s]); for (const gd of snapGuides) { g.beginPath(); if (gd.v != null) { g.moveTo(gd.v, 0); g.lineTo(gd.v, S.H); } else { g.moveTo(0, gd.h); g.lineTo(S.W, gd.h); } g.stroke(); } g.setLineDash([]); g.restore(); }
      g.strokeStyle = '#cbd5e1'; g.lineWidth = 1 / S.view.s; g.strokeRect(0, 0, S.W, S.H);
      g.restore();
    }

    // ---------- bounding box / hit ----------
    function bbox(o) {
      if (o.t === 'path') { const xs = o.pts.map(p => p.x), ys = o.pts.map(p => p.y); const x = Math.min(...xs), y = Math.min(...ys); return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y }; }
      if (o.t === 'line' || o.t === 'arrow') { const x = Math.min(o.x1, o.x2), y = Math.min(o.y1, o.y2); return { x, y, w: Math.abs(o.x2 - o.x1), h: Math.abs(o.y2 - o.y1) }; }
      if (o.t === 'text') { g.font = `${o.size || 28}px ${o.font || 'Arial'}`; const lines = (o.text || '').split('\n'); const w = Math.max(10, ...lines.map(l => g.measureText(l).width)); return { x: o.x, y: o.y, w, h: lines.length * (o.size || 28) * 1.25 }; }
      const x = Math.min(o.x, o.x + o.w), y = Math.min(o.y, o.y + o.h); return { x, y, w: Math.abs(o.w), h: Math.abs(o.h) };
    }
    function hit(p) { for (let i = S.objs.length - 1; i >= 0; i--) { const o = S.objs[i]; if (o.oculto || o.bloq) continue; const b = bbox(o); if (p.x >= b.x - 6 && p.x <= b.x + b.w + 6 && p.y >= b.y - 6 && p.y <= b.y + b.h + 6) return i; } return -1; }
    function onHandle(p) { if (S.sel < 0) return false; const b = bbox(S.objs[S.sel]); return Math.abs(p.x - (b.x + b.w)) < 14 / S.view.s && Math.abs(p.y - (b.y + b.h)) < 14 / S.view.s; }

    // ---------- interacción ----------
    let drawing = false, tempObj = null, start = null, panStart = null, moving = null, resizing = false, snapGuides = [];
    // Engancha el objeto que se mueve a bordes/centros de los demás y del lienzo (umbral ~7px). Devuelve dx/dy ajustados.
    function snapMove(orig, dx, dy) {
      const th = 7 / S.view.s, b = bbox(orig);
      const mX = [b.x + dx, b.x + b.w / 2 + dx, b.x + b.w + dx], mY = [b.y + dy, b.y + b.h / 2 + dy, b.y + b.h + dy];
      const vt = [0, S.W / 2, S.W], ht = [0, S.H / 2, S.H];
      for (let i = 0; i < S.objs.length; i++) { if (i === moving.i || S.objs[i].oculto) continue; const bb = bbox(S.objs[i]); vt.push(bb.x, bb.x + bb.w / 2, bb.x + bb.w); ht.push(bb.y, bb.y + bb.h / 2, bb.y + bb.h); }
      let bX = null, dX = th, bY = null, dY = th;
      for (const m of mX) for (const t of vt) { const d = Math.abs(m - t); if (d < dX) { dX = d; bX = { t, adj: t - m }; } }
      for (const m of mY) for (const t of ht) { const d = Math.abs(m - t); if (d < dY) { dY = d; bY = { t, adj: t - m }; } }
      snapGuides = [];
      if (bX) { dx += bX.adj; snapGuides.push({ v: bX.t }); }
      if (bY) { dy += bY.adj; snapGuides.push({ h: bY.t }); }
      return { dx, dy };
    }
    function snap() { S.undo.push(clone({ a: S.objs, bg: S.bg, bgColor: S.bgColor })); if (S.undo.length > 40) S.undo.shift(); S.redo = []; S.dirty = true; }
    function undo() { if (!S.undo.length) return; S.redo.push(clone({ a: S.objs, bg: S.bg, bgColor: S.bgColor })); const st = S.undo.pop(); restore(st); }
    function redo() { if (!S.redo.length) return; S.undo.push(clone({ a: S.objs, bg: S.bg, bgColor: S.bgColor })); const st = S.redo.pop(); restore(st); }
    function restore(st) { S.objs = st.a; S.bg = st.bg; S.bgColor = st.bgColor; S.sel = -1; S.objs.forEach(o => { if (o.t === 'image' && o.src && !o._img) { const im = new Image(); im.onload = draw; im.src = o.src; o._img = im; } }); draw(); }

    canvas.addEventListener('pointerdown', e => {
      canvas.setPointerCapture(e.pointerId); const p = toLocal(e.clientX, e.clientY);
      if (S.tool === 'hand') { panStart = { x: e.clientX - S.view.x, y: e.clientY - S.view.y }; canvas.style.cursor = 'grabbing'; return; }
      if (S.tool === 'select') {
        if (onHandle(p)) { snap(); resizing = true; return; }
        const i = hit(p); S.sel = i; if (i >= 0) { snap(); moving = { i, dx: p.x, dy: p.y, o: clone(S.objs[i]) }; } draw(); return;
      }
      if (S.tool === 'text' || S.tool === 'note') { editarTexto(p, null); return; }
      if (S.tool === 'image') { insertarImagen(p); return; }
      if (S.tool === 'eraser') { snap(); const i = hit(p); if (i >= 0) S.objs.splice(i, 1); drawing = 'erase'; draw(); return; }
      snap(); drawing = true; start = p;
      if (['pen', 'marker', 'highlighter'].includes(S.tool)) tempObj = { t: 'path', pts: [p], color: S.color, width: S.tool === 'highlighter' ? S.width * 3 : (S.tool === 'marker' ? S.width * 1.6 : S.width), alpha: S.tool === 'highlighter' ? .35 : 1 };
      else tempObj = baseShape(p);
    });
    canvas.addEventListener('pointermove', e => {
      const p = toLocal(e.clientX, e.clientY);
      if (panStart) { S.view.x = e.clientX - panStart.x; S.view.y = e.clientY - panStart.y; draw(); return; }
      if (resizing && S.sel >= 0) { const o = S.objs[S.sel], b = bbox(o); resizeObj(o, p, b); draw(); return; }
      if (moving && S.tool === 'select') { const o = S.objs[moving.i]; const s = snapMove(moving.o, p.x - moving.dx, p.y - moving.dy); moveObj(o, moving.o, s.dx, s.dy); draw(); return; }
      if (!drawing) return;
      if (drawing === 'erase') { const i = hit(p); if (i >= 0) { S.objs.splice(i, 1); draw(); } return; }
      if (tempObj.t === 'path') { tempObj.pts.push(p); } else updateShape(tempObj, start, p);
      draw();
    });
    canvas.addEventListener('pointerup', () => {
      if (panStart) { panStart = null; canvas.style.cursor = 'grab'; }
      if (resizing) { resizing = false; }
      if (moving) { moving = null; snapGuides = []; draw(); }
      if (drawing && drawing !== 'erase' && tempObj) { if (valido(tempObj)) S.objs.push(tempObj); }
      drawing = false; tempObj = null; draw();
    });

    function baseShape(p) { const base = { color: S.color, width: S.width, fill: S.fill }; if (['line', 'arrow'].includes(S.tool)) return { t: S.tool, x1: p.x, y1: p.y, x2: p.x, y2: p.y, ...base }; return { t: S.tool, x: p.x, y: p.y, w: 0, h: 0, ...base }; }
    function updateShape(o, s, p) { if (o.t === 'line' || o.t === 'arrow') { o.x2 = p.x; o.y2 = p.y; } else { o.x = Math.min(s.x, p.x); o.y = Math.min(s.y, p.y); o.w = Math.abs(p.x - s.x); o.h = Math.abs(p.y - s.y); } }
    function valido(o) { if (o.t === 'path') return o.pts.length > 1; if (o.t === 'line' || o.t === 'arrow') return Math.hypot(o.x2 - o.x1, o.y2 - o.y1) > 4; return (o.w > 4 && o.h > 4); }
    function moveObj(o, orig, dx, dy) { if (o.t === 'path') o.pts = orig.pts.map(q => ({ x: q.x + dx, y: q.y + dy })); else if (o.t === 'line' || o.t === 'arrow') { o.x1 = orig.x1 + dx; o.y1 = orig.y1 + dy; o.x2 = orig.x2 + dx; o.y2 = orig.y2 + dy; } else { o.x = orig.x + dx; o.y = orig.y + dy; } }
    function resizeObj(o, p, b) { if (o.t === 'text') { o.size = Math.max(10, (p.y - o.y) / ((o.text || 'A').split('\n').length * 1.25)); } else if (o.t === 'line' || o.t === 'arrow') { o.x2 = p.x; o.y2 = p.y; } else if (o.t === 'path') { const sx = (p.x - b.x) / (b.w || 1), sy = (p.y - b.y) / (b.h || 1); o.pts = o.pts.map(q => ({ x: b.x + (q.x - b.x) * Math.max(.05, sx), y: b.y + (q.y - b.y) * Math.max(.05, sy) })); } else { o.w = Math.max(8, p.x - o.x); o.h = Math.max(8, p.y - o.y); } }
    function applySel(prop) { if (S.sel < 0) return; const o = S.objs[S.sel]; if (o.bloq) return; if (prop === 'color' && o.t !== 'image') o.color = S.color; if (prop === 'width') o.width = S.width; if (prop === 'fill' && 'fill' in o) o.fill = S.fill; if (prop === 'bold' && o.t === 'text') o.bold = S.bold; if (prop === 'font' && o.t === 'text') o.font = S.font; if (prop === 'alpha') o.alpha = S.alpha; S.dirty = true; draw(); }
    // Duplica el objeto seleccionado (lo desplaza un poco y lo deja seleccionado).
    function duplicarSel() { if (S.sel < 0) return; snap(); const o = S.objs[S.sel]; const c = { ...o }; delete c._img; delete c.nombre; const d = 40; if (c.t === 'line' || c.t === 'arrow') { c.x1 = o.x1 + d; c.y1 = o.y1 + d; c.x2 = o.x2 + d; c.y2 = o.y2 + d; } else if (c.t === 'path') { c.pts = (o.pts || []).map(p => ({ x: p.x + d, y: p.y + d })); } else { c.x = (o.x || 0) + d; c.y = (o.y || 0) + d; } if (c.t === 'image' && c.src) { const im = new Image(); im.onload = draw; im.src = c.src; c._img = im; } S.objs.push(c); S.sel = S.objs.length - 1; draw(); }
    // Centra el objeto seleccionado en el lienzo ('h' solo horizontal, 'v' solo vertical, sin arg = ambos).
    function centrarSel(eje) { if (S.sel < 0) return; const o = S.objs[S.sel]; if (o.bloq) return; snap(); const b = bbox(o), orig = { ...o }; if (o.t === 'path') orig.pts = (o.pts || []).map(p => ({ ...p })); let dx = 0, dy = 0; if (eje === 'h' || !eje) dx = (S.W - b.w) / 2 - b.x; if (eje === 'v' || !eje) dy = (S.H - b.h) / 2 - b.y; moveObj(o, orig, dx, dy); S.dirty = true; draw(); }

    // ---------- texto / nota con input flotante ----------
    function editarTexto(p, existente) {
      const esNota = existente ? existente.t === 'note' : S.tool === 'note';
      const input = el(esNota ? 'textarea' : 'input', { className: 'tic-edit-in' });
      const sx = p ? p.x : existente.x, sy = p ? p.y : existente.y;
      input.style.left = (S.view.x + sx * S.view.s) + 'px'; input.style.top = (S.view.y + sy * S.view.s) + 'px';
      input.style.fontSize = ((existente ? existente.size || 28 : S.size) * S.view.s) + 'px';
      input.value = existente ? existente.text || '' : '';
      if (esNota) { input.style.width = '160px'; input.style.height = '90px'; }
      stage.appendChild(input); input.focus();
      const commit = () => {
        const v = input.value; input.remove();
        if (!v.trim()) { draw(); return; }
        snap();
        if (existente) { existente.text = v; }
        else if (esNota) S.objs.push({ t: 'note', x: sx, y: sy, w: 180, h: 120, text: v, color: NOTAS[(S.noteIdx++) % NOTAS.length] });
        else S.objs.push({ t: 'text', x: sx, y: sy, text: v, color: S.color, size: S.size, bold: S.bold, font: S.font });
        draw();
      };
      input.onblur = commit; input.onkeydown = ev => { if (ev.key === 'Enter' && !esNota) { ev.preventDefault(); input.blur(); } if (ev.key === 'Escape') { input.value = existente ? existente.text : ''; input.blur(); } };
    }
    canvas.addEventListener('dblclick', e => { const p = toLocal(e.clientX, e.clientY); const i = hit(p); if (i >= 0 && (S.objs[i].t === 'text' || S.objs[i].t === 'note')) { S.sel = i; editarTexto(null, S.objs[i]); } });

    // ---------- imagen ----------
    function insertarImagen(p) {
      const inp = el('input', { type: 'file', accept: 'image/*' });
      inp.onchange = () => { const f = inp.files[0]; if (!f) return; const rd = new FileReader(); rd.onload = () => { const img = new Image(); img.onload = () => { const max = 1000, sc = Math.min(1, max / Math.max(img.width, img.height)); const cw = Math.round(img.width * sc), ch = Math.round(img.height * sc); const c2 = el('canvas', { width: cw, height: ch }); c2.getContext('2d').drawImage(img, 0, 0, cw, ch); const src = c2.toDataURL('image/jpeg', .72); const im2 = new Image(); im2.onload = () => { snap(); const w = Math.min(cw, S.W * .6), h = w * ch / cw; S.objs.push({ t: 'image', x: (p ? p.x : S.W / 2 - w / 2), y: (p ? p.y : S.H / 2 - h / 2), w, h, src, _img: im2 }); draw(); }; im2.src = src; }; img.src = rd.result; }; rd.readAsDataURL(f); };
      inp.click();
    }

    // ---------- paneles laterales ----------
    function togglePanel(which) {
      if (panel === which && side) { side.remove(); side = null; panel = ''; return; }
      if (side) side.remove(); panel = which; side = el('div', { className: 'tic-side' });
      const TIT = { fondos: '🎨 Fondos', plantillas: '📑 Plantillas', formas: '🔷 Formas', clipart: '😀 Clipart', asistente: diseno ? '✨ Diseña con IA' : '🤖 Asistente', capas: '🗂️ Capas', marca: '🏷️ Marca de agua', chat: '💬 Edita hablando', kit: '🎨 Mi marca', imagen: '🖼️ Imagen con IA', alinear: '⬄ Alinear', texto: '✨ Efectos de texto', filtros: '🎞️ Filtros de imagen', recursos: '🧩 Recursos' };
      const cab = el('div', { className: 'tic-side-cab' }, '<b>' + (TIT[which] || '') + '</b>');
      const x = el('button', { className: 'tic-side-x', textContent: '✕', title: 'Cerrar' }); x.onclick = () => togglePanel(which);
      cab.appendChild(x); side.appendChild(cab);
      stage.appendChild(side);
      (which === 'fondos' ? panelFondos : which === 'plantillas' ? panelPlantillas : which === 'formas' ? panelFormas : which === 'clipart' ? panelClipart : which === 'capas' ? panelCapas : which === 'marca' ? panelMarca : which === 'chat' ? panelChat : which === 'kit' ? panelKit : which === 'imagen' ? panelImagen : which === 'alinear' ? panelAlinear : which === 'texto' ? panelTexto : which === 'filtros' ? panelFiltros : which === 'recursos' ? panelRecursos : panelAsistente)(side);
    }
    // ---------- panel: Formas (inserción de un clic) ----------
    function panelFormas(c) {
      c.innerHTML = '<h4>🔷 Formas</h4><p class="small muted" style="margin:0 0 8px">Toca una para ponerla en el centro. Luego cámbiale el color, el tamaño, el relleno o la opacidad desde la barra de arriba.</p>';
      const grid = el('div', { style: 'display:grid;grid-template-columns:repeat(4,1fr);gap:6px' });
      const col = S.color || '#0284c7', centro = (w, h) => ({ x: Math.round(S.W / 2 - w / 2), y: Math.round(S.H / 2 - h / 2) });
      const FORMAS = [
        ['▭', 'Rectángulo', () => ({ t: 'rect', ...centro(360, 220), w: 360, h: 220, color: col, fill: true, width: 2 })],
        ['▢', 'Caja redonda', () => ({ t: 'rrect', ...centro(360, 220), w: 360, h: 220, r: 36, color: col, fill: true, width: 2 })],
        ['⬭', 'Círculo', () => ({ t: 'ellipse', ...centro(300, 300), w: 300, h: 300, color: col, fill: true, width: 2 })],
        ['○', 'Aro', () => ({ t: 'ellipse', ...centro(300, 300), w: 300, h: 300, color: col, fill: false, width: 12 })],
        ['🔺', 'Triángulo', () => ({ t: 'triangle', ...centro(320, 300), w: 320, h: 300, color: col, fill: true, width: 2 })],
        ['⭐', 'Estrella', () => ({ t: 'star', ...centro(320, 320), w: 320, h: 320, picos: 5, color: col, fill: true, width: 2 })],
        ['✦', 'Destello', () => ({ t: 'star', ...centro(300, 300), w: 300, h: 300, picos: 4, color: col, fill: true, width: 2 })],
        ['❤️', 'Corazón', () => ({ t: 'heart', ...centro(320, 300), w: 320, h: 300, color: '#ef4444', fill: true, width: 2 })],
        ['💬', 'Globo', () => ({ t: 'bubble', ...centro(360, 260), w: 360, h: 260, color: col, fill: true, width: 2 })],
        ['▬', 'Barra', () => ({ t: 'rect', ...centro(520, 90), w: 520, h: 90, color: col, fill: true, width: 2 })],
        ['╱', 'Línea', () => ({ t: 'line', x1: Math.round(S.W / 2 - 180), y1: Math.round(S.H / 2), x2: Math.round(S.W / 2 + 180), y2: Math.round(S.H / 2), color: col, width: 6 })],
        ['↗', 'Flecha', () => ({ t: 'arrow', x1: Math.round(S.W / 2 - 180), y1: Math.round(S.H / 2 + 80), x2: Math.round(S.W / 2 + 180), y2: Math.round(S.H / 2 - 80), color: col, width: 6 })]
      ];
      for (const [ic, t, mk] of FORMAS) { const b = el('button', { title: t, textContent: ic, style: 'font-size:26px;border:1px solid #eef2f6;border-radius:9px;background:#fff;cursor:pointer;padding:8px 0' }); b.onclick = () => { snap(); S.objs.push(mk()); S.sel = S.objs.length - 1; draw(); }; grid.appendChild(b); }
      c.appendChild(grid);
    }
    const CLIPART = ['⭐', '🌟', '🏅', '🏆', '🎖️', '🎓', '📚', '📖', '✏️', '✒️', '🖍️', '📌', '📍', '✅', '❌', '➡️', '⬅️', '🔴', '🟢', '🟡', '🔵', '❤️', '💡', '🔔', '🎉', '🎈', '🌈', '☀️', '🍎', '🧠', '👏', '👍', '😀', '🤔', '📝', '🔢', '🧮', '🌍', '🧪', '🎨', '🎵', '⚽', '🏫', '👩‍🏫'];
    function panelClipart(c) {
      c.innerHTML = '<h4>😀 Clipart</h4><p class="small muted" style="margin:0 0 6px">Toca uno para ponerlo en el lienzo.</p>';
      const grid = el('div', { style: 'display:grid;grid-template-columns:repeat(6,1fr);gap:4px' });
      for (const e of CLIPART) { const b = el('button', { textContent: e, style: 'font-size:24px;border:1px solid #eef2f6;border-radius:9px;background:#fff;cursor:pointer;padding:6px 0' }); b.onclick = () => { snap(); S.objs.push({ t: 'text', x: S.W / 2 - 50, y: S.H / 2 - 50, text: e, size: 100, color: '#000', font: 'Arial, sans-serif' }); S.sel = S.objs.length - 1; draw(); }; grid.appendChild(b); }
      c.appendChild(grid);
    }
    // ---------- panel: Alinear al lienzo ----------
    function panelAlinear(c) {
      c.innerHTML = '<p class="small muted" style="margin:0 0 8px">Selecciona un objeto y alinéalo al lienzo.</p>';
      const grid = el('div', { style: 'display:grid;grid-template-columns:repeat(3,1fr);gap:6px' });
      const al = (fx, fy) => { if (S.sel < 0) { toast('Selecciona un objeto primero'); return; } const o = S.objs[S.sel]; if (o.bloq) return; snap(); const b = bbox(o), orig = clone(o); moveObj(o, orig, fx ? fx(b) : 0, fy ? fy(b) : 0); S.dirty = true; snapGuides = []; draw(); };
      const mk = (ic, t, fn) => { const b = el('button', { className: 'tic-chip', title: t, textContent: ic, style: 'font-size:18px;padding:10px 0' }); b.onclick = fn; return b; };
      grid.appendChild(mk('⬅', 'Izquierda', () => al(b => -b.x, null)));
      grid.appendChild(mk('⬌', 'Centro horizontal', () => al(b => (S.W - b.w) / 2 - b.x, null)));
      grid.appendChild(mk('➡', 'Derecha', () => al(b => S.W - b.w - b.x, null)));
      grid.appendChild(mk('⬆', 'Arriba', () => al(null, b => -b.y)));
      grid.appendChild(mk('⬍', 'Centro vertical', () => al(null, b => (S.H - b.h) / 2 - b.y)));
      grid.appendChild(mk('⬇', 'Abajo', () => al(null, b => S.H - b.h - b.y)));
      c.appendChild(grid);
      c.appendChild(el('p', { className: 'small muted', style: 'margin:10px 0 0', textContent: 'Tip: al arrastrar, los objetos se enganchan solos (guías rosadas) a bordes y centros.' }));
    }
    // ---------- panel: Efectos de texto / texto curvo ----------
    function panelTexto(c) {
      const o = S.sel >= 0 ? S.objs[S.sel] : null;
      if (!o || o.t !== 'text') { c.innerHTML = '<p class="small muted">Selecciona un texto para darle sombra, contorno, resaltado, MAYÚSCULAS, espaciado o curva.</p>'; return; }
      o.efecto = o.efecto || {};
      c.innerHTML = '<p class="small muted" style="margin:0 0 8px">Efectos del texto seleccionado.</p>';
      const grid = el('div', { className: 'tic-grid' });
      const tog = (k, label) => { const b = el('button', { className: 'tic-chip' + (o.efecto[k] ? ' on' : ''), textContent: label }); b.onclick = () => { snap(); o.efecto[k] = !o.efecto[k]; b.classList.toggle('on', o.efecto[k]); draw(); }; return b; };
      grid.appendChild(tog('sombra', '🌑 Sombra')); grid.appendChild(tog('contorno', '⬜ Contorno')); grid.appendChild(tog('resalte', '🖍️ Resaltado')); grid.appendChild(tog('mayus', 'AA MAYÚS'));
      c.appendChild(grid);
      const row = el('div', { style: 'display:flex;gap:8px;align-items:center;margin-top:8px;flex-wrap:wrap' });
      const cc = el('input', { type: 'color', value: o.efecto.contornoCol || '#ffffff', title: 'Color del contorno' }); cc.oninput = () => { o.efecto.contornoCol = cc.value; draw(); };
      const rc = el('input', { type: 'color', value: o.efecto.resalteCol || '#fde68a', title: 'Color del resaltado' }); rc.oninput = () => { o.efecto.resalteCol = rc.value; draw(); };
      row.appendChild(el('span', { className: 'small muted', textContent: 'Contorno' })); row.appendChild(cc);
      row.appendChild(el('span', { className: 'small muted', textContent: 'Resalte' })); row.appendChild(rc);
      c.appendChild(row);
      const sld = (label, min, max, val, fn) => { const w = el('div', { style: 'margin-top:10px' }); w.appendChild(el('div', { className: 'small muted', textContent: label })); const r = el('input', { type: 'range', min, max, value: val, style: 'width:100%' }); r.oninput = () => fn(+r.value); w.appendChild(r); return w; };
      c.appendChild(sld('Curva (−100 a 100)', -100, 100, o.curva || 0, v => { o.curva = v; S.dirty = true; draw(); }));
      c.appendChild(sld('Espaciado entre letras', 0, 40, o.espaciado || 0, v => { o.espaciado = v; S.dirty = true; draw(); }));
      const reset = el('button', { className: 'btn2', textContent: '↺ Quitar efectos', style: 'margin-top:10px' }); reset.onclick = () => { snap(); o.efecto = {}; o.curva = 0; o.espaciado = 0; draw(); togglePanel('texto'); togglePanel('texto'); }; c.appendChild(reset);
    }
    // ---------- panel: Filtros de imagen ----------
    function panelFiltros(c) {
      const o = S.sel >= 0 ? S.objs[S.sel] : null;
      if (!o || o.t !== 'image') { c.innerHTML = '<p class="small muted">Selecciona una imagen para ajustar brillo, contraste, saturación, blanco y negro, sepia o desenfoque.</p>'; return; }
      o.filtro = o.filtro || { brillo: 100, contraste: 100, saturacion: 100, blur: 0 };
      c.innerHTML = '<p class="small muted" style="margin:0 0 8px">Filtros de la imagen seleccionada.</p>';
      const sld = (label, key, min, max) => { const w = el('div', { style: 'margin-top:8px' }); w.appendChild(el('div', { className: 'small muted', textContent: label })); const r = el('input', { type: 'range', min, max, value: (o.filtro[key] != null ? o.filtro[key] : (key === 'blur' ? 0 : 100)), style: 'width:100%' }); r.oninput = () => { o.filtro[key] = +r.value; S.dirty = true; draw(); }; w.appendChild(r); return w; };
      c.appendChild(sld('Brillo', 'brillo', 50, 150)); c.appendChild(sld('Contraste', 'contraste', 50, 150)); c.appendChild(sld('Saturación', 'saturacion', 0, 200)); c.appendChild(sld('Desenfoque', 'blur', 0, 8));
      const grid = el('div', { className: 'tic-grid', style: 'margin-top:10px' });
      const tog = (k, label) => { const b = el('button', { className: 'tic-chip' + (o.filtro[k] ? ' on' : ''), textContent: label }); b.onclick = () => { o.filtro[k] = !o.filtro[k]; b.classList.toggle('on', o.filtro[k]); S.dirty = true; draw(); }; return b; };
      grid.appendChild(tog('bn', '◼ Blanco y negro')); grid.appendChild(tog('sepia', '🟫 Sepia'));
      c.appendChild(grid);
      const reset = el('button', { className: 'btn2', textContent: '↺ Restablecer', style: 'margin-top:10px' }); reset.onclick = () => { o.filtro = { brillo: 100, contraste: 100, saturacion: 100, blur: 0 }; draw(); togglePanel('filtros'); togglePanel('filtros'); }; c.appendChild(reset);
    }
    // ---------- panel: Recursos (dibujos SVG propios con buscador) ----------
    function panelRecursos(c) {
      const buscar = el('input', { type: 'search', placeholder: '🔎 Buscar recurso…', style: 'width:100%;padding:7px 10px;border:1px solid #e2e8f0;border-radius:9px;font-size:13px;box-sizing:border-box' });
      c.appendChild(buscar);
      const cont = el('div', { style: 'margin-top:8px' }); c.appendChild(cont);
      const insertar = r => { snap(); const T = 160; S.objs.push({ t: 'svg', x: Math.round((S.W - T) / 2), y: Math.round((S.H - T) / 2), w: T, h: T, vb: [0, 0, 100, 100], paths: r.p.map(pa => ({ ...pa })) }); S.sel = S.objs.length - 1; S.dirty = true; draw(); toast('➕ ' + r.n); };
      const pinta = q => {
        cont.innerHTML = ''; const ql = (q || '').trim().toLowerCase(); const cats = {};
        for (const r of RECURSOS) { if (ql && !(r.n + ' ' + r.kw).toLowerCase().includes(ql)) continue; (cats[r.c] = cats[r.c] || []).push(r); }
        const keys = Object.keys(cats);
        if (!keys.length) { cont.appendChild(el('p', { className: 'small muted', textContent: 'Sin resultados.' })); return; }
        for (const k of keys) {
          cont.appendChild(el('div', { className: 'small muted', style: 'margin:8px 0 4px;font-weight:700', textContent: k }));
          const grid = el('div', { style: 'display:grid;grid-template-columns:repeat(4,1fr);gap:6px' });
          for (const r of cats[k]) { const b = el('button', { title: r.n, style: 'border:1px solid #eef2f6;border-radius:9px;background:#fff;cursor:pointer;padding:5px;display:flex;align-items:center;justify-content:center' }); b.innerHTML = svgThumb(r, 42); b.onclick = () => insertar(r); grid.appendChild(b); }
          cont.appendChild(grid);
        }
      };
      buscar.oninput = () => pinta(buscar.value); pinta('');
    }
    function panelFondos(c) {
      const fondos = [['blanco', 'Blanco'], ['negro', 'Pizarrón'], ['cuadriculado', 'Cuadriculado'], ['rayado', 'Rayado'], ['caligrafia', 'Caligrafía'], ['cartesiano', 'Plano cartesiano'], ['matematica', 'Cuadrícula mat.'], ['bgcolor', 'Color…'], ['grad1', '🌊 Océano'], ['grad2', '🌅 Atardecer'], ['grad3', '🌿 Menta'], ['grad4', '🍬 Dulce'], ['grad5', '🔥 Fuego'], ['grad6', '🌲 Bosque']];
      c.innerHTML = '<h4>🎨 Fondo</h4>'; const grid = el('div', { className: 'tic-grid' });
      for (const [k, t] of fondos) { const ch = el('div', { className: 'tic-chip' + (S.bg === k ? ' on' : ''), textContent: t }); ch.onclick = () => { snap(); S.bg = k; if (k === 'bgcolor') { const ci = el('input', { type: 'color', value: S.bgColor }); ci.oninput = () => { S.bgColor = ci.value; draw(); }; ci.click(); } grid.querySelectorAll('.tic-chip').forEach(x => x.classList.remove('on')); ch.classList.add('on'); draw(); }; grid.appendChild(ch); }
      c.appendChild(grid);
    }
    function panelPlantillas(c) {
      const plantillas = diseno
        ? plantillasDiseno().map(p => [p.n, () => preset(p.w, p.h, p.bg, p.bgc, p.objs)])
        : [...plantillasPizarra().map(p => [p.n, () => { snap(); S.bg = p.bg || 'blanco'; S.objs = p.objs.map(o => ({ ...o })); S.sel = -1; ajustar(); }]),
          ['⬜ Cuadrícula', () => { snap(); S.bg = 'cuadriculado'; draw(); }],
          ['📐 Plano cartesiano', () => { snap(); S.bg = 'cartesiano'; draw(); }],
          ['✍️ Caligrafía', () => { snap(); S.bg = 'caligrafia'; draw(); }]];
      c.innerHTML = '<h4>📑 Plantillas</h4>';
      if (diseno && window.PLANTILLAS) { const gb = el('button', { style: 'width:100%;border:none;background:linear-gradient(135deg,#0ea5e9,#2563eb);color:#fff;border-radius:10px;padding:11px;cursor:pointer;font-weight:800;margin-bottom:10px;font-size:14px', textContent: '📚 Galería de plantillas' }); gb.onclick = () => window.PLANTILLAS.galeria(sp => preset(sp.w, sp.h, sp.bg, sp.bgColor, sp.objs)); c.appendChild(gb); c.appendChild(el('p', { className: 'small muted', style: 'margin:0 0 8px', textContent: 'O una rápida:' })); }
      if (diseno) {
        c.appendChild(el('p', { className: 'small muted', style: 'margin:2px 0 4px', textContent: '📐 Lienzo en blanco por tamaño' }));
        const tg = el('div', { className: 'tic-grid' });
        const SIZES = [['⬛ Post 1:1', 1080, 1080], ['📱 Historia 9:16', 1080, 1920], ['📷 Post 4:5', 1080, 1350], ['🖥️ Presentación 16:9', 1280, 720], ['📄 A4 vertical', 1240, 1754], ['📄 A4 horizontal', 1754, 1240]];
        for (const [t, w, h] of SIZES) { const ch = el('div', { className: 'tic-chip', textContent: t }); ch.onclick = () => preset(w, h, 'blanco', '#ffffff', []); tg.appendChild(ch); }
        c.appendChild(tg);
        if (S.objs.length) {
          c.appendChild(el('p', { className: 'small muted', style: 'margin:10px 0 4px', textContent: '🔄 Convertir ESTE diseño a otro tamaño (reacomoda los elementos):' }));
          const cg = el('div', { className: 'tic-grid' });
          for (const [t, w, h] of SIZES) { const ch = el('div', { className: 'tic-chip', textContent: t }); ch.onclick = () => { magicResize(w, h); toast('🔄 Redimensionado a ' + w + '×' + h); }; cg.appendChild(ch); }
          c.appendChild(cg);
        }
        c.appendChild(el('p', { className: 'small muted', style: 'margin:10px 0 4px', textContent: 'O una plantilla lista:' }));
      }
      const grid = el('div', { className: 'tic-grid' });
      for (const [t, fn] of plantillas) { const ch = el('div', { className: 'tic-chip', textContent: t }); ch.onclick = fn; grid.appendChild(ch); }
      c.appendChild(grid);
    }
    function preset(w, h, bg, bgc, objs) { snap(); S.W = w; S.H = h; S.bg = bg; S.bgColor = bgc; S.objs = objs.map(o => ({ ...o })); S.sel = -1; ajustar(); }
    function panelAsistente(c) {
      c.innerHTML = `<h4>${diseno ? '✨ Diseña con IA' : '🤖 Asistente Libretín'}</h4><p class="small muted" style="margin:0 0 6px">Escribe un tema. No pongas datos de alumnos.</p>`;
      if (diseno) seccionDisenoIA(c);
      const modos = [['ideas', '💡 Ideas'], ['esquema', '🗺️ Esquema'], ['pasos', '🔢 Pasos'], ['preguntas', '❓ Preguntas'], ['texto', '📝 Texto']];
      let modo = 'ideas'; const grid = el('div', { className: 'tic-grid' });
      for (const [k, t] of modos) { const ch = el('div', { className: 'tic-chip' + (k === 'ideas' ? ' on' : ''), textContent: t }); ch.onclick = () => { modo = k; grid.querySelectorAll('.tic-chip').forEach(x => x.classList.remove('on')); ch.classList.add('on'); }; grid.appendChild(ch); }
      c.appendChild(grid);
      const ta = el('textarea', { placeholder: 'Ej.: el ciclo del agua para 4° de primaria' }); c.appendChild(ta);
      const out = el('div', { style: 'margin-top:8px' });
      const b = el('button', { className: 'btn2', textContent: '✨ Generar' });
      b.onclick = async () => { const tema = ta.value.trim(); if (!tema) return toast('Escribe un tema'); b.disabled = true; b.textContent = 'Pensando…'; const prog = window.progresoIA && window.progresoIA(out, { estimado: 20 }); try { const r = await api('tic/asistente', { tema, modo }); prog && prog.fin(!r.aviso); if (r.aviso) { out.innerHTML = `<p class="small muted">${esc(r.aviso)}</p>`; } else { out.innerHTML = `<div style="white-space:pre-wrap;font-size:13px;border:1px solid #e5e7eb;border-radius:9px;padding:8px;max-height:200px;overflow:auto">${esc(r.texto)}</div>`; const add = el('button', { className: 'btn2', textContent: '➕ Poner en el lienzo' }); add.onclick = () => { snap(); S.objs.push({ t: 'text', x: 60, y: 60, text: r.texto.slice(0, 1500), color: S.bg === 'negro' ? '#fff' : '#0f172a', size: 24 }); draw(); toast('✅ Agregado'); }; out.appendChild(add); } } catch (e) { prog && prog.fin(false); toast('⚠️ ' + e.message); } finally { b.disabled = false; b.textContent = '✨ Generar'; } };
      c.appendChild(b); c.appendChild(out);
    }
    function seccionDisenoIA(c) {
      const ta = el('textarea', { placeholder: 'Ej.: cartel por el Día de la Bandera' }); c.appendChild(ta);
      const out = el('div', { style: 'margin-top:6px' });
      const b = el('button', { className: 'btn2', textContent: '✨ Crear diseño' });
      b.onclick = async () => { const tema = ta.value.trim(); if (!tema) return toast('Escribe un tema'); b.disabled = true; b.textContent = 'Diseñando…'; const prog = window.progresoIA && window.progresoIA(out, { estimado: 25 }); try { const r = await api('tic/diseno-ia', { tema }); prog && prog.fin(!r.aviso); if (r.aviso) { out.innerHTML = `<p class="small muted">${esc(r.aviso)}</p>`; } else { construirDisenoIA(r.diseno); toast('✅ Diseño creado. Ajústalo a tu gusto.'); } } catch (e) { prog && prog.fin(false); toast('⚠️ ' + e.message); } finally { b.disabled = false; b.textContent = '✨ Crear diseño'; } };
      c.appendChild(b); c.appendChild(out);
      c.appendChild(el('hr', { style: 'border:none;border-top:1px solid #eef2f6;margin:12px 0' }));
      c.appendChild(el('p', { className: 'small muted', style: 'margin:0 0 4px', textContent: 'O pídeme ideas y textos:' }));
    }
    function construirDisenoIA(d) {
      const T = (text, x, y, size, color, bold) => ({ t: 'text', x, y, text: text || '', size, color: color || '#ffffff', bold: !!bold, font: 'Arial, sans-serif' });
      const emoji = d.emoji || '📌', ti = d.titulo || '', su = d.subtitulo || '', cu = d.cuerpo || '';
      if (d.tipo === 'frase') preset(1080, 1080, 'grad2', '#f97316', [T(emoji, 470, 150, 150), T('«' + ti + '»', 90, 350, 64, '#fff', true), su ? T(su, 90, 870, 36) : null].filter(Boolean));
      else if (d.tipo === 'felicitacion') preset(1080, 1080, 'grad5', '#f59e0b', [T(emoji, 450, 140, 160), T(ti.toUpperCase(), 100, 520, 68, '#fff', true), su ? T(su, 120, 660, 40) : null].filter(Boolean));
      else if (d.tipo === 'portada') preset(1080, 1350, 'grad4', '#8b5cf6', [T(emoji, 90, 300, 120), T(ti, 90, 520, 80, '#fff', true), su ? T(su, 90, 720, 44) : null, cu ? T(cu, 90, 820, 34) : null].filter(Boolean));
      else if (d.tipo === 'diploma') preset(1350, 1000, 'bgcolor', '#fffdf7', [{ t: 'rect', x: 45, y: 45, w: 1260, h: 910, color: '#b45309', width: 10 }, { t: 'rect', x: 68, y: 68, w: 1214, h: 864, color: '#d4a017', width: 3 }, T(emoji, 650, 120, 90, '#000'), T(ti.toUpperCase(), 300, 300, 58, '#92400e', true), su ? T(su, 300, 440, 36, '#334155') : null, { t: 'line', x1: 300, y1: 600, x2: 1050, y2: 600, color: '#cbd5e1', width: 2 }].filter(Boolean));
      else preset(1080, 1350, 'grad1', '#0ea5e9', [T(emoji, 90, 150, 130), T(ti.toUpperCase(), 90, 360, 76, '#fff', true), su ? T(su, 90, 640, 46) : null, cu ? T(cu, 90, 760, 36) : null].filter(Boolean));
    }
    // ---------- Magic Resize: cambia el tamaño reacomodando los objetos (no estira) ----------
    function magicResize(w2, h2, noSnap) {
      if (!noSnap) snap();
      const sx = w2 / S.W, sy = h2 / S.H, s = Math.min(sx, sy);
      for (const o of S.objs) {
        if (o.t === 'line' || o.t === 'arrow') { o.x1 *= sx; o.y1 *= sy; o.x2 *= sx; o.y2 *= sy; }
        else if (o.t === 'path') { o.pts = (o.pts || []).map(p => ({ x: p.x * sx, y: p.y * sy })); }
        else { o.x = (o.x || 0) * sx; o.y = (o.y || 0) * sy; if (o.w != null) o.w *= s; if (o.h != null) o.h *= s; if (o.size != null) o.size *= s; }
      }
      S.W = w2; S.H = h2; S.sel = -1; S.dirty = true; ajustar();
    }

    // ---------- aplicar operaciones de la IA (vocabulario fijo, todo validado) ----------
    function aplicarOps(ops) {
      if (!Array.isArray(ops) || !ops.length) return 0;
      const hex = c => /^#[0-9a-f]{3,8}$/i.test(String(c)) ? c : null;
      const num = (v, d) => { v = +v; return isFinite(v) ? v : d; };
      const cx = v => Math.max(-2000, Math.min(S.W + 2000, num(v, 0))), cy = v => Math.max(-2000, Math.min(S.H + 2000, num(v, 0)));
      const TIPO = { texto: 'text', rect: 'rect', elipse: 'ellipse', triangulo: 'triangle', linea: 'line', nota: 'note' };
      snap(); let n = 0; const borrar = [];
      for (const op of ops) {
        if (!op || typeof op !== 'object') continue;
        if (op.op === 'add') {
          const t = TIPO[op.tipo]; if (!t) continue;
          const o = { t, color: hex(op.color) || '#0f172a', alpha: 1 };
          if (t === 'text') { o.text = String(op.texto || 'Texto').slice(0, 400); o.x = cx(op.x != null ? op.x : 60); o.y = cy(op.y != null ? op.y : 60); o.size = Math.max(8, Math.min(400, num(op.tam, 48))); o.bold = !!op.negrita; o.font = 'Arial, sans-serif'; }
          else if (t === 'note') { o.text = String(op.texto || '').slice(0, 300); o.x = cx(op.x != null ? op.x : 60); o.y = cy(op.y != null ? op.y : 60); o.w = Math.max(60, num(op.w, 220)); o.h = Math.max(60, num(op.h, 160)); o.color = hex(op.color) || '#fde68a'; }
          else if (t === 'line') { const bx = cx(op.x != null ? op.x : 60), by = cy(op.y != null ? op.y : 60); o.x1 = bx; o.y1 = by; o.x2 = cx(bx + num(op.w, 300)); o.y2 = by; o.width = Math.max(1, num(op.tam, 6)); }
          else { o.x = cx(op.x != null ? op.x : 60); o.y = cy(op.y != null ? op.y : 60); o.w = Math.max(10, num(op.w, 220)); o.h = Math.max(10, num(op.h, 160)); o.fill = op.relleno !== false; o.width = 3; }
          S.objs.push(o); n++;
        } else if (op.op === 'editar') { const o = S.objs[op.i]; if (!o || o.bloq) continue;
          if (hex(op.color) && o.t !== 'image') o.color = hex(op.color);
          if (op.texto != null && (o.t === 'text' || o.t === 'note')) o.text = String(op.texto).slice(0, 400);
          if (op.tam != null && o.t === 'text') o.size = Math.max(8, Math.min(400, num(op.tam, o.size)));
          if (op.x != null) o.x = cx(op.x); if (op.y != null) o.y = cy(op.y);
          if (op.w != null && o.w != null) o.w = Math.max(10, num(op.w, o.w)); if (op.h != null && o.h != null) o.h = Math.max(10, num(op.h, o.h));
          if (op.opacidad != null) o.alpha = Math.max(0.05, Math.min(1, num(op.opacidad, 1)));
          if (op.negrita != null && o.t === 'text') o.bold = !!op.negrita;
          n++;
        } else if (op.op === 'borrar') { if (S.objs[op.i]) { borrar.push(+op.i); n++; } }
        else if (op.op === 'mover') { const o = S.objs[op.i]; if (!o || o.bloq) continue; const dx = num(op.dx, 0), dy = num(op.dy, 0); if (o.t === 'line' || o.t === 'arrow') { o.x1 += dx; o.y1 += dy; o.x2 += dx; o.y2 += dy; } else if (o.t === 'path') { o.pts = (o.pts || []).map(p => ({ x: p.x + dx, y: p.y + dy })); } else { o.x = (o.x || 0) + dx; o.y = (o.y || 0) + dy; } n++; }
        else if (op.op === 'fondo') { const f = op.fondo; if (f === 'color' || (!f && hex(op.color))) { if (hex(op.color)) { S.bg = 'bgcolor'; S.bgColor = hex(op.color); n++; } } else if (['blanco', 'negro', 'grad1', 'grad2', 'grad3', 'grad4', 'grad5', 'grad6'].includes(f)) { S.bg = f; n++; } }
        else if (op.op === 'formato') { magicResize(Math.max(100, Math.min(5000, num(op.w, S.W))), Math.max(100, Math.min(5000, num(op.h, S.H))), true); n++; }
      }
      for (const i of borrar.sort((a, b) => b - a)) S.objs.splice(i, 1);
      S.sel = -1; S.dirty = true; draw(); return n;
    }

    // ---------- panel: editar hablando con la IA ----------
    function panelChat(c) {
      c.insertAdjacentHTML('beforeend', '<p class="small muted" style="margin:0 0 8px">Dime qué cambiar y lo hago. Ej.: «fondo azul», «agranda el título», «agrega un subtítulo», «conviértelo en historia de Instagram».</p>');
      const log = el('div', { style: 'max-height:260px;overflow:auto;display:flex;flex-direction:column;gap:6px;margin-bottom:8px' }); c.appendChild(log);
      const linea = (txt, mio) => { const d = el('div', { textContent: txt, style: 'font-size:13px;padding:7px 10px;border-radius:12px;max-width:92%;' + (mio ? 'align-self:flex-end;background:#0284c7;color:#fff' : 'align-self:flex-start;background:#f1f5f9;color:#0f172a') }); log.appendChild(d); log.scrollTop = log.scrollHeight; };
      const ta = el('textarea', { placeholder: 'Escribe tu instrucción…', style: 'width:100%;min-height:52px' }); c.appendChild(ta);
      const b = el('button', { className: 'btn2 pri', textContent: '✨ Aplicar', style: 'width:100%;margin-top:6px' });
      const enviar = async () => {
        const instruccion = ta.value.trim(); if (!instruccion) return; linea(instruccion, true); ta.value = ''; b.disabled = true; b.textContent = 'Pensando…';
        const estado = S.objs.map((o, i) => ({ i, t: o.t, texto: (o.t === 'text' || o.t === 'note') ? o.text : undefined, color: o.color, x: Math.round(o.x || o.x1 || 0), y: Math.round(o.y || o.y1 || 0), tam: o.size }));
        try { const r = await api('tic/diseno-chat', { instruccion, estado, w: S.W, h: S.H, bg: S.bg });
          if (r.aviso) { linea('⚠️ ' + r.aviso); } else { const n = aplicarOps(r.ops); linea((r.mensaje || 'Listo') + (n ? ' ✓ (' + n + ')' : ' (sin cambios)')); }
        } catch (e) { linea('⚠️ ' + e.message); } finally { b.disabled = false; b.textContent = '✨ Aplicar'; }
      };
      b.onclick = enviar; ta.onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); enviar(); } };
      c.appendChild(b);
      const ej = el('div', { style: 'display:flex;flex-wrap:wrap;gap:5px;margin-top:8px' });
      for (const s of ['Fondo azul', 'Agranda el título', 'Centra el texto', 'Agrega un subtítulo', 'Más colorido']) { const ch = el('button', { textContent: s, className: 'tic-chip', style: 'font-size:12px' }); ch.onclick = () => { ta.value = s; enviar(); }; ej.appendChild(ch); }
      c.appendChild(ej);
    }

    // Inserta una imagen (dataURL) centrada en el lienzo, reescalada si es muy grande. Reutilizable (puente Gemini, pegar, soltar, subir).
    function agregarImagenAlLienzo(dataURL, maxLado) {
      const img = new Image();
      img.onload = () => {
        const max = maxLado || 1400, sc = Math.min(1, max / Math.max(img.width, img.height));
        const cw = Math.max(1, Math.round(img.width * sc)), ch = Math.max(1, Math.round(img.height * sc));
        const cv = el('canvas', { width: cw, height: ch }); cv.getContext('2d').drawImage(img, 0, 0, cw, ch);
        const src = (cw * ch > 500000) ? cv.toDataURL('image/jpeg', .9) : cv.toDataURL('image/png');
        const fin = new Image();
        fin.onload = () => { snap(); const w = Math.min(S.W * .7, cw), h = w * ch / cw; S.objs.push({ t: 'image', x: S.W / 2 - w / 2, y: S.H / 2 - h / 2, w, h, src, _img: fin }); S.sel = S.objs.length - 1; draw(); toast('🖼️ Imagen agregada'); };
        fin.src = src;
      };
      img.onerror = () => toast('⚠️ No se pudo leer la imagen');
      img.src = dataURL;
    }

    // ---------- panel: Imagen con IA (puente gratis con Gemini + opción automática) ----------
    function panelImagen(c) {
      c.insertAdjacentHTML('beforeend', '<p class="small muted" style="margin:0 0 6px">Describe la imagen; créala gratis en Gemini y tráela, o deja que la IA la haga sola. Se agrega a tu diseño y puedes moverla o quitarle el fondo.</p>');
      c.insertAdjacentHTML('beforeend', '<p class="small" style="margin:0 0 8px;color:#b45309;background:#fffbeb;border:1px solid #fde68a;border-radius:8px;padding:6px 8px">🔒 No escribas nombres ni datos de alumnos. Describe solo la escena o el dibujo.</p>');
      const ta = el('textarea', { placeholder: 'Ej.: un salón de clases alegre con útiles escolares, estilo caricatura, colores vivos', style: 'width:100%;min-height:64px' }); c.appendChild(ta);
      // Estilos de un toque: agrega la frase al final del texto (si no está ya).
      const EST = [['🎨 Caricatura', 'estilo caricatura, colores vivos'], ['💧 Acuarela', 'estilo acuarela'], ['📷 Realista', 'foto realista, muy detallada'], ['🧊 3D', 'render 3D, estilo Pixar'], ['▫️ Plano', 'estilo plano (flat), vectorial, colores planos'], ['✏️ Para colorear', 'dibujo para colorear, line art en blanco y negro, contornos gruesos, sin color ni sombras'], ['👾 Pixel art', 'pixel art, 8 bits'], ['🏷️ Sticker', 'sticker, borde blanco grueso, fondo liso']];
      c.insertAdjacentHTML('beforeend', '<p class="small muted" style="margin:6px 0 2px">Estilo (opcional):</p>');
      const filaEst = el('div', { style: 'display:flex;flex-wrap:wrap;gap:5px;margin-bottom:6px' });
      EST.forEach(([et, frase]) => { const ch = el('button', { className: 'tic-chip', textContent: et, style: 'font-size:12px' }); ch.onclick = () => { const v = ta.value.trim(); if (v.toLowerCase().includes(frase.split(',')[0].toLowerCase())) return; ta.value = (v ? v.replace(/[,\s]+$/, '') + ', ' : '') + frase; ta.focus(); }; filaEst.appendChild(ch); });
      c.appendChild(filaEst);
      const SZ = [['Cuadrada', 1024, 1024], ['Vertical', 832, 1216], ['Horizontal', 1216, 832]];
      let sz = SZ[0];
      const fila = el('div', { style: 'display:flex;gap:6px;margin:8px 0' });
      const pintaSz = () => { fila.querySelectorAll('button').forEach((bt, i) => { bt.style.outline = SZ[i] === sz ? '2px solid #0284c7' : 'none'; }); };
      SZ.forEach(s => { const bt = el('button', { className: 'tic-chip', textContent: s[0], style: 'font-size:12px;flex:1' }); bt.onclick = () => { sz = s; pintaSz(); }; fila.appendChild(bt); });
      c.appendChild(fila); pintaSz();

      // ===== Puente GRATIS con Gemini (estilo Suno): crea en la app de Gemini y trae la imagen =====
      const fmtNombre = () => (sz === SZ[1] ? 'vertical' : sz === SZ[2] ? 'horizontal' : 'cuadrada');
      const construirPrompt = () => { const d = ta.value.trim() || 'una ilustración educativa clara'; return 'Crea una imagen ' + fmtNombre() + ': ' + d + '. Composición profesional, buena iluminación y colores agradables. Sin texto escrito dentro de la imagen, apropiada para un aula escolar.'; };
      const bridge = el('div', { style: 'border:1px solid #c7d2fe;background:#eef2ff;border-radius:10px;padding:10px;margin:10px 0 4px' });
      bridge.insertAdjacentHTML('beforeend', '<p class="small" style="margin:0 0 4px;font-weight:700;color:#3730a3">✨ Gratis con tu Gemini (recomendado)</p><p class="small muted" style="margin:0 0 8px">Igual que con Suno: la creas gratis en la app de Gemini (donde ya estás logueado) y la traes aquí. No sales de ProfeTok: solo abres una pestaña.</p>');
      const bAbrir = el('button', { className: 'btn2', textContent: '1) 📋 Copiar descripción y abrir Gemini', style: 'width:100%;margin-bottom:8px' });
      bAbrir.onclick = async () => { const p = construirPrompt(); try { await navigator.clipboard.writeText(p); } catch (e) { const t = el('textarea', { value: p, style: 'position:fixed;left:-9999px' }); document.body.appendChild(t); t.select(); try { document.execCommand('copy'); } catch (e2) {} t.remove(); } try { window.open('https://gemini.google.com/app', '_blank', 'noopener'); } catch (e) {} toast('📋 Descripción copiada. En Gemini pégala (Ctrl+V), genera, y copia la imagen (clic derecho → Copiar imagen).'); };
      bridge.appendChild(bAbrir);
      const bPegar = el('button', { className: 'btn2 pri', textContent: '2) 📥 Pegar aquí la imagen copiada', style: 'width:100%;margin-bottom:8px' });
      bPegar.onclick = async () => {
        try {
          if (!navigator.clipboard || !navigator.clipboard.read) throw new Error('sin-api');
          const items = await navigator.clipboard.read();
          for (const it of items) { const tipo = it.types.find(t => t.startsWith('image/')); if (tipo) { const blob = await it.getType(tipo); const rd = new FileReader(); rd.onload = () => agregarImagenAlLienzo(rd.result); rd.readAsDataURL(blob); return; } }
          toast('No hay una imagen en el portapapeles. En Gemini: clic derecho sobre la imagen → «Copiar imagen», y vuelve a tocar este botón.');
        } catch (e) { toast('Tu navegador no dejó leer el portapapeles. Usa la zona de abajo: suelta la imagen o súbela.'); }
      };
      bridge.appendChild(bPegar);
      const zona = el('div', { tabIndex: 0, textContent: 'o pega (Ctrl+V), suelta aquí tu imagen, o toca para subirla', style: 'border:2px dashed #818cf8;border-radius:10px;padding:14px 10px;text-align:center;color:#4f46e5;cursor:pointer;font-size:12px;background:#fff' });
      const leerArchivo = f => { if (!f || !/^image\//.test(f.type || '')) return; const rd = new FileReader(); rd.onload = () => agregarImagenAlLienzo(rd.result); rd.readAsDataURL(f); };
      zona.addEventListener('paste', e => { const items = (e.clipboardData || {}).items || []; for (const it of items) { if (it.type && it.type.startsWith('image/')) { leerArchivo(it.getAsFile()); e.preventDefault(); return; } } toast('No encontré una imagen en lo pegado. Copia la imagen en Gemini (clic derecho → Copiar imagen).'); });
      zona.addEventListener('dragover', e => { e.preventDefault(); zona.style.background = '#e0e7ff'; });
      zona.addEventListener('dragleave', () => { zona.style.background = '#fff'; });
      zona.addEventListener('drop', e => { e.preventDefault(); zona.style.background = '#fff'; leerArchivo((e.dataTransfer.files || [])[0]); });
      zona.onclick = () => { const inp = el('input', { type: 'file', accept: 'image/*' }); inp.onchange = () => leerArchivo(inp.files[0]); inp.click(); };
      bridge.appendChild(zona);
      c.appendChild(bridge);
      c.insertAdjacentHTML('beforeend', '<p class="small muted" style="text-align:center;margin:8px 0 2px">— o deja que la IA la cree sola —</p>');

      const estado = el('div', { className: 'small muted', style: 'margin:6px 0;min-height:18px' });
      const b = el('button', { className: 'btn2', textContent: '⚡ Crearla automáticamente', style: 'width:100%' });
      const prev = el('div', { style: 'margin-top:10px' });
      const generar = async () => {
        const prompt = ta.value.trim(); if (!prompt) { toast('Escribe qué imagen quieres'); return; }
        b.disabled = true; b.textContent = 'Creando… (puede tardar)'; estado.textContent = 'La IA está dibujando tu imagen…'; prev.innerHTML = '';
        const prog = window.progresoIA && window.progresoIA(prev, { estimado: 35 });
        try {
          const r = await api('tic/imagen-ia', { prompt, w: sz[1], h: sz[2] });
          prog && prog.fin(!r.aviso && !!r.img);
          if (r.aviso) { estado.textContent = '⚠️ ' + r.aviso; }
          else if (r.img) {
            const img = new Image();
            img.onload = () => {
              // Recorta la franja de abajo donde el proveedor pega su marca de agua (así queda solo TU marca PROFETOK).
              const cut = .07, cw = img.width, ch = Math.max(1, Math.round(img.height * (1 - cut)));
              const cv = el('canvas', { width: cw, height: ch }); cv.getContext('2d').drawImage(img, 0, 0, cw, ch, 0, 0, cw, ch);
              const src = cv.toDataURL('image/jpeg', .85);
              const fin = new Image();
              fin.onload = () => { snap(); const w = Math.min(S.W * .7, cw), h = w * ch / cw; S.objs.push({ t: 'image', x: S.W / 2 - w / 2, y: S.H / 2 - h / 2, w, h, src, _img: fin }); S.sel = S.objs.length - 1; draw(); toast('🖼️ Imagen agregada'); };
              fin.src = src;
              prev.innerHTML = ''; prev.appendChild(el('img', { src, style: 'max-width:100%;border:1px solid #e2e8f0;border-radius:10px;display:block' }));
            };
            img.src = r.img;
            estado.textContent = (r.motor === 'gemini' ? '✅ Creada con tu Gemini' : 'Listo ✓') + (typeof r.restantes === 'number' ? ' · te quedan ' + r.restantes + ' hoy' : '');
          } else { estado.textContent = '⚠️ No se pudo generar. Intenta con otra descripción.'; }
        } catch (e) { prog && prog.fin(false); estado.textContent = '⚠️ ' + e.message; }
        finally { b.disabled = false; b.textContent = '⚡ Crearla automáticamente'; }
      };
      b.onclick = generar; c.appendChild(b); c.appendChild(estado); c.appendChild(prev);
      c.insertAdjacentHTML('beforeend', '<p class="small muted" style="margin:10px 0 0">La opción automática intenta con <b>tu Gemini</b> (si tu clave tiene imágenes activas en Google AI Studio) y si no, con un modelo abierto gratis (hasta 15 al día). Para la mejor calidad sin pagar, usa el <b>puente gratis con Gemini</b> de arriba.</p>');
    }

    // ---------- panel: Brand Kit (colores, fuentes y logo del docente) ----------
    let KIT = null;
    async function panelKit(c) {
      c.insertAdjacentHTML('beforeend', '<p class="small muted" style="margin:0 0 8px">Tu identidad: colores, tipografías y logo. Un clic para usarlos en cualquier diseño.</p>');
      const cont = el('div'); c.appendChild(cont);
      const guardar = async () => { try { await api('tic/marca-kit', { colores: KIT.colores, fuentes: KIT.fuentes, logo: KIT.logo }); } catch (e) { toast('⚠️ ' + e.message); } };
      const pinta = () => {
        cont.innerHTML = '<h4 style="margin:6px 0 4px">🎨 Colores</h4>';
        const cg = el('div', { style: 'display:flex;flex-wrap:wrap;gap:6px;align-items:center' });
        for (const col of KIT.colores) { const sw = el('button', { title: col + ' · clic para usar', style: 'width:30px;height:30px;border-radius:8px;border:1px solid #e2e8f0;cursor:pointer;background:' + col }); sw.onclick = () => { S.color = col; if (typeof colorIn !== 'undefined') colorIn.value = col; applySel('color'); toast('Color aplicado'); }; sw.oncontextmenu = e => { e.preventDefault(); KIT.colores = KIT.colores.filter(x => x !== col); guardar(); pinta(); }; cg.appendChild(sw); }
        const addc = el('button', { textContent: '＋', title: 'Guardar el color actual', className: 'tic-tool' }); addc.onclick = () => { if (!KIT.colores.includes(S.color)) { KIT.colores.unshift(S.color); KIT.colores = KIT.colores.slice(0, 16); guardar(); pinta(); } }; cg.appendChild(addc);
        cont.appendChild(cg); cont.appendChild(el('p', { className: 'small muted', style: 'margin:2px 0 0', textContent: 'Clic: usar · clic derecho: quitar' }));
        cont.appendChild(el('h4', { style: 'margin:12px 0 4px', textContent: '🔤 Tipografías' }));
        const fg = el('div', { className: 'tic-grid' });
        for (const f of KIT.fuentes) { const ch = el('div', { className: 'tic-chip', textContent: f.split(',')[0], style: 'font-family:' + f }); ch.onclick = () => { S.font = f; applySel('font'); toast('Tipografía aplicada'); }; ch.oncontextmenu = e => { e.preventDefault(); KIT.fuentes = KIT.fuentes.filter(x => x !== f); guardar(); pinta(); }; fg.appendChild(ch); }
        cont.appendChild(fg);
        const addf = el('button', { className: 'btn2', textContent: '＋ Guardar tipografía actual', style: 'margin-top:4px' }); addf.onclick = () => { if (!KIT.fuentes.includes(S.font)) { KIT.fuentes.unshift(S.font); KIT.fuentes = KIT.fuentes.slice(0, 8); guardar(); pinta(); } }; cont.appendChild(addf);
        cont.appendChild(el('h4', { style: 'margin:12px 0 4px', textContent: '🖼️ Logo' }));
        if (KIT.logo) { const im = el('img', { src: KIT.logo, style: 'max-width:120px;max-height:80px;border:1px solid #e2e8f0;border-radius:8px;display:block;margin-bottom:6px' }); cont.appendChild(im); const ins = el('button', { className: 'btn2 pri', textContent: '➕ Poner logo en el diseño' }); ins.onclick = () => { const img = new Image(); img.onload = () => { snap(); const w = Math.min(S.W * .4, img.width), h = w * img.height / img.width; S.objs.push({ t: 'image', x: 40, y: 40, w, h, src: KIT.logo, _img: img }); S.sel = S.objs.length - 1; draw(); toast('Logo agregado'); }; img.src = KIT.logo; }; cont.appendChild(ins); }
        const up = el('button', { className: 'btn2', textContent: KIT.logo ? 'Cambiar logo' : 'Subir logo', style: 'margin-left:6px' }); up.onclick = () => { const inp = el('input', { type: 'file', accept: 'image/*' }); inp.onchange = () => { const f = inp.files[0]; if (!f) return; const rd = new FileReader(); rd.onload = () => { const img = new Image(); img.onload = () => { const mx = 400, sc = Math.min(1, mx / Math.max(img.width, img.height)); const c2 = el('canvas', { width: Math.round(img.width * sc), height: Math.round(img.height * sc) }); c2.getContext('2d').drawImage(img, 0, 0, c2.width, c2.height); KIT.logo = c2.toDataURL('image/png'); guardar(); pinta(); }; img.src = rd.result; }; rd.readAsDataURL(f); }; inp.click(); }; cont.appendChild(up);
      };
      try { const r = await api('tic/marca-kit'); KIT = r.kit || { colores: [], fuentes: [], logo: '' }; } catch (e) { KIT = { colores: [], fuentes: [], logo: '' }; }
      KIT.colores = KIT.colores || []; KIT.fuentes = KIT.fuentes || []; KIT.logo = KIT.logo || '';
      pinta();
    }

    // ---------- quitar fondo de imagen (local, gratis): relleno por contigüidad desde los bordes ----------
    function removeBG(imgEl, tol) {
      const mx = 1200, sc = Math.min(1, mx / Math.max(imgEl.width, imgEl.height));
      const w = Math.max(1, Math.round(imgEl.width * sc)), h = Math.max(1, Math.round(imgEl.height * sc));
      const cv = el('canvas', { width: w, height: h }), cg = cv.getContext('2d'); cg.drawImage(imgEl, 0, 0, w, h);
      const id = cg.getImageData(0, 0, w, h), d = id.data;
      let sr = 0, sg = 0, sb = 0; for (const [x, y] of [[0, 0], [w - 1, 0], [0, h - 1], [w - 1, h - 1]]) { const p = (y * w + x) * 4; sr += d[p]; sg += d[p + 1]; sb += d[p + 2]; }
      sr /= 4; sg /= 4; sb /= 4;
      const t2 = tol * tol * 3, visited = new Uint8Array(w * h), st = [];
      for (let x = 0; x < w; x++) { st.push(x, (h - 1) * w + x); } for (let y = 0; y < h; y++) { st.push(y * w, y * w + w - 1); }
      while (st.length) { const idx = st.pop(); if (visited[idx]) continue; visited[idx] = 1; const p = idx * 4; const dr = d[p] - sr, dg = d[p + 1] - sg, db = d[p + 2] - sb; if (dr * dr + dg * dg + db * db > t2) continue; d[p + 3] = 0; const x = idx % w, y = (idx / w) | 0; if (x > 0) st.push(idx - 1); if (x < w - 1) st.push(idx + 1); if (y > 0) st.push(idx - w); if (y < h - 1) st.push(idx + w); }
      cg.putImageData(id, 0, 0); return cv.toDataURL('image/png');
    }
    function abrirQuitarFondo() {
      if (S.sel < 0 || S.objs[S.sel].t !== 'image') return toast('Primero selecciona una imagen (herramienta ➚).');
      const o = S.objs[S.sel], src = o.src;
      const ov = el('div'); ov.style.cssText = 'position:fixed;inset:0;z-index:9999;background:rgba(15,23,42,.6);display:grid;place-items:center;padding:18px';
      const card = el('div'); card.style.cssText = 'background:#fff;border-radius:16px;padding:16px;max-width:460px;width:100%;max-height:90vh;overflow:auto';
      card.innerHTML = '<h3 style="margin:0 0 4px">✂️ Quitar fondo</h3><p class="small muted" style="margin:0 0 10px">Local y gratis. Funciona mejor con fondos lisos (un color parejo).</p>';
      const prev = el('div', { style: 'background:conic-gradient(#e2e8f0 25%,#fff 0 50%,#e2e8f0 0 75%,#fff 0) 0/24px 24px;border:1px solid #e2e8f0;border-radius:10px;min-height:180px;display:grid;place-items:center;overflow:hidden' });
      const img = el('img', { style: 'max-width:100%;max-height:260px;display:block' }); prev.appendChild(img); card.appendChild(prev);
      const row = el('div', { style: 'margin:10px 0' }); row.innerHTML = '<p class="small muted" style="margin:0 0 2px">Sensibilidad (súbela si queda fondo; bájala si se come la imagen)</p>';
      const sl = el('input', { type: 'range', min: 8, max: 90, value: 32, style: 'width:100%' }); row.appendChild(sl); card.appendChild(row);
      const imgEl = new Image(); let out = src;
      const recompute = () => { try { out = removeBG(imgEl, +sl.value); img.src = out; } catch (e) { toast('⚠️ No se pudo procesar esta imagen'); } };
      imgEl.onload = recompute; imgEl.src = src;
      let t; sl.oninput = () => { clearTimeout(t); t = setTimeout(recompute, 120); };
      const btns = el('div', { style: 'display:flex;gap:8px;justify-content:flex-end;margin-top:10px' });
      const cancel = el('button', { className: 'btn2', textContent: 'Cancelar' }); cancel.onclick = () => ov.remove();
      const ok = el('button', { className: 'btn2 pri', textContent: '✂️ Aplicar' }); ok.onclick = () => { snap(); o.src = out; const ni = new Image(); ni.onload = draw; ni.src = out; o._img = ni; ov.remove(); toast('✂️ Fondo quitado'); };
      btns.appendChild(cancel); btns.appendChild(ok); card.appendChild(btns);
      ov.appendChild(card); ov.onclick = e => { if (e.target === ov) ov.remove(); }; document.body.appendChild(ov);
    }

    function exportar(fmt) {
      const nombre = (S.titulo || 'profetok').replace(/[^\w\-]+/g, '_').slice(0, 40);
      if (fmt === 'svg') { bajar(new Blob([exportarSVG()], { type: 'image/svg+xml' }), nombre + '.svg'); return; }
      const scale = 2, c2 = el('canvas', { width: S.W * scale, height: S.H * scale }), g2 = c2.getContext('2d'); g2.scale(scale, scale);
      bgFill(g2, S); for (const o of S.objs) if (!o.oculto) objPaint(g2, o);
      dibujarMarca(g2, S);
      if (fmt === 'png') { c2.toBlob(bl => bajar(bl, nombre + '.png'), 'image/png'); }
      else { const jpeg = c2.toDataURL('image/jpeg', .85); const blob = jpegPdf(jpeg, c2.width, c2.height); bajar(blob, nombre + '.pdf'); }
    }
    function bajar(blob, nombre) { const a = el('a', { href: URL.createObjectURL(blob), download: nombre }); document.body.appendChild(a); a.click(); setTimeout(() => { a.remove(); URL.revokeObjectURL(a.href); }, 2000); toast('⬇ Descargado: ' + nombre); }

    // ---------- marca de agua PROFETOK (configurable; va en las descargas) ----------
    function marcaFS(St) { const m = St.marca || {}; return Math.round(Math.max(St.W, St.H) * (0.018 + (m.tam || 3) * 0.012)); }
    function dibujarMarca(g2, St) {
      const m = St.marca; if (!m || !m.on) return;
      const txt = String(m.texto || 'PROFETOK').toUpperCase().slice(0, 24), fs = marcaFS(St), pad = fs * 0.6, op = m.op != null ? m.op : 0.5;
      g2.save(); g2.fillStyle = '#0284c7'; g2.globalAlpha = op; g2.font = '800 ' + fs + 'px Arial, sans-serif';
      if (m.pos === 'tile') {
        g2.globalAlpha = op * 0.5; g2.textAlign = 'left'; g2.textBaseline = 'alphabetic';
        g2.translate(St.W / 2, St.H / 2); g2.rotate(-Math.PI / 6); g2.translate(-St.W / 2, -St.H / 2);
        const tw = g2.measureText(txt).width + fs * 2;
        for (let y = fs; y < St.H * 1.4; y += fs * 3.2) for (let x = -St.W * 0.25; x < St.W * 1.25; x += tw) g2.fillText(txt, x, y);
      } else {
        const p = m.pos || 'br';
        g2.textAlign = (p === 'bl' || p === 'tl') ? 'left' : (p === 'c' ? 'center' : 'right');
        g2.textBaseline = p === 'c' ? 'middle' : 'alphabetic';
        const x = p === 'bl' || p === 'tl' ? pad : (p === 'c' ? St.W / 2 : St.W - pad);
        const y = p === 'tl' || p === 'tr' ? fs + pad : (p === 'c' ? St.H / 2 : St.H - pad);
        g2.fillText(txt, x, y);
      }
      g2.restore();
    }

    // ---------- exportar SVG (vectorial) ----------
    function exportarSVG() {
      const W = S.W, H = S.H, A = o => (o.alpha != null && o.alpha < 1) ? ' opacity="' + o.alpha + '"' : '';
      let defs = '', body = '';
      if (GRAD[S.bg]) { defs += '<linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="' + GRAD[S.bg][0] + '"/><stop offset="1" stop-color="' + GRAD[S.bg][1] + '"/></linearGradient>'; body += '<rect width="' + W + '" height="' + H + '" fill="url(#bg)"/>'; }
      else body += '<rect width="' + W + '" height="' + H + '" fill="' + (S.bg === 'negro' ? '#0f2419' : S.bg === 'bgcolor' ? S.bgColor : '#ffffff') + '"/>';
      const norm = o => ({ x: Math.min(o.x, o.x + o.w), y: Math.min(o.y, o.y + o.h), w: Math.abs(o.w), h: Math.abs(o.h) });
      const rasterObj = o => { const cc = el('canvas', { width: S.W, height: S.H }); objPaint(cc.getContext('2d'), o); return '<image x="0" y="0" width="' + S.W + '" height="' + S.H + '" href="' + cc.toDataURL('image/png') + '"/>'; };
      for (const o of S.objs) {
        if (o.oculto) continue;
        // Texto con efectos/curva o imagen con filtro: se rasteriza para que el SVG salga idéntico.
        if ((o.t === 'text' && (o.curva || (o.efecto && Object.keys(o.efecto).length) || o.espaciado)) || (o.t === 'image' && o.filtro)) { body += rasterObj(o); continue; }
        const col = o.color || '#000', wd = o.width || 2, sf = o.fill ? col : 'none';
        if (o.t === 'rect') { const n = norm(o); body += '<rect x="' + n.x + '" y="' + n.y + '" width="' + n.w + '" height="' + n.h + '" fill="' + sf + '" stroke="' + col + '" stroke-width="' + wd + '"' + A(o) + '/>'; }
        else if (o.t === 'ellipse') { const n = norm(o); body += '<ellipse cx="' + (n.x + n.w / 2) + '" cy="' + (n.y + n.h / 2) + '" rx="' + (n.w / 2) + '" ry="' + (n.h / 2) + '" fill="' + sf + '" stroke="' + col + '" stroke-width="' + wd + '"' + A(o) + '/>'; }
        else if (o.t === 'triangle') { const n = norm(o); body += '<polygon points="' + (n.x + n.w / 2) + ',' + n.y + ' ' + n.x + ',' + (n.y + n.h) + ' ' + (n.x + n.w) + ',' + (n.y + n.h) + '" fill="' + sf + '" stroke="' + col + '" stroke-width="' + wd + '"' + A(o) + '/>'; }
        else if (o.t === 'rrect') { const n = norm(o), r = Math.min(o.r || 24, n.w / 2, n.h / 2); body += '<rect x="' + n.x + '" y="' + n.y + '" width="' + n.w + '" height="' + n.h + '" rx="' + r + '" fill="' + sf + '" stroke="' + col + '" stroke-width="' + wd + '"' + A(o) + '/>'; }
        else if (o.t === 'star') { const n = norm(o), cx = n.x + n.w / 2, cy = n.y + n.h / 2, np = o.picos || 5; let pts = ''; for (let i = 0; i < np * 2; i++) { const a = -Math.PI / 2 + i * Math.PI / np, rr = i % 2 ? .42 : 1; pts += (cx + Math.cos(a) * n.w / 2 * rr).toFixed(1) + ',' + (cy + Math.sin(a) * n.h / 2 * rr).toFixed(1) + ' '; } body += '<polygon points="' + pts.trim() + '" fill="' + sf + '" stroke="' + col + '" stroke-width="' + wd + '"' + A(o) + '/>'; }
        else if (o.t === 'heart') { const n = norm(o), x = n.x, y = n.y, w = n.w, h = n.h, cx = x + w / 2; const d = 'M ' + cx + ' ' + (y + h * .32) + ' C ' + (x + w * .5) + ' ' + (y + h * .06) + ' ' + x + ' ' + (y + h * .06) + ' ' + x + ' ' + (y + h * .36) + ' C ' + x + ' ' + (y + h * .62) + ' ' + cx + ' ' + (y + h * .78) + ' ' + cx + ' ' + (y + h) + ' C ' + cx + ' ' + (y + h * .78) + ' ' + (x + w) + ' ' + (y + h * .62) + ' ' + (x + w) + ' ' + (y + h * .36) + ' C ' + (x + w) + ' ' + (y + h * .06) + ' ' + (x + w * .5) + ' ' + (y + h * .06) + ' ' + cx + ' ' + (y + h * .32) + ' Z'; body += '<path d="' + d + '" fill="' + sf + '" stroke="' + col + '" stroke-width="' + wd + '"' + A(o) + '/>'; }
        else if (o.t === 'bubble') { const n = norm(o), x = n.x, y = n.y, w = n.w, h = n.h, r = Math.min(26, w / 4, h / 4), bh = Math.max(1, h - h * .22); const d = 'M ' + (x + r) + ' ' + y + ' H ' + (x + w - r) + ' Q ' + (x + w) + ' ' + y + ' ' + (x + w) + ' ' + (y + r) + ' V ' + (y + bh - r) + ' Q ' + (x + w) + ' ' + (y + bh) + ' ' + (x + w - r) + ' ' + (y + bh) + ' H ' + (x + w * .34) + ' L ' + (x + w * .20) + ' ' + (y + h) + ' L ' + (x + w * .24) + ' ' + (y + bh) + ' H ' + (x + r) + ' Q ' + x + ' ' + (y + bh) + ' ' + x + ' ' + (y + bh - r) + ' V ' + (y + r) + ' Q ' + x + ' ' + y + ' ' + (x + r) + ' ' + y + ' Z'; body += '<path d="' + d + '" fill="' + sf + '" stroke="' + col + '" stroke-width="' + wd + '"' + A(o) + '/>'; }
        else if (o.t === 'line' || o.t === 'arrow') { body += '<line x1="' + o.x1 + '" y1="' + o.y1 + '" x2="' + o.x2 + '" y2="' + o.y2 + '" stroke="' + col + '" stroke-width="' + wd + '" stroke-linecap="round"' + A(o) + '/>'; if (o.t === 'arrow') { const a = Math.atan2(o.y2 - o.y1, o.x2 - o.x1), L = 12 + wd * 1.5; body += '<polyline points="' + (o.x2 - L * Math.cos(a - .4)) + ',' + (o.y2 - L * Math.sin(a - .4)) + ' ' + o.x2 + ',' + o.y2 + ' ' + (o.x2 - L * Math.cos(a + .4)) + ',' + (o.y2 - L * Math.sin(a + .4)) + '" fill="none" stroke="' + col + '" stroke-width="' + wd + '" stroke-linecap="round"/>'; } }
        else if (o.t === 'path') { const pts = (o.pts || []).map(p => p.x + ',' + p.y).join(' '); if (pts) body += '<polyline points="' + pts + '" fill="none" stroke="' + col + '" stroke-width="' + (o.width || 3) + '" stroke-linecap="round" stroke-linejoin="round"' + A(o) + '/>'; }
        else if (o.t === 'text') { const sz = o.size || 28, lines = String(o.text || '').split('\n'); body += '<text x="' + o.x + '" y="' + (o.y + sz * 0.85) + '" font-family="' + esc(o.font || 'Arial, sans-serif') + '" font-size="' + sz + '" font-weight="' + (o.bold ? '700' : '400') + '" fill="' + col + '"' + A(o) + '>' + lines.map((ln, i) => '<tspan x="' + o.x + '" dy="' + (i ? sz * 1.25 : 0) + '">' + esc(ln) + '</tspan>').join('') + '</text>'; }
        else if (o.t === 'note') { const n = norm(o); body += '<rect x="' + n.x + '" y="' + n.y + '" width="' + n.w + '" height="' + n.h + '" rx="10" fill="' + (o.color || '#fde68a') + '"' + A(o) + '/>'; const cpl = Math.max(6, Math.floor((n.w - 20) / 9)), ws = String(o.text || '').split(/\s+/); let ln = '', yy = n.y + 26; for (const w of ws) { if ((ln + ' ' + w).length > cpl && ln) { body += '<text x="' + (n.x + 10) + '" y="' + yy + '" font-family="Arial" font-size="16" fill="#1f2937">' + esc(ln) + '</text>'; ln = w; yy += 20; } else ln = ln ? ln + ' ' + w : w; } if (ln) body += '<text x="' + (n.x + 10) + '" y="' + yy + '" font-family="Arial" font-size="16" fill="#1f2937">' + esc(ln) + '</text>'; }
        else if (o.t === 'svg' && o.paths) { const vb = o.vb || [0, 0, 100, 100], sx = o.w / vb[2], sy = o.h / vb[3]; let inner = ''; for (const pa of o.paths) inner += '<path d="' + pa.d + '" fill="' + (pa.fill || 'none') + '"' + (pa.stroke ? ' stroke="' + pa.stroke + '" stroke-width="' + (pa.sw || 2) + '" stroke-linecap="round" stroke-linejoin="round"' : '') + '/>'; body += '<g transform="translate(' + o.x + ' ' + o.y + ') scale(' + sx.toFixed(4) + ' ' + sy.toFixed(4) + ') translate(' + (-vb[0]) + ' ' + (-vb[1]) + ')"' + A(o) + '>' + inner + '</g>'; }
        else if (o.t === 'image' && o.src) { const n = norm(o); body += '<image x="' + n.x + '" y="' + n.y + '" width="' + n.w + '" height="' + n.h + '" href="' + o.src + '"' + A(o) + '/>'; }
      }
      body += marcaSVG();
      return '<svg xmlns="http://www.w3.org/2000/svg" width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '"><defs>' + defs + '</defs>' + body + '</svg>';
    }
    function marcaSVG() {
      const m = S.marca; if (!m || !m.on) return '';
      const txt = esc(String(m.texto || 'PROFETOK').toUpperCase().slice(0, 24)), fs = marcaFS(S), pad = fs * 0.6, op = m.op != null ? m.op : 0.5, p = m.pos || 'br';
      if (p === 'tile') { let t = ''; const step = fs * 10; for (let y = fs; y < S.H * 1.4; y += fs * 3.2) for (let x = -S.W * 0.25; x < S.W * 1.25; x += step) t += '<text x="' + x + '" y="' + y + '" font-family="Arial" font-weight="800" font-size="' + fs + '" fill="#0284c7" opacity="' + (op * 0.5) + '">' + txt + '</text>'; return '<g transform="rotate(-30 ' + (S.W / 2) + ' ' + (S.H / 2) + ')">' + t + '</g>'; }
      const anchor = (p === 'bl' || p === 'tl') ? 'start' : (p === 'c' ? 'middle' : 'end');
      const x = p === 'bl' || p === 'tl' ? pad : (p === 'c' ? S.W / 2 : S.W - pad);
      const y = p === 'tl' || p === 'tr' ? fs + pad : (p === 'c' ? S.H / 2 : S.H - pad);
      return '<text x="' + x + '" y="' + y + '" text-anchor="' + anchor + '" font-family="Arial" font-weight="800" font-size="' + fs + '" fill="#0284c7" opacity="' + op + '">' + txt + '</text>';
    }

    // ---------- panel de marca de agua ----------
    function panelMarca(c) {
      const m = S.marca; c.insertAdjacentHTML('beforeend', '<p class="small muted" style="margin:0 0 8px">La firma <b>PROFETOK</b> va en tus descargas (PNG, SVG, PDF). Muévela, achícala o quítala.</p>');
      const chk = el('label', { style: 'display:flex;align-items:center;gap:8px;font-weight:700;margin-bottom:10px;cursor:pointer' });
      const cb = el('input', { type: 'checkbox', checked: !!m.on }); cb.onchange = () => { m.on = cb.checked; S.dirty = true; draw(); }; chk.appendChild(cb); chk.appendChild(el('span', { textContent: 'Mostrar marca de agua' })); c.appendChild(chk);
      const tx = el('input', { value: m.texto || 'PROFETOK', placeholder: 'PROFETOK', style: 'width:100%;border:1px solid #e2e8f0;border-radius:9px;padding:8px;margin-bottom:10px' }); tx.oninput = () => { m.texto = tx.value.toUpperCase().slice(0, 24); S.dirty = true; draw(); }; c.appendChild(tx);
      c.appendChild(el('p', { className: 'small muted', style: 'margin:0 0 4px', textContent: 'Posición' }));
      const posg = el('div', { className: 'tic-grid' });
      for (const [k, t] of [['br', '↘ Abajo der.'], ['bl', '↙ Abajo izq.'], ['tr', '↗ Arriba der.'], ['tl', '↖ Arriba izq.'], ['c', '⊙ Centro'], ['tile', '▦ Repetida']]) { const ch = el('div', { className: 'tic-chip' + (m.pos === k ? ' on' : ''), textContent: t }); ch.onclick = () => { m.pos = k; S.dirty = true; posg.querySelectorAll('.tic-chip').forEach(z => z.classList.remove('on')); ch.classList.add('on'); draw(); }; posg.appendChild(ch); }
      c.appendChild(posg);
      const row = (lbl, min, max, val, fn) => { const w = el('div', { style: 'margin-top:10px' }); w.appendChild(el('p', { className: 'small muted', style: 'margin:0 0 2px', textContent: lbl })); const r = el('input', { type: 'range', min, max, value: val, style: 'width:100%' }); r.oninput = () => { fn(+r.value); S.dirty = true; draw(); }; w.appendChild(r); c.appendChild(w); };
      row('Tamaño', 1, 6, m.tam || 3, v => m.tam = v);
      row('Opacidad', 10, 90, Math.round((m.op != null ? m.op : 0.5) * 100), v => m.op = v / 100);
    }

    // ---------- panel de capas ----------
    function panelCapas(c) {
      const lista = el('div'); c.appendChild(lista);
      const nombreDe = o => o.nombre || (o.t === 'text' ? '“' + String(o.text || '').slice(0, 18) + '”' : o.t === 'image' ? '🖼️ Imagen' : o.t === 'note' ? '🗒️ Nota' : ({ rect: '▭ Rectángulo', rrect: '▢ Caja redonda', ellipse: '⬭ Círculo', triangle: '🔺 Triángulo', star: '⭐ Estrella', heart: '❤️ Corazón', bubble: '💬 Globo', line: '╱ Línea', arrow: '↗ Flecha', path: '✏️ Trazo' }[o.t] || o.t));
      const pinta = () => {
        lista.innerHTML = S.objs.length ? '' : '<p class="small muted">Aún no hay objetos. Agrega texto, formas o imágenes.</p>';
        for (let i = S.objs.length - 1; i >= 0; i--) {
          const o = S.objs[i], row = el('div', { style: 'display:flex;align-items:center;gap:4px;padding:5px 6px;border-radius:8px;margin-bottom:3px;background:' + (S.sel === i ? '#e0f2fe' : '#f8fafc') });
          const nm = el('span', { textContent: nombreDe(o), title: 'Clic para seleccionar · doble clic para renombrar', style: 'flex:1;font-size:13px;cursor:pointer;overflow:hidden;text-overflow:ellipsis;white-space:nowrap' + (o.oculto ? ';opacity:.45' : '') });
          nm.onclick = () => { S.sel = i; draw(); pinta(); };
          nm.ondblclick = () => { const v = prompt('Nombre de la capa:', nombreDe(o)); if (v != null) { o.nombre = v.slice(0, 30); S.dirty = true; pinta(); } };
          const ic = (txt, title, fn) => { const b = el('button', { textContent: txt, title, style: 'border:none;background:none;cursor:pointer;font-size:15px;padding:2px;line-height:1' }); b.onclick = fn; return b; };
          row.appendChild(nm);
          row.appendChild(ic(o.oculto ? '🙈' : '👁️', 'Mostrar/ocultar', () => { o.oculto = !o.oculto; S.dirty = true; draw(); pinta(); }));
          row.appendChild(ic(o.bloq ? '🔒' : '🔓', 'Bloquear/desbloquear', () => { o.bloq = !o.bloq; S.dirty = true; pinta(); }));
          row.appendChild(ic('⬆️', 'Traer al frente', () => { if (i < S.objs.length - 1) { snap(); S.objs.splice(i + 1, 0, S.objs.splice(i, 1)[0]); S.sel = i + 1; draw(); pinta(); } }));
          row.appendChild(ic('⬇️', 'Enviar atrás', () => { if (i > 0) { snap(); S.objs.splice(i - 1, 0, S.objs.splice(i, 1)[0]); S.sel = i - 1; draw(); pinta(); } }));
          row.appendChild(ic('🗑️', 'Eliminar', () => { snap(); S.objs.splice(i, 1); S.sel = -1; draw(); pinta(); }));
          lista.appendChild(row);
        }
      };
      pinta();
    }

    // ---------- guardar ----------
    async function guardar(silent) {
      const datos = JSON.stringify({ bg: S.bg, bgColor: S.bgColor, w: S.W, h: S.H, marca: S.marca, objs: S.objs.map(o => { const c = { ...o }; delete c._img; return c; }) });
      if (datos.length > 3.5e6) { if (!silent) toast('⚠️ El trabajo pesa mucho. Usa menos imágenes o más livianas.'); return; }
      try { const r = await api('tic/guardar', { id: S.id, tipo: S.tipo, titulo: S.titulo, datos }); S.id = r.id; S.dirty = false; if (typeof setGuardo === 'function') setGuardo('✓ Guardado'); if (!silent) toast('💾 Guardado'); } catch (e) { if (typeof setGuardo === 'function') setGuardo('⚠️ sin guardar'); if (!silent) toast('⚠️ ' + e.message); }
    }

    // ---------- cargar existente ----------
    async function cargar() {
      if (!id) { ajustar(); if (abrirAsistente) togglePanel('asistente'); else if (diseno) togglePanel('plantillas'); return; }
      try { const r = await api('tic/pizarra?id=' + id); S.titulo = r.titulo; titIn.value = r.titulo; const d = r.datos || {}; S.bg = d.bg || 'blanco'; S.bgColor = d.bgColor || '#ffffff'; S.W = d.w || S.W; S.H = d.h || S.H; if (d.marca) S.marca = d.marca; S.objs = d.objs || []; S.objs.forEach(o => { if (o.t === 'image' && o.src) { const im = new Image(); im.onload = draw; im.src = o.src; o._img = im; } }); } catch (e) { toast('⚠️ No se pudo cargar'); } ajustar();
    }

    // ---------- cerrar ----------
    function cerrar() { if (COL && COL.timer) clearInterval(COL.timer); if (autosaveT) clearInterval(autosaveT); ro.disconnect(); window.removeEventListener('keydown', onKey); root.remove(); document.body.style.overflow = ''; const list = document.querySelector('#ticList'); if (list) cargarLista(list); }
    function onKey(e) {
      const t = e.target; if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
      if ((e.ctrlKey || e.metaKey) && e.key === 'z') { e.preventDefault(); return undo(); }
      if ((e.ctrlKey || e.metaKey) && (e.key === 'y' || (e.shiftKey && e.key === 'Z'))) { e.preventDefault(); return redo(); }
      if ((e.ctrlKey || e.metaKey) && (e.key === 'd' || e.key === 'D') && S.sel >= 0) { e.preventDefault(); return duplicarSel(); }
      if ((e.ctrlKey || e.metaKey) && e.key === 's') { e.preventDefault(); return guardar(); }
      if (S.sel < 0) return;
      if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); snap(); S.objs.splice(S.sel, 1); S.sel = -1; return draw(); }
      if (e.key === 'Escape') { S.sel = -1; return draw(); }
      const step = e.shiftKey ? 10 : 1; let dx = 0, dy = 0;
      if (e.key === 'ArrowLeft') dx = -step; else if (e.key === 'ArrowRight') dx = step; else if (e.key === 'ArrowUp') dy = -step; else if (e.key === 'ArrowDown') dy = step; else return;
      e.preventDefault(); const o = S.objs[S.sel], orig = clone(o); moveObj(o, orig, dx, dy); S.dirty = true; draw();
    }
    window.addEventListener('keydown', onKey);
    if (diseno && !esInvitado) autosaveT = setInterval(() => { if (S.dirty && S.objs.length) { setGuardo('Guardando…'); guardar(true); } }, 6000);
    canvas.addEventListener('wheel', e => { e.preventDefault(); zoom(e.deltaY < 0 ? 1.1 : 1 / 1.1); }, { passive: false });

    // ====== 🤝 COLABORACIÓN (sincroniza por sondeo, cambios por objeto) ======
    let COL = null;
    const nid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    const sigOf = o => JSON.stringify(o, (k, v) => k === '_img' ? undefined : v);
    const limpiaObj = o => { const c = { ...o }; delete c._img; return c; };
    const asignarIds = () => { for (const o of S.objs) if (!o.id) o.id = nid(); };
    async function apiPub(ruta, metodo, body) {
      const r = await fetch('/api/tic/' + ruta, metodo === 'GET'
        ? { headers: { accept: 'application/json' } }
        : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body || {}) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || 'Error de red');
      return j;
    }
    function mostrarVivo() { const n = COL ? COL.online : 0; vivoChip.style.display = COL ? 'inline-flex' : 'none'; vivoChip.textContent = '🟢 ' + (n > 1 ? n + ' editando' : 'En vivo'); }
    function colabIniciar(tok, rev) {
      asignarIds();
      COL = { tok, cid: nid() + nid(), rev: rev || 0, sent: new Map(), online: 1, enviando: false, bgSig: S.bg + '|' + S.bgColor, timer: null };
      for (const o of S.objs) COL.sent.set(o.id, sigOf(o));
      mostrarVivo();
      COL.timer = setInterval(colabTick, 1300);
      setTimeout(colabTick, 250);
    }
    async function colabEntrar() { // el invitado abre la pizarra por el enlace
      try {
        const d = await apiPub('piz-abrir?t=' + encodeURIComponent(colabTok), 'GET');
        S.titulo = d.titulo || 'Pizarra'; titIn.value = S.titulo;
        const dt = d.datos || {}; S.bg = dt.bg || 'blanco'; S.bgColor = dt.bgColor || '#ffffff'; S.W = dt.w || S.W; S.H = dt.h || S.H;
        S.objs = Array.isArray(dt.objs) ? dt.objs : [];
        S.objs.forEach(o => { if (!o.id) o.id = nid(); if (o.t === 'image' && o.src) { const im = new Image(); im.onload = draw; im.src = o.src; o._img = im; } });
        colabIniciar(colabTok, d.rev || 0);
      } catch (e) { toast('⚠️ No se pudo abrir la pizarra compartida. El enlace puede estar mal o fue borrada.'); }
      ajustar();
    }
    function aplicarRemoto(op) {
      if (!op) return false;
      if (op.k === 'clear') { S.objs = []; S.sel = -1; return true; }
      if (op.k === 'bg') { S.bg = op.bg || S.bg; S.bgColor = op.bgColor || S.bgColor; COL.bgSig = S.bg + '|' + S.bgColor; return true; }
      if (op.k === 'del') { const i = S.objs.findIndex(o => o.id === op.id); if (i >= 0) { S.objs.splice(i, 1); if (S.sel === i) S.sel = -1; } COL.sent.delete(op.id); return true; }
      if (op.k === 'add' || op.k === 'upd') {
        const o = op.o; if (!o || !o.id) return false;
        if (o.t === 'image' && o.src) { const im = new Image(); im.onload = draw; im.src = o.src; o._img = im; }
        const i = S.objs.findIndex(x => x.id === o.id);
        if (i >= 0) S.objs[i] = o; else S.objs.push(o);
        COL.sent.set(o.id, sigOf(o));
        return true;
      }
      return false;
    }
    async function colabTick() {
      if (!COL || COL.enviando) return;
      if (drawing || moving || resizing || panStart) return; // no pisar un gesto en curso
      COL.enviando = true;
      try {
        asignarIds();
        const ops = [], vistos = new Set(), bgSig = S.bg + '|' + S.bgColor;
        if (bgSig !== COL.bgSig) ops.push({ k: 'bg', bg: S.bg, bgColor: S.bgColor });
        for (const o of S.objs) { vistos.add(o.id); const s = sigOf(o); if (COL.sent.get(o.id) !== s) ops.push({ k: COL.sent.has(o.id) ? 'upd' : 'add', o: limpiaObj(o) }); }
        for (const idp of [...COL.sent.keys()]) if (!vistos.has(idp)) ops.push({ k: 'del', id: idp });
        if (ops.length) {
          const r = await apiPub('piz-op', 'POST', { t: COL.tok, cid: COL.cid, ops });
          COL.rev = r.rev; COL.online = r.online; COL.bgSig = bgSig;
          for (const o of S.objs) COL.sent.set(o.id, sigOf(o));
          for (const idp of [...COL.sent.keys()]) if (!vistos.has(idp)) COL.sent.delete(idp);
        }
        const c = await apiPub('piz-cambios?t=' + encodeURIComponent(COL.tok) + '&cid=' + COL.cid + '&desde=' + COL.rev, 'GET');
        COL.online = c.online; let cambio = false;
        if (c.full) {
          const dt = c.full; S.bg = dt.bg || S.bg; S.bgColor = dt.bgColor || S.bgColor; S.objs = Array.isArray(dt.objs) ? dt.objs : [];
          S.objs.forEach(o => { if (!o.id) o.id = nid(); if (o.t === 'image' && o.src && !o._img) { const im = new Image(); im.onload = draw; im.src = o.src; o._img = im; } });
          COL.sent = new Map(S.objs.map(o => [o.id, sigOf(o)])); COL.bgSig = S.bg + '|' + S.bgColor; COL.rev = c.rev; cambio = true;
        } else if (c.ops && c.ops.length) {
          for (const it of c.ops) { if (aplicarRemoto(it.op)) cambio = true; COL.rev = Math.max(COL.rev, it.rev); }
        }
        mostrarVivo();
        if (cambio && !(drawing || moving || resizing)) draw();
      } catch (e) { /* un fallo de red no corta la sesión */ }
      finally { if (COL) COL.enviando = false; }
    }
    async function compartirPiz() {
      if (!S.id) { await guardar(); if (!S.id) return; }
      asignarIds(); await guardar();
      let r; try { r = await api('tic/piz-compartir', { id: S.id }); } catch (e) { return toast('⚠️ ' + e.message); }
      const link = location.origin + '/pizarra.html?t=' + r.token;
      mostrarEnlace(link);
      if (!COL) colabIniciar(r.token, r.rev || 0);
    }
    function mostrarEnlace(link) {
      const ov = el('div'); ov.style.cssText = 'position:fixed;inset:0;z-index:9999;background:rgba(15,23,42,.55);display:grid;place-items:center;padding:18px';
      const card = el('div'); card.style.cssText = 'background:#fff;border-radius:16px;padding:18px;max-width:440px;width:100%;box-shadow:0 20px 60px rgba(0,0,0,.3)';
      card.innerHTML = '<b style="font-size:17px">🔗 Compartir pizarra</b><p style="margin:6px 0 10px;color:#475569;font-size:14px">Cualquiera con este enlace puede <b>editar esta pizarra contigo, en vivo</b>. Compártelo con tus alumnos por WhatsApp. 💡 Para dejar de compartir, vuelve a Compartir y usa «Renovar enlace».</p>';
      const inp = el('input', { value: link, readOnly: true }); inp.style.cssText = 'width:100%;padding:9px;border:1px solid #cbd5e1;border-radius:9px;font-size:13px';
      card.appendChild(inp);
      const row = el('div'); row.style.cssText = 'display:flex;gap:8px;justify-content:flex-end;margin-top:10px;flex-wrap:wrap';
      const wa = el('a', { className: 'btn2', textContent: '📲 WhatsApp', target: '_blank', href: 'https://wa.me/?text=' + encodeURIComponent('✏️ Editemos juntos esta pizarra en ProfeTok: ' + link) });
      const nue = el('button', { className: 'btn2', textContent: '♻️ Renovar enlace' }); nue.onclick = async () => { try { const r2 = await api('tic/piz-compartir', { id: S.id, revocar: 1 }); ov.remove(); mostrarEnlace(location.origin + '/pizarra.html?t=' + r2.token); if (COL) COL.tok = r2.token; toast('🔁 Enlace renovado. El anterior ya no sirve.'); } catch (e) { toast('⚠️ ' + e.message); } };
      const cp = el('button', { className: 'btn2 pri', textContent: '📋 Copiar' }); cp.onclick = () => { inp.select(); try { navigator.clipboard.writeText(link); } catch (e) { document.execCommand('copy'); } toast('✅ Enlace copiado'); };
      const cerr = el('button', { className: 'btn2', textContent: 'Listo' }); cerr.onclick = () => ov.remove();
      row.appendChild(wa); row.appendChild(nue); row.appendChild(cp); row.appendChild(cerr); card.appendChild(row);
      ov.appendChild(card); document.body.appendChild(ov); ov.onclick = e => { if (e.target === ov) ov.remove(); };
      inp.focus(); inp.select();
    }

    resize(); if (colabTok) colabEntrar(); else cargar();
  }

  // PDF mínimo con una imagen JPEG embebida (DCTDecode). Devuelve Blob.
  function jpegPdf(jpegDataUrl, wpx, hpx) {
    const bin = atob(jpegDataUrl.split(',')[1]); const img = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) img[i] = bin.charCodeAt(i);
    const enc = s => { const a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return a; };
    const parts = []; let len = 0; const off = []; const push = b => { parts.push(b); len += b.length; };
    const W = wpx, H = hpx;
    push(enc('%PDF-1.4\n'));
    const obj = (n, body) => { off[n] = len; push(enc(n + ' 0 obj\n' + body + '\n')); };
    obj(1, '<</Type/Catalog/Pages 2 0 R>>');
    obj(2, '<</Type/Pages/Kids[3 0 R]/Count 1>>');
    obj(3, `<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${W} ${H}]/Resources<</XObject<</Im0 4 0 R>>>>/Contents 5 0 R>>`);
    off[4] = len; push(enc(`4 0 obj\n<</Type/XObject/Subtype/Image/Width ${W}/Height ${H}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${img.length}>>\nstream\n`)); push(img); push(enc('\nendstream\nendobj\n'));
    const cont = `q ${W} 0 0 ${H} 0 0 cm /Im0 Do Q`; obj(5, `<</Length ${cont.length}>>\nstream\n${cont}\nendstream`);
    const xref = len; let x = `xref\n0 6\n0000000000 65535 f \n`; for (let n = 1; n <= 5; n++) x += String(off[n]).padStart(10, '0') + ' 00000 n \n'; push(enc(x));
    push(enc(`trailer\n<</Size 6/Root 1 0 R>>\nstartxref\n${xref}\n%%EOF`));
    return new Blob(parts, { type: 'application/pdf' });
  }

  // Plantillas profesionales del estudio de diseño (ProfeCrea). Cada una es composición real de objetos.
  function plantillasDiseno() {
    const navy = '#0f172a', gold = '#d4a017', brown = '#b45309', sky = '#0284c7', white = '#ffffff', slate = '#475569';
    const T = (text, x, y, size, color, bold, font) => ({ t: 'text', x, y, text, size, color: color || navy, bold: !!bold, font: font || 'Arial, sans-serif' });
    const R = (x, y, w, h, color, width, fill) => ({ t: 'rect', x, y, w, h, color, width: width || 2, fill: !!fill });
    const E = (x, y, w, h, color, fill, alpha) => ({ t: 'ellipse', x, y, w, h, color, width: 2, fill: !!fill, alpha: alpha == null ? 1 : alpha });
    const L = (x1, y1, x2, y2, color, width) => ({ t: 'line', x1, y1, x2, y2, color, width: width || 2 });
    return [
      {
        n: '🏅 Diploma', w: 1350, h: 1000, bg: 'bgcolor', bgc: '#fffdf7', objs: [
          R(45, 45, 1260, 910, brown, 10, false), R(68, 68, 1214, 864, gold, 3, false),
          E(600, 92, 150, 150, gold, true), T('🏅', 648, 118, 92),
          T('DIPLOMA DE HONOR', 310, 290, 74, brown, true, 'Georgia, serif'),
          T('Se otorga a:', 300, 440, 40, slate), L(300, 575, 1050, 575, '#cbd5e1', 2),
          T('por su destacado desempeño durante el año escolar.', 300, 620, 30, slate),
          L(310, 835, 585, 835, navy, 2), L(765, 835, 1040, 835, navy, 2),
          T('Director(a)', 375, 850, 26, '#64748b'), T('Docente', 855, 850, 26, '#64748b')
        ]
      },
      {
        n: '📋 Normas del aula', w: 1080, h: 1350, bg: 'grad1', bgc: '#0ea5e9', objs: [
          R(70, 80, 940, 150, sky, 2, true), T('NORMAS DE\nNUESTRA AULA', 110, 100, 52, white, true),
          E(100, 330, 70, 70, '#f59e0b', true), T('1', 126, 346, 38, white, true), T('Escucho con atención', 205, 345, 40, navy),
          E(100, 490, 70, 70, '#ef4444', true), T('2', 126, 506, 38, white, true), T('Levanto la mano para hablar', 205, 505, 40, navy),
          E(100, 650, 70, 70, '#22c55e', true), T('3', 126, 666, 38, white, true), T('Cuido mis materiales', 205, 665, 40, navy),
          E(100, 810, 70, 70, '#8b5cf6', true), T('4', 126, 826, 38, white, true), T('Respeto a mis compañeros', 205, 825, 40, navy),
          T('¡Juntos aprendemos mejor! 🌟', 150, 1240, 40, white, true)
        ]
      },
      {
        n: '📅 Horario', w: 1350, h: 1000, bg: 'blanco', bgc: white, objs: (() => {
          const o = [T('HORARIO DE CLASES', 60, 45, 56, navy, true)], x0 = 60, y0 = 150, w = 1230, h = 790, col = w / 6, hh = 72;
          o.push(R(x0, y0, w, hh, sky, 2, true));
          ['Hora', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes'].forEach((d, i) => o.push(T(d, x0 + col * i + (i ? 30 : 40), y0 + 20, 26, white, true)));
          o.push(R(x0, y0, w, h, '#94a3b8', 2, false));
          for (let k = 1; k < 6; k++) o.push(L(x0 + col * k, y0, x0 + col * k, y0 + h, '#cbd5e1', 1));
          const rows = 7, rh = (h - hh) / rows;
          for (let r = 0; r <= rows; r++) o.push(L(x0, y0 + hh + rh * r, x0 + w, y0 + hh + rh * r, '#e2e8f0', 1));
          return o;
        })()
      },
      {
        n: '📓 Portada', w: 1080, h: 1350, bg: 'grad4', bgc: '#8b5cf6', objs: [
          E(760, -130, 520, 520, white, true, .12), E(-140, 1040, 440, 440, white, true, .10),
          T('CUADERNO DE', 100, 520, 44, white), T('Comunicación', 100, 580, 92, white, true),
          T('5° de Primaria · 2026', 100, 760, 40, white),
          R(100, 920, 640, 100, white, 3, false), T('Nombre:', 120, 952, 36, white)
        ]
      },
      {
        n: '⭐ Alumno del mes', w: 1350, h: 1000, bg: 'grad3', bgc: '#22c55e', objs: [
          R(165, 110, 1020, 780, white, 2, true),
          E(600, 155, 150, 150, gold, true), T('⭐', 648, 182, 86),
          T('ESTUDIANTE DEL MES', 360, 380, 60, navy, true),
          L(410, 560, 940, 560, '#cbd5e1', 2),
          T('¡Felicitaciones por tu esfuerzo y dedicación!', 370, 620, 32, slate)
        ]
      },
      {
        n: '💬 Frase', w: 1080, h: 1080, bg: 'grad2', bgc: '#f97316', objs: [
          E(780, 760, 420, 420, white, true, .12),
          T('«El esfuerzo\nde hoy es el\néxito de\nmañana»', 90, 230, 74, white, true, 'Georgia, serif'),
          T('— ProfeTok', 90, 900, 36, white)
        ]
      },
      {
        n: '🎉 Felicitaciones', w: 1080, h: 1080, bg: 'grad5', bgc: '#f59e0b', objs: [
          T('🎉', 450, 150, 170), T('¡FELICITACIONES!', 120, 500, 74, white, true),
          T('Por tu excelente trabajo', 250, 640, 42, white)
        ]
      },
      { n: '⬜ En blanco', w: 1080, h: 1080, bg: 'blanco', bgc: white, objs: [] }
    ];
  }

  // colores de notas adhesivas (estilo Miro); las notas rotan de color para una lluvia de ideas multicolor
  const NOTAS = ['#fde68a', '#bfdbfe', '#bbf7d0', '#fecaca', '#ddd6fe', '#fbcfe8'];

  // Plantillas de trabajo para la Pizarra (estilo Miro, pensadas para el aula). Composición de objetos propios.
  function plantillasPizarra() {
    const navy = '#0f172a', sky = '#0284c7', gray = '#94a3b8';
    const T = (text, x, y, size, color, bold) => ({ t: 'text', x, y, text, size, color: color || navy, bold: !!bold, font: 'Arial, sans-serif' });
    const R = (x, y, w, h, color, width, fill) => ({ t: 'rect', x, y, w, h, color, width: width || 2, fill: !!fill });
    const E = (x, y, w, h, color, fill, alpha) => ({ t: 'ellipse', x, y, w, h, color, width: 3, fill: !!fill, alpha: alpha == null ? 1 : alpha });
    const L = (x1, y1, x2, y2, color, width) => ({ t: 'line', x1, y1, x2, y2, color: color || gray, width: width || 2 });
    const A = (x1, y1, x2, y2, color) => ({ t: 'arrow', x1, y1, x2, y2, color: color || navy, width: 3 });
    const N = (x, y, text, color) => ({ t: 'note', x, y, w: 180, h: 120, text, color });
    return [
      {
        n: '🧠 Mapa mental', bg: 'blanco', objs: [
          L(640, 400, 320, 190), L(640, 400, 960, 190), L(640, 400, 320, 610), L(640, 400, 960, 610),
          E(500, 330, 280, 140, sky, false), T('Tema central', 548, 385, 30, sky, true),
          E(210, 130, 210, 110, '#f59e0b', false), T('Idea 1', 258, 170, 26, '#b45309', true),
          E(850, 130, 210, 110, '#22c55e', false), T('Idea 2', 900, 170, 26, '#15803d', true),
          E(210, 560, 210, 110, '#ec4899', false), T('Idea 3', 258, 600, 26, '#be185d', true),
          E(850, 560, 210, 110, '#8b5cf6', false), T('Idea 4', 900, 600, 26, '#6d28d9', true)
        ]
      },
      {
        n: '💡 Lluvia de ideas', bg: 'blanco', objs: [
          T('💡 Lluvia de ideas', 60, 40, 44, navy, true),
          N(90, 140, 'Idea…', NOTAS[0]), N(330, 180, 'Idea…', NOTAS[1]), N(580, 140, 'Idea…', NOTAS[2]),
          N(820, 190, 'Idea…', NOTAS[3]), N(230, 420, 'Idea…', NOTAS[4]), N(540, 440, 'Idea…', NOTAS[5]), N(850, 430, 'Idea…', NOTAS[1])
        ]
      },
      {
        n: '➡️ Mapa de proceso', bg: 'blanco', objs: [
          T('Proceso', 60, 40, 40, navy, true),
          R(80, 330, 220, 120, sky, 3, false), T('Paso 1', 140, 375, 30, sky, true),
          A(300, 390, 420, 390, '#94a3b8'),
          R(420, 330, 220, 120, '#22c55e', 3, false), T('Paso 2', 480, 375, 30, '#15803d', true),
          A(640, 390, 760, 390, '#94a3b8'),
          R(760, 330, 220, 120, '#f59e0b', 3, false), T('Paso 3', 820, 375, 30, '#b45309', true),
          A(980, 390, 1100, 390, '#94a3b8'),
          R(1100, 330, 160, 120, '#ec4899', 3, false), T('Fin', 1150, 375, 30, '#be185d', true)
        ]
      },
      {
        n: '📊 KWL (qué sé)', bg: 'blanco', objs: [
          L(443, 120, 443, 760, '#cbd5e1', 2), L(837, 120, 837, 760, '#cbd5e1', 2),
          R(40, 40, 400, 70, sky, 2, true), T('Qué SÉ', 150, 58, 32, '#fff', true),
          R(443, 40, 394, 70, '#22c55e', 2, true), T('Qué QUIERO saber', 500, 58, 30, '#fff', true),
          R(840, 40, 400, 70, '#f59e0b', 2, true), T('Qué APRENDÍ', 950, 58, 30, '#fff', true)
        ]
      },
      {
        n: '⚖️ Comparar', bg: 'blanco', objs: [
          L(640, 130, 640, 760, '#cbd5e1', 2),
          R(60, 40, 520, 70, sky, 2, true), T('Opción A', 230, 58, 32, '#fff', true),
          R(700, 40, 520, 70, '#8b5cf6', 2, true), T('Opción B', 870, 58, 32, '#fff', true)
        ]
      },
      {
        n: '🔵 Venn', bg: 'blanco', objs: [
          E(230, 230, 520, 520, '#0ea5e9', true, .35), E(530, 230, 520, 520, '#f59e0b', true, .35),
          T('Grupo A', 300, 300, 32, '#0369a1', true), T('Grupo B', 820, 300, 32, '#b45309', true),
          T('Ambos', 580, 470, 28, navy, true)
        ]
      }
    ];
  }

  // dibuja una plantilla {w,h,bg,bgColor,objs} en un contexto 2D (para miniaturas de la galería y para aplicarla)
  function pintar(g, spec) { const S2 = { W: spec.w, H: spec.h, bg: spec.bg, bgColor: spec.bgColor || '#ffffff' }; bgFill(g, S2); for (const o of (spec.objs || [])) objPaint(g, o); }
  window.TIC = { montar, pintar, abrirColab: (tok, ctx) => { if (ctx) CTX = ctx; abrirEditor('pizarra', null, false, tok); } };
})();
