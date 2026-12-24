// Barra de progreso reutilizable para las herramientas con IA (Libretín).
// Una respuesta de IA es UNA sola llamada: no hay un % "real" exacto, así que mostramos una barra que avanza por
// TIEMPO ESTIMADO + los segundos transcurridos + mensajes, y salta a 100% cuando llega la respuesta de verdad.
// Así la profe sabe que está trabajando y cuánto le falta, en vez de un spinner infinito.
//
// Uso:
//   const prog = progresoIA(contenedor, { estimado: 30 });   // segundos típicos que tarda esa herramienta
//   try { const r = await api(...); prog.fin(true); ... }
//   catch (e) { prog.fin(false); ... }
(function () {
  function progresoIA(contenedor, opts) {
    opts = opts || {};
    const estimado = Math.max(5, opts.estimado || 25);
    const wrap = document.createElement('div');
    wrap.className = 'prog-ia';
    wrap.style.cssText = 'margin:12px 0;font-size:13px;animation:progIaIn .25s ease';
    wrap.innerHTML =
      '<div class="prog-ia-barra" style="height:11px;background:#e5eefb;border-radius:999px;overflow:hidden;margin-bottom:6px;box-shadow:inset 0 1px 2px rgba(0,0,0,.08)">' +
      '<i style="display:block;height:100%;width:0%;border-radius:999px;background:linear-gradient(90deg,#38bdf8,#2563eb);transition:width .4s cubic-bezier(.2,.8,.2,1)"></i></div>' +
      '<div class="prog-ia-txt" style="display:flex;gap:8px;align-items:center;color:#475569">' +
      '<b class="pt-p" style="color:#2563eb;min-width:38px">0%</b>' +
      '<span class="pt-m" style="flex:1">Preparando…</span>' +
      '<span class="pt-t" style="font-variant-numeric:tabular-nums;color:#94a3b8">0:00</span></div>';
    try { (contenedor || document.body).appendChild(wrap); } catch (e) { return { fin() {}, set() {} }; }
    const barra = wrap.querySelector('i'), elP = wrap.querySelector('.pt-p'), elM = wrap.querySelector('.pt-m'), elT = wrap.querySelector('.pt-t');
    const t0 = Date.now();
    let terminado = false;
    const mensaje = p => p < 25 ? '📖 Leyendo tu pedido…' : p < 55 ? '🧠 Libretín está pensando…' : p < 82 ? '✍️ Escribiendo…' : '✨ Casi listo…';
    function pinta() {
      const s = (Date.now() - t0) / 1000;
      // Curva que llega a ~90% en el tiempo estimado y luego sube despacio hasta 97% (nunca "termina" antes de la respuesta real).
      let p = terminado ? 100 : Math.min(97, Math.round(90 * Math.pow(Math.min(1, s / estimado), 0.7) + (s > estimado ? Math.min(7, (s - estimado) * 0.4) : 0)));
      barra.style.width = p + '%';
      elP.textContent = p + '%';
      elM.textContent = terminado ? '✅ ¡Listo!' : mensaje(p);
      const mm = Math.floor(s / 60), ss = Math.floor(s % 60);
      elT.textContent = mm + ':' + (ss < 10 ? '0' : '') + ss;
    }
    pinta();
    const iv = setInterval(pinta, 400);
    return {
      fin(ok) {
        if (terminado) return; terminado = true; pinta(); clearInterval(iv);
        barra.style.background = ok === false ? 'linear-gradient(90deg,#f59e0b,#ef4444)' : 'linear-gradient(90deg,#22c55e,#16a34a)';
        if (ok === false) { elM.textContent = '⚠️ No se pudo'; elM.style.color = '#dc2626'; }
        setTimeout(() => { try { wrap.remove(); } catch (e) {} }, ok === false ? 1600 : 700);
      },
      set(m) { if (!terminado && m) elM.textContent = m; }
    };
  }
  window.progresoIA = progresoIA;
  // pequeña animación de entrada (una sola vez)
  try { if (!document.getElementById('prog-ia-css')) { const st = document.createElement('style'); st.id = 'prog-ia-css'; st.textContent = '@keyframes progIaIn{from{opacity:0;transform:translateY(4px)}to{opacity:1;transform:none}}'; document.head.appendChild(st); } } catch (e) {}
})();
