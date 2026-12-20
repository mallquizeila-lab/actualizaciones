// 🎮 Juegos educativos del Aula de Refuerzo (Fase 3) — cliente. Vive dentro de la plataforma oficial.
// Reutiliza al Libretín original y el libro de recompensas (estrellas) del servidor; NO crea sistema aparte.
// Tres juegos: Carrera Matemática (cálculo veloz), Memoria (parejas operación↔resultado) y Desafío Relámpago
// (preguntas rápidas del banco curado real). El servidor genera/valida todo y otorga 1 estrella por juego al día.
(() => {
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const libretin = size => { try { if (window.LIBRETIN && window.LIBRETIN.svg) return window.LIBRETIN.svg({ size }); } catch (e) {} return `<img src="/libretin.svg" width="${size}" height="${size}" alt="Libretín">`; };
  let CTX, HIJO, PAN;
  const api = (p, b) => CTX.api(p, b);

  function montar(M, ctx) {
    CTX = ctx;
    const hijos = (ctx.YO.hijos || []);
    if (!hijos.length) { M.innerHTML = `<div class="card vacio">${libretin(110)}<br>Aún no tienes alumnos vinculados. Pide al docente tu enlace de invitación.</div>`; return; }
    if (!HIJO || !hijos.some(h => h.id === HIJO)) HIJO = hijos[0].id;
    hub(M);
  }

  async function hub(M) {
    M.innerHTML = `<div class="jg-wrap"><div class="jg-load">${libretin(70)}<p class="small muted">Cargando los juegos…</p></div></div>`;
    let P; try { P = await api('juegos?alumno=' + HIJO); } catch (e) { M.innerHTML = `<div class="card vacio">⚠️ ${esc(e.message || 'No se pudo cargar')}</div>`; return; }
    if (!M.isConnected) return; PAN = P;
    const hijos = (CTX.YO.hijos || []);
    const j = P.juegos;
    const card = (id, emoji, titulo, desc, color, disponible, mejor, mejorTxt, hoy) => `
      <div class="jg-card ${disponible ? '' : 'off'} ${hoy ? 'hoy' : ''}" style="--jc:${color}">
        ${hoy ? `<span class="jg-hoy" title="Ya ganaste su estrella hoy">⭐</span>` : ''}
        <div class="jg-ic">${emoji}</div>
        <div class="jg-body"><b>${titulo}</b><p class="small muted">${desc}</p>
          ${mejor ? `<span class="chip jg-best">🏆 ${mejorTxt}</span>` : ''}</div>
        ${disponible ? `<button class="btn jg-play" data-juego="${id}">${hoy ? 'Jugar otra vez ▶' : 'Jugar ▶'}</button>` : `<span class="chip">Pronto</span>`}
      </div>`;
    const reto = P.estrellasJuegosHoy; const metas = ['☆', '☆', '☆'].map((x, i) => i < reto ? '⭐' : '☆').join(' ');
    const retoMsg = reto >= 3 ? '🎉 ¡Completaste el reto de hoy! Las 3 estrellas son tuyas.' : reto > 0 ? `¡Vas ${reto} de 3! Te falta${reto === 2 ? '' : 'n'} ${3 - reto} para el reto de hoy.` : 'Gana 1 estrella por juego. ¡Completa los 3 hoy!';
    M.innerHTML = `<div class="jg-wrap">
      <div class="jg-head card">
        <div class="jg-head-lib">${libretin(72)}</div>
        <div class="jg-head-tx"><h2>🎮 Juegos del Aula</h2><p class="small muted">Aprende jugando: cada día puedes ganar una estrella por juego. ¡Suma a tus recompensas!</p></div>
        <div class="jg-head-stats"><div class="jg-stat"><b>${P.estrellas}</b><span>🌟 Estrellas</span></div><div class="jg-stat"><b>${P.estrellasJuegosHoy}/3</b><span>hoy</span></div></div>
      </div>
      <div class="jg-reto ${reto >= 3 ? 'full' : ''}"><span class="jg-reto-estrellas">${metas}</span><span class="jg-reto-msg">${retoMsg}</span></div>
      ${hijos.length > 1 ? `<div class="jg-hijo"><label class="small muted">Jugando con:</label> <select id="jgHijo">${hijos.map(h => `<option value="${h.id}" ${h.id === HIJO ? 'selected' : ''}>${esc(h.nombres)}</option>`).join('')}</select></div>` : ''}
      <div class="jg-grid">
        ${card('carrera', '🏁', 'Carrera Matemática', 'Resuelve cuántas operaciones puedas en 60 segundos.', '#2563eb', j.carrera.disponible, j.carrera.mejor, j.carrera.mejor + ' correctas', j.carrera.hoy)}
        ${card('memoria', '🧠', 'Memoria', 'Encuentra las parejas de operación y resultado.', '#7c3aed', j.memoria.disponible, j.memoria.mejor, j.memoria.mejor + ' pts', j.memoria.hoy)}
        ${card('relampago', '⚡', 'Desafío Relámpago', 'Preguntas rápidas de tus cursos. ¡Contra el reloj!', '#f59e0b', j.relampago.disponible, j.relampago.mejor, j.relampago.mejor + ' correctas', j.relampago.hoy)}
      </div>
      ${!j.relampago.disponible ? `<p class="small muted" style="margin-top:8px">⚡ El Desafío Relámpago se activa en cuanto tu aula tenga algunos ejercicios (el contenido automático los agrega cada día).</p>` : ''}
      <div class="jg-pie small muted">💙 Los juegos usan las mismas recompensas de siempre: tus estrellas quedan guardadas y no se duplican.</div>
    </div>`;
    const sel = M.querySelector('#jgHijo'); if (sel) sel.onchange = () => { HIJO = +sel.value; hub(M); };
    M.querySelectorAll('[data-juego]').forEach(b => b.onclick = () => abrir(M, b.dataset.juego));
  }

  // Overlay de juego
  function overlay(M, titulo) {
    const ov = document.createElement('div'); ov.className = 'jg-ov';
    ov.innerHTML = `<div class="jg-ov-card"><div class="jg-ov-top"><b>${esc(titulo)}</b><button class="jg-ov-x" aria-label="Cerrar">✕</button></div><div class="jg-ov-body"></div></div>`;
    document.body.appendChild(ov);
    const quitar = () => { try { document.body.removeChild(ov); } catch (e) {} };
    const cerrar = () => { quitar(); hub(M); };
    ov.querySelector('.jg-ov-x').onclick = cerrar;
    return { ov, body: ov.querySelector('.jg-ov-body'), cerrar, quitar };
  }
  const fmt = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

  function abrir(M, juego) {
    if (juego === 'carrera') return carrera(M);
    if (juego === 'memoria') return memoria(M);
    if (juego === 'relampago') return relampago(M);
  }

  // ───────── Carrera Matemática ─────────
  async function carrera(M) {
    const { body, cerrar, quitar } = overlay(M, '🏁 Carrera Matemática');
    body.innerHTML = `<div class="jg-load">${libretin(56)}<p class="small muted">Preparando la carrera…</p></div>`;
    let R; try { R = await api('juego/carrera-inicio', { alumno_id: HIJO }); } catch (e) { return fallo(body, cerrar, e); }
    const probs = R.problemas, respuestas = {}; let idx = 0, t = R.segundos || 60, t0 = Date.now(), timer = null, terminado = false;
    const pintarProb = () => {
      if (idx >= probs.length) return terminar();
      const p = probs[idx];
      body.innerHTML = `<div class="jg-run">
        <div class="jg-run-top"><span class="jg-time" id="jgT">⏱ ${fmt(t)}</span><span class="jg-prog">${idx + 1}/${probs.length}</span><span class="jg-ok">✅ ${Object.values(respuestas).filter(x => x.hecho).length}</span></div>
        <div class="jg-op">${esc(p.texto)} =</div>
        <input class="jg-inp" id="jgInp" type="number" inputmode="numeric" autocomplete="off" placeholder="?" />
        <button class="btn jg-send" id="jgSend">Responder ▶</button>
        <p class="small muted">Escribe el resultado y pulsa Responder (o Enter).</p></div>`;
      const inp = body.querySelector('#jgInp'); inp.focus();
      const enviar = () => { const v = inp.value.trim(); if (v === '') { inp.focus(); return; } respuestas[p.i] = { i: p.i, r: parseInt(v, 10), hecho: true }; idx++; pintarProb(); };
      body.querySelector('#jgSend').onclick = enviar;
      inp.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); enviar(); } };
    };
    const tick = () => { t--; const el = body.querySelector('#jgT'); if (el) el.textContent = '⏱ ' + fmt(t); if (t <= 0) terminar(); };
    async function terminar() {
      if (terminado) return; terminado = true; if (timer) clearInterval(timer);
      const resp = Object.values(respuestas).map(x => ({ i: x.i, r: x.r }));
      body.innerHTML = `<div class="jg-load">${libretin(56)}<p class="small muted">Calculando tu carrera…</p></div>`;
      let F; try { F = await api('juego/carrera-fin', { alumno_id: HIJO, ronda: R.ronda, respuestas: resp, ms: Date.now() - t0 }); } catch (e) { return fallo(body, cerrar, e); }
      resultado(body, cerrar, { titulo: '🏁 ¡Carrera terminada!', aciertos: F.aciertos, total: F.total, estrella: F.estrella, estrellas: F.estrellas, mejor: F.mejor, mejorTxt: F.mejor + ' correctas', metaTxt: `Resolviste bien ${F.aciertos} de ${F.total}.`, onOtra: () => { quitar(); carrera(M); } });
    }
    timer = setInterval(tick, 1000); pintarProb();
  }

  // ───────── Memoria ─────────
  async function memoria(M) {
    const { body, cerrar, quitar } = overlay(M, '🧠 Memoria');
    body.innerHTML = `<div class="jg-load">${libretin(56)}<p class="small muted">Barajando las cartas…</p></div>`;
    let R; try { R = await api('juego/memoria?alumno=' + HIJO); } catch (e) { return fallo(body, cerrar, e); }
    const pares = R.pares; const cartas = [];
    pares.forEach((p, k) => { cartas.push({ id: k, cara: p.a, lado: 'a' }); cartas.push({ id: k, cara: p.b, lado: 'b' }); });
    for (let i = cartas.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1));[cartas[i], cartas[j]] = [cartas[j], cartas[i]]; }
    let abierta = null, bloqueo = false, movimientos = 0, encontradas = 0, t0 = Date.now();
    const render = () => {
      body.innerHTML = `<div class="jg-mem">
        <div class="jg-run-top"><span class="jg-prog">Parejas ${encontradas}/${pares.length}</span><span class="jg-ok">🔄 ${movimientos}</span></div>
        <div class="jg-mem-grid">${cartas.map((c, k) => `<button class="jg-cel ${c.hecho ? 'hecho' : ''} ${c.abierta ? 'abierta' : ''}" data-k="${k}" ${c.hecho ? 'disabled' : ''}><span>${(c.abierta || c.hecho) ? esc(c.cara) : '❓'}</span></button>`).join('')}</div>
        <p class="small muted">Toca dos cartas para encontrar la operación y su resultado.</p></div>`;
      body.querySelectorAll('[data-k]').forEach(b => b.onclick = () => tocar(+b.dataset.k));
    };
    const tocar = k => {
      if (bloqueo) return; const c = cartas[k]; if (c.hecho || c.abierta) return;
      c.abierta = true; render();
      if (abierta == null) { abierta = k; return; }
      movimientos++;
      const a = cartas[abierta];
      if (a.id === c.id && a.lado !== c.lado) { a.hecho = c.hecho = true; encontradas++; abierta = null; render(); if (encontradas === pares.length) ganar(); }
      else { bloqueo = true; render(); setTimeout(() => { a.abierta = c.abierta = false; abierta = null; bloqueo = false; if (body.isConnected) render(); }, 850); }
    };
    async function ganar() {
      let F; try { F = await api('juego/memoria-fin', { alumno_id: HIJO, parejas: pares.length, movimientos, ms: Date.now() - t0 }); } catch (e) { return fallo(body, cerrar, e); }
      resultado(body, cerrar, { titulo: '🧠 ¡Memoria completada!', aciertos: pares.length, total: pares.length, estrella: F.estrella, estrellas: F.estrellas, mejor: F.mejor, mejorTxt: F.mejor + ' pts', metaTxt: `Encontraste ${pares.length} parejas en ${movimientos} movimientos.`, onOtra: () => { quitar(); memoria(M); } });
    }
    render();
  }

  // ───────── Desafío Relámpago ─────────
  async function relampago(M) {
    const { body, cerrar, quitar } = overlay(M, '⚡ Desafío Relámpago');
    // Elegir curso si hay varios con suficiente banco
    const cursos = (PAN && PAN.juegos.relampago.cursos) || [];
    let curso = 0;
    if (cursos.length > 1) {
      body.innerHTML = `<div class="jg-pick"><p>Elige un curso para tu desafío:</p><div class="jg-pick-grid">
        <button class="btn sec" data-c="0">🎲 Mezcla de todos</button>
        ${cursos.map(c => `<button class="btn sec" data-c="${c.id}" style="border-color:${esc(c.color || '#38bdf8')}">${esc(c.nombre)}</button>`).join('')}</div></div>`;
      curso = await new Promise(res => body.querySelectorAll('[data-c]').forEach(b => b.onclick = () => res(+b.dataset.c)));
    }
    body.innerHTML = `<div class="jg-load">${libretin(56)}<p class="small muted">Buscando preguntas…</p></div>`;
    let R; try { R = await api('juego/relampago?alumno=' + HIJO + (curso ? '&curso=' + curso : '')); } catch (e) { return fallo(body, cerrar, e); }
    if (!R.suficiente || !R.preguntas.length) { body.innerHTML = `<div class="jg-fin">${libretin(70)}<h3>Aún no hay suficientes preguntas</h3><p class="small muted">Cuando tu aula tenga más ejercicios (el contenido automático los agrega cada día), este desafío se activa.</p><button class="btn" id="jgCerrar">Volver</button></div>`; body.querySelector('#jgCerrar').onclick = cerrar; return; }
    const preguntas = R.preguntas, respuestas = []; let idx = 0, t = R.segundos || 45, t0 = Date.now(), timer = null, terminado = false;
    const pintar = () => {
      if (idx >= preguntas.length) return terminar();
      const p = preguntas[idx];
      body.innerHTML = `<div class="jg-run">
        <div class="jg-run-top"><span class="jg-time" id="jgT">⏱ ${fmt(t)}</span><span class="jg-prog">${idx + 1}/${preguntas.length}</span></div>
        <div class="jg-q-meta"><span class="chip">${esc(p.tema)}</span></div>
        <h3 class="jg-q">${esc(p.enunciado)}</h3>
        <div class="jg-q-ops">${(p.opciones || []).map((o, k) => `<button class="jg-q-op" data-op="${k}">${esc(o)}</button>`).join('')}</div></div>`;
      body.querySelectorAll('[data-op]').forEach(b => b.onclick = () => { respuestas.push({ item_id: p.id, opcion: +b.dataset.op }); idx++; pintar(); });
    };
    const tick = () => { t--; const el = body.querySelector('#jgT'); if (el) el.textContent = '⏱ ' + fmt(t); if (t <= 0) terminar(); };
    async function terminar() {
      if (terminado) return; terminado = true; if (timer) clearInterval(timer);
      body.innerHTML = `<div class="jg-load">${libretin(56)}<p class="small muted">Revisando tus respuestas…</p></div>`;
      let F; try { F = await api('juego/relampago-fin', { alumno_id: HIJO, curso_id: R.curso_id || curso || 0, respuestas, ms: Date.now() - t0 }); } catch (e) { return fallo(body, cerrar, e); }
      const lista = (F.detalle || []).map(d => `<div class="jg-rev ${d.correcto ? 'ok' : 'no'}"><b>${d.correcto ? '✅' : '❌'} ${esc(d.enunciado)}</b>${d.explicacion ? `<p class="small">🦉 ${esc(d.explicacion)}</p>` : ''}</div>`).join('');
      resultado(body, cerrar, { titulo: '⚡ ¡Desafío terminado!', aciertos: F.aciertos, total: F.total, estrella: F.estrella, estrellas: F.estrellas, mejor: F.mejor, mejorTxt: F.mejor + ' correctas', metaTxt: `Acertaste ${F.aciertos} de ${F.total}.`, extra: `<div class="jg-revs">${lista}</div>`, onOtra: () => { quitar(); relampago(M); } });
    }
    timer = setInterval(tick, 1000); pintar();
  }

  // Pantalla de resultado común
  function resultado(body, cerrar, r) {
    const pct = r.total ? Math.round(r.aciertos / r.total * 100) : 0;
    const animo = pct >= 80 ? '¡Excelente!' : pct >= 50 ? '¡Buen trabajo!' : '¡Sigue practicando!';
    const estr = r.estrella ? `<div class="jg-estrella">🌟 ¡Ganaste 1 estrella! (ya tienes ${r.estrellas})</div>` : `<div class="jg-noest small muted">Hoy ya ganaste tu estrella de este juego. ¡Vuelve mañana por otra! ⭐</div>`;
    body.innerHTML = `<div class="jg-fin">${libretin(76)}
      <h3>${r.titulo}</h3>
      <div class="jg-ring ${pct >= 80 ? 'ok' : pct >= 50 ? 'med' : 'low'}" style="--p:${pct}"><span>${pct}%</span></div>
      <p class="jg-meta">${animo} ${esc(r.metaTxt)}</p>
      ${estr}
      ${r.mejor ? `<div class="chip jg-best">🏆 Tu mejor marca: ${esc(r.mejorTxt)}</div>` : ''}
      ${r.extra || ''}
      <div class="jg-fin-btns"><button class="btn" id="jgOtra">Jugar otra vez 🔁</button><button class="btn sec" id="jgVolver">Volver a los juegos</button></div></div>`;
    body.querySelector('#jgVolver').onclick = cerrar;
    body.querySelector('#jgOtra').onclick = r.onOtra || cerrar;
  }
  const fallo = (body, cerrar, e) => { body.innerHTML = `<div class="jg-fin">${libretin(60)}<h3>Ups…</h3><p class="small muted">${esc((e && e.message) || 'No se pudo jugar ahora.')}</p><button class="btn" id="jgX">Volver</button></div>`; body.querySelector('#jgX').onclick = cerrar; };

  window.JUEGOS = { montar };
})();
