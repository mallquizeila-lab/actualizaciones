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
  const semanaDeHoy = anio => { const h = Date.now(), s = semanas(anio); const x = s.find(w => h < w.fin + 2 * DIA); return x ? x.n : s.length; };
  const periodoDe = (n, total) => { const p = periodoPref(), k = p === 'bimestre' ? 4 : 3; return `${['I', 'II', 'III', 'IV'][Math.min(k - 1, Math.floor((n - 1) / Math.ceil(total / k)))]} ${p}`; };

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
    marco(`${proxima()}<div class="fila" style="gap:8px;margin-top:12px">${tab('semanas', '📅 Mis semanas')}${tab('anio', '🗂️ Mi año')}</div>${VISTA === 'semanas' && anuales().length ? vistaSemanas() : vistaAnio()}`, C.volver);
    M.onclick = clic;
    M.onchange = cambio;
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
    let periodo = '';
    const cuerpo = ws.map(w => {
      const s = ls.filter(l => l.semana === w.n), ok = s.filter(l => l.ok).length, cab = periodoDe(w.n, ws.length);
      const titulo = cab !== periodo ? `<h3 style="margin:14px 0 4px">${(periodo = cab)}</h3>` : '';
      const nombre = `Semana ${w.n} <small class="muted">${corta(w.ini)} – ${corta(w.fin)}</small>`;
      if (!s.length) return `${titulo}<div class="muted" style="padding:6px 12px">${nombre} · sin sesiones</div>`;
      return `${titulo}<details class="card" style="margin-top:6px"${w.n === hoy ? ' open' : ''} data-semana="${w.n}"><summary style="cursor:pointer">${ok === s.length ? '✅' : '⬜'} <b>${nombre}</b> · ${ok} de ${s.length}</summary>
        ${ok < s.length ? `<div style="margin:8px 0">${boton('✨ Preparar mi semana', `data-preparar="${w.n}"`, true)}</div>` : ''}${s.map(l => sesionSemana(l, ws)).join('')}</details>`;
    }).join('');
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
      <div class="fila" style="gap:12px;flex-wrap:wrap;margin:6px 0">${l.ok ? `<span>✅ Planificada${cuando(d.planificada)}</span>` : `<span class="muted">${d ? '⚠️ Salió cortada: revísala o vuelve a generarla' : '⬜ Sin planificar'}</span>`}${d ? marca('revisada', 'Revisada') + marca('realizada', 'Clase realizada') : ''}</div>
      <div class="fila" style="gap:6px;flex-wrap:wrap">${d ? boton('Abrir', `data-ver="${d.id}"`) + boton('✏️ Editar', `data-editar="${d.id}"`) + boton('🖨️ Imprimir', `data-imprimir="${d.id}"`) + boton('📄 Word', `data-word="${d.id}"`) : boton('Preparar', `data-crear="sesion" data-padre="${l.unidad.id}" data-num="${l.num}"`, true)}${mover ? `<span class="small muted">Mover a</span>${mover}` : ''}</div></div>`;
  }

  // ---------- Mi año (árbol) ----------
  function vistaAnio() {
    const as = anuales(), sueltas = DOCS.filter(d => d.suelta);
    const abrir = d => boton('Abrir', `data-ver="${d.id}"`);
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
      <div class="card" style="margin-top:12px;border:1px dashed #f59e0b"><b>⚡ Clase suelta</b> <small class="muted">— solo para urgencias o reemplazos; queda fuera de tu programación.</small><div style="margin-top:8px">${boton('Preparar clase suelta', 'data-suelta')}</div>${sueltas.map(s => fila('⚡', C.esc(s.titulo), abrir(s))).join('')}</div>`;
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
    if (b.hasAttribute('data-anual')) return formNuevo('anual');
    if (b.hasAttribute('data-suelta')) return formNuevo('suelta');
    if (b.hasAttribute('data-propia')) return formNuevo('propia');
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
    const abiertas = [...M.querySelectorAll('details[open]')].map(x => x.dataset.semana), y = window.scrollY;
    try {
      if (d.marca) await C.api('herr/marca', { id: +d.id, marca: d.marca, on: t.checked });
      else await C.api('herr/mover', { unidad: +d.mover, num: +d.num, semana: +t.value });
    } catch (er) { C.toast('⚠️ ' + er.message); }
    await inicio(); abiertas.forEach(n => { const x = M.querySelector(`details[data-semana="${n}"]`); if (x) x.open = true; }); window.scrollTo(0, y);
  }

  // Abrir un documento: pantalla propia, así el docente lo ve arriba sin buscarlo.
  function ver(x) {
    marco(`<div class="fila" style="gap:8px;margin-top:12px">${boton('✏️ Editar texto', 'data-edit', true)}</div>`);
    $('[data-edit]').onclick = async () => formEditar(await texto(x.id));
    C.abrir(x.id, x.titulo, x.texto);
    window.scrollTo(0, 0);
  }

  function pantalla(titulo, campos, textoBoton, alEnviar) {
    marco(`<div class="card" style="margin-top:12px"><h3 style="margin-top:0">${titulo}</h3><form id="plForm">${campos}<div class="fila" style="margin-top:12px"><button class="btn">${textoBoton}</button></div></form></div>`);
    $('#plForm').onsubmit = async e => {
      e.preventDefault(); const btn = e.target.querySelector('button'), datos = Object.fromEntries(new FormData(e.target)), antes = btn.textContent;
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
    if (r.incompleto) C.toast('⚠️ El documento pudo salir cortado y no cuenta como planificado. Revísalo o vuelve a generarlo.');
    else if (datos.tipo !== 'sesion' && !(r.items || []).length) C.toast('✏️ Escribe la lista de ' + (datos.tipo === 'anual' ? 'unidades' : 'sesiones') + ' para seguir.');
  }

  const selectores = () => `<div class="grid g2"><div><label>Nivel</label><select name="nivel">${op(['inicial', 'primaria', 'secundaria'], 'primaria')}</select></div><div><label>Grado o edad</label><select name="grado"></select></div></div>
    <div class="grid g2"><div><label>Área / curso</label><select name="area"></select></div><div><label>Año escolar</label><select name="anio">${op(['2027', '2026'], '2027')}</select></div></div>
    <label>Sección (opcional)</label><input name="seccion" maxlength="10" placeholder="Ej: A">`;
  function enlazar() {
    const n = $('[name=nivel]'), ops = () => { $('[name=grado]').innerHTML = op(GRADOS[n.value]); $('[name=area]').innerHTML = op(AREAS[n.value]); };
    n.onchange = ops; ops();
  }
  const extra = '<label>Consideraciones (opcional)</label><input name="extra" maxlength="500" placeholder="Ej: aula multigrado, pocos materiales, sin internet">';
  const duracion = (ej, val) => `<label>Duración</label><input name="duracion" maxlength="40" placeholder="${ej}" value="${val || ''}">`;

  function formNuevo(cual) {
    if (cual === 'anual') pantalla('🗓️ Programación anual', selectores() + '<label>Contexto de tu aula o comunidad (opcional)</label><textarea name="tema" rows="3" maxlength="300" placeholder="Ej: zona agrícola, problemas de agua en la comunidad"></textarea>' + extra, '✨ Armar con Libretín', d => generar({ ...d, tipo: 'anual' }));
    else if (cual === 'suelta') pantalla('⚡ Clase suelta (fuera de la programación)', selectores() + '<label>Tema de la clase</label><input name="tema" required maxlength="300">' + duracion('Ej: 90 minutos') + extra, '✨ Armar con Libretín', d => generar({ ...d, tipo: 'sesion', suelta: 1 }));
    else pantalla('📋 Pegar mi programación', selectores() + '<label>Texto de tu programación (cópialo de Word y pégalo)</label><textarea name="texto" rows="8"></textarea><label>Tus unidades, una por línea (si lo dejas vacío, intento detectarlas del texto)</label><textarea name="items" rows="5"></textarea>', 'Revisar unidades', async d => confirmarUnidades(d));
    enlazar();
  }

  // Nada se guarda sin que el docente vea y confirme las unidades detectadas.
  function confirmarUnidades(datos) {
    const detectadas = (datos.items || '').trim() ? datos.items.split('\n') : [...String(datos.texto || '').matchAll(/^[ \t]*unidad(?:[ \t]+didáctica)?[ \t]*(?:n[.°º]*[ \t]*)?(?:\d{1,2}|[IVX]{1,4})[ \t]*[.:)\-–—|][ \t]*(.+)$/gim)].map(m => m[1]);
    const limpias = [...new Set(detectadas.map(x => x.trim()).filter(Boolean))];
    pantalla(limpias.length ? `Detecté ${limpias.length} unidades. ¿Son correctas?` : 'No detecté unidades. Escríbelas, una por línea.', `<textarea name="items" rows="10" required>${C.esc(limpias.join('\n'))}</textarea>`, '💾 Confirmar y guardar', async d => { await C.api('herr/propia', { ...datos, items: d.items }); C.toast('✅ Guardada. Ya puedes crear tus unidades.'); VISTA = 'anio'; await inicio(); });
  }

  function formHijo(tipo, padre, num) {
    const que = tipo === 'unidad' ? 'Unidad' : 'Sesión', anual = tipo === 'unidad' ? padre : porId(padre.padre);
    const cuando = tipo === 'unidad' ? `<div class="grid g2"><div><label>Empieza en la semana</label><select name="inicio">${semanas(anual.anio).map(w => `<option value="${w.n}"${w.n === libreDe(anual) ? ' selected' : ''}>${w.n} (${corta(w.ini)})</option>`).join('')}</select></div><div><label>Sesiones por semana</label><select name="porSemana">${op(['1', '2', '3', '4', '5'], '2')}</select></div></div>` : '';
    pantalla(`${que} ${num}: ${C.esc(padre.items[num - 1])}`, `<p class="small muted">Hereda de «${C.esc(padre.titulo)}»: ${C.esc(padre.nivel)} · ${C.esc(padre.grado)} · ${C.esc(padre.area)} · ${padre.anio}</p>` + cuando + duracion(tipo === 'unidad' ? 'Ej: 4 semanas' : 'Ej: 90 minutos', tipo === 'sesion' ? '90 minutos' : '') + extra, '✨ Armar con Libretín', d => generar({ ...d, tipo, padre: padre.id, num }));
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
    pantalla(`✨ Preparar la semana ${n}`, s.map(l => `<label class="chk"><input type="checkbox" name="s_${clave(l)}"${l.ok ? '' : ' checked'}> ${C.esc(l.tema)} <small class="muted">${l.ok ? '(ya preparada: márcala solo si quieres generarla de nuevo)' : '(pendiente)'}</small></label>`).join('') + duracion('Ej: 90 minutos', '90 minutos') + '<label>Materiales disponibles (opcional)</label><input name="materiales" maxlength="300" placeholder="Ej: pizarra, plumones, sin internet">', '✨ Generar', async d => {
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
        const r = await C.api('herr/plan', { tipo: 'sesion', padre: l.unidad.id, num: l.num, duracion: d.duracion, extra: d.materiales ? 'Materiales disponibles: ' + d.materiales : '' });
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

  window.PLAN = { montar };
})();
