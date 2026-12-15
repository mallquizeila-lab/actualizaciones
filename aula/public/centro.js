// 🧭 Centro de Herramientas Educativas de ProfeTok — frontend (Etapa 1A).
// Organiza en 6 categorías (A–F) las herramientas que ProfeTok YA tiene, con buscador, favoritos,
// recientes, "Mis trabajos" y acceso a Libretín. NO reescribe ninguna herramienta: cada tarjeta abre
// la herramienta existente (en #/tic por sessionStorage, o en la vista del aula, o en #/asistente).
// Expone window.CENTRO.montar(contenedor, ctx). ctx = { api, YO, TOK, esc, toast }.
(function () {
  let CTX = null, DATA = null, FILTRO = '';

  // --- Catálogo: todo lo que ProfeTok hace hoy, agrupado como un verdadero centro educativo ---
  // estado: 'listo' (abre ya) | 'pronto' (en construcción; se muestra como indicador de disponibilidad).
  // go: 'tic:<tool>' abre en Herramientas TIC · 'hash:<#ruta>' · 'tab:<pestaña>' abre en un aula.
  const CATS = [
    ['A', '📝 Preparación de clases'],
    ['B', '📊 Evaluación y seguimiento'],
    ['C', '🔬 Laboratorios interactivos'],
    ['D', '🎓 Aprendizaje del estudiante'],
    ['E', '🎨 Diseño y creación'],
    ['F', '🧩 Organización del aula']
  ];
  const TOOLS = [
    // A — Preparación de clases
    { id: 'planificador', cat: 'A', ic: '🗂️', nom: 'Planificador de clases', desc: 'Plan anual, unidades y sesiones del CNEB, guardados y listos para imprimir.', estado: 'pronto' },
    { id: 'fichas', cat: 'A', ic: '📄', nom: 'Fichas y material', desc: 'Libretín crea fichas, sesiones y exámenes listos para imprimir.', estado: 'listo', go: 'hash:#/asistente' },
    { id: 'presentaciones', cat: 'A', ic: '📊', nom: 'Presentaciones', desc: 'Dale un tema y Libretín arma las diapositivas para proyectar.', estado: 'listo', go: 'tic:presenta' },
    { id: 'mapas', cat: 'A', ic: '🧠', nom: 'Mapas mentales', desc: 'Dibuja esquemas y mapas conceptuales en ProfeCrea.', estado: 'listo', go: 'tic:diseno' },
    { id: 'dinamicas', cat: 'A', ic: '🎲', nom: 'Dinámicas y juegos', desc: 'Rompehielos, debates y actividades grupales con Libretín.', estado: 'listo', go: 'hash:#/asistente' },
    // B — Evaluación y seguimiento
    { id: 'notas', cat: 'B', ic: '🧮', nom: 'Notas y evaluación', desc: 'Registra y evalúa por curso y bimestre (AD/A/B/C o 0–20).', estado: 'listo', go: 'tab:notas' },
    { id: 'banco', cat: 'B', ic: '🏦', nom: 'Banco de preguntas', desc: 'Crea ejercicios por tema y dificultad; el alumno practica.', estado: 'listo', go: 'tab:practica' },
    { id: 'ruta', cat: 'B', ic: '🧭', nom: 'Ruta de aprendizaje', desc: 'Práctica adaptativa que reta sin frustrar, explicable y sin costo.', estado: 'listo', go: 'tab:practica' },
    { id: 'expediente', cat: 'B', ic: '🗃️', nom: 'Expediente del alumno', desc: 'Línea de tiempo: notas, asistencia, bitácora y seguimiento.', estado: 'listo', go: 'tab:alumnos' },
    { id: 'corregir', cat: 'B', ic: '📸', nom: 'Corregir con foto', desc: 'Toma foto del examen y Libretín propone la nota (tú confirmas).', estado: 'listo', go: 'tab:corregir' },
    { id: 'portafolio', cat: 'B', ic: '📁', nom: 'Portafolio digital', desc: 'Trabajos, fotos y evidencias del alumno; los padres ven lo autorizado.', estado: 'pronto' },
    // C — Laboratorios interactivos
    { id: 'recursos', cat: 'C', ic: '🎮', nom: 'Recursos interactivos', desc: 'Incrusta Genially, Wordwall, LearningApps, PhET y YouTube, seguros.', estado: 'listo', go: 'tab:recursos' },
    { id: 'lab_mate', cat: 'C', ic: '➗', nom: 'Laboratorio matemático', desc: 'Ejercicios visuales de operaciones, geometría, álgebra y estadística.', estado: 'pronto' },
    { id: 'lab_ciencias', cat: 'C', ic: '🔬', nom: 'Laboratorio de ciencias', desc: 'Simulaciones seguras de física, química y biología.', estado: 'pronto' },
    { id: 'lab_geo', cat: 'C', ic: '🗺️', nom: 'Geografía interactiva', desc: 'Mapas del Perú y del mundo, regiones y capitales.', estado: 'pronto' },
    { id: 'lab_historia', cat: 'C', ic: '🏛️', nom: 'Historia interactiva', desc: 'Líneas de tiempo y culturas del Perú y del mundo.', estado: 'pronto' },
    { id: 'lab_idiomas', cat: 'C', ic: '💬', nom: 'Laboratorio de idiomas', desc: 'Vocabulario, audio y diálogos en inglés y más.', estado: 'pronto' },
    { id: 'lab_prog', cat: 'C', ic: '💻', nom: 'Laboratorio de programación', desc: 'Pensamiento computacional y programación por bloques.', estado: 'pronto' },
    // D — Aprendizaje del estudiante
    { id: 'tutor', cat: 'D', ic: '🎓', nom: 'Tutor Libretín', desc: 'Explica paso a paso y acompaña al estudiante (no solo da respuestas).', estado: 'listo', go: 'tic:asistente' },
    { id: 'entrenador_mate', cat: 'D', ic: '🧮', nom: 'Entrenador de matemáticas', desc: 'Ejercicios adaptativos con pistas y explicaciones.', estado: 'listo', go: 'tab:practica' },
    { id: 'cuentos', cat: 'D', ic: '📚', nom: 'Creador de cuentos', desc: 'Historias con personajes, moraleja y preguntas de comprensión.', estado: 'listo', go: 'hash:#/asistente' },
    { id: 'adaptador', cat: 'D', ic: '♿', nom: 'Adaptador de contenidos (NEE)', desc: 'Adapta actividades a distintos niveles y necesidades.', estado: 'listo', go: 'hash:#/asistente' },
    { id: 'lectura', cat: 'D', ic: '📖', nom: 'Lectura inteligente', desc: 'Lecturas por edad con comprensión, vocabulario y progreso.', estado: 'pronto' },
    { id: 'ortografia', cat: 'D', ic: '✍️', nom: 'Ortografía y dictado', desc: 'Dictados, gramática y corrección.', estado: 'pronto' },
    { id: 'reto', cat: 'D', ic: '🏆', nom: 'Reto diario', desc: 'Pequeños desafíos con XP e insignias.', estado: 'pronto' },
    // E — Diseño y creación
    { id: 'profecrea', cat: 'E', ic: '🎨', nom: 'ProfeCrea (diseño)', desc: 'Carteles, diplomas, horarios y portadas, tipo Canva y gratis.', estado: 'listo', go: 'tic:diseno' },
    { id: 'imagenes', cat: 'E', ic: '🖼️', nom: 'Imagen con IA', desc: 'Genera ilustraciones para tus clases, gratis.', estado: 'listo', go: 'tic:diseno' },
    { id: 'infografias', cat: 'E', ic: '📈', nom: 'Infografías', desc: 'Convierte un tema en material visual editable e imprimible.', estado: 'listo', go: 'tic:diseno' },
    { id: 'musica', cat: 'E', ic: '🎵', nom: 'Música educativa', desc: 'Libretín escribe la letra y el estilo; la creas en Suno.', estado: 'listo', go: 'tic:cancion' },
    { id: 'biblioteca', cat: 'E', ic: '📚', nom: 'Biblioteca de recursos', desc: 'Guarda y clasifica tus recursos por aula, grado y tema.', estado: 'listo', go: 'tab:recursos' },
    { id: 'proyectos', cat: 'E', ic: '🏗️', nom: 'Proyectos escolares', desc: 'Proyectos interdisciplinarios con objetivos y evaluación.', estado: 'pronto' },
    // F — Organización del aula
    { id: 'pizarra', cat: 'F', ic: '🪄', nom: 'Pizarra Mágica', desc: 'Dibuja, escribe y explica; exporta a PNG/PDF.', estado: 'listo', go: 'tic:pizarra' },
    { id: 'muro', cat: 'F', ic: '📌', nom: 'Muro Digital', desc: 'Tablero de tarjetas tipo Padlet; compártelo por un enlace.', estado: 'listo', go: 'tic:muro' },
    { id: 'temporizador', cat: 'F', ic: '⏱️', nom: 'Temporizador', desc: 'Cuenta regresiva y cronómetro gigantes para la pizarra.', estado: 'listo', go: 'tic:aula:temporizador' },
    { id: 'ruleta', cat: 'F', ic: '🎡', nom: 'Ruleta de nombres', desc: 'Elige un alumno al azar. Guarda tu lista.', estado: 'listo', go: 'tic:aula:ruleta' },
    { id: 'grupos', cat: 'F', ic: '👥', nom: 'Armar grupos', desc: 'Divide la clase en equipos al azar.', estado: 'listo', go: 'tic:aula:grupos' },
    { id: 'puntos', cat: 'F', ic: '⭐', nom: 'Puntos de la clase', desc: 'Premia con estrellitas a cada alumno (tipo ClassDojo).', estado: 'listo', go: 'tic:aula:puntos' },
    { id: 'qr_tool', cat: 'F', ic: '🔳', nom: 'Generador de QR', desc: 'Convierte un enlace o texto en un QR para proyectar o imprimir.', estado: 'listo', go: 'tic:aula:qr' },
    { id: 'lector', cat: 'F', ic: '🔊', nom: 'Lector por voz', desc: 'Escribe un texto y Libretín lo lee en voz alta.', estado: 'listo', go: 'tic:aula:lector' },
    { id: 'horarios', cat: 'F', ic: '📅', nom: 'Horarios y espacios', desc: 'Organiza horarios de aulas y turnos, detectando choques.', estado: 'pronto' },
    { id: 'asientos', cat: 'F', ic: '🪑', nom: 'Diseñador de asientos', desc: 'Distribuye a los alumnos visualmente dentro del aula.', estado: 'pronto' }
  ];
  const byId = id => TOOLS.find(t => t.id === id);

  function estilos() {
    if (document.getElementById('centro-css')) return;
    const s = document.createElement('style'); s.id = 'centro-css';
    s.textContent = `
      .ch-wrap{max-width:1040px}
      .ch-top{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:8px 0 4px}
      .ch-buscar{flex:1;min-width:180px}
      .ch-sec{margin-top:18px}
      .ch-sec h3{margin:0 0 8px}
      .ch-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:10px}
      .ch-card{position:relative;display:flex;flex-direction:column;gap:6px;padding:12px;border:1px solid var(--bd,#e2e8f0);border-radius:14px;background:var(--cs,#fff);transition:transform .08s,box-shadow .08s}
      .ch-card:hover{transform:translateY(-2px);box-shadow:0 6px 18px rgba(2,132,199,.12)}
      .ch-card .ic{font-size:30px;line-height:1}
      .ch-card b{font-size:15px}
      .ch-card small{color:var(--mut,#64748b);flex:1}
      .ch-card .ch-acc{display:flex;gap:6px;align-items:center;margin-top:4px}
      .ch-fav{position:absolute;top:8px;right:8px;cursor:pointer;font-size:18px;opacity:.5;background:none;border:none;padding:2px}
      .ch-fav.on{opacity:1}
      .ch-badge{font-size:11px;padding:2px 7px;border-radius:999px;background:#fef3c7;color:#92400e}
      .ch-chips{display:flex;gap:8px;flex-wrap:wrap}
      .ch-chip{cursor:pointer;border:1px solid var(--bd,#e2e8f0);border-radius:999px;padding:6px 12px;background:var(--cs,#fff);font-size:13px;text-decoration:none;color:inherit}
      .ch-chip .ic{margin-right:4px}
      .ch-trab{display:flex;align-items:center;gap:8px;padding:8px 10px;border:1px solid var(--bd,#e2e8f0);border-radius:10px;margin-bottom:6px}
    `;
    document.head.appendChild(s);
  }

  const aulaPref = () => { const a = (DATA && DATA.aulas) || []; return a.find(x => !x.vacacional) || a[0] || null; };

  function abrir(item) {
    if (!item || item.estado !== 'listo' || !item.go) return;
    try { CTX.api('centro/abrir', { tool: item.id }); } catch (e) {} // registra "reciente" (silencioso)
    const g = item.go;
    if (g.indexOf('tic:') === 0) { try { sessionStorage.setItem('centro_tool', g.slice(4)); } catch (e) {} location.hash = '#/tic'; return; }
    if (g.indexOf('hash:') === 0) { location.hash = g.slice(5); return; }
    if (g.indexOf('tab:') === 0) { const a = aulaPref(); if (!a) { CTX.toast('Primero crea tu aula 🙂'); location.hash = '#/inicio'; return; } location.hash = '#/aula/' + a.id + '/' + g.slice(4); return; }
  }

  async function favToggle(id, on) {
    try { await CTX.api('centro/favorito', { tool: id, on }); DATA.favoritos = on ? [id, ...DATA.favoritos.filter(x => x !== id)] : DATA.favoritos.filter(x => x !== id); pintar(); }
    catch (e) { CTX.toast('⚠️ ' + e.message); }
  }

  function libretin() {
    if (window.LIBRETIN && window.LIBRETIN.chat) window.LIBRETIN.chat({ api: CTX.api, nombre: (CTX.YO && CTX.YO.usuario && CTX.YO.usuario.nombre) || '' });
    else location.hash = '#/asistente';
  }

  function cardHTML(t) {
    const esc = CTX.esc, fav = DATA.favoritos.includes(t.id), listo = t.estado === 'listo';
    return `<div class="ch-card" data-tool="${t.id}">
      <button class="ch-fav ${fav ? 'on' : ''}" data-fav="${t.id}" title="${fav ? 'Quitar de favoritos' : 'Agregar a favoritos'}">${fav ? '⭐' : '☆'}</button>
      <div class="ic">${t.ic}</div><b>${esc(t.nom)}</b><small>${esc(t.desc)}</small>
      <div class="ch-acc">${listo
        ? `<button class="btn sm" data-abrir="${t.id}">Abrir</button>`
        : `<span class="ch-badge">🔜 Pronto</span>`}
        <button class="btn sec sm" data-lib="${t.id}" title="Pregúntale a Libretín">💬</button></div>
    </div>`;
  }

  function pintar() {
    const M = CTX._M; if (!M || !M.isConnected) return; const esc = CTX.esc;
    const f = FILTRO.trim().toLowerCase();
    const coincide = t => !f || (t.nom + ' ' + t.desc).toLowerCase().includes(f);
    const favItems = DATA.favoritos.map(byId).filter(t => t && coincide(t));
    const recItems = DATA.recientes.map(byId).filter(t => t && coincide(t) && !DATA.favoritos.includes(t.id)).slice(0, 8);
    const seccionesHTML = CATS.map(([c, titulo]) => {
      const items = TOOLS.filter(t => t.cat === c && coincide(t));
      if (!items.length) return '';
      return `<div class="ch-sec"><h3>${titulo} <small class="muted" style="font-weight:400">(${items.length})</small></h3><div class="ch-grid">${items.map(cardHTML).join('')}</div></div>`;
    }).join('');

    M.innerHTML = `<div class="ch-wrap">
      <div class="fila entre"><div><h2 style="margin:0">🧭 Centro de Herramientas</h2><small class="muted">Prepara, enseña, evalúa y acompaña — todo en un solo lugar, con Libretín.</small></div>
        <button class="btn sec sm" data-lib="tutor">💬 Pregúntale a Libretín</button></div>
      <div class="ch-top"><input class="ch-buscar" id="chBuscar" placeholder="🔎 Buscar una herramienta…" value="${esc(FILTRO)}"></div>
      ${favItems.length ? `<div class="ch-sec"><h3>⭐ Tus favoritas</h3><div class="ch-chips">${favItems.map(t => `<a class="ch-chip" data-abrir="${t.id}"><span class="ic">${t.ic}</span>${esc(t.nom)}</a>`).join('')}</div></div>` : ''}
      ${recItems.length ? `<div class="ch-sec"><h3>🕘 Recientes</h3><div class="ch-chips">${recItems.map(t => `<a class="ch-chip" data-abrir="${t.id}"><span class="ic">${t.ic}</span>${esc(t.nom)}</a>`).join('')}</div></div>` : ''}
      ${seccionesHTML || '<div class="card vacio" style="margin-top:16px">No encontré esa herramienta. Prueba con otra palabra.</div>'}
      <div class="ch-sec"><h3>🗂️ Mis trabajos <small class="muted" style="font-weight:400">(${DATA.trabajos.length})</small></h3>
        ${DATA.trabajos.length
          ? DATA.trabajos.map(w => { const t = byId(w.tool); return `<div class="ch-trab"><span>${t ? t.ic : '📄'}</span><div style="flex:1;min-width:0"><b>${esc(w.titulo)}</b> <small class="muted">${t ? esc(t.nom) : esc(w.tool)} · ${esc((w.actualizado || w.creado || '').slice(0, 10))}</small></div><button class="btn sec sm" data-borrar="${w.id}" title="Borrar">🗑</button></div>`; }).join('')
          : '<div class="card vacio">Aquí se guardarán tus trabajos del Planificador, las fichas y más herramientas de creación (en camino 🔜).</div>'}
      </div>
    </div>`;

    const buscar = M.querySelector('#chBuscar'); if (buscar) buscar.oninput = e => { FILTRO = e.target.value; const pos = e.target.selectionStart; pintar(); const b2 = M.querySelector('#chBuscar'); if (b2) { b2.focus(); try { b2.setSelectionRange(pos, pos); } catch (er) {} } };
    M.onclick = async e => {
      const ab = e.target.closest('[data-abrir]'); if (ab) return abrir(byId(ab.dataset.abrir));
      const fv = e.target.closest('[data-fav]'); if (fv) return favToggle(fv.dataset.fav, !DATA.favoritos.includes(fv.dataset.fav));
      if (e.target.closest('[data-lib]')) return libretin();
      const bo = e.target.closest('[data-borrar]'); if (bo) { if (!confirm('¿Borrar este trabajo guardado?')) return; try { await CTX.api('centro/trabajo', { borrar: +bo.dataset.borrar }); DATA.trabajos = DATA.trabajos.filter(w => w.id !== +bo.dataset.borrar); pintar(); CTX.toast('Trabajo borrado'); } catch (er) { CTX.toast('⚠️ ' + er.message); } }
    };
  }

  async function montar(M, ctx) {
    CTX = ctx; CTX._M = M; estilos();
    M.innerHTML = '<div class="card vacio">Cargando el Centro…</div>';
    try { DATA = await ctx.api('centro'); } catch (e) { M.innerHTML = `<div class="card vacio">${ctx.esc(e.message)}</div>`; return; }
    if (!M.isConnected) return;
    DATA.favoritos = DATA.favoritos || []; DATA.recientes = DATA.recientes || []; DATA.trabajos = DATA.trabajos || []; DATA.aulas = DATA.aulas || [];
    pintar();
  }

  window.CENTRO = { montar };
})();
