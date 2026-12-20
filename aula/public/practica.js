// 🧩 Motor de JUEGO de la práctica (compartido: docente, alumno y familia usan el MISMO renderizador).
// No duplica lógica ni datos: consume los endpoints del módulo adaptativo (practica / practica-responder).
// Libretín acompaña con pistas y explicaciones; el niño es quien piensa y resuelve.
(() => {
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const libretin = size => { try { if (window.LIBRETIN && window.LIBRETIN.svg) return window.LIBRETIN.svg({ size }); } catch (e) {} return `<img src="/libretin.svg" width="${size}" height="${size}" alt="Libretín">`; };
  const ANIMO = ['¡Tú puedes! 💪', 'Léelo con calma 🧠', 'Piensa un momentito ⭐', '¡Vamos muy bien! 🚀', 'Confía en ti 😊'];
  const TIPO_N = { multiple: 'Opción múltiple', vf: 'Verdadero / Falso', completar: 'Completar', relacionar: 'Relacionar' };

  // Reproduce una sesión de práctica dentro de `mount`. opts: { api, mount, alumno, curso, nombre, onCerrar }
  function jugar({ api, mount, alumno, curso, nombre, onCerrar }) {
    let resueltos = 0, aciertos = 0, racha = 0, mejor = 0, t0 = 0, totMs = 0, estrellasTema = 0;
    const temasDom = []; // temas dominados en ESTA sesión (⭐)
    const sesion = (() => { try { return crypto.randomUUID(); } catch (e) { return Date.now() + '-' + Math.random().toString(36).slice(2); } })();

    const barras = dom => !dom || !dom.length ? '' : `<div class="pr-doms">${dom.map(t => `<div class="pr-dom"><span>${esc(t.tema)}</span><i><u style="width:${t.valor}%;background:${t.valor >= 70 ? '#16a34a' : t.valor >= 40 ? '#f59e0b' : '#ef4444'}"></u></i><b>${t.valor}</b></div>`).join('')}</div>`;
    const cabeza = dom => `<div class="pr-top"><div class="pr-score"><span>✅ ${aciertos}/${resueltos}</span>${racha > 1 ? `<span class="pr-racha">🔥 ${racha}</span>` : ''}</div><button class="btn sec sm" type="button" data-fin>Terminar</button></div>${barras(dom)}`;

    const wire = () => {
      mount.querySelectorAll('[data-fin]').forEach(b => b.onclick = () => fin());
      mount.querySelectorAll('[data-cerrar2]').forEach(b => b.onclick = () => onCerrar && onCerrar());
    };

    async function cargar() {
      mount.innerHTML = `<div class="pr-load">${libretin(60)}<p class="small muted">Preparando tu práctica…</p></div>`;
      let R; try { R = await api('practica?alumno=' + alumno + '&curso=' + curso); }
      catch (e) { mount.innerHTML = `<div class="pr-empty"><div style="font-size:30px">⚠️</div><p class="small muted">${esc(e.message || 'No se pudo cargar')}</p></div><button class="btn" data-cerrar2>Cerrar</button>`; wire(); return; }
      verItem(R.siguiente, R.dominio);
    }

    function zona(it) {
      if (it.tipo === 'completar') return `<div class="pr-comp"><input id="prTexto" placeholder="Escribe tu respuesta" maxlength="120" autocomplete="off" autocapitalize="none"><button class="btn" id="prResp" type="button">Responder</button></div>`;
      if (it.tipo === 'relacionar') return `<div class="pr-rel">${(it.izq || []).map((x, k) => `<div class="pr-rel-row"><span class="pr-rel-i">${esc(x)}</span><span class="pr-rel-ar">→</span><select class="pr-rel-d" data-k="${k}"><option value="">elige…</option>${(it.der || []).map(d => `<option value="${esc(d)}">${esc(d)}</option>`).join('')}</select></div>`).join('')}</div><button class="btn" id="prResp" type="button">Responder</button>`;
      return `<div class="pr-ops">${(it.opciones || []).map((o, k) => `<button class="pr-op" type="button" data-op="${k}">${esc(o)}</button>`).join('')}</div>`; // multiple | vf
    }

    function verItem(sig, dom) {
      if (!sig) return fin(true);
      t0 = Date.now();
      const it = sig.item;
      mount.innerHTML = cabeza(dom) + `
        <div class="pr-lib"><div class="pr-lib-av">${libretin(50)}</div><div class="pr-bubble" id="prBubble">${esc(ANIMO[resueltos % ANIMO.length])}</div></div>
        <div class="pr-card">
          <div class="pr-meta"><span class="chip">${esc(it.tema)}${it.unidad ? ' · ' + esc(it.unidad) : ''}</span><span class="chip">${TIPO_N[it.tipo] || 'Ejercicio'} · dif ${it.dificultad}/5</span></div>
          <h3 class="pr-enun">${esc(it.enunciado)}</h3>
          <div id="prZona">${zona(it)}</div>
          ${it.pista ? `<button class="pr-pista" id="prPista" type="button">💡 Pedir una pista a Libretín</button>` : ''}
          <div id="prPie"></div>
        </div>`;
      wire();
      const pista = mount.querySelector('#prPista');
      if (pista) pista.onclick = () => { mount.querySelector('#prBubble').textContent = '💡 ' + it.pista; pista.disabled = true; pista.textContent = 'Pista mostrada'; };
      if (it.tipo === 'multiple' || it.tipo === 'vf') mount.querySelectorAll('.pr-op').forEach(b => b.onclick = () => responder(it, { opcion: +b.dataset.op }));
      else {
        const rb = mount.querySelector('#prResp');
        rb.onclick = () => {
          if (it.tipo === 'completar') { const v = (mount.querySelector('#prTexto').value || '').trim(); if (!v) return avisa('Escribe tu respuesta 😊'); responder(it, { texto: v }); }
          else { const sels = [...mount.querySelectorAll('.pr-rel-d')]; if (sels.some(s => !s.value)) return avisa('Une todas las parejas 😊'); responder(it, { pares: sels.map(s => ({ i: it.izq[+s.dataset.k], d: s.value })) }); }
        };
      }
    }
    const avisa = m => { const b = mount.querySelector('#prBubble'); if (b) b.textContent = m; };

    function marcar(it, extra, r) {
      if (it.tipo === 'multiple' || it.tipo === 'vf') mount.querySelectorAll('.pr-op').forEach((b, k) => { if (k === r.solucion) b.classList.add('ok'); else if (extra.opcion === k && !r.correcto) b.classList.add('no'); b.disabled = true; });
      else if (it.tipo === 'completar') { const i = mount.querySelector('#prTexto'); i.classList.add(r.correcto ? 'ok' : 'no'); i.disabled = true; }
      else if (it.tipo === 'relacionar') { const mapa = {}; (Array.isArray(r.solucion) ? r.solucion : []).forEach(p => { mapa[p.i] = p.d; }); mount.querySelectorAll('.pr-rel-d').forEach(s => { s.classList.add(mapa[it.izq[+s.dataset.k]] === s.value ? 'ok' : 'no'); s.disabled = true; }); }
      const rb = mount.querySelector('#prResp'); if (rb) rb.disabled = true;
      const pb = mount.querySelector('#prPista'); if (pb) pb.disabled = true;
    }

    async function responder(it, extra) {
      mount.querySelectorAll('.pr-op,.pr-rel-d,#prTexto,#prResp,#prPista').forEach(x => x.disabled = true);
      const ms = Date.now() - t0; let r;
      try { r = await api('practica-responder', Object.assign({ alumno, item_id: it.id, ms }, extra)); }
      catch (e) { avisa('⚠️ ' + (e.message || 'Error')); mount.querySelectorAll('.pr-op,.pr-rel-d,#prTexto,#prResp').forEach(x => x.disabled = false); return; }
      resueltos++; totMs += ms; if (r.correcto) { aciertos++; racha++; mejor = Math.max(mejor, racha); } else racha = 0;
      if (r.estrellaTema) { estrellasTema++; if (!temasDom.includes(r.tema)) temasDom.push(r.tema); }
      marcar(it, extra, r);
      avisa(r.estrellaTema ? '🌟 ¡Dominaste este tema!' : r.correcto ? '🎉 ¡Muy bien!' : '¡Casi! Mira la explicación 👇');
      const delta = r.dominioDespues - r.dominioAntes;
      const solTxt = (!r.correcto && it.tipo === 'completar' && r.solucion != null) ? `<div class="pr-sol">Respuesta correcta: <b>${esc(r.solucion)}</b></div>` : '';
      const estrTxt = r.estrellaTema ? `<div class="pr-estrella">🌟 ¡Dominaste «${esc(r.tema)}»! Ganaste una estrella ⭐</div>` : '';
      mount.querySelector('#prPie').innerHTML = `<div class="pr-fb ${r.correcto ? 'ok' : 'no'}"><b>${r.correcto ? '✅ ¡Correcto!' : '❌ Respuesta incorrecta'}</b>${solTxt}${r.explicacion ? `<p class="pr-exp">🦉 ${esc(r.explicacion)}</p>` : ''}${estrTxt}<div class="pr-dchip">Dominio de «${esc(r.tema)}»: ${r.dominioAntes} ${delta >= 0 ? '▲' : '▼'} <b>${r.dominioDespues}</b></div></div><button class="btn" id="prNext" type="button">Siguiente ▶</button>`;
      mount.querySelector('#prNext').onclick = () => cargar();
    }

    async function fin(sinItems) {
      if (resueltos === 0) {
        mount.innerHTML = `<div class="pr-fin">${libretin(80)}
          <h3>${sinItems ? 'Aún no hay ejercicios' : 'Práctica terminada'}</h3>
          <p class="small muted">${sinItems ? 'Cuando el docente publique ejercicios de este curso, podrás practicar aquí.' : 'No resolviste ejercicios esta vez.'}</p>
          <button class="btn" data-cerrar2>Terminar</button></div>`;
        wire(); return;
      }
      // Cierra la sesión en el servidor: otorga la estrella de sesión (idempotente) y trae el total guardado.
      mount.innerHTML = `<div class="pr-load">${libretin(60)}<p class="small muted">Calculando tus resultados…</p></div>`;
      let fx = { estrellaSesion: 0, estrellas: null };
      try { fx = await api('practica-fin', { alumno, curso, sesion }); } catch (e) {}
      const pct = Math.round(aciertos / resueltos * 100);
      const estrGanadas = estrellasTema + (fx.estrellaSesion || 0);
      const mm = Math.floor(totMs / 60000), ss = Math.floor((totMs % 60000) / 1000), tiempo = mm ? `${mm} min ${ss}s` : `${ss}s`;
      const animo = pct >= 80 ? '¡Excelente!' : pct >= 50 ? '¡Buen trabajo!' : '¡Sigue practicando!';
      mount.innerHTML = `<div class="pr-fin">${libretin(80)}
        <h3>${animo}${nombre ? ' ' + esc(nombre) : ''} 🎉</h3>
        <div class="pr-ring ${pct >= 80 ? 'ok' : pct >= 50 ? 'med' : 'low'}" style="--p:${pct}"><span>${pct}%</span></div>
        <div class="pr-fin-stats">
          <div><b>${resueltos}</b><span>resueltos</span></div>
          <div><b>${aciertos}</b><span>correctas</span></div>
          <div><b>${resueltos - aciertos}</b><span>por mejorar</span></div>
          <div><b>${mejor} 🔥</b><span>mejor racha</span></div>
          <div><b>${tiempo}</b><span>tiempo</span></div>
          <div><b>+${estrGanadas} ⭐</b><span>estrellas</span></div>
        </div>
        ${temasDom.length ? `<div class="pr-fin-dom">🌟 Dominaste: <b>${temasDom.map(esc).join(', ')}</b></div>` : ''}
        <div class="pr-lib" style="justify-content:center"><div class="pr-lib-av">${libretin(44)}</div><div class="pr-bubble">${estrGanadas ? `¡Ganaste ${estrGanadas} estrella${estrGanadas > 1 ? 's' : ''}! Tus puntos y medallas quedaron guardados 💙` : 'Cada práctica cuenta. ¡Sigue así! 💙'}</div></div>
        <button class="btn" data-cerrar2>Terminar</button></div>`;
      wire();
    }

    cargar();
  }

  window.PRACTICA = { jugar };
})();
