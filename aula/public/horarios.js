/* 🗓️ Horarios (cliente, lado docente/director). Expone window.HORARIOS.montar(cont, ctx, ruta).
   Director: arma el cuadro por aula o por docente (con aviso de CRUCES), controla horas pedagógicas,
   reemplazos, calendario institucional y bloques horarios. Docente: ve su propio horario (solo lectura). */
(() => {
  let CTX, cont, BASE, vista = 'aula', selId = 0, tab = 'cuadro';
  const h = s => CTX.esc(s == null ? '' : s);
  const TIT = /^(prof\.?|profe|profesor|profesora|miss|teacher|sr\.?|sra\.?|srta\.?|lic\.?|mg\.?|dr\.?|dra\.?)$/i;
  const primN = s => { const ps = String(s || '').trim().split(/\s+/).filter(Boolean); const i = ps.length > 1 && TIT.test(ps[0]) ? 1 : 0; return ps[i] || ps[0] || ''; };
  const api = (...a) => CTX.api(...a);
  const toast = m => CTX.toast(m);
  const esDir = () => BASE && BASE.esDir;
  const COLT = { feriado: '#dc2626', evento: '#0ea5e9', reunion: '#7c3aed', actividad: '#16a34a', examen: '#f59e0b', vacaciones: '#0891b2' };

  function ensureCSS() {
    if (document.getElementById('hor-css')) return;
    const s = document.createElement('style'); s.id = 'hor-css';
    s.textContent = `
    .hor-tabs{display:flex;gap:6px;flex-wrap:wrap;margin:10px 0}
    .hor-tabs button{border:1px solid #cbd5e1;background:#fff;border-radius:999px;padding:6px 12px;font-weight:600;cursor:pointer;font-size:.9rem}
    .hor-tabs button.on{background:#0284c7;color:#fff;border-color:#0284c7}
    .hor-wrap{overflow-x:auto;border-radius:12px;border:1px solid #e2e8f0}
    table.hor{border-collapse:collapse;width:100%;min-width:560px;background:#fff}
    table.hor th,table.hor td{border:1px solid #e2e8f0;padding:0;text-align:center;font-size:.82rem}
    table.hor th{background:#f1f5f9;padding:6px 4px;font-weight:700}
    table.hor .hhora{background:#f8fafc;white-space:nowrap;padding:4px 6px;font-weight:600;color:#475569;font-size:.74rem}
    table.hor .recreo td,table.hor td.recreo{background:repeating-linear-gradient(45deg,#fef9c3,#fef9c3 8px,#fef08a 8px,#fef08a 16px);color:#854d0e;font-weight:700}
    .hor-cel{min-height:46px;display:flex;flex-direction:column;justify-content:center;gap:1px;padding:4px;cursor:pointer}
    .hor-cel b{font-size:.82rem;line-height:1.1}
    .hor-cel small{color:#64748b;font-size:.68rem}
    .hor-cel.vacia{color:#cbd5e1;font-size:1.1rem}
    td.choca{outline:2px solid #dc2626;outline-offset:-2px}
    .hor-chip{display:inline-block;padding:2px 8px;border-radius:999px;font-size:.72rem;font-weight:700;color:#fff}
    .hor-ov{position:fixed;inset:0;background:rgba(15,23,42,.5);display:flex;align-items:center;justify-content:center;z-index:120;padding:16px}
    .hor-ov .bx{background:#fff;border-radius:16px;padding:16px;max-width:420px;width:100%;max-height:90vh;overflow:auto}
    @media print{nav.menu,.hor-tabs,.hor-noimp{display:none!important}.hor-wrap{border:0;overflow:visible}}`;
    document.head.append(s);
  }

  // ================= montar / tabs =================
  async function montar(contenedor, ctx, ruta) {
    CTX = ctx; cont = contenedor; ensureCSS();
    cont.innerHTML = '<div class="card vacio">Cargando horarios…</div>';
    try { BASE = await api('horario/base'); } catch (e) { cont.innerHTML = `<div class="card vacio">${h(e.message)}</div>`; return; }
    if (!cont.isConnected) return;
    if (!esDir()) { vista = 'docente'; selId = CTX.YO.usuario.id; }
    else { selId = (BASE.aulas[0] || {}).id || 0; }
    const sub = (ruta || '').split('/')[1];
    if (sub && esDir() && ['cuadro', 'cruces', 'calendario', 'reemplazos', 'bloques'].includes(sub)) tab = sub;
    if (esDir() && !BASE.periodos.length) return setupInicial();
    pintar();
  }
  function pintar() {
    const tabs = [['cuadro', '📅 Cuadro'], ...(esDir() ? [['cruces', '⚠️ Cruces'], ['calendario', '🗓️ Calendario'], ['reemplazos', '🔁 Reemplazos'], ['bloques', '⏱️ Bloques']] : [])];
    cont.innerHTML = `<div class="fila entre" style="align-items:center"><h2 style="margin:0">🗓️ Horarios</h2>${tab === 'cuadro' ? '<button class="btn sec sm hor-noimp" id="horImp">🖨️ Imprimir</button>' : ''}</div>
      <div class="hor-tabs">${tabs.map(([k, t]) => `<button data-tab="${k}" class="${tab === k ? 'on' : ''}">${t}</button>`).join('')}</div>
      <div id="horBody"><div class="card vacio">Cargando…</div></div>`;
    cont.querySelector('.hor-tabs').onclick = e => { const b = e.target.closest('[data-tab]'); if (!b) return; tab = b.dataset.tab; pintar(); };
    const imp = cont.querySelector('#horImp'); if (imp) imp.onclick = () => window.print();
    ({ cuadro: vistaCuadro, cruces: vistaCruces, calendario: vistaCalendario, reemplazos: vistaReemplazos, bloques: vistaBloques }[tab] || vistaCuadro)();
  }
  const body = () => cont.querySelector('#horBody');

  // ================= cuadro =================
  async function vistaCuadro() {
    const B = body(); B.innerHTML = '<div class="card vacio">Cargando cuadro…</div>';
    let d; try { d = vista === 'aula' ? await api('horario/aula?aula=' + selId) : await api('horario/docente?docente=' + selId); } catch (e) { B.innerHTML = `<div class="card vacio">${h(e.message)}</div>`; return; }
    if (!B.isConnected) return;
    const selector = esDir() ? `<div class="fila" style="gap:8px;flex-wrap:wrap;margin-bottom:10px">
      <select id="horVista"><option value="aula" ${vista === 'aula' ? 'selected' : ''}>Por aula</option><option value="docente" ${vista === 'docente' ? 'selected' : ''}>Por docente</option></select>
      <select id="horSel" style="flex:1;min-width:140px">${(vista === 'aula' ? BASE.aulas.map(a => [a.id, a.nombre]) : BASE.docentes.map(x => [x.id, x.nombre])).map(([id, n]) => `<option value="${id}" ${+id === +selId ? 'selected' : ''}>${h(n)}</option>`).join('')}</select></div>` : '';
    const P = d.periodos, dias = d.dias;
    const titulo = vista === 'aula' ? `Aula: ${h(d.aula.nombre)}` : `Docente: ${h(d.docente.nombre)}`;
    const cel = (dia, p) => { if (p.recreo) return `<td class="recreo">·</td>`; const c = d.celda[dia + '-' + p.id]; const choca = c && Object.values(d.celda).filter(x => x.dia === dia && x.periodo_id === p.id).length > 1;
      const txt = c ? `<b>${h(c.curso || c.aula || 'Clase')}</b><small>${vista === 'aula' ? h(primN(c.docente)) : h(c.aula || '')}</small>` : '<span>+</span>';
      return `<td class="${choca ? 'choca' : ''}"><div class="hor-cel ${c ? '' : 'vacia'}" ${esDir() ? `data-dia="${dia}" data-per="${p.id}" data-cl="${c ? c.id : ''}"` : ''}>${txt}</div></td>`; };
    B.innerHTML = `${selector}<div class="fila entre" style="align-items:center;margin-bottom:6px"><b>${titulo}</b><span class="hor-chip" style="background:#0284c7">${d.horas.horas} h · ${d.horas.bloques} bloques</span></div>
      <div class="hor-wrap"><table class="hor"><thead><tr><th class="hhora">Hora</th>${dias.map(x => `<th>${h(x.nom.slice(0, 3))}</th>`).join('')}</tr></thead>
      <tbody>${P.map(p => `<tr class="${p.recreo ? 'recreo' : ''}"><td class="hhora">${h(p.inicio)}<br>${h(p.fin)}${p.recreo ? '' : `<br><small>${h(p.nombre)}</small>`}</td>${dias.map(x => cel(x.n, p)).join('')}</tr>`).join('')}</tbody></table></div>
      ${Object.keys(d.horas.porCurso).length ? `<p class="small muted" style="margin-top:8px">⏱️ Horas pedagógicas: ${Object.entries(d.horas.porCurso).map(([k, m]) => `${h(k)} ${Math.round(m / 60 * 10) / 10}h`).join(' · ')}</p>` : ''}`;
    const vs = B.querySelector('#horVista'); if (vs) vs.onchange = e => { vista = e.target.value; selId = (vista === 'aula' ? BASE.aulas[0] : BASE.docentes[0] || {}).id || 0; vistaCuadro(); };
    const ss = B.querySelector('#horSel'); if (ss) ss.onchange = e => { selId = +e.target.value; vistaCuadro(); };
    if (esDir()) B.querySelectorAll('.hor-cel[data-dia]').forEach(el => el.onclick = () => asignar(+el.dataset.dia, +el.dataset.per, +el.dataset.cl || 0, d));
  }

  function asignar(dia, periodo_id, claseId, d) {
    const c = claseId ? d.celda[dia + '-' + periodo_id] : null;
    const diaNom = BASE.dias.find(x => x.n === dia)?.nom, p = d.periodos.find(x => x.id === periodo_id);
    const aulaSel = vista === 'aula' ? d.aula.id : (c ? c.aula_id : (BASE.aulas[0] || {}).id);
    const cursos = vista === 'aula' ? (d.cursos || []) : [];
    const ov = document.createElement('div'); ov.className = 'hor-ov';
    ov.innerHTML = `<div class="bx"><div class="fila entre"><h3 style="margin:0">${h(diaNom)} · ${h(p ? p.inicio + '–' + p.fin : '')}</h3><button class="btn sec sm" data-x>✕</button></div>
      ${vista === 'docente' ? `<label>Aula</label><select id="hzAula">${BASE.aulas.map(a => `<option value="${a.id}" ${aulaSel === a.id ? 'selected' : ''}>${h(a.nombre)}</option>`).join('')}</select>` : ''}
      ${vista === 'aula' ? `<label>Docente</label><select id="hzDoc"><option value="">(el del aula)</option>${BASE.docentes.map(x => `<option value="${x.id}" ${c && c.docente_id === x.id ? 'selected' : ''}>${h(x.nombre)}</option>`).join('')}</select>` : ''}
      <label>Curso / área</label>${cursos.length ? `<select id="hzCursoSel"><option value="">— escribir —</option>${cursos.map(cu => `<option value="${h(cu.nombre)}" ${c && c.curso === cu.nombre ? 'selected' : ''}>${h(cu.nombre)}</option>`).join('')}</select>` : ''}
      <input id="hzCurso" value="${c ? h(c.curso || '') : ''}" placeholder="Ej.: Matemática">
      <div id="hzAviso"></div>
      <div class="fila" style="margin-top:10px;gap:6px">${claseId ? '<button class="btn sec" data-del style="color:#dc2626">🗑️ Quitar</button>' : ''}<button class="btn" data-save>💾 Guardar</button></div></div>`;
    document.body.append(ov);
    const cerrar = () => ov.remove();
    ov.querySelector('[data-x]').onclick = cerrar; ov.onclick = e => { if (e.target === ov) cerrar(); };
    const selc = ov.querySelector('#hzCursoSel'); if (selc) selc.onchange = () => { if (selc.value) ov.querySelector('#hzCurso').value = selc.value; };
    const del = ov.querySelector('[data-del]'); if (del) del.onclick = async () => { try { await api('horario/clase', { borrar: 1, id: claseId }); toast('Quitada'); cerrar(); vistaCuadro(); } catch (e) { toast(e.message); } };
    ov.querySelector('[data-save]').onclick = async (ev) => {
      const body2 = { id: claseId || undefined, dia, periodo_id, aula_id: vista === 'docente' ? +ov.querySelector('#hzAula').value : d.aula.id, curso: ov.querySelector('#hzCurso').value,
        docente_id: vista === 'docente' ? selId : (ov.querySelector('#hzDoc').value ? +ov.querySelector('#hzDoc').value : 0) };
      try { let r = await api('horario/clase', body2);
        if (r.cruce) { ov.querySelector('#hzAviso').innerHTML = `<div class="card" style="background:#fef2f2;border:1px solid #fecaca;margin-top:8px;color:#991b1b"><b>⚠️ Cruce detectado</b><ul style="margin:6px 0 0;padding-left:18px">${r.cruces.map(x => `<li>${h(x.msg)}</li>`).join('')}</ul></div><button class="btn" data-force style="margin-top:8px;background:#dc2626">Ponerla igual</button>`;
          ov.querySelector('[data-force]').onclick = async () => { try { await api('horario/clase', { ...body2, force: 1 }); toast('Guardada (con cruce)'); cerrar(); vistaCuadro(); } catch (e) { toast(e.message); } }; return; }
        toast('✅ Guardado'); cerrar(); vistaCuadro();
      } catch (e) { toast(e.message); }
    };
  }

  // ================= cruces =================
  async function vistaCruces() {
    const B = body(); B.innerHTML = '<div class="card vacio">Revisando…</div>';
    let d; try { d = await api('horario/cruces'); } catch (e) { B.innerHTML = `<div class="card vacio">${h(e.message)}</div>`; return; }
    if (!d.cruces.length) { B.innerHTML = '<div class="card vacio">✅ ¡Sin cruces! Tu horario está limpio.</div>'; return; }
    B.innerHTML = `<p class="muted">Se encontraron ${d.cruces.length} cruce(s):</p><div class="grid">${d.cruces.map(c => `<div class="card" style="border-left:5px solid #dc2626"><b>${c.tipo === 'docente' ? '👩‍🏫' : '🏫'} ${h(c.nombre)}</b> — ${h(c.dia)} ${h(c.hora)}<br><small class="muted">${c.cuantas} clases a la vez: ${c.detalle.map(h).join(' · ')}</small></div>`).join('')}</div>`;
  }

  // ================= calendario institucional =================
  async function vistaCalendario() {
    const B = body(); B.innerHTML = '<div class="card vacio">Cargando…</div>';
    let d; try { d = await api('horario/calendario'); } catch (e) { B.innerHTML = `<div class="card vacio">${h(e.message)}</div>`; return; }
    B.innerHTML = `<div class="fila entre" style="align-items:center"><b>Calendario institucional</b><button class="btn sm" id="calNuevo">➕ Agregar</button></div><div id="calForm"></div>
      ${d.eventos.length ? `<div class="grid" style="margin-top:10px">${d.eventos.map(e => `<div class="card fila entre" style="border-left:5px solid ${COLT[e.tipo] || '#0ea5e9'}"><div><b>${h(e.titulo)}</b> <span class="hor-chip" style="background:${COLT[e.tipo] || '#0ea5e9'}">${h(e.tipo)}</span><br><small class="muted">📅 ${h(e.fecha)}${e.fecha_fin ? ' → ' + h(e.fecha_fin) : ''}${e.detalle ? ' · ' + h(e.detalle) : ''}</small></div>${esDir() ? `<button class="btn sec sm" data-del="${e.id}">🗑️</button>` : ''}</div>`).join('')}</div>` : '<div class="card vacio" style="margin-top:10px">Aún no hay eventos. Agrega feriados, reuniones o actividades.</div>'}`;
    const nb = B.querySelector('#calNuevo'); if (nb) nb.onclick = () => calForm();
    B.querySelectorAll('[data-del]').forEach(b => b.onclick = async () => { if (!confirm('¿Borrar este evento?')) return; try { await api('horario/calendario', { borrar: 1, id: +b.dataset.del }); vistaCalendario(); } catch (e) { toast(e.message); } });
  }
  function calForm() {
    const F = cont.querySelector('#calForm'); if (!F) return;
    F.innerHTML = `<div class="card" style="margin-top:8px"><label>Título</label><input id="cfTit" placeholder="Ej.: Día del Logro">
      <div class="grid g2"><div><label>Tipo</label><select id="cfTipo">${['feriado', 'evento', 'reunion', 'actividad', 'examen', 'vacaciones'].map(t => `<option value="${t}">${t}</option>`).join('')}</select></div><div><label>Fecha</label><input id="cfFecha" type="date"></div></div>
      <div class="grid g2"><div><label>Fecha fin (opcional)</label><input id="cfFin" type="date"></div><div><label>Detalle</label><input id="cfDet" placeholder="opcional"></div></div>
      <div class="fila" style="margin-top:8px"><button class="btn" id="cfSave">💾 Guardar</button><button class="btn sec" id="cfX">Cancelar</button></div></div>`;
    F.querySelector('#cfX').onclick = () => F.innerHTML = '';
    F.querySelector('#cfSave').onclick = async () => { try { await api('horario/calendario', { titulo: F.querySelector('#cfTit').value, tipo: F.querySelector('#cfTipo').value, fecha: F.querySelector('#cfFecha').value, fecha_fin: F.querySelector('#cfFin').value, detalle: F.querySelector('#cfDet').value }); toast('✅ Agregado'); vistaCalendario(); } catch (e) { toast(e.message); } };
  }

  // ================= reemplazos =================
  async function vistaReemplazos() {
    const B = body(); const hoyISO = new Date(Date.now() - 5 * 3600e3).toISOString().slice(0, 10);
    B.innerHTML = `<div class="fila" style="gap:8px;align-items:center;margin-bottom:8px"><label style="margin:0">Fecha:</label><input id="rFecha" type="date" value="${hoyISO}" style="max-width:170px"><button class="btn sm" id="rNuevo">➕ Reemplazo</button></div><div id="rForm"></div><div id="rLista"><div class="card vacio">Cargando…</div></div>`;
    const cargar = async () => { const f = B.querySelector('#rFecha').value || hoyISO; let d; try { d = await api('horario/reemplazos?fecha=' + f); } catch (e) { B.querySelector('#rLista').innerHTML = `<div class="card vacio">${h(e.message)}</div>`; return; }
      B.querySelector('#rLista').innerHTML = d.reemplazos.length ? `<div class="grid">${d.reemplazos.map(r => `<div class="card fila entre"><div><b>${h(r.reemplazo || '')}</b> cubre <b>${h(r.aula || '')}</b>${r.curso ? ' · ' + h(r.curso) : ''}<br><small class="muted">${h(r.motivo || '')}</small></div><button class="btn sec sm" data-del="${r.id}">🗑️</button></div>`).join('')}</div>` : '<div class="card vacio">Sin reemplazos para ese día.</div>';
      B.querySelectorAll('[data-del]').forEach(b => b.onclick = async () => { try { await api('horario/reemplazo', { borrar: 1, id: +b.dataset.del }); cargar(); } catch (e) { toast(e.message); } }); };
    B.querySelector('#rFecha').onchange = cargar;
    B.querySelector('#rNuevo').onclick = () => { const F = B.querySelector('#rForm'); F.innerHTML = `<div class="card" style="margin-top:4px"><p class="small muted">Cubre TODA la jornada de un docente ausente ese día.</p>
      <div class="grid g2"><div><label>Docente ausente</label><select id="rAus">${BASE.docentes.map(x => `<option value="${x.id}">${h(x.nombre)}</option>`).join('')}</select></div><div><label>Lo reemplaza</label><select id="rRe">${BASE.docentes.map(x => `<option value="${x.id}">${h(x.nombre)}</option>`).join('')}</select></div></div>
      <label>Motivo</label><input id="rMot" placeholder="Ej.: licencia médica"><div class="fila" style="margin-top:8px"><button class="btn" id="rSave">💾 Guardar</button><button class="btn sec" id="rX">Cancelar</button></div></div>`;
      F.querySelector('#rX').onclick = () => F.innerHTML = '';
      F.querySelector('#rSave').onclick = async () => { try { const r = await api('horario/reemplazo', { fecha: B.querySelector('#rFecha').value || hoyISO, ausente_id: +F.querySelector('#rAus').value, docente_id: +F.querySelector('#rRe').value, motivo: F.querySelector('#rMot').value }); toast(`✅ ${r.clases || 0} clase(s) cubiertas`); F.innerHTML = ''; cargar(); } catch (e) { toast(e.message); } }; };
    cargar();
  }

  // ================= bloques (periodos) =================
  async function vistaBloques() {
    const B = body(); let d; try { d = await api('horario/base'); BASE = d; } catch (e) { return; }
    B.innerHTML = `<p class="muted">Los bloques horarios (horas de clase y recreos) que usa todo el colegio.</p>
      <div class="grid">${d.periodos.map(p => `<div class="card fila entre"><div><b>${p.recreo ? '☕ ' : ''}${h(p.nombre)}</b><br><small class="muted">${h(p.inicio)} – ${h(p.fin)}</small></div><button class="btn sec sm" data-del="${p.id}">🗑️</button></div>`).join('') || '<div class="card vacio">Sin bloques.</div>'}</div>
      <div class="card" style="margin-top:10px"><b>➕ Agregar bloque</b><div class="grid g2"><div><label>Nombre</label><input id="bNom" placeholder="1ª hora"></div><div><label><input type="checkbox" id="bRec"> Es recreo</label></div></div>
      <div class="grid g2"><div><label>Inicio</label><input id="bIni" placeholder="08:00"></div><div><label>Fin</label><input id="bFin" placeholder="08:45"></div></div>
      <button class="btn" id="bSave" style="margin-top:8px">Agregar</button></div>`;
    B.querySelectorAll('[data-del]').forEach(b => b.onclick = async () => { if (!confirm('¿Borrar el bloque? (se quitan sus clases)')) return; try { await api('horario/periodo', { borrar: 1, id: +b.dataset.del }); vistaBloques(); } catch (e) { toast(e.message); } });
    B.querySelector('#bSave').onclick = async () => { try { await api('horario/periodo', { nombre: B.querySelector('#bNom').value, inicio: B.querySelector('#bIni').value, fin: B.querySelector('#bFin').value, recreo: B.querySelector('#bRec').checked ? 1 : 0 }); toast('✅ Bloque agregado'); vistaBloques(); } catch (e) { toast(e.message); } };
  }

  // ================= primera vez: crear bloques de un toque =================
  function setupInicial() {
    cont.innerHTML = `<h2>🗓️ Horarios</h2><div class="card"><p>Primero definamos los <b>bloques horarios</b> de tu colegio (puedes editarlos luego).</p>
      <div class="grid g2"><div><label>Entrada</label><input id="suIni" value="08:00"></div><div><label>Minutos por hora</label><input id="suDur" value="45" type="number"></div></div>
      <div class="grid g2"><div><label>¿Cuántas horas al día?</label><input id="suCant" value="6" type="number"></div><div><label>Recreo después de la hora…</label><input id="suRec" value="2" type="number"></div></div>
      <button class="btn" id="suGo" style="margin-top:10px">⚡ Crear horario base</button></div>`;
    cont.querySelector('#suGo').onclick = async () => { try { await api('horario/periodos-rapido', { inicio: cont.querySelector('#suIni').value, duracion: +cont.querySelector('#suDur').value, cantidad: +cont.querySelector('#suCant').value, recreoTras: +cont.querySelector('#suRec').value }); BASE = await api('horario/base'); toast('✅ ¡Listo! Ahora llena el cuadro.'); tab = 'cuadro'; pintar(); } catch (e) { toast(e.message); } };
  }

  window.HORARIOS = { montar };
})();
