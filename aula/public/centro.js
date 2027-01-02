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
    { id: 'planificador', cat: 'A', ic: '🗂️', nom: 'Planificador de clases', desc: 'Plan anual, unidad didáctica o sesión del CNEB; se guarda y se imprime.', estado: 'listo', go: 'tool:planificador' },
    { id: 'fichas', cat: 'A', ic: '📄', nom: 'Generador de fichas', desc: 'Fichas de trabajo por área, grado, dificultad y cantidad, con clave de respuestas.', estado: 'listo', go: 'tool:fichas' },
    { id: 'sesion', cat: 'A', ic: '📸', nom: 'Sesión desde el libro', desc: 'Toma fotos de las páginas del libro del MINEDU y Libretín arma la sesión completa con tu estilo de enseñanza.', estado: 'listo', go: 'tool:sesion' },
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

  // Datos para la herramienta «Sesión desde el libro» (deben coincidir con herramientas.js del servidor)
  const SE_AREAS = {
    'Áreas comunes': [['mat', 'Matemática'], ['com', 'Comunicación'], ['cyt', 'Ciencia y Tecnología'], ['ps', 'Personal Social'], ['art', 'Arte y Cultura'], ['ef', 'Educación Física'], ['rel', 'Educación Religiosa']],
    'Secundaria (adicionales)': [['dpcc', 'Desarrollo Personal, Ciudadanía y Cívica'], ['cs', 'Ciencias Sociales'], ['ept', 'Educación para el Trabajo'], ['ing', 'Inglés']]
  };
  const SE_GRADOS = {
    'Primaria': ['1.er grado', '2.° grado', '3.er grado', '4.° grado', '5.° grado', '6.° grado'],
    'Secundaria': ['1.° secundaria', '2.° secundaria', '3.° secundaria', '4.° secundaria', '5.° secundaria']
  };
  const SE_ESTILOS = [
    { id: 'ludico', g: 'clasico', n: 'Lúdico', l: 'Aprende jugando' },
    { id: 'directo', g: 'clasico', n: 'Paso a paso', l: 'Simple y directo' },
    { id: 'visual', g: 'clasico', n: 'Ilustrativo', l: 'Ver para entender' },
    { id: 'narrativo', g: 'clasico', n: 'Narrativo', l: 'Un cuento lo explica' },
    { id: 'poetico', g: 'clasico', n: 'Poético', l: 'Rima y ritmo' },
    { id: 'indagacion', g: 'clasico', n: 'Indagación', l: 'Pregunta y descubre' },
    { id: 'vivencial', g: 'clasico', n: 'Vivencial', l: 'Con las manos y el entorno' },
    { id: 'dialogico', g: 'clasico', n: 'Dialógico', l: 'Preguntas que guían' },
    { id: 'singapur', g: 'moderno', n: 'Método Singapur', l: 'Concreto → pictórico → abstracto' },
    { id: 'invertida', g: 'moderno', n: 'Aula invertida', l: 'Lo ven en casa, lo trabajan en clase' },
    { id: 'gamificacion', g: 'moderno', n: 'Gamificación', l: 'Misiones, puntos y niveles' },
    { id: 'abp', g: 'moderno', n: 'Por proyectos', l: 'Un producto real para la comunidad' },
    { id: 'rutinas', g: 'moderno', n: 'Rutinas de pensamiento', l: 'Veo, pienso, me pregunto' },
    { id: 'cooperativo', g: 'moderno', n: 'Cooperativo', l: 'Roles y metas compartidas' }
  ];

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
      .ch-tabs{display:flex;gap:4px;flex-wrap:wrap;margin:12px 0 2px;border-bottom:1px solid var(--bd,#e2e8f0)}
      .ch-tab{border:none;background:none;padding:8px 12px;cursor:pointer;font-weight:700;color:var(--mut,#64748b);border-bottom:2px solid transparent;border-radius:8px 8px 0 0}
      .ch-tab:hover{background:rgba(2,132,199,.06)}
      .ch-tab.on{color:#0369a1;border-bottom-color:#0284c7}
      .ch-doc{margin-top:10px;line-height:1.55}
      .ch-doc h3,.ch-doc h4,.ch-doc h5{color:#0369a1;margin:14px 0 6px}
      .ch-doc ul{margin:6px 0 6px 18px} .ch-doc p{margin:6px 0}
      .ch-tabla{border-collapse:collapse;width:100%;margin:8px 0} .ch-tabla td{border:1px solid var(--bd,#cbd5e1);padding:5px 8px}
      .se-drop{border:2px dashed var(--bd,#cbd5e1);border-radius:14px;padding:18px;text-align:center;cursor:pointer;background:var(--cs,#fff);margin-top:4px}
      .se-drop:hover{border-color:#0284c7;background:rgba(2,132,199,.05)}
      .se-fotos{display:grid;grid-template-columns:repeat(auto-fill,minmax(84px,1fr));gap:8px;margin-top:10px}
      .se-foto{position:relative;border-radius:10px;overflow:hidden;aspect-ratio:3/4;background:#f1f5f9;border:1px solid var(--bd,#e2e8f0)}
      .se-foto img{width:100%;height:100%;object-fit:cover;display:block}
      .se-foto button{position:absolute;top:3px;right:3px;border:none;background:rgba(15,23,42,.65);color:#fff;border-radius:999px;width:22px;height:22px;cursor:pointer;line-height:1;font-size:12px}
      .se-grp{font-size:12px;font-weight:700;color:#0369a1;margin:10px 0 2px}
      .se-estilos{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px}
      .se-est{border:1px solid var(--bd,#e2e8f0);border-radius:12px;padding:8px 10px;cursor:pointer;background:var(--cs,#fff)}
      .se-est.on{border-color:#0284c7;box-shadow:0 0 0 2px rgba(2,132,199,.25)}
      .se-est b{display:block;font-size:13px} .se-est small{color:var(--mut,#64748b);font-size:11px}
      .se-docs{display:flex;flex-direction:column;gap:6px;margin-top:8px}
      .se-docf{display:flex;align-items:center;gap:8px;border:1px solid var(--bd,#e2e8f0);border-radius:10px;padding:6px 10px;font-size:13px;background:var(--cs2,#fff)}
      .se-docf .nm{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .se-docf .meta{color:var(--mut,#64748b);font-size:12px;white-space:nowrap}
      .se-docf button{border:none;background:none;color:var(--mut,#64748b);font-size:14px;cursor:pointer;padding:0 2px}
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
    if (g.indexOf('tool:') === 0) { const id = g.slice(5); if (id === 'sesion') { sesionForm(); } else { herrForm(id); } return; }
  }

  // --- Markdown muy simple (seguro): escapa HTML y aplica títulos, negritas, listas y tablas ---
  function md(src) {
    const esc = CTX.esc; let t = esc(String(src || ''));
    const lineas = t.split('\n'); const out = []; let enLista = false, enTabla = false;
    const cerrar = () => { if (enLista) { out.push('</ul>'); enLista = false; } if (enTabla) { out.push('</table>'); enTabla = false; } };
    for (let ln of lineas) {
      let l = ln.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener" style="color:#0369a1;font-weight:700">$1 ↗</a>'); // enlaces (solo http/https)
      if (/^\s*([-*_=])\1{2,}\s*$/.test(ln)) { cerrar(); out.push('<hr style="border:0;border-top:1px solid #cbd5e1;margin:10px 0">'); continue; } // separador suelto (--- *** ___) → línea limpia, no texto
      if (/^\s*#{1,6}\s+/.test(l)) { cerrar(); const n = (l.match(/^\s*#+/)[0].trim().length); out.push(`<h${Math.min(n + 2, 5)}>${l.replace(/^\s*#+\s+/, '')}</h${Math.min(n + 2, 5)}>`); continue; }
      if (/^\s*\|.*\|\s*$/.test(ln)) { if (/^\s*\|[\s:|-]+\|\s*$/.test(ln)) continue; if (!enTabla) { if (enLista) { out.push('</ul>'); enLista = false; } out.push('<table class="ch-tabla">'); enTabla = true; } const cel = l.trim().replace(/^\||\|$/g, '').split('|').map(c => `<td>${c.trim()}</td>`).join(''); out.push('<tr>' + cel + '</tr>'); continue; }
      if (/^\s*[-*]\s+/.test(l)) { if (enTabla) { out.push('</table>'); enTabla = false; } if (!enLista) { out.push('<ul>'); enLista = true; } out.push('<li>' + l.replace(/^\s*[-*]\s+/, '') + '</li>'); continue; }
      cerrar(); if (l.trim() === '') out.push(''); else out.push('<p>' + l + '</p>');
    }
    cerrar(); return out.join('\n');
  }
  // Si la IA se quedó sin cupo COMPARTIDO, mostramos un botón para conectar la clave gratis del docente
  // (en vez de un toast que se va). Es la clave para que ProfeTok escale: cada docente con su propio cupo.
  function avisoIA(msg, cont) {
    const m = String(msg || '');
    if (!/Mis IA|Mi asistente/i.test(m)) { CTX.toast('⚠️ ' + m); return; }
    if (!cont) { CTX.toast('⚡ ' + m); return; }
    let box = cont.querySelector('#iaAviso'); if (!box) { box = document.createElement('div'); box.id = 'iaAviso'; cont.appendChild(box); }
    box.innerHTML = '<div class="card" style="border:2px solid #f59e0b;background:#fffbeb;margin-top:10px"><b>⚡ ' + CTX.esc(m) + '</b><div style="margin-top:10px"><a class="btn" href="#/asistente">🔌 Conectar mi IA gratis</a></div><p class="small muted" style="margin:8px 0 0">Google Gemini te da un cupo gratis grande cada día por cada cuenta. Con tu propia clave ya no dependes del cupo compartido.</p></div>';
    box.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  const HERR = {
    planificador: {
      ic: '🗂️', nom: 'Planificador de clases', api: 'herr/plan', btn: '✨ Armar con Libretín',
      campos: m => `<label>¿Qué quieres planificar?</label><select name="tipo"><option value="sesion">📝 Sesión de aprendizaje</option><option value="unidad">📚 Unidad didáctica</option><option value="anual">🗓️ Programación anual</option></select>
        <div class="grid g2"><div><label>Nivel</label><select name="nivel"><option value="">—</option><option>inicial</option><option>primaria</option><option>secundaria</option></select></div><div><label>Grado</label><input name="grado" placeholder="Ej: 3.°"></div></div>
        <div class="grid g2"><div><label>Área / curso</label><input name="area" placeholder="Ej: Comunicación"></div><div><label>Bimestre / duración</label><input name="bimestre" placeholder="Ej: II bimestre"></div></div>
        <label>Tema o situación significativa</label><textarea name="tema" rows="3" required placeholder="Ej: El agua, un recurso que debemos cuidar en mi comunidad"></textarea>
        <label>Consideraciones (opcional)</label><input name="extra" placeholder="Ej: aula multigrado, 45 minutos, con pocos materiales">`
    },
    fichas: {
      ic: '📄', nom: 'Generador de fichas', api: 'herr/ficha', btn: '✨ Crear ficha con Libretín',
      campos: m => `<div class="grid g2"><div><label>Tipo de ficha</label><select name="tipo"><option value="lectura">📖 Comprensión lectora</option><option value="matematica">➗ Matemática</option><option value="comunicacion">✏️ Comunicación</option><option value="ciencia">🔬 Ciencia y Tecnología</option><option value="historia">🏛️ Personal Social / Historia</option><option value="ingles">💬 Inglés</option><option value="razonamiento">🧩 Razonamiento</option><option value="practica">🛠️ Actividades prácticas</option></select></div><div><label>Grado</label><input name="grado" placeholder="Ej: 4.°"></div></div>
        <div class="grid g2"><div><label>Dificultad</label><select name="dificultad"><option value="facil">Fácil (refuerzo)</option><option value="media" selected>Intermedia</option><option value="dificil">Desafiante</option></select></div><div><label>N.° de ejercicios</label><input name="cantidad" type="number" min="3" max="20" value="6"></div></div>
        <label>Tema</label><input name="tema" required placeholder="Ej: fracciones equivalentes">`
    },
    sesion: { ic: '📸', nom: 'Sesión desde el libro' }
  };

  // Achica una imagen (desde un File) a JPEG data-URL: baja peso para enviarla a la IA sin saturar.
  function achicar(file, max) {
    max = max || 1200;
    return new Promise((resolve, reject) => {
      const fr = new FileReader();
      fr.onerror = () => reject(new Error('No se pudo leer la foto.'));
      fr.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('Esa foto no se pudo abrir.'));
        img.onload = () => {
          let { width: w, height: h } = img;
          if (w > max || h > max) { const r = Math.min(max / w, max / h); w = Math.round(w * r); h = Math.round(h * r); }
          const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
          cv.getContext('2d').drawImage(img, 0, 0, w, h);
          try { resolve(cv.toDataURL('image/jpeg', 0.68)); } catch (e) { reject(new Error('No se pudo procesar la foto.')); }
        };
        img.src = fr.result;
      };
      fr.readAsDataURL(file);
    });
  }

  // Carga perezosa de las librerías locales (sin depender de un CDN): solo al abrir un PDF o Word.
  function cargarScript(src) { return new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => no(new Error('No se pudo cargar la herramienta de lectura. Revisa tu conexión.')); document.head.appendChild(s); }); }
  let _pdfjs = null, _mammoth = null;
  async function pdfLib() { if (_pdfjs) return _pdfjs; await cargarScript('/vendor/pdf.min.js?v=1'); _pdfjs = window.pdfjsLib; _pdfjs.GlobalWorkerOptions.workerSrc = '/vendor/pdf.worker.min.js?v=1'; return _pdfjs; }
  async function mammothLib() { if (_mammoth) return _mammoth; await cargarScript('/vendor/mammoth.browser.min.js?v=1'); _mammoth = window.mammoth; return _mammoth; }
  // Convierte las páginas de un PDF en imágenes JPEG (data-URL), respetando el tope de imágenes.
  async function pdfAImagenes(file, tope, yaHay) {
    const lib = await pdfLib();
    const pdf = await lib.getDocument({ data: await file.arrayBuffer() }).promise;
    const urls = [];
    for (let p = 1; p <= pdf.numPages; p++) {
      if (yaHay + urls.length >= tope) break;
      const page = await pdf.getPage(p);
      const base = page.getViewport({ scale: 1 });
      const scale = Math.min(1600 / base.width, 2.2) || 1.5;
      const vp = page.getViewport({ scale: scale > 0 ? scale : 1.5 });
      const cv = document.createElement('canvas'); cv.width = Math.round(vp.width); cv.height = Math.round(vp.height);
      await page.render({ canvasContext: cv.getContext('2d'), viewport: vp }).promise;
      urls.push(cv.toDataURL('image/jpeg', 0.7));
    }
    return { urls, total: pdf.numPages };
  }
  // Saca el TEXTO de un PDF (si lo tiene). Mandar texto a la IA es más barato y exacto que mandar la página como imagen.
  // Devuelve '' cuando el PDF es un escaneo (sin capa de texto): ahí sí conviene procesarlo como imagen.
  async function pdfTexto(file) {
    const lib = await pdfLib();
    const pdf = await lib.getDocument({ data: await file.arrayBuffer() }).promise;
    const tope = Math.min(pdf.numPages, 20); let txt = '';
    for (let p = 1; p <= tope; p++) {
      const page = await pdf.getPage(p);
      const c = await page.getTextContent();
      const linea = c.items.map(it => it.str).join(' ').replace(/[ \t]+/g, ' ').trim();
      if (linea) txt += (txt ? '\n\n' : '') + '— p. ' + p + ' —\n' + linea;
    }
    return txt.trim();
  }

  // Herramienta «Sesión desde el libro»: sube fotos / PDF / Word del MINEDU + estilo → sesión completa.
  function sesionForm() {
    const M = CTX._M; if (!M) return; const esc = CTX.esc;
    try { CTX.api('centro/abrir', { tool: 'sesion' }); } catch (e) {}
    const TOPE = 8;
    const fotos = [], textos = []; let estilo = 'ludico';
    const grupos = [['clasico', '📘 Métodos de siempre'], ['moderno', '🚀 Métodos actuales']];
    const estilosHTML = grupos.map(([g, tit]) => `<div class="se-grp">${tit}</div><div class="se-estilos">${SE_ESTILOS.filter(e => e.g === g).map(e => `<div class="se-est${e.id === estilo ? ' on' : ''}" data-est="${e.id}"><b>${esc(e.n)}</b><small>${esc(e.l)}</small></div>`).join('')}</div>`).join('');
    M.innerHTML = `<div class="ch-wrap"><div class="fila" style="gap:8px;align-items:center"><button class="btn sec sm" data-volver>← Centro</button><h2 style="margin:0">📸 Sesión desde el libro</h2></div>
      <div class="card" style="margin-top:12px"><p class="muted" style="margin:0 0 10px">Sube las páginas del libro o cuaderno de trabajo del MINEDU (fotos, <b>PDF</b> o <b>Word/texto</b>) y Libretín arma la sesión de aprendizaje con tu estilo. <b>Solo se usa el contenido del libro</b> — nunca datos ni fotos de los alumnos — y no se guarda.</p>
      <form id="seForm">
        <label>Páginas del libro <small class="muted">(fotos, PDF o documentos; hasta ${TOPE} páginas de imagen) — opcional si escribes un tema abajo</small></label>
        <div class="se-drop" id="seDrop">📎 <b>Toca para agregar archivos</b><div class="muted" style="font-size:12px">Fotos, PDF o Word/texto. De cada PDF se toman las páginas como imágenes.</div></div>
        <input type="file" id="seFile" accept="image/*,application/pdf,.pdf,.docx,.doc,.txt,.md,.csv,.rtf" multiple hidden>
        <div class="se-fotos" id="seGrid"></div>
        <div class="se-docs" id="seDocs"></div>
        <div class="muted" style="text-align:center;font-weight:700;margin:12px 0 6px">— o —</div>
        <label>✨ Genérala automática <small class="muted">(¿sin el libro a la mano? escribe el tema y Libretín la arma solo)</small></label>
        <input name="tema" id="seTema" placeholder="Ej: La suma de fracciones · El discurso persuasivo · El sistema solar" maxlength="200">
        <div class="grid g2" style="margin-top:10px"><div><label>Grado</label><select name="grado">${Object.entries(SE_GRADOS).map(([grupo, arr]) => `<optgroup label="${grupo}">${arr.map(g => `<option${g === '3.er grado' ? ' selected' : ''}>${g}</option>`).join('')}</optgroup>`).join('')}</select></div>
          <div><label>Área</label><select name="area">${Object.entries(SE_AREAS).map(([grupo, arr]) => `<optgroup label="${grupo}">${arr.map(a => `<option value="${a[0]}">${esc(a[1])}</option>`).join('')}</optgroup>`).join('')}</select></div></div>
        <div class="grid g2"><div><label>Duración (minutos)</label><select name="duracion"><option>45</option><option>60</option><option selected>90</option><option>120</option></select></div>
          <div><label>Contexto del aula <small class="muted">(opcional)</small></label><input name="contexto" placeholder="Ej: aula multigrado, pocos materiales"></div></div>
        <label style="margin-top:4px">Estilo de enseñanza</label>${estilosHTML}
        <div class="fila" style="margin-top:12px"><button class="btn" type="submit">✨ Armar sesión con Libretín</button></div>
      </form></div><div id="chOut"></div></div>`;
    M.querySelector('[data-volver]').onclick = volver;
    const grid = M.querySelector('#seGrid'), docsBox = M.querySelector('#seDocs'), file = M.querySelector('#seFile'), drop = M.querySelector('#seDrop');
    const pinta = () => {
      grid.innerHTML = fotos.map((f, i) => `<div class="se-foto"><img src="${f}"><button type="button" data-quita="${i}" title="Quitar">✕</button></div>`).join('');
      grid.querySelectorAll('[data-quita]').forEach(b => b.onclick = () => { fotos.splice(+b.dataset.quita, 1); pinta(); });
      docsBox.innerHTML = textos.map((d, i) => `<div class="se-docf"><span>📄</span><span class="nm">${esc(d.name)}</span><span class="meta">${(Math.round(d.text.length / 100) / 10)} mil car.</span><button type="button" data-doc="${i}" title="Quitar">✕</button></div>`).join('');
      docsBox.querySelectorAll('[data-doc]').forEach(b => b.onclick = () => { textos.splice(+b.dataset.doc, 1); pinta(); });
    };
    drop.onclick = () => file.click();
    file.onchange = async () => {
      const sel = Array.from(file.files || []); file.value = '';
      for (const f of sel) {
        const name = (f.name || '').toLowerCase(), type = f.type || '';
        try {
          if (/^image\//.test(type)) { if (fotos.length >= TOPE) { CTX.toast('Máximo ' + TOPE + ' páginas de imagen.'); break; } fotos.push(await achicar(f)); }
          else if (type === 'application/pdf' || name.endsWith('.pdf')) {
            CTX.toast('Leyendo el PDF…');
            let txt = ''; try { txt = await pdfTexto(f); } catch (e) {}
            // ¿Trae texto de verdad (no un escaneo)? Entonces va como texto: más rápido y más económico.
            const neto = txt.replace(/—\s*p\.\s*\d+\s*—/g, '').replace(/\s/g, '').length;
            if (neto >= 200 && textos.length < 6) {
              textos.push({ name: f.name || 'documento.pdf', text: txt.slice(0, 16000) });
              CTX.toast('📄 Leí el texto del PDF (más rápido y económico para la IA).');
            } else {
              const { urls, total } = await pdfAImagenes(f, TOPE, fotos.length);
              urls.forEach(u => fotos.push(u));
              if (total > urls.length) CTX.toast('El PDF tiene más páginas que el máximo (' + TOPE + '). Tomé las primeras.');
            }
          }
          else if (name.endsWith('.docx') || name.endsWith('.doc') || /wordprocessing|msword/.test(type)) {
            if (textos.length >= 6) { CTX.toast('Máximo 6 documentos de texto.'); continue; }
            CTX.toast('Leyendo el documento…');
            const res = await (await mammothLib()).extractRawText({ arrayBuffer: await f.arrayBuffer() });
            const t = (res && res.value || '').trim();
            if (t) textos.push({ name: f.name || 'documento.docx', text: t.slice(0, 16000) }); else CTX.toast('Ese Word no tenía texto legible.');
          }
          else if (/^text\//.test(type) || /\.(txt|md|csv|rtf|tsv)$/.test(name)) {
            if (textos.length >= 6) { CTX.toast('Máximo 6 documentos de texto.'); continue; }
            const t = (await f.text()).trim();
            if (t) textos.push({ name: f.name || 'texto.txt', text: t.slice(0, 16000) }); else CTX.toast('Ese archivo estaba vacío.');
          }
          else CTX.toast('Formato no admitido: ' + (f.name || 'archivo') + '. Usa fotos, PDF, Word o texto.');
        } catch (e) { CTX.toast('⚠️ No se pudo leer ' + (f.name || 'el archivo') + ': ' + (e.message || e)); }
      }
      pinta();
    };
    M.querySelectorAll('[data-est]').forEach(el => el.onclick = () => { estilo = el.dataset.est; M.querySelectorAll('[data-est]').forEach(x => x.classList.toggle('on', x.dataset.est === estilo)); });
    M.querySelector('#seForm').onsubmit = async e => {
      e.preventDefault();
      const tema = (M.querySelector('#seTema')?.value || '').trim();
      if (!fotos.length && !textos.length && !tema) { CTX.toast('Sube el libro (fotos/PDF) o escribe un tema para generarla automática 🙂'); return; }
      if (fotos.reduce((n, f) => n + f.length, 0) + textos.reduce((n, d) => n + d.text.length, 0) > 3600000) { CTX.toast('El contenido pesa demasiado junto. Quita algo o usa menos páginas 🙂'); return; }
      const fd = new FormData(e.target), datos = { fotos, textos, estilo }; fd.forEach((v, k) => datos[k] = v);
      const auto = !fotos.length && !textos.length; // sin libro = modo automático (solo con el tema)
      const btn = e.target.querySelector('button[type=submit]'); const t0 = btn.textContent; btn.disabled = true; btn.textContent = auto ? '⏳ Libretín está armando la sesión…' : '⏳ Leyendo el libro y armando la sesión…';
      const prog = window.progresoIA && window.progresoIA(btn.parentNode, { estimado: 45 }); // leer fotos + armar sesión tarda más
      try {
        const r = await CTX.api('herr/sesion', datos);
        if (r.aviso) { prog && prog.fin(false); CTX.toast(r.aviso); return; }
        if (!r.sesion) { prog && prog.fin(false); CTX.toast('No se pudo generar. Intenta con fotos más nítidas.'); return; }
        prog && prog.fin(true);
        const sx = r.sesion; sx._grado = datos.grado || ''; sx._area = datos.area || ''; sx._fotos = (fotos || []).slice(0, 8); // las fotos del libro que subió: se reusan en Apoyo visual sin gastar IA
        herrResultado('sesion', sx.titulo || 'Sesión de aprendizaje', sesionMarkdown(sx), null, sx);
      } catch (er) { prog && prog.fin(false); avisoIA(er.message, M); }
      finally { btn.disabled = false; btn.textContent = t0; }
    };
  }

  // Divide la sesión (JSON) en pestañas (Sesión · Guía del docente · Apoyo visual · Fuentes). Cada una devuelve su Markdown.
  function sesionTabs(s) {
    s = s || {}; const L = s.libro || {}, g = s.guia || {}, v = s.visual || {}, o = v.organizador || {};
    const li = a => (Array.isArray(a) ? a : []).filter(x => x && String(x).trim()).map(x => '- ' + x).join('\n');
    const A = []; // Sesión
    A.push('# ' + (s.titulo || 'Sesión de aprendizaje'));
    A.push(`**Área:** ${s.area || '—'} · **Grado:** ${s.grado || '—'} · **Duración:** ${s.duracion || '—'} min`);
    if (s.tema) A.push(s.tema);
    A.push('## 📘 Del libro del MINEDU');
    if (L.resumen) A.push(L.resumen);
    if (L.paginas && L.paginas.length) A.push(li(L.paginas));
    if (L.advertencias) A.push('**Nota:** ' + L.advertencias);
    A.push('## 🎯 Propósito y evaluación');
    if (s.proposito) A.push('**Propósito de aprendizaje:** ' + s.proposito);
    if (s.competencia) A.push('**Competencia:** ' + s.competencia);
    if (s.capacidades && s.capacidades.length) A.push('**Capacidades:**\n' + li(s.capacidades));
    if (s.desempeno) A.push('**Desempeño:** ' + s.desempeno);
    if (s.criterios && s.criterios.length) A.push('**Criterios de evaluación:**\n' + li(s.criterios));
    if (s.evidencia) A.push('**Evidencia:** ' + s.evidencia);
    if (s.instrumento) A.push('**Instrumento:** ' + s.instrumento);
    if ((s.antes && s.antes.length) || (s.materiales && s.materiales.length)) {
      A.push('## 🧰 Antes de la sesión');
      if (s.antes && s.antes.length) A.push(li(s.antes));
      if (s.materiales && s.materiales.length) A.push('**Materiales:** ' + s.materiales.join(', '));
    }
    A.push('## ⏱️ Momentos de la sesión');
    (s.momentos || []).forEach(m => { A.push(`### ${m.fase || 'Momento'} (${m.minutos || 0} min)`); if (m.actividades && m.actividades.length) A.push(li(m.actividades)); });
    const G = ['## 👩‍🏫 Guía del docente']; // Guía
    if (g.idea_clave) G.push('**Idea clave:** ' + g.idea_clave);
    if (g.explicacion) G.push(g.explicacion);
    if (g.preguntas && g.preguntas.length) G.push('**Preguntas para la clase:**\n' + li(g.preguntas));
    if (g.errores && g.errores.length) G.push('**Errores frecuentes y cómo corregirlos:**\n' + g.errores.map(x => `- **${x.error}** → ${x.correccion}`).join('\n'));
    if (g.adaptaciones && g.adaptaciones.length) G.push('**Adaptaciones (distintos ritmos y NEE):**\n' + li(g.adaptaciones));
    if (g.consejo_estilo) G.push('**Consejo para este estilo:** ' + g.consejo_estilo);
    const V = ['## 🖼️ Apoyo visual']; // Apoyo visual
    if (v.pizarra && v.pizarra.length) V.push('**En la pizarra:**\n' + li(v.pizarra));
    if (o.centro || (o.ramas && o.ramas.length)) { V.push('**Organizador visual' + (o.centro ? ' — ' + o.centro : '') + ':**'); if (o.ramas && o.ramas.length) V.push(o.ramas.map(r => `- **${r.titulo}:** ${r.detalle}`).join('\n')); }
    if (v.imagenes && v.imagenes.length) V.push('**Imágenes para mostrar o dibujar:**\n' + li(v.imagenes));
    if (v.recurso) V.push('**Recurso sugerido:** ' + v.recurso);
    const fi = s.ficha || {}; const D = ['## 📄 Ficha del alumno']; // Ficha de trabajo para imprimir
    if (fi.titulo) D.push('### ' + fi.titulo);
    D.push('**Nombre:** ________________________  **Grado:** ' + (s.grado || '______') + '  **Fecha:** ____________');
    if (fi.indicaciones) D.push('_' + fi.indicaciones + '_');
    if (fi.actividades && fi.actividades.length) fi.actividades.forEach((a, i) => {
      D.push(`**${i + 1}.** ${a.consigna}${a.ayuda ? '\n\n💡 _' + a.ayuda + '_' : ''}\n\n___________________________________________\n\n___________________________________________`);
    });
    // 📺 Videos del tema: enlaces de BÚSQUEDA en YouTube (siempre reales; no inventamos videos concretos que no existen).
    const temaVid = String(s.tema || s.titulo || '').trim();
    let Vid = null;
    if (temaVid) {
      const yt = qq => 'https://www.youtube.com/results?search_query=' + encodeURIComponent(qq);
      const gr = s.grado ? ' ' + s.grado : '', ar = s.area ? ' ' + s.area : '';
      Vid = ['## 📺 Videos del tema',
        '_Toca un enlace y se abre YouTube con videos del tema; elige el que mejor te sirva para la clase._',
        '- 🎬 [Explicación del tema](' + yt(temaVid + ' explicación') + ')',
        '- 👩‍🏫 [Clase para ' + (s.grado || 'tu grado') + '](' + yt(temaVid + gr + ar) + ')',
        '- 🧪 [Documental o resumen](' + yt(temaVid + ' documental resumen') + ')',
        '- 🎵 [Para niños (dinámico)](' + yt(temaVid + ' para niños') + ')'];
    }
    const F = ['## 📚 Fuentes (MINEDU)']; // Fuentes
    if (s.fuentes && s.fuentes.length) F.push(s.fuentes.map(f => `- **${f.titulo}**${f.detalle ? ' — ' + f.detalle : ''}`).join('\n')); else F.push('_Sin fuentes citadas._');
    // Solo mostramos una pestaña si tiene contenido real (más que su título); así nunca sale una pestaña vacía.
    const tabs = [{ id: 'sesion', label: '📝 Sesión', md: A.join('\n\n') }];
    if (G.length > 1) tabs.push({ id: 'guia', label: '👩‍🏫 Guía del docente', md: G.join('\n\n') });
    if (V.length > 1 || (s._fotos && s._fotos.length)) tabs.push({ id: 'visual', label: '🖼️ Apoyo visual', md: V.join('\n\n') });
    if (fi.actividades && fi.actividades.length) tabs.push({ id: 'ficha', label: '📄 Ficha del alumno', md: D.join('\n\n') });
    if (Vid) tabs.push({ id: 'videos', label: '📺 Videos del tema', md: Vid.join('\n\n') });
    if (s.fuentes && s.fuentes.length) tabs.push({ id: 'fuentes', label: '📚 Fuentes', md: F.join('\n\n') });
    return tabs;
  }
  // Documento completo (para guardar, copiar, imprimir y Word): une todas las pestañas.
  function sesionMarkdown(s) { return sesionTabs(s).map(t => t.md).join('\n\n'); }
  // 📄 Descarga como Word (.doc): un HTML con cabecera de Office; Word lo abre como documento editable, sin librerías ni costo.
  function descargarWord(titulo, htmlInterno) {
    const esc = CTX.esc, t = esc(titulo || 'Documento');
    const html = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40"><head><meta charset="utf-8"><title>${t}</title><style>body{font-family:Calibri,Arial,sans-serif;color:#1e293b;line-height:1.5}h1{font-size:18pt;color:#0369a1}h3,h4,h5{color:#0369a1}table{border-collapse:collapse}td{border:1px solid #94a3b8;padding:4px 8px}</style></head><body><h1>${t}</h1>${htmlInterno}</body></html>`;
    const blob = new Blob(['﻿', html], { type: 'application/msword' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
    a.download = (titulo || 'documento').replace(/[^\w\sáéíóúñ-]+/gi, '').trim().slice(0, 60) + '.doc';
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 3000);
  }
  // 🖼️ Genera con la IA (Gemini del docente) las imágenes del apoyo visual descritas en la sesión.
  function montarImagenes(docEl, s) {
    if (docEl.querySelector('#imgWrap')) return; // ya montado en esta pestaña
    const imgs = ((s.visual && s.visual.imagenes) || []).filter(x => x && String(x).trim()).slice(0, 4);
    // 📖 Fotos del libro que el docente subió: se reusan como apoyo visual SIN gastar nada de IA.
    const fotos = ((s && s._fotos) || []).filter(x => typeof x === 'string' && x.startsWith('data:image')).slice(0, 8);
    if (!imgs.length && !fotos.length) return;
    const wrap = document.createElement('div'); wrap.id = 'imgWrap'; wrap.style.marginTop = '12px';
    const libroHtml = fotos.length ? '<div style="margin-bottom:10px"><b>📖 Imágenes del libro</b> <span class="small" style="color:#16a34a">· gratis, sin gastar IA</span><p class="small muted" style="margin:2px 0 6px">Son las páginas que subiste; úsalas tal cual para proyectar o imprimir.</p><div class="se-fotos">' + fotos.map((f, i) => '<div class="se-foto" style="position:relative;aspect-ratio:3/4"><img src="' + f + '" title="Página del libro ' + (i + 1) + '"><a href="' + f + '" download="pagina-libro-' + (i + 1) + '.jpg" title="Descargar" style="position:absolute;bottom:3px;right:3px;background:rgba(15,23,42,.65);color:#fff;border-radius:999px;width:22px;height:22px;display:grid;place-items:center;text-decoration:none;font-size:12px">⬇</a></div>').join('') + '</div></div>' : '';
    const genHtml = imgs.length ? '<details ' + (fotos.length ? '' : 'open') + '><summary class="small" style="cursor:pointer;margin-top:4px"><b>🖼️ ¿Quieres además ilustraciones nuevas con IA?</b> <span class="muted">(usa tu cupo gratis de Gemini)</span></summary><button class="btn sm" id="imgGen" style="margin-top:8px">🖼️ Crear las imágenes con mi Gemini</button><p class="small muted" style="margin:4px 0 0">Si no la tienes conectada, hazlo en «🤖 Mi asistente». No se envían datos de alumnos.</p><div id="imgBox" class="se-fotos" style="margin-top:8px"></div></details>' : '';
    wrap.innerHTML = libroHtml + genHtml;
    docEl.appendChild(wrap);
    const gBtn = wrap.querySelector('#imgGen');
    if (gBtn) gBtn.onclick = async () => {
      const btn = wrap.querySelector('#imgGen'), box = wrap.querySelector('#imgBox'); btn.disabled = true; box.innerHTML = '';
      for (let i = 0; i < imgs.length; i++) {
        btn.textContent = `⏳ Creando ${i + 1}/${imgs.length}…`;
        const prompt = 'Ilustración educativa clara y amigable para mostrar en clase, colores agradables, sin ningún texto escrito dentro de la imagen: ' + imgs[i];
        try {
          const r = await CTX.api('tic/imagen-ia', { prompt, w: 1024, h: 768 });
          if (r && r.img) {
            const fig = document.createElement('div'); fig.className = 'se-foto'; fig.style.aspectRatio = '4/3';
            fig.innerHTML = `<img src="${r.img}" title="${CTX.esc(imgs[i])}">`;
            const a = document.createElement('a'); a.href = r.img; a.download = 'apoyo-visual-' + (i + 1) + '.jpg'; a.textContent = '⬇'; a.title = 'Descargar'; a.style.cssText = 'position:absolute;bottom:3px;right:3px;background:rgba(15,23,42,.65);color:#fff;border-radius:999px;width:22px;height:22px;display:grid;place-items:center;text-decoration:none;font-size:12px';
            fig.appendChild(a); box.appendChild(fig);
          } else if (r && r.aviso) { CTX.toast(r.aviso); break; }
          else { CTX.toast('No se pudo crear la imagen ' + (i + 1) + '.'); }
        } catch (e) { CTX.toast('⚠️ ' + e.message); break; }
      }
      btn.disabled = false; btn.textContent = '🖼️ Crear las imágenes con mi Gemini';
    };
  }

  function volver() { pintar(); }

  // El Planificador tiene su propia pantalla en cadena (plan.js): año → unidad → sesión.
  function planVista() {
    try { CTX.api('centro/abrir', { tool: 'planificador' }); } catch (e) {}
    window.PLAN.montar(CTX._M, { api: CTX.api, esc: CTX.esc, toast: CTX.toast, volver, avisoIA, imprimir: (t, x) => imprimir(t, md(x)), word: (t, x) => descargarWord(t, md(x)),
      abrir: (id, titulo, texto) => { if (!DATA.trabajos.some(w => w.id === id)) DATA.trabajos = [{ id, tool: 'planificador', titulo, creado: '', actualizado: new Date().toISOString() }, ...DATA.trabajos]; herrResultado('planificador', titulo, texto, id); } });
  }

  function herrForm(id, prefill) {
    const H = HERR[id]; if (!H) return; const M = CTX._M; if (!M) return;
    if (id === 'planificador' && window.PLAN) return planVista();
    try { CTX.api('centro/abrir', { tool: id }); } catch (e) {}
    M.innerHTML = `<div class="ch-wrap"><div class="fila" style="gap:8px;align-items:center"><button class="btn sec sm" data-volver>← Centro</button><h2 style="margin:0">${H.ic} ${CTX.esc(H.nom)}</h2></div>
      <div class="card" style="margin-top:12px"><form id="chForm">${H.campos()}<div class="fila" style="margin-top:12px"><button class="btn">${H.btn}</button></div></form></div>
      <div id="chOut"></div></div>`;
    M.querySelector('[data-volver]').onclick = volver;
    M.querySelector('#chForm').onsubmit = async e => {
      e.preventDefault(); const btn = e.target.querySelector('button'); const datos = {}; new FormData(e.target).forEach((v, k) => datos[k] = v);
      const txt0 = btn.textContent; btn.disabled = true; btn.textContent = '⏳ Libretín está trabajando…';
      const prog = window.progresoIA && window.progresoIA(M.querySelector('#chOut') || btn.parentNode, { estimado: 30 });
      try { const r = await CTX.api(H.api, datos); prog && prog.fin(!r.aviso); if (r.aviso) { CTX.toast(r.aviso); }
        if (r.texto) { let titulo = datos.tema || H.nom; const et = id === 'planificador' ? ({ sesion: 'Sesión de aprendizaje', unidad: 'Unidad didáctica', anual: 'Programación anual' })[datos.tipo] : ''; if (et) titulo = et + ' — ' + titulo; herrResultado(id, titulo, r.texto); }
        else if (!r.aviso) CTX.toast('No se pudo generar. Intenta de nuevo.'); }
      catch (er) { prog && prog.fin(false); avisoIA(er.message, M.querySelector('#chOut')); }
      finally { btn.disabled = false; btn.textContent = txt0; }
    };
    if (prefill) Object.entries(prefill).forEach(([k, v]) => { const el = M.querySelector('#chForm [name="' + k + '"]'); if (el && v) el.value = v; });
  }

  // Muestra el resultado (recién generado o un trabajo guardado) con imprimir/copiar/guardar.
  function herrResultado(tool, titulo, texto, savedId, sdata) {
    const H = HERR[tool] || { ic: '📄', nom: 'Trabajo' }; const M = CTX._M; if (!M) return; const esc = CTX.esc;
    let out = M.querySelector('#chOut'); if (!out) { M.innerHTML = `<div class="ch-wrap"><div class="fila" style="gap:8px;align-items:center"><button class="btn sec sm" data-volver>← Centro</button><h2 style="margin:0">${H.ic} ${esc(H.nom)}</h2></div><div id="chOut"></div></div>`; M.querySelector('[data-volver]').onclick = volver; out = M.querySelector('#chOut'); }
    const tabs = (tool === 'sesion' && sdata) ? sesionTabs(sdata) : null;
    const docHTML = md(texto); // documento completo: lo usan Imprimir, Word y Copiar aunque haya pestañas
    // Para la sesión (con pestañas y apoyo visual) guardamos TODO el objeto, así al reabrirla vuelve igualita.
    const datosGuardar = sdata ? JSON.stringify({ _pt: 1, md: texto, sdata: { ...sdata, _fotos: undefined } }) : texto; // sin las fotos del libro (pesan mucho); el documento queda completo igual
    let sid = savedId || null;
    out.innerHTML = `<div class="card" style="margin-top:12px"><div class="fila entre" style="gap:8px;flex-wrap:wrap"><input id="chTit" value="${esc(titulo).slice(0, 120)}" style="flex:1;min-width:160px;font-weight:700"><div class="fila" style="gap:6px"><span id="chSave" class="small muted" style="align-self:center">💾 Guardando…</span><button class="btn sm" data-guardar style="display:none">💾 Guardar</button><button class="btn sec sm" data-imprimir>🖨️ Imprimir</button><button class="btn sec sm" data-word>📄 Word</button><button class="btn sec sm" data-copiar>📋 Copiar</button></div></div>
      ${tabs ? `<div class="ch-tabs">${tabs.map((t, i) => `<button class="ch-tab${i === 0 ? ' on' : ''}" data-tab="${i}">${t.label}</button>`).join('')}</div>` : ''}
      <div id="chDoc" class="ch-doc">${tabs ? md(tabs[0].md) : docHTML}</div></div>`;
    out.scrollIntoView({ behavior: 'smooth', block: 'start' });
    if (tabs) { const docEl = out.querySelector('#chDoc'); out.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { const i = +b.dataset.tab; out.querySelectorAll('[data-tab]').forEach(x => x.classList.toggle('on', x === b)); docEl.innerHTML = md(tabs[i].md); if (tabs[i].id === 'visual') montarImagenes(docEl, sdata); }); }
    const estado = (txt, warn) => { const s = out.querySelector('#chSave'); if (s) { s.textContent = txt; s.style.color = warn ? '#b45309' : ''; } };
    const btnG = out.querySelector('[data-guardar]');
    async function guardar(auto) { const titulo2 = (out.querySelector('#chTit').value || H.nom).slice(0, 120);
      try { const r = await CTX.api('centro/trabajo', { tool, titulo: titulo2, datos: datosGuardar, ...(sid ? { id: sid } : {}) });
        if (!sid) { sid = r.id; DATA.trabajos = [{ id: sid, tool, titulo: titulo2, creado: '', actualizado: new Date().toISOString() }, ...DATA.trabajos]; }
        else { const w = DATA.trabajos.find(x => x.id === sid); if (w) { w.titulo = titulo2; w.actualizado = new Date().toISOString(); } }
        if (btnG) btnG.style.display = 'none'; estado('✅ Guardado en «Mis trabajos»'); if (!auto) CTX.toast('💾 Guardado'); }
      catch (er) { estado('⚠️ No se pudo guardar — toca «Guardar»', true); if (btnG) btnG.style.display = ''; if (!auto) CTX.toast('⚠️ ' + er.message); } }
    if (btnG) btnG.onclick = () => guardar(false);
    // Guardado automático en cuanto se genera (o re-guardado si el docente cambia el título)
    if (sid) estado('✅ Guardado en «Mis trabajos»'); else guardar(true);
    { let tG; out.querySelector('#chTit').addEventListener('input', () => { clearTimeout(tG); estado('💾 Guardando…'); tG = setTimeout(() => guardar(true), 900); }); }
    out.querySelector('[data-copiar]').onclick = () => { navigator.clipboard?.writeText(texto); CTX.toast('📋 Copiado'); };
    out.querySelector('[data-imprimir]').onclick = () => imprimir(out.querySelector('#chTit').value || H.nom, docHTML);
    out.querySelector('[data-word]').onclick = () => descargarWord(out.querySelector('#chTit').value || H.nom, docHTML);
    if (tool === 'sesion' && sdata) montarPuentes(out, sdata);
  }

  // 🔗 Puentes: de la sesión recién armada → directo a la ficha de trabajo o a una evaluación del aula (lista de cotejo).
  function montarPuentes(out, s) {
    const esc = CTX.esc;
    const crit = (s.criterios || []).filter(x => x && String(x).trim());
    const pan = document.createElement('div'); pan.className = 'card'; pan.style.marginTop = '10px';
    pan.innerHTML = `<div class="fila" style="gap:8px;flex-wrap:wrap;align-items:center"><b>➡️ ¿Y ahora qué?</b>
      <button class="btn sec sm" data-pficha>📄 Crear la ficha de esta sesión</button>
      <button class="btn sec sm" data-peval>✅ Pasar a mi aula (lista de cotejo)</button></div>
      <div id="puenteBox" style="margin-top:10px"></div>`;
    out.appendChild(pan);
    pan.querySelector('[data-pficha]').onclick = () => {
      const areaF = { com: 'comunicacion', mat: 'matematica', cyt: 'ciencia', ps: 'historia', art: 'practica', ef: 'practica', rel: 'practica', dpcc: 'historia', cs: 'historia', ept: 'practica', ing: 'comunicacion' };
      herrForm('fichas', { tema: s.tema || s.titulo || '', grado: s._grado || '', tipo: areaF[s._area] || 'lectura' });
    };
    pan.querySelector('[data-peval]').onclick = () => pintarEval(pan.querySelector('#puenteBox'), s, crit);
  }

  // Panel para crear la evaluación en un aula/curso elegido, marcando qué criterios se vuelven columnas de 📊 Notas.
  function pintarEval(box, s, crit) {
    const esc = CTX.esc; const aulas = (CTX.YO && CTX.YO.aulas) || [];
    if (!aulas.length) { box.innerHTML = '<p class="muted">Primero crea un aula para pasar la evaluación 🙂</p>'; return; }
    const critArr = crit.length ? crit : [s.titulo || 'Evaluación'];
    box.innerHTML = `<div class="grid g2"><div><label>Aula</label><select id="pvAula">${aulas.map(a => `<option value="${a.id}">${esc(a.nombre)}</option>`).join('')}</select></div>
      <div><label>Curso</label><select id="pvCurso"><option>Cargando…</option></select></div></div>
      <label style="margin-top:6px">¿Qué criterios crear como columnas en 📊 Notas?</label>
      <div id="pvCrit" class="se-docs">${critArr.map((c, i) => `<label class="se-docf" style="cursor:pointer"><input type="checkbox" data-c="${i}" checked> <span class="nm">${esc(c)}</span></label>`).join('')}</div>
      <div class="fila" style="margin-top:10px"><button class="btn sm" id="pvGo">✅ Crear en mi aula</button></div>`;
    const selA = box.querySelector('#pvAula'), selC = box.querySelector('#pvCurso');
    const cargarCursos = async () => {
      selC.innerHTML = '<option>Cargando…</option>';
      try { const r = await CTX.api('aula?id=' + selA.value); selC.innerHTML = (r.cursos || []).map(c => `<option value="${c.id}">${esc(c.nombre)}</option>`).join('') || '<option value="">(este grupo no tiene cursos)</option>'; }
      catch (e) { selC.innerHTML = '<option value="">(no se pudo cargar)</option>'; }
    };
    selA.onchange = cargarCursos; cargarCursos();
    box.querySelector('#pvGo').onclick = async () => {
      const cid = selC.value; if (!cid) { CTX.toast('Elige un curso 🙂'); return; }
      const titulos = critArr.filter((_, i) => box.querySelector('[data-c="' + i + '"]') && box.querySelector('[data-c="' + i + '"]').checked).map(x => String(x).slice(0, 80));
      if (!titulos.length) { CTX.toast('Marca al menos un criterio.'); return; }
      const go = box.querySelector('#pvGo'); go.disabled = true; go.textContent = '⏳ Creando…';
      try {
        await CTX.api('evaluacion', { aula_id: +selA.value, curso_id: +cid, titulos, tipo: 'Cotejo', bimestre: 1 });
        const curNom = selC.options[selC.selectedIndex] ? selC.options[selC.selectedIndex].text : '';
        box.innerHTML = `<p>✅ Se crearon <b>${titulos.length}</b> criterio(s) en <b>${esc(curNom)}</b> (como «Cotejo», 1.er periodo). <a href="#/aula/${selA.value}/notas">Ir a 📊 Notas para calificar →</a></p>`;
        CTX.toast('✅ Listo: ya aparece en 📊 Notas.');
      } catch (er) { CTX.toast('⚠️ ' + er.message); go.disabled = false; go.textContent = '✅ Crear en mi aula'; }
    };
  }

  function imprimir(titulo, html) {
    const esc = CTX.esc; const w = window.open('', '_blank'); if (!w) { CTX.toast('Permite las ventanas emergentes para imprimir.'); return; }
    const col = (CTX.YO && CTX.YO.colegio && CTX.YO.colegio.nombre) || 'ProfeTok';
    w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${esc(titulo)}</title><style>
      body{font-family:system-ui,Segoe UI,Roboto,sans-serif;color:#1e293b;max-width:720px;margin:24px auto;padding:0 16px;line-height:1.5}
      h1{font-size:18px;border-bottom:2px solid #0284c7;padding-bottom:6px} h3,h4,h5{color:#0369a1;margin:14px 0 6px}
      table{border-collapse:collapse;width:100%;margin:8px 0} td{border:1px solid #cbd5e1;padding:5px 8px} ul{margin:6px 0 6px 18px}
      .pie{margin-top:22px;color:#64748b;font-size:12px;border-top:1px solid #e2e8f0;padding-top:6px}
      @media print{.noimp{display:none}}</style></head><body>
      <h1>${esc(titulo)}</h1>${html}<div class="pie">${esc(col)} · hecho con Libretín en ProfeTok</div>
      <script>setTimeout(function(){window.print()},300)<\/script></body></html>`);
    w.document.close();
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
          ? DATA.trabajos.map(w => { const t = byId(w.tool); return `<div class="ch-trab"><span>${t ? t.ic : '📄'}</span><div style="flex:1;min-width:0;cursor:pointer" data-abrirtrab="${w.id}" title="Abrir"><b>${esc(w.titulo)}</b> <small class="muted">${t ? esc(t.nom) : esc(w.tool)} · ${esc((w.actualizado || w.creado || '').slice(0, 10))}</small></div><button class="btn sec sm" data-borrar="${w.id}" title="Borrar">🗑</button></div>`; }).join('')
          : '<div class="card vacio">Aquí se guardarán tus trabajos del Planificador, las fichas y más herramientas de creación (en camino 🔜).</div>'}
      </div>
    </div>`;

    const buscar = M.querySelector('#chBuscar'); if (buscar) buscar.oninput = e => { FILTRO = e.target.value; const pos = e.target.selectionStart; pintar(); const b2 = M.querySelector('#chBuscar'); if (b2) { b2.focus(); try { b2.setSelectionRange(pos, pos); } catch (er) {} } };
    M.onclick = async e => {
      const ab = e.target.closest('[data-abrir]'); if (ab) return abrir(byId(ab.dataset.abrir));
      const fv = e.target.closest('[data-fav]'); if (fv) return favToggle(fv.dataset.fav, !DATA.favoritos.includes(fv.dataset.fav));
      if (e.target.closest('[data-lib]')) return libretin();
      const at = e.target.closest('[data-abrirtrab]'); if (at) { try { const w = await CTX.api('centro/trabajo?id=' + at.dataset.abrirtrab); let texto = w.datos, sdata = null; if (typeof texto === 'string' && texto.charAt(0) === '{') { try { const env = JSON.parse(texto); if (env && env._pt) { texto = env.md; sdata = env.sdata; } } catch (x) {} } herrResultado(w.tool, w.titulo, texto, w.id, sdata); } catch (er) { CTX.toast('⚠️ ' + er.message); } return; }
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
