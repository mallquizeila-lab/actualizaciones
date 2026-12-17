// 🎓 Aula de Refuerzo — página de la familia (cuenta del padre; el padre acompaña a su hijo).
// Fase 1: acceso + interfaz + datos académicos REALES. El layout sigue la referencia del socio.
// Lo que todavía no existe (clases grabadas, biblioteca navegable, zona de práctica) se muestra
// con un diseño atractivo pero marcado «Muy pronto» (sin botones ni datos falsos).
// Respeta colores, logo e identidad actuales de ProfeTok.
(() => {
  let CTX = null, HIJO = null, esc = s => String(s == null ? '' : s);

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

  async function pintar(M) {
    const { api, TOK } = CTX;
    let D;
    try { D = await api('refuerzo?alumno=' + HIJO); } catch (e) { M.innerHTML = `<div class="card vacio">⚠️ ${esc(e.message)}</div>`; return; }
    if (!M.isConnected) return;
    const hijos = CTX.YO.hijos || [];
    const a = D.alumno, est = estadoDe(D.estado.nivel), rec = D.recomendacion, s = D.stats;
    const nombre1 = (a.nombres || '').split(' ')[0];
    const foto = a.foto ? `<img class="refz-foto" src="/api/foto/alumno/${a.id}?t=${encodeURIComponent(TOK)}" alt="">` : `<span class="refz-foto refz-foto-ph">${esc((a.nombres || '?')[0])}</span>`;

    M.innerHTML = `
    <!-- FILA 0: perfil · hero · recomendación -->
    <div class="refz-g0">
      <div class="card refz-perfil">
        ${hijos.length > 1 ? `<select id="refzHijo" class="refz-hijo">${hijos.map(h => `<option value="${h.id}" ${h.id === HIJO ? 'selected' : ''}>${esc(h.nombres)}</option>`).join('')}</select>` : ''}
        <div class="refz-perfil-top">${foto}
          <b class="refz-nom">${esc((a.nombres || '') + ' ' + (a.apellidos || ''))}</b>
          <span class="chip">${esc([D.aula.nivel, D.aula.grado && (D.aula.grado + '.°'), D.aula.seccion && ('"' + D.aula.seccion + '"')].filter(Boolean).join(' · ') || D.aula.nombre || '')}</span>
          <div class="small muted" style="margin-top:4px">🏫 ${esc(D.colegio.nombre || '')}</div>
          <div class="small muted">📅 Año académico ${esc(D.aula.anio)}</div>
          <div class="chip" style="background:${est.bg};color:${est.c};margin-top:6px">${est.emoji} ${est.t}</div>
        </div>
        <div class="refz-rows">
          ${fila('🏅', 'Logros', (D.logros.ganadas || 0) + '/' + (D.logros.total || 0), '#/alumno/' + a.id)}
          ${fila('⭐', 'Puntos', (D.logros.xp || 0), '#/alumno/' + a.id)}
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
        <div class="fila entre"><b>💡 Recomendación de Libretín</b>${rec.general ? '<span class="chip">general</span>' : ''}</div>
        ${rec.general
          ? `<p class="refz-reco-tx">${esc(rec.motivo)}</p>`
          : `<p class="refz-reco-tx">${esc(nombre1)} necesita reforzar <b>${esc(rec.curso)}</b>${rec.tema ? ` — tema: <b>${esc(rec.tema)}</b>` : ''}.</p>
             <div class="refz-reco-box"><span class="refz-reco-ic">📚</span><div><div class="small"><b>${esc(rec.curso)}</b></div><div class="small muted">Promedio actual: ${esc(rec.promedio)}</div></div></div>`}
        <div class="small muted" style="margin-top:8px">📊 Basado en las notas reales de ${esc(nombre1)}, no en suposiciones.</div>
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
        <div class="fila entre"><b>▶️ Clases grabadas</b>${pronto}</div>
        <div class="refz-grab-cards">
          ${[0, 1, 2].map(() => `<div class="refz-gcard"><div class="refz-gthumb"><span>▶</span></div><div class="refz-gmeta"><div class="refz-sk refz-sk-t"></div><div class="refz-sk refz-sk-s"></div></div></div>`).join('')}
        </div>
        <p class="small muted">Cada clase mostrará <b>miniatura, duración, docente y tema</b>. El docente las publicará por enlace seguro (no es grabación automática de Meet/Zoom).</p>
      </div>

      <div class="card refz-prog">
        <div class="fila entre"><b>📊 Mi progreso en el Aula</b></div>
        <div class="refz-prog-top">${anillo(s.asistencia)}<div><div style="font-weight:800">Asistencia</div><div class="small muted">últimos 30 días</div></div></div>
        <div class="refz-prog-list">
          <div><span>▶️ Videos vistos</span><b>${s.videosVistos}</b></div>
          <div><span>🎮 Prácticas realizadas</span><b>${s.practicasRealizadas}</b></div>
          <div><span>🎬 Clases completadas</span>${pronto}</div>
          <div><span>🔴 Clases en vivo asistidas</span>${pronto}</div>
        </div>
        <a class="refz-link" href="#/alumno/${a.id}">Ver mi avance ›</a>
      </div>
    </div>

    <!-- FILA 2: biblioteca · zona de práctica -->
    <div class="grid g2">
      <div class="card refz-bib">
        <div class="fila entre"><b>📚 Mi biblioteca educativa</b>${D.cursos.length ? '' : pronto}</div>
        ${D.cursos.length
          ? `<div class="refz-cats">${D.cursos.map(c => `<div class="refz-cat" style="--cc:${esc(c.color || '#38bdf8')}"><span class="refz-cat-dot"></span><b>${esc(c.nombre)}</b>${c.promedio ? `<span class="chip">${esc(c.promedio)}</span>` : ''}</div>`).join('')}</div>
             <p class="small muted" style="margin-top:8px">Estos son los cursos de ${esc(nombre1)}. Pronto podrás abrir videos, fichas y actividades por tema dentro de cada uno. ${pronto}</p>`
          : '<p class="small muted">Aquí verás los cursos de tu hijo(a) con sus videos, fichas y actividades por tema.</p>'}
      </div>

      <div class="card refz-pract">
        <div class="fila entre"><b>🎮 Zona de práctica</b>${pronto}</div>
        <p class="small muted">Aprende jugando y demuestra lo que sabes:</p>
        <ul class="refz-check">
          <li>✅ Ejercicios interactivos</li>
          <li>✅ Evaluaciones cortas</li>
          <li>✅ Fichas descargables</li>
          <li>✅ Retos educativos</li>
        </ul>
        <p class="small muted">Lo activaremos para que practiques junto a tu hijo(a) y reforcéis lo aprendido.</p>
      </div>
    </div>

    <!-- Accesos rápidos (enlazan a secciones que YA funcionan) -->
    <h3 class="refz-h">⚡ Accesos rápidos</h3>
    <div class="grid g4">
      <a class="card refz-acceso" href="#/asistencia"><span>📅</span><b>Asistencia</b></a>
      <a class="card refz-acceso" href="#/novedades"><span>🔔</span><b>Novedades</b></a>
      <a class="card refz-acceso" href="#/alumno/${a.id}"><span>📋</span><b>Ficha del alumno</b></a>
      <a class="card refz-acceso" href="#/libreta/${a.id}"><span>📖</span><b>Libreta de notas</b></a>
    </div>

    <div class="refz-pie">🎓 <b>ProfeTok:</b> Aprender hoy, construir un mejor mañana ❤ &nbsp;·&nbsp; <span class="refz-pie-tu">¡Tú puedes!</span></div>
    <p class="small muted" style="margin:10px 2px 4px">💡 Clases grabadas, biblioteca navegable y zona de práctica llegan en las próximas actualizaciones. Todo lo que ves aquí ya usa los datos reales de ${esc(nombre1)}.</p>`;

    const exp = M.querySelector('#refzExplorar'); if (exp) exp.onclick = () => M.querySelector('#refzSecciones')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    const sel = M.querySelector('#refzHijo'); if (sel) sel.onchange = () => { HIJO = +sel.value; pintar(M); };
  }

  function montar(main, ctx) {
    CTX = ctx; if (ctx.esc) esc = ctx.esc;
    const hijos = ctx.YO.hijos || [];
    if (!hijos.length) { main.innerHTML = `<div class="card vacio">${libretin(120)}<br>Aún no tienes hijos vinculados. Pide al docente tu enlace de invitación.</div>`; return; }
    if (!HIJO || !hijos.some(h => h.id === HIJO)) HIJO = hijos[0].id;
    pintar(main);
  }

  window.REFUERZO = { montar };
})();
