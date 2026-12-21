// 🎓 Aula de Refuerzo — página de la familia (cPanel de los padres; el padre acompaña a su hijo).
// Vive dentro de la plataforma oficial de ProfeTok: NO crea plataforma, usuarios ni base de datos aparte.
// Reutiliza los módulos existentes (recursos_tic, adaptativo, logros, riesgo) y respeta los roles:
//   · el DOCENTE publica las clases/recursos (panel de recursos),
//   · el PADRE solo consulta lo de SU hijo (el servidor lo valida en cada solicitud),
//   · el DUEÑO conserva el control general.
// Fase 2: clases grabadas reales + biblioteca navegable + reproductor propio con progreso.
// Respeta colores, logo e identidad actuales de ProfeTok. Datos SIEMPRE del hijo seleccionado.
(() => {
  let CTX = null, HIJO = null, MAIN = null, REC = [], esc = s => String(s == null ? '' : s);
  let REFT = new Set(); // temas a reforzar de ESTE hijo (para destacar su material recomendado con ⭐)
  const normT = s => String(s || '').trim().toLowerCase();
  const esReco = r => r && r.tema && REFT.has(normT(r.tema));
  const capNivel = s => { s = String(s || '').trim(); return s ? s[0].toUpperCase() + s.slice(1) : 'Primaria'; };
  // Muestra el grado sin duplicar el símbolo: si ya trae ° (p. ej. "3.°") se respeta; si es "3", se agrega ".°".
  const gradoTxt = g => { g = String(g || '').trim(); return g ? (/[°º]/.test(g) ? g : g + '.°') : ''; };
  // Identificador del aula SIEMPRE claro: nivel · grado · sección. Si el aula no tiene nivel (p. ej. academias/CEPRIN
  // que no usan primaria/secundaria), antepone el NOMBRE del aula para que no quede ambiguo «1.° de qué».
  const idAula = au => {
    if (!au) return '';
    const niv = String(au.nivel || '').trim();
    const partes = [niv, gradoTxt(au.grado), au.seccion && ('"' + au.seccion + '"')].filter(Boolean);
    if (!niv && au.nombre) partes.unshift(String(au.nombre).trim());
    return partes.join(' · ') || String(au.nombre || '').trim();
  };

  const estadoDe = n => n === 'alto' ? { t: 'Necesita apoyo', c: '#b91c1c', bg: '#fee2e2', emoji: '🟠' }
    : n === 'medio' ? { t: 'Atención', c: '#b45309', bg: '#fef3c7', emoji: '🟡' }
    : { t: 'Va bien', c: '#166534', bg: '#dcfce7', emoji: '✅' };

  function anillo(pct) {
    const p = Math.max(0, Math.min(100, Math.round(pct || 0)));
    return `<div class="refz-ring" style="--p:${p}"><div class="refz-ring-in"><b>${p}%</b></div></div>`;
  }
  const fila = (emoji, etiqueta, valor, href) => `<a class="refz-row" href="${href}"><span class="refz-row-ic">${emoji}</span><span class="refz-row-lb">${etiqueta}</span><b>${valor}</b><span class="refz-row-ch">›</span></a>`;
  const pronto = '<span class="refz-badge">Muy pronto</span>';
  // 🎨 Libretín con volumen y sombras (UI 2D + personaje 3D). Reutiliza el renderizador oficial; si no cargó, usa el SVG base.
  const libretin = size => { try { if (window.LIBRETIN && window.LIBRETIN.svg) return window.LIBRETIN.svg({ size }); } catch (e) {} return `<img src="/libretin.svg" width="${size}" height="${size}" alt="Libretín">`; };

  // ——— Helpers de contenido ———
  // Duración en segundos → "m:ss" o "h:mm:ss".
  const fmtDur = seg => { seg = Math.max(0, Math.round(+seg || 0)); if (!seg) return ''; const h = Math.floor(seg / 3600), m = Math.floor((seg % 3600) / 60), s = seg % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(s).padStart(2, '0'); };
  // ID de YouTube desde la URL de embed (para la miniatura).
  const ytId = embed => { const m = /\/embed\/([\w-]{6,20})/.exec(String(embed || '')); return m ? m[1] : ''; };
  // Miniatura real (YouTube); otros proveedores usan el degradado del CSS.
  const thumbOf = r => { const id = r.proveedor === 'youtube' ? ytId(r.embed) : ''; return id ? `https://i.ytimg.com/vi/${id}/hqdefault.jpg` : ''; };
  // Marca de agua con un identificador NO sensible (nunca nombres/datos del menor ni de la familia).
  const marca = () => { const uid = (CTX.YO.usuario && CTX.YO.usuario.id) || 0, al = HIJO || 0; const n = ((uid * 131 + al) >>> 0) % 1000000; return 'PT-' + n.toString(36).toUpperCase().padStart(4, '0'); };
  // Chip de estado de una clase grabada (sin mezclar: iniciado → visto → completado).
  const badgeEstado = p => { const e = p && p.estado; if (e === 'completo') return '<span class="refz-est refz-est-ok">✅ Completada</span>'; if (e === 'visto') return '<span class="refz-est refz-est-va">👁️ Vista</span>'; if (e === 'iniciado') return '<span class="refz-est refz-est-ini">▶️ Empezada</span>'; return ''; };

  // ——— Overlay propio (reproductor / biblioteca), sin dependencias externas ———
  function overlay(inner, onClose) {
    const ov = document.createElement('div'); ov.className = 'refz-ov';
    ov.innerHTML = `<div class="refz-ov-card" role="dialog" aria-modal="true">${inner}</div>`;
    const cerrar = () => { if (!ov.isConnected) return; try { document.body.removeChild(ov); } catch (e) {} document.removeEventListener('keydown', onKey); if (onClose) onClose(); };
    const onKey = e => { if (e.key === 'Escape') cerrar(); };
    ov.addEventListener('click', e => { if (e.target === ov) cerrar(); });
    document.addEventListener('keydown', onKey);
    document.body.appendChild(ov);
    return { ov, cerrar };
  }

  // Carga perezosa de la IFrame API de YouTube (solo al abrir el primer video de YouTube).
  let ytP = null;
  function ytReady() {
    if (window.YT && window.YT.Player) return Promise.resolve(window.YT);
    if (ytP) return ytP;
    ytP = new Promise((res, rej) => {
      const prev = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => { if (prev) { try { prev(); } catch (e) {} } res(window.YT); };
      const s = document.createElement('script'); s.src = 'https://www.youtube.com/iframe_api'; s.onerror = () => rej(new Error('yt')); document.head.appendChild(s);
      setTimeout(() => { if (window.YT && window.YT.Player) res(window.YT); else rej(new Error('timeout')); }, 8000);
    });
    return ytP;
  }

  const guardarProg = (rec, pos, dur) => { try { return CTX.api('recurso-progreso', { id: rec.id, alumno: HIJO, pos: Math.round(pos || 0), dur: Math.round(dur || 0) }); } catch (e) { return Promise.resolve(); } };

  // 🎬 Reproductor propio dentro de ProfeTok (iframe aislado + marca de agua + progreso/continuar).
  function reproducir(rec) {
    if (!rec.embed) { window.open(rec.url, '_blank', 'noopener'); return; } // un «enlace» no incrustable se abre aparte
    const prog = rec.progreso || {};
    const resume = (prog.pos > 5 && prog.estado !== 'completo') ? Math.floor(prog.pos) : 0;
    const yt = rec.proveedor === 'youtube';
    let src = rec.embed;
    if (yt) src += (src.includes('?') ? '&' : '?') + 'enablejsapi=1&rel=0&modestbranding=1&playsinline=1' + (resume ? '&start=' + resume : '');
    const code = marca();
    const metaLinea = [rec.docente && ('👩‍🏫 ' + esc(rec.docente)), rec.tema && ('📘 ' + esc(rec.tema)), rec.duracion && ('⏱️ ' + fmtDur(rec.duracion))].filter(Boolean).join(' · ');
    const inner = `
      <div class="refz-pl-head">
        <div class="refz-pl-ti"><b>${esc(rec.titulo)}</b>${metaLinea ? `<div class="small muted">${metaLinea}</div>` : ''}</div>
        <button class="refz-pl-x" aria-label="Cerrar">✕</button>
      </div>
      <div class="refz-pl-video">
        <iframe id="refzIframe" src="${esc(src)}" allow="accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>
        <span class="refz-pl-wm" aria-hidden="true">${esc(code)}</span>
      </div>
      <div class="refz-pl-foot">
        <span class="small muted">▶️ Usa los controles del video para pausar, volumen, pantalla completa y velocidad.${resume ? ' · Continúa donde lo dejaste.' : ''}</span>
        <p class="small refz-pl-nota">🔒 Material externo publicado por el docente. El acceso por enlace no listado <b>no es privacidad absoluta</b>: no impide que alguien con el enlace lo descargue o comparta.</p>
      </div>`;

    let player = null, timer = null, ult = { pos: resume || (prog.pos || 0), dur: rec.duracion || prog.dur || 0 };
    const salvar = () => { try { if (player && player.getCurrentTime) { ult.pos = player.getCurrentTime() || ult.pos; ult.dur = player.getDuration() || ult.dur; } } catch (e) {} return guardarProg(rec, ult.pos, ult.dur); };
    const alCerrar = async () => { if (timer) clearInterval(timer); try { if (player && player.destroy) player.destroy(); } catch (e) {} await salvar(); if (MAIN && MAIN.isConnected) pintar(MAIN); }; // refresca el panel de progreso

    const { ov, cerrar } = overlay(inner, alCerrar);
    ov.querySelector('.refz-pl-x').onclick = () => cerrar();
    CTX.api('recurso-visto', { id: rec.id }).catch(() => {}); // deja constancia de que lo abrió (para el docente)

    if (yt) ytReady().then(YT => {
      if (!ov.isConnected) return;
      try {
        player = new YT.Player('refzIframe', {
          events: {
            onReady: e => { if (resume) { try { e.target.seekTo(resume, true); } catch (_) {} } },
            onStateChange: e => { if (e.data === YT.PlayerState.PAUSED || e.data === YT.PlayerState.ENDED) salvar(); },
          },
        });
        timer = setInterval(salvar, 15000); // guarda el avance cada 15 s mientras reproduce
      } catch (e) {}
    }).catch(() => {}); // sin IFrame API el video igual se ve; el avance se guarda al cerrar con lo conocido
  }

  // 📚 Biblioteca de UN curso: material agrupado por unidad → tema (reutiliza recursos del aula, filtrados por curso).
  function verCurso(c) {
    const items = (REC || []).filter(r => (r.curso_id || 0) === (c.id || -1));
    const porUnidad = {};
    for (const r of items) { const k = (r.unidad || '').trim() || 'General'; (porUnidad[k] = porUnidad[k] || []).push(r); }
    const itemRow = r => {
      const ic = r.tipo === 'grabacion' ? '🎬' : (r.embed ? '🎮' : '🔗');
      const est = r.tipo === 'grabacion' ? badgeEstado(r.progreso) : '';
      const dur = r.duracion ? `<span class="chip">${fmtDur(r.duracion)}</span>` : '';
      const recochip = esReco(r) ? '<span class="refz-recochip">⭐ Recomendado</span>' : '';
      return `<button class="refz-lib-it${esReco(r) ? ' es-reco' : ''}" data-rec="${r.id}"><span class="refz-lib-ic">${ic}</span><span class="refz-lib-tx"><b>${esc(r.titulo)}</b>${r.tema ? `<span class="small muted">${esc(r.tema)}</span>` : ''}</span>${recochip}${dur}${est}</button>`;
    };
    // Primero las unidades que incluyan material recomendado para este alumno
    const unidades = Object.keys(porUnidad).sort((x, y) => (porUnidad[y].some(esReco) ? 1 : 0) - (porUnidad[x].some(esReco) ? 1 : 0));
    const cuerpo = items.length
      ? unidades.map(un => `<div class="refz-lib-grp"><div class="refz-lib-un">📂 ${esc(un)}</div>${porUnidad[un].map(itemRow).join('')}</div>`).join('')
      : `<div class="refz-empty"><div style="font-size:30px">📭</div><p class="small muted">Este curso todavía no tiene material publicado. Cuando el docente agregue videos, fichas o actividades, aparecerán aquí por unidad y tema.</p></div>`;
    const inner = `
      <div class="refz-pl-head">
        <div class="refz-pl-ti"><b><span class="refz-cat-dot" style="--cc:${esc(c.color || '#38bdf8')}"></span> ${esc(c.nombre)}</b><div class="small muted">Biblioteca del curso · ${items.length} material${items.length === 1 ? '' : 'es'}</div></div>
        <button class="refz-pl-x" aria-label="Cerrar">✕</button>
      </div>
      <div class="refz-lib-body">${cuerpo}</div>`;
    const { ov, cerrar } = overlay(inner);
    ov.querySelector('.refz-pl-x').onclick = () => cerrar();
    ov.querySelectorAll('[data-rec]').forEach(el => el.onclick = () => { const r = (REC || []).find(x => x.id == el.dataset.rec); cerrar(); if (r) reproducir(r); });
  }

  // Tarjeta de clase grabada (miniatura, duración, docente, tema, estado, «continuar»).
  function grabCard(r) {
    const t = thumbOf(r), est = badgeEstado(r.progreso);
    const resume = r.progreso && r.progreso.pos > 5 && r.progreso.estado !== 'completo';
    const rec = esReco(r) ? '<span class="refz-recochip refz-recochip-abs">⭐ Para ti</span>' : '';
    return `<button class="refz-gcard" data-rec="${r.id}">
      <div class="refz-gthumb"${t ? ` style="background-image:url('${esc(t)}')"` : ''}>${t ? '' : '<span class="refz-gph">🎬</span>'}<span class="refz-gplay">▶</span>${rec}${r.duracion ? `<span class="refz-gdur">${fmtDur(r.duracion)}</span>` : ''}${resume ? '<span class="refz-gcont">Continuar</span>' : ''}</div>
      <div class="refz-gmeta"><b>${esc(r.titulo)}</b><div class="small muted refz-gline">${[r.docente && esc(r.docente), r.tema && esc(r.tema)].filter(Boolean).join(' · ') || 'Clase grabada'}</div>${est}</div>
    </button>`;
  }

  // 📚 "Tu práctica de hoy": tarjeta destacada con el contenido automático del día (banco CNEB) y botones «Comenzar».
  // Reutiliza el motor de práctica (data-prac → practicarCurso). Conserva el Libretín original y el celeste de ProfeTok.
  // 🔥 Meta diaria + Racha (hábito diario estilo Duolingo): la racha se mantiene con 1 actividad; la meta (3) motiva.
  function tarjetaMeta(MT, AV, nombre1) {
    if (!MT) return '';
    const racha = MT.racha || 0, hoy = MT.hoy || 0, meta = MT.meta || 3;
    const pct = Math.max(0, Math.min(100, Math.round(hoy / meta * 100)));
    const primerCurso = (AV && AV.cursos && AV.cursos[0]) ? AV.cursos[0].id : 0;
    const msg = MT.metaCumplida
      ? `¡Meta de hoy cumplida, ${esc(nombre1)}! 🎉 Sigue así.`
      : MT.hoyActivo
        ? `¡Racha a salvo! Llevas <b>${hoy}</b> de ${meta} hoy. ${hoy < meta ? '¡Vas por la meta!' : ''}`
        : racha > 0
          ? `¡No pierdas tu racha de <b>${racha}</b> día${racha === 1 ? '' : 's'}! Haz 1 actividad hoy. 🔥`
          : `¡Empieza tu racha hoy, ${esc(nombre1)}! Con 1 actividad ya cuenta. 💪`;
    const escudos = MT.escudos || 0;
    const hito = MT.escudoUsado ? `<div class="refz-meta-hito esc">🛡️ ¡Un escudo salvó tu racha! Sigue practicando.</div>`
      : MT.hitoHoy ? `<div class="refz-meta-hito">🏆 ¡${racha} días seguidos! Eres imparable.</div>`
      : (MT.proximoHito && racha > 0 ? `<div class="refz-meta-next">🏅 A ${MT.proximoHito - racha} día${MT.proximoHito - racha === 1 ? '' : 's'} de tu próximo logro (${MT.proximoHito} días)</div>` : '');
    const dias = (MT.semana || []).map(d => `<span class="refz-dot ${d.activo ? 'on' : ''} ${d.escudo ? 'esc' : ''} ${d.hoy ? 'hoy' : ''}" title="${d.hoy ? 'Hoy' : (d.escudo ? 'Protegido por un escudo' : '')}">${d.activo ? '✓' : d.escudo ? '🛡️' : esc(d.dia)}</span>`).join('');
    const chipEscudo = escudos > 0
      ? `<span class="refz-meta-esc" title="Protegen tu racha si faltas un día">🛡️ ${escudos} escudo${escudos === 1 ? '' : 's'}</span>`
      : `<span class="refz-meta-esc off" title="Practica para ganar escudos">🛡️ A ${MT.faltanEscudo || 5} día${(MT.faltanEscudo || 5) === 1 ? '' : 's'} de tu 1.ᵉʳ escudo</span>`;
    return `<div class="card refz-meta ${MT.hoyActivo ? 'on' : ''} ${MT.metaCumplida ? 'full' : ''}">
      <div class="refz-meta-flame">
        <div class="refz-meta-fire ${MT.hoyActivo ? '' : 'apag'}">🔥</div>
        <div class="refz-meta-rn"><b>${racha}</b><span>día${racha === 1 ? '' : 's'} de racha</span></div>
      </div>
      <div class="refz-meta-mid">
        <p class="refz-meta-msg">${msg}</p>
        <div class="refz-meta-sem">${dias}${chipEscudo}</div>
        ${hito}
      </div>
      <div class="refz-meta-right">
        <div class="refz-meta-ring" style="--p:${pct}"><div class="refz-meta-ring-in"><b>${hoy}/${meta}</b><span>hoy</span></div></div>
        <div class="refz-meta-cta">
          <button class="btn sm" data-meta-prac="${primerCurso}">🎮 Practicar</button>
          <a class="btn sec sm" href="#/juegos">🕹️ Jugar</a>
        </div>
      </div>
    </div>`;
  }

  function tarjetaHoy(CD, AV, nombre1, color) {
    const cursos = (CD && CD.cursos && CD.cursos.length ? CD.cursos : (AV.cursos || []).map(c => ({ id: c.id, nombre: c.nombre, color: c.color, nuevosHoy: 0 })));
    if (!cursos.length) return '';
    const hoy = CD ? (CD.hoy || 0) : 0;
    const badge = (CD && CD.automatico) ? '<span class="refz-hoy-badge">Contenido automático ✓</span>' : (CD && CD.pausado ? '<span class="refz-hoy-badge pausa">Contenido en pausa</span>' : '');
    const saludo = hoy > 0
      ? `¡Hola ${esc(nombre1)}! Hoy tienes <b>${hoy}</b> ejercicio${hoy > 1 ? 's' : ''} nuevo${hoy > 1 ? 's' : ''} para practicar.`
      : `¡Hola ${esc(nombre1)}! Tu práctica de hoy está lista. Elige un curso y empieza. 💙`;
    const cards = cursos.slice(0, 6).map(c => `
      <div class="refz-hoy-curso" style="--cc:${esc(c.color || color || '#38bdf8')}">
        <div class="refz-hoy-ci"><span class="refz-hoy-dot"></span><div><b>${esc(c.nombre)}</b>${c.nuevosHoy ? `<div class="small refz-hoy-new">✨ ${c.nuevosHoy} nuevo${c.nuevosHoy > 1 ? 's' : ''} hoy</div>` : '<div class="small muted">Listo para practicar</div>'}</div></div>
        <button class="btn refz-hoy-go" data-prac="${c.id}">Comenzar ▶</button>
      </div>`).join('');
    return `<div class="card refz-hoy">
      <div class="refz-hoy-head"><div class="fila" style="gap:8px;align-items:center"><span class="refz-hoy-ic">📚</span><b>Tu práctica de hoy</b></div>${badge}</div>
      <div class="refz-hoy-body">
        <div class="refz-hoy-lib">${libretin(76)}</div>
        <div class="refz-hoy-tx"><p class="refz-hoy-saludo">${saludo}</p><p class="small muted">El Aula de Refuerzo se mantiene activa: cada día incorpora ejercicios nuevos según tu grado. 🎯</p></div>
      </div>
      <div class="refz-hoy-cursos">${cards}</div>
    </div>`;
  }

  async function pintar(M) {
    const { api, TOK } = CTX;
    let D;
    try { D = await api('refuerzo?alumno=' + HIJO); } catch (e) { M.innerHTML = `<div class="card vacio">⚠️ ${esc(e.message)}</div>`; return; }
    if (!M.isConnected) return;
    // Contenido del aula CON el avance de ESTE hijo (el servidor valida pertenencia y permiso).
    try { const rr = await api('recursos?aula=' + D.aula.id + '&alumno=' + HIJO); REC = rr.recursos || []; } catch (e) { REC = []; }
    if (!M.isConnected) return;
    const grabaciones = (REC || []).filter(r => r.tipo === 'grabacion');
    // Cursos con ejercicios de práctica + dominio real del hijo (reutiliza el motor adaptativo).
    let AV = { cursos: [], practicar: false }; try { AV = await api('avance?alumno=' + HIJO); } catch (e) {}
    if (!M.isConnected) return;
    // 📚 Contenido automático del día (banco CNEB): "Tu práctica de hoy". Si falla, el panel sigue sin esta tarjeta.
    let CD = null; try { CD = await api('mi-contenido?alumno=' + HIJO); } catch (e) {}
    if (!M.isConnected) return;
    // 🔥 Meta diaria + racha (hábito estilo Duolingo). Si falla, el panel sigue sin esta tarjeta.
    let MT = null; try { MT = await api('mi-meta?alumno=' + HIJO); } catch (e) {}
    if (!M.isConnected) return;
    // 🧠 Perfil individual (personalización real por alumno). Si falla, el panel sigue con los datos base.
    let P = null; try { P = await api('perfil?alumno=' + HIJO); } catch (e) {}
    if (!M.isConnected) return;
    REFT = new Set((P && P.reforzar || []).map(r => normT(r.tema)).concat(P && P.recomendacion && P.recomendacion.tema ? [normT(P.recomendacion.tema)] : []));

    const hijos = CTX.YO.hijos || [];
    const a = D.alumno, est = estadoDe(D.estado.nivel), s = D.stats;
    const R = (P && P.recomendacion) || D.recomendacion; // recomendación accionable (por alumno) si hay perfil
    const sug0 = ((P && P.recursosSugeridos) || []).map(x => (REC || []).find(r => r.id == x.id)).filter(Boolean)[0] || null;
    const nombre1 = (a.nombres || '').split(' ')[0];
    const foto = a.foto ? `<img class="refz-foto" src="/api/foto/alumno/${a.id}?t=${encodeURIComponent(TOK)}" alt="">` : `<span class="refz-foto refz-foto-ph">${esc((a.nombres || '?')[0])}</span>`;

    M.innerHTML = `<div class="refz2">
    ${tarjetaMeta(MT, AV, nombre1)}
    ${tarjetaHoy(CD, AV, nombre1, (D.cursos[0] || {}).color)}
    <!-- FILA 0: perfil · hero · recomendación -->
    <div class="refz-g0">
      <div class="card refz-perfil">
        ${hijos.length > 1 ? `<select id="refzHijo" class="refz-hijo">${hijos.map(h => `<option value="${h.id}" ${h.id === HIJO ? 'selected' : ''}>${esc(h.nombres)}</option>`).join('')}</select>` : ''}
        <div class="refz-perfil-top">${foto}
          <b class="refz-nom">${esc((a.nombres || '') + ' ' + (a.apellidos || ''))}</b>
          <span class="chip">${esc(idAula(D.aula))}</span>
          <div class="small muted" style="margin-top:4px">🏫 ${esc(D.colegio.nombre || '')}</div>
          <div class="small muted">📅 Año académico ${esc(D.aula.anio)}</div>
          <div class="chip" style="background:${est.bg};color:${est.c};margin-top:6px">${est.emoji} ${est.t}</div>
        </div>
        <div class="refz-rows">
          ${fila('🏅', 'Logros', (D.logros.ganadas || 0) + '/' + (D.logros.total || 0), '#/alumno/' + a.id)}
          ${fila('⭐', 'Puntos', (D.logros.xp || 0), '#/alumno/' + a.id)}
          ${fila('🌟', 'Estrellas', (D.logros.estrellas || 0), '#/alumno/' + a.id)}
          ${fila('🔥', 'Racha', (D.logros.rachaDias || 0) + (D.logros.rachaDias === 1 ? ' día' : ' días'), '#/alumno/' + a.id)}
          ${fila('📅', 'Asistencia', (s.asistencia != null ? s.asistencia + '%' : '—'), '#/asistencia')}
        </div>
      </div>

      <div class="card refz-hero">
        <div class="refz-hero-txt">
          <h1>Aula de <span>Refuerzo</span></h1>
          <p class="refz-sub">Cada clase cuenta. Cada aprendizaje importa.</p>
          <p class="refz-desc">Clases en vivo, grabadas y recursos educativos para que ningún aprendizaje se quede atrás.</p>
          <button class="btn amar" id="refzExplorar">▶ Explorar ahora</button>
        </div>
        <div class="refz-hero-lib">${libretin(190)}</div>
      </div>

      <div class="card refz-reco">
        <div class="fila entre"><b>💡 Recomendación de Libretín</b>${R.general ? '<span class="chip">general</span>' : ''}</div>
        ${R.general
          ? `<p class="refz-reco-tx">${esc(R.motivo)}</p>`
          : `<p class="refz-reco-tx">${esc(nombre1)} necesita reforzar${R.tema ? ` el tema de <b>${esc(R.tema)}</b>` : ` <b>${esc(R.curso)}</b>`}.</p>
             ${sug0
              ? `<div class="small muted" style="margin-bottom:4px">Te recomendamos esta clase:</div>
                 <button class="refz-reco-box" data-rec="${sug0.id}" style="cursor:pointer;width:100%;text-align:left">
                   <span class="refz-reco-ic">${sug0.tipo === 'grabacion' ? '🎬' : (sug0.embed ? '🎮' : '🔗')}</span>
                   <div style="flex:1;min-width:0"><div class="small"><b>${esc(sug0.titulo)}</b></div><div class="small muted">${esc([sug0.tema || R.curso, D.aula.grado && (gradoTxt(D.aula.grado) + ' de ' + capNivel(D.aula.nivel)), sug0.duracion && fmtDur(sug0.duracion)].filter(Boolean).join(' · '))}</div></div>
                   <span class="refz-reco-play">▶</span>
                 </button>`
              : `<div class="refz-reco-box"><span class="refz-reco-ic">📚</span><div><div class="small"><b>${esc(R.curso || '')}</b></div><div class="small muted">${esc(R.motivo || '')}</div></div></div>`}
             <div class="fila" style="gap:8px;margin-top:10px;flex-wrap:wrap">
               ${R.practicable && R.curso_id ? `<button class="btn sm" data-prac="${R.curso_id}">🎮 Practicar</button>` : ''}
               ${R.claseId ? `<button class="btn sec sm" data-rec="${R.claseId}">▶ Ver clase</button>` : ''}
             </div>`}
        <div class="small muted" style="margin-top:8px">📊 Basado en datos reales de ${esc(nombre1)}, no en suposiciones.</div>
      </div>
    </div>

    <!-- FILA 1: clase en vivo · clases grabadas · mi progreso -->
    <div class="refz-g1" id="refzSecciones">
      <div class="card refz-vivo">
        <div class="fila entre"><b>🔴 Próxima clase en vivo</b></div>
        ${s.claseEnVivo
          ? `<p class="small muted">Tu docente activó una sala de clase en vivo para esta aula${D.aula.horario ? ' · ' + esc(D.aula.horario) : ''}.</p>
             <a class="btn" href="${esc(D.aula.meet)}" target="_blank" rel="noopener">🎥 Entrar a la clase</a>`
          : `<div class="refz-empty"><div style="font-size:30px">🗓️</div><p class="small muted">Cuando tu docente programe una clase en vivo (Google Meet o Zoom), aparecerá aquí con su fecha y hora.</p></div>`}
      </div>

      <div class="card refz-grab">
        <div class="fila entre"><b>🎬 Clases grabadas</b>${grabaciones.length ? `<span class="chip">${grabaciones.length}</span>` : ''}</div>
        ${grabaciones.length
          ? `<div class="refz-grab-cards">${grabaciones.slice(0, 6).map(grabCard).join('')}</div>`
          : `<div class="refz-empty"><div style="font-size:30px">🎬</div><p class="small muted">Aún no hay clases grabadas publicadas. Cuando tu docente publique una, aparecerá aquí con su <b>miniatura, duración, tema y docente</b>.</p></div>`}
        <p class="small muted">Las publica el docente por enlace seguro (no es grabación automática de Meet/Zoom).</p>
      </div>

      <div class="card refz-prog">
        <div class="fila entre"><b>📊 Mi progreso en el Aula</b></div>
        <div class="refz-prog-top">${anillo(s.asistencia)}<div><div style="font-weight:800">Asistencia</div><div class="small muted">últimos 30 días</div></div></div>
        <div class="refz-prog-list">
          <div><span>▶️ Videos iniciados</span><b>${s.iniciados || 0}</b></div>
          <div><span>👁️ Videos vistos</span><b>${s.vistos || 0}</b></div>
          <div><span>✅ Clases completadas</span><b>${s.completados || 0}</b></div>
          <div><span>🎮 Prácticas realizadas</span><b>${s.practicasRealizadas || 0}</b></div>
          <div><span>🔴 Clases en vivo asistidas</span>${pronto}</div>
        </div>
        <a class="refz-link" href="#/alumno/${a.id}">Ver mi avance ›</a>
      </div>
    </div>

    <!-- PERSONALIZACIÓN: cómo va este alumno (datos reales de su práctica) -->
    ${(P && (P.domina.length || P.aprendiendo.length || P.reforzar.length)) ? bloqueDominio(P, nombre1) : ''}

    <!-- FILA 2: biblioteca · zona de práctica -->
    <div class="grid g2">
      <div class="card refz-bib">
        <div class="fila entre"><b>📚 Mi biblioteca educativa</b>${(REC || []).length ? `<span class="chip">${REC.length}</span>` : ''}</div>
        ${D.cursos.length
          ? `<div class="refz-cats">${D.cursos.map(c => { const n = (REC || []).filter(r => (r.curso_id || 0) === (c.id || -1)).length; return `<button class="refz-cat" data-curso="${c.id}" style="--cc:${esc(c.color || '#38bdf8')}"><span class="refz-cat-dot"></span><b>${esc(c.nombre)}</b><span class="chip">${n ? n + ' material' + (n > 1 ? 'es' : '') : 'Sin material aún'}</span></button>`; }).join('')}</div>
             <p class="small muted" style="margin-top:8px">Toca un curso de ${esc(nombre1)} para ver sus videos, fichas y actividades por unidad y tema.</p>`
          : '<div class="refz-empty"><div style="font-size:30px">📚</div><p class="small muted">Aquí verás los cursos de tu hijo(a) con sus videos, fichas y actividades por tema.</p></div>'}
      </div>

      <div class="card refz-pract">
        <div class="fila entre"><b>🎮 Zona de práctica</b>${AV.cursos.length ? `<span class="chip">${AV.cursos.length} curso${AV.cursos.length > 1 ? 's' : ''}</span>` : ''}</div>
        <p class="small muted">Aprende jugando con Libretín: <b>${esc(nombre1)} resuelve</b> y tú lo acompañas con las pistas. 💙</p>
        ${AV.cursos.length
          ? `<div class="refz-prac-list">${AV.cursos.map(c => { const prom = c.dominio.length ? Math.round(c.dominio.reduce((s, d) => s + d.valor, 0) / c.dominio.length) : 0; return `<button class="refz-prac-it" data-prac="${c.id}"><span class="refz-prac-dot" style="background:${esc(c.color || '#38bdf8')}"></span><span class="refz-prac-tx"><b>${esc(c.nombre)}</b><span class="small muted">${c.dominio.length} tema${c.dominio.length > 1 ? 's' : ''} · dominio ${prom}/100</span></span><span class="refz-prac-go">Practicar ▶</span></button>`; }).join('')}</div>
             <p class="small muted" style="margin-top:8px">🎯 Selección múltiple, verdadero/falso, completar y relacionar. El niño piensa; Libretín orienta y explica.</p>`
          : `<div class="refz-empty"><div style="font-size:30px">🎮</div><p class="small muted">Cuando el docente publique ejercicios, aquí podrás practicar con ${esc(nombre1)} por curso, unidad y tema (con pistas y explicaciones de Libretín).</p></div>`}
      </div>
    </div>

    <!-- Accesos rápidos (enlazan a secciones que YA funcionan) -->
    <h3 class="refz-h">⚡ Accesos rápidos</h3>
    <div class="grid g4">
      <a class="card refz-acceso refz-acceso-jg" href="#/juegos"><span>🎮</span><b>Juegos</b></a>
      <a class="card refz-acceso" href="#/asistencia"><span>📅</span><b>Asistencia</b></a>
      <a class="card refz-acceso" href="#/novedades"><span>🔔</span><b>Novedades</b></a>
      <a class="card refz-acceso" href="#/alumno/${a.id}"><span>📋</span><b>Ficha del alumno</b></a>
      <a class="card refz-acceso" href="#/libreta/${a.id}"><span>📖</span><b>Libreta de notas</b></a>
    </div>

    <div class="refz-pie">🎓 <b>ProfeTok:</b> Aprender hoy, construir un mejor mañana ❤ &nbsp;·&nbsp; <span class="refz-pie-tu">¡Tú puedes, ${esc(nombre1)}!</span></div>
    <p class="small muted" style="margin:10px 2px 4px">💙 Clases, biblioteca y práctica: un espacio para que ${esc(nombre1)} estudie, practique y mejore, y tú lo acompañes con datos reales.</p>
    </div>`;

    const exp = M.querySelector('#refzExplorar'); if (exp) exp.onclick = () => M.querySelector('#refzSecciones')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    const sel = M.querySelector('#refzHijo'); if (sel) sel.onchange = () => { HIJO = +sel.value; pintar(M); };
    M.querySelectorAll('[data-rec]').forEach(el => el.onclick = () => { const r = (REC || []).find(x => x.id == el.dataset.rec); if (r) reproducir(r); });
    M.querySelectorAll('[data-curso]').forEach(el => el.onclick = () => { const c = (D.cursos || []).find(x => x.id == el.dataset.curso); if (c) verCurso(c); });
    M.querySelectorAll('[data-prac]').forEach(el => el.onclick = () => practicarCurso(+el.dataset.prac));
    M.querySelectorAll('[data-meta-prac]').forEach(el => el.onclick = () => { const cid = +el.dataset.metaPrac; if (cid) practicarCurso(cid); else (M.querySelector('.refz-pract') || M.querySelector('#refzSecciones'))?.scrollIntoView({ behavior: 'smooth', block: 'start' }); });
  }

  // 📊 Bloque «Cómo va {nombre}»: domina / aprendiendo / a reforzar + dónde más se equivoca (todo real).
  function bloqueDominio(P, nombre1) {
    const chip = (d, cls) => `<span class="pcp-dchip ${cls}" style="--cc:${esc(d.color || '#38bdf8')}"><b>${esc(d.tema)}</b><small>${esc(d.curso)}</small><i>${d.valor}/100</i></span>`;
    const col = (emoji, titulo, arr, cls, vacio) => `<div class="pcp-dcol"><div class="pcp-dcol-h">${emoji} ${titulo} <span class="chip">${arr.length}</span></div>${arr.length ? `<div class="pcp-dchips">${arr.map(d => chip(d, cls)).join('')}</div>` : `<p class="small muted">${vacio}</p>`}</div>`;
    const err = (P.erroresFrecuentes || []).slice(0, 3);
    return `<section class="card pcp-dominio" id="refzDominio">
      <div class="fila entre"><b>📊 Cómo va ${esc(nombre1)}</b><span class="chip pcp-chip-pur">personalizado</span></div>
      <p class="small muted">Según lo que ${esc(nombre1)} ha practicado. Cada alumno es distinto: esto es solo de ${esc(nombre1)}, no de su grado.</p>
      <div class="pcp-dcols">
        ${col('✅', 'Domina', P.domina, 'dc-ok', 'Aún sin temas dominados: ¡a seguir practicando!')}
        ${col('🟡', 'Aprendiendo', P.aprendiendo, 'dc-go', 'Todavía sin temas en progreso.')}
        ${col('🟠', 'A reforzar', P.reforzar, 'dc-rf', '¡Sin temas flojos por ahora! 🎉')}
      </div>
      ${err.length ? `<div class="pcp-derr"><b class="small">✏️ Donde más se equivoca:</b> <div class="pcp-dchips">${err.map(e => `<span class="pcp-dchip dc-rf" style="--cc:${esc(e.color || '#f59e0b')}"><b>${esc(e.tema)}</b><small>${esc(e.curso)}</small><i>${e.fallos}×</i></span>`).join('')}</div></div>` : ''}
    </section>`;
  }

  // 🎮 Abre la zona de práctica de un curso para el hijo seleccionado (motor compartido window.PRACTICA).
  // El progreso, XP e insignias se registran SIEMPRE en el hijo validado; el padre acompaña.
  function practicarCurso(cid) {
    const nom = ((CTX.YO.hijos || []).find(h => h.id === HIJO)?.nombres || '').split(' ')[0] || '';
    const { ov, cerrar } = overlay('<div id="prMount" class="pr-mount"><div class="pr-load">Cargando…</div></div>', () => { if (MAIN && MAIN.isConnected) pintar(MAIN); });
    const mount = ov.querySelector('#prMount');
    if (window.PRACTICA) window.PRACTICA.jugar({ api: CTX.api, mount, alumno: HIJO, curso: cid, nombre: nom, onCerrar: cerrar });
    else { mount.innerHTML = '<div class="pr-empty">No se pudo cargar la práctica.</div><button class="btn" id="prX">Cerrar</button>'; mount.querySelector('#prX').onclick = cerrar; }
  }

  function montar(main, ctx) {
    CTX = ctx; if (ctx.esc) esc = ctx.esc; MAIN = main;
    const hijos = ctx.YO.hijos || [];
    if (!hijos.length) { main.innerHTML = `<div class="card vacio">${libretin(120)}<br>Aún no tienes hijos vinculados. Pide al docente tu enlace de invitación.</div>`; return; }
    if (!HIJO || !hijos.some(h => h.id === HIJO)) HIJO = hijos[0].id;
    pintar(main);
  }

  window.REFUERZO = { montar };
})();
