/* 🖊️ Puntero / Anotar pantalla — estilo "Pointofix" para la clase.
   Un lienzo a pantalla completa (transparente o pizarrón) con barra flotante para dibujar sobre ProfeTok:
   lápiz, marcador, flecha, línea, rectángulo, círculo, texto, borrador, colores, deshacer, limpiar y guardar PNG.
   Sin librerías externas. window.PUNTERO.abrir(). */
(function () {
  'use strict';
  function estilos() {
    if (document.getElementById('pt-css')) return;
    const s = document.createElement('style'); s.id = 'pt-css'; s.textContent = `
.pt-ov{position:fixed;inset:0;z-index:999990;touch-action:none}
.pt-cv{position:absolute;inset:0;width:100%;height:100%;display:block;cursor:crosshair}
.pt-bar{position:fixed;left:50%;top:10px;transform:translateX(-50%);z-index:999992;display:flex;align-items:center;gap:5px;flex-wrap:wrap;justify-content:center;background:#0f172af2;border:1px solid #334155;border-radius:16px;padding:7px 9px;box-shadow:0 12px 36px -10px #000a;max-width:96vw;font-family:ui-sans-serif,system-ui,Arial}
.pt-b{width:38px;height:38px;border:none;border-radius:10px;background:#1e293b;color:#fff;font-size:18px;cursor:pointer;display:grid;place-items:center;line-height:1;flex:none}
.pt-b:hover{background:#334155}.pt-b.on{background:#0ea5e9}
.pt-c{width:26px;height:26px;border-radius:50%;border:2px solid #fff3;cursor:pointer;flex:none;padding:0}
.pt-c.on{border-color:#fff;transform:scale(1.14)}
.pt-sep{width:1px;height:28px;background:#334155;margin:0 3px;flex:none}
.pt-w{width:26px;height:26px;border-radius:10px;background:#1e293b;cursor:pointer;display:grid;place-items:center;flex:none}
.pt-w.on{background:#0ea5e9}.pt-w i{display:block;background:#fff;border-radius:50%}
.pt-salir{background:#ef4444}.pt-salir:hover{background:#dc2626}
.pt-home{background:#16a34a}.pt-home:hover{background:#15803d}
.pt-ti{position:fixed;z-index:999993;border:1px dashed #0ea5e9;background:#fff;color:#0f172a;font:700 24px ui-sans-serif,system-ui,Arial;padding:2px 6px;border-radius:6px;outline:none;min-width:40px}
@media (max-width:560px){.pt-b,.pt-w{width:34px;height:34px;font-size:16px}.pt-c{width:24px;height:24px}}
`;
    document.head.appendChild(s);
  }

  const COLS = ['#ef4444', '#f59e0b', '#fde047', '#22c55e', '#0ea5e9', '#2563eb', '#a855f7', '#ec4899', '#000000', '#ffffff'];
  const FONDOS = [['transparente', null], ['pizarra', '#0f2419'], ['blanco', '#ffffff'], ['negro', '#0b1220'], ['azul', '#0c3b63']];

  function abrir() {
    estilos();
    if (document.getElementById('pt-ov')) return; // ya abierto
    const ov = document.createElement('div'); ov.className = 'pt-ov'; ov.id = 'pt-ov';
    const cv = document.createElement('canvas'); cv.className = 'pt-cv'; ov.appendChild(cv);
    document.body.appendChild(ov);
    const g = cv.getContext('2d');
    const S = { tool: 'pen', color: '#ef4444', width: 4, objs: [], bg: null, fondoIdx: 0 };
    let drawing = false, temp = null, start = null, dpr = 1;

    function resize() {
      dpr = Math.min(2, window.devicePixelRatio || 1);
      cv.width = Math.round(innerWidth * dpr); cv.height = Math.round(innerHeight * dpr);
      g.setTransform(dpr, 0, 0, dpr, 0, 0); draw();
    }
    const pt = e => ({ x: (e.touches ? e.touches[0].clientX : e.clientX), y: (e.touches ? e.touches[0].clientY : e.clientY) });

    function trazarObj(o) {
      g.save();
      g.lineCap = 'round'; g.lineJoin = 'round'; g.strokeStyle = o.color; g.fillStyle = o.color; g.lineWidth = o.width;
      if (o.alpha) g.globalAlpha = o.alpha;
      if (o.t === 'path') { g.beginPath(); o.pts.forEach((p, i) => i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)); g.stroke(); }
      else if (o.t === 'line' || o.t === 'arrow') { g.beginPath(); g.moveTo(o.x1, o.y1); g.lineTo(o.x2, o.y2); g.stroke(); if (o.t === 'arrow') { const a = Math.atan2(o.y2 - o.y1, o.x2 - o.x1), L = 9 + o.width * 2; g.beginPath(); g.moveTo(o.x2, o.y2); g.lineTo(o.x2 - L * Math.cos(a - .4), o.y2 - L * Math.sin(a - .4)); g.moveTo(o.x2, o.y2); g.lineTo(o.x2 - L * Math.cos(a + .4), o.y2 - L * Math.sin(a + .4)); g.stroke(); } }
      else if (o.t === 'rect') { g.strokeRect(o.x, o.y, o.w, o.h); }
      else if (o.t === 'ellipse') { g.beginPath(); g.ellipse(o.x + o.w / 2, o.y + o.h / 2, Math.abs(o.w / 2), Math.abs(o.h / 2), 0, 0, 7); g.stroke(); }
      else if (o.t === 'text') { g.font = `700 ${o.size}px ui-sans-serif,system-ui,Arial`; g.textBaseline = 'top'; o.text.split('\n').forEach((ln, i) => g.fillText(ln, o.x, o.y + i * o.size * 1.25)); }
      g.restore();
    }
    function draw() {
      g.clearRect(0, 0, innerWidth, innerHeight);
      if (S.bg) { g.fillStyle = S.bg; g.fillRect(0, 0, innerWidth, innerHeight); }
      for (const o of S.objs) trazarObj(o);
      if (temp) trazarObj(temp);
    }

    // ---- barra ----
    const bar = document.createElement('div'); bar.className = 'pt-bar'; bar.id = 'pt-bar';
    const TOOLS = [['pen', '✏️'], ['marker', '🖍️'], ['arrow', '↗'], ['line', '╱'], ['rect', '▭'], ['ellipse', '⯊'], ['text', '🅰️'], ['eraser', '🧽']];
    const btns = {};
    const mk = (cls, html, title) => { const b = document.createElement('button'); b.className = cls; b.innerHTML = html; if (title) b.title = title; bar.appendChild(b); return b; };
    for (const [k, ic] of TOOLS) { const b = mk('pt-b', ic, k); b.onclick = () => setTool(k); btns[k] = b; }
    bar.appendChild(sep());
    for (const c of COLS) { const b = document.createElement('button'); b.className = 'pt-c'; b.style.background = c; b.title = c; if (c === S.color) b.classList.add('on'); b.onclick = () => { S.color = c; [...bar.querySelectorAll('.pt-c')].forEach(x => x.classList.toggle('on', x === b)); }; bar.appendChild(b); }
    bar.appendChild(sep());
    [[3, 8], [5, 12], [10, 18]].forEach(([w, px], i) => { const b = document.createElement('button'); b.className = 'pt-w' + (i === 0 ? ' on' : ''); b.innerHTML = `<i style="width:${px}px;height:${px}px"></i>`; b.title = 'Grosor'; b.onclick = () => { S.width = w; [...bar.querySelectorAll('.pt-w')].forEach(x => x.classList.toggle('on', x === b)); }; bar.appendChild(b); });
    bar.appendChild(sep());
    mk('pt-b', '↶', 'Deshacer').onclick = () => { S.objs.pop(); draw(); };
    mk('pt-b', '🗑️', 'Limpiar todo').onclick = () => { if (S.objs.length) { S.objs = []; draw(); } };
    mk('pt-b', '🎨', 'Fondo (pizarra)').onclick = () => { S.fondoIdx = (S.fondoIdx + 1) % FONDOS.length; S.bg = FONDOS[S.fondoIdx][1]; draw(); };
    mk('pt-b', '📷', 'Guardar PNG').onclick = guardar;
    bar.appendChild(sep());
    mk('pt-b pt-home', '🏠', 'Ir a ProfeTok').onclick = () => { cerrar(); location.hash = '#/inicio'; };
    mk('pt-b pt-salir', '✕', 'Salir').onclick = cerrar;
    document.body.appendChild(bar);

    function sep() { const d = document.createElement('div'); d.className = 'pt-sep'; return d; }
    function setTool(k) { S.tool = k; for (const kk in btns) btns[kk].classList.toggle('on', kk === k); cv.style.cursor = k === 'text' ? 'text' : 'crosshair'; }
    setTool('pen');

    // ---- dibujo ----
    function baseShape(p) { const b = { color: S.color, width: S.width }; if (S.tool === 'marker') return { t: 'path', pts: [p], color: S.color, width: S.width * 3, alpha: .4 }; if (S.tool === 'pen') return { t: 'path', pts: [p], ...b }; if (S.tool === 'line' || S.tool === 'arrow') return { t: S.tool, x1: p.x, y1: p.y, x2: p.x, y2: p.y, ...b }; return { t: S.tool, x: p.x, y: p.y, w: 0, h: 0, ...b }; }
    function updateShape(o, s, p) { if (o.t === 'path') o.pts.push(p); else if (o.t === 'line' || o.t === 'arrow') { o.x2 = p.x; o.y2 = p.y; } else { o.x = Math.min(s.x, p.x); o.y = Math.min(s.y, p.y); o.w = Math.abs(p.x - s.x); o.h = Math.abs(p.y - s.y); } }
    function valido(o) { if (o.t === 'path') return o.pts.length > 1; if (o.t === 'line' || o.t === 'arrow') return Math.hypot(o.x2 - o.x1, o.y2 - o.y1) > 4; return o.w > 4 && o.h > 4; }
    function hit(p) { for (let i = S.objs.length - 1; i >= 0; i--) { const o = S.objs[i]; if (o.t === 'path') { if (o.pts.some(q => Math.hypot(q.x - p.x, q.y - p.y) < 14 + o.width)) return i; } else if (o.t === 'text') { if (p.x > o.x - 6 && p.x < o.x + 200 && p.y > o.y - 6 && p.y < o.y + o.size * 1.6) return i; } else { const x = o.x1 != null ? Math.min(o.x1, o.x2) : o.x, y = o.y1 != null ? Math.min(o.y1, o.y2) : o.y, w = o.x1 != null ? Math.abs(o.x2 - o.x1) : o.w, h = o.y1 != null ? Math.abs(o.y2 - o.y1) : o.h; if (p.x > x - 10 && p.x < x + w + 10 && p.y > y - 10 && p.y < y + h + 10) return i; } } return -1; }

    function down(e) {
      if (e.target.closest('.pt-bar') || e.target.classList.contains('pt-ti')) return;
      e.preventDefault(); const p = pt(e);
      if (S.tool === 'text') { escribirTexto(p); return; }
      if (S.tool === 'eraser') { drawing = 'erase'; const i = hit(p); if (i >= 0) { S.objs.splice(i, 1); draw(); } return; }
      drawing = true; start = p; temp = baseShape(p); draw();
    }
    function move(e) {
      if (!drawing) return; e.preventDefault(); const p = pt(e);
      if (drawing === 'erase') { const i = hit(p); if (i >= 0) { S.objs.splice(i, 1); draw(); } return; }
      updateShape(temp, start, p); draw();
    }
    function up() { if (drawing && drawing !== 'erase' && temp && valido(temp)) S.objs.push(temp); drawing = false; temp = null; draw(); }

    function escribirTexto(p) {
      const inp = document.createElement('input'); inp.className = 'pt-ti'; inp.style.left = p.x + 'px'; inp.style.top = p.y + 'px'; inp.style.color = S.color; inp.style.fontSize = (14 + S.width * 3) + 'px';
      document.body.appendChild(inp); setTimeout(() => inp.focus(), 10);
      const fin = () => { const v = inp.value.trim(); if (v) S.objs.push({ t: 'text', x: p.x, y: p.y, text: v, color: S.color, size: 14 + S.width * 3 }); inp.remove(); draw(); };
      inp.onblur = fin; inp.onkeydown = ev => { if (ev.key === 'Enter') { ev.preventDefault(); fin(); } if (ev.key === 'Escape') { inp.value = ''; inp.remove(); } };
    }

    function guardar() {
      const tmp = document.createElement('canvas'); tmp.width = cv.width; tmp.height = cv.height; const t = tmp.getContext('2d');
      t.setTransform(dpr, 0, 0, dpr, 0, 0); if (S.bg) { t.fillStyle = S.bg; t.fillRect(0, 0, innerWidth, innerHeight); }
      const gg = t; S.objs.forEach(o => { // redibujar en un lienzo aparte y descargar
        gg.save(); gg.lineCap = 'round'; gg.lineJoin = 'round'; gg.strokeStyle = o.color; gg.fillStyle = o.color; gg.lineWidth = o.width; if (o.alpha) gg.globalAlpha = o.alpha;
        if (o.t === 'path') { gg.beginPath(); o.pts.forEach((q, i) => i ? gg.lineTo(q.x, q.y) : gg.moveTo(q.x, q.y)); gg.stroke(); }
        else if (o.t === 'line' || o.t === 'arrow') { gg.beginPath(); gg.moveTo(o.x1, o.y1); gg.lineTo(o.x2, o.y2); gg.stroke(); if (o.t === 'arrow') { const a = Math.atan2(o.y2 - o.y1, o.x2 - o.x1), L = 9 + o.width * 2; gg.beginPath(); gg.moveTo(o.x2, o.y2); gg.lineTo(o.x2 - L * Math.cos(a - .4), o.y2 - L * Math.sin(a - .4)); gg.moveTo(o.x2, o.y2); gg.lineTo(o.x2 - L * Math.cos(a + .4), o.y2 - L * Math.sin(a + .4)); gg.stroke(); } }
        else if (o.t === 'rect') gg.strokeRect(o.x, o.y, o.w, o.h);
        else if (o.t === 'ellipse') { gg.beginPath(); gg.ellipse(o.x + o.w / 2, o.y + o.h / 2, Math.abs(o.w / 2), Math.abs(o.h / 2), 0, 0, 7); gg.stroke(); }
        else if (o.t === 'text') { gg.font = `700 ${o.size}px ui-sans-serif,system-ui,Arial`; gg.textBaseline = 'top'; o.text.split('\n').forEach((ln, i) => gg.fillText(ln, o.x, o.y + i * o.size * 1.25)); }
        gg.restore();
      });
      try { const a = document.createElement('a'); a.href = tmp.toDataURL('image/png'); a.download = 'Pizarra_ProfeTok.png'; a.click(); } catch (e) {}
    }

    function cerrar() { window.removeEventListener('resize', resize); document.removeEventListener('keydown', teclas); ov.remove(); bar.remove(); }
    function teclas(e) { if (e.key === 'Escape') cerrar(); else if ((e.ctrlKey || e.metaKey) && e.key === 'z') { S.objs.pop(); draw(); } }

    cv.addEventListener('pointerdown', down); cv.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
    window.addEventListener('resize', resize); document.addEventListener('keydown', teclas);
    resize();
  }

  window.PUNTERO = { abrir };
})();
