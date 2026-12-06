/* 📝 Exámenes en línea (cliente). window.PRUEBAS.montar(cont, ctx, ruta).
   Docente/director: arma exámenes y banco de preguntas, ve resultados y califica abiertas.
   Alumno/familia: rinde con temporizador (preguntas al azar), corrección automática e historial. */
(function () {
  const h = s => CTX.esc(s == null ? '' : s);
  let CTX, cont, timer = null;
  const api = (r, b) => CTX.api(r, b);
  const esStaff = () => !['padre', 'alumno'].includes(CTX.YO.usuario.rol);
  const stop = () => { if (timer) { clearInterval(timer); timer = null; } };

  function ensureCSS() {
    if (document.getElementById('qzCSS')) return;
    const s = document.createElement('style'); s.id = 'qzCSS';
    s.textContent = `
    .qz-ex{background:#fff;border:1px solid #e2e8f0;border-radius:14px;padding:14px;margin:10px 0}
    .qz-ex h3{margin:0 0 4px;font-size:1.05rem}
    .qz-meta{display:flex;gap:6px;flex-wrap:wrap;margin:6px 0}
    .qz-chip{background:#f1f5f9;border-radius:999px;padding:3px 10px;font-size:.8rem;color:#475569;font-weight:600}
    .qz-chip.ok{background:#dcfce7;color:#15803d}.qz-chip.war{background:#fef3c7;color:#b45309}.qz-chip.off{background:#fee2e2;color:#b91c1c}
    .qz-timer{position:sticky;top:0;z-index:5;background:#0284c7;color:#fff;border-radius:12px;padding:10px 14px;font-weight:800;font-size:1.3rem;text-align:center;margin-bottom:10px}
    .qz-timer.warn{background:#dc2626;animation:qzp 1s infinite}
    @keyframes qzp{50%{opacity:.6}}
    .qz-q{background:#fff;border:1px solid #e2e8f0;border-radius:14px;padding:14px;margin:10px 0}
    .qz-q .en{font-weight:700;margin-bottom:8px}
    .qz-opt{display:flex;align-items:center;gap:10px;border:1px solid #e2e8f0;border-radius:10px;padding:10px;margin:6px 0;cursor:pointer}
    .qz-opt:hover{border-color:#7dd3fc}.qz-opt input{width:18px;height:18px}
    .qz-opt.sel{border-color:#0284c7;background:#f0f9ff}
    .qz-res{display:flex;gap:8px;align-items:flex-start;padding:10px 0;border-top:1px solid #f1f5f9}
    .qz-res:first-child{border-top:0}
    .qz-nota{font-size:2.4rem;font-weight:800;line-height:1}
    .qz-field{margin:8px 0}.qz-field label{display:block;font-size:.85rem;color:#475569;font-weight:600;margin-bottom:3px}
    .qz-field input,.qz-field select,.qz-field textarea{width:100%;padding:9px;border:1px solid #cbd5e1;border-radius:10px;font:inherit}
    .qz-row{display:grid;grid-template-columns:1fr 1fr;gap:10px}
    .qz-tabla{width:100%;border-collapse:collapse}.qz-tabla th,.qz-tabla td{border-bottom:1px solid #eef2f7;padding:8px;text-align:left;font-size:.9rem}
    .qz-tabla th{color:#64748b;font-weight:700}`;
    document.head.appendChild(s);
  }
  const mmss = s => { s = Math.max(0, s | 0); return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };

  async function montar(contenedor, ctx, ruta) {
    CTX = ctx; cont = contenedor; ensureCSS(); stop();
    const p = (ruta || 'prueba').split('/');            // p[0]='prueba'
    if (esStaff()) {
      if (p[1] === 'aula' && p[2]) {
        if (p[3] === 'examen') return gExamen(+p[2], p[4] ? +p[4] : null);
        if (p[3] === 'resultados' && p[4]) return gResultados(+p[2], +p[4]);
        return gAula(+p[2]);
      }
      return gInicioStaff();
    }
    if (p[1] === 'rendir' && p[2]) return rendir(+p[2]);
    if (p[1] === 'resultado' && p[2]) return verResultado(+p[2]);
    return misExamenes();
  }

  // ============ ALUMNO / FAMILIA ============
  async function misExamenes() {
    cont.innerHTML = '<div class="card vacio">Cargando tus exámenes…</div>';
    let d; try { d = await api('prueba/mios'); } catch (e) { cont.innerHTML = `<div class="card vacio">${h(e.message)}</div>`; return; }
    if (!cont.isConnected) return;
    const es = d.examenes || [];
    cont.innerHTML = `<h2 style="margin:0 0 4px">📝 Exámenes</h2><p class="muted" style="margin:0 0 10px">Rinde tus exámenes y revisa tus notas.</p>
      ${es.length ? es.map(tarjetaAlumno).join('') : '<div class="card vacio">Aún no tienes exámenes. ¡Vuelve pronto!</div>'}`;
    cont.onclick = async ev => {
      const emp = ev.target.closest('[data-empezar]'), seg = ev.target.closest('[data-seguir]'), res = ev.target.closest('[data-res]');
      if (seg) { location.hash = '#/prueba/rendir/' + seg.dataset.seguir; return; }
      if (res) { location.hash = '#/prueba/resultado/' + res.dataset.res; return; }
      if (emp) { emp.disabled = true; try { const r = await api('prueba/empezar', { examen_id: +emp.dataset.empezar }); location.hash = '#/prueba/rendir/' + r.intento_id; } catch (e) { CTX.toast('⚠️ ' + e.message); emp.disabled = false; } }
    };
  }
  const tarjetaAlumno = e => {
    const estado = e.enCurso ? `<span class="qz-chip war">⏳ En curso</span>` : (e.usados ? `<span class="qz-chip ok">✅ Rendido (mejor nota ${e.mejor ?? '-'}/${e.nota_max})</span>` : '');
    const btn = e.enCurso ? `<button class="btn" data-seguir="${e.enCurso}">▶️ Seguir</button>`
      : e.puede ? `<button class="btn" data-empezar="${e.id}">📝 Empezar${e.usados ? ' (intento ' + (e.usados + 1) + '/' + e.intentos_max + ')' : ''}</button>`
        : (e.nPreguntas ? '' : '<span class="muted small">Sin preguntas aún</span>');
    return `<div class="qz-ex"><h3>${h(e.titulo)}</h3>${e.descripcion ? `<p class="muted small" style="margin:0 0 6px">${h(e.descripcion)}</p>` : ''}
      <div class="qz-meta"><span class="qz-chip">${e.curso ? h(e.curso) + ' · ' : ''}${e.nPreguntas} pregunta${e.nPreguntas === 1 ? '' : 's'}</span>
        <span class="qz-chip">⏱ ${e.minutos ? e.minutos + ' min' : 'sin límite'}</span><span class="qz-chip">Nota /${e.nota_max}</span>
        <span class="qz-chip">${e.usados}/${e.intentos_max} intento(s)</span>${estado}</div>
      <div class="fila" style="gap:8px;margin-top:4px">${btn}${(e.ultimo && !e.enCurso) ? `<button class="btn sec" data-res="${e.ultimo}">📊 Mi resultado</button>` : ''}</div></div>`;
  };

  async function rendir(intentoId) {
    cont.innerHTML = '<div class="card vacio">Cargando examen…</div>';
    let d; try { d = await api('prueba/rendir?intento=' + intentoId); } catch (e) { cont.innerHTML = `<div class="card vacio">${h(e.message)}</div>`; return; }
    if (!cont.isConnected) return;
    if (d.intento.estado !== 'en_curso') return verResultado(intentoId);
    let seg = d.segundos;
    const preg = d.preguntas;
    cont.innerHTML = `${d.examen.minutos ? '<div class="qz-timer" id="qzTimer">⏱ ' + mmss(seg) + '</div>' : ''}
      <h2 style="margin:0 0 4px">${h(d.examen.titulo)}</h2><p class="muted small" style="margin:0 0 10px">Responde y toca «Entregar». Tus respuestas se guardan solas.</p>
      <form id="qzForm">${preg.map((q, i) => bloquePregunta(q, i)).join('')}
        <button type="submit" class="btn" style="width:100%;margin-top:8px">✅ Entregar examen</button></form>`;
    const form = cont.querySelector('#qzForm');
    // autosave
    form.addEventListener('change', async e => { const name = e.target.name; if (!name || !name.startsWith('p')) return; const pid = +name.slice(1); const val = valorDe(form, name); try { await api('prueba/responder', { intento_id: intentoId, pregunta_id: pid, respuesta: val }); const opt = e.target.closest('.qz-q'); } catch (x) {} marcarSel(form); });
    form.addEventListener('input', e => { if (e.target.type === 'text' || e.target.tagName === 'TEXTAREA') { clearTimeout(e.target._t); e.target._t = setTimeout(() => { const pid = +e.target.name.slice(1); api('prueba/responder', { intento_id: intentoId, pregunta_id: pid, respuesta: e.target.value }).catch(() => {}); }, 700); } });
    marcarSel(form);
    form.onsubmit = async ev => { ev.preventDefault(); if (!confirm('¿Entregar tu examen? Ya no podrás cambiar tus respuestas.')) return; await entregar(intentoId); };
    if (d.examen.minutos) { const t = cont.querySelector('#qzTimer'); timer = setInterval(() => { seg--; if (t) { t.textContent = '⏱ ' + mmss(seg); t.classList.toggle('warn', seg <= 30); } if (seg <= 0) { stop(); CTX.toast('⏰ ¡Se acabó el tiempo! Entregando…'); entregar(intentoId); } }, 1000); }
  }
  const bloquePregunta = (q, i) => {
    let campo = '';
    if (q.tipo === 'opcion' || q.tipo === 'vf') campo = q.opciones.map(o => `<label class="qz-opt"><input type="radio" name="p${q.id}" value="${h(o)}" ${q.respuesta === o ? 'checked' : ''}><span>${q.tipo === 'vf' ? (o === 'V' ? 'Verdadero' : 'Falso') : h(o)}</span></label>`).join('');
    else if (q.tipo === 'corta') campo = `<input type="text" name="p${q.id}" value="${h(q.respuesta || '')}" placeholder="Tu respuesta…" maxlength="200">`;
    else campo = `<textarea name="p${q.id}" rows="3" placeholder="Escribe tu respuesta…" maxlength="600">${h(q.respuesta || '')}</textarea>`;
    return `<div class="qz-q"><div class="en">${i + 1}. ${h(q.enunciado)} <span class="muted small">(${q.puntos} pt${q.puntos === 1 ? '' : 's'})</span></div>${campo}</div>`;
  };
  const valorDe = (form, name) => { const el = form.elements[name]; if (!el) return ''; if (el.length && el[0] && el[0].type === 'radio') { const c = [...el].find(x => x.checked); return c ? c.value : ''; } return el.value || ''; };
  const marcarSel = form => form.querySelectorAll('.qz-opt').forEach(l => l.classList.toggle('sel', !!l.querySelector('input')?.checked));
  async function entregar(intentoId) { stop(); try { await api('prueba/entregar', { intento_id: intentoId }); } catch (e) { CTX.toast('⚠️ ' + e.message); } location.hash = '#/prueba/resultado/' + intentoId; verResultado(intentoId); }

  async function verResultado(intentoId) {
    cont.innerHTML = '<div class="card vacio">Cargando resultado…</div>';
    let d; try { d = await api('prueba/resultado?intento=' + intentoId); } catch (e) { cont.innerHTML = `<div class="card vacio">${h(e.message)}</div>`; return; }
    if (!cont.isConnected) return;
    const it = d.intento, pend = it.estado === 'entregado';
    const color = it.nota >= d.examen.nota_max * 0.5 ? '#16a34a' : '#dc2626';
    cont.innerHTML = `<h2 style="margin:0 0 6px">${h(d.examen.titulo)}</h2>
      <div class="qz-ex" style="text-align:center">
        <div class="qz-nota" style="color:${color}">${it.nota ?? '-'}<span style="font-size:1rem;color:#64748b"> / ${d.examen.nota_max}</span></div>
        <div class="muted" style="margin-top:4px">${it.puntaje} de ${it.total} puntos${pend ? ' · ⏳ faltan preguntas por calificar' : ''}</div></div>
      <h3 style="margin:14px 0 4px">Revisión</h3>
      ${d.detalle.map((r, i) => `<div class="qz-ex" style="margin:8px 0"><div class="qz-res">
        <span style="font-size:1.2rem">${r.tipo === 'abierta' && r.bien == null ? '⏳' : r.bien ? '✅' : '❌'}</span>
        <div style="flex:1"><b>${i + 1}. ${h(r.enunciado)}</b>
          <div class="small" style="margin-top:4px">Tu respuesta: <b>${h(r.tuya || '—')}</b></div>
          ${r.tipo !== 'abierta' && !r.bien ? `<div class="small" style="color:#16a34a">Correcta: ${h(r.correcta)}</div>` : ''}
          <div class="small muted">${r.puntos} / ${r.maxPuntos} pts</div></div></div></div>`).join('')}
      ${d.historial.length > 1 ? `<h3 style="margin:14px 0 4px">Tus intentos</h3><div class="qz-ex">${d.historial.map(x => `<div class="fila entre" style="padding:4px 0"><span>${x.fin ? h(x.fin.slice(0, 10)) : ''}</span><b>${x.nota ?? '-'}/${d.examen.nota_max}</b></div>`).join('')}</div>` : ''}
      <a class="btn sec" href="#/prueba" style="margin-top:8px">← Volver a mis exámenes</a>`;
  }

  // ============ DOCENTE / DIRECTOR ============
  async function gInicioStaff() {
    const aulas = CTX.YO.aulas || [];
    if (aulas.length === 1) return gAula(aulas[0].id);
    cont.innerHTML = `<h2 style="margin:0 0 8px">📝 Exámenes en línea</h2><p class="muted" style="margin:0 0 10px">Elige el aula para armar o revisar sus exámenes.</p>
      ${aulas.length ? `<div class="grid g2">${aulas.map(a => `<a class="card" href="#/prueba/aula/${a.id}" style="text-decoration:none;color:inherit"><b>🏫 ${h(a.nombre)}</b></a>`).join('')}</div>` : '<div class="card vacio">Aún no tienes aulas asignadas.</div>'}`;
  }
  async function gAula(aulaId) {
    cont.innerHTML = '<div class="card vacio">Cargando…</div>';
    let d; try { d = await api('prueba/gestion?aula=' + aulaId); } catch (e) { cont.innerHTML = `<div class="card vacio">${h(e.message)}</div>`; return; }
    if (!cont.isConnected) return;
    cont.innerHTML = `<div class="fila entre" style="align-items:center"><h2 style="margin:0">📝 Exámenes · ${h(d.aula.nombre)}</h2>
        <button class="btn sm" id="qzNuevo">➕ Nuevo examen</button></div>
      <div id="qzLista" style="margin-top:10px">${d.examenes.length ? d.examenes.map(tarjetaStaff).join('') : '<div class="card vacio">Aún no hay exámenes. Crea el primero con «Nuevo examen».</div>'}</div>`;
    cont.querySelector('#qzNuevo').onclick = () => { location.hash = `#/prueba/aula/${aulaId}/examen`; };
    cont.querySelector('#qzLista').onclick = async ev => {
      const ed = ev.target.closest('[data-ed]'), pr = ev.target.closest('[data-pr]'), rs = ev.target.closest('[data-rs]'), bo = ev.target.closest('[data-bo]'), pu = ev.target.closest('[data-pub]');
      if (ed) location.hash = `#/prueba/aula/${aulaId}/examen/${ed.dataset.ed}`;
      if (pr) location.hash = `#/prueba/aula/${aulaId}/examen/${pr.dataset.pr}`;
      if (rs) location.hash = `#/prueba/aula/${aulaId}/resultados/${rs.dataset.rs}`;
      if (pu) { try { await api('prueba/examen', { id: +pu.dataset.pub, aula_id: aulaId, ...pu.dataset, publicado: pu.dataset.estado === '0' ? 1 : 0, ...JSON.parse(pu.dataset.full) }); } catch (e) { CTX.toast('⚠️ ' + e.message); } gAula(aulaId); }
      if (bo && confirm('¿Borrar este examen y todos sus intentos?')) { await api('prueba/examen-borrar', { id: +bo.dataset.bo }); gAula(aulaId); }
    };
  }
  const tarjetaStaff = e => `<div class="qz-ex"><div class="fila entre"><h3>${h(e.titulo)}</h3>
      <span class="qz-chip ${e.publicado ? 'ok' : 'off'}">${e.publicado ? '🌐 Publicado' : '🔒 Oculto'}</span></div>
    <div class="qz-meta"><span class="qz-chip">${e.curso ? h(e.curso) + ' · ' : ''}${e.nPreg} pregunta${e.nPreg === 1 ? '' : 's'}</span>
      <span class="qz-chip">⏱ ${e.minutos ? e.minutos + ' min' : 'sin límite'}</span>
      <span class="qz-chip">${e.n_mostrar ? 'muestra ' + e.n_mostrar : 'todas'}${e.mezclar ? ' · al azar' : ''}</span>
      <span class="qz-chip">${e.nIntentos} rendido(s)</span>${e.pendientes ? `<span class="qz-chip war">${e.pendientes} por calificar</span>` : ''}</div>
    <div class="fila" style="gap:6px;margin-top:4px;flex-wrap:wrap">
      <button class="btn sec sm" data-pr="${e.id}">📚 Preguntas y ajustes</button>
      <button class="btn sec sm" data-rs="${e.id}">📊 Resultados</button>
      <button class="btn sec sm" data-bo="${e.id}">🗑️</button></div></div>`;

  async function gExamen(aulaId, examenId) {
    cont.innerHTML = '<div class="card vacio">Cargando…</div>';
    let ex = null, preguntas = [], cursos = [];
    try { const g = await api('prueba/gestion?aula=' + aulaId); cursos = g.cursos; if (examenId) { const d = await api('prueba/examen?id=' + examenId); ex = d.examen; preguntas = d.preguntas; } } catch (e) { cont.innerHTML = `<div class="card vacio">${h(e.message)}</div>`; return; }
    if (!cont.isConnected) return;
    const v = (k, def) => ex ? ex[k] : def;
    cont.innerHTML = `<a class="btn sec sm" href="#/prueba/aula/${aulaId}">← Volver</a>
      <h2 style="margin:10px 0 6px">${examenId ? 'Editar examen' : 'Nuevo examen'}</h2>
      <form id="qzEx" class="qz-ex">
        <div class="qz-field"><label>Título</label><input name="titulo" value="${h(v('titulo', ''))}" placeholder="Ej.: Práctica de fracciones" required></div>
        <div class="qz-field"><label>Instrucciones (opcional)</label><textarea name="descripcion" rows="2">${h(v('descripcion', ''))}</textarea></div>
        <div class="qz-field"><label>Curso</label><select name="curso_id"><option value="">(sin curso)</option>${cursos.map(c => `<option value="${c.id}" ${String(v('curso_id', '')) === String(c.id) ? 'selected' : ''}>${h(c.nombre)}</option>`).join('')}</select></div>
        <div class="qz-row">
          <div class="qz-field"><label>Tiempo (min, 0 = sin límite)</label><input name="minutos" type="number" min="0" max="300" value="${v('minutos', 0)}"></div>
          <div class="qz-field"><label>Preguntas a mostrar (0 = todas)</label><input name="n_mostrar" type="number" min="0" max="200" value="${v('n_mostrar', 0)}"></div>
          <div class="qz-field"><label>Nota máxima</label><input name="nota_max" type="number" min="1" max="100" value="${v('nota_max', 20)}"></div>
          <div class="qz-field"><label>Intentos permitidos</label><input name="intentos_max" type="number" min="1" max="10" value="${v('intentos_max', 1)}"></div>
        </div>
        <label class="qz-opt" style="cursor:pointer"><input type="checkbox" name="mezclar" ${v('mezclar', 1) ? 'checked' : ''}><span>Mezclar el orden de las preguntas (cada alumno las ve distinto)</span></label>
        <label class="qz-opt" style="cursor:pointer"><input type="checkbox" name="publicado" ${v('publicado', 0) ? 'checked' : ''}><span>Publicado (los alumnos ya pueden rendirlo)</span></label>
        <button class="btn" style="width:100%">💾 Guardar examen</button>
      </form>
      ${examenId ? `<h3 style="margin:16px 0 6px">📚 Banco de preguntas (${preguntas.length})</h3>
        <div id="qzPregs">${preguntas.map(tarjetaPreg).join('') || '<div class="card vacio">Aún no hay preguntas.</div>'}</div>
        <button class="btn sec" id="qzAddP" style="margin-top:8px">➕ Agregar pregunta</button>` : '<p class="muted small">Guarda el examen para empezar a agregar preguntas.</p>'}`;
    cont.querySelector('#qzEx').onsubmit = async ev => {
      ev.preventDefault(); const f = ev.target;
      const body = { id: examenId || undefined, aula_id: aulaId, titulo: f.titulo.value, descripcion: f.descripcion.value, curso_id: f.curso_id.value || null, minutos: +f.minutos.value, n_mostrar: +f.n_mostrar.value, nota_max: +f.nota_max.value, intentos_max: +f.intentos_max.value, mezclar: f.mezclar.checked ? 1 : 0, publicado: f.publicado.checked ? 1 : 0 };
      try { const r = await api('prueba/examen', body); CTX.toast('💾 Guardado'); location.hash = `#/prueba/aula/${aulaId}/examen/${examenId || r.id}`; if (!examenId) gExamen(aulaId, r.id); } catch (e) { CTX.toast('⚠️ ' + e.message); }
    };
    const add = cont.querySelector('#qzAddP'); if (add) add.onclick = () => formPregunta(aulaId, examenId, null);
    const pc = cont.querySelector('#qzPregs'); if (pc) pc.onclick = async ev => {
      const ed = ev.target.closest('[data-edp]'), bo = ev.target.closest('[data-bop]');
      if (ed) { const pg = preguntas.find(x => x.id === +ed.dataset.edp); formPregunta(aulaId, examenId, pg); }
      if (bo && confirm('¿Borrar esta pregunta?')) { await api('prueba/pregunta-borrar', { id: +bo.dataset.bop }); gExamen(aulaId, examenId); }
    };
  }
  const TIPONOM = { opcion: 'Opción múltiple', vf: 'Verdadero / Falso', corta: 'Respuesta corta', abierta: 'Abierta (la calificas tú)' };
  const tarjetaPreg = p => `<div class="qz-ex" style="margin:8px 0"><div class="fila entre"><b>${h(p.enunciado)}</b><span class="qz-chip">${p.puntos} pt${p.puntos === 1 ? '' : 's'}</span></div>
    <div class="small muted">${TIPONOM[p.tipo] || p.tipo}${p.tipo === 'opcion' ? ' · ✔ ' + h(p.correcta) : p.tipo === 'vf' ? ' · ✔ ' + (p.correcta === 'V' ? 'Verdadero' : 'Falso') : p.tipo === 'corta' ? ' · ✔ ' + h(p.correcta) : ''}</div>
    <div class="fila" style="gap:6px;margin-top:6px"><button class="btn sec sm" data-edp="${p.id}">✏️ Editar</button><button class="btn sec sm" data-bop="${p.id}">🗑️</button></div></div>`;

  function formPregunta(aulaId, examenId, pg) {
    const ov = document.createElement('div'); ov.className = 'qz-modal';
    ov.style.cssText = 'position:fixed;inset:0;background:rgba(15,23,42,.5);display:flex;align-items:flex-start;justify-content:center;padding:20px;overflow:auto;z-index:50';
    const tipo = pg ? pg.tipo : 'opcion';
    ov.innerHTML = `<div class="qz-ex" style="max-width:520px;width:100%;margin:10px"><div class="fila entre"><h3 style="margin:0">${pg ? 'Editar' : 'Nueva'} pregunta</h3><button class="btn sec sm" id="qzX">✕</button></div>
      <div class="qz-field"><label>Tipo</label><select id="qzTipo">${Object.entries(TIPONOM).map(([k, n]) => `<option value="${k}" ${tipo === k ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
      <div class="qz-field"><label>Pregunta</label><textarea id="qzEn" rows="2">${h(pg ? pg.enunciado : '')}</textarea></div>
      <div id="qzTipoBox"></div>
      <div class="qz-field"><label>Puntos</label><input id="qzPts" type="number" min="1" max="20" value="${pg ? pg.puntos : 1}"></div>
      <button class="btn" id="qzSaveP" style="width:100%">💾 Guardar pregunta</button></div>`;
    document.body.appendChild(ov);
    const box = ov.querySelector('#qzTipoBox');
    const pintarTipo = t => {
      if (t === 'opcion') { const ops = pg && pg.tipo === 'opcion' ? pg.opciones : ['', '']; const ci = pg && pg.tipo === 'opcion' ? pg.opciones.indexOf(pg.correcta) : 0;
        box.innerHTML = `<label class="small muted">Alternativas (marca la correcta)</label><div id="qzOps">${ops.map((o, i) => filaOpcion(o, i, ci)).join('')}</div><button class="btn sec sm" id="qzAddOp" type="button">➕ Alternativa</button>`;
        box.querySelector('#qzAddOp').onclick = () => { const c = box.querySelector('#qzOps'); const i = c.children.length; c.insertAdjacentHTML('beforeend', filaOpcion('', i, -1)); };
      } else if (t === 'vf') { box.innerHTML = `<div class="qz-field"><label>Respuesta correcta</label><select id="qzVF"><option value="V" ${pg && pg.correcta === 'V' ? 'selected' : ''}>Verdadero</option><option value="F" ${pg && pg.correcta === 'F' ? 'selected' : ''}>Falso</option></select></div>`; }
      else if (t === 'corta') { box.innerHTML = `<div class="qz-field"><label>Respuesta correcta</label><input id="qzCorta" value="${h(pg && pg.tipo === 'corta' ? pg.correcta : '')}" placeholder="Ej.: Lima"><small class="muted">No distingue mayúsculas ni tildes.</small></div>`; }
      else box.innerHTML = '<p class="small muted">La respuesta la escribe el alumno y tú le pones la nota después.</p>';
    };
    pintarTipo(tipo);
    ov.querySelector('#qzTipo').onchange = e => pintarTipo(e.target.value);
    ov.querySelector('#qzX').onclick = () => ov.remove();
    ov.onclick = e => { if (e.target === ov) ov.remove(); };
    ov.querySelector('#qzSaveP').onclick = async () => {
      const t = ov.querySelector('#qzTipo').value;
      const body = { id: pg ? pg.id : undefined, examen_id: examenId, tipo: t, enunciado: ov.querySelector('#qzEn').value, puntos: +ov.querySelector('#qzPts').value };
      if (t === 'opcion') { body.opciones = [...ov.querySelectorAll('.qz-opfila input[type=text]')].map(x => x.value); const c = ov.querySelector('.qz-opfila input[type=radio]:checked'); body.correcta = c ? +c.value : 0; }
      else if (t === 'vf') body.correcta = ov.querySelector('#qzVF').value;
      else if (t === 'corta') body.correcta = ov.querySelector('#qzCorta').value;
      try { await api('prueba/pregunta', body); ov.remove(); gExamen(aulaId, examenId); } catch (e) { CTX.toast('⚠️ ' + e.message); }
    };
  }
  const filaOpcion = (o, i, ci) => `<div class="qz-opfila fila" style="gap:8px;align-items:center;margin:4px 0"><input type="radio" name="qzcorr" value="${i}" ${i === ci ? 'checked' : ''} title="Correcta"><input type="text" value="${h(o)}" placeholder="Alternativa ${i + 1}" style="flex:1;padding:8px;border:1px solid #cbd5e1;border-radius:8px"></div>`;

  async function gResultados(aulaId, examenId) {
    cont.innerHTML = '<div class="card vacio">Cargando resultados…</div>';
    let d; try { d = await api('prueba/resultados?examen=' + examenId); } catch (e) { cont.innerHTML = `<div class="card vacio">${h(e.message)}</div>`; return; }
    if (!cont.isConnected) return;
    const its = d.intentos;
    const prom = its.filter(i => i.nota != null); const avg = prom.length ? (prom.reduce((s, i) => s + i.nota, 0) / prom.length).toFixed(1) : '-';
    cont.innerHTML = `<a class="btn sec sm" href="#/prueba/aula/${aulaId}">← Volver</a>
      <h2 style="margin:10px 0 4px">📊 ${h(d.examen.titulo)}</h2>
      <div class="qz-meta"><span class="qz-chip">${its.length} rendido(s)</span><span class="qz-chip">Promedio ${avg}/${d.examen.nota_max}</span></div>
      ${its.length ? `<div class="qz-ex"><table class="qz-tabla"><thead><tr><th>Alumno</th><th>Nota</th><th>Estado</th></tr></thead><tbody>
        ${its.map(i => `<tr><td>${h(i.alumno)}</td><td><b>${i.nota ?? '-'}</b>/${d.examen.nota_max}</td><td>${i.estado === 'entregado' ? `<a href="#" data-cal="${i.id}">⏳ Calificar abiertas</a>` : '✅ Calificado'}</td></tr>`).join('')}
        </tbody></table></div>` : '<div class="card vacio">Nadie ha rendido este examen todavía.</div>'}`;
    cont.onclick = ev => { const c = ev.target.closest('[data-cal]'); if (c) { ev.preventDefault(); calificarIntento(aulaId, examenId, +c.dataset.cal); } };
  }
  async function calificarIntento(aulaId, examenId, intentoId) {
    cont.innerHTML = '<div class="card vacio">Cargando…</div>';
    let d; try { d = await api('prueba/resultado?intento=' + intentoId); } catch (e) { cont.innerHTML = `<div class="card vacio">${h(e.message)}</div>`; return; }
    const abiertas = d.detalle.map((r, i) => ({ ...r, i })).filter(r => r.tipo === 'abierta');
    cont.innerHTML = `<a class="btn sec sm" href="#/prueba/aula/${aulaId}/resultados/${examenId}">← Volver</a>
      <h2 style="margin:10px 0 6px">✍️ Calificar preguntas abiertas</h2>
      <div id="qzCal">${abiertas.map(r => `<div class="qz-ex"><b>${r.i + 1}. ${h(r.enunciado)}</b>
        <div class="small" style="margin:6px 0">Respuesta del alumno:<br><i>${h(r.tuya || '—')}</i></div>
        <div class="fila" style="gap:8px;align-items:center"><label class="small">Puntos (máx ${r.maxPuntos}):</label>
          <input type="number" min="0" max="${r.maxPuntos}" value="${r.puntos || 0}" data-pid-input style="width:80px;padding:6px;border:1px solid #cbd5e1;border-radius:8px">
          <button class="btn sm" data-save-pid>Guardar</button></div></div>`).join('') || '<div class="card vacio">No hay preguntas abiertas en este intento.</div>'}`;
    // necesitamos el id real de cada pregunta: lo pedimos del examen
    const ex = await api('prueba/examen?id=' + examenId); const pmap = ex.preguntas;
    const nodes = [...cont.querySelectorAll('#qzCal .qz-ex')];
    abiertas.forEach((r, k) => { const node = nodes[k]; if (!node) return; const pg = pmap.find(p => p.enunciado === r.enunciado && p.tipo === 'abierta'); const btn = node.querySelector('[data-save-pid]'); const inp = node.querySelector('[data-pid-input]');
      if (btn) btn.onclick = async () => { try { await api('prueba/calificar', { intento_id: intentoId, pregunta_id: pg.id, puntos: +inp.value }); CTX.toast('✅ Guardado'); } catch (e) { CTX.toast('⚠️ ' + e.message); } }; });
  }

  window.PRUEBAS = { montar, stop };
})();
