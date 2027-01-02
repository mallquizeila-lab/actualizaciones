// 🗂️ Planificador en cadena (frontend): programación anual → unidades → sesiones.
// Lo que todavía no se puede crear se ve bloqueado (🔒) con lo que falta. El servidor aplica la misma regla.
// window.PLAN.montar(contenedor, { api, esc, toast, volver, abrir(id, titulo, texto), avisoIA })
(function () {
  const GRADOS = { inicial: ['3 años', '4 años', '5 años'], primaria: ['1.°', '2.°', '3.°', '4.°', '5.°', '6.°'], secundaria: ['1.°', '2.°', '3.°', '4.°', '5.°'] };
  const AREAS = {
    inicial: ['Comunicación', 'Matemática', 'Personal Social', 'Ciencia y Tecnología', 'Psicomotriz'],
    primaria: ['Comunicación', 'Matemática', 'Personal Social', 'Ciencia y Tecnología', 'Arte y Cultura', 'Educación Física', 'Educación Religiosa', 'Inglés', 'Castellano como segunda lengua'],
    secundaria: ['Comunicación', 'Matemática', 'Ciencias Sociales', 'Ciencia y Tecnología', 'DPCC', 'Inglés', 'Arte y Cultura', 'Educación Física', 'Educación Religiosa', 'Educación para el Trabajo']
  };
  let M, C, DOCS = [];
  const $ = s => M.querySelector(s);
  const op = (xs, sel) => xs.map(x => `<option${x === sel ? ' selected' : ''}>${x}</option>`).join('');

  async function montar(cont, ctx) { M = cont; C = ctx; await arbol(); }

  function marco(cuerpo) {
    M.innerHTML = `<div class="ch-wrap"><div class="fila" style="gap:8px;align-items:center"><button class="btn sec sm" data-atras>← Volver</button><h2 style="margin:0">🗂️ Planificador de clases</h2></div>${cuerpo}<div id="chOut"></div></div>`;
    M.onclick = null;
  }

  async function arbol() {
    try { DOCS = (await C.api('herr/cadena')).docs; } catch (e) { C.toast('⚠️ ' + e.message); DOCS = []; }
    const anuales = DOCS.filter(d => d.tipo === 'anual'), sueltas = DOCS.filter(d => d.suelta);
    const hijo = (p, n) => DOCS.filter(d => d.padre === p.id && d.num === n).pop();
    const fila = (ic, texto, botones, gris) => `<div class="fila entre" style="gap:8px;flex-wrap:wrap;padding:6px 0;border-top:1px solid #e2e8f0${gris ? ';opacity:.65' : ''}"><span style="flex:1;min-width:180px">${ic} ${texto}</span><span class="fila" style="gap:6px">${botones}</span></div>`;
    const bAbrir = d => `<button class="btn sec sm" data-ver="${d.id}">Abrir</button>`;
    const sesiones = u => !(u.items || []).length
      ? fila('✏️', 'Falta la lista de sesiones de esta unidad.', `<button class="btn sm" data-lista="${u.id}">Escribirla</button>`)
      : u.items.map((t, i) => { const s = hijo(u, i + 1); return fila(s ? '✅' : '⬜', `Sesión ${i + 1}: ${C.esc(t)}`, s ? bAbrir(s) : `<button class="btn sm" data-crear="sesion" data-padre="${u.id}" data-num="${i + 1}">Preparar</button>`); }).join('');
    const unidades = a => (a.items || []).map((t, i) => {
      const u = hijo(a, i + 1);
      if (!u) return fila('⬜', `<b>Unidad ${i + 1}:</b> ${C.esc(t)}<br><small class="muted">🔒 Sus sesiones se abren al crear la unidad.</small>`, `<button class="btn sm" data-crear="unidad" data-padre="${a.id}" data-num="${i + 1}">Crear unidad</button>`);
      return `<details style="border-top:1px solid #e2e8f0;padding:6px 0"><summary style="cursor:pointer">✅ <b>Unidad ${i + 1}:</b> ${C.esc(t)} <small class="muted">(${(u.items || []).filter((x, j) => hijo(u, j + 1)).length} de ${(u.items || []).length} sesiones)</small></summary><div style="padding-left:14px"><div class="fila" style="gap:6px;margin:6px 0">${bAbrir(u)}<button class="btn sec sm" data-lista="${u.id}">✏️ Editar sesiones</button></div>${sesiones(u)}</div></details>`;
    }).join('');
    marco(`<div class="card" style="margin-top:12px"><p style="margin:0 0 8px">Se planifica en orden: <b>1. año → 2. unidad → 3. sesión</b>. Los datos se heredan, no se vuelven a escribir.</p>
      <div class="fila" style="gap:8px;flex-wrap:wrap"><button class="btn" data-anual>➕ Programación anual</button><button class="btn sec" data-propia>📋 Pegar mi programación</button></div></div>
      ${anuales.length ? anuales.map(a => `<div class="card" style="margin-top:12px"><div class="fila entre" style="gap:8px;flex-wrap:wrap"><b>🗓️ ${C.esc(a.titulo)}</b><span class="fila" style="gap:6px">${bAbrir(a)}<button class="btn sec sm" data-lista="${a.id}">✏️ Editar unidades</button></span></div>${(a.items || []).length ? unidades(a) : fila('✏️', 'Falta la lista de unidades.', `<button class="btn sm" data-lista="${a.id}">Escribirla</button>`)}</div>`).join('')
        : '<div class="card vacio" style="margin-top:12px">🔒 Unidades y sesiones se abren cuando tengas tu programación anual.</div>'}
      <div class="card" style="margin-top:12px;border:1px dashed #f59e0b"><b>⚡ Clase suelta</b> <small class="muted">— solo para urgencias o reemplazos; queda fuera de tu programación.</small><div style="margin-top:8px"><button class="btn sec sm" data-suelta>Preparar clase suelta</button></div>${sueltas.map(s => fila('⚡', C.esc(s.titulo), bAbrir(s))).join('')}</div>`);
    M.onclick = e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.hasAttribute('data-atras')) return C.volver();
      if (b.hasAttribute('data-anual')) return formNuevo('anual');
      if (b.hasAttribute('data-suelta')) return formNuevo('suelta');
      if (b.hasAttribute('data-propia')) return formNuevo('propia');
      if (b.dataset.ver) return ver(+b.dataset.ver);
      if (b.dataset.lista) return formLista(DOCS.find(d => d.id === +b.dataset.lista));
      if (b.dataset.crear) return formHijo(b.dataset.crear, DOCS.find(d => d.id === +b.dataset.padre), +b.dataset.num);
    };
  }

  async function ver(id) {
    try { const w = await C.api('centro/trabajo?id=' + id); let texto = w.datos; try { const d = JSON.parse(texto); if (d && d._pt) texto = d.md; } catch (e) {} C.abrir(w.id, w.titulo, texto); }
    catch (e) { C.toast('⚠️ ' + e.message); }
  }

  function pantalla(titulo, campos, boton, alEnviar) {
    marco(`<div class="card" style="margin-top:12px"><h3 style="margin-top:0">${titulo}</h3><form id="plForm">${campos}<div class="fila" style="margin-top:12px"><button class="btn">${boton}</button></div></form></div>`);
    $('[data-atras]').onclick = arbol;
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
    await arbol();
    C.abrir(r.id, r.titulo, r.texto);
    if (r.incompleto) C.toast('⚠️ El documento pudo salir cortado. Revísalo; si falta algo, bórralo y vuelve a crearlo.');
    else if (datos.tipo !== 'sesion' && !(r.items || []).length) C.toast('✏️ Escribe la lista de ' + (datos.tipo === 'anual' ? 'unidades' : 'sesiones') + ' para seguir.');
  }

  const selectores = () => `<div class="grid g2"><div><label>Nivel</label><select name="nivel">${op(['inicial', 'primaria', 'secundaria'], 'primaria')}</select></div><div><label>Grado o edad</label><select name="grado"></select></div></div>
    <div class="grid g2"><div><label>Área / curso</label><select name="area"></select></div><div><label>Año escolar</label><select name="anio">${op(['2027', '2026'], '2027')}</select></div></div>`;
  function enlazar() {
    const n = $('[name=nivel]'), pintarOps = () => { $('[name=grado]').innerHTML = op(GRADOS[n.value]); $('[name=area]').innerHTML = op(AREAS[n.value]); };
    n.onchange = pintarOps; pintarOps();
  }
  const extra = '<label>Consideraciones (opcional)</label><input name="extra" maxlength="500" placeholder="Ej: aula multigrado, pocos materiales, sin internet">';
  const duracion = ej => `<label>Duración (opcional)</label><input name="duracion" maxlength="40" placeholder="${ej}">`;

  function formNuevo(cual) {
    if (cual === 'anual') pantalla('🗓️ Programación anual', selectores() + '<label>Contexto de tu aula o comunidad (opcional)</label><textarea name="tema" rows="3" maxlength="300" placeholder="Ej: zona agrícola, problemas de agua en la comunidad"></textarea>' + extra, '✨ Armar con Libretín', d => generar({ ...d, tipo: 'anual' }));
    else if (cual === 'suelta') pantalla('⚡ Clase suelta (fuera de la programación)', selectores() + '<label>Tema de la clase</label><input name="tema" required maxlength="300">' + duracion('Ej: 90 minutos') + extra, '✨ Armar con Libretín', d => generar({ ...d, tipo: 'sesion', suelta: 1 }));
    else pantalla('📋 Pegar mi programación', selectores() + '<label>Tus unidades, una por línea</label><textarea name="items" rows="8" required placeholder="Cuidamos el agua\nNos alimentamos sanamente"></textarea><label>Texto de tu programación (opcional: cópialo de Word y pégalo)</label><textarea name="texto" rows="6"></textarea>', '💾 Guardar mi programación', async d => { await C.api('herr/propia', d); C.toast('✅ Guardada. Ya puedes crear tus unidades.'); await arbol(); });
    enlazar();
  }

  function formHijo(tipo, padre, num) {
    const que = tipo === 'unidad' ? 'Unidad' : 'Sesión';
    pantalla(`${que} ${num}: ${C.esc(padre.items[num - 1])}`, `<p class="small muted">Hereda de «${C.esc(padre.titulo)}»: ${C.esc(padre.nivel)} · ${C.esc(padre.grado)} · ${C.esc(padre.area)} · ${padre.anio}</p>` + duracion(tipo === 'unidad' ? 'Ej: 4 semanas' : 'Ej: 90 minutos') + extra, '✨ Armar con Libretín', d => generar({ ...d, tipo, padre: padre.id, num }));
  }

  function formLista(doc) {
    const que = doc.tipo === 'anual' ? 'unidades' : 'sesiones';
    pantalla(`✏️ Lista de ${que}`, `<p class="small muted">Una por línea, en orden. Lo ya creado queda ligado a su número, así que no cambies el orden de lo que ya preparaste.</p><textarea name="items" rows="12" required>${C.esc((doc.items || []).join('\n'))}</textarea>`, '💾 Guardar lista', async d => { await C.api('herr/lista', { id: doc.id, items: d.items }); await arbol(); });
  }

  window.PLAN = { montar };
})();
