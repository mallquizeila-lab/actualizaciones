// 🎓 Aula de Refuerzo — cPanel de los padres de ProfeTok (el padre acompaña a su hijo).
// Vive dentro de la plataforma oficial de ProfeTok: NO crea plataforma, usuarios ni base de datos aparte.
// Reutiliza los módulos existentes (recursos_tic, adaptativo, logros, riesgo, perfil) y respeta los roles:
//   · el DOCENTE publica las clases/recursos (panel de recursos),
//   · el PADRE solo consulta lo de SU hijo (el servidor lo valida en cada solicitud: /api/refuerzo, /api/perfil),
//   · el DUEÑO conserva el control general.
// Diseño: panel moderno con barra lateral, selector de hijos, tarjetas redondeadas y Libretín como asistente.
// Identidad oficial (azul #0284c7 / celeste #0ea5e9 / amarillo #f59e0b). Personalizado POR ALUMNO: al cambiar
// de hijo se recarga TODO (perfil, recomendaciones, clases, biblioteca, práctica, notas, progreso). Datos reales.
(() => {
  let CTX = null, HIJO = null, ROOT = null, MAIN = null, REC = [], esc = s => String(s == null ? '' : s);
  let REFT = new Set(); // temas a reforzar de ESTE hijo (para destacar su material recomendado)
  const normT = s => String(s || '').trim().toLowerCase();
  const esReco = r => r && r.tema && REFT.has(normT(r.tema)); // ¿este material coincide con lo que debe reforzar?

  const estadoDe = n => n === 'alto' ? { t: 'Necesita apoyo', c: '#b91c1c', bg: '#fee2e2', emoji: '🟠' }
    : n === 'medio' ? { t: 'Atención', c: '#b45309', bg: '#fef3c7', emoji: '🟡' }
    : { t: 'Va bien', c: '#166534', bg: '#dcfce7', emoji: '✅' };
  const capN = s => { s = String(s || '').trim(); return s ? s[0].toUpperCase() + s.slice(1) : ''; };

  function anillo(pct, label) {
    const p = Math.max(0, Math.min(100, Math.round(pct || 0)));
    return `<div class="refz-ring" style="--p:${p}"><div class="refz-ring-in"><b>${p}%</b>${label ? `<span>${esc(label)}</span>` : ''}</div></div>`;
  }
  const pronto = '<span class="refz-badge">Muy pronto</span>';
  // 🎨 Libretín con volumen y sombras. Reutiliza el renderizador oficial; si no cargó, usa el SVG base.
  const libretin = size => { try { if (window.LIBRETIN && window.LIBRETIN.svg) return window.LIBRETIN.svg({ size }); } catch (e) {} return `<img src="/libretin.svg" width="${size}" height="${size}" alt="Libretín">`; };

  // ——— Helpers de contenido ———
  const fmtDur = seg => { seg = Math.max(0, Math.round(+seg || 0)); if (!seg) return ''; const h = Math.floor(seg / 3600), m = Math.floor((seg % 3600) / 60), s = seg % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(s).padStart(2, '0'); };
  const ytId = embed => { const m = /\/embed\/([\w-]{6,20})/.exec(String(embed || '')); return m ? m[1] : ''; };
  const thumbOf = r => { const id = r.proveedor === 'youtube' ? ytId(r.embed) : ''; return id ? `https://i.ytimg.com/vi/${id}/hqdefault.jpg` : ''; };
  const marca = () => { const uid = (CTX.YO.usuario && CTX.YO.usuario.id) || 0, al = HIJO || 0; const n = ((uid * 131 + al) >>> 0) % 1000000; return 'PT-' + n.toString(36).toUpperCase().padStart(4, '0'); };
  const badgeEstado = p => { const e = p && p.estado; if (e === 'completo') return '<span class="refz-est refz-est-ok">✅ Completada</span>'; if (e === 'visto') return '<span class="refz-est refz-est-va">👁️ Vista</span>'; if (e === 'iniciado') return '<span class="refz-est refz-est-ini">▶️ Empezada</span>'; return ''; };
  const fotoDe = (id, hayFoto, nombre) => hayFoto ? `<img class="refz-foto" src="/api/foto/alumno/${id}?t=${encodeURIComponent(CTX.TOK)}" alt="">` : `<span class="refz-foto refz-foto-ph">${esc((nombre || '?')[0])}</span>`;
  const fmtFecha = iso => { if (!iso) return ''; try { const d = new Date(iso); const hoy = new Date(); const dd = Math.round((d.setHours(0, 0, 0, 0) - hoy.setHours(0, 0, 0, 0)) / 864e5); if (dd === 0) return 'Hoy'; if (dd === 1) return 'Mañana'; if (dd === -1) return 'Ayer'; return new Date(iso).toLocaleDateString('es-PE', { day: '2-digit', month: 'short' }); } catch (e) { return ''; } };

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
    if (!rec.embed) { window.open(rec.url, '_blank', 'noopener'); return; }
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
    const alCerrar = async () => { if (timer) clearInterval(timer); try { if (player && player.destroy) player.destroy(); } catch (e) {} await salvar(); if (MAIN && MAIN.isConnected) pintar(MAIN); };

    const { ov, cerrar } = overlay(inner, alCerrar);
    ov.querySelector('.refz-pl-x').onclick = () => cerrar();
    CTX.api('recurso-visto', { id: rec.id }).catch(() => {});

    if (yt) ytReady().then(YT => {
      if (!ov.isConnected) return;
      try {
        player = new YT.Player('refzIframe', {
          events: {
            onReady: e => { if (resume) { try { e.target.seekTo(resume, true); } catch (_) {} } },
            onStateChange: e => { if (e.data === YT.PlayerState.PAUSED || e.data === YT.PlayerState.ENDED) salvar(); },
          },
        });
        timer = setInterval(salvar, 15000);
      } catch (e) {}
    }).catch(() => {});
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
      const rec = esReco(r) ? '<span class="refz-recochip">⭐ Recomendado</span>' : '';
      return `<button class="refz-lib-it${esReco(r) ? ' es-reco' : ''}" data-rec="${r.id}"><span class="refz-lib-ic">${ic}</span><span class="refz-lib-tx"><b>${esc(r.titulo)}</b>${r.tema ? `<span class="small muted">${esc(r.tema)}</span>` : ''}</span>${rec}${dur}${est}</button>`;
    };
    // Primero las unidades que contengan material recomendado
    const unidades = Object.keys(porUnidad).sort((a, b) => (porUnidad[b].some(esReco) ? 1 : 0) - (porUnidad[a].some(esReco) ? 1 : 0));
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

  // 📚 Biblioteca filtrada por TIPO (videos / actividades / material), a través de todos los cursos del hijo.
  function verTipo(tipo, D) {
    const filtros = {
      video: r => r.tipo === 'grabacion',
      juego: r => r.tipo !== 'grabacion' && !!r.embed,
      enlace: r => r.tipo !== 'grabacion' && !r.embed,
    };
    const titulos = { video: '🎬 Videos y clases grabadas', juego: '🎮 Actividades interactivas', enlace: '🔗 Material y enlaces' };
    const items = (REC || []).filter(filtros[tipo] || (() => true));
    const cursoNom = id => (D.cursos.find(c => c.id === id) || {}).nombre || '';
    const itemRow = r => {
      const ic = r.tipo === 'grabacion' ? '🎬' : (r.embed ? '🎮' : '🔗');
      const dur = r.duracion ? `<span class="chip">${fmtDur(r.duracion)}</span>` : '';
      const rec = esReco(r) ? '<span class="refz-recochip">⭐ Recomendado</span>' : '';
      const est = r.tipo === 'grabacion' ? badgeEstado(r.progreso) : '';
      return `<button class="refz-lib-it${esReco(r) ? ' es-reco' : ''}" data-rec="${r.id}"><span class="refz-lib-ic">${ic}</span><span class="refz-lib-tx"><b>${esc(r.titulo)}</b><span class="small muted">${[cursoNom(r.curso_id), r.tema].filter(Boolean).map(esc).join(' · ')}</span></span>${rec}${dur}${est}</button>`;
    };
    const ordenados = items.slice().sort((a, b) => (esReco(b) ? 1 : 0) - (esReco(a) ? 1 : 0));
    const cuerpo = items.length
      ? `<div class="refz-lib-grp">${ordenados.map(itemRow).join('')}</div>`
      : `<div class="refz-empty"><div style="font-size:30px">📭</div><p class="small muted">Aún no hay material de este tipo para ${esc((D.alumno.nombres || '').split(' ')[0])}. Cuando el docente lo publique, aparecerá aquí.</p></div>`;
    const inner = `<div class="refz-pl-head"><div class="refz-pl-ti"><b>${titulos[tipo] || 'Biblioteca'}</b><div class="small muted">${items.length} material${items.length === 1 ? '' : 'es'}</div></div><button class="refz-pl-x" aria-label="Cerrar">✕</button></div><div class="refz-lib-body">${cuerpo}</div>`;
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

  // ——— Barra lateral (navegación del cPanel). Enlaza a rutas reales o hace scroll a secciones reales de la página. ———
  function sidebar(a) {
    const nav = [
      ['inicio', '🏠', 'Inicio', '#scroll:top'],
      ['clases', '🎬', 'Mis Clases', '#scroll:pcpClases'],
      ['bib', '📚', 'Mi Biblioteca', '#scroll:pcpBib'],
      ['prac', '🎮', 'Zona de Práctica', '#scroll:pcpPract'],
      ['notas', '📊', 'Mis Calificaciones', '#/libreta/' + a.id],
      ['prog', '📈', 'Mi Progreso', '#/alumno/' + a.id],
      ['com', '🔔', 'Comunicados', '#/novedades'],
      ['asis', '📅', 'Asistencia', '#/asistencia'],
      ['logros', '🏆', 'Logros y Premios', '#/alumno/' + a.id],
      ['conf', '⚙️', 'Configuración', '#/cuenta'],
    ];
    return `<aside class="pcp-side" id="pcpSide">
      <div class="pcp-brand"><span class="pcp-brand-ic">${libretin(40)}</span><b>Profe<span>Tok</span></b></div>
      <nav class="pcp-nav">${nav.map(([k, ic, tx, href]) => `<a href="${esc(href)}" class="pcp-nav-it${k === 'inicio' ? ' on' : ''}" data-nav="${esc(href)}"><span class="pcp-nav-ic">${ic}</span><span>${tx}</span></a>`).join('')}</nav>
      <div class="pcp-promo"><div class="pcp-promo-lib">${libretin(74)}</div><b>Aprender es más divertido con ProfeTok</b> 💙</div>
    </aside>`;
  }

  async function pintar(M) {
    const { api, TOK, YO } = CTX;
    MAIN = M;
    let D;
    try { D = await api('refuerzo?alumno=' + HIJO); } catch (e) { M.innerHTML = `<div class="pcp"><div class="card vacio">⚠️ ${esc(e.message)}</div></div>`; return; }
    if (!M.isConnected) return;
    try { const rr = await api('recursos?aula=' + D.aula.id + '&alumno=' + HIJO); REC = rr.recursos || []; } catch (e) { REC = []; }
    if (!M.isConnected) return;
    let AV = { cursos: [], practicar: false }; try { AV = await api('avance?alumno=' + HIJO); } catch (e) {}
    if (!M.isConnected) return;
    // 🧠 Perfil individual (personalización real por alumno). Si falla, el panel sigue con datos base.
    let P = null; try { P = await api('perfil?alumno=' + HIJO); } catch (e) {}
    if (!M.isConnected) return;
    REFT = new Set((P && P.reforzar || []).map(r => normT(r.tema)).concat(P && P.recomendacion && P.recomendacion.tema ? [normT(P.recomendacion.tema)] : []));

    const hijos = YO.hijos || [];
    const a = D.alumno, est = estadoDe(D.estado.nivel), s = D.stats;
    const nombre1 = (a.nombres || '').split(' ')[0];
    const padre1 = ((YO.usuario && YO.usuario.nombre) || '').split(' ')[0] || 'familia';
    const grabaciones = (REC || []).filter(r => r.tipo === 'grabacion');
    const gradoTxt = [D.aula.grado && (D.aula.grado + '.°'), capN(D.aula.nivel)].filter(Boolean).join(' ') || D.aula.nombre || '';

    // Promedio general real (de las notas que existan). Usa la nota de presentación del colegio (c.promedio):
    // número en escala vigesimal ("19.0") o letra (AD/A/B/C). Sin notas → «—» (no inventamos).
    const notas = ((P && P.cursos) || []).filter(c => c.num != null);
    const notaNum = c => { const v = parseFloat(c.promedio); return isNaN(v) ? null : v; };
    const colorNota = c => { const v = notaNum(c); if (v != null) return v >= 14 ? 'nt-ok' : v >= 11 ? 'nt-md' : 'nt-bad'; const L = String(c.promedio || '').toUpperCase(); return /^AD|^A/.test(L) ? 'nt-ok' : /^B/.test(L) ? 'nt-md' : 'nt-bad'; };
    // Promedio general real: promedia c.num (escala interna 0–4 del servidor) y lo muestra en el formato del colegio:
    // vigesimal → "X / 20" (num×5); por letras → AD/A/B/C con los MISMOS umbrales que usa el servidor (letraDe).
    const esNumerica = notas.length > 0 && notas.every(c => notaNum(c) != null);
    const avgNum = notas.length ? notas.reduce((x, c) => x + c.num, 0) / notas.length : null;
    let promVal = '—', promSub = notas.length ? 'General' : 'Sin notas aún';
    if (avgNum != null) promVal = esNumerica ? (Math.round(avgNum * 5 * 10) / 10) + ' / 20'
      : (avgNum >= 3.5 ? 'AD' : avgNum >= 2.5 ? 'A' : avgNum >= 1.75 ? 'B' : 'C');
    // Avance general real: mezcla de clases completadas y dominio practicado; si no hay, usa asistencia.
    const ratios = [];
    if (grabaciones.length) ratios.push(grabaciones.filter(r => r.progreso && r.progreso.estado === 'completo').length / grabaciones.length);
    if (P && P.progreso.dominioPromedio != null) ratios.push(P.progreso.dominioPromedio / 100);
    const avance = ratios.length ? Math.round(ratios.reduce((x, y) => x + y, 0) / ratios.length * 100) : (s.asistencia != null ? s.asistencia : 0);

    const R = (P && P.recomendacion) || D.recomendacion;
    const sug = (P && P.recursosSugeridos) || [];
    const sug0 = sug.map(x => (REC || []).find(r => r.id == x.id)).filter(Boolean)[0] || null;

    // Chip de un hijo en el selector superior
    const chip = h => `<button class="pcp-hijo${h.id === HIJO ? ' on' : ''}" data-hijo="${h.id}">${fotoDe(h.id, h.foto, h.nombres)}<span class="pcp-hijo-tx"><b>${esc((h.nombres || '').split(' ')[0])}</b><small>${esc(h.aula || (h.grado ? h.grado + '.°' : ''))}</small></span></button>`;

    // Tarjeta de estadística del héroe
    const stat = (ic, cls, titulo, valor, sub, href) => `<${href ? 'a' : 'div'} class="pcp-stat ${cls}"${href ? ` href="${esc(href)}"` : ''}><span class="pcp-stat-ic">${ic}</span><div class="pcp-stat-tx"><small>${esc(titulo)}</small><b>${esc(valor)}</b>${sub ? `<i>${esc(sub)}</i>` : ''}</div>${href ? '<span class="pcp-stat-ch">›</span>' : ''}</${href ? 'a' : 'div'}>`;

    M.innerHTML = `<div class="pcp" id="pcpTop">
      ${sidebar(a)}
      <div class="pcp-wrap">
        <header class="pcp-topbar">
          <div class="pcp-hijos">
            <button class="pcp-burger" id="pcpBurger" aria-label="Menú">☰</button>
            <span class="pcp-hijos-lb">👨‍👩‍👧 Mis hijos:</span>
            <div class="pcp-hijos-row">${hijos.map(chip).join('')}</div>
          </div>
          <div class="pcp-acc">
            <a class="pcp-bell" href="#/novedades" title="Novedades">🔔${YO.noLeidos ? `<span class="pcp-bell-n">${YO.noLeidos}</span>` : ''}</a>
            <a class="pcp-user" href="#/cuenta" title="Mi cuenta"><span class="pcp-user-av">${esc((padre1[0] || 'P').toUpperCase())}</span><span class="pcp-user-nm">${esc((YO.usuario && YO.usuario.nombre) || 'Mi cuenta')}</span></a>
          </div>
        </header>

        <div class="pcp-scroll">
          <!-- HERO: saludo + perfil del alumno + estadísticas reales -->
          <section class="pcp-hero">
            <div class="pcp-hero-id">
              <div class="pcp-hero-foto">${fotoDe(a.id, a.foto, a.nombres)}<span class="pcp-hero-grado">${esc(gradoTxt)}</span></div>
              <div class="pcp-hero-hi">
                <h1>¡Hola, ${esc(capN(padre1))}!</h1>
                <p>Aquí tienes el resumen académico de <b>${esc(nombre1)}</b> 💗</p>
                <div class="pcp-hero-meta"><span class="chip">${esc(D.colegio.nombre || '')}</span><span class="chip" style="background:${est.bg};color:${est.c}">${est.emoji} ${est.t}</span><span class="chip">📅 ${esc(D.aula.anio || '')}</span></div>
              </div>
            </div>
            <div class="pcp-stats">
              ${stat('✅', 'st-ok', 'Asistencia', (s.asistencia != null ? s.asistencia + '%' : '—'), s.asistencia != null ? 'Últimos 30 días' : 'Sin registro aún', '#/asistencia')}
              ${stat('⭐', 'st-am', 'Promedio', promVal, promSub, '#/libreta/' + a.id)}
              ${stat('🏆', 'st-am', 'Logros', (D.logros.ganadas || 0), (D.logros.xp || 0) + ' pts', '#/alumno/' + a.id)}
            </div>
          </section>

          <!-- FILA PRINCIPAL: recomendación de Libretín + próxima clase en vivo -->
          <div class="pcp-row2">
            <section class="pcp-reco">
              <div class="pcp-reco-body">
                <div class="pcp-reco-h"><span class="pcp-reco-badge">⭐</span> Recomendaciones de Libretín</div>
                ${R.general
        ? `<p class="pcp-reco-tx">${esc(R.motivo)}</p>`
        : `<div class="pcp-reco-need">${esc(nombre1)} necesita reforzar:</div>
                     <div class="pcp-reco-pill">${esc(R.tema || R.curso || '')}</div>
                     ${sug0
          ? `<div class="pcp-reco-sugl">Te recomendamos:</div>
                          <button class="pcp-reco-sug" data-rec="${sug0.id}"><span class="pcp-reco-sug-ic">${sug0.tipo === 'grabacion' ? '🎬' : (sug0.embed ? '🎮' : '🔗')}</span><span class="pcp-reco-sug-tx"><b>${esc(sug0.titulo)}</b><small>${esc(sug0.tema || R.curso || '')}</small></span><span class="pcp-reco-sug-go">▶</span></button>`
          : (R.practicable ? `<p class="pcp-reco-tx small">${esc(R.motivo)}</p>` : `<p class="pcp-reco-tx small">${esc(R.motivo)}</p>`)}`}
                <div class="pcp-reco-acts">
                  ${!R.general && R.practicable && R.curso_id ? `<button class="pcp-btn pcp-btn-pur" data-prac="${R.curso_id}">🎮 Practicar ahora</button>` : ''}
                  <button class="pcp-btn pcp-btn-ghost" data-scroll="pcpDominio">Ver recomendaciones ›</button>
                </div>
              </div>
              <div class="pcp-reco-lib">
                <div class="pcp-reco-bubble">¡Tú puedes, ${esc(nombre1)}! 💜</div>
                ${libretin(170)}
              </div>
            </section>

            <section class="pcp-vivo">
              <div class="pcp-card-h"><b>📅 Próxima clase en vivo</b></div>
              ${s.claseEnVivo
        ? `<div class="pcp-vivo-body"><span class="chip pcp-vivo-chip">${esc(D.cursos[0] ? D.cursos[0].nombre : 'Clase')}</span>
             <div class="pcp-vivo-ti">${esc(D.aula.nombre || 'Aula de Refuerzo')}</div>
             <div class="small muted">${D.aula.horario ? esc(D.aula.horario) : 'Sala activada por tu docente'}${D.docente ? ' · 👩‍🏫 ' + esc(D.docente) : ''}</div>
             <a class="pcp-btn pcp-btn-blue" href="${esc(D.aula.meet)}" target="_blank" rel="noopener">🎥 Entrar a la clase</a></div>`
        : `<div class="refz-empty"><div style="font-size:30px">🗓️</div><p class="small muted">Cuando tu docente programe una clase en vivo (Google Meet o Zoom), aparecerá aquí con su fecha, hora y acceso.</p></div>`}
            </section>
          </div>

          <!-- FILA: tareas · clases grabadas · mi progreso -->
          <div class="pcp-row3" id="pcpClases">
            <section class="pcp-card pcp-tareas">
              <div class="pcp-card-h"><b>📋 Tareas y Actividades</b><a class="pcp-link" href="#/alumno/${a.id}">Ver todas ›</a></div>
              ${(P && P.pendientes && P.pendientes.length)
        ? `<div class="pcp-tlist">${P.pendientes.slice(0, 4).map(t => `<div class="pcp-trow"><span class="pcp-tdot"></span><span class="pcp-ttx"><b>${esc(t.titulo)}</b>${t.curso ? `<small>${esc(t.curso)}</small>` : ''}</span><span class="pcp-tfe">${esc(fmtFecha(t.entrega))}</span></div>`).join('')}</div>`
        : `<div class="refz-empty"><div style="font-size:28px">✅</div><p class="small muted">${esc(nombre1)} no tiene tareas pendientes por ahora.</p></div>`}
            </section>

            <section class="pcp-card pcp-grab">
              <div class="pcp-card-h"><b>🎬 Clases Grabadas</b>${grabaciones.length ? `<button class="pcp-link" data-tipo="video">Ver todas ›</button>` : ''}</div>
              ${grabaciones.length
        ? `<div class="pcp-grabrow">${grabaciones.slice(0, 2).map(grabCard).join('')}</div>`
        : `<div class="refz-empty"><div style="font-size:28px">🎬</div><p class="small muted">Aún no hay clases grabadas. Cuando tu docente publique una, aparecerá aquí con su miniatura, duración, tema y docente.</p></div>`}
            </section>

            <section class="pcp-card pcp-prog">
              <div class="pcp-card-h"><b>📈 Mi Progreso en el Aula</b></div>
              <div class="pcp-prog-body">
                ${anillo(avance, 'Avance')}
                <div class="pcp-prog-list">
                  <div><span>✅ Videos vistos</span><b>${s.vistos || 0}${grabaciones.length ? ' / ' + grabaciones.length : ''}</b></div>
                  <div><span>🎮 Prácticas realizadas</span><b>${s.practicasRealizadas || 0}</b></div>
                  <div><span>🎬 Clases completadas</span><b>${s.completados || 0}${grabaciones.length ? ' / ' + grabaciones.length : ''}</b></div>
                  <div><span>🔴 Clases en vivo</span>${pronto}</div>
                </div>
              </div>
              <a class="pcp-link" href="#/alumno/${a.id}">Ver detalle ›</a>
            </section>
          </div>

          <!-- FILA: biblioteca · práctica · calificaciones · logros -->
          <div class="pcp-row4">
            <section class="pcp-card pcp-bib" id="pcpBib">
              <div class="pcp-card-h"><b>📚 Mi Biblioteca Educativa</b>${(REC || []).length ? `<span class="chip">${REC.length}</span>` : ''}</div>
              <div class="pcp-tiles">
                <button class="pcp-tile tl-vid" data-tipo="video"><span>🎬</span><b>Videos</b><i>${grabaciones.length}</i></button>
                <button class="pcp-tile tl-jue" data-tipo="juego"><span>🎮</span><b>Actividades</b><i>${(REC || []).filter(r => r.tipo !== 'grabacion' && r.embed).length}</i></button>
                <button class="pcp-tile tl-enl" data-tipo="enlace"><span>🔗</span><b>Material</b><i>${(REC || []).filter(r => r.tipo !== 'grabacion' && !r.embed).length}</i></button>
              </div>
              ${D.cursos.length
        ? `<div class="pcp-cursos">${D.cursos.map(c => { const n = (REC || []).filter(r => (r.curso_id || 0) === (c.id || -1)).length; return `<button class="pcp-curso" data-curso="${c.id}" style="--cc:${esc(c.color || '#38bdf8')}"><span class="pcp-curso-dot"></span><b>${esc(c.nombre)}</b><span class="chip">${n ? n + ' material' + (n > 1 ? 'es' : '') : 'Sin material'}</span></button>`; }).join('')}</div>`
        : `<p class="small muted">Aquí verás los cursos de ${esc(nombre1)} con sus videos, fichas y actividades por tema.</p>`}
            </section>

            <section class="pcp-card pcp-pract" id="pcpPract">
              <div class="pcp-card-h"><b>🎮 Zona de Práctica</b>${AV.cursos.length ? `<span class="chip">${AV.cursos.length}</span>` : ''}</div>
              <p class="small muted">Aprende jugando con Libretín: <b>${esc(nombre1)} resuelve</b> y tú lo acompañas. 💙</p>
              ${AV.cursos.length
        ? `<div class="pcp-praclist">${AV.cursos.map(c => { const prom = c.dominio.length ? Math.round(c.dominio.reduce((x, d) => x + d.valor, 0) / c.dominio.length) : 0; return `<button class="pcp-pracit" data-prac="${c.id}"><span class="pcp-pracit-dot" style="background:${esc(c.color || '#38bdf8')}"></span><span class="pcp-pracit-tx"><b>${esc(c.nombre)}</b><small>${c.dominio.length} tema${c.dominio.length > 1 ? 's' : ''} · dominio ${prom}/100</small></span><span class="pcp-pracit-go">Practicar ▶</span></button>`; }).join('')}</div>`
        : `<div class="refz-empty"><div style="font-size:28px">🎮</div><p class="small muted">Cuando el docente publique ejercicios, aquí podrás practicar con ${esc(nombre1)} por curso y tema, con pistas y explicaciones de Libretín.</p></div>`}
            </section>

            <section class="pcp-card pcp-notas">
              <div class="pcp-card-h"><b>📊 Mis Calificaciones</b><a class="pcp-link" href="#/libreta/${a.id}">Ver todas ›</a></div>
              ${notas.length
        ? `<div class="pcp-notaslist">${notas.slice(0, 5).map(c => `<div class="pcp-notarow"><span class="pcp-nota-dot" style="background:${esc(c.color || '#38bdf8')}"></span><span class="pcp-nota-cu">${esc(c.nombre)}</span><b class="pcp-nota-vl ${colorNota(c)}">${esc(c.promedio)}</b></div>`).join('')}</div>`
        : `<div class="refz-empty"><div style="font-size:28px">📝</div><p class="small muted">Cuando el docente registre notas de ${esc(nombre1)}, aparecerán aquí por curso.</p></div>`}
            </section>

            <section class="pcp-card pcp-logros">
              <div class="pcp-card-h"><b>🏆 Mis Logros</b><a class="pcp-link" href="#/alumno/${a.id}">Ver ›</a></div>
              <div class="pcp-logros-body">
                <div class="pcp-logros-med">🏅</div>
                <div class="pcp-logros-tx"><b>${(D.logros.ganadas || 0)} insignia${(D.logros.ganadas || 0) === 1 ? '' : 's'}</b><small>${esc((P && P.logros && P.logros.nivelEmoji) || '⭐')} Nivel ${(P && P.logros && P.logros.nivel) || 1}${P && P.logros && P.logros.nivelNombre ? ' · ' + esc(P.logros.nivelNombre) : ''}</small><i>${(D.logros.xp || 0)} puntos</i></div>
              </div>
            </section>
          </div>

          <!-- PERSONALIZACIÓN: cómo va este alumno (datos reales de su práctica) -->
          ${(P && (P.domina.length || P.aprendiendo.length || P.reforzar.length)) ? bloqueDominio(P, nombre1) : ''}

          <div class="pcp-pie">🎓 <b>ProfeTok</b> · Aprender hoy, construir un mejor mañana ❤ &nbsp;·&nbsp; <span class="pcp-pie-tu">¡Tú puedes, ${esc(nombre1)}!</span></div>
        </div>
      </div>
    </div>`;

    // ——— Enlaces y acciones (todo real) ———
    M.querySelectorAll('[data-hijo]').forEach(el => el.onclick = () => { const id = +el.dataset.hijo; if (id !== HIJO) { HIJO = id; pintar(M); } });
    M.querySelectorAll('[data-rec]').forEach(el => el.onclick = () => { const r = (REC || []).find(x => x.id == el.dataset.rec); if (r) reproducir(r); });
    M.querySelectorAll('[data-curso]').forEach(el => el.onclick = () => { const c = (D.cursos || []).find(x => x.id == el.dataset.curso); if (c) verCurso(c); });
    M.querySelectorAll('[data-prac]').forEach(el => el.onclick = () => practicarCurso(+el.dataset.prac));
    M.querySelectorAll('[data-tipo]').forEach(el => el.onclick = () => verTipo(el.dataset.tipo, D));
    M.querySelectorAll('[data-scroll]').forEach(el => el.onclick = () => { const t = M.querySelector('#' + el.dataset.scroll); if (t) t.scrollIntoView({ behavior: 'smooth', block: 'start' }); });
    // Navegación lateral: scroll para secciones de esta página; las rutas reales las maneja el router por el href.
    M.querySelectorAll('[data-nav]').forEach(el => el.onclick = e => {
      const h = el.dataset.nav;
      if (h.startsWith('#scroll:')) { e.preventDefault(); const id = h.slice(8); const t = id === 'top' ? M.querySelector('#pcpTop') : M.querySelector('#' + id); if (t) t.scrollIntoView({ behavior: 'smooth', block: 'start' }); M.querySelectorAll('.pcp-nav-it').forEach(n => n.classList.remove('on')); el.classList.add('on'); cerrarDrawer(); }
      else { cerrarDrawer(); }
    });
    const burger = M.querySelector('#pcpBurger'); if (burger) burger.onclick = () => { const p = M.querySelector('.pcp'); if (p) p.classList.toggle('drawer'); };
    function cerrarDrawer() { const p = M.querySelector('.pcp'); if (p) p.classList.remove('drawer'); }
  }

  // 📊 Bloque «Cómo va {nombre}»: domina / aprendiendo / a reforzar + dónde más se equivoca (todo real).
  function bloqueDominio(P, nombre1) {
    const chip = (d, cls) => `<span class="pcp-dchip ${cls}" style="--cc:${esc(d.color || '#38bdf8')}"><b>${esc(d.tema)}</b><small>${esc(d.curso)}</small><i>${d.valor}/100</i></span>`;
    const col = (emoji, titulo, arr, cls, vacio) => `<div class="pcp-dcol"><div class="pcp-dcol-h">${emoji} ${titulo} <span class="chip">${arr.length}</span></div>${arr.length ? `<div class="pcp-dchips">${arr.map(d => chip(d, cls)).join('')}</div>` : `<p class="small muted">${vacio}</p>`}</div>`;
    const err = (P.erroresFrecuentes || []).slice(0, 3);
    return `<section class="pcp-card pcp-dominio" id="pcpDominio">
      <div class="pcp-card-h"><b>📊 Cómo va ${esc(nombre1)}</b><span class="chip pcp-chip-pur">personalizado</span></div>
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
  function practicarCurso(cid) {
    const nom = ((CTX.YO.hijos || []).find(h => h.id === HIJO)?.nombres || '').split(' ')[0] || '';
    const { ov, cerrar } = overlay('<div id="prMount" class="pr-mount"><div class="pr-load">Cargando…</div></div>', () => { if (MAIN && MAIN.isConnected) pintar(MAIN); });
    const mount = ov.querySelector('#prMount');
    if (window.PRACTICA) window.PRACTICA.jugar({ api: CTX.api, mount, alumno: HIJO, curso: cid, nombre: nom, onCerrar: cerrar });
    else { mount.innerHTML = '<div class="pr-empty">No se pudo cargar la práctica.</div><button class="btn" id="prX">Cerrar</button>'; mount.querySelector('#prX').onclick = cerrar; }
  }

  // El router entrega TODO el contenedor de la app; el panel construye su propio marco (barra lateral + cabecera).
  function montar(root, ctx) {
    CTX = ctx; if (ctx.esc) esc = ctx.esc; ROOT = root;
    const hijos = ctx.YO.hijos || [];
    if (!hijos.length) { root.innerHTML = `<div class="pcp"><div class="pcp-wrap"><div class="pcp-scroll"><div class="card vacio" style="margin:40px auto;max-width:460px">${libretin(120)}<br>Aún no tienes hijos vinculados. Pide al docente o a la secretaría tu enlace de invitación.<br><a class="btn sec sm" href="#/cuenta" style="margin-top:12px">Mi cuenta</a></div></div></div></div>`; return; }
    if (!HIJO || !hijos.some(h => h.id === HIJO)) HIJO = hijos[0].id;
    pintar(root);
  }

  window.REFUERZO = { montar };
})();
