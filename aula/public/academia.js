/* 🎓 Academia ProfeTok (cliente): aula virtual para estudiar desde casa.
   Expone window.ACADEMIA.montar(contenedor, ctx). ctx = { api, YO, TOK, esc, toast }.
   Alumno/familia: ve los cursos de SU grado, abre una clase (en vivo o grabada) y se guarda su avance.
   Staff (dueño/director/docente): «Gestionar» para crear cursos, unidades y clases (video de YouTube u otro). */
(() => {
  let CTX, cont;
  const h = (s) => CTX.esc(s == null ? '' : s);
  const api = (...a) => CTX.api(...a);
  const toast = (m) => CTX.toast(m);
  const esStaff = () => !['padre', 'alumno'].includes(CTX.YO?.usuario?.rol);

  // --- reproductor por proveedor ---
  function ytId(s) { const m = String(s || '').match(/(?:v=|youtu\.be\/|embed\/|live\/|shorts\/)([A-Za-z0-9_-]{11})/); return m ? m[1] : (/^[A-Za-z0-9_-]{11}$/.test(s || '') ? s : ''); }
  function vimeoId(s) { const m = String(s || '').match(/(\d{6,})/); return m ? m[1] : ''; }
  function reproductor(cl) {
    const p = cl.proveedor, f = cl.fuente;
    if (p === 'youtube') { const id = ytId(f); return id ? `<div class="aca-video"><iframe src="https://www.youtube.com/embed/${id}?rel=0&modestbranding=1" allow="accelerometer;autoplay;clipboard-write;encrypted-media;gyroscope;picture-in-picture" allowfullscreen></iframe></div>` : `<div class="card vacio">No se pudo leer el video.</div>`; }
    if (p === 'vimeo') { const id = vimeoId(f); return id ? `<div class="aca-video"><iframe src="https://player.vimeo.com/video/${id}" allow="autoplay;fullscreen;picture-in-picture" allowfullscreen></iframe></div>` : `<div class="card vacio">No se pudo leer el video.</div>`; }
    if (p === 'mp4') return `<div class="aca-video"><video src="${h(f)}" controls playsinline style="width:100%;height:100%;background:#000"></video></div>`;
    return `<div class="card" style="text-align:center"><p class="muted">Material de la clase</p><a class="btn" href="${h(f)}" target="_blank" rel="noopener">📄 Abrir material</a></div>`;
  }
  const BADGE = { en_vivo: '<span class="aca-vivo">🔴 EN VIVO</span>', programada: '<span class="chip" style="background:#fef3c7;color:#92400e">🕒 Programada</span>', grabada: '<span class="chip" style="background:#dcfce7;color:#166534">▶️ Grabada</span>' };
  const ICONO = { video: '🎬', vivo: '📡', material: '📄' };

  // ================= ALUMNO / FAMILIA =================
  async function vistaFamilia() {
    cont.innerHTML = '<div class="card vacio">Cargando la Academia…</div>';
    let d; try { d = await api('academia/mis-cursos'); } catch (e) { cont.innerHTML = `<div class="card vacio">${h(e.message)}</div>`; return; }
    if (!cont.isConnected) return;
    if (!d.activa) { cont.innerHTML = `<div class="card vacio"><img src="/libretin.svg" alt="" style="width:110px"><br><b>La Academia ProfeTok está por abrirse</b><br><span class="muted">Pronto podrás ver aquí las clases en vivo y grabadas de los maestros.</span></div>`; return; }
    const cursos = d.cursos || [];
    // los grados de la familia (un hijo, o varios en grados distintos). El backend ya solo trae estos grados.
    let grados = (d.misGrados && d.misGrados.length) ? d.misGrados.slice()
      : (d.miGrado ? [{ nivel: d.miGrado.nivel, grado: +d.miGrado.grado, nombre: `${d.miGrado.grado}° ${d.miGrado.nivel === 'primaria' ? 'Primaria' : 'Secundaria'}` }] : []);
    const delGrado = g => cursos.filter(c => c.nivel === g.nivel && String(c.grado) === String(g.grado));
    const generales = cursos.filter(c => !c.nivel);   // material sin grado = para todos
    const multi = grados.length > 1;
    const tarjeta = c => `<a class="card aca-curso" href="#/academia/curso/${c.id}" style="text-decoration:none;color:inherit">
      <div class="aca-port" style="${c.portada ? `background-image:url('${h(c.portada)}')` : ''}">${c.portada ? '' : (c.area ? h(c.area[0]) : '🎓')}${c.enVivo ? '<span class="aca-vivo abs">🔴 EN VIVO</span>' : ''}</div>
      <div class="aca-cmeta"><b>${h(c.nombre)}</b><small class="muted">${c.gradoNom ? h(c.gradoNom) + ' · ' : ''}${h(c.area || '')}${c.docente ? ' · ' + h(c.docente) : ''}</small>
      <div class="fila entre" style="margin-top:4px"><span class="chip">${c.nClases} clase${c.nClases === 1 ? '' : 's'}</span>${c.vistas ? `<span class="small muted">✅ ${c.vistas} vista${c.vistas === 1 ? '' : 's'}</span>` : ''}</div></div></a>`;
    const bloque = g => { const ms = delGrado(g); return `${multi ? `<h3 style="margin-top:16px">👦 ${h(g.nombre)}</h3>` : `<p class="muted" style="margin:6px 0 10px">Clases para tu grado: <b>${h(g.nombre)}</b></p>`}
      ${ms.length ? `<div class="grid g3">${ms.map(tarjeta).join('')}</div>` : `<div class="card vacio">Aún no hay clases para ${h(g.nombre)}. ¡Vuelve pronto!</div>`}`; };
    cont.innerHTML = `<div class="fila entre" style="align-items:center"><h2 style="margin:0">🎓 Academia</h2>${esStaff() ? '<a class="btn sec sm" href="#/academia/gestion">⚙️ Gestionar</a>' : ''}</div>
      ${grados.length ? grados.map(bloque).join('') : '<div class="card vacio">Tu hijo(a) aún no está asignado a un aula con grado. Pídele a su docente que lo registre para ver sus clases.</div>'}
      ${generales.length ? `<h3 style="margin-top:18px">📚 Para todos los grados</h3><div class="grid g3">${generales.map(tarjeta).join('')}</div>` : ''}`;
  }

  async function vistaCurso(id) {
    cont.innerHTML = '<div class="card vacio">Cargando…</div>';
    let d; try { d = await api('academia/curso?id=' + id); } catch (e) { cont.innerHTML = `<div class="card vacio">${h(e.message)}</div>`; return; }
    if (!cont.isConnected) return;
    const c = d.curso, uni = d.unidades || [], clases = d.clases || [];
    const porUnidad = u => clases.filter(cl => (cl.unidad_id || 0) === (u ? u.id : 0));
    const linea = cl => `<a class="aca-clase" href="#/academia/clase/${cl.id}">
      <span class="aca-ic">${cl.visto && cl.visto.completado ? '✅' : (ICONO[cl.tipo] || '🎬')}</span>
      <span style="flex:1;min-width:0"><b>${h(cl.titulo)}</b>${cl.descripcion ? `<br><small class="muted">${h(cl.descripcion).slice(0, 90)}</small>` : ''}</span>
      ${BADGE[cl.estado] || ''}${cl.duracion ? `<small class="muted">${Math.round(cl.duracion / 60)} min</small>` : ''}</a>`;
    const bloque = (titulo, arr) => arr.length ? `${titulo ? `<h3 class="aca-uni">${h(titulo)}</h3>` : ''}<div class="aca-lista">${arr.map(linea).join('')}</div>` : '';
    cont.innerHTML = `<a class="aca-volver" href="#/academia">← Academia</a>
      <h2 style="margin:6px 0 2px">${h(c.nombre)}</h2>
      <p class="muted" style="margin:0 0 12px">${c.gradoNom || (c.nivel ? h(c.grado) + '° ' + (c.nivel === 'primaria' ? 'Primaria' : 'Secundaria') : '')}${c.docente ? ' · 👩‍🏫 ' + h(c.docente) : ''}${c.editable ? ` · <a href="#/academia/gestion/curso/${c.id}">⚙️ editar</a>` : ''}</p>
      ${c.descripcion ? `<div class="card" style="background:#f8fafc">${h(c.descripcion)}</div>` : ''}
      ${clases.length ? uni.map(u => bloque(u.nombre, porUnidad(u))).join('') + bloque(uni.length ? 'Otras clases' : '', porUnidad(null)) : '<div class="card vacio">Este curso aún no tiene clases.</div>'}`;
  }

  let vistoTimer = null;
  async function vistaClase(id) {
    cont.innerHTML = '<div class="card vacio">Cargando la clase…</div>';
    let d; try { d = await api('academia/clase?id=' + id); } catch (e) { cont.innerHTML = `<div class="card vacio">${h(e.message)}</div>`; return; }
    if (!cont.isConnected) return;
    const cl = d.clase;
    if (d.aun) { cont.innerHTML = `<a class="aca-volver" href="#/academia/curso/${cl.curso_id || ''}">← Volver</a><div class="card vacio"><h3>🕒 ${h(cl.titulo)}</h3><p>Esta clase en vivo aún no empieza${cl.inicia ? ' (' + h(cl.inicia) + ')' : ''}. ¡Vuelve a la hora!</p></div>`; return; }
    cont.innerHTML = `<a class="aca-volver" href="#/academia/curso/${cl.curso_id}">← Volver al curso</a>
      <h2 style="margin:6px 0 8px">${BADGE[cl.estado] || ''} ${h(cl.titulo)}</h2>
      ${reproductor(cl)}
      ${cl.descripcion ? `<div class="card" style="margin-top:10px">${h(cl.descripcion)}</div>` : ''}
      ${!esStaff() ? `<div class="fila" style="margin-top:10px"><button class="btn ${d.visto && d.visto.completado ? 'sec' : ''}" id="acaVista">${d.visto && d.visto.completado ? '✅ Ya la viste' : 'Marcar como vista'}</button></div>` : ''}`;
    // guarda progreso: al abrir, y al marcar como vista; en MP4 también cuando termina
    const guardar = (seg, comp) => api('academia/visto', { clase_id: cl.id, segundos: seg | 0, completado: comp ? 1 : 0 }).catch(() => {});
    if (!esStaff()) {
      const vid = cont.querySelector('video');
      if (vid) { vid.addEventListener('ended', () => { guardar(vid.duration, 1); const b = cont.querySelector('#acaVista'); if (b) { b.textContent = '✅ Ya la viste'; b.classList.add('sec'); } });
        clearInterval(vistoTimer); vistoTimer = setInterval(() => { if (!cont.isConnected) return clearInterval(vistoTimer); if (vid.currentTime > 2) guardar(vid.currentTime, vid.duration && vid.currentTime / vid.duration > 0.9); }, 15000); }
      const b = cont.querySelector('#acaVista'); if (b) b.onclick = async () => { await guardar(cl.duracion || 1, 1); b.textContent = '✅ Ya la viste'; b.classList.add('sec'); toast('✅ ¡Clase marcada como vista!'); };
    }
  }

  // ================= STAFF: gestión =================
  async function vistaGestion() {
    cont.innerHTML = '<div class="card vacio">Cargando…</div>';
    let d; try { d = await api('academia/gestion'); } catch (e) { cont.innerHTML = `<div class="card vacio">${h(e.message)}</div>`; return; }
    if (!cont.isConnected) return;
    cont.innerHTML = `<a class="aca-volver" href="#/academia">← Academia</a>
      <div class="fila entre" style="align-items:center"><h2 style="margin:0">⚙️ Gestionar Academia</h2><button class="btn sm" id="acaNuevo">➕ Nuevo curso</button></div>
      <div id="acaGforms"></div>
      ${(d.cursos || []).length ? `<div class="grid g2" style="margin-top:12px">${d.cursos.map(c => `<a class="card" href="#/academia/gestion/curso/${c.id}" style="text-decoration:none;color:inherit"><b>${h(c.nombre)}</b><br><small class="muted">${c.global ? '🌐 Academia ProfeTok' : c.aula_id ? '🏫 Aula' : '🏛️ Colegio'} · ${c.nClases} clase(s)${c.nivel ? ' · ' + h(c.grado) + '° ' + (c.nivel === 'primaria' ? 'Prim.' : 'Sec.') : ''}</small></a>`).join('')}</div>` : '<div class="card vacio" style="margin-top:12px">Aún no creaste cursos. Toca «Nuevo curso».</div>'}`;
    cont.querySelector('#acaNuevo').onclick = () => formCurso(d.puedeGlobal, null);
  }
  const GRADOS = [...Array(6)].map((_, i) => ({ nivel: 'primaria', grado: i + 1, nombre: `${i + 1}° Primaria` })).concat([...Array(5)].map((_, i) => ({ nivel: 'secundaria', grado: i + 1, nombre: `${i + 1}° Secundaria` })));
  function formCurso(puedeGlobal, c) {
    const box = cont.querySelector('#acaGforms') || cont;
    const aulas = CTX.YO?.aulas || [];
    box.innerHTML = `<div class="card" style="margin-top:10px"><h3>${c ? 'Editar curso' : 'Nuevo curso'}</h3>
      <label>Nombre</label><input id="fcNom" value="${c ? h(c.nombre) : ''}" placeholder="Ej.: Matemática 3° Primaria">
      <div class="grid g2"><div><label>Área</label><input id="fcArea" value="${c ? h(c.area || '') : ''}" placeholder="Matemática"></div><div><label>Maestro(a)</label><input id="fcDoc" value="${c ? h(c.docente || '') : ''}" placeholder="Prof. Ana"></div></div>
      <div class="grid g2"><div><label>Grado</label><select id="fcGrado"><option value="">(sin grado)</option>${GRADOS.map(g => `<option value="${g.nivel}:${g.grado}" ${c && c.nivel === g.nivel && String(c.grado) === String(g.grado) ? 'selected' : ''}>${g.nombre}</option>`).join('')}</select></div>
      <div><label>Alcance</label><select id="fcAlc" ${c ? 'disabled' : ''}>${puedeGlobal ? '<option value="global">🌐 Academia ProfeTok (todos)</option>' : ''}<option value="colegio">🏛️ Todo mi colegio</option>${aulas.map(a => `<option value="aula:${a.id}">🏫 ${h(a.nombre)}</option>`).join('')}</select></div></div>
      <label>Descripción (opcional)</label><textarea id="fcDesc" rows="2">${c ? h(c.descripcion || '') : ''}</textarea>
      <div class="fila" style="margin-top:8px"><button class="btn" id="fcSave">💾 Guardar</button><button class="btn sec" id="fcCancel">Cancelar</button></div></div>`;
    box.querySelector('#fcCancel').onclick = () => { box.innerHTML = ''; };
    box.querySelector('#fcSave').onclick = async (e) => {
      const nombre = box.querySelector('#fcNom').value.trim(); if (nombre.length < 3) return toast('Escribe el nombre del curso');
      const g = box.querySelector('#fcGrado').value, [nivel, grado] = g ? g.split(':') : ['', ''];
      const body = { id: c ? c.id : undefined, nombre, area: box.querySelector('#fcArea').value, docente: box.querySelector('#fcDoc').value, descripcion: box.querySelector('#fcDesc').value, nivel, grado };
      if (!c) { const alc = box.querySelector('#fcAlc').value; if (alc.startsWith('aula:')) { body.alcance = 'aula'; body.aula_id = +alc.slice(5); } else body.alcance = alc; }
      try { const r = await api('academia/curso', body); toast('✅ Curso guardado'); location.hash = '#/academia/gestion/curso/' + (c ? c.id : r.id); } catch (er) { toast(er.message); }
    };
  }

  async function vistaGestionCurso(id) {
    cont.innerHTML = '<div class="card vacio">Cargando…</div>';
    let d; try { d = await api('academia/curso?id=' + id); } catch (e) { cont.innerHTML = `<div class="card vacio">${h(e.message)}</div>`; return; }
    if (!cont.isConnected) return;
    const c = d.curso, clases = d.clases || [];
    cont.innerHTML = `<a class="aca-volver" href="#/academia/gestion">← Gestionar</a>
      <div class="fila entre" style="align-items:center"><h2 style="margin:0">${h(c.nombre)}</h2><button class="btn sec sm" id="gcEdit">✏️ Editar curso</button></div>
      <p class="muted">${c.global ? '🌐 Academia ProfeTok' : '🏫 ' + (c.nivel ? h(c.grado) + '° ' + (c.nivel === 'primaria' ? 'Primaria' : 'Secundaria') : 'Curso')}</p>
      <div id="acaGforms"></div>
      <div class="fila entre" style="align-items:center;margin-top:8px"><h3 style="margin:0">Clases</h3><button class="btn sm" id="gcNuevaClase">➕ Agregar clase</button></div>
      ${clases.length ? `<div class="aca-lista">${clases.map(cl => `<div class="aca-clase"><span class="aca-ic">${ICONO[cl.tipo] || '🎬'}</span><span style="flex:1;min-width:0"><b>${h(cl.titulo)}</b><br><small class="muted">${cl.proveedor} · ${cl.estado}</small></span>${cl.tipo === 'vivo' ? `<button class="btn sec sm" data-vivo="${cl.id}" data-estado="${cl.estado}">${cl.estado === 'en_vivo' ? '⏹️ Terminar' : '🔴 Iniciar'}</button>` : ''}<button class="btn sec sm" data-edcl="${cl.id}">✏️</button><button class="btn sec sm" data-delcl="${cl.id}">🗑️</button></div>`).join('')}</div>` : '<div class="card vacio">Sin clases. Agrega la primera.</div>'}
      <div class="fila" style="margin-top:14px"><button class="btn sec sm" id="gcBorrar" style="color:#dc2626">🗑️ Borrar curso</button></div>`;
    cont.querySelector('#gcEdit').onclick = () => formCurso(c.global, c);
    cont.querySelector('#gcNuevaClase').onclick = () => formClase(c.id, null);
    cont.querySelector('#gcBorrar').onclick = async () => { if (!confirm('¿Borrar el curso y sus clases?')) return; try { await api('academia/curso-borrar', { id: c.id }); toast('Curso borrado'); location.hash = '#/academia/gestion'; } catch (e) { toast(e.message); } };
    cont.onclick = async (e) => {
      const v = e.target.closest('[data-vivo]'); if (v) { const nuevo = v.dataset.estado === 'en_vivo' ? 'grabada' : 'en_vivo'; try { await api('academia/clase-estado', { id: +v.dataset.vivo, estado: nuevo }); toast(nuevo === 'en_vivo' ? '🔴 ¡Clase EN VIVO!' : '✅ Clase terminada (queda grabada)'); vistaGestionCurso(id); } catch (er) { toast(er.message); } return; }
      const ed = e.target.closest('[data-edcl]'); if (ed) { const cl = clases.find(x => x.id === +ed.dataset.edcl); return formClase(c.id, cl); }
      const dl = e.target.closest('[data-delcl]'); if (dl) { if (!confirm('¿Borrar esta clase?')) return; try { await api('academia/clase-borrar', { id: +dl.dataset.delcl }); toast('Clase borrada'); vistaGestionCurso(id); } catch (er) { toast(er.message); } }
    };
  }
  function formClase(cursoId, cl) {
    const box = cont.querySelector('#acaGforms') || cont;
    box.innerHTML = `<div class="card" style="margin-top:10px"><h3>${cl ? 'Editar clase' : 'Nueva clase'}</h3>
      <label>Título</label><input id="clTit" value="${cl ? h(cl.titulo) : ''}" placeholder="Ej.: Las fracciones">
      <div class="grid g2"><div><label>Tipo</label><select id="clTipo">${[['video', '🎬 Video grabado'], ['vivo', '📡 Clase en vivo'], ['material', '📄 Material/PDF']].map(([v, t]) => `<option value="${v}" ${cl && cl.tipo === v ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
      <div><label>De dónde</label><select id="clProv">${[['youtube', 'YouTube'], ['vimeo', 'Vimeo'], ['mp4', 'Video MP4 (enlace)'], ['pdf', 'PDF (enlace)'], ['enlace', 'Otro enlace']].map(([v, t]) => `<option value="${v}" ${cl && cl.proveedor === v ? 'selected' : ''}>${t}</option>`).join('')}</select></div></div>
      <label>Enlace o ID del video / material</label><input id="clFuente" value="${cl ? h(cl.fuente) : ''}" placeholder="https://youtu.be/… o el ID">
      <p class="small muted">💡 Para clase en vivo: transmite con OBS a YouTube en vivo (oculto), pega aquí el enlace y toca «🔴 Iniciar». Al terminar queda grabada sola.</p>
      <label>Descripción (opcional)</label><textarea id="clDesc" rows="2">${cl ? h(cl.descripcion || '') : ''}</textarea>
      <div class="fila" style="margin-top:8px"><button class="btn" id="clSave">💾 Guardar</button><button class="btn sec" id="clCancel">Cancelar</button></div></div>`;
    box.querySelector('#clCancel').onclick = () => { box.innerHTML = ''; };
    box.querySelector('#clSave').onclick = async () => {
      const titulo = box.querySelector('#clTit').value.trim(); if (titulo.length < 3) return toast('Escribe el título');
      const fuente = box.querySelector('#clFuente').value.trim(); if (!fuente) return toast('Pega el enlace o ID');
      const body = { id: cl ? cl.id : undefined, curso_id: cursoId, titulo, tipo: box.querySelector('#clTipo').value, proveedor: box.querySelector('#clProv').value, fuente, descripcion: box.querySelector('#clDesc').value };
      try { await api('academia/clase', body); toast('✅ Clase guardada'); vistaGestionCurso(cursoId); } catch (er) { toast(er.message); }
    };
  }

  // --- estilos propios (autoinyectados una sola vez) ---
  function ensureCSS() {
    if (document.getElementById('aca-css')) return;
    const s = document.createElement('style'); s.id = 'aca-css';
    s.textContent = `
    .aca-video{position:relative;width:100%;aspect-ratio:16/9;border-radius:14px;overflow:hidden;background:#000;box-shadow:0 8px 24px rgba(0,0,0,.18)}
    .aca-video iframe,.aca-video video{position:absolute;inset:0;width:100%;height:100%;border:0}
    .aca-curso{display:flex;flex-direction:column;padding:0;overflow:hidden}
    .aca-port{height:116px;background:linear-gradient(135deg,#38bdf8,#0284c7);background-size:cover;background-position:center;display:flex;align-items:center;justify-content:center;font-size:40px;color:#fff;position:relative}
    .aca-cmeta{padding:10px 12px;display:flex;flex-direction:column;gap:2px}
    .aca-vivo{display:inline-flex;align-items:center;gap:4px;background:#dc2626;color:#fff;font-weight:800;font-size:.72rem;padding:3px 8px;border-radius:999px;animation:acaPulse 1.3s infinite}
    .aca-vivo.abs{position:absolute;top:8px;left:8px}
    @keyframes acaPulse{0%,100%{opacity:1}50%{opacity:.55}}
    .aca-lista{display:flex;flex-direction:column;gap:8px;margin:8px 0}
    .aca-clase{display:flex;align-items:center;gap:10px;background:#fff;border:1px solid #e2e8f0;border-radius:12px;padding:10px 12px;text-decoration:none;color:inherit}
    .aca-clase:hover{border-color:#38bdf8;box-shadow:0 4px 12px rgba(2,132,199,.12)}
    .aca-ic{font-size:1.4rem;width:28px;text-align:center;flex-shrink:0}
    .aca-uni{margin:16px 0 4px;padding-bottom:4px;border-bottom:2px solid #e2e8f0}
    .aca-volver{display:inline-block;margin-bottom:8px;color:#0284c7;text-decoration:none;font-weight:600}`;
    document.head.append(s);
  }

  // ================= enrutador del módulo =================
  function montar(contenedor, ctx, ruta) {
    CTX = ctx; cont = contenedor; clearInterval(vistoTimer); ensureCSS();
    const p = (ruta || '').split('/').filter(Boolean); // ['academia', ...]
    const sub = p.slice(1);
    if (sub[0] === 'gestion') { if (sub[1] === 'curso' && sub[2]) return vistaGestionCurso(+sub[2]); return vistaGestion(); }
    if (sub[0] === 'curso' && sub[1]) return vistaCurso(+sub[1]);
    if (sub[0] === 'clase' && sub[1]) return vistaClase(+sub[1]);
    return vistaFamilia();
  }
  window.ACADEMIA = { montar };
})();
