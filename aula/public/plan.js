// 🗂️ Planificador en cadena (frontend): programación anual → unidades → sesiones, con historial por semanas.
// Lo que todavía no se puede crear se ve bloqueado (🔒) con lo que falta. El servidor aplica la misma regla.
// window.PLAN.montar(contenedor, { api, esc, toast, volver, abrir(id, titulo, texto), imprimir, word, avisoIA })
(function () {
  const GRADOS = { inicial: ['3 años', '4 años', '5 años'], primaria: ['1.°', '2.°', '3.°', '4.°', '5.°', '6.°'], secundaria: ['1.°', '2.°', '3.°', '4.°', '5.°'] };
  const AREAS = {
    inicial: ['Comunicación', 'Matemática', 'Personal Social', 'Ciencia y Tecnología', 'Psicomotriz'],
    primaria: ['Comunicación', 'Matemática', 'Personal Social', 'Ciencia y Tecnología', 'Arte y Cultura', 'Educación Física', 'Educación Religiosa', 'Inglés', 'Castellano como segunda lengua'],
    secundaria: ['Comunicación', 'Matemática', 'Ciencias Sociales', 'Ciencia y Tecnología', 'DPCC', 'Inglés', 'Arte y Cultura', 'Educación Física', 'Educación Religiosa', 'Educación para el Trabajo']
  };
  let M, C, DOCS = [], CAL = {}, VISTA = 'semanas';
  const FILTRO = { anio: '', grado: '', seccion: null, area: '' };
  const $ = s => M.querySelector(s);
  const op = (xs, sel) => xs.map(x => `<option${x === sel ? ' selected' : ''}>${x}</option>`).join('');
  const porId = id => DOCS.find(d => d.id === +id);
  const periodoPref = () => { try { return localStorage.getItem('pt_periodo') === 'trimestre' ? 'trimestre' : 'bimestre'; } catch (e) { return 'bimestre'; } };

  // ---------- calendario y semanas ----------
  const DIA = 86400000, MES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'set', 'oct', 'nov', 'dic'];
  const fecha = s => Date.parse(s + 'T00:00:00Z');
  const corta = t => { const d = new Date(t); return d.getUTCDate() + ' ' + MES[d.getUTCMonth()]; };
  function semanas(anio) {
    const f = CAL[anio] || CAL[2027], out = [];
    for (const [ini, fin] of [[f[0], f[1]], [f[2], f[3]]]) {
      let t = fecha(ini); t -= ((new Date(t).getUTCDay() + 6) % 7) * DIA; // lunes de esa semana
      for (; t <= fecha(fin) && out.length < 45; t += 7 * DIA) out.push({ n: out.length + 1, ini: t, fin: t + 4 * DIA });
    }
    return out;
  }
  // Feriados nacionales del Perú que pueden caer en días de clase.
  const FERIADOS = { 2026: ['04-02', '04-03', '05-01', '06-29', '07-23', '07-28', '07-29', '08-06', '10-08', '12-08', '12-09'], 2027: ['03-25', '03-26', '06-07', '06-29', '07-23', '07-28', '07-29', '08-06', '08-30', '10-08', '11-01', '12-08', '12-09'] };
  const DIAS = ['lun', 'mar', 'mié', 'jue', 'vie'];
  const feriadosDe = (anio, w) => DIAS.map((d, i) => { const t = w.ini + i * DIA; return (FERIADOS[anio] || []).includes(new Date(t).toISOString().slice(5, 10)) ? d + ' ' + new Date(t).getUTCDate() : ''; }).filter(Boolean);
  const semanaDeHoy = anio => { const h = Date.now(), s = semanas(anio); const x = s.find(w => h < w.fin + 2 * DIA); return x ? x.n : s.length; };
  // Si la programación anual tiene sus periodos con fechas, mandan; si no, se reparte en partes iguales.
  const periodoDe = (w, total, propios) => {
    const p = periodoPref(), k = p === 'bimestre' ? 4 : 3;
    const x = propios && propios.periodo === p && propios.periodos.find(q => w.ini <= fecha(q.fin) && w.fin >= fecha(q.ini));
    return x ? x.nombre : `${['I', 'II', 'III', 'IV'][Math.min(k - 1, Math.floor((w.n - 1) / Math.ceil(total / k)))]} ${p}`;
  };

  // Cada sesión de cada unidad ocupa un lugar en una semana, esté preparada o no.
  const hijo = (p, n) => DOCS.filter(d => d.padre === p.id && d.num === n).pop();
  function lugares(anual) {
    const total = semanas(anual.anio).length, out = []; let libre = 1;
    for (let i = 0; i < (anual.items || []).length; i++) {
      const u = hijo(anual, i + 1); if (!u) continue;
      const por = u.porSemana || 2, inicio = u.inicio || libre;
      (u.items || []).forEach((tema, j) => {
        const semana = Math.min(total, (u.sem && u.sem[j + 1]) || inicio + Math.floor(j / por)), doc = hijo(u, j + 1);
        out.push({ anual, unidad: u, nUnidad: i + 1, num: j + 1, tema, semana, doc, ok: !!(doc && doc.planificada) });
      });
      libre = Math.min(total, inicio + Math.ceil((u.items || []).length / por));
    }
    return out;
  }
  const anuales = () => DOCS.filter(d => d.tipo === 'anual');
  const libreDe = anual => { const l = lugares(anual); return l.length ? Math.min(semanas(anual.anio).length, Math.max(...l.map(x => x.semana)) + 1) : 1; };

  // ---------- armazón ----------
  async function montar(cont, ctx) { M = cont; C = ctx; await inicio(); }
  function marco(cuerpo, atras) {
    M.innerHTML = `<div class="ch-wrap"><div class="fila" style="gap:8px;align-items:center"><button class="btn sec sm" data-atras>← Volver</button><h2 style="margin:0">🗂️ Planificador de clases</h2></div>${cuerpo}<div id="chOut"></div></div>`;
    M.onclick = M.onchange = null;
    $('[data-atras]').onclick = atras || inicio;
    window.scrollTo(0, 0);
  }
  async function cargar() {
    try { const r = await C.api('herr/cadena'); DOCS = r.docs; CAL = r.calendario; } catch (e) { C.toast('⚠️ ' + e.message); }
  }
  async function inicio() { await cargar(); pintar(); }

  const fila = (ic, texto, botones) => `<div class="fila entre" style="gap:8px;flex-wrap:wrap;padding:8px 0;border-top:1px solid #e2e8f0"><span style="flex:1;min-width:180px">${ic} ${texto}</span><span class="fila" style="gap:6px;flex-wrap:wrap">${botones}</span></div>`;
  const boton = (texto, attr, prim) => `<button class="btn ${prim ? '' : 'sec '}sm" ${attr}>${texto}</button>`;

  function proxima() {
    const todos = anuales().flatMap(a => lugares(a).map(l => ({ ...l, hoy: semanaDeHoy(a.anio) }))).filter(l => !(l.doc && l.doc.realizada)).sort((a, b) => a.anual.anio - b.anual.anio || a.semana - b.semana);
    const p = todos.find(l => l.semana >= l.hoy) || todos[0];
    if (!p) return '';
    const w = semanas(p.anual.anio)[p.semana - 1];
    return `<div class="card" style="margin-top:12px;border:2px solid #0ea5e9"><small class="muted">⏭️ Tu próxima clase · semana ${p.semana} (${corta(w.ini)} – ${corta(w.fin)}) · ${C.esc(p.anual.area)} ${C.esc(p.anual.grado)} ${C.esc(p.anual.seccion || '')}</small>
      <div class="fila entre" style="gap:8px;flex-wrap:wrap;margin-top:4px"><b style="flex:1;min-width:180px">${C.esc(p.tema)}</b>${p.ok ? boton('Abrir', `data-ver="${p.doc.id}"`, true) : boton('Preparar', `data-crear="sesion" data-padre="${p.unidad.id}" data-num="${p.num}"`, true)}</div></div>`;
  }

  function pintar() {
    const tab = (k, t) => `<button class="btn ${VISTA === k ? '' : 'sec'} sm" data-vista="${k}">${t}</button>`;
    marco(`${proxima()}<div class="fila" style="gap:8px;margin-top:12px">${tab('semanas', '📅 Mis semanas')}${tab('anio', '🗂️ Mi año')}${tab('biblio', '📚 Biblioteca')}</div>${VISTA === 'biblio' ? '<div id="plBib" class="card" style="margin-top:12px">Cargando…</div>' : VISTA === 'semanas' && anuales().length ? vistaSemanas() : vistaAnio()}`, C.volver);
    M.onclick = clic;
    M.onchange = cambio;
    if (VISTA === 'biblio') vistaBiblio();
    if ($('#plPapelera')) vistaPapelera();
  }

  async function vistaPapelera() {
    const caja = $('#plPapelera'); let l = [];
    try { l = (await C.api('herr/papelera')).eliminados; } catch (e) {}
    if (!l.length || !caja.isConnected) return;
    const dentro = x => [x.unidades && x.unidades + ' unidad(es)', x.sesiones && x.sesiones + ' sesión(es)'].filter(Boolean).join(' y ');
    caja.innerHTML = `<details class="card" style="margin-top:12px"><summary style="cursor:pointer">♻️ Eliminados (${l.length})</summary>${l.map(x => fila('🗑️', `${C.esc(x.titulo)}<br><small class="muted">${dentro(x) ? 'Con ' + dentro(x) + '. ' : ''}Quedan ${x.dias} días.</small>`, boton('Recuperar', `data-recuperar="${x.id}"`))).join('')}</details>`;
  }

  // ---------- Mis semanas ----------
  function vistaSemanas() {
    const todas = anuales(), vals = k => [...new Set(todas.map(a => String(a[k] || '')))];
    const filtro = (k, nombre) => `<div><label>${nombre}</label><select data-filtro="${k}"><option value="*">Todos</option>${vals(k).map(v => `<option value="${C.esc(v)}"${String(FILTRO[k] ?? '*') === v ? ' selected' : ''}>${C.esc(v || '(sin sección)')}</option>`).join('')}</select></div>`;
    const pasa = a => ['anio', 'grado', 'seccion', 'area'].every(k => FILTRO[k] === null || FILTRO[k] === '' || FILTRO[k] === String(a[k] || ''));
    const sel = todas.filter(pasa);
    const anio = +(FILTRO.anio || (sel[0] || todas[0]).anio), ws = semanas(anio), hoy = semanaDeHoy(anio);
    const ls = sel.filter(a => a.anio === anio).flatMap(lugares), f = CAL[anio] || CAL[2027];
    const sinCrear = sel.filter(a => a.anio === anio).reduce((n, a) => n + (a.items || []).filter((x, i) => !hijo(a, i + 1)).length, 0);
    const propios = sel.find(a => a.anio === anio && a.periodos), grupos = new Map();
    for (const w of ws) { const k = periodoDe(w, ws.length, propios); grupos.set(k, [...(grupos.get(k) || []), w]); }
    const semana = w => {
      const s = ls.filter(l => l.semana === w.n), ok = s.filter(l => l.ok).length, fer = feriadosDe(anio, w);
      const nombre = `Semana ${w.n} <small class="muted">${corta(w.ini)} – ${corta(w.fin)}</small>${w.n === hoy ? ' <b style="color:#0ea5e9">· Esta semana</b>' : ''}${fer.length ? ` <small>🎌 Feriado: ${fer.join(', ')}</small>` : ''}`;
      const marco_ = w.n === hoy ? 'border:2px solid #0ea5e9;' : '';
      if (!s.length) return `<div class="muted" style="padding:6px 12px;${marco_}border-radius:10px">${nombre} · sin sesiones</div>`;
      return `<details class="card" style="margin-top:6px;${marco_}"${w.n === hoy ? ' open' : ''} data-semana="${w.n}"><summary style="cursor:pointer">${ok === s.length ? '✅' : '⬜'} <b>${nombre}</b> · ${ok} de ${s.length}</summary>
        ${ok < s.length ? `<div style="margin:8px 0">${boton('✨ Preparar mi semana', `data-preparar="${w.n}"`, true)}</div>` : ''}${s.map(l => sesionSemana(l, ws)).join('')}</details>`;
    };
    const cuerpo = [...grupos].map(([nombre, g]) => `<details data-bloque="${nombre}" style="margin-top:12px"${g.some(w => w.n === hoy) ? ' open' : ''}><summary style="cursor:pointer;font-weight:700;font-size:1.05rem">${nombre} <small class="muted">${corta(g[0].ini)} – ${corta(g[g.length - 1].fin)}</small></summary>${g.map(semana).join('')}</details>`).join('');
    return `<div class="card" style="margin-top:12px"><div class="grid g4">${filtro('anio', 'Año')}${filtro('grado', 'Grado')}${filtro('seccion', 'Sección')}${filtro('area', 'Área')}</div>
      <div class="fila" style="gap:8px;flex-wrap:wrap;margin-top:8px"><label style="margin:0">Ver por</label><select data-periodo style="width:auto">${['bimestre', 'trimestre'].map(p => `<option value="${p}"${periodoPref() === p ? ' selected' : ''}>${p}s</option>`).join('')}</select>${boton('✏️ Fechas del año', `data-fechas="${anio}"`)}</div>
      <small class="muted">${anio}: ${corta(fecha(f[0]))} – ${corta(fecha(f[1]))} y ${corta(fecha(f[2]))} – ${corta(fecha(f[3]))}. Bimestres y trimestres repartidos de forma referencial.</small></div>
      ${sinCrear ? `<p class="small muted">🔒 Unidades por crear en «Mi año»: ${sinCrear}. Sus sesiones aún no aparecen aquí.</p>` : ''}${cuerpo}`;
  }

  function sesionSemana(l, ws) {
    const d = l.doc, cuando = x => x ? ` <small class="muted">${corta(Date.parse(x))}</small>` : '';
    const marca = (k, t) => `<label class="chk" style="margin:0"><input type="checkbox" data-marca="${k}" data-id="${d.id}"${d[k] ? ' checked' : ''}> ${t}${cuando(d[k])}</label>`;
    const mover = d && d.realizada ? '' : `<select data-mover="${l.unidad.id}" data-num="${l.num}" style="width:auto">${ws.map(w => `<option value="${w.n}"${w.n === l.semana ? ' selected' : ''}>Semana ${w.n}</option>`).join('')}</select>`;
    return `<div style="border-top:1px solid #e2e8f0;padding:8px 0"><b>${C.esc(l.tema)}</b><br><small class="muted">Unidad ${l.nUnidad} · sesión ${l.num} · ${C.esc(l.anual.area)} ${C.esc(l.anual.grado)} ${C.esc(l.anual.seccion || '')}</small>
      <div class="fila" style="gap:12px;flex-wrap:wrap;margin:6px 0">${d && d.revision ? '<b>⚠️ Requiere revisión</b>' : ''}${l.ok ? `<span>✅ Planificada${cuando(d.planificada)}</span>` : `<span class="muted">${d ? '⚠️ Salió cortada: revísala o vuelve a generarla' : '⬜ Sin planificar'}</span>`}${d ? marca('revisada', 'Revisada') + marca('realizada', 'Clase realizada') : ''}</div>
      <div class="fila" style="gap:6px;flex-wrap:wrap">${d ? boton('Abrir', `data-ver="${d.id}"`) + boton('✏️ Editar', `data-editar="${d.id}"`) + boton('🖨️ Imprimir', `data-imprimir="${d.id}"`) + boton('📄 Word', `data-word="${d.id}"`) + boton('🗑️ Eliminar', `data-borrar="${d.id}"`) : boton('Preparar', `data-crear="sesion" data-padre="${l.unidad.id}" data-num="${l.num}"`, true)}${mover ? `<span class="small muted">Mover a</span>${mover}` : ''}</div></div>`;
  }

  // ---------- Mi año (árbol) ----------
  function vistaAnio() {
    const as = anuales(), sueltas = DOCS.filter(d => d.suelta);
    const abrir = d => boton('Abrir', `data-ver="${d.id}"`) + boton('🗑️ Eliminar', `data-borrar="${d.id}"`);
    const sesiones = u => !(u.items || []).length
      ? fila('✏️', 'Falta la lista de sesiones de esta unidad.', boton('Escribirla', `data-lista="${u.id}"`, true))
      : u.items.map((t, i) => { const s = hijo(u, i + 1); return fila(s && s.planificada ? '✅' : s ? '⚠️' : '⬜', `Sesión ${i + 1}: ${C.esc(t)}`, s ? abrir(s) : boton('Preparar', `data-crear="sesion" data-padre="${u.id}" data-num="${i + 1}"`, true)); }).join('');
    const unidades = a => (a.items || []).map((t, i) => {
      const u = hijo(a, i + 1);
      if (!u) return fila('⬜', `<b>Unidad ${i + 1}:</b> ${C.esc(t)}<br><small class="muted">🔒 Sus sesiones se abren al crear la unidad.</small>`, boton('Crear unidad', `data-crear="unidad" data-padre="${a.id}" data-num="${i + 1}"`, true));
      const total = (u.items || []).length, ok = (u.items || []).filter((x, j) => (hijo(u, j + 1) || {}).planificada).length;
      return `<details style="border-top:1px solid #e2e8f0;padding:8px 0"><summary style="cursor:pointer">${total && ok === total ? '✅' : '⏳'} <b>Unidad ${i + 1}:</b> ${C.esc(t)} <small class="muted">${total && ok === total ? '' : 'En curso · '}${ok} de ${total} sesiones</small></summary><div style="padding-left:12px"><div class="fila" style="gap:6px;margin:6px 0">${abrir(u)}${boton('✏️ Editar sesiones', `data-lista="${u.id}"`)}</div>${sesiones(u)}</div></details>`;
    }).join('');
    return `<div class="card" style="margin-top:12px"><p style="margin:0 0 8px">Se planifica en orden: <b>1. año → 2. unidad → 3. sesión</b>. Los datos se heredan, no se vuelven a escribir.</p>
      <div class="fila" style="gap:8px;flex-wrap:wrap">${boton('➕ Programación anual', 'data-anual', true)}${boton('📋 Pegar mi programación', 'data-propia')}</div></div>
      ${as.length ? as.map(a => `<div class="card" style="margin-top:12px"><div class="fila entre" style="gap:8px;flex-wrap:wrap"><b>🗓️ ${C.esc(a.titulo)}${a.seccion ? ' · sección ' + C.esc(a.seccion) : ''}</b><span class="fila" style="gap:6px">${abrir(a)}${boton('✏️ Editar unidades', `data-lista="${a.id}"`)}</span></div>${(a.items || []).length ? unidades(a) : fila('✏️', 'Falta la lista de unidades.', boton('Escribirla', `data-lista="${a.id}"`, true))}</div>`).join('')
        : '<div class="card vacio" style="margin-top:12px">🔒 Unidades y sesiones se abren cuando tengas tu programación anual.</div>'}
      <div class="card" style="margin-top:12px;border:1px dashed #f59e0b"><b>⚡ Clase suelta</b> <small class="muted">— solo para urgencias o reemplazos; queda fuera de tu programación.</small><div style="margin-top:8px">${boton('Preparar clase suelta', 'data-suelta')}</div>${sueltas.map(s => fila('⚡', C.esc(s.titulo), abrir(s))).join('')}</div><div id="plPapelera"></div>`;
  }

  // ---------- eventos ----------
  async function texto(id) {
    const w = await C.api('centro/trabajo?id=' + id); let t = w.datos;
    try { const d = JSON.parse(t); if (d && d._pt) t = d.md; } catch (e) {}
    return { id: w.id, titulo: w.titulo, texto: t };
  }
  async function clic(e) {
    const b = e.target.closest('button'); if (!b || b.hasAttribute('data-atras') || b.closest('#chOut')) return;
    const d = b.dataset;
    if (d.vista) { VISTA = d.vista; return pintar(); }
    if (d.bibver) return verBib(+d.bibver);
    if (d.quitar) { if (!confirm('¿Quitar este material de la biblioteca? Las copias que otros docentes ya hicieron se quedan con ellos.')) return; try { await C.api('bib/quitar', { bib: +d.quitar }); C.toast('🗑️ Quitado de la biblioteca'); } catch (er) { C.toast('⚠️ ' + er.message); } return pintar(); }
    if (d.resolver) { try { await C.api('bib/resolver', { id: +d.resolver }); C.toast('✅ Marcado como resuelto'); } catch (er) { C.toast('⚠️ ' + er.message); } return pintar(); }
    if (d.voto) { try { await C.api('bib/voto', { id: +d.id, voto: d.voto }); b.parentElement.textContent = '¡Gracias! Tu opinión quedó registrada.'; } catch (er) { C.toast('⚠️ ' + er.message); } return; }
    if (b.hasAttribute('data-anual')) return formNuevo('anual');
    if (b.hasAttribute('data-suelta')) return formNuevo('suelta');
    if (b.hasAttribute('data-propia')) return formNuevo('propia');
    if (d.borrar) return borrar(+d.borrar);
    if (d.recuperar) { try { await C.api('herr/recuperar', { id: +d.recuperar }); C.toast('♻️ Recuperado'); } catch (er) { return C.toast('⚠️ ' + er.message); } return inicio(); }
    if (d.lista) return formLista(porId(d.lista));
    if (d.crear) return formHijo(d.crear, porId(d.padre), +d.num);
    if (d.fechas) return formFechas(+d.fechas);
    if (d.preparar) return formSemana(+d.preparar);
    try {
      if (d.ver) return ver(await texto(d.ver));
      if (d.editar) return formEditar(await texto(d.editar));
      if (d.imprimir) { const x = await texto(d.imprimir); return C.imprimir(x.titulo, x.texto); }
      if (d.word) { const x = await texto(d.word); return C.word(x.titulo, x.texto); }
    } catch (er) { C.toast('⚠️ ' + er.message); }
  }
  async function cambio(e) {
    const t = e.target, d = t.dataset;
    if (d.filtro) { FILTRO[d.filtro] = t.value === '*' ? (d.filtro === 'seccion' ? null : '') : t.value; return pintar(); }
    if (t.hasAttribute('data-periodo')) { try { localStorage.setItem('pt_periodo', t.value); } catch (er) {} return pintar(); }
    if (!d.marca && !d.mover) return;
    const abiertas = [...M.querySelectorAll('details[open]')].map(x => x.dataset.semana ? `[data-semana="${x.dataset.semana}"]` : x.dataset.bloque ? `[data-bloque="${x.dataset.bloque}"]` : ''), y = window.scrollY;
    const preguntar = d.marca === 'realizada' && t.checked && (porId(d.id) || {}).origen ? +d.id : 0;
    try {
      if (d.marca) await C.api('herr/marca', { id: +d.id, marca: d.marca, on: t.checked });
      else await C.api('herr/mover', { unidad: +d.mover, num: +d.num, semana: +t.value });
    } catch (er) { C.toast('⚠️ ' + er.message); }
    await inicio(); abiertas.forEach(n => { const x = n && M.querySelector('details' + n); if (x) x.open = true; }); window.scrollTo(0, y);
    if (preguntar) { const c = M.querySelector(`[data-marca="realizada"][data-id="${preguntar}"]`); if (c) { const p = document.createElement('div'); p.className = 'card'; p.innerHTML = '<b>¿Te funcionó este material?</b> ' + [['si', 'Sí'], ['cambios', 'Con cambios'], ['no', 'No']].map(([v, n]) => boton(n, `data-voto="${v}" data-id="${preguntar}"`)).join(' '); c.closest('.fila').after(p); } }
  }

  async function borrar(id) {
    const d = porId(id), hijos = p => DOCS.filter(x => x.padre === p).flatMap(x => [x, ...hijos(x.id)]), todo = d ? [d, ...hijos(d.id)] : [];
    const n = t => todo.filter(x => x.tipo === t).length, checks = todo.reduce((a, x) => a + ['planificada', 'revisada', 'realizada'].filter(k => x[k]).length, 0);
    const detalle = [n('anual') && '1 programación anual', `${n('unidad')} unidad(es)`, `${n('sesion')} sesión(es)`, `${checks} check(s)`].filter(Boolean).join(', ');
    const queda = d && d.tipo === 'unidad' ? '\nEl título de la unidad se queda en tu programación anual para crearla de nuevo.' : '';
    if (!confirm(`¿Eliminar «${d ? d.titulo : 'este trabajo'}»?\n\nSe eliminarán: ${detalle}.${queda}\n\nPodrás recuperarlo durante 30 días en «Mi año → Eliminados».`)) return;
    try { await C.api('herr/borrar', { id }); C.toast('🗑️ Eliminado'); } catch (e) { return C.toast('⚠️ ' + e.message); }
    await inicio();
  }

  // Abrir un documento: pantalla propia, así el docente lo ve arriba sin buscarlo.
  function ver(x) {
    marco(`<div class="fila" style="gap:8px;margin-top:12px">${boton('✏️ Editar texto', 'data-edit', true)}</div>`);
    $('[data-edit]').onclick = async () => formEditar(await texto(x.id));
    const doc = porId(x.id), barra = $('[data-edit]').parentElement;
    const lineas = l => l.map(t => `<p style="margin:6px 0;white-space:normal;overflow-wrap:anywhere">${C.esc(t)}</p>`).join('');
    if (doc && doc.sugerencias && doc.sugerencias.length) barra.insertAdjacentHTML('afterend', `<details class="card" style="margin-top:8px"><summary style="cursor:pointer">💡 Sugerencias (${doc.sugerencias.length}) · no bloquean</summary>${lineas(doc.sugerencias)}</details>`);
    if (doc && doc.revision && doc.revision.length) {
      barra.insertAdjacentHTML('afterend', `<div class="card" style="margin-top:8px;border:2px solid #f59e0b"><b>⚠️ Requiere revisión</b>${lineas(doc.revision)}<button class="btn sm" data-corregir>🔧 Corregir</button> <small class="muted">o usa «Editar texto».</small></div>`);
      $('[data-corregir]').onclick = async e => {
        const b = e.target; b.disabled = true; b.textContent = '⏳ Corrigiendo…';
        try { const r = await C.api('herr/corregir', { id: x.id }); await cargar(); ver(r); C.toast(r.revision.length ? '⚠️ Aún falta revisar algo.' : '✅ Corregido'); }
        catch (er) { b.disabled = false; b.textContent = '🔧 Corregir'; C.toast('⚠️ ' + er.message); }
      };
    }
    const agregar = (t, fn) => { const b = document.createElement('button'); b.className = 'btn sec sm'; b.textContent = t; b.onclick = fn; barra.appendChild(b); };
    agregar('🗑️ Eliminar', () => borrar(x.id));
    if (doc && doc.tipo !== 'anual') agregar('🤝 Compartir en la biblioteca', () => formCompartir(x));
    if (doc && doc.origen) agregar('🚩 Reportar un error', () => formReporte(doc.origen.bib, x.texto, () => ver(x)));
    C.abrir(x.id, x.titulo, x.texto);
    window.scrollTo(0, 0);
  }

  // Ayuda corta, siempre visible, debajo de cada campo (en el celular no hay «pasar el mouse»).
  const AYUDA = { nivel: 'Nivel en el que enseñas.', grado: 'Grado o edad de tu aula.', area: 'El curso que vas a planificar.', anio: 'Año escolar.', seccion: 'Déjalo vacío si hay una sola.', horas: 'Horas de esta área por semana.', periodo: 'Como organiza el año tu colegio.', porPeriodo: 'Cuántas unidades harás en cada periodo.',
    tema: 'El tema o problema que quieres trabajar.', duracion: 'Cuánto dura: semanas la unidad, minutos la sesión.', inicio: 'Semana del año en que empieza la unidad.', porSemana: 'Clases de esta área cada semana.', texto: 'Opcional: se guarda como tu programación.', items: 'Una por línea, en orden.', materiales: 'Lo que de verdad tienes en el aula.' };
  function ponerAyudas() {
    M.querySelectorAll('#plForm input, #plForm select, #plForm textarea').forEach(c => {
      const t = AYUDA[c.name]; if (t) c.insertAdjacentHTML('afterend', `<small class="muted" style="display:block;margin:2px 0 6px">${t}</small>`);
    });
  }

  function pantalla(titulo, campos, textoBoton, alEnviar) {
    marco(`<div class="card" style="margin-top:12px"><h3 style="margin-top:0">${titulo}</h3><form id="plForm">${campos}<div class="fila" style="margin-top:12px"><button class="btn">${textoBoton}</button></div></form></div>`);
    enlazarSugerencias();
    ponerAyudas();
    $('#plForm').onsubmit = async e => {
      e.preventDefault(); const btn = e.target.querySelector('button:not([type=button])'), datos = Object.fromEntries(new FormData(e.target)), antes = btn.textContent;
      btn.disabled = true; btn.textContent = '⏳ Un momento…';
      try { await alEnviar(datos); } catch (er) { C.avisoIA(er.message, $('#chOut')); }
      finally { btn.disabled = false; btn.textContent = antes; }
    };
  }

  async function generar(datos) {
    const prog = window.progresoIA && window.progresoIA($('#chOut'), { estimado: 40 });
    let r; try { r = await C.api('herr/plan', datos); } finally { prog && prog.fin(!!(r && r.texto)); }
    if (!r.texto) return C.toast(r.aviso || 'No se pudo generar. Intenta de nuevo.');
    await cargar();
    ver(r);
    if (r.aviso2) C.toast('⚠️ ' + r.aviso2);
    if (r.incompleto) C.toast('⚠️ El documento pudo salir cortado y no cuenta como planificado. Revísalo o vuelve a generarlo.');
    else if (datos.tipo !== 'sesion' && !(r.items || []).length) C.toast('✏️ Escribe la lista de ' + (datos.tipo === 'anual' ? 'unidades' : 'sesiones') + ' para seguir.');
  }

  const selectores = () => `<div class="grid g2"><div><label>Nivel</label><select name="nivel">${op(['inicial', 'primaria', 'secundaria'], 'primaria')}</select></div><div><label>Grado o edad</label><select name="grado"></select></div></div>
    <div class="grid g2"><div><label>Área / curso</label><select name="area"></select></div><div><label>Año escolar</label><select name="anio">${op(['2027', '2026'], '2027')}</select></div></div>
    <label>Sección (opcional)</label><input name="seccion" maxlength="10" placeholder="Ej: A">`;
  function enlazar() {
    const n = $('[name=nivel]'), ops = () => { $('[name=grado]').innerHTML = op(GRADOS[n.value]); $('[name=area]').innerHTML = op(AREAS[n.value]); };
    n.onchange = ops; ops();
    // Lo habitual del docente ya viene puesto (de su última programación); puede cambiarlo.
    const u = anuales().pop() || DOCS.filter(d => d.suelta).pop(); if (!u) return;
    const poner = (k, v) => { const c = $(`#plForm [name=${k}]`); if (c && v && (c.tagName !== 'SELECT' || [...c.options].some(o => o.value === String(v)))) c.value = v; };
    poner('nivel', u.nivel); ops(); poner('grado', u.grado); poner('area', u.area); poner('anio', u.anio); poner('seccion', u.seccion);
  }
  // Lo último que usó en un documento del mismo tipo, priorizando los hermanos.
  const ultimo = (tipo, padre, campo) => { const l = DOCS.filter(d => d.tipo === tipo && d[campo]); return (l.filter(d => d.padre === padre).pop() || l.pop() || {})[campo]; };
  // Consideraciones: campo libre + sugerencias que se ponen y se quitan sin tocar lo escrito.
  const SUGERENCIAS = ['Les cuesta leer', 'Les cuesta escribir', 'Les cuesta expresarse', 'Pocos materiales', 'Sin internet', 'Aula multigrado'];
  const consideraciones = val => `<label>Consideraciones (opcional)</label><textarea name="extra" rows="3" maxlength="500">${C.esc(val || '')}</textarea>
    <p class="small muted" style="margin:4px 0">¿Qué les cuesta a tus alumnos? ¿Qué materiales tienes? ¿Algo especial del grupo? No escribas nombres.</p>
    <div class="fila" style="gap:6px;flex-wrap:wrap">${SUGERENCIAS.map(x => `<button type="button" class="btn sec sm" data-sug="${x}">${x}</button>`).join('')}</div>`;
  const partes = v => v.split(';').map(x => x.trim()).filter(Boolean);
  function enlazarSugerencias() {
    const campo = $('#plForm [name=extra]'); if (!campo) return;
    const marcar = () => M.querySelectorAll('[data-sug]').forEach(b => { const si = partes(campo.value).includes(b.dataset.sug); b.classList.toggle('sec', !si); b.setAttribute('aria-pressed', si); });
    M.querySelectorAll('[data-sug]').forEach(b => b.onclick = () => {
      const frase = b.dataset.sug, hay = partes(campo.value);
      if (hay.includes(frase)) campo.value = hay.filter(x => x !== frase).join('; ');
      else { const nuevo = [campo.value.trim().replace(/;$/, ''), frase].filter(Boolean).join('; '); if (nuevo.length > campo.maxLength) return C.toast('Ya no entra más texto.'); campo.value = nuevo; }
      marcar();
    });
    campo.addEventListener('input', marcar); marcar();
  }
  const duracion = (ej, val) => `<label>Duración</label><input name="duracion" maxlength="40" placeholder="${ej}" value="${val || ''}">`;

  function formNuevo(cual) {
    if (cual === 'anual') pantalla('🗓️ Programación anual', selectores() + '<label>Horas semanales del área</label><input type="number" name="horas" min="1" max="20" required placeholder="Ej: 4"><small class="muted" id="plHoras"></small><label>Periodos</label><select name="periodo"><option value="bimestre">Bimestres</option><option value="trimestre">Trimestres</option></select><label>Unidades por periodo</label><select name="porPeriodo"><option>1</option><option selected>2</option><option>3</option><option>4</option></select><div id="plPeriodos"></div><p class="small muted">La semana de evaluación cierra cada periodo. La evaluación formativa es durante todo el proceso.</p><label>Contexto de tu aula o comunidad (opcional)</label><textarea name="tema" rows="3" maxlength="300" placeholder="Ej: zona agrícola, problemas de agua en la comunidad"></textarea>' + consideraciones(), '✨ Armar con Libretín', d => generar({ ...d, tipo: 'anual' }));
    else if (cual === 'suelta') pantalla('⚡ Clase suelta (fuera de la programación)', selectores() + '<label>Tema de la clase</label><input name="tema" required maxlength="300">' + duracion('Ej: 90 minutos') + consideraciones(), '✨ Armar con Libretín', d => buscarAntes({ ...d, tipo: 'sesion', suelta: 1 }));
    else pantalla('📋 Pegar mi programación', selectores() + '<label>Texto de tu programación (cópialo de Word y pégalo)</label><textarea name="texto" rows="8"></textarea><label>Tus unidades, una por línea (si lo dejas vacío, intento detectarlas del texto)</label><textarea name="items" rows="5"></textarea>', 'Revisar unidades', async d => confirmarUnidades(d));
    enlazar();
    if (cual === 'anual') enlazarPeriodos();
  }

  // Fechas de cada periodo (editables) y total de horas del año.
  function enlazarPeriodos() {
    const campo = n => $(`[name=${n}]`), iso = t => new Date(t).toISOString().slice(0, 10);
    const total = () => {
      const ws = semanas(+campo('anio').value), k = campo('periodo').value === 'bimestre' ? 4 : 3; let n = 0;
      for (let i = 1; i <= k; i++) n += ws.filter(w => w.fin >= fecha(campo(`p${i}i`).value) && w.ini <= fecha(campo(`p${i}f`).value)).length;
      const h = +campo('horas').value; $('#plHoras').textContent = h ? `${h} h × ${n} semanas = ${h * n} horas al año` : `${n} semanas lectivas`;
    };
    const poner = () => {
      const ws = semanas(+campo('anio').value), tipo = campo('periodo').value, k = tipo === 'bimestre' ? 4 : 3, n = Math.ceil(ws.length / k);
      $('#plPeriodos').innerHTML = Array.from({ length: k }, (_, i) => { const g = ws.slice(i * n, (i + 1) * n); return `<div class="grid g2"><div><label>${['I', 'II', 'III', 'IV'][i]} ${tipo}: inicio</label><input type="date" name="p${i + 1}i" value="${iso(g[0].ini)}" required></div><div><label>fin</label><input type="date" name="p${i + 1}f" value="${iso(g[g.length - 1].fin)}" required></div></div><label>${['I', 'II', 'III', 'IV'][i]} ${tipo}: semana de evaluación</label><input type="date" name="e${i + 1}" value="${iso(g[g.length - 1].ini)}" required>`; }).join('');
      total();
    };
    campo('periodo').onchange = () => { campo('porPeriodo').value = campo('periodo').value === 'bimestre' ? '2' : '3'; poner(); }; campo('anio').onchange = poner; $('#plForm').oninput = e => {
      const fin = /^p(\d)f$/.exec(e.target.name || '');
      if (fin && e.target.value) { const d = fecha(e.target.value); campo('e' + fin[1]).value = iso(d - ((new Date(d).getUTCDay() + 6) % 7) * DIA); } // la evaluación sigue al fin del periodo
      if (e.target.name === 'horas' || e.target.type === 'date') total(); }; poner();
  }

  // Nada se guarda sin que el docente vea y confirme las unidades detectadas.
  function confirmarUnidades(datos) {
    const detectadas = (datos.items || '').trim() ? datos.items.split('\n') : [...String(datos.texto || '').matchAll(/^[ \t]*unidad(?:[ \t]+didáctica)?[ \t]*(?:n[.°º]*[ \t]*)?(?:\d{1,2}|[IVX]{1,4})[ \t]*[.:)\-–—|][ \t]*(.+)$/gim)].map(m => m[1]);
    const limpias = [...new Set(detectadas.map(x => x.trim()).filter(Boolean))];
    pantalla(limpias.length ? `Detecté ${limpias.length} unidades. ¿Son correctas?` : 'No detecté unidades. Escríbelas, una por línea.', `<textarea name="items" rows="10" required>${C.esc(limpias.join('\n'))}</textarea>`, '💾 Confirmar y guardar', async d => { await C.api('herr/propia', { ...datos, items: d.items }); C.toast('✅ Guardada. Ya puedes crear tus unidades.'); VISTA = 'anio'; await inicio(); });
  }

  function formHijo(tipo, padre, num) {
    const que = tipo === 'unidad' ? 'Unidad' : 'Sesión', anual = tipo === 'unidad' ? padre : porId(padre.padre);
    const del = tipo === 'unidad' ? (padre.unidades || [])[num - 1] : null, desde = del ? del.inicio : libreDe(anual);
    const cuando = tipo === 'unidad' ? `<div class="grid g2"><div><label>Empieza en la semana</label><select name="inicio">${semanas(anual.anio).map(w => `<option value="${w.n}"${w.n === desde ? ' selected' : ''}>${w.n} (${corta(w.ini)})</option>`).join('')}</select></div><div><label>Sesiones por semana</label><select name="porSemana">${op(['1', '2', '3', '4', '5'], String(ultimo('unidad', padre.id, 'porSemana') || 2))}</select></div></div>` : '';
    pantalla(`${que} ${num}: ${C.esc(padre.items[num - 1])}`, `<p class="small muted">Hereda de «${C.esc(padre.titulo)}»: ${C.esc(padre.nivel)} · ${C.esc(padre.grado)} · ${C.esc(padre.area)} · ${padre.anio}${padre.seccion ? ' · sección ' + C.esc(padre.seccion) : ''}. Para cambiar estos datos, edita la programación anual.</p>` + cuando + duracion(tipo === 'unidad' ? 'Ej: 4 semanas' : 'Ej: 90 minutos', C.esc(del ? del.semanas + ' semanas' : ultimo(tipo, padre.id, 'duracion') || (tipo === 'sesion' ? '90 minutos' : '4 semanas'))) + consideraciones(padre.contexto), '✨ Armar con Libretín', d => buscarAntes({ ...d, tipo, padre: padre.id, num }));
  }

  function formLista(doc) {
    const que = doc.tipo === 'anual' ? 'unidades' : 'sesiones';
    pantalla(`✏️ Lista de ${que}`, `<p class="small muted">Una por línea, en orden. Lo ya creado queda ligado a su número, así que no cambies el orden de lo que ya preparaste.</p><textarea name="items" rows="12" required>${C.esc((doc.items || []).join('\n'))}</textarea>`, '💾 Guardar lista', async d => { await C.api('herr/lista', { id: doc.id, items: d.items }); await inicio(); });
  }

  function formEditar(x) {
    pantalla(`✏️ ${C.esc(x.titulo)}`, `<p class="small muted">Los títulos empiezan con «## » y las tablas usan «|». Al guardar, queda como planificada.</p><textarea name="texto" rows="22" required style="width:100%">${C.esc(x.texto)}</textarea>`, '💾 Guardar cambios', async d => { await C.api('herr/editar', { id: x.id, texto: d.texto }); C.toast('✅ Guardado'); await cargar(); ver({ ...x, texto: d.texto }); });
  }

  function formFechas(anio) {
    const f = CAL[anio] || CAL[2027], campo = (n, t, v) => `<div><label>${t}</label><input type="date" name="${n}" value="${v}" required></div>`;
    pantalla(`✏️ Fechas del año ${anio}`, `<div class="grid g2">${campo('ini1', 'Primer bloque: inicio', f[0])}${campo('fin1', 'Primer bloque: fin', f[1])}${campo('ini2', 'Segundo bloque: inicio', f[2])}${campo('fin2', 'Segundo bloque: fin', f[3])}</div>`, '💾 Guardar fechas', async d => { await C.api('herr/calendario', { ...d, anio }); await inicio(); });
  }

  // ---------- «Preparar mi semana»: una por una, guardando cada una ----------
  function lugaresSemana(n) {
    return anuales().filter(a => ['anio', 'grado', 'seccion', 'area'].every(k => FILTRO[k] === null || FILTRO[k] === '' || FILTRO[k] === String(a[k] || ''))).flatMap(lugares).filter(l => l.semana === n);
  }
  function formSemana(n) {
    const s = lugaresSemana(n), clave = l => l.unidad.id + ':' + l.num;
    pantalla(`✨ Preparar la semana ${n}`, s.map(l => `<label class="chk"><input type="checkbox" name="s_${clave(l)}"${l.ok ? '' : ' checked'}> ${C.esc(l.tema)} <small class="muted">${l.ok ? '(ya preparada: márcala solo si quieres generarla de nuevo)' : '(pendiente)'}</small></label>`).join('') + duracion('Ej: 90 minutos', '90 minutos') + '' + consideraciones((s.find(l => l.unidad.contexto) || { unidad: {} }).unidad.contexto) + '<label class="chk"><input type="checkbox" name="biblio"> 📚 Si hay una igual en la biblioteca, usarla (no gasta IA)</label>', '✨ Generar', async d => {
      const pendientes = s.filter(l => d['s_' + clave(l)]);
      if (!pendientes.length) return C.toast('Marca al menos una sesión.');
      await preparar(pendientes, d, n);
    });
  }
  async function preparar(cola, d, n) {
    marco(`<div class="card" style="margin-top:12px"><h3 style="margin-top:0">Preparando la semana ${n}</h3><div id="plAvance"></div></div>`, () => {});
    $('[data-atras]').style.display = 'none';
    const caja = $('#plAvance'), linea = t => { const p = document.createElement('p'); p.textContent = t; caja.appendChild(p); return p; };
    let i = 0, aviso = '';
    for (; i < cola.length; i++) {
      const l = cola[i], p = linea(`⏳ ${i + 1} de ${cola.length}: ${l.tema}`);
      try {
        if (d.biblio) {
          const h = (await C.api('bib/buscar', { tipo: 'sesion', padre: l.unidad.id, num: l.num })).resultados.find(x => x.parecido === 1);
          if (h) { await C.api('bib/usar', { bib: h.id, padre: l.unidad.id, num: l.num }); p.textContent = `✅ ${l.tema} (de la biblioteca)`; continue; }
        }
        const r = await C.api('herr/plan', { tipo: 'sesion', padre: l.unidad.id, num: l.num, duracion: d.duracion, extra: d.extra || '' });
        if (!r.texto) { aviso = r.aviso || 'No se pudo generar.'; p.textContent = `⬜ ${l.tema}`; break; }
        p.textContent = r.incompleto ? `⚠️ ${l.tema}: salió cortada, no cuenta como planificada` : `✅ ${l.tema}`;
      } catch (er) {
        aviso = /429|quota|cupo|l[ií]mite|agotad|rate/i.test(er.message) ? 'Tu IA llegó a su límite por ahora. Lo que ya se preparó quedó guardado. Espera unos minutos y toca «Continuar».' : er.message;
        p.textContent = `⬜ ${l.tema}`; break;
      }
    }
    await cargar();
    if (aviso) { linea('⚠️ ' + aviso); C.avisoIA(aviso, $('#chOut')); }
    const fin = document.createElement('div'); fin.className = 'fila'; fin.style.gap = '8px';
    fin.innerHTML = (aviso ? boton('▶️ Continuar', 'data-seguir', true) : '') + boton('Ver mis semanas', 'data-semanas', !aviso);
    caja.appendChild(fin);
    $('[data-atras]').style.display = ''; $('[data-atras]').onclick = inicio;
    if (aviso) fin.querySelector('[data-seguir]').onclick = () => preparar(cola.slice(i), d, n); // solo lo que falta
    fin.querySelector('[data-semanas]').onclick = () => { VISTA = 'semanas'; inicio(); };
  }

  // ---------- 📚 Biblioteca ----------
  const ESTADO = { nuevo: '🆕 Nuevo', confiable: '✅ Confiable', observacion: '🔎 En observación' };
  const tarjeta = (x, acciones) => fila(x.tipo === 'unidad' ? '📘' : '📄', `<b>${C.esc(x.titulo)}</b><br><small class="muted">${ESTADO[x.estado]} · ${C.esc(x.area)} ${C.esc(x.grado)} ${x.anio}${x.duracion ? ' · ' + C.esc(x.duracion) : ''} · usado por ${x.usos}${x.autor ? ' · de <b>' + C.esc(x.autor) + '</b>' + (x.insignia ? ' ' + C.esc(x.insignia) : '') : ''}${x.contexto ? ' · ' + C.esc(x.contexto) : ''}</small>`, acciones);

  // «Usar y adaptar» o «Crear una nueva»: primero se busca, así no se gasta IA en lo que ya existe.
  async function buscarAntes(datos) {
    let res = [];
    try { res = (await C.api('bib/buscar', datos.suelta ? { ...datos, padre: 0 } : datos)).resultados; } catch (e) {}
    if (!res.length) return generar(datos);
    marco(`<div class="card" style="margin-top:12px"><h3 style="margin-top:0">Ya hay material parecido en la biblioteca</h3>${res.map(x => tarjeta(x, boton('Ver', `data-v="${x.id}"`) + boton('Usar y adaptar', `data-u="${x.id}"`, true))).join('')}<div style="margin-top:10px">${boton('✨ Crear una nueva con mi IA', 'data-nueva')}</div><div id="plVista"></div></div>`);
    M.onclick = async e => {
      const b = e.target.closest('button'); if (!b || b.closest('#chOut')) return;
      try {
        if (b.hasAttribute('data-nueva')) { marco('<div class="card" style="margin-top:12px">✨ Armando tu documento…</div>'); return await generar(datos); }
        if (b.dataset.v) { const w = await C.api('bib/ver?id=' + b.dataset.v); $('#plVista').innerHTML = `<pre style="white-space:pre-wrap;font:inherit;border-top:1px solid #e2e8f0;padding-top:8px">${C.esc(w.texto)}</pre>`; }
        if (b.dataset.u) { const r = await C.api('bib/usar', { ...datos, bib: +b.dataset.u }); await cargar(); ver(r); C.toast('✅ Copiado a tus documentos. Puedes adaptarlo sin cambiar el original.'); }
      } catch (er) { C.toast('⚠️ ' + er.message); C.avisoIA(er.message, $('#chOut')); }
    };
  }

  async function vistaBiblio() {
    const caja = $('#plBib'); let r;
    try { r = await C.api('bib/mio'); } catch (e) { caja.textContent = '⚠️ ' + e.message; return; }
    const sig = r.siguiente;
    caja.innerHTML = `<h3 style="margin-top:0">${r.logrados.length ? r.logrados.map(n => n.ic + ' ' + n.nombre).join(' · ') : '🌱 Aún sin insignia'}</h3>
      <p class="small muted">Aportes: ${r.medidas.aportes} · usados por otros: ${r.medidas.usados} · bien valorados: ${r.medidas.valorados}.${sig ? ` Siguiente: ${sig.ic} ${sig.nombre} (${r.medidas[sig.meta]} de ${sig.n} ${sig.texto}).` : ''}</p>
      <form id="plBus" class="fila" style="gap:8px"><input name="tema" placeholder="Buscar por tema… (vacío = lo último)" style="flex:1"><button class="btn sm">🔎 Buscar</button></form><div id="plRes"></div>
      ${r.reportes.length ? `<h3>🚩 Errores por atender</h3>${r.reportes.map(x => fila('🚩', `<b>${C.esc(x.titulo)}</b><br><small class="muted">${C.esc(x.motivo)}${x.seccion ? ' · ' + C.esc(x.seccion) : ''}${x.detalle ? ' · ' + C.esc(x.detalle) : ''}</small>`, boton('Ver', `data-bibver="${x.bib}"`) + boton('Resuelto', `data-resolver="${x.id}"`))).join('')}<p class="small muted">Para corregir tu aporte: usa tu documento, edítalo y vuelve a compartirlo (crea una versión nueva).</p>` : ''}
      <h3>🔍 Ser revisor de mi especialidad</h3>
      ${r.revisor.map(x => fila(x.estado === 'aprobado' ? '✅' : x.estado === 'pendiente' ? '⏳' : '✖️', `<b>${C.esc(x.area)}</b> · ${{ aprobado: 'Aprobado', pendiente: 'En evaluación', rechazado: 'No aprobado' }[x.estado]}`, (x.estado === 'aprobado' ? boton('📄 Mi constancia', `data-const="${C.esc(x.area)}"`, true) : '') + boton('Retirar', `data-retirar="${C.esc(x.area)}"`))).join('')}
      <p class="small muted">Envía tu solicitud y currículum. Si ProfeTok la aprueba, atiendes los errores de tu área y recibes tu constancia.</p>${boton('Enviar solicitud', 'data-solicitar')}
      <label class="chk" style="margin-top:12px"><input type="checkbox" id="plDif"${r.difusion ? ' checked' : ''}> Doy permiso para que ProfeTok muestre mi nombre y mis clases en redes. Puedo quitarlo cuando quiera.</label>
      <h3>Mis aportes</h3>${r.aportes.length ? r.aportes.map(x => tarjeta(x, boton('Ver', `data-bibver="${x.id}"`) + boton('🗑️ Quitar', `data-quitar="${x.id}"`))).join('') : '<p class="muted">Abre una sesión o unidad tuya y toca «Compartir en la biblioteca».</p>'}`;
    $('#plDif').onchange = async e => { try { await C.api('bib/difusion', { permiso: e.target.checked }); C.toast(e.target.checked ? '✅ Permiso guardado' : 'Permiso retirado'); } catch (er) { e.target.checked = !e.target.checked; C.toast('⚠️ ' + er.message); } };
    caja.querySelectorAll('[data-const]').forEach(b => b.onclick = () => constancia(r.nombre, r.revisor.find(x => x.area === b.dataset.const)));
    caja.querySelectorAll('[data-retirar]').forEach(b => b.onclick = async () => { if (!confirm('¿Retirar tu solicitud de ' + b.dataset.retirar + '? Se borra tu currículum.')) return; await C.api('bib/retirar', { area: b.dataset.retirar }); pintar(); });
    const sol = caja.querySelector('[data-solicitar]'); if (sol) sol.onclick = formRevisor;
    const buscar = async tema => { const res = (await C.api('bib/buscar', { tema })).resultados; $('#plRes').innerHTML = res.length ? res.map(x => tarjeta(x, boton('Ver', `data-bibver="${x.id}"`))).join('') : '<p class="muted">Todavía no hay material con ese tema.</p>'; };
    $('#plBus').onsubmit = e => { e.preventDefault(); buscar(e.target.tema.value); };
    buscar('');
  }

  function constancia(nombre, x) {
    C.imprimir('Constancia de participación', `## CONSTANCIA DE PARTICIPACIÓN\n\nProfeTok deja constancia de que **${nombre}** participa como docente revisor(a) del área de **${x.area}** en su biblioteca común de planificación.\n\nFecha de aprobación: ${String(x.resuelto || '').slice(0, 10)}\nCódigo: ${x.codigo}\n\nEsta constancia es un reconocimiento de ProfeTok. No es una certificación del Ministerio de Educación.`);
  }
  function formRevisor() {
    const areas = [...new Set(Object.values(AREAS).flat())];
    pantalla('🔍 Solicitud para ser revisor', `<label>Especialidad</label><select name="area">${op(areas)}</select><label>Cuéntanos tu experiencia (opcional)</label><textarea name="mensaje" rows="3" maxlength="500"></textarea><label>Currículum en PDF (máximo 2 MB)</label><input type="file" id="plCv" accept="application/pdf" required><label class="chk"><input type="checkbox" name="consentimiento" required> Autorizo a ProfeTok a guardar mi currículum solo para evaluar esta solicitud.</label>`, 'Enviar solicitud', async d => {
      const f = $('#plCv').files[0]; if (!f) return C.toast('Adjunta tu currículum.');
      if (f.size > 2 * 1024 * 1024) return C.toast('El PDF pesa más de 2 MB.');
      const cv = await new Promise((ok, no) => { const l = new FileReader(); l.onload = () => ok(l.result); l.onerror = no; l.readAsDataURL(f); });
      await C.api('bib/solicitar', { ...d, cv }); C.toast('✅ Solicitud enviada'); VISTA = 'biblio'; await inicio();
    });
  }

  // Panel de ProfeTok (solo el dueño): solicitudes de revisores y quién autorizó difusión.
  async function admin(caja, api, esc, toast) {
    let r; try { r = await api('bib/admin'); } catch (e) { caja.innerHTML = ''; return; }
    caja.innerHTML = `<h3>🔍 Revisores de la biblioteca</h3>${r.solicitudes.length ? r.solicitudes.map((x, i) => `<div style="border-top:1px solid #e2e8f0;padding:8px 0"><b>${esc(x.nombre)}</b> · ${esc(x.area)} · <b>${esc(x.estado)}</b><br><small class="muted">${esc(x.email)}${x.colegio ? ' · ' + esc(x.colegio) : ''}${x.mensaje ? ' · ' + esc(x.mensaje) : ''}</small><div class="fila" style="gap:6px;flex-wrap:wrap;margin-top:4px">${x.estado !== 'rechazado' ? `<button class="btn sec sm" data-cv="${i}">📄 Currículum</button>` : ''}${x.estado !== 'aprobado' && x.estado !== 'rechazado' ? `<button class="btn sm" data-si="${i}">Aprobar</button>` : ''}${x.estado !== 'rechazado' ? `<button class="btn sec sm" data-no="${i}">${x.estado === 'aprobado' ? 'Quitar' : 'Rechazar'}</button>` : ''}</div></div>`).join('') : '<p class="muted">Aún no hay solicitudes.</p>'}
      <h3>📣 Autorizaron salir en redes</h3>${r.difusion.length ? r.difusion.map(p => `<p><b>${esc(p.nombre)}</b> <small class="muted">${esc(p.email)}${p.colegio ? ' · ' + esc(p.colegio) : ''}${p.aportes.length ? ' · Clases: ' + p.aportes.map(esc).join(', ') : ''}</small></p>`).join('') : '<p class="muted">Nadie todavía.</p>'}`;
    caja.onclick = async e => {
      const d = (e.target.closest('button') || {}).dataset; if (!d) return;
      const x = r.solicitudes[d.cv ?? d.si ?? d.no]; if (!x) return;
      try {
        if (d.cv !== undefined) {
          const { pdf } = await api(`bib/cv?uid=${x.uid}&area=${encodeURIComponent(x.area)}`), a = document.createElement('a');
          a.href = URL.createObjectURL(new Blob([Uint8Array.from(atob(pdf), c => c.charCodeAt(0))], { type: 'application/pdf' })); a.download = 'curriculum-' + x.uid + '.pdf'; a.click(); return;
        }
        if (d.no !== undefined && !confirm(`¿${x.estado === 'aprobado' ? 'Quitar' : 'Rechazar'} a ${x.nombre}? Se borra su currículum.`)) return;
        await api('bib/decidir', { uid: x.uid, area: x.area, aprobar: d.si !== undefined }); await admin(caja, api, esc, toast);
      } catch (er) { toast('⚠️ ' + er.message); }
    };
  }

  async function verBib(id) {
    let w; try { w = await C.api('bib/ver?id=' + id); } catch (e) { return C.toast('⚠️ ' + e.message); }
    marco(`<div class="card" style="margin-top:12px"><h3 style="margin-top:0">${C.esc(w.titulo)}</h3><p class="small muted">${ESTADO[w.estado]} · versión ${w.version} · ${C.esc(w.area)} ${C.esc(w.grado)}. Para usarlo, prepara esa ${w.tipo === 'unidad' ? 'unidad' : 'sesión'} en tu programación: te lo ofreceré ahí.</p>${w.mio ? '' : boton('🚩 Reportar un error', 'data-rep')}<pre style="white-space:pre-wrap;font:inherit">${C.esc(w.texto)}</pre></div>`);
    const b = $('[data-rep]'); if (b) b.onclick = () => formReporte(w.id, w.texto, () => verBib(id));
  }

  function formReporte(bib, md, despues) {
    const secciones = [...String(md).matchAll(/^##\s+(.+)$/gm)].map(m => m[1].trim());
    pantalla('🚩 Reportar un error', `<label>¿En qué sección?</label><select name="seccion">${(secciones.length ? secciones : ['Todo el documento']).map(s => `<option>${C.esc(s)}</option>`).join('')}</select><label>Motivo</label><select name="motivo">${op(['competencia equivocada', 'desempeño de otro grado', 'tiempos', 'redacción', 'otro'])}</select><label>Detalle (opcional)</label><input name="detalle" maxlength="500">`, 'Enviar reporte', async d => { await C.api('bib/reportar', { ...d, bib }); C.toast('✅ Gracias. Deja de recomendarse hasta que se corrija.'); await despues(); });
  }

  async function formCompartir(x) {
    let fallas; try { fallas = (await C.api('bib/validar', { id: x.id })).fallas; } catch (e) { return C.toast('⚠️ ' + e.message); }
    if (fallas.length) { marco(`<div class="card" style="margin-top:12px"><h3 style="margin-top:0">Todavía no se puede compartir</h3>${fallas.map(f => `<p>⚠️ ${C.esc(f)}</p>`).join('')}${boton('✏️ Editar texto', 'data-e', true)}</div>`, () => ver(x)); $('[data-e]').onclick = () => formEditar(x); return; }
    const chk = (n, t, req) => `<label class="chk"><input type="checkbox" name="${n}"${req ? ' required' : ''}> ${t}</label>`;
    pantalla('🤝 Compartir en la biblioteca', `<p class="small muted">✅ Pasó las validaciones automáticas.</p><div class="card" id="plIA"><b>Segunda mirada de la IA (opcional)</b><br>${'<button type="button" class="btn sec sm" data-rev>Pedir sugerencias</button>'}</div>
      ${chk('c1', 'Revisé que las actividades logren el propósito', true)}${chk('c2', 'No hay nombres de alumnos ni datos del colegio', true)}${chk('aprobado', 'Apruebo este material', true)}${chk('compartir', 'Acepto compartirlo con otros docentes de ProfeTok', true)}${chk('autor', 'Mostrar mi nombre como autor')}`, 'Compartir', async d => { await C.api('bib/publicar', { id: x.id, aprobado: !!d.aprobado, compartir: !!d.compartir, autor: !!d.autor }); C.toast('✅ Compartido. ¡Gracias por aportar!'); await cargar(); ver(x); });
    $('[data-rev]').onclick = async e => { e.target.disabled = true; e.target.textContent = '⏳ Revisando…'; try { const r = await C.api('bib/revisar', { id: x.id }); $('#plIA').innerHTML = '<b>Sugerencias de la IA</b><div style="white-space:pre-wrap">' + C.esc(r.sugerencias || 'No respondió. Puedes compartir igual.') + '</div><small class="muted">Si quieres aplicarlas, vuelve y edita el texto.</small>'; } catch (er) { e.target.textContent = 'Pedir sugerencias'; e.target.disabled = false; C.toast('⚠️ ' + er.message); } };
  }

  window.PLAN = { montar, admin };
})();
