// Panel de ShortForge (sin librerías).
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} } };
const today = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
const addDays = (s, n) => { const d = new Date(s + 'T12:00:00'); d.setDate(d.getDate() + n); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
const fmtDay = s => new Date(s + 'T12:00:00').toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'long' });

let S = null, tab = store.get('tab', 'hoy'), sig = '', filter = store.get('filter', 'revisar');
// Títulos con nombres automáticos de archivo (ej. "AQMAfOm7Jn...") se muestran legibles.
const nice = t => { t = String(t || ''); return /^\S{25,}/.test(t.replace(/ /g, '')) && t.split(' ').some(w => w.length > 25) ? 'Video subido (' + t.slice(0, 6) + '…)' : t; };
// Errores explicados en palabras simples, con qué hacer.
const AYUDA = [
  [/cuota|quota|agotad|rate.?limit|429|ningún motor/i, 'Las IA gratis llegaron a su límite por ahora. El sistema reintenta solo; para no esperar, agrega motores de reserva (GitHub, OpenRouter) en Ajustes.'],
  [/no pude mirar|ver imágenes|visión/i, 'Ninguna IA pudo "ver" el video en este momento. Se reintenta solo en 2 horas, o pulsa "Intentar ahora" más tarde.'],
  [/ENOSPC|no space|espacio/i, 'Tu disco está lleno. Borra videos viejos o pulsa Ajustes → Mantenimiento → Limpiar ahora.'],
  [/ffmpeg/i, 'Falta ffmpeg o falló al armar el video. Abre start.bat de nuevo; si sigue, genera un reporte en Ajustes y mándamelo.'],
  [/navegador|chromium|\bchrome\b|\bedge\b/i, 'El navegador que dibuja el video (Edge/Chrome) no arrancó. Cierra las ventanas de Edge/Chrome abiertas y pulsa Rehacer; si sigue, libera espacio en el disco (o instala Google Chrome). Si vuelve a fallar, genera un reporte en Ajustes → Mantenimiento y mándamelo.'],
  [/chatterbox|voz clonada/i, 'La voz clonada no está disponible. Revisa que Chatterbox esté instalado (instalar_ia_local.bat).'],
  [/whisper|transcrib/i, 'No se pudo escuchar el audio. Revisa que Whisper esté instalado (instalar_ia_local.bat).'],
  [/clave|api key|unauthorized|401|403|invalid/i, 'Una clave no es válida o venció. Ve a Ajustes, pega una nueva y pulsa Probar.'],
  [/ENOENT|no encuentro|ya no está/i, 'Falta un archivo (quizás se movió o borró el video original). Súbelo de nuevo.'],
];
const ayuda = e => (AYUDA.find(([re]) => re.test(e || '')) || [, 'Si se repite, genera un reporte en Ajustes → Mantenimiento y mándamelo.'])[1];
// Nombre del archivo al descargar: "titulo-del-video-youtube.mp4"
const fname = (j, k) => String(nice(j.title || j.topic || 'video')).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) + '-' + k + '.mp4';
const STATUS = { elegir: '🎭 Elige las voces', cola: 'En cola', produciendo: 'Produciendo', revisar: 'Por revisar', aprobado: 'Aprobado', programado: 'Programado', publicado: 'Publicado', error: 'Error', dividido: 'Dividido en Shorts' };

async function api(u, o) {
  const r = await fetch(u, o === undefined ? {} : { method: 'POST', headers: { 'x-sf': '1', 'content-type': 'application/json' }, body: JSON.stringify(o) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) throw new Error(j.error || 'Error ' + r.status);
  return j;
}
async function uploadFile(file, q) {
  const r = await fetch('/api/upload?' + new URLSearchParams(q), { method: 'POST', headers: { 'x-sf': '1' }, body: file });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) throw new Error(j.error || 'No se pudo subir');
}
function toast(m) { const t = $('#toast'); t.textContent = m; t.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => t.hidden = true, 3500); }
const guard = fn => async el => { try { await fn(el); } catch (e) { alert(e.message); } };
const chName = id => S.channels.find(c => c.id === id)?.name || '(canal borrado)';
const status = s => `<span class="chip st-${s}">${STATUS[s] || s}</span>`;
const logoHtml = c => c.logo ? `<img class="logo" src="/files/logos/${c.id}.png?v=${c.logo}" alt="">` : `<div class="logo" style="background:${esc(c.color || '#14532d')}">${esc((c.name || '?')[0])}</div>`;

// Markdown sencillo para las respuestas del asistente: títulos, negritas, listas y separadores.
function md(t) {
  const inline = x => esc(x).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/(^|[^*])\*([^*\s][^*]*?)\*(?!\*)/g, '$1<i>$2</i>').replace(/`([^`]+)`/g, '<code>$1</code>');
  let html = '', list = false, code = null, tabla = [];
  const cerrarTabla = () => {
    if (!tabla.length) return;
    const filas = tabla.filter(r => !/^\s*\|?\s*:?-{2,}/.test(r)).map(r => r.trim().replace(/^\||\|$/g, '').split('|').map(c => c.trim()));
    html += '<div class="mdt"><table>' + filas.map((f, i) => '<tr>' + f.map(c => i ? `<td>${inline(c)}</td>` : `<th>${inline(c)}</th>`).join('') + '</tr>').join('') + '</table></div>';
    tabla = [];
  };
  for (const raw of String(t || '').split('\n')) {
    if (/^\s*```/.test(raw)) { if (code === null) { if (list) { html += '</ul>'; list = false; } cerrarTabla(); code = []; } else { html += `<pre class="mdc">${esc(code.join('\n'))}</pre>`; code = null; } continue; }
    if (code !== null) { code.push(raw); continue; }
    if (/^\s*\|.*\|\s*$/.test(raw)) { if (list) { html += '</ul>'; list = false; } tabla.push(raw); continue; }
    cerrarTabla();
    const l = raw.trimEnd(), li = l.match(/^\s*(?:[-*•]|\d+[.)])\s+(.*)$/);
    if (li) { if (!list) { html += '<ul>'; list = true; } html += '<li>' + inline(li[1]) + '</li>'; continue; }
    if (list) { html += '</ul>'; list = false; }
    const h = l.match(/^(#{1,4})\s+(.*)$/);
    if (h) html += `<h4 class="mdh">${inline(h[2])}</h4>`;
    else if (/^\s*(-{3,}|\*{3,})\s*$/.test(l)) html += '<hr>';
    else if (l.trim()) html += '<p>' + inline(l) + '</p>';
  }
  cerrarTabla();
  if (code !== null) html += `<pre class="mdc">${esc(code.join('\n'))}</pre>`;
  return html + (list ? '</ul>' : '');
}

// ---------- Estado y refresco ----------
async function refresh(force) {
  S = await api('/api/state');
  const cur = S.jobs.find(j => j.id === S.worker.current);
  $('#worker').innerHTML = cur ? `<b>Produciendo${cur.inicio ? ' (' + Math.round((Date.now() - cur.inicio) / 60000) + ' min)' : ''}:</b><br>${esc(chName(cur.channelId))}<br><span style="opacity:.8">${esc(cur.log.at(-1) || '')}</span><br>${S.jobs.filter(j => j.status === 'cola').length} en cola` : '';
  const rev = S.jobs.filter(j => j.status === 'revisar' || j.status === 'elegir').length;
  $('#badge').textContent = rev || '';
  const s2 = JSON.stringify([S.jobs.map(j => j.id + j.status + (j.result?.dir || '') + (j.status === 'produciendo' ? j.progress || '' : '')), S.channels.length, S.worker.current]);
  if (force || (s2 !== sig && ['hoy', 'videos', 'calendario', 'virales'].includes(tab))) render();
  sig = s2;
  if (tab === 'desarmar' && Date.now() - DSt > 5000 && (DS || []).some(d => !['listo', 'error'].includes(d.estado))) loadDS().catch(() => {});
  if (tab === 'estadisticas' && Date.now() - BRt > 30000) loadBrain(true).catch(() => {});
  if (tab === 'mando' && Date.now() - MDt > 15000) loadMando().catch(() => {});
  if (tab === 'centroia' && Date.now() - CIt > 5000) cargarCI();
  if (tab === 'viral' && Date.now() - VSt > 5000 && document.activeElement?.tagName !== 'INPUT') loadViral().catch(() => {});
  if (tab === 'recop' && Date.now() - RPt > 20000) loadRecop().catch(() => {});
  if (tab === 'virales' && Date.now() - VKt > 20000) { VKt = Date.now(); api('/api/virales/tick', {}).catch(() => {}); }
  if (Date.now() - CMt > (tab === 'comentarios' ? 15000 : 120000)) loadComments().catch(() => {});
  document.querySelectorAll('[data-log]').forEach(el => { const j = S.jobs.find(x => x.id === el.dataset.log); if (j) { el.innerHTML = j.log.map(esc).join('<br>'); el.scrollTop = 1e6; } });
}
function render() {
  document.querySelectorAll('nav button').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
  $('#main').innerHTML = VIEWS[tab]();
  if (tab === 'chat') { const m = $('.msgs'); if (m) m.scrollTop = 1e6; }
}

// ---------- Vistas ----------
const VIEWS = {};

let FL = null, FLcargando = false;
async function loadFakelive() { if (FLcargando) return; FLcargando = true; try { FL = await api('/api/fakelive/config'); } catch (e) { FL = { error: e.message, regalos: [], meta: {}, voz: {} }; } FLcargando = false; if (tab === 'fakelive') render(); }
function flRecoger() {
  if (!FL) return;
  FL.usuario_tiktok = ($('#fl-user') || {}).value || '';
  FL.idle = ($('#fl-idle') || {}).value || 'clips/idle.mp4';
  FL.meta = { objetivo: +(($('#fl-obj') || {}).value) || 500, titulo: ($('#fl-tit') || {}).value || '', premio_texto: ($('#fl-ptxt') || {}).value || '', premio_clip: ($('#fl-pclip') || {}).value || '' };
  FL.voz = { activa: !!(($('#fl-voz') || {}).checked), plantilla: ($('#fl-vtxt') || {}).value || '' };
  const regs = {};
  document.querySelectorAll('input.fl').forEach(inp => { const i = inp.dataset.i, k = inp.dataset.k; (regs[i] = regs[i] || {})[k] = inp.value; });
  FL.regalos = Object.keys(regs).map(i => ({ nombre: regs[i].nombre || '', etiqueta: regs[i].etiqueta || '', valor: +regs[i].valor || 0, clip: regs[i].clip || '' }));
}

VIEWS.fakelive = () => {
  const over = location.origin + '/fakelive/overlay.html';
  if (!FL) { loadFakelive(); return `<h1>🎭 Fake Live TikTok</h1><p class="sub">Cargando…</p>`; }
  const m = FL.meta || {}, v = FL.voz || {};
  const filas = (FL.regalos || []).map((g, i) => `<tr>
    <td><input class="fl" data-i="${i}" data-k="nombre" value="${esc(g.nombre || '')}" placeholder="Rose"></td>
    <td><input class="fl" data-i="${i}" data-k="etiqueta" value="${esc(g.etiqueta || '')}" placeholder="🌹 Rosa"></td>
    <td><input class="fl" data-i="${i}" data-k="valor" type="number" min="0" value="${+g.valor || 0}"></td>
    <td><input class="fl" data-i="${i}" data-k="clip" value="${esc(g.clip || '')}" placeholder="clips/rosa.mp4"></td>
    <td><button class="b ghost sm" data-act="flDel" data-i="${i}" title="Quitar">✕</button></td></tr>`).join('');
  return `<style>.fl-tabla{width:100%;border-collapse:collapse;margin:6px 0}.fl-tabla th{text-align:left;font-size:12px;opacity:.6;padding:2px 4px;font-weight:700}.fl-tabla td{padding:2px 4px;vertical-align:middle}.fl-tabla td:nth-child(3){width:78px}.fl-tabla td:last-child{width:34px}input.fl{width:100%;padding:7px 9px;border:1px solid #d1d5db;border-radius:8px;font:inherit;box-sizing:border-box}</style>
<h1>🎭 Fake Live TikTok</h1>
<p class="sub">Personaje IA que reacciona a los regalos del LIVE. Edita aquí los regalos→clip, la meta y la voz; se guarda solo (no toques archivos). <b>El motor</b> (<code>python listener.py</code>) se corre aparte.</p>
${FL.error ? `<div class="card" style="color:#b91c1c">⚠️ ${esc(FL.error)}</div>` : ''}
<div class="card">
  <div class="row"><label>Usuario de TikTok<input id="fl-user" value="${esc(FL.usuario_tiktok || '')}" placeholder="@tu_cuenta"></label></div>
  <div class="row"><label>🎥 Video principal del live (se ve siempre, en bucle)<input id="fl-idle" value="${esc(FL.idle || 'clips/idle.mp4')}" placeholder="clips/idle.mp4"></label></div>
  <p class="hint" style="margin-top:-4px">Este es el video que ve tu público todo el tiempo (tu personaje "en espera"). Ponlo en <code>clips/idle.mp4</code>. Cuando llega un regalo, su clip se reproduce encima y luego vuelve a este.</p>
  <h3 style="margin-bottom:4px">🎁 Regalos → clip</h3>
  <table class="fl-tabla"><tr><th>Nombre en TikTok</th><th>Etiqueta</th><th>Valor</th><th>Clip</th><th></th></tr>${filas}</table>
  <div class="btns"><button class="b ghost sm" data-act="flAdd">+ Agregar regalo</button></div>
  <p class="hint">«Nombre en TikTok» = el nombre exacto del regalo (Rose, Doughnut, Finger Heart…). «Valor» suma a la meta. «Clip» = el video en la carpeta <code>clips/</code>.</p>
</div>
<div class="card">
  <h3>🏁 Meta</h3>
  <div class="row"><label>Objetivo<input id="fl-obj" type="number" min="1" value="${+m.objetivo || 500}"></label><label>Título<input id="fl-tit" value="${esc(m.titulo || 'Meta del día')}"></label></div>
  <div class="row"><label>Texto del premio<input id="fl-ptxt" value="${esc(m.premio_texto || '')}" placeholder="¡Baile secreto! 🎉"></label><label>Clip del premio<input id="fl-pclip" value="${esc(m.premio_clip || '')}" placeholder="clips/especial.mp4"></label></div>
  <h3>🗣️ Voz</h3>
  <div class="row"><label class="chk" style="flex-direction:row;align-items:center;gap:8px"><input id="fl-voz" type="checkbox" ${v.activa !== false ? 'checked' : ''}> Agradecer por nombre con voz</label></div>
  <div class="row"><label>Frase (usa {nombre} y {regalo})<input id="fl-vtxt" value="${esc(v.plantilla || '¡Gracias {nombre} por {regalo}!')}"></label></div>
</div>
<div class="btns"><button class="b big" data-act="flSave">💾 Guardar</button><a class="b ghost" href="${over}" target="_blank" rel="noopener">▶ Abrir overlay (para OBS)</a></div>
<p class="hint">💡 Si el motor (<code>python listener.py</code>) está corriendo, los cambios se aplican solos en el overlay; si no, al arrancarlo. ⚠️ Necesitas cuenta de TikTok habilitada para LIVE y presentar el personaje como <b>VTuber</b> (no como humano real).</p>`;
};

VIEWS.hoy = () => {
  const t = today(), J = S.jobs, n = s => J.filter(j => j.status === s).length;
  const anyAI = ['GEMINI_API_KEY', 'GROQ_API_KEY', 'NVIDIA_API_KEY', 'ANTHROPIC_API_KEY'].some(k => S.keys[k]);
  const act = S.channels.filter(c => c.active);
  const setup = [
    [S.tools?.ffmpeg, 'ffmpeg instalado (para armar los videos)'],
    [S.tools?.edge, 'Voces de Microsoft Edge instaladas (gratis)'],
    [anyAI, 'Clave de IA gratis (Gemini) en Ajustes'],
    [S.keys.PEXELS_API_KEY || S.keys.PIXABAY_API_KEY, 'Clave de Pexels para las fotos (gratis)'],
    [S.channels.length, 'Tus canales creados'],
    [act.length && act.every(c => c.logo), 'Logo en cada canal activo'],
    [act.filter(c => c.style === 'personaje').every(c => (c.characters || []).some(x => x.closed)), 'Imágenes de los personajes (canal de frutas)'],
  ];
  const done = setup.every(x => x[0]);
  const forToday = J.filter(j => j.publishDate === t && ['revisar', 'aprobado', 'programado'].includes(j.status));
  return `<h1>Hola, Josefino 👋</h1><p class="sub">${esc(fmtDay(t))}. Esto es lo que toca hoy.</p>
  ${done ? '' : `<div class="card"><h3>Para dejar todo listo</h3><ul class="check" style="list-style:none;padding:0">${setup.map(([ok, l]) => `<li class="${ok ? 'ok' : 'no'}">${ok ? '✓' : '✗'} ${l}</li>`).join('')}</ul>
    <div class="btns"><button class="b" data-act="go" data-tab="ajustes">Ir a Ajustes</button><button class="b ghost" data-act="go" data-tab="canales">Ir a Canales</button></div></div>`}
  ${radarCard()}
  <div class="stats">
    <div class="stat"><b>${n('revisar')}</b><span>Por revisar</span></div>
    <div class="stat"><b>${n('aprobado')}</b><span>Aprobados, falta programar</span></div>
    <div class="stat"><b>${n('cola') + n('produciendo')}</b><span>En producción</span></div>
    <div class="stat"><b>${J.filter(j => j.status === 'publicado').length}</b><span>Publicados en total</span></div>
    <div class="stat"><b>${act.length}</b><span>Canales activos</span></div>
  </div>
  ${(() => { const esperando = J.filter(j => j.status === 'cola' && j.notBefore), ag = S.cuotas || [], prov = S.providers || {};
    const items = [
      [S.activos?.length, `Motores de IA activos: <b>${(S.activos || []).map(p => esc(prov[p]?.label || p)).join(', ') || 'ninguno'}</b>`],
      [!ag.length, ag.length ? `Cuota agotada por hoy: <b>${ag.map(x => esc(x.modelo)).join(', ')}</b> (el sistema usa los de reserva y se renueva solo)` : 'Ningún motor sin cuota'],
      [S.tools?.whisper, S.tools?.whisper ? 'Whisper instalado (subtítulos exactos y clonar voces)' : 'Falta Whisper: ejecuta instalar_ia_local.bat'],
      [S.tools?.edge, S.tools?.edge ? 'Voces de Microsoft listas' : 'Voces de Microsoft no disponibles: abre start.bat con internet'],
      [!esperando.length, esperando.length ? `${esperando.length} video(s) esperando reintentar (cuota) — ver en Videos` : 'Ningún video esperando'],
      [S.lastBackup, S.lastBackup ? 'Último respaldo: ' + esc(new Date(S.lastBackup).toLocaleString('es')) : 'Aún sin respaldo automático'],
      ...(() => { const h = S.salud?.health?.engines; if (!h) return []; const ven = Object.entries(h).filter(([, x]) => x.vision).map(([p]) => esc(prov[p]?.label || p)), mal = Object.entries(h).filter(([, x]) => !x.ok).map(([p]) => esc(prov[p]?.label || p));
        return [[ven.length, ven.length ? `Pueden mirar imágenes hoy: <b>${ven.join(', ')}</b>` : '<b>Ningún motor puede mirar imágenes hoy</b>: los reeditados esperarán (agrega GitHub u OpenRouter en Ajustes)'], ...(mal.length ? [[false, `Con problema en la última revisión: ${mal.join(', ')} (Ajustes → Motores de IA → Probar)`]] : [])]; })(),
      ...(S.salud?.disco ? [[!S.salud.poco, `Disco: <b>${S.salud.disco.libreGB} GB libres</b>${S.salud.poco ? ' — ¡libera espacio!' : ''} · tus videos ocupan ${S.salud.videosGB} GB`]] : []),
      ...(S.salud?.vencen || []).map(v => [false, `La clave <b>${esc(v.clave)}</b> vence en ${v.quedan} días: crea una nueva y pégala en Ajustes`]),
    ];
    return `<div class="card"><h3>🩺 Estado del sistema</h3><ul class="check" style="list-style:none;padding:0">${items.map(([ok, l]) => `<li style="margin:4px 0">${ok ? '✅' : '⚠️'} ${l}</li>`).join('')}</ul></div>`; })()}
  <div class="card"><h3>Producción</h3>
    <p class="hint">Cada noche a las <b>${esc(S.settings.nightly.time)}</b> ${S.settings.nightly.enabled ? 'se preparan' : '(desactivado) se prepararían'} <b>${S.settings.videosPerDay}</b> videos, rotando entre tus canales activos. Deja la PC encendida y sin suspender.</p>
    <div class="btns"><button class="b" data-act="plan" data-date="${t}">Producir ahora los de hoy</button><button class="b ghost" data-act="plan" data-date="${addDays(t, 1)}">Producir ya los de mañana</button><button class="b ghost" data-act="go" data-tab="crear">Crear un video a mano</button></div></div>
  <div class="card"><h3>Para publicar hoy</h3>${forToday.length ? forToday.map(j => {
    const c = S.channels.find(x => x.id === j.channelId) || {};
    return `<div class="item"><div><b>${esc(c.name)}</b> · ${esc(j.title || j.topic)}<div class="times">YouTube ${esc(j.horas?.youtube || c.times?.youtube)} · TikTok ${esc(j.horas?.tiktok || c.times?.tiktok)} · Facebook ${esc(j.horas?.facebook || c.times?.facebook)}</div></div><div>${status(j.status)}</div></div>`;
  }).join('') : '<p class="hint">Nada programado para hoy todavía.</p>'}
    <div class="btns"><button class="b ghost sm" data-act="go" data-tab="videos">Ver videos</button><button class="b ghost sm" data-act="go" data-tab="calendario">Ver calendario</button></div></div>
  <div class="card"><h3>Tu rutina de 4 horas</h3><ol class="steps">
    <li><b>30 min · Revisar y aprobar</b> los videos de la noche (Videos → Por revisar). Mira las frases marcadas por la verificación.</li>
    <li><b>45 min · Programar</b>: YouTube Studio, TikTok Studio y Meta Business Suite. Copia título, descripción y etiquetas con un clic. Mejor aún: hazlo en bloque 1 o 2 veces por semana.</li>
    <li><b>60 min · Responder comentarios.</b> Es lo que más empuja al algoritmo en canales nuevos.</li>
    <li><b>45 min · Revisar resultados</b> y preguntarle al Asistente IA qué temas y ganchos funcionan.</li>
    <li><b>60 min · Mejorar</b> lo que mejor va: rehacer ganchos, probar formatos, subir la prioridad del canal que crece.</li></ol></div>`;
};

VIEWS.canales = () => {
  const missing = S.channels.length < 10;
  return `<h1>Canales</h1><p class="sub">Cada canal es el mismo en YouTube, TikTok y Facebook. Aquí van su nombre, logo, voz, nicho y horarios.</p>
  <div class="btns" style="margin:0 0 16px"><button class="b" data-act="editCh">+ Nuevo canal</button>${missing ? '<button class="b ghost" data-act="presets">Cargar mis 10 canales sugeridos</button>' : ''}</div>
  ${S.channels.length ? `<div class="grid">${S.channels.map(c => `<div class="card ${c.active ? '' : 'off'}" style="margin:0"><div class="ch">${logoHtml(c)}<div><h3>${esc(c.name)}</h3><div class="hint">${esc(c.niche)}</div></div></div>
    <p style="margin:10px 0 0">${c.active ? '<span class="chip st-aprobado">Activo</span>' : '<span class="chip">Pausado</span>'} <span class="chip">${c.style === 'personaje' ? 'Personajes que hablan' : 'Fotos + narración'}</span>${c.logo ? '' : ' <span class="chip st-error">Sin logo</span>'}${c.recibeVirales ? ' <span class="chip st-aprobado">📡 Recibe videos</span>' : ''}</p>
    <div class="times" style="margin-top:8px">YT ${esc(c.times?.youtube)} · TT ${esc(c.times?.tiktok)} · FB ${esc(c.times?.facebook)}</div>
    <div class="btns"><button class="b sm" data-act="editCh" data-id="${c.id}">Editar</button><button class="b ghost sm" data-act="quickJob" data-id="${c.id}">Crear video</button><button class="b ${c.recibeVirales ? 'ghost' : ''} sm" data-act="recibir" data-id="${c.id}" data-on="${c.recibeVirales ? '0' : '1'}">${c.recibeVirales ? '📡 Recibiendo ✓' : '📡 Listo para recibir'}</button><button class="b ghost sm" data-act="toggleCh" data-id="${c.id}">${c.active ? 'Pausar' : 'Activar'}</button></div></div>`).join('')}</div>`
    : '<div class="card empty">Todavía no tienes canales. Crea uno o carga los 10 sugeridos.</div>'}`;
};

// 🏭 Almacén de Virales + 🎞️ Recopilaciones
let fVir = 'todos', RP = null, RPt = 0, VKt = 0;
const fmtS = s => { s = Math.round(s || 0); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
const hue = s => { let h = 0; s = String(s); for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 360; return h; };
function almacenEstado(j) {
  const chn = chName(j.channelId);
  if (j.recopId) return { t: '◆ En recopilación', c: 'b-comp' };
  if (j.status === 'publicado') return { t: 'Publicado · ' + chn, c: 'b-pub' };
  if (j.status === 'programado' || (j.pub && Object.values(j.pub).some(p => p && p.ok))) return { t: '→ ' + chn + (j.horas?.youtube ? ' · ' + j.horas.youtube : ''), c: 'b-sent' };
  if (j.status === 'aprobado') return { t: '● En almacén', c: 'b-stock' };
  if (j.status === 'revisar') return { t: 'Por revisar', c: 'b-rev' };
  if (j.status === 'elegir') return { t: 'Elegir voz', c: 'b-rev' };
  if (j.status === 'error') return { t: 'Error', c: 'b-err' };
  if (j.status === 'produciendo') return { t: '⚙ Creando ' + (j.progress || 1) + '%', c: 'b-prog', p: j.progress || 1 };
  if (j.status === 'cola') return { t: '🕒 En cola', c: 'b-rev', p: 0 };
  return { t: 'Creándose…', c: 'b-rev' };
}
const NB = [['youtube', 'YT', '#dc2626'], ['facebook', 'FB', '#1d4ed8'], ['instagram', 'IG', '#db2777'], ['tiktok', 'TT', '#111827']];
const netBadges = c => NB.filter(([p]) => c.autoPublish?.[p]).map(([p, l, col]) => `<span class="net2" style="background:${col}">${l}</span>`).join('') || '<span class="net2" style="background:#9aa29c">sin red</span>';
const esViral = c => !!(c.entretenimiento || c.recibeVirales); // canal del proyecto viral (aparte de los demás)
VIEWS.virales = () => {
  const vch = S.channels.filter(esViral), vids = new Set(vch.map(c => c.id));
  const shorts = S.jobs.filter(j => j.kind !== 'recop' && j.viral && vids.has(j.channelId));
  const stock = shorts.filter(j => j.status === 'aprobado' && !j.recopId).length;
  const vis = shorts.filter(j => fVir === 'todos' || j.channelId === fVir).slice().reverse();
  const panel = `<div class="vpanel"><h3>Canales listos para recibir</h3>${vch.length ? vch.map(c => `<div class="chrow2"><div class="av2" style="background:hsl(${hue(c.name || '?')},48%,45%)">${esc(String(c.name || '?').trim().charAt(0).toUpperCase() || '?')}</div><div style="flex:1;min-width:0"><div class="chn2">${esc(c.name)}</div><div class="chm2">${c.recibeVirales ? 'Próximo envío ' + esc(c.times?.youtube || '—') : 'Actívalo para recibir'}</div><div class="nets2">${netBadges(c)}</div></div>${c.recibeVirales ? '<span class="pill2 on">Listo ✓</span>' : `<button class="pill2 off" data-act="recibir" data-id="${c.id}" data-on="1">Activar</button>`}</div>`).join('') : '<p class="hint">Aún no hay canales de entretenimiento aquí.</p>'}</div>`;
  // 🎤 Subir audios: tú pones la voz (ElevenLabs/Suno) y la fábrica le dibuja un video a cada audio (sin gastar créditos).
  const miaud = shorts.filter(j => j.kind === 'anim').slice().reverse();
  const haciendo = miaud.filter(j => ['cola', 'produciendo'].includes(j.status)).length;
  const listaAudios = miaud.length ? `<div class="aulist">${miaud.slice(0, 15).map(j => { const e = almacenEstado(j), done = j.result?.files?.youtube;
    const vid = done ? `/files/videos/${j.result.dir}/${j.result.files.youtube}` : '';
    return `<div class="aurow"><span class="aun" title="${esc(j.title || j.topic || '')}">🎵 ${esc(String(j.title || j.topic || 'Audio').slice(0, 22))}</span><span class="auact">${done
      ? `<button class="b sm" title="Ver" data-act="playVir" data-id="${j.id}">▶</button><a class="b ghost sm" href="${vid}" download="${esc(fname(j, 'video'))}" title="Descargar video">⬇</a>`
      : `<span class="vbadge ${e.c}">${esc(e.t)}</span>`}${j.status !== 'produciendo' ? `<button class="b ghost sm" title="Eliminar" data-act="job" data-a="delete" data-id="${j.id}">🗑️</button>` : ''}</span></div>`; }).join('')}</div>` : '';
  const panelSubir = `<div class="vpanel"><h3>🎤 Subir audios</h3>
    <p class="hint">Sube tus voces (de ElevenLabs o Suno). Le dibujo un video a cada audio con el personaje narrando, <b>sin gastar créditos</b>. Puedes subir uno por uno o una carpeta entera.</p>
    ${vch.length > 1 ? `<label class="hint">Canal donde entran<select id="au-ch" style="width:100%;margin:4px 0 8px">${vch.map(c => `<option value="${c.id}">${esc(c.name)}</option>`).join('')}</select></label>` : ''}
    <div id="au-drop" class="audrop">Arrastra aquí tus audios<br><small>mp3, wav, m4a, ogg…</small></div>
    <div class="aubtns"><label class="b sm" style="cursor:pointer">📄 Elegir audios<input type="file" id="au-files" accept="audio/*,.mp3,.wav,.m4a,.aac,.ogg,.oga,.opus,.flac" multiple hidden></label>
      <label class="b sm ghost" style="cursor:pointer">📁 Subir carpeta<input type="file" id="au-dir" accept="audio/*" webkitdirectory multiple hidden></label></div>
    <p class="hint" id="au-prog">${haciendo ? `🎨 Dibujando ${haciendo} video(s) de tus audios…` : ''}</p>
    ${miaud.length ? `<div class="auhd">Tus audios (${miaud.length})</div>${listaAudios}` : ''}</div>`;
  return `<h1>🏭 Almacén de Virales</h1>
  <p class="sub"><b>Proyecto aparte</b> de la sección "Videos": aquí solo entran los shorts de tus <b>canales de entretenimiento viral</b>. Se rellena solo y <b>nunca se borran</b>.</p>
  ${vch.length ? `<div class="vribbon"><div class="vstep">🏭 Fábrica<small>crea shorts solos</small></div><span class="varrow">→</span><div class="vstep">📦 Almacén<small>${stock} listos en stock</small></div><span class="varrow">→</span><div class="vstep">📡 Canal listo<small>recibe en su horario</small></div></div>
  <div class="quick"><button class="b sm ${fVir === 'todos' ? '' : 'ghost'}" data-act="fvir" data-c="todos">Todos · ${shorts.length}</button>${vch.map(c => `<button class="b sm ${fVir === c.id ? '' : 'ghost'}" data-act="fvir" data-c="${c.id}">${esc(c.name)} · ${shorts.filter(j => j.channelId === c.id).length}</button>`).join('')}</div>
  <div class="valm">${vis.length ? `<div class="vgrid">${vis.slice(0, 48).map(j => { const e = almacenEstado(j), g = hue(j.title || j.topic || j.id);
      const done = j.result?.files?.youtube, base = j.result ? `/files/videos/${j.result.dir}/` : '';
      const th = done && j.result.files.cover ? `background-image:url(${base}${j.result.files.cover});background-size:cover;background-position:center` : `background:linear-gradient(150deg,hsl(${g},55%,20%),hsl(${g},60%,42%))`;
      return `<div class="vcard2"><div class="vth${done ? ' playable' : ''}" style="${th}" ${done ? `data-act="playVir" data-id="${j.id}"` : ''}><span class="vtt">${esc(String(j.topic || j.title || 'Video').slice(0, 72))}</span>${done ? '<span class="vplay">▶</span>' : ''}${e.p != null ? `<div class="vprog"><i style="width:${Math.max(3, e.p)}%"></i></div>` : ''}</div><div class="vb"><div class="vch">${esc(chName(j.channelId))}</div><span class="vbadge ${e.c}">${esc(e.t)}</span></div></div>`; }).join('')}</div>` : `<div class="card empty" style="flex:1">${vch.some(c => c.recibeVirales) ? '🏭 Aún no hay videos. Sube tus audios en el panel de la derecha y aparecerán aquí dibujados.' : 'Pulsa Activar en un canal de la derecha y luego sube tus audios para que se dibujen.'}</div>`}<div class="vcol">${panel}${panelSubir}</div></div>`
    : '<div class="card empty">Aún no tienes canales de entretenimiento viral en este proyecto.<br>Ve a <b>Canales → Editar un canal</b> y pulsa <b>"🎬 Modo entretenimiento viral"</b> para que entre aquí.</div>'}`;
};
async function loadRecop() { RPt = Date.now(); try { RP = await api('/api/recop', {}); } catch (e) { RP = { error: e.message, canales: [] }; } if (tab === 'recop' && !['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement?.tagName)) render(); }
VIEWS.recop = () => {
  if (!RP) { loadRecop(); return `<h1>🎞️ Recopilaciones</h1><div class="card">Cargando…</div>`; }
  if (RP.error) return `<h1>🎞️ Recopilaciones</h1><div class="card empty">${esc(RP.error)}</div>`;
  const C = (RP.canales || []).filter(c => c.count || c.recops.length);
  return `<h1>🎞️ Recopilaciones — video largo</h1>
  <p class="sub">Los shorts ya publicados se juntan por canal hasta <b>5 minutos</b> y se unen en un video largo (con portada entre cada historia) que se sube a YouTube. Así cada video rinde dos veces.</p>
  ${C.length ? C.map(c => { const pct = Math.min(100, Math.round(c.totalSec / c.meta * 100)); return `<div class="card" style="margin:0 0 14px">
    <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap"><h3 style="margin:0">${esc(c.name)}</h3><div class="prog2"><i style="width:${pct}%"></i></div><b style="white-space:nowrap;color:${c.listo ? 'var(--brand)' : 'var(--brand2)'}">${fmtS(c.totalSec)} / ${fmtS(c.meta)}${c.listo ? ' ✓' : ''}</b></div>
    <div class="hint" style="margin:6px 0 10px">${c.count} shorts en el montón${c.shorts.length ? ': ' + c.shorts.map(s => esc(s.t)).slice(0, 6).join(' · ') : ''}</div>
    <button class="b sm ${c.listo ? '' : 'ghost'}" data-act="recopBuild" data-id="${c.id}" ${c.listo ? '' : 'disabled'}>${c.listo ? 'Unir y publicar video largo ▶' : 'Falta ' + fmtS(Math.max(0, c.meta - c.totalSec))}</button>
    ${c.recops.length ? `<div style="margin-top:4px">${c.recops.map(r => `<div class="done2"><b>Recopilación #${r.n}</b> · ${fmtS(r.dur)} · ${r.count} shorts <span class="chip ${r.yt ? 'st-aprobado' : 'st-programado'}">${r.yt ? 'Publicada en YouTube ✓' : 'En cola de publicación'}</span></div>`).join('')}</div>` : ''}
  </div>`; }).join('') : '<div class="card empty">Aún no hay shorts publicados. Cuando tus canales publiquen, se irán juntando aquí para el video largo.</div>'}`;
};

VIEWS.crear = () => {
  const chs = [...S.channels].sort((a, b) => b.active - a.active);
  if (!chs.length) return `<h1>Crear videos</h1><div class="card empty">Primero crea un canal.<div class="btns" style="justify-content:center"><button class="b" data-act="go" data-tab="canales">Ir a Canales</button></div></div>`;
  return `<h1>Crear videos</h1><p class="sub">Normalmente no necesitas esto: la producción nocturna lo hace sola. Úsalo para un tema concreto o para adelantar trabajo.</p>
  ${(() => { const el = S.jobs.filter(j => j.status === 'elegir' && j.pre && j.kind !== 'reedit'); return el.length ? `<div class="card"><h3>🎭 Guiones listos esperando que elijas las voces (${el.length})</h3>${el.map(j => `<p style="margin:10px 0 0"><b>${esc(chName(j.channelId))}</b> · ${esc(j.topic || j.title || '')}</p>` + eligeBox(j)).join('')}</div>` : ''; })()}
  <div class="card"><label>Canal<select id="cj-ch">${chs.map(c => `<option value="${c.id}" ${c.id === store.get('lastCh') ? 'selected' : ''}>${esc(c.name)}${c.active ? '' : ' (pausado)'}</option>`).join('')}</select></label>
  <label>Temas <small>(uno por línea; déjalo vacío para que la IA elija temas con potencial)</small><textarea id="cj-topics" placeholder="Ej: Esto le pasa a tu cuerpo si comes ajo en ayunas"></textarea></label>
  <div class="row"><label>Cantidad <small>(si no escribes temas)</small><input id="cj-n" type="number" min="1" max="10" value="1"></label><label>Fecha de publicación<input id="cj-date" type="date" value="${today()}"></label></div>
  <div class="btns"><button class="b big" data-act="createJobs">Agregar a la cola</button></div></div>
  <div class="card"><h3>💡 Inspirarse en un viral</h3><p class="hint">Pega la transcripción de un video viral (en YouTube: "...más" → "Mostrar transcripción"). La IA analiza <b>por qué funciona</b> (gancho, ritmo, giros, CTAs) y crea un video <b>original</b> con esa técnica pero con otro tema o ángulo. Nunca copia frases ni la historia: así no te reclaman ni te desmonetizan.</p>
  <label>Canal<select id="in-ch">${chs.map(c => `<option value="${c.id}" ${c.id === store.get('lastCh') ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label>
  <label>Transcripción del viral<textarea id="in-tr" style="min-height:140px" placeholder="Pega aquí el texto completo del video"></textarea></label>
  <label>Indicaciones <small>(opcional: qué quieres cambiar o mejorar)</small><input id="in-notes" placeholder="Ej: hazlo sobre el jengibre, más divertido"></label>
  <div class="row"><label>Fecha de publicación<input id="in-date" type="date" value="${today()}"></label></div>
  <div class="btns"><button class="b big" data-act="inspire">Crear video original</button></div></div>`;
};

function copyBox(k, v) { if (!v) return ''; return `<div class="copy"><span class="k">${k}</span>${esc(v)}<button class="b ghost sm" data-act="copy">Copiar</button></div>`; }
// 📡 Radar de tendencias (en Hoy)
function radarCard() {
  const chs = S.channels.filter(c => c.active);
  if (!chs.length) return '';
  const sel = chs.find(c => c.id === store.get('radarCh')) || chs[0], R = sel.radar;
  const F = { comentarios: '💬 comentarios', buscador: '🔎 buscador', google: '📈 Google', wikipedia: '📚 Wikipedia', cerebro: '🧠 cerebro' };
  return `<div class="card"><div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><h3 style="margin:0">📡 Radar de tendencias</h3>
    <select data-act-change="radarCh" style="width:auto;padding:2px 6px">${chs.map(c => `<option value="${c.id}" ${c.id === sel.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select>
    <button class="b ghost sm" data-act="radarScan" data-id="${sel.id}">Buscar ahora</button>
    <span class="hint">${R ? 'Actualizado ' + esc(new Date(R.at).toLocaleString('es-PE', { dateStyle: 'short', timeStyle: 'short' })) + ` · leyó ${R.fuentes.comentarios} comentarios, ${R.fuentes.buscador} búsquedas, ${R.fuentes.google} tendencias de Google y ${R.fuentes.wikipedia} de Wikipedia` : 'Se actualiza solo cada mañana.'}</span></div>
    ${R?.ideas?.length ? `<div style="margin-top:8px">${R.ideas.map(i => `<div class="item"><div><b>${esc(i.tema)}</b> <span class="chip ${i.puntaje >= 8 ? 'st-aprobado' : ''}">🔥 ${i.puntaje}/10</span> <span class="chip">${F[i.fuente] || esc(i.fuente)}</span>
      <div class="hint">${esc(i.porque)}${i.gancho ? ' · Gancho: «' + esc(i.gancho) + '»' : ''}</div></div><div><button class="b sm" data-act="radarJob" data-id="${sel.id}" data-t="${esc(i.tema)}">Crear video</button></div></div>`).join('')}</div>
      <p class="hint">Las ideas de 7/10 o más pasan solas a la fila de temas del canal.</p>` : ''}</div>`;
}
const RED = { youtube: 'YouTube', facebook: 'Facebook', tiktok: 'TikTok', instagram: 'Instagram', bluesky: 'Bluesky', mastodon: 'Mastodon', discord: 'Discord', blogger: 'Blogger' };
const tagLine = a => (a || []).map(t => '#' + String(t).replace(/^#/, '').replace(/\s+/g, '')).join(' ');

function videoCard(j) {
  const c = S.channels.find(x => x.id === j.channelId) || {}, r = j.result, base = r ? `/files/videos/${r.dir}/` : '';
  const y = j.seo?.youtube || {}, tt = j.seo?.tiktok || {}, fb = j.seo?.facebook || {};
  const cred = r?.credits?.length ? '\n\nImágenes: ' + r.credits.join(', ') : '';
  const media = r?.borrado ? `<div class="ph" style="display:grid;place-items:center;text-align:center;padding:10px">🗑 Archivo borrado para liberar espacio (ya estaba publicado)</div>` : r ? `<video src="${base}${r.files.youtube}" ${r.files.cover ? `poster="${base}${r.files.cover}"` : ''} controls preload="none"></video>` : `<div class="cover" style="width:200px;aspect-ratio:9/16;border-radius:10px;background:${esc(c.color || '#14532d')};display:grid;place-items:center;color:#fff;padding:12px;text-align:center">${STATUS[j.status]}</div>`;
  return `<div class="card"><div class="vid">${media}<div style="min-width:0">
    <div class="hint"><select data-act-change="canal" data-id="${j.id}" title="Pasar o copiar este video a otro canal" style="width:auto;padding:2px 6px">${S.channels.map(x => `<option value="${x.id}" ${x.id === j.channelId ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select> · publicar el <input type="date" value="${esc(j.publishDate)}" data-act-change="date" data-id="${j.id}" style="width:auto;padding:2px 6px"> a las <input type="time" value="${esc(j.horaFija || j.horas?.youtube || '')}" data-act-change="hora" data-id="${j.id}" style="width:auto;padding:2px 6px"> <b>hora Perú</b>${j.horaFija ? ' <a href="#" data-act-hora="auto" data-id="' + j.id + '" class="hint">(usar horario del canal)</a>' : ''}</div>
    <h3 style="margin-top:6px">${esc(nice(j.title || j.topic || 'Tema automático'))}</h3>${status(j.status)}${j.character ? ` <span class="chip">${esc(j.character)}</span>` : ''}
    ${['cola', 'produciendo', 'error'].includes(j.status) ? `<div class="log" data-log="${j.id}">${j.log.map(esc).join('<br>')}</div>` : ''}
    ${j.status === 'error' ? `<div class="issues" style="border-left-color:var(--bad)"><b>¿Qué pasó?</b> ${esc(ayuda(j.error))}</div>` : ''}
    ${j.status === 'cola' && j.notBefore ? `<div class="btns" style="margin:6px 0 0"><span class="hint" style="align-self:center">⏳ Reintenta solo a las ${esc(new Date(j.notBefore).toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' }))}</span><button class="b ghost sm" data-act="job" data-a="retryNow" data-id="${j.id}">Intentar ahora</button></div>` : ''}
    ${j.warning ? `<div class="issues" style="border-left-color:var(--bad)"><b>⚠ ${esc(j.warning)}</b></div>` : ''}
    ${j.analysis ? `<details class="seo"><summary>💡 Técnica tomada del viral</summary><p style="white-space:pre-wrap">${esc(j.analysis)}</p></details>` : ''}
    ${r ? `<div style="margin-top:6px">${r.karaoke ? '<span class="chip">Subtítulos karaoke</span> ' : ''}${r.aiImages ? `<span class="chip">${r.aiImages} imágenes IA</span> <span class="hint">· al subir, marca "contenido generado con IA" si se ven realistas</span>` : ''}</div>` : ''}
    ${j.issues?.length ? `<div class="issues"><b>Revisa estas frases</b> (la verificación las corrigió o no pudo comprobarlas):<ul>${j.issues.map(i => `<li>“${esc(i.claim)}” — ${esc(i.problem)}</li>`).join('')}</ul></div>` : ''}
    ${j.kind === 'reedit' ? vozPropuesta(j) : ''}
    ${j.kind === 'reedit' && r && !['cola', 'produciendo'].includes(j.status) ? `<div class="btns" style="margin:8px 0 0">${j.vozPregunta !== 'pendiente' ? `<button class="b sm" data-act="vzBuscar" data-id="${j.id}">🔎 Buscar voces para clonar</button>` : ''}<button class="b ghost sm" data-act="cloneFromVideo" data-id="${j.id}">🎤 Clonar voz de este video</button></div>` : ''}
    ${j.status === 'elegir' && j.pre ? eligeBox(j) : ''}
    ${r && !r.borrado && !['cola', 'produciendo'].includes(j.status) ? fondoBox(j) : ''}
    ${r?.personajes?.length && !r?.voces?.length && !['cola', 'produciendo'].includes(j.status) ? `<details class="voces" style="margin-top:8px" open><summary><b>🎭 Personajes de este video</b> <span class="hint">(${r.teniaVoces ? 'ya tiene voces: elige otras para cambiarlas' : 'no tienen voz: elige la de cada uno'})</span></summary>
      <div style="display:flex;flex-wrap:wrap;gap:12px;margin-top:8px">${r.personajes.map(p => `<div style="width:170px;background:var(--soft,#f5f5f4);border-radius:12px;padding:8px">
        <img src="${base}${esc(p.img)}" style="width:100%;height:150px;object-fit:cover;border-radius:8px;background:#ddd" onerror="this.style.visibility='hidden'">
        <b style="display:block;margin:6px 0 2px">${esc(p.nombre)}</b><small class="hint" style="display:block;min-height:30px">${esc(p.descripcion)}</small>
        <select data-pj="${j.id}" data-vn="${esc(p.nombre)}" style="width:100%">${presetOptions(p.preset || (String(p.voice).startsWith('clon:') ? p.voice : (p.genero === 'F' ? 'mujer' : 'hombre')), false, true).replace('<option value="" ', '<option value="hombre" ')}</select>
        <button class="b ghost sm" style="margin-top:6px;width:100%" data-act="pjPlay" data-job="${j.id}" data-vn="${esc(p.nombre)}">▶ Escuchar</button></div>`).join('')}</div>
      <div class="btns"><button class="b sm" data-act="pjDub" data-id="${j.id}">🎭 ${r.teniaVoces ? 'Cambiar sus voces por estas' : 'Darles voz con estas voces'}</button><span class="hint" style="align-self:center">La IA escribe sus diálogos (${r.teniaVoces ? 'misma historia, otras palabras' : 'según lo que pasa en el video'}) y los guarda en el reparto del canal.</span></div></details>` : ''}
    ${r?.voces?.length && !['cola', 'produciendo'].includes(j.status) ? `<details class="voces" style="margin-top:8px" ${j.status === 'revisar' ? 'open' : ''}><summary><b>🎙️ Voces de este video</b> <span class="hint">(${r.voces.length} ${r.voces.length === 1 ? 'voz' : 'voces'}: elige la de cada uno y rehaz solo las voces)</span></summary>
      <div style="display:flex;flex-wrap:wrap;gap:12px;margin-top:8px">${r.voces.map((v, k) => `<div style="width:170px;background:var(--soft,#f5f5f4);border-radius:12px;padding:8px">
        <img src="${base}${esc(v.img)}" style="width:100%;height:150px;object-fit:cover;border-radius:8px;background:#ddd" onerror="this.style.visibility='hidden'">
        <b style="display:block;margin:6px 0 4px">${esc(v.nombre)}</b>
        <select data-vz="${j.id}" data-vn="${esc(v.nombre)}" style="width:100%">${presetOptions(v.preset || (String(v.voice).startsWith('clon:') ? v.voice : 'hombre'), false, true).replace('<option value="" ', '<option value="hombre" ')}</select>
        <button class="b ghost sm" style="margin-top:6px;width:100%" data-act="vzPlay" data-job="${j.id}" data-vn="${esc(v.nombre)}">▶ Escuchar</button></div>`).join('')}</div>
      <div class="btns"><button class="b sm" data-act="vzApply" data-id="${j.id}">🎙️ Rehacer con estas voces</button><span class="hint" style="align-self:center">Mismo guion e imágenes; ${j.kind === 'reedit' ? 'el reparto del canal se actualiza' : 'cada personaje se queda con esa voz para los próximos videos'}.</span></div></details>` : ''}
    ${j.review ? `<details class="review" style="margin-top:8px"><summary><span class="chip ${j.review.nota >= 8 ? 'st-aprobado' : j.review.nota >= 6 ? '' : 'st-error'}">🔍 Calidad ${j.review.nota}/10</span> <span class="hint">coherencia ${j.review.coherencia} · gancho ${j.review.gancho} · visual ${j.review.visual} · guion ${j.review.guion}</span></summary>
      <p class="hint">${esc(j.review.resumen)}</p>${j.review.problemas.length ? '<ul>' + j.review.problemas.map(p => `<li><b>${esc(p.momento)}</b> ${esc(p.problema)} → <i>${esc(p.solucion)}</i></li>`).join('') + '</ul>' : ''}
      ${j.review.lecciones.length ? `<p class="hint">📘 Aprendido: ${j.review.lecciones.map(esc).join(' · ')}</p>` : ''}</details>` : ''}
    ${j.pub && Object.keys(j.pub).length ? `<div style="margin-top:8px">${Object.entries(j.pub).map(([p, x]) => x.ok ? `<a class="chip st-aprobado" href="${esc(x.url)}" target="_blank">${RED[p] || p}: ${x.manual ? 'subido a mano' : x.scheduled ? 'programado ' + esc(new Date(x.when).toLocaleString('es', { dateStyle: 'short', timeStyle: 'short' })) : 'publicado'}${x.privacy === 'private' && !x.scheduled ? ' (privado)' : ''} ↗</a>` : `<span class="chip st-error" title="${esc(x.error)}">${p}: error</span>`).join(' ')}${Object.values(j.pub).some(x => !x.ok) ? ` <button class="b ghost sm" data-act="job" data-a="retryPublish" data-id="${j.id}">Reintentar publicación</button>` : ''}</div>` : ''}
    ${r && !r.borrado ? (() => { const pg = S.publish.facebookPages.find(p => p.id === c.fbPageId), falta = ['youtube', 'facebook', 'tiktok', ...(pg?.ig ? ['instagram'] : []), ...(S.publish.bluesky?.[c.id] ? ['bluesky'] : []), ...(S.publish.mastodon?.[c.id] ? ['mastodon'] : []), ...(S.publish.discord?.[c.id] ? ['discord'] : []), ...(c.autoPublish?.blogger ? ['blogger'] : [])].filter(p => !j.pub?.[p]?.ok); return falta.length ? `<div class="btns" style="margin-top:8px;align-items:center"><b style="font-size:13px">Publicar:</b>${falta.length > 1 ? `<button class="b sm" data-act="pub" data-id="${j.id}" data-p="${falta.join(',')}">🚀 En ${falta.length >= 3 ? 'todas (' + falta.length + ')' : falta.map(p => RED[p]).join(' y ')}</button>` : ''}${falta.map(p => `<button class="b ghost sm" data-act="pub" data-id="${j.id}" data-p="${p}">${{ youtube: '▶️', facebook: '📘', tiktok: '🎵', instagram: '📸', bluesky: '🦋', mastodon: '🐘', discord: '💬', blogger: '📝' }[p]} Solo ${RED[p]}</button>`).join('')}</div>` : ''; })() : ''}
    ${r && j.pub?.facebook?.ok ? `<div class="btns" style="margin-top:4px"><button class="b ghost sm" data-act="kit" data-id="${j.id}">📣 Kit para compartir en grupos (a mano)</button></div>` : ''}
    ${r ? `<div class="seo-score" style="margin:8px 0;padding:8px 10px;border-radius:8px;background:var(--soft,#f4f4f4)">${j.seoScore ? `<span class="chip ${j.seoScore.nota >= 80 ? 'st-aprobado' : j.seoScore.nota >= 60 ? '' : 'st-error'}">🔎 SEO ${j.seoScore.nota}/100</span> <span class="hint">palabra clave: <b>${esc(j.seoScore.clave)}</b>${j.seoScore.reales ? ` · ${j.seoScore.reales} etiquetas que la gente busca` : ''}</span>${j.seoScore.tips.length ? '<ul class="hint" style="margin:4px 0 0 18px">' + j.seoScore.tips.map(t => `<li>${esc(t)}</li>`).join('') + '</ul>' : ''}${j.seoScore.buscador?.length ? `<details class="hint"><summary>Lo que la gente escribe en YouTube</summary>${j.seoScore.buscador.map(esc).join(' · ')}</details>` : ''}` : '<span class="hint">🔎 SEO sin revisar con búsquedas reales.</span>'}
      <button class="b ghost sm" data-act="job" data-a="seo" data-id="${j.id}" style="margin-left:6px">🔎 Mejorar SEO${j.pub?.youtube?.ok ? ' (y actualizarlo en YouTube)' : ''}</button></div>
    <details class="seo" open><summary>YouTube</summary>${copyBox('Título', y.title)}${(y.alt_titles || []).map((t, i) => copyBox('Título alternativo ' + (i + 1), t)).join('')}${copyBox('Descripción', (y.description || '') + '\n\n' + tagLine(y.hashtags) + cred)}${copyBox('Etiquetas', (y.tags || []).join(', '))}${copyBox('Palabras clave', (y.keywords || []).join(', '))}${copyBox('Comentario fijado', y.pinned_comment)}<div class="times">Hora: ${esc(j.horas?.youtube || c.times?.youtube)} (hora Perú)</div></details>
    <details class="seo"><summary>TikTok</summary>${copyBox('Texto', (tt.caption || '') + '\n\n' + tagLine(tt.hashtags))}<div class="times">Hora: ${esc(j.horas?.tiktok || c.times?.tiktok)} (hora Perú)</div></details>
    <details class="seo"><summary>Facebook</summary>${copyBox('Texto', (fb.caption || '') + '\n\n' + tagLine(fb.hashtags) + cred)}<div class="times">Hora: ${esc(j.horas?.facebook || c.times?.facebook)} (hora Perú)</div></details>
    <div class="btns">${r.borrado ? '' : `<a class="b sm" href="${base}${r.files.youtube}" download="${esc(fname(j, 'youtube'))}" style="text-decoration:none">⬇ Descargar para YouTube</a><a class="b sm" href="${base}${r.files.social}" download="${esc(fname(j, 'tiktok-facebook'))}" style="text-decoration:none">⬇ Descargar para TikTok/Facebook</a>`}${r.files.cover ? `<a class="b ghost sm" href="${base}${r.files.cover}" download style="text-decoration:none">⬇ Portada</a>` : ''}</div>` : ''}
    <div class="btns">
      ${j.status === 'revisar' ? `<button class="b sm" data-act="job" data-a="approve" data-id="${j.id}">✓ Aprobar</button>` : ''}
      ${j.status === 'aprobado' ? `<button class="b sm" data-act="job" data-a="scheduled" data-id="${j.id}">Ya lo programé</button>` : ''}
      ${['aprobado', 'programado'].includes(j.status) ? `<button class="b sm ghost" data-act="job" data-a="published" data-id="${j.id}">Ya se publicó</button>` : ''}
      ${['revisar', 'error', 'aprobado'].includes(j.status) ? `<button class="b ghost sm" data-act="job" data-a="redo" data-id="${j.id}">Rehacer</button><button class="b ghost sm" data-act="job" data-a="redoNew" data-id="${j.id}">Otro tema</button>` : ''}
      ${j.status !== 'produciendo' ? `<button class="b ghost sm" data-act="job" data-a="delete" data-id="${j.id}">Eliminar</button>` : ''}
    </div></div></div></div>`;
}

VIEWS.videos = () => {
  const F = { elegir: '🎭 Elegir voces', revisar: 'Por revisar', aprobado: 'Aprobados', programado: 'Programados', cola: 'En producción', publicado: 'Publicados', error: 'Errores', todos: 'Todos' };
  const list = S.jobs.filter(j => filter === 'todos' || j.status === filter || (filter === 'cola' && j.status === 'produciendo')).slice().reverse();
  return `<h1>Videos</h1><p class="sub">Revisa, aprueba y copia los textos para cada plataforma.</p>
  <div class="quick">${Object.entries(F).map(([k, v]) => `<button class="b sm ${filter === k ? '' : 'ghost'}" data-act="filter" data-f="${k}">${v} (${k === 'todos' ? S.jobs.length : S.jobs.filter(j => j.status === k || (k === 'cola' && j.status === 'produciendo')).length})</button>`).join('')}</div>
  ${S.jobs.some(j => j.status !== 'produciendo' && !(j.pub && Object.values(j.pub).some(p => p && p.ok))) ? `<div class="btns" style="margin:4px 0 10px"><button class="b sm" data-act="vaciarCola" style="background:#dc2626;color:#fff" title="Borra todos los videos que no estén publicados y libera espacio en disco">🗑️ Vaciar la cola</button><span class="hint" style="align-self:center">Borra los que NO están publicados (conserva los publicados y los que se están produciendo). Libera disco.</span></div>` : ''}
  ${list.length ? list.slice(0, 40).map(videoCard).join('') : '<div class="card empty">No hay videos aquí.</div>'}`;
};

VIEWS.calendario = () => {
  const t = today(), days = [];
  for (let i = -2; i < 14; i++) days.push(addDays(t, i));
  return `<h1>Calendario</h1><p class="sub">Qué sale cada día y a qué hora en cada plataforma. Programa en <b>YouTube Studio</b>, <b>TikTok Studio</b> (web) y <b>Meta Business Suite</b>.</p>
  <div class="cal">${days.map(d => {
    const js = S.jobs.filter(j => j.publishDate === d);
    if (!js.length && d < t) return '';
    return `<div class="day ${d === t ? 'today' : ''}"><h3>${esc(fmtDay(d))}${d === t ? ' · hoy' : ''}</h3>${js.length ? js.map(j => {
      const c = S.channels.find(x => x.id === j.channelId) || {};
      return `<div class="item"><div><b>${esc(c.name)}</b> · ${esc(j.title || j.topic || 'tema automático')}<div class="times">YouTube ${esc(j.horas?.youtube || c.times?.youtube)} · TikTok ${esc(j.horas?.tiktok || c.times?.tiktok)} · Facebook ${esc(j.horas?.facebook || c.times?.facebook)}</div></div><div>${status(j.status)}</div></div>`;
    }).join('') : '<div class="hint">Sin videos.</div>'}</div>`;
  }).join('')}</div>`;
};

let chatMsgs = store.get('chat', []), chatBusy = false;
// ---------- 📣 Página viral ----------
let VS = null, VSt = 0;
// ---- 💛 Métodos de apoyo (se guardan en la página viral) ----
let AP = null, APcargando = false;
const AP_TIPOS = { enlace: ['🔗', 'Enlace de pago', 'https://…'], numero: ['📱', 'Número o cuenta', 'Número, correo o cuenta'], cripto: ['🪙', 'Criptomoneda', 'Dirección de tu billetera'] };
const AP_RAPIDOS = [['Yape', 'numero'], ['Plin', 'numero'], ['PayPal', 'enlace'], ['Ko-fi', 'enlace'], ['Mercado Pago', 'enlace'], ['Buy Me a Coffee', 'enlace'], ['Patreon', 'enlace'], ['Binance Pay', 'numero'], ['Transferencia bancaria', 'numero'], ['Nequi', 'numero'], ['Pix', 'numero'], ['Zelle', 'numero'], ['Bizum', 'numero'], ['Cash App', 'enlace'], ['Venmo', 'enlace'], ['Wise', 'enlace'], ['USDT', 'cripto', 'USDT (TRON · TRC20)'], ['Bitcoin', 'cripto', 'Bitcoin (BTC)'], ['Ethereum', 'cripto', 'Ethereum (ETH)'], ['Solana', 'cripto', 'Solana (SOL)'], ['Otro', 'enlace']];
async function cargarApoyo() { if (APcargando) return; APcargando = true; try { AP = await api('/api/viral/apoyo'); AP.metodos = AP.metodos || []; } catch (e) { AP = { error: e.message }; } APcargando = false; if (tab === 'viral') render(); }
function apoyoCard() {
  if (!AP) { cargarApoyo(); return '<div class="card"><h2>💛 Métodos de apoyo</h2><p class="hint">Cargando…</p></div>'; }
  if (AP.error) return `<div class="card"><h2>💛 Métodos de apoyo</h2><p class="hint">Para editar los métodos, la página viral tiene que estar encendida. (${esc(AP.error)})</p><button class="b sm" data-act="apReload">Reintentar</button></div>`;
  const fila = (m, i) => `<div class="ap-row" data-i="${i}" style="border:1px solid var(--line,#ddd);border-radius:10px;padding:8px;margin:6px 0">
    <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap"><b>${i + 1}.</b><span title="${esc(AP_TIPOS[m.tipo][1])}">${AP_TIPOS[m.tipo][0]}</span><input data-k="nombre" value="${esc(m.nombre || '')}" placeholder="Nombre que verá la gente" style="flex:1;min-width:140px;margin:0">
      <button class="b ghost sm" data-act="apMover" data-i="${i}" data-d="-1" ${i ? '' : 'disabled'}>↑</button><button class="b ghost sm" data-act="apMover" data-i="${i}" data-d="1" ${i < AP.metodos.length - 1 ? '' : 'disabled'}>↓</button><button class="b ghost sm" data-act="apQuitar" data-i="${i}">✕</button></div>
    <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px">${m.tipo === 'cripto' ? `<select data-k="red" style="margin:0">${(AP.redes || []).map(r => `<option ${m.red === r ? 'selected' : ''}>${esc(r)}</option>`).join('')}</select>` : ''}
      <input data-k="valor" value="${esc(m.valor || '')}" placeholder="${AP_TIPOS[m.tipo][2]}" style="flex:2;min-width:200px;margin:0">${m.tipo === 'numero' ? `<input data-k="titular" value="${esc(m.titular || '')}" placeholder="Nombre del titular (para que verifiquen)" style="flex:1;min-width:160px;margin:0">` : ''}
      <input data-k="nota" value="${esc(m.nota || '')}" placeholder="Nota corta (opcional, se ve en la página)" style="flex:1;min-width:160px;margin:0"></div>
    <div style="display:flex;gap:8px;align-items:center;margin-top:6px;flex-wrap:wrap">${m.qr ? `<img src="${m.qr.startsWith('data:') ? m.qr : 'http://localhost:3300/apoyo-qr/' + m.qr}" alt="QR" style="width:64px;height:64px;object-fit:contain;background:#fff;border-radius:8px;border:1px solid var(--line,#ddd)"><button class="b ghost sm" data-act="apQuitarQR" data-i="${i}">Quitar QR</button>` : ''}
      <label class="b ghost sm" style="cursor:pointer;margin:0;display:inline-block;padding:6px 12px;border-radius:8px;border:1px solid var(--line,#ccc);background:rgba(124,58,237,.08);font-weight:700">📷 ${m.qr ? 'Cambiar' : 'Subir'} QR<input type="file" accept="image/png,image/jpeg,image/webp" data-qr="${i}" hidden></label>
      <span class="hint" style="margin:0">${m.qr ? (m.valor ? 'Se mostrará el QR y el dato escrito.' : '🔒 Solo se mostrará el QR (sin tu número).') : 'Opcional: sube tu QR y deja el número vacío si no quieres publicarlo.'}</span></div></div>`;
  return `<div class="card" id="apCard"><h2>💛 Métodos de apoyo</h2><p class="hint">Así se verá en tu página <b>/apoyar</b>: cada método es un botón que, al tocarlo, muestra los pasos para apoyar. Ordénalos con ↑ ↓ (el primero es el más visible). ⚠️ Revisa dos veces cada número, dirección y red antes de guardar.</p>
    <label style="display:flex;gap:8px;align-items:center"><input type="checkbox" id="ap-on" style="width:auto" ${AP.on ? 'checked' : ''}> Mostrar "Apoya el proyecto" en la página</label>
    <label>Tu mensaje para la comunidad</label><textarea id="ap-msg" maxlength="1500" rows="4" placeholder="Cuenta tu historia con tus palabras…">${esc(AP.mensaje || '')}</textarea>
    ${AP.metodos.map(fila).join('') || '<p class="hint">Todavía no agregaste métodos.</p>'}
    <p class="hint" style="margin:10px 0 4px">Agregar:</p><div style="display:flex;gap:6px;flex-wrap:wrap">${AP_RAPIDOS.map(([n, t, r]) => `<button class="b ghost sm" data-act="apAgregar" data-n="${esc(n)}" data-t="${t}" data-r="${esc(r || '')}">${AP_TIPOS[t][0]} ${esc(n)}</button>`).join('')}</div>
    <p style="margin-top:12px"><button class="b" data-act="apGuardar">💾 Guardar métodos</button> ${VS?.url ? `<a class="b ghost sm" href="${esc(VS.url)}/apoyar" target="_blank">Ver cómo queda</a>` : ''}</p></div>`;
}
document.addEventListener('input', e => { if (!AP || AP.error) return; const r = e.target.closest?.('.ap-row'); if (r && e.target.dataset.k) AP.metodos[+r.dataset.i][e.target.dataset.k] = e.target.value; if (e.target.id === 'ap-msg') AP.mensaje = e.target.value; if (e.target.id === 'ap-on') AP.on = e.target.checked; });
// QR: se achica en el navegador (máx. 700 px) antes de enviarlo
document.addEventListener('change', async e => { const i = e.target.dataset?.qr; if (i == null || !AP?.metodos?.[+i]) return; const f = e.target.files?.[0]; if (!f) return;
  if (f.size > 8e6) return alert('La imagen es muy pesada'); try { const img = await createImageBitmap(f), k = Math.min(1, 700 / Math.max(img.width, img.height)), c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
    let d = c.toDataURL('image/png'); if (d.length > 700000) d = c.toDataURL('image/webp', .92); if (d.length > 790000) d = c.toDataURL('image/jpeg', .9); AP.metodos[+i].qr = d; render(); toast('📷 QR listo. No olvides Guardar.'); } catch (er) { alert('No pude leer esa imagen. Prueba con una captura en PNG o JPG.'); } });
document.addEventListener('change', e => { if (!AP || AP.error) return; const r = e.target.closest?.('.ap-row'); if (r && e.target.dataset.k) AP.metodos[+r.dataset.i][e.target.dataset.k] = e.target.value; if (e.target.id === 'ap-on') AP.on = e.target.checked; });
async function loadViral() {
  VS = await api('/api/viral'); VSt = Date.now();
  if (tab !== 'viral') return;
  const conPanel = !!(VS.on && VS.panel && VS.estado === 'encendida'), top = $('#vf-top');
  // El panel incrustado solo se vuelve a dibujar si aparece o desaparece (así no se recarga mientras lo usas).
  if (!top || conPanel !== !!$('#vf-frame')) render(); else top.innerHTML = viralTop();
}
function viralTop() {
  const v = VS; if (!v) return '<p class="hint">Cargando…</p>';
  const dot = ok => `<span class="chip ${ok ? 'st-aprobado' : ''}">${ok ? '●' : '○'}</span>`;
  const enLinea = v.on && v.estado === 'encendida' && v.tunel === 'conectado' && v.url;
  return `<div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
      ${v.on ? `<button class="b ghost sm" data-act="vfOff">Apagar la página</button>` : `<button class="b sm" data-act="vfOn">Encender la página</button>`}
      ${dot(v.estado === 'encendida')} <span class="hint">Página: ${esc(v.estado)}</span>
      ${dot(v.tunel === 'conectado')} <span class="hint">Internet: ${v.descargando ? 'descargando cloudflared…' : esc(v.tunel)}${v.fijo ? ' (dirección fija)' : v.on ? ' (dirección temporal)' : ''}</span></div>
    ${enLinea ? `<p style="margin:10px 0 0"><b>Tu página en internet:</b> <a href="${esc(v.url)}" target="_blank">${esc(v.url)}</a>
      <button class="b ghost sm" data-act="vfCopy" data-u="${esc(v.url)}">Copiar</button> <a class="b ghost sm" href="${esc(v.url)}/panel" target="_blank" style="text-decoration:none">Panel desde el celular</a></p>
      ${v.temporal ? '<p class="hint" style="color:#b45309">⚠ Es una dirección <b>temporal</b>: cambia cada vez que se reinicia ShortForge y entonces los enlaces que compartiste y las notificaciones dejan de servir. Para usarla de verdad, pon una dirección fija (abajo).</p>' : ''}` : v.on ? '<p class="hint" style="margin-top:8px">Conectando… (la primera vez descarga cloudflared, 1 o 2 minutos)</p>' : '<p class="hint" style="margin-top:8px">Enciéndela para que la gente pueda entrar desde internet. Tu PC tiene que estar prendida.</p>'}
    ${v.password ? `<p class="hint" style="margin-top:6px">Contraseña del panel (para entrar desde el celular): <code>${esc(v.password)}</code> <button class="b ghost sm" data-act="vfClave">🔄 Cambiar contraseña</button><br>⚠️ No la muestres en capturas ni la compartas.</p>` : ''}
    <label style="margin-top:8px"><input type="checkbox" id="vf-dest" ${v.destacado ? 'checked' : ''}> 🎬 Poner automáticamente mi último video publicado (YouTube o Facebook) como "video destacado" de la página</label>
    ${v.error ? `<p class="hint" style="color:#b91c1c">${esc(v.error)}</p>` : ''}
    <div style="margin-top:10px;padding:10px;border-radius:10px;background:rgba(255,61,240,.10)"><b>🏞️ Escenarios pintados con IA</b> <span class="hint">Pinta un fondo para cada mundo de GLORY BROWN, Huerto, Joyas, Islas 3D, cada juego arcade y el aula, con tu cuenta de Cloudflare (${v.escenasListas || 0} de 50 listos). Si se acaba el cupo gratis del día, sigue solo al día siguiente.</span>
      ${v.escenas?.activo ? `<p class="hint">🏞️ Pintando… ${v.escenas.hechas}/${v.escenas.total}</p>` : `<button class="b sm" data-act="vfEscenas" style="margin-top:6px">🏞️ ${v.escenasListas ? 'Completar los escenarios' : 'Pintar los escenarios'}</button>`}
      ${v.escenas?.error ? `<p class="hint" style="color:#b91c1c">${esc(v.escenas.error)}</p>` : ''}</div>
    <div style="margin-top:10px;padding:10px;border-radius:10px;background:rgba(34,230,255,.12)"><b>🎙️ Voces naturales para todos los juegos</b> <span class="hint">Graba (o regraba) con acabado de estudio: el narrador de los juegos (Joyas, arcade, Islas 3D, GLORY BROWN) en 3 tomas distintas por frase para que no suene siempre igual, y las voces de los personajes de GLORY BROWN y Huerto. Usa voces de Perú y México de tu biblioteca. (${v.narradorListo || 0} audios del narrador listos)</span>
      ${v.vocesTodas?.activo ? `<p class="hint">🎙️ Grabando ${esc(v.vocesTodas.fase || '')}… ${v.vocesTodas.hechas}/${v.vocesTodas.total} (puede tardar 30 a 60 minutos la primera vez; puedes seguir usando ShortForge)</p>` : `<button class="b sm" data-act="vfVocesTodas" style="margin-top:6px">🎙️ ${v.narradorListo ? 'Completar o actualizar las voces' : 'Grabar voces naturales'}</button>`}
      ${v.vocesTodas?.error ? `<p class="hint" style="color:#b91c1c">${esc(v.vocesTodas.error)}</p>` : ''}<p class="hint" style="margin:4px 0 0">Mientras una frase no esté grabada, en español el juego la muestra solo como texto (ya no usa la voz robótica del celular).</p></div>
    <div style="margin-top:10px;padding:10px;border-radius:10px;background:rgba(139,92,246,.12)"><b>🌍 Voces en el idioma de cada visitante</b> <span class="hint">Graba el narrador, el Huerto y los 127 personajes de GLORY BROWN en 🇬🇧 inglés, 🇧🇷 portugués, 🇫🇷 francés, 🇩🇪 alemán, 🇮🇹 italiano y 🇮🇩 indonesio, con voces naturales (gratis, de Edge). Cada personaje conserva su género y su tono. Así un visitante de Brasil escucha los juegos en portugués, uno de EE. UU. en inglés, etc. Usa tu IA solo para traducir las frases (una sola vez). Puede tardar varias horas: déjalo trabajando de noche.</span>
      <p class="hint" style="margin:4px 0">${Object.entries(v.vocesIdiomas?.listos || {}).map(([l, n]) => `${{ en: '🇬🇧', pt: '🇧🇷', fr: '🇫🇷', de: '🇩🇪', it: '🇮🇹', id: '🇮🇩' }[l]} ${n}`).join(' · ')} audios listos</p>
      ${v.vocesIdiomas?.activo ? `<p class="hint">🌍 ${esc(v.vocesIdiomas.fase || '')}… ${v.vocesIdiomas.hechas}/${v.vocesIdiomas.total}</p>` : `<button class="b sm" data-act="vfVocesIdiomas">🌍 Grabar voces en 6 idiomas</button>`}
      ${v.vocesIdiomas?.error ? `<p class="hint" style="color:#b91c1c">${esc(v.vocesIdiomas.error)}</p>` : ''}</div>
    <div style="margin-top:10px;padding:10px;border-radius:10px;background:rgba(250,204,21,.12)"><b>👑 Voces de GLORY BROWN</b> <span class="hint">Cada uno de los 127 personajes habla con su propia voz de tu biblioteca (${v.vocesListas || 0} de ${v.vozGlory?.total || 983} frases grabadas).</span>
      ${v.vozGlory?.activo ? `<p class="hint">🎙️ Grabando… ${v.vozGlory.hechas}/${v.vozGlory.total} (puede tardar unos 15 minutos; puedes seguir usando ShortForge)</p>` : `<button class="b sm" data-act="vfVoces" style="margin-top:6px">🎙️ ${v.vocesListas ? 'Completar o actualizar las voces' : 'Grabar las voces de los personajes'}</button>`}
      ${v.vozGlory?.error ? `<p class="hint" style="color:#b91c1c">${esc(v.vozGlory.error)}</p>` : ''}</div>
    <div style="margin-top:10px;padding:10px;border-radius:10px;background:rgba(59,130,246,.12)"><b>🃏 YUPI CARDS: ilustraciones</b> <span class="hint">Crea con Cloudflare el arte de las cartas de personaje (Lulú, Choki, Yupi y Coquito), las figuritas del álbum y los fondos de la mesa (${v.yupicardsListas || 0} de ${v.yupicardsTotal || 0} listas). Arranca sola y sigue cada día con el cupo gratis.</span>
      ${v.yupicards?.activo ? `<p class="hint">🃏 Creando… ${v.yupicards.hechas}/${v.yupicards.total}</p>` : `<button class="b sm" data-act="vfYupicards" style="margin-top:6px">🃏 ${v.yupicardsListas ? 'Completar ilustraciones' : 'Crear ilustraciones de YUPI CARDS'}</button>`}
      ${v.yupicards?.error ? `<p class="hint" style="color:#b91c1c">${esc(v.yupicards.error)}</p>` : ''}</div>
    <div style="margin-top:10px;padding:10px;border-radius:10px;background:rgba(34,197,94,.12)"><b>🌱 Huerto Defensor: voces e ilustraciones</b> <span class="hint">Graba las 187 frases con voces de tu biblioteca (cada personaje con la suya) y crea las 17 ilustraciones realistas de los personajes con Cloudflare (${v.huertoListo || 0} de 204 listas).</span>
      ${v.huerto?.activo ? `<p class="hint">🌱 ${v.huerto.fase === 'voces' ? 'Grabando voces' : 'Creando ilustraciones'}… ${v.huerto.hechas}/${v.huerto.total}</p>` : `<button class="b sm" data-act="vfHuerto" style="margin-top:6px">🌱 ${v.huertoListo ? 'Completar voces e ilustraciones' : 'Crear voces e ilustraciones del Huerto'}</button>`}
      ${v.huerto?.error ? `<p class="hint" style="color:#b91c1c">${esc(v.huerto.error)}</p>` : ''}</div>
    <div style="margin-top:10px;padding:10px;border-radius:10px;background:rgba(168,85,247,.12)"><b>🎨 Ilustraciones de GLORY BROWN</b> <span class="hint">Arte original tipo póster para las 126 cartas y el personaje sin fondo que pelea en la batalla, hecho con tu cuenta de Cloudflare (${v.arteListo || 0} de 126 ilustraciones listas).</span>
      ${v.arteGlory?.activo ? `<p class="hint">🎨 Creando… ${v.arteGlory.hechas}/${v.arteGlory.total}. El cupo gratis de Cloudflare alcanza unas 70 por día; si se acaba, sigue con NVIDIA (tu misma clave) y si no, al día siguiente.</p>` : `<button class="b sm" data-act="vfArte" style="margin-top:6px">🎨 ${v.arteListo ? 'Completar ilustraciones y personajes de batalla' : 'Crear las ilustraciones de las cartas'}</button>`}
      ${v.arteGlory?.error ? `<p class="hint" style="color:#b91c1c">${esc(v.arteGlory.error)}</p>` : ''}</div>
    <details style="margin-top:8px"><summary class="hint">Registro</summary><pre style="white-space:pre-wrap;font-size:12px;max-height:180px;overflow:auto">${esc((v.log || []).join('\n'))}</pre></details>`;
}
// ---------- 🧭 Centro de Mando ----------
let MD = null, MDt = 0, MDcargando = false, JG = null;
let AG = null, DF = null;
setInterval(async () => { if (tab === 'mando' && (AG?.narrando || AG?.cola?.some(x => x.estado === 'trabajando')) && !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) { try { AG = await api('/api/mando/academia'); render(); } catch (e) {} } }, 8000);
setInterval(async () => { if (tab === 'mando' && JG?.modelos?.some(m => ['creando', 'enviando'].includes(m.estado)) && !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) { try { JG = await api('/api/mando/juego'); render(); } catch (e) {} } }, 20000);
async function loadMando() { if (MDcargando) return; MDcargando = true; try { MD = await api('/api/mando'); MDt = Date.now(); } catch (e) { MD = { error: e.message }; } try { JG = await api('/api/mando/juego'); } catch (e) { JG = null; } try { AG = await api('/api/mando/academia'); } catch (e) { AG = null; } try { DF = await api('/api/mando/difusion'); } catch (e) { DF = null; } MDcargando = false; if (tab === 'mando' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) render(); }
VIEWS.mando = () => {
  if (!MD || Date.now() - MDt > 15000) loadMando().catch(() => {});
  if (!MD) return '<h1>🧭 Centro de Mando</h1><p class="sub">Cargando a los agentes…</p>';
  if (MD.error) return `<h1>🧭 Centro de Mando</h1><p class="hint" style="color:#b91c1c">${esc(MD.error)}</p>`;
  const D = MD.datos || {}, v = D.visitas || {}, chs = S.channels || [], f2 = n => (n || 0).toLocaleString('es');
  const EST = { nuevo: '⏳ En cola', analizando: '🔎 Analizando…', decidido: '', armado: '🎬 Armado (en producción)', dejado: '⏭️ Dejado', error: '⚠️ Error' };
  const kpi = (t, n, sub) => `<div class="card" style="margin:0;padding:12px;text-align:center"><div style="font-size:.8rem;opacity:.75">${t}</div><div style="font-size:1.6rem;font-weight:800">${n}</div>${sub ? `<div style="font-size:.75rem;opacity:.7">${sub}</div>` : ''}</div>`;
  return `<h1>🧭 Centro de Mando</h1><p class="sub">Tus 6 agentes trabajan solos y casi no gastan créditos: 📣 Marketing, 📊 Data, 🛠️ Guardián, 🌍 Embajador y 💰 Monetiza funcionan sin IA; 🎬 Creativo usa la IA solo para decidir y crear. Cada mañana (8 am) te mandan el reporte por Telegram.</p>
  <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:10px;margin:10px 0">${kpi('👀 Visitas ayer', v.ayer ?? '–')}${kpi('📅 Últimos 7 días', v.semana ?? '–', v.semanaAnterior ? `semana anterior: ${v.semanaAnterior}` : '')}${kpi('🔔 Suscriptores', D.subs?.activos ?? '–', D.subs?.hoy ? `+${D.subs.hoy} hoy` : '')}${kpi('🎬 Videos por revisar', D.videos?.revisar ?? '–')}${kpi('💰 Ingresos del mes', (D.ingresos?.total ?? 0) + ' USD')}</div>
  ${marketingCard(MD.marketing, MD.mensajes)}
  <div class="card"><h3>🛠️ Guardián</h3>${(D.alertas || []).length ? `<ul>${D.alertas.map(a => `<li>${esc(a)}</li>`).join('')}</ul>` : '<p>✅ Todo en orden: página encendida, sin errores ni pendientes.</p>'}
    ${(D.consejos || []).length ? `<h3 style="margin-top:12px">💡 Consejos de los agentes</h3><ul>${D.consejos.map(a => `<li>${esc(a)}</li>`).join('')}</ul>` : ''}
    <div class="btns"><button class="b sm" data-act="mdReporte">📨 Generar reporte ahora (y mandarlo a Telegram)</button></div></div>
  ${flowCard(MD)}
  ${embajadorCard(MD.embajador)}
  <div class="card"><h3>🎬 Creativo: bandeja de links de YouTube</h3><p class="hint">Pega el link de un video que te guste. El agente lo analiza y decide: <b>🎬 lo armo</b> (hace un video <b>100 % original</b> inspirado solo en la idea, para el canal que mejor encaje) o <b>⏭️ lo dejo</b> (te dice por qué). Nunca copia la historia, la voz ni las imágenes del otro video.</p>
    <label>Link de YouTube<input id="md-url" placeholder="https://youtube.com/shorts/... o https://youtu.be/..."></label>
    <label>Nota para el agente <small>(opcional: qué te gustó, para qué canal)</small><input id="md-nota" maxlength="500" placeholder="Ej: me gusta el reto del final, para el canal Yupitok"></label>
    <details style="margin:6px 0"><summary class="hint" style="cursor:pointer">➕ Pegar la transcripción (opcional, mejora mucho el resultado)</summary><textarea id="md-tr" rows="4" placeholder="En YouTube: ⋯ → Mostrar transcripción → copia el texto aquí"></textarea></details>
    <label style="display:flex;gap:8px;align-items:center"><input type="checkbox" id="md-auto" style="width:auto" checked> Si decide "lo armo", que empiece a producirlo solo</label>
    <div class="btns"><button class="b" data-act="mdLink">🎬 Enviar al agente Creativo</button></div>
    ${(MD.links || []).length ? `<div style="margin-top:10px">${MD.links.map(l => `<div style="border-top:1px solid #e5e7eb;padding:8px 0">
      <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><a href="${esc(l.url)}" target="_blank" rel="noopener" style="flex:1;font-weight:700">${esc(l.info?.titulo || l.url)}</a><small>${l.estado === 'decidido' ? (l.decision === 'armar' ? '🎬 Propone armarlo' : '⏭️ Propone dejarlo') : EST[l.estado] || l.estado}</small></div>
      ${l.info?.autor ? `<small class="hint">${esc(l.info.autor)}${l.info.vistas ? ' · ' + l.info.vistas.toLocaleString('es') + ' vistas' : ''}</small>` : ''}
      ${l.motivo ? `<p style="margin:4px 0;font-size:.9rem">${l.decision === 'armar' ? '✅' : 'ℹ️'} ${esc(l.motivo)}</p>` : ''}${l.idea ? `<p style="margin:4px 0;font-size:.9rem">💡 <b>Nuestra idea:</b> ${esc(l.idea)}${l.gancho ? ` · <i>"${esc(l.gancho)}"</i>` : ''}</p>` : ''}
      <div class="btns" style="margin-top:4px">${['decidido', 'dejado'].includes(l.estado) ? `<select data-mdcanal="${l.id}" style="width:auto">${chs.map(c => `<option value="${c.id}" ${c.id === l.canal ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select><button class="b sm" data-act="mdArmar" data-id="${l.id}">🎬 Armarlo</button>` : ''}${l.estado === 'decidido' && l.decision === 'armar' ? `<button class="b ghost sm" data-act="mdDejar" data-id="${l.id}">⏭️ Dejarlo</button>` : ''}${l.estado === 'error' ? `<button class="b ghost sm" data-act="mdRe" data-id="${l.id}">🔁 Reintentar</button>` : ''}<button class="b ghost sm" data-act="mdBorrar" data-id="${l.id}">🗑️</button></div></div>`).join('')}</div>` : ''}</div>
  ${guiasCard(MD)}
  ${difusionCard(DF)}
  ${academiaCard(AG)}
  ${juegoCard(JG)}
  ${(() => { const Y = D.yupicoins; if (!Y) return ''; const pct = Y.jugadores ? Math.round(Y.gastan * 100 / Y.jugadores) : 0; return `<div class="card"><h3>🪙 Yupicoins</h3><p class="hint">La moneda de Yupitok: <b>1 Yupicoin = 0.01 USD</b>. Se ganan jugando y (pronto) se podrán comprar; se gastan solo dentro de Yupitok y <b>no se cobran</b>. Cada movimiento queda registrado en el servidor, con tope diario para frenar trampas. En circulación: <b>${((Y.emitidas - Y.gastadas) * (Y.ajustes?.valorUsd || 0.01)).toLocaleString('es', { style: 'currency', currency: 'USD' })}</b> de referencia.</p>
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:8px">${[['Emitidas (total)', Y.emitidas], ['Gastadas (total)', Y.gastadas], ['Emitidas hoy', Y.hoy?.emitidas], ['Jugadores con saldo', Y.jugadores], ['% que gasta', pct + ' %']].map(([t, n]) => `<div class="card" style="margin:0;padding:8px;text-align:center"><div style="font-size:.75rem;opacity:.75">${t}</div><b style="font-size:1.2rem">${typeof n === 'number' ? n.toLocaleString('es') : n}</b></div>`).join('')}</div>
    <p class="hint" style="margin-top:6px">Tope por jugador: <b>${Y.ajustes?.topeDia}</b> al día · por conexión (IP): <b>${Y.ajustes?.topeIp}</b> al día. ${Y.emitidas > Y.gastadas * 4 && Y.emitidas > 5000 ? '⚠️ Se gana mucho más de lo que se gasta: pronto conviene abrir la tienda para que las Yupicoins tengan valor.' : ''}</p>
    ${(Y.alertas || []).length ? `<details><summary class="hint" style="cursor:pointer">🚨 Alertas (${Y.alertas.length})</summary>${Y.alertas.slice(0, 15).map(a => `<div class="hint">${esc(a.created_at)} · jugador ${esc(a.perfil)} · ${esc(a.detalle)}</div>`).join('')}</details>` : ''}</div>`; })()}
  ${(() => { const J = D.devJuegos || []; if (!J.length) return `<div class="card"><h3>🛠️ Desarrolladores</h3><p class="hint">Cuando alguien envíe su juego desde <b>yupitok.com/desarrolladores</b>, aparecerá aquí para que lo pruebes y lo apruebes. Comparte ese enlace en grupos de programadores y de desarrollo de juegos.</p></div>`;
    const EST = { pendiente: '⏳ Por revisar', aprobado: '✅ Publicado', rechazado: '❌ Rechazado' };
    return `<div class="card"><h3>🛠️ Desarrolladores (${J.filter(j => j.estado === 'pendiente').length} por revisar)</h3><p class="hint">Antes de aprobar, <b>abre el juego y pruébalo</b>: que cargue en celular, que sea apto para todo público, sin ventanas raras ni pedir datos. Solo los aprobados aparecen en "🛠️ Hechos por la comunidad" de la portada.</p>
      ${J.slice(0, 20).map(j => `<div style="border-top:1px solid #e5e7eb;padding:8px 0"><div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><b style="flex:1">${esc(j.titulo)}</b><small>${EST[j.estado] || esc(j.estado)} · 🎮 ${j.jugadas || 0} partidas</small></div><small class="hint">${esc(j.estudio)} · ${esc(j.email)} · ${esc(j.cat || '')}</small><p style="margin:4px 0;font-size:.9rem">${esc(j.descr)}</p>
        <div class="btns"><a class="b ghost sm" href="${esc(j.url)}" target="_blank" rel="noopener">▶ Probar el juego</a>${j.estado !== 'aprobado' ? `<button class="b sm" data-act="devOk" data-id="${j.id}">✅ Aprobar</button>` : ''}${j.estado !== 'rechazado' ? `<button class="b ghost sm" data-act="devNo" data-id="${j.id}">❌ Rechazar</button>` : ''}</div></div>`).join('')}</div>`; })()}
  <div class="card"><h3>📊 Data</h3>
    <p><b>Página:</b> ${D.pagina?.encendida ? '🟢 encendida' : '🔴 apagada'} · túnel ${esc(D.pagina?.tunel || '?')} · total histórico ${(v.total || 0).toLocaleString('es')} visitas</p>
    ${(D.juegos || []).length ? `<p><b>🎮 Más visitados:</b> ${D.juegos.map(x => `${esc(x.game)} (${x.n})`).join(' · ')}</p>` : ''}
    ${(D.fuentes || []).length ? `<p><b>🚪 De dónde llegan:</b> ${D.fuentes.map(x => `${esc(x.source || 'directo')} (${x.n})`).join(' · ')}</p>` : ''}
    ${D.seo ? `<p><b>🔎 Guías y páginas en otros idiomas (30 días):</b> ${f2(D.seo.total)} visitas, <b>${f2(D.seo.google)}</b> desde buscadores (Google, Bing…)${(D.seo.paginas || []).length ? ` · Las más vistas: ${D.seo.paginas.slice(0, 4).map(x => `${esc(x.path)} (${x.n})`).join(', ')}` : ''}</p>` : ''}
    ${(D.paises || []).length ? `<p><b>🌎 Países:</b> ${D.paises.map(x => `${esc(x.pais)} (${x.visitas})`).join(' · ')}</p>` : ''}
    ${(D.canales || []).length ? `<p><b>📺 Canales:</b> ${D.canales.map(c => `${esc(c.nombre)}${c.subs != null ? ` · ${c.subs} subs` : ''}${c.vistas90 ? ` · ${c.vistas90.toLocaleString('es')} vistas (90 d)` : ''}`).join(' | ')}</p>` : ''}</div>
  <div class="card"><h3>💰 Monetiza: tus ingresos</h3><p class="hint">Anota lo que ganas (míralo en GamePix → Reports, AdSense → Pagos, Yape, etc.). Así el agente sigue cómo crece el negocio y te da consejos.</p>
    <div class="row"><label>Fuente<select id="md-fu"><option>GamePix</option><option>AdSense</option><option>Apoyos / Yape</option><option>YouTube</option><option>Facebook</option><option>Patrocinador</option><option>Otro</option></select></label><label>Monto (USD)<input id="md-mo" type="number" step="0.01" min="0"></label><label>Fecha<input id="md-fe" type="date" value="${today()}"></label></div>
    <div class="btns"><button class="b sm" data-act="mdIngreso">➕ Anotar ingreso</button></div>
    ${D.ingresos?.total ? `<p><b>Este mes:</b> ${D.ingresos.total} USD · ${Object.entries(D.ingresos.porFuente || {}).map(([k, n]) => `${esc(k)}: ${n.toFixed(2)}`).join(' · ')}</p>` : ''}
    ${(MD.ingresos || []).slice(0, 10).map(x => `<div style="display:flex;gap:8px;font-size:.9rem;border-top:1px solid #e5e7eb;padding:4px 0"><span style="flex:1">${esc(x.fecha)} · ${esc(x.fuente)}</span><b>${x.monto.toFixed(2)} USD</b><button class="b ghost sm" data-act="mdIngBorrar" data-id="${x.id}">✕</button></div>`).join('')}</div>
  <div class="card"><h3>📨 Últimos reportes</h3>${(MD.reportes || []).length ? MD.reportes.map(r => `<details><summary>${esc(r.dia)}</summary><pre style="white-space:pre-wrap;font-size:.85rem">${esc(r.texto)}</pre></details>`).join('') : '<p class="hint">El primer reporte llega mañana a las 8 am (o aprieta "Generar reporte ahora").</p>'}</div>`;
};
let MDlang = 'es';
function flowCard(MD) {
  const g = (MD.flow || [])[0], dir = MD.carpetaUnir;
  return `<div class="card" style="border:2px solid #f59e0b"><h3>🎬 Clips del día para Google Flow</h3><p class="hint">Cada mañana el agente te escribe <b>6 prompts</b> para Flow (tu plan de 4 USD al mes) con Yupi y tus personajes, en una historia con gancho y final épico. Tú los pegas en Flow, descargas los clips y ShortForge arma el video solo.</p>
    <ol class="hint" style="margin:4px 0 8px 18px"><li>Copia cada prompt y pégalo en Flow (formato <b>vertical 9:16</b>).</li><li>Descarga los clips con nombre en orden: <b>1.mp4, 2.mp4…</b></li><li>Guárdalos en esta carpeta:<br><code style="user-select:all">${esc(dir || 'Crea primero el canal Yupitok')}</code> <button class="b ghost sm" data-act="mkCopiar" data-t="${esc(dir || '')}">📋</button></li><li>3 minutos después del último clip, ShortForge los <b>une solo</b>, les pone guion, voz, subtítulos y "¡Juega gratis en yupitok.com!", y te avisa por Telegram.</li></ol>
    ${g ? `<p style="margin:8px 0 4px"><b>📅 ${esc(g.dia)} · ${esc(g.titulo)}</b></p><p class="hint" style="margin:0 0 6px">${esc(g.idea)}</p>
      ${g.clips.map(c => `<div style="border-top:1px solid #e5e7eb;padding:6px 0"><div style="display:flex;gap:8px;align-items:center"><b style="flex:1">Clip ${c.n} · <span style="font-weight:400">${esc(c.que_pasa)}</span></b><button class="b ghost sm" data-act="mkCopiar" data-t="${esc(c.prompt)}">📋 Copiar prompt</button></div><textarea readonly rows="3" style="font-size:.8rem;margin-top:4px">${esc(c.prompt)}</textarea></div>`).join('')}` : '<p class="hint">Todavía no hay prompts de hoy. Crea los primeros abajo.</p>'}
    <div class="row" style="margin-top:8px"><label>Tema (opcional)<input id="fl-tema" maxlength="160" placeholder="Vacío = el tema del día" list="fl-temas"><datalist id="fl-temas">${(MD.flowTemas || []).map(t => `<option value="${esc(t)}">`).join('')}</datalist></label></div>
    <div class="btns"><button class="b sm" data-act="flNuevo">✍️ Crear 6 prompts nuevos</button></div>
    <p class="hint" style="font-size:.8rem;margin-top:6px">⚠️ Si Flow te pone un personaje famoso (por ejemplo, un monstruo de Disney), descarta ese clip: puede traerte reclamos de derechos.</p></div>`;
}
function difusionCard(F) {
  if (!F) return '';
  const MODO = { auto: ['⚡ Automática', '#dcfce7', '#166534'], aprob: ['⏳ Pide aprobación', '#fef9c3', '#854d0e'], manual: ['✋ Manual', '#e0e7ff', '#3730a3'], pronto: ['🔜 Próximamente', '#f3f4f6', '#374151'] };
  const badge = m => { const [t, bg, c] = MODO[m] || MODO.manual; return `<span style="background:${bg};color:${c};border-radius:99px;padding:1px 8px;font-size:.75rem;white-space:nowrap">${t}</span>`; };
  const RN = Object.fromEntries(F.redes.map(r => [r.k, r])), hechos = F.registro.filter(r => r.hecho).length, K = F.kit, ID = F.idiomas;
  const copiar = (txt, extra = '') => `<button class="b ghost sm" data-act="dfCopiar" data-t="${esc(txt)}" ${extra}>📋 Copiar</button>`;
  return `<div class="card" style="border:2px solid #7c3aed"><h3>📣 Difusión mundial</h3>
    <p class="hint">Lleva Yupitok a todo el mundo desde <b>tus cuentas oficiales</b>: nunca crea cuentas ni publica desde cuentas ajenas. Últimos 7 días: <b>${F.semana.ok}</b> publicaciones${F.semana.fallos ? ` · ${F.semana.fallos} con error` : ''}.</p>
    <details ${hechos < 6 ? 'open' : ''}><summary style="cursor:pointer;font-weight:700">📋 Lista para registrarte (${hechos} de ${F.registro.length} hechas)</summary>
      <p class="hint">Usa el mismo nombre en todas (<b>@yupitok</b>) y un correo solo para redes. Marca cada una cuando la tengas lista; las «Automáticas» luego se conectan abajo.</p>
      ${F.registro.map(r => `<div style="display:flex;gap:8px;align-items:flex-start;border-top:1px solid #f1f5f9;padding:6px 0"><input type="checkbox" data-act="dfReg" data-k="${r.k}" ${r.hecho ? 'checked' : ''} style="width:auto;margin-top:4px"><div style="flex:1"><a href="${esc(r.url)}" target="_blank" rel="noopener" style="font-weight:700${r.hecho ? ';text-decoration:line-through;opacity:.6' : ''}">${esc(r.n)}</a> ${badge(r.modo)}<br><small class="hint">${esc(r.pasos)}</small></div></div>`).join('')}</details>
    <h4 style="margin:14px 0 4px">⚡ Difusión automática</h4>
    <p class="hint" style="margin:0 0 6px">El agente publica solo en cada cuenta conectada, en su idioma, en 3 de estos horarios (hora de Perú, siguiendo al sol): ${F.horarios.map(h => `<b>${h.h}:00</b> ${esc(h.zona)}`).join(' · ')}.</p>
    ${F.conexiones.length ? F.conexiones.map(c => `<div style="border-top:1px solid #e5e7eb;padding:8px 0"><div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><b style="flex:1">${c.on ? '🟢' : '⏸️'} ${esc(RN[c.red]?.n || c.red)} · ${esc(c.nombre)} <small class="hint">(${esc(ID[c.idioma] || c.idioma)})${c.cred?.chat ? ' · ' + esc(c.cred.chat) : c.cred?.handle ? ' · ' + esc(c.cred.handle) : c.cred?.board ? ' · ' + esc(c.cred.board) : ''}</small></b><small class="hint">hoy: ${c.hoy}</small></div>
      <div class="hint" style="display:flex;gap:10px;flex-wrap:wrap;margin:4px 0">${F.horarios.map(h => `<label style="display:flex;gap:3px;align-items:center"><input type="checkbox" class="df-h" data-id="${c.id}" value="${h.h}" ${c.horas.includes(h.h) ? 'checked' : ''} style="width:auto">${h.h}:00</label>`).join('')}</div>
      ${c.ultimo ? `<small class="hint" style="${c.ultimo.ok ? '' : 'color:#b91c1c'}">${c.ultimo.ok ? '✅ Última publicación' : '⚠️ ' + esc(c.ultimo.error || 'Error')} · ${new Date(c.ultimo.fecha).toLocaleString('es-PE')}</small>` : '<small class="hint">Aún no publica: pulsa «Probar» para la primera.</small>'}
      <div class="btns"><button class="b ghost sm" data-act="dfAcc" data-a="horas" data-id="${c.id}">💾 Guardar horarios</button><button class="b sm" data-act="dfAcc" data-a="probar" data-id="${c.id}">🚀 Probar (publica ahora)</button><button class="b ghost sm" data-act="dfAcc" data-a="onoff" data-id="${c.id}">${c.on ? '⏸️ Pausar' : '▶️ Activar'}</button><button class="b ghost sm" data-act="dfAcc" data-a="borrar" data-id="${c.id}">🗑️</button></div></div>`).join('') : '<p class="hint">Todavía no conectas ninguna cuenta.</p>'}
    ${(() => { const P = F.pinterest || {}; return `<div class="card" style="margin:10px 0;padding:12px 14px;background:${P.autorizado ? '#ecfdf5' : '#fff7ed'}"><b>📌 Pinterest</b> ${P.autorizado ? `<span>✅ Autorizado${P.usuario ? ' (' + esc(P.usuario) + ')' : ''} · el permiso se renueva solo</span><div class="btns" style="margin-top:6px"><button class="b ghost sm" data-act="dfPinSalir">Quitar permiso</button></div><p class="hint" style="margin:6px 0 0">Ahora agrega abajo una conexión de Pinterest por cada tablero (solo pide el tablero y el idioma).</p>` : `<p class="hint" style="margin:4px 0 8px">Para publicar pines hay que autorizar tu app UNA vez (el botón «Generar token» de Pinterest solo da permiso de lectura).<br>1) En developers.pinterest.com → tu app → «URI de redireccionamiento», agrega exactamente: <code style="user-select:all">${esc(P.redirect || '')}</code><br>2) Copia el ID y la clave secreta de tu app, pégalos aquí y pulsa «Autorizar».</p>
      <div class="row"><label>ID de la aplicación<input id="df-pin-id" value="${esc(P.appId || '')}" placeholder="Ej: 1639774" inputmode="numeric"></label><label>Clave secreta de la aplicación<input id="df-pin-sec" type="password" autocomplete="off" placeholder="${P.conSecreto ? '(ya guardada: déjalo vacío)' : 'Pega la clave secreta'}"></label></div>
      <div class="btns"><button class="b sm" data-act="dfPinAuth">📌 Autorizar con Pinterest</button></div>`}</div>`; })()}
    <details style="margin-top:6px"><summary class="b sm" style="display:inline-block;cursor:pointer">➕ Conectar una cuenta</summary>
      <div class="row" style="margin-top:8px"><label>Red<select id="df-red">${F.redes.map(r => `<option value="${r.k}">${esc(r.n)}${r.imagen ? ' (solo con imagen)' : ''}</option>`).join('')}</select></label><label>Idioma de esta cuenta<select id="df-idioma">${Object.entries(ID).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join('')}</select></label><label>Nombre (para ti)<input id="df-nombre" maxlength="60" placeholder="Ej: Canal en inglés"></label></div>
      ${F.redes.map((r, i) => `<div class="df-campos" data-red="${r.k}" ${i ? 'hidden' : ''}>${r.campos.map(c => `<label>${esc(c.n)}<input data-campo="${c.k}" autocomplete="off" ${/token|secret|password|webhook/i.test(c.k) ? 'type="password"' : ''}></label>`).join('')}</div>`).join('')}
      <p class="hint">Las claves se guardan solo en este ShortForge (tu VPS). No las compartas con nadie ni las pegues en chats.</p>
      <div class="btns"><button class="b sm" data-act="dfConectar">🔗 Conectar</button></div></details>
    <h4 style="margin:16px 0 4px">✋ Difusión semi-automática</h4>
    <p class="hint" style="margin:0 0 6px">Para donde no hay conexión oficial (WhatsApp, Reddit, Quora, foros…): el agente te deja cada día el texto listo; tú lo copias, lo pegas con tu cuenta y lo marcas. Regla de oro en foros: aporta 9 respuestas útiles por cada 1 que menciona Yupitok, y di que eres el creador.</p>
    <div class="hint" style="display:flex;gap:10px;flex-wrap:wrap;align-items:center">Idiomas del kit: ${Object.entries(ID).map(([k, v]) => `<label style="display:flex;gap:3px;align-items:center"><input type="checkbox" class="df-kl" value="${k}" ${F.kitIdiomas.includes(k) ? 'checked' : ''} style="width:auto">${esc(v)}</label>`).join('')}<button class="b ghost sm" data-act="dfKitIdiomas">💾</button></div>
    <div class="btns"><button class="b sm" data-act="dfKit">${K ? '🔄 Preparar otro kit' : '✍️ Preparar el kit de hoy'}</button></div>
    ${K ? `<div style="background:#faf5ff;border-radius:10px;padding:10px;margin-top:6px"><b>${esc(K.emoji || '')} Hoy: ${esc(K.titulo)}</b>${K.imagen ? ` · <a href="${esc(K.imagen)}" target="_blank" rel="noopener">🖼️ imagen</a>` : ''}
      ${Object.entries(K.textos).map(([l, t]) => `<p style="margin:8px 0 2px"><b>${esc(ID[l] || l)}</b></p><textarea readonly rows="4" style="width:100%">${esc(t.texto + '\n' + t.url)}</textarea>${copiar(t.texto + '\n' + t.url)}`).join('')}
      <p style="margin:10px 0 2px"><b>Pégalo hoy en:</b></p>${K.redes.map(r => `<label style="display:flex;gap:6px;align-items:center"><input type="checkbox" data-act="dfKitHecho" data-k="${r.k}" ${K.hechos[r.k] ? 'checked' : ''} style="width:auto">${esc(r.n)}</label>`).join('')}
      <p style="margin:10px 0 2px"><b>🗣️ Foros y comunidades de hoy</b> <small class="hint">(rotan entre ${F.totalForos})</small></p>${K.foros.map(f => `<div style="border-top:1px solid #ede9fe;padding:6px 0"><label style="display:flex;gap:6px;align-items:center"><input type="checkbox" data-act="dfKitHecho" data-k="foro:${esc(f.n)}" ${K.hechos['foro:' + f.n] ? 'checked' : ''} style="width:auto"><a href="${esc(f.url)}" target="_blank" rel="noopener"><b>${esc(f.n)}</b></a> <small class="hint">(${esc(ID[f.l] || f.l)})</small></label>
        <small class="hint">Lee sus reglas, busca un hilo donde alguien pida actividades o juegos para niños y responde con tus palabras. Borrador:</small><textarea readonly rows="3" style="width:100%">${esc((f.texto || '') + '\n' + (f.link || ''))}</textarea>${copiar((f.texto || '') + '\n' + (f.link || ''))}</div>`).join('')}</div>` : ''}
    ${F.historial.length ? `<details style="margin-top:8px"><summary class="hint" style="cursor:pointer">🗂️ Últimas publicaciones (${F.historial.length})</summary>${F.historial.map(h => `<div class="hint">${h.ok ? '✅' : '⚠️'} ${new Date(h.fecha).toLocaleString('es-PE')} · ${esc(RN[h.red]?.n || h.red)} (${esc(h.idioma)}) · ${esc(h.titulo || h.error || '')}${h.fake ? ' · (prueba)' : ''}</div>`).join('')}</details>` : ''}
  </div>`;
}
function academiaCard(G) {
  if (!G) return '';
  const EST = { trabajando: '⚙️ Trabajando', pendiente: '👀 Por aprobar', aprobado: '✅ Publicado', rechazado: '❌ Rechazado', descartado: '🗑️ Descartado por el supervisor', oculto: '🙈 Oculto' }, W = G.semana || {}, TIPO = Object.fromEntries((G.tipos || []).map(t => [t.k, t.v]));
  const pendDib = G.cola.filter(x => x.estado === 'pendiente' && x.tipo === 'dibujo'), pend = G.cola.filter(x => x.estado === 'pendiente' && x.tipo !== 'dibujo'), resto = G.cola.filter(x => x.estado !== 'pendiente').slice(0, 15);
  const limpio = t => esc(String(t ?? '').replace(/<[^>]+>/g, ''));
  const svgPrev = c => { const N = v => +v || 0, a = f => f.rot != null ? ` transform="rotate(${N(f.rot)} ${N(f.rx0)} ${N(f.ry0)})"` : '';
    const fs2 = (c.formas || []).map(f => { if (f.n) return '<rect width="400" height="400" fill="#1f1f1f"/>'; if (f.eo && f.t === 'path' && /^[MmLlZz\d\s.,-]+$/.test(f.d || '')) return `<path d="${f.d}" fill="#fff" fill-rule="evenodd"/>`; const st = f.l ? 'fill="none" stroke="#111" stroke-width="4"' : 'fill="#fff" stroke="#111" stroke-width="4" stroke-linejoin="round"';
      if (f.t === 'circle') return `<circle cx="${N(f.cx)}" cy="${N(f.cy)}" r="${N(f.r)}" ${st}${a(f)}/>`; if (f.t === 'ellipse') return `<ellipse cx="${N(f.cx)}" cy="${N(f.cy)}" rx="${N(f.rx)}" ry="${N(f.ry)}" ${st}${a(f)}/>`;
      if (f.t === 'rect') return `<rect x="${N(f.x)}" y="${N(f.y)}" width="${N(f.width)}" height="${N(f.height)}" rx="${N(f.rx)}" ${st}${a(f)}/>`;
      if (f.t === 'polygon' && /^[\d\s.,-]+$/.test(f.points || '')) return `<polygon points="${f.points}" ${st}${a(f)}/>`; if (f.t === 'path' && /^[MmLlHhVvCcSsQqTtAaZz\d\s.,-]+$/.test(f.d || '')) return `<path d="${f.d}" ${st}${a(f)}/>`; return ''; }).join('');
    return `<img alt="Vista previa del dibujo" style="width:260px;height:260px;background:#fff;border:1px solid #e5e7eb;border-radius:10px" src="data:image/svg+xml;charset=utf-8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400">${fs2}</svg>`)}">`; };
  const vista = x => { const c = x.cuento || {};
    if (x.tipo === 'lamina' || x.tipo === 'dibujo') return `<div style="display:flex;gap:12px;flex-wrap:wrap;align-items:flex-start">${svgPrev(c)}<div style="flex:1;min-width:200px"><p class="hint">Categoría: <b>${limpio(c.cat)}</b></p><p>📚 ${limpio(c.texto)}</p><p>🎯 ${limpio(c.reto)}</p><p class="hint">Mira bien el dibujo: si no se entiende qué es, recházalo con el motivo.</p></div></div>`;
    if (x.tipo === 'trivia') return `<details open><summary style="cursor:pointer;font-weight:700">🏆 Ver las ${(c.preguntas || []).length} preguntas</summary>${(c.preguntas || []).map(q => `<p class="hint" style="margin:3px 0">${limpio(q.p)}<br>${q.ops.map((o, i) => (i === q.ok ? '✅ ' : '▫️ ') + limpio(o)).join(' · ')}</p>`).join('')}</details>`;
    if (x.tipo === 'leccion') return `<details><summary style="cursor:pointer;font-weight:700">📘 Leer la lección y sus retos</summary><div style="background:#fafaf9;border-radius:10px;padding:10px;margin-top:6px"><p class="hint">${limpio(c.desc)}</p><p style="white-space:pre-line">${limpio(String(c.html || '').replace(/<\/(p|h2|h3|li)>/g, '\n'))}</p>
      <p style="margin:8px 0 2px"><b>Retos</b></p>${(c.actividad || []).map((a, i) => `<p class="hint" style="margin:3px 0">${i + 1}. [${esc(a.tipo)}] ${limpio(a.p)}<br>${a.tipo === 'quiz' ? a.ops.map((o, k) => (k === a.ok ? '✅ ' : '▫️ ') + limpio(o)).join(' · ') : a.tipo === 'parejas' ? a.pares.map(p => limpio(p[0]) + ' = ' + limpio(p[1])).join(' · ') : a.tipo === 'ordenar' ? a.items.map(limpio).join(' → ') : 'Acepta: ' + (a.ok || []).map(limpio).join(', ')}</p>`).join('')}</div></details>`;
    const P = c.paginas || {}, orden = [], v = new Set(); (function r(k) { if (!k || v.has(k) || !P[k]) return; v.add(k); orden.push(k); if (P[k].sig) r(P[k].sig); (P[k].opciones || []).forEach(o => r(o.ir)); })(c.inicio);
    return `<details><summary style="cursor:pointer;font-weight:700">📖 Leer el cuento completo</summary><div style="background:#fafaf9;border-radius:10px;padding:10px;margin-top:6px">${orden.map(k => { const p = P[k]; return `<p style="margin:6px 0"><b>${esc(k)}</b> ${esc(p.esc)} ${limpio(p.t)}${p.opciones ? `<br><i>👉 ${p.opciones.map(o => limpio(o.t) + ' → ' + esc(o.ir)).join(' · ')}</i>` : ''}${p.fin ? `<br>🦉 <b>Moraleja:</b> ${limpio(p.moraleja)}` : ''}</p>`; }).join('')}
      <p style="margin:8px 0 2px"><b>Preguntas del Búho</b></p>${(c.preguntas || []).map(q => `<p class="hint" style="margin:2px 0">${limpio(q.p)}<br>${q.ops.map((o, i) => (i === q.ok ? '✅ ' : '▫️ ') + limpio(o)).join(' · ')}</p>`).join('')}</div></details>`; };
  const titulo = x => x.tipo === 'trivia' ? `Preguntas de ${(G.temas.find(t => t.k === x.curso) || {}).v || x.curso}` : limpio(x.cuento?.titulo || x.tema);
  const N = G.narrando, U = G.ultNarrado;
  return `<div class="card" style="border:2px solid #16a34a"><h3>🎓 Agente de la Academy</h3>
    <p class="hint">Crea contenido nuevo para <b>yupitok.com/academia</b>: cuentos, lecciones (se suman como «Módulo extra» del curso), dibujos para colorear y preguntas para la trivia en vivo. Un <b>redactor</b> (IA) lo escribe, pasa <b>revisiones automáticas</b> y un <b>supervisor</b> (otra IA) le pone nota de 0 a 100: solo llega aquí lo que saca <b>85 o más</b>. <b>Nada se publica sin que tú lo apruebes.</b></p>
    ${G.pausa ? '<p style="background:#fef3c7;border-radius:8px;padding:8px">⏸️ <b>Academy en pausa:</b> los agentes no crean nada nuevo.</p>' : ''}
    <div class="row"><label>¿Qué creo?<select id="ag-tipo">${(G.tipos || []).map(t => `<option value="${t.k}">${esc(t.v)}</option>`).join('')}</select></label><label>Curso / tema<select id="ag-curso">${(G.temas || []).map(t => `<option value="${t.k}">${esc(t.v)}</option>`).join('')}</select></label>
      <label>Edad<select id="ag-edad"><option value="6-8">Peques (6 a 8)</option><option value="9-12">Chicos (9 a 12)</option><option value="13-17">Jóvenes (13 a 17)</option><option value="18+">Adultos</option></select></label></div>
    <label>Idea (opcional)<input id="ag-idea" maxlength="200" placeholder="Ej: Lulú descubre por qué el arcoíris tiene colores · un dibujo de un cóndor · lección sobre los volcanes"></label>
    <div class="btns"><button class="b sm" data-act="agCrear" ${G.pausa ? 'disabled' : ''}>✍️ Crear</button><button class="b ghost sm" data-act="agPausa">${G.pausa ? '▶️ Reanudar Academy' : '⏸️ Pausar Academy'}</button>
      </div>
    ${(() => { const C = G.crecer || {}, n = (k, m) => `<select id="cr-${k}" style="width:auto">${Array.from({ length: m + 1 }, (_, i) => `<option ${C[k] === i ? 'selected' : ''}>${i}</option>`).join('')}</select>`;
      return `<div style="background:#f0fdf4;border-radius:10px;padding:10px;margin:8px 0"><b>🌱 Crecimiento automático cada noche (1 am)</b>
      <label style="display:flex;gap:8px;align-items:center;margin:6px 0"><input type="checkbox" id="cr-on" style="width:auto" ${C.on ? 'checked' : ''}> Que la Academy crezca sola todos los días</label>
      <div class="hint" style="display:flex;gap:12px;flex-wrap:wrap;align-items:center">🖼️ Dibujos ${n('dibujos', 40)} 📖 Cuentos ${n('cuentos', 3)} 📘 Lecciones ${n('lecciones', 3)} 🏆 Trivia ${n('trivia', 3)} <button class="b sm" data-act="agCrecer">💾 Guardar</button><button class="b ghost sm" data-act="agCrecerYa" ${G.pausa ? 'disabled' : ''}>🌱 Hacer crecer ahora</button></div>
      <p class="hint" style="margin:6px 0 0">🖼️ Fábrica de dibujos: ${G.dibujosHechos || 0} de ${G.dibujosTotal || 0} temas ya dibujados${G.cloudflare ? '' : ' · ⚠️ falta la clave de Cloudflare en Ajustes → Claves'}. Usa la cuota gratis de imágenes de Cloudflare y siempre deja cupo para tus videos.${G.ultCrecer ? ` Última vez: ${new Date(G.ultCrecer.fecha).toLocaleString('es-PE')} (${G.ultCrecer.tareas} tareas).` : ''}</p></div>`; })()}
    <p class="hint" style="margin:6px 0">📊 Últimos 7 días: ${W.creados || 0} creados · ${W.aprobados || 0} aprobados · ${W.rechazados || 0} rechazados por ti · ${W.descartados || 0} descartados por el supervisor${(W.motivos || []).length ? ` · Motivos más repetidos: ${W.motivos.map(m => esc(m[0]) + ' (' + m[1] + ')').join(', ')}` : ''}</p>
    ${pendDib.length ? `<h4 style="margin:12px 0 4px">🖼️ Dibujos por aprobar (${pendDib.length})</h4><p class="hint" style="margin:0 0 6px">Desmarca los que no se entiendan o se vean feos y pulsa aprobar: los marcados se publican de una vez.</p>
      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:10px">${pendDib.map(x => `<label style="border:1px solid #e5e7eb;border-radius:10px;padding:6px;display:block;cursor:pointer">${svgPrev(x.cuento).replace('width:260px;height:260px', 'width:100%;height:auto;aspect-ratio:1')}<div style="display:flex;gap:6px;align-items:center;margin-top:4px"><input type="checkbox" class="ag-dib" value="${x.id}" checked style="width:auto"><b style="font-size:.85rem;flex:1">${esc(x.cuento?.emoji || '')} ${limpio(x.cuento?.titulo)}</b></div><small class="hint">${esc(x.cuento?.cat || '')} · ${esc(x.edad)} años</small><div><button class="b ghost sm" data-act="agAcc" data-a="rechazar" data-id="${x.id}">❌</button></div></label>`).join('')}</div>
      <div class="btns"><button class="b sm" data-act="agAprobarVarios">✅ Aprobar los marcados</button></div>` : ''}
    <h4 style="margin:12px 0 4px">👀 Por aprobar (${pend.length})</h4>
    ${pend.length ? pend.map(x => `<div style="border-top:1px solid #e5e7eb;padding:8px 0"><b>${esc(TIPO[x.tipo] || '')} · ${esc(x.cuento?.emoji || '')} ${titulo(x)}</b> <small class="hint">· ${esc(x.edad)} años · ${esc((G.temas.find(t => t.k === x.curso) || {}).v || '')} · nota del supervisor <b>${x.nota}/100</b></small>
      <p class="hint" style="margin:2px 0">${limpio(x.resumen || x.cuento?.resumen || '')}</p>${vista(x)}
      <p class="hint" style="margin:4px 0">Antes de aprobar: ¿está bien lo que enseña?, ¿un niño de esa edad lo entendería?, ¿dejaría que mi sobrino lo use sin supervisión?</p>
      <div class="btns"><button class="b sm" data-act="agAcc" data-a="aprobar" data-id="${x.id}">✅ Aprobar y publicar</button><button class="b ghost sm" data-act="agAcc" data-a="rechazar" data-id="${x.id}">❌ Rechazar (con motivo)</button></div></div>`).join('') : '<p class="hint">No hay nada esperando. Crea algo o activa los contenidos por noche.</p>'}
    <h4 style="margin:14px 0 4px">🔊 Narración de cuentos (voz ${G.kokoro ? 'Kokoro, sin internet' : 'natural de Microsoft: Kokoro no está instalado en esta PC'})</h4>
    <p class="hint" style="margin:0 0 6px">Graba la voz de cada página del cuento y la sube a la página: suena mucho más natural que la voz del navegador. Los cuentos que apruebas se narran solos.</p>
    ${N ? `<p style="background:#ecfdf5;border-radius:8px;padding:8px">🎙️ Narrando «${esc(N.titulo)}»: ${esc(N.fase)}… (${N.hechas} de ${N.total} páginas)</p>` : ''}${U && U.error ? `<p class="hint" style="color:#b91c1c">⚠️ «${esc(U.titulo)}»: ${esc(U.error)}</p>` : ''}
    ${(G.cuentos || []).map(c => `<div style="display:flex;gap:8px;align-items:center;border-top:1px solid #f1f5f9;padding:4px 0"><span style="flex:1">${esc(c.emoji || '📖')} ${esc(c.titulo)}</span><small class="hint">${c.audio ? '✅ ' + esc(c.audio.voz || 'narrado') : '— sin narrar'}</small><button class="b ghost sm" data-act="agNarrar" data-slug="${esc(c.slug)}" ${N ? 'disabled' : ''}>${c.audio ? '🔁 Volver a narrar' : '🎙️ Narrar'}</button></div>`).join('') || '<p class="hint">Enciende la página viral para ver los cuentos.</p>'}
    ${resto.length ? `<details style="margin-top:8px"><summary class="hint" style="cursor:pointer">🗂️ Historial (${resto.length})</summary>${resto.map(x => `<div class="hint" style="border-top:1px solid #e5e7eb;padding:6px 0">${EST[x.estado] || x.estado}${x.fase ? ' · ' + esc(x.fase) + '…' : ''} · ${esc(TIPO[x.tipo] || '')} · <b>${titulo(x)}</b> (${esc(x.edad)})${x.motivo ? ` · ${esc(x.motivo)}` : ''}${x.url ? ` · <a href="${esc(x.url)}" target="_blank" rel="noopener">ver</a>` : ''}
      ${(x.log || []).length ? `<br><small>${x.log.map(esc).join('<br>')}</small>` : ''}<div class="btns">${x.estado === 'aprobado' && x.tipo !== 'trivia' ? `<button class="b ghost sm" data-act="agAcc" data-a="ocultar" data-id="${x.id}">🙈 Ocultar de la página</button>` : ''}${x.estado !== 'trabajando' ? `<button class="b ghost sm" data-act="agAcc" data-a="borrar" data-id="${x.id}">🗑️</button>` : ''}</div></div>`).join('')}</details>` : ''}
    ${(G.memoria || []).length ? `<details><summary class="hint" style="cursor:pointer">🧠 Lo que el agente aprendió de tus rechazos (${G.memoria.length})</summary>${G.memoria.map(m => `<div class="hint">• ${esc(m)}</div>`).join('')}</details>` : ''}
  </div>`;
}
function juegoCard(G) {
  if (!G) return '';
  const EST = { enviando: '📤 Enviando a Meshy…', creando: '⏳ Creando', listo: '✅ Listo para revisar', error: '⚠️ Error' }, S = G.salud;
  const modelos = (G.modelos || []).map(m => `<div style="border-top:1px solid #e5e7eb;padding:8px 0;display:flex;gap:10px;align-items:flex-start;flex-wrap:wrap">
      ${m.thumb ? `<img src="/api/mando/juego/archivo?id=${m.id}&t=png" alt="" style="width:110px;height:110px;object-fit:contain;background:#f3f4f6;border-radius:10px">` : `<div style="width:110px;height:110px;border-radius:10px;background:#f3f4f6;display:flex;align-items:center;justify-content:center;font-size:2rem">🧊</div>`}
      <div style="flex:1;min-width:200px"><b>${esc(m.nombre)}</b> ${m.usado ? '<span style="background:#dcfce7;color:#166534;border-radius:99px;padding:1px 8px;font-size:.75rem">🎮 En el juego</span>' : ''}${m.prueba ? ' <small class="hint">(modo prueba)</small>' : ''}
        <p class="hint" style="margin:2px 0">${EST[m.estado] || m.estado}${m.estado === 'creando' ? ` · ${m.progreso || 0}%${m.fase === 'preview' ? ' (forma)' : m.fase === 'refine' ? ' (texturas)' : ''}` : ''} · ${m.tipo === 'imagen' ? '🖼️ desde tu imagen' : '✍️ desde la descripción'} · ${new Date(m.creado).toLocaleString('es-PE')}${m.kb ? ` · ${(m.kb / 1024).toFixed(1)} MB` : ''}</p>
        ${m.motivo && m.estado === 'error' ? `<p class="hint" style="color:#b91c1c;margin:2px 0">${esc(m.motivo)}</p>` : ''}
        <div class="btns" style="margin-top:4px">${m.estado === 'listo' ? `${m.usado ? `<button class="b ghost sm" data-act="jgMod" data-a="quitar" data-id="${m.id}">↩️ Volver al personaje de código</button>` : `<button class="b sm" data-act="jgMod" data-a="usar" data-id="${m.id}">✅ Usar en el juego</button>`}
          <button class="b ghost sm" data-act="jgMod" data-a="giro" data-id="${m.id}" data-g="${((m.giro || 0) + Math.PI / 2) % (Math.PI * 2)}" title="Si en el juego mira para otro lado">🔄 Girar 90°</button><a class="b ghost sm" href="/api/mando/juego/archivo?id=${m.id}&t=glb" download="${m.pj}.glb">⬇️ .glb</a>` : ''}
          <button class="b ghost sm" data-act="jgMod" data-a="borrar" data-id="${m.id}">🗑️</button></div></div></div>`).join('');
  return `<div class="card" style="border:2px solid #0ea5e9"><h3>🎮 Agente del Juego</h3><p class="hint">Mejora todos los juegos de Yupitok: crea personajes 3D profesionales, vigila la salud de cada juego y propone mejoras. <b>Nada llega a la página sin tu aprobación.</b></p>
    <h4 style="margin:10px 0 4px">🧊 Taller de personajes 3D (Meshy)</h4>
    ${G.tieneClave ? `<p class="hint" style="margin:0 0 6px">✅ Clave de Meshy conectada${G.creditos !== null && G.creditos !== undefined ? ` · te quedan <b>${G.creditos}</b> créditos` : ''}. Cada modelo gasta créditos: el agente te pide confirmación.</p>` : `<p class="hint" style="margin:0 0 6px;color:#b45309">Falta tu clave de Meshy (plan Pro con API). Pégala en <b>Ajustes → Claves → Meshy</b>. Mientras tanto puedes probar con el <b>modo prueba</b> (modelo de ejemplo, gratis).</p>`}
    <div class="row"><label>Personaje<select id="jg-pj">${(G.personajes || []).map(p => `<option value="${p.k}">${esc(p.n)}</option>`).join('')}</select></label>
      <label>Estilo (si no subes imagen)<select id="jg-est">${(G.estilos || []).map(e => `<option value="${e.k}">${esc(e.n)}</option>`).join('')}</select></label></div>
    <label>Imagen del personaje (recomendado: la de Flow, solo el personaje, de frente y fondo limpio)<input type="file" id="jg-img" accept="image/png,image/jpeg,image/webp"></label>
    <label>Detalle extra (opcional, en inglés o español)<input id="jg-extra" maxlength="200" placeholder="Ej: armadura más detallada, mirada seria"></label>
    <label style="display:flex;gap:8px;align-items:center"><input type="checkbox" id="jg-prueba" style="width:auto"> Modo prueba (no gasta créditos, devuelve un modelo de ejemplo de Meshy)</label>
    <div class="btns"><button class="b sm" data-act="jgCrear">🚀 Crear modelo 3D</button></div>
    ${modelos || '<p class="hint">Aún no has creado modelos.</p>'}
    <h4 style="margin:14px 0 4px">🩺 Salud de todos los juegos ${S ? `<small class="hint">(${new Date(S.fecha).toLocaleString('es-PE')})</small>` : ''}</h4>
    ${S ? `<ul style="margin:0 0 6px 18px">${S.consejos.map(c => `<li style="margin:3px 0">${esc(c)}</li>`).join('')}</ul>
      <details><summary class="hint" style="cursor:pointer">📊 Ver números</summary>
        <p class="hint" style="margin:6px 0 2px"><b>Juegos más abiertos (7 días)</b>: ${(S.juegos || []).map(j => `${esc(j.game)} ${j.n}${j.antes ? ` (antes ${j.antes})` : ''}`).join(' · ') || '—'}</p>
        <p class="hint" style="margin:2px 0"><b>Partidas con puntaje</b>: ${(S.puntajes || []).map(j => `${esc(j.juego)} ${j.n} (${j.jugadores} jug.)`).join(' · ') || '—'}</p>
        <p class="hint" style="margin:2px 0"><b>Aventuras de Yupi</b>: ${(S.embudo || []).map(e => `${esc(e.nombre)}: ${e.ini} empiezan, ${e.fin} terminan${e.pct !== null ? ` (${e.pct}%)` : ''}`).join(' · ')}</p>
        ${(S.errores || []).length ? `<p class="hint" style="margin:2px 0"><b>Errores</b>: ${S.errores.map(e => `${esc(String(e.msg).slice(0, 80))} ×${e.n}`).join(' · ')}</p>` : ''}</details>` : '<p class="hint">Todavía no hay revisión. Se hace sola cada día a las 9 a. m. (y te llega por Telegram).</p>'}
    <div class="btns"><button class="b ghost sm" data-act="jgSalud">🩺 Revisar ahora</button><button class="b ghost sm" data-act="jgIdeas">💡 Ideas de mejora con IA (1 consulta)</button></div>
    ${G.ideas?.lista?.length ? `<ol style="margin:6px 0 0 18px">${G.ideas.lista.map(i => `<li style="margin:4px 0"><b>${esc(i.titulo)}</b>${i.juego ? ` <small class="hint">(${esc(i.juego)})</small>` : ''}<br><span class="hint">${esc(i.detalle)}</span></li>`).join('')}</ol>` : ''}
    <h4 style="margin:14px 0 4px">🦉 Preguntas nuevas para el Sabio Búho</h4><p class="hint" style="margin:0 0 6px">La IA escribe 10 preguntas con su explicación; tú las revisas y apruebas antes de que entren al juego.</p>
    <div class="row"><label>Tema (opcional)<input id="jg-mat" maxlength="60" placeholder="Ej: animales del Perú, fracciones"></label></div>
    <div class="btns"><button class="b ghost sm" data-act="jgPreg">✍️ Crear 10 preguntas</button></div>
    ${(G.preguntas || []).length ? `<div style="margin-top:6px">${G.preguntas.map(p => { const [m, q, ok, a, b, ex] = p.l.split('|'); return `<div class="hint" style="border-top:1px solid #e5e7eb;padding:5px 0"><b>${esc(m)}</b> · ${esc(q)}<br>✅ ${esc(ok)} · ❌ ${esc(a)} · ❌ ${esc(b)}<br><i>${esc(ex)}</i></div>`; }).join('')}
      <div class="btns"><button class="b sm" data-act="jgPregOk">✅ Aprobar todas (${G.preguntas.length})</button><button class="b ghost sm" data-act="jgPregNo">🗑️ Descartar</button></div></div>` : ''}
  </div>`;
}
function guiasCard(MD) {
  const G = MD.guias || [], EST = { nuevo: '⏳ En cola', escribiendo: '✍️ Escribiendo…', borrador: '👀 Borrador: revísalo', publicada: '✅ Publicada', error: '⚠️ Error' };
  return `<div class="card"><h3>📝 Creativo: guías para Google</h3><p class="hint">Cada guía es una página nueva que Google puede mostrar cuando alguien busca ese tema (ej: "trucos 2048"). El agente escribe el borrador (1 consulta de IA), <b>tú lo lees y decides</b> si se publica. Ya tienes 11 guías escritas por mí.</p>
    <label>Tema de la guía<input id="gu-tema" maxlength="140" placeholder="Ej: Trucos para ganar en el gusanito"></label>
    ${(MD.ideasGuias || []).length ? `<p class="hint" style="margin:4px 0">💡 Ideas: ${MD.ideasGuias.map(t => `<a href="#" data-act="guIdea" data-t="${esc(t)}">${esc(t)}</a>`).join(' · ')}</p>` : ''}
    <div class="btns"><button class="b sm" data-act="guNueva">✍️ Escribir borrador</button></div>
    ${G.map(g => `<div style="border-top:1px solid #e5e7eb;padding:8px 0"><div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><b style="flex:1">${esc(g.g?.emoji || '📝')} ${esc(g.g?.titulo || g.tema)}</b><small>${EST[g.estado] || g.estado}${g.palabras ? ` · ${g.palabras} palabras` : ''}</small></div>
      ${g.motivo && g.estado === 'error' ? `<p class="hint" style="color:#b91c1c">${esc(g.motivo)}</p>` : ''}${g.g?.desc ? `<p class="hint" style="margin:2px 0">${esc(g.g.desc)}</p>` : ''}
      ${g.estado === 'borrador' ? `<details><summary class="hint" style="cursor:pointer">👀 Leer el borrador</summary><iframe sandbox style="width:100%;height:380px;border:1px solid #e5e7eb;border-radius:8px;background:#fff" srcdoc="${esc('<meta charset=utf-8><style>body{font-family:system-ui;padding:10px 14px;line-height:1.55;color:#111}a{color:#7c3aed}</style><h1>' + esc(g.g.titulo) + '</h1>' + g.g.html)}"></iframe></details>` : ''}
      ${g.url ? `<a href="${esc(g.url)}" target="_blank" rel="noopener" class="hint">${esc(g.url)} ↗</a>` : ''}
      <div class="btns" style="margin-top:4px">${g.estado === 'borrador' ? `<button class="b sm" data-act="guPub" data-id="${g.id}">✅ Publicar en Yupitok</button>` : ''}${['borrador', 'error'].includes(g.estado) ? `<button class="b ghost sm" data-act="guRe" data-id="${g.id}">🔁 Rehacer</button>` : ''}<button class="b ghost sm" data-act="guBorrar" data-id="${g.id}">🗑️${g.estado === 'publicada' ? ' Quitar de la web' : ''}</button></div></div>`).join('')}</div>`;
}
function marketingCard(K, MSG) {
  if (!K) return '';
  const f = n => (n || 0).toLocaleString('es'), max = Math.max(1, ...(K.ranking || []).map(r => r.n));
  return `<div class="card" style="border:2px solid #7c3aed"><h3>📣 Marketing: el camino al millón de visitas</h3>
    <p style="margin:4px 0"><b>${esc(K.fase)}</b> · objetivo: ${esc(K.metaTexto)}</p>
    <div style="background:#ede9fe;border-radius:999px;height:16px;overflow:hidden;margin:6px 0"><div style="height:100%;width:${Math.max(2, K.progreso)}%;background:linear-gradient(90deg,#22e6ff,#8b5cf6,#ff3df0)"></div></div>
    <p class="hint" style="margin:0"><b>${f(K.mes)}</b> visitas en los últimos 30 días de una meta de <b>${f(K.meta)}</b> (${K.progreso} %)${K.antes ? ` · el mes anterior: ${f(K.antes)}` : ''}${K.crecimiento !== null ? ` · esta semana: <b>${K.crecimiento > 0 ? '+' : ''}${K.crecimiento} %</b>` : ''}${K.semanas ? ` · a este ritmo llegas a la meta en <b>${K.semanas} semanas</b>` : ''}${K.semanasMillon ? ` y al <b>millón en ${K.semanasMillon} semanas</b>` : ''}</p>
    <h4 style="margin:12px 0 4px">🗓️ Plan de esta semana</h4><ol style="margin:0 0 0 18px">${K.plan.map(x => `<li style="margin:3px 0">${esc(x)}</li>`).join('')}</ol>
    ${K.foco.length ? `<h4 style="margin:12px 0 4px">🎯 Lo que dicen tus números</h4><ul style="margin:0 0 0 18px">${K.foco.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
    <h4 style="margin:12px 0 4px">🚪 De dónde llega la gente (30 días)</h4>${(K.ranking || []).length ? K.ranking.map(r => `<div style="display:flex;gap:8px;align-items:center;font-size:.88rem;margin:2px 0"><span style="width:210px;flex:none">${esc(r.red)}</span><div style="flex:1;background:#f3f4f6;border-radius:6px;height:12px"><div style="height:100%;border-radius:6px;background:#8b5cf6;width:${Math.round(r.n * 100 / max)}%"></div></div><b style="width:70px;text-align:right">${f(r.n)}</b></div>`).join('') : '<p class="hint">Todavía no hay visitas este mes.</p>'}
    <h4 style="margin:14px 0 4px">🔗 Campañas con enlace propio · 💸 Inversión y retorno</h4><p class="hint" style="margin:0 0 6px">Crea un enlace para cada creador, grupo o anuncio y anota cuánto gastaste. El agente te dice cuánto te costó cada persona, cuántas <b>volvieron otro día</b> (eso es lo que vale) y si conviene <b>reinvertir, ajustar o cortar</b>.</p>
    ${K.inversion?.gasto ? `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:8px;margin-bottom:8px">${[['Invertido', '$' + K.inversion.gasto.toFixed(2)], ['Personas que llegaron', f(K.inversion.personas)], ['Costo por persona', K.inversion.personas ? '$' + (K.inversion.gasto / K.inversion.personas).toFixed(3) : '–'], ['Ingreso estimado', '$' + K.inversion.ingreso.toFixed(2)]].map(([t, n]) => `<div class="card" style="margin:0;padding:8px;text-align:center"><div style="font-size:.72rem;opacity:.75">${t}</div><b>${n}</b></div>`).join('')}</div><p class="hint" style="margin:0 0 6px">${K.inversion.estimado ? '⚠️ Ingreso estimado con una referencia prudente: anota tus ingresos reales en 💰 Monetiza para que el cálculo sea exacto.' : `Cada visita te deja ~$${K.inversion.valorVisita.toFixed(4)} según tus ingresos anotados este mes.`} Recuerda: lo que más vale son los que <b>vuelven</b>, porque esas visitas ya son gratis.</p>` : ''}
    <div class="row"><label>Nombre<input id="mk-n" maxlength="40" placeholder="Ej: creador Juanito, anuncio México"></label><label>Tipo<select id="mk-t"><option value="creador">🤝 Creador / influencer</option><option value="grupo">👥 Grupo o comunidad</option><option value="anuncio">💸 Anuncio pagado</option><option value="otro">📌 Otro</option></select></label><label>Gastado (USD)<input id="mk-g" type="number" min="0" step="0.01" placeholder="0 si es gratis"></label><label>Lleva a<select id="mk-d"><option value="inicio">Portada</option><option value="glory">GLORY BROWN</option><option value="juegos">Juegos por categoría</option><option value="torneo">Salón de la Fama / torneo</option><option value="en">Versión en inglés</option><option value="pt">Versión en portugués</option></select></label></div>
    <div class="btns"><button class="b sm" data-act="mkNueva">➕ Crear enlace</button></div>
    ${(K.campanas || []).map(c => `<div style="border-top:1px solid #e5e7eb;padding:6px 0;font-size:.9rem"><div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><b style="flex:1">${{ creador: '🤝', grupo: '👥', anuncio: '💸' }[c.tipo] || '📌'} ${esc(c.nombre)}</b><span><b>${f(c.personas)}</b> personas · 🔁 ${c.pctVuelven}% vuelven</span><button class="b ghost sm" data-act="mkCopiar" data-t="${esc(c.link)}">📋 Enlace</button>${c.tipo === 'creador' ? ['es', 'en', 'pt'].map(l => `<button class="b ghost sm" data-act="mkCopiar" data-t="${esc((MSG?.[l] || '').replace('{nombre}', c.nombre.replace(/^creador\s+/i, '')).replace('{link}', c.link))}">✉️ ${l.toUpperCase()}</button>`).join('') : ''}<button class="b ghost sm" data-act="mkBorrar" data-id="${c.id}">🗑️</button></div><small class="hint">${esc(c.link)}</small>
      <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:4px;font-size:.85rem">💸 Gastado $<input type="number" min="0" step="0.01" value="${c.gasto || 0}" data-act-change="mkGasto" data-id="${c.id}" style="width:90px;padding:3px 6px">${c.cpv != null ? `<span>· $${c.cpv.toFixed(3)} por persona</span>` : ''}${c.gasto ? `<span>· ingreso ~$${c.ingreso.toFixed(2)} (${c.roi}%)</span>` : ''}</div>${c.veredicto ? `<div style="font-size:.85rem;margin-top:3px"><b>${esc(c.veredicto)}</b></div>` : ''}</div>`).join('')}
    <details style="margin-top:8px"><summary class="hint" style="cursor:pointer">💸 ¿Y los anuncios pagados? (cuando llegues a la Fase 3)</summary><p class="hint">Empieza con 3–5 USD al día en Meta Ads (Facebook/Instagram), solo en el país que más juega, con un enlace de campaña tipo "anuncio". Después de 1 semana mira aquí cuántas visitas trajo y compáralo con lo que ganas en GamePix y AdSense por visita. Si gana más de lo que cuesta, súbelo poco a poco. Nunca compres "visitas" o "seguidores" baratos: son bots y te pueden quitar AdSense.</p></details></div>`;
}
function embajadorCard(E) {
  if (!E) return '';
  const k = E.kit, a = E.ajustes || {}, RED = { facebook: '📘 Facebook', tiktok: '🎵 TikTok / Reels / Shorts (descripción)', x: '𝕏 X (Twitter)', whatsapp: '💬 WhatsApp (estado, canal o grupos de amigos)' };
  const hechas = (E.misiones || []).filter(m => m.hecha).length;
  return `<div class="card"><h3>🌍 Embajador: trae gente de todo el mundo</h3><p class="hint">Cada día te prepara las publicaciones listas para copiar y pegar en tus redes, en <b>español, inglés y portugués</b>. Los enlaces dicen de qué red llegó cada visita, así el agente Data aprende qué funciona. Además, Yupitok ya tiene <b>páginas en inglés</b> (yupitok.com/en) para aparecer en Google de todo el mundo. Sin bots ni cuentas falsas: solo publicaciones tuyas, en tus redes.</p>
    ${k ? `<p><b>📅 Kit de hoy:</b> ${esc(k.tema)}</p><div class="btns">${[['es', '🇪🇸 Español'], ['en', '🇬🇧 English'], ['pt', '🇧🇷 Português']].map(([l, n]) => `<button class="b sm ${MDlang === l ? '' : 'ghost'}" data-act="mdLang" data-l="${l}">${n}</button>`).join('')}</div>
    ${Object.entries(k.textos[MDlang] || {}).map(([red, t]) => `<label style="margin-top:8px">${RED[red] || red}<textarea readonly rows="${Math.min(7, t.split('\n').length + 1)}" style="font-size:.88rem">${esc(t)}</textarea></label><button class="b ghost sm" data-act="mdCopiar" data-k="${MDlang}.${red}">📋 Copiar</button>`).join('')}
    <p class="hint" style="margin-top:8px">🔗 Enlace para la bio de TikTok / Instagram: <b>${esc(k.bio)}</b> <button class="b ghost sm" data-act="mdCopiar" data-k="bio">📋</button></p>` : '<p class="hint">Enciende la página viral para que el Embajador arme el kit del día.</p>'}
    <h4 style="margin:14px 0 6px">🤖 En automático</h4>
    <label style="display:flex;gap:8px;align-items:center"><input type="checkbox" id="emb-fb" style="width:auto" ${a.fbAuto ? 'checked' : ''} data-act-change="embAj"> Publicar el post del día en mi página de Facebook ${E.fb ? `(<b>${esc(E.fb)}</b>)` : '<small>(primero conecta Facebook en Ajustes → Publicación)</small>'} a las <input type="number" id="emb-hora" min="6" max="23" value="${a.hora}" style="width:70px" data-act-change="embAj"> h (Perú)</label>
    <label>🎬 Shorts propios de Yupitok (top de juegos, trivias, trucos) <small>(usa un poco de IA por video)</small><select id="emb-sh" data-act-change="embAj">${[[0, 'Ninguno (yo los pido)'], [2, '2 por semana (mar y vie)'], [3, '3 por semana (lun, mié, vie)'], [7, '1 cada día']].map(([n, t]) => `<option value="${n}" ${a.shortsSemana === n ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
    <div class="btns"><button class="b sm" data-act="mdFB">📘 Publicar en Facebook ahora</button><button class="b ghost sm" data-act="mdShort">🎬 Crear un short de Yupitok ahora</button></div>
    ${(E.historial || []).length ? `<p class="hint">Últimas: ${E.historial.slice(0, 5).map(h => `${h.red === 'facebook' ? '📘' : '🎬'} ${esc(h.at.slice(5, 10))} ${esc(h.tema)}`).join(' · ')}</p>` : ''}
    ${(() => { const G = E.grupos; if (!G) return ''; const tocan = G.lista.filter(g => G.tocan.includes(g.id));
      return `<h4 style="margin:14px 0 6px">🤝 Asistente de grupos de Facebook</h4><p class="hint" style="margin:0 0 6px">Guarda tus grupos una vez. Cada día el agente te dice cuáles tocan (máximo 3 al día y 1 vez por semana por grupo, para no cansar a nadie), te deja el texto listo para ese grupo con su propio enlace, y Marketing te muestra cuál trae más gente. <b>Publicas tú</b> (Facebook no permite que un programa publique en grupos). Lee las reglas de cada grupo: si no permiten promociones, no lo agregues.</p>
      ${G.buscador ? `<details style="margin:6px 0"><summary style="cursor:pointer"><b>🔎 Buscar grupos en todo el mundo</b> <small class="hint">(esta semana: ${G.buscador.semana.map(l => esc(G.buscador.idiomas[l])).join(', ')})</small></summary>
        <p class="hint">Toca una búsqueda: se abre Facebook con los grupos públicos de ese tema en ese idioma. Mira cuántos miembros tienen y cuántas publicaciones hacen al día (los más activos son los mejores), únete a 2 o 3, lee sus reglas y agrégalos abajo con su idioma. El agente te prepara el anuncio traducido.</p>
        ${[...G.buscador.semana, ...Object.keys(G.buscador.idiomas).filter(l => !G.buscador.semana.includes(l))].map((l, i) => `<div style="margin:4px 0;${i === 3 ? 'border-top:1px dashed #e5e7eb;padding-top:6px' : ''}"><b style="font-size:.85rem">${i < 3 ? '⭐ ' : ''}${esc(G.buscador.idiomas[l])}:</b> ${G.buscador.busquedas[l].map(b => `<a href="${esc(b.url)}" target="_blank" rel="noopener" style="font-size:.85rem">${esc(b.k)} ↗</a>`).join(' · ')}</div>`).join('')}</details>` : ''}
      ${tocan.length ? `<p style="margin:6px 0"><b>📅 Hoy tocan ${tocan.length}:</b> ${G.publicadosHoy ? `(ya publicaste en ${G.publicadosHoy} hoy 👏)` : ''}</p>${tocan.map(g => `<div class="card" style="margin:6px 0;padding:10px"><b>${esc(g.nombre)}</b> <small class="hint">${esc(G.temas[g.tema])} · ${esc(G.buscador?.idiomas[g.idioma || 'es'] || '')}</small>${g.sinTraducir ? '<p class="hint" style="color:#b45309;margin:4px 0">⚠️ No se pudo traducir (revisa tu IA en Ajustes): va en español.</p>' : ''}<textarea readonly rows="6" style="font-size:.85rem;margin-top:6px">${esc(g.texto)}</textarea><div class="btns"><button class="b ghost sm" data-act="mkCopiar" data-t="${esc(g.texto)}">📋 1. Copiar texto</button><a class="b ghost sm" href="${esc(g.url)}" target="_blank" rel="noopener">↗ 2. Abrir grupo</a><button class="b sm" data-act="grPub" data-id="${g.id}">✅ 3. Ya publiqué</button></div></div>`).join('')}` : (G.lista.length ? `<p class="hint">✅ Hoy no toca ningún grupo. ${G.publicadosHoy ? 'Ya publicaste hoy 👏' : ''}</p>` : '')}
      ${G.lista.length ? `<details style="margin:6px 0"><summary class="hint" style="cursor:pointer">👥 Mis grupos (${G.lista.length})</summary>${G.lista.map(g => `<div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;border-top:1px solid #e5e7eb;padding:5px 0;font-size:.88rem"><span style="flex:1"><b>${esc(g.nombre)}</b> · ${esc(G.temas[g.tema])} · ${g.pausado ? '⏸️ pausado' : g.ultima ? `última vez hace ${g.diasDesde} día(s), la próxima en ${g.proxima}` : 'todavía no publicas'} · ${g.veces || 0} publicación(es)</span><button class="b ghost sm" data-act="grPausa" data-id="${g.id}">${g.pausado ? '▶️' : '⏸️'}</button><button class="b ghost sm" data-act="grBorrar" data-id="${g.id}">🗑️</button></div>`).join('')}</details>` : ''}
      <details style="margin:6px 0"><summary class="hint" style="cursor:pointer">➕ Agregar un grupo</summary><div class="row"><label>Nombre<input id="gr-n" maxlength="60" placeholder="Ej: Gamers de Lima"></label><label>Enlace del grupo<input id="gr-u" placeholder="https://www.facebook.com/groups/..."></label></div>
        <div class="row"><label>Idioma del grupo<select id="gr-i">${Object.entries(G.buscador?.idiomas || { es: 'Español' }).map(([k, t]) => `<option value="${k}">${esc(t)}</option>`).join('')}</select></label><label>Tema<select id="gr-t">${Object.entries(G.temas).map(([k, t]) => `<option value="${k}">${t}</option>`).join('')}</select></label><label>Cada cuántos días<select id="gr-c"><option value="7">Cada 7 días</option><option value="14">Cada 14 días</option><option value="30">Cada 30 días</option></select></label></div>
        <label style="display:flex;gap:8px;align-items:center;font-weight:400"><input type="checkbox" id="gr-p" style="width:auto"> Leí las reglas: este grupo permite compartir páginas o promociones</label>
        <div class="btns"><button class="b sm" data-act="grNuevo">➕ Guardar grupo</button></div></details>`; })()}
    <h4 style="margin:14px 0 6px">🎯 Misiones para que el mundo te encuentre (${hechas}/${(E.misiones || []).length})</h4>
    ${(E.misiones || []).map(m => `<label style="display:flex;gap:8px;align-items:flex-start;font-weight:400;margin:4px 0"><input type="checkbox" style="width:auto;margin-top:4px" ${m.hecha ? 'checked' : ''} data-act-change="embMision" data-id="${m.id}"><span style="${m.hecha ? 'opacity:.55;text-decoration:line-through' : ''}">${esc(m.txt)}${m.url ? ` · <a href="${esc(m.url)}" target="_blank" rel="noopener">abrir ↗</a>` : ''}</span></label>`).join('')}</div>`;
}
// 🎬 Videos de Yupitok: canal propio de la página que el agente crea y publica solo (YouTube y Facebook automáticos; TikTok en un toque)
function yupiVideosCard() {
  const ch = (S.channels || []).find(c => c.yupitok) || (S.channels || []).find(c => /^yupitok$/i.test(String(c.name || '').trim()));
  if (!ch) return `<div class="card" style="border:2px solid #8b5cf6"><h3>🎬 Videos de Yupitok</h3><p class="hint">Un canal de videos solo para Yupitok, aparte de tus otros canales. El agente hace los videos (trucos, retos, tops de juegos, Yupi, GLORY, Huerto) con el cierre "¡Juega gratis en yupitok.com!", y los publica solos en YouTube y Facebook. Los clips que hagas en Google Flow también entran aquí.</p><div class="btns"><button class="b" data-act="yvCrear">🎬 Crear el canal de videos de Yupitok</button></div></div>`;
  const yt = S.publish.google?.[ch.id], pgs = S.publish.facebookPages || [], ap = ch.autoPublish || {};
  const jobs = (S.jobs || []).filter(j => j.channelId === ch.id), listos = jobs.filter(j => j.result && ['aprobado', 'publicado', 'revisar', 'listo'].includes(j.status)).slice(-6).reverse();
  const paso = (ok, t) => `<li style="margin:4px 0">${ok ? '✅' : '⬜'} ${t}</li>`;
  return `<div class="card" style="border:2px solid #8b5cf6"><h3>🎬 Videos de Yupitok <small class="hint">(${jobs.length} videos hechos)</small></h3>
    <p class="hint">El agente crea ${ch.perDay || 1} video(s) al día para Yupitok y los publica solo. Los clips de Google Flow que guardes en la carpeta "unir" también entran a este canal.</p>
    <ol style="margin:6px 0 10px 18px;padding:0;list-style:none">
      ${paso(!!yt, yt ? `YouTube conectado: <b>${esc(yt.title || '')}</b>` : `<a class="b sm" href="/oauth/google/start?channel=${ch.id}" style="text-decoration:none">▶️ Conectar el YouTube de Yupitok</a> <small class="hint">(entra con la cuenta del canal de Yupitok)</small>`)}
      ${paso(!!ch.fbPageId, pgs.length ? `Página de Facebook: <select data-act-change="yvFb" style="width:auto"><option value="">— elige —</option>${pgs.map(p => `<option value="${p.id}" ${p.id === ch.fbPageId ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select>` : 'Facebook: primero conéctalo en <b>Ajustes → Publicación</b> (necesita tu App de Facebook) y luego elige aquí la página @yupitokoficial')}
      ${paso(ch.autoApprove, `<label style="display:inline-flex;gap:6px;align-items:center;font-weight:400"><input type="checkbox" data-act-change="yvAuto" ${ch.autoApprove ? 'checked' : ''} style="width:auto"> Aprobar solo (sin que yo revise cada video)</label>`)}
      ${paso(ap.youtube || ap.facebook, `<label style="display:inline-flex;gap:6px;align-items:center;font-weight:400"><input type="checkbox" data-act-change="yvYt" ${ap.youtube ? 'checked' : ''} ${yt ? '' : 'disabled'} style="width:auto"> Publicar solo en YouTube</label> · <label style="display:inline-flex;gap:6px;align-items:center;font-weight:400"><input type="checkbox" data-act-change="yvFbAuto" ${ap.facebook ? 'checked' : ''} ${ch.fbPageId ? '' : 'disabled'} style="width:auto"> en Facebook</label>`)}
      ${paso(true, `Videos por día: <select data-act-change="yvPer" style="width:auto">${[1, 2, 3].map(n => `<option ${+(ch.perDay || 1) === n ? 'selected' : ''}>${n}</option>`).join('')}</select> <small class="hint">(a las ${esc(ch.times?.youtube || '19:00')} en YouTube y ${esc(ch.times?.facebook || '20:00')} en Facebook, hora Perú)</small>`)}
    </ol>
    <p class="hint">🎵 <b>TikTok:</b> TikTok no deja que ningún programa publique solo sin aprobar su app (un trámite largo para empresas). Por eso aquí cada video tiene su botón: <b>descarga el video, copia el texto con hashtags y abre TikTok</b>; tú solo pegas y publicas (unos 20 segundos).</p>
    ${listos.length ? listos.map(j => `<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;border-top:1px solid #e5e7eb;padding:6px 0;font-size:.9rem"><span style="flex:1">${esc(j.title || j.topic || 'Video')} <small class="hint">· ${esc(j.status)}${j.pub?.youtube?.ok ? ' · ✅ YouTube' : ''}${j.pub?.facebook?.ok ? ' · ✅ Facebook' : ''}${j.pub?.tiktok?.ok ? ' · ✅ TikTok' : ''}</small></span>${j.pub?.tiktok?.ok ? '' : `<button class="b ghost sm" data-act="pub" data-id="${j.id}" data-p="tiktok">🎵 Subir a TikTok</button>`}</div>`).join('') : '<p class="hint">Cuando el agente termine los primeros videos de Yupitok, aparecerán aquí.</p>'}
    <div class="btns" style="margin-top:6px"><button class="b ghost sm" data-act="yvAhora">🎬 Hacer un video de Yupitok ahora</button>${ch.active === false ? `<button class="b sm" data-act="yvActivar">▶️ Activar</button>` : ''}</div></div>`;
}
// ---- 🧠 Centro de IA (motores de texto, video y animación; cola de tareas e historial) ----
let CI = null, CIt = 0;
const cargarCI = () => api('/api/centroia').then(r => { CI = r; CIt = Date.now(); if (tab === 'centroia' && !document.activeElement?.closest?.('#ciNueva, .ci-motor')) render(); }).catch(() => {});
const CI_TIPO = { texto: '✍️ Texto y razonamiento', video: '🎬 Generación de videos', animar: '🖼️ Animación de imágenes' };
const CI_EST = { 'en cola': '⏳ En cola', trabajando: '⚙️ Trabajando', 'esperando cupo': '⏸️ Esperando', listo: '✅ Listo', error: '❌ Error', cancelado: '🚫 Cancelada' };
function ciMotor(m) {
  const c = m.conexion, luz = !m.activo ? '⚪' : !c ? '🔘' : c.ok ? '🟢' : '🔴', usoTxt = `Hoy: ${m.uso.ok} ok · ${m.uso.fallos} fallos${m.uso.seg ? ' · ' + m.uso.seg + ' s' : ''}${m.limite ? ' · límite ' + m.limite + '/día' : ''}`;
  return `<div class="ci-motor" style="border:1px solid #e5e7eb;border-radius:12px;padding:10px 12px;margin:8px 0;${m.activo ? '' : 'opacity:.7'}">
  <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><b style="flex:1;min-width:180px">${luz} ${esc(m.nombre)}</b><small class="hint">${esc(usoTxt)}</small>
  <button class="b ghost sm" data-act="ciProbar" data-id="${m.id}">🔌 Probar</button><button class="b ${m.activo ? 'ghost' : ''} sm" data-act="ciOn" data-id="${m.id}" data-on="${m.activo ? 0 : 1}">${m.activo ? 'Desactivar' : 'Activar'}</button></div>
  ${c ? `<div class="hint" style="margin-top:4px">${c.ok ? '✅' : '⚠️'} ${esc(c.msg)}${m.sinCupoHasta ? ` · ⏳ cupo gratis vuelve ~${new Date(m.sinCupoHasta).toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit' })}` : ''}</div>` : ''}
  ${m.nota ? `<div class="hint" style="margin-top:4px">ℹ️ ${esc(m.nota)}</div>` : ''}
  ${m.via !== 'ai' || m.id === 'ollama' ? `<details style="margin-top:6px"><summary class="hint" style="cursor:pointer">⚙️ Configurar</summary>
    ${m.space ? `<label>Space de Hugging Face (usuario/nombre)</label><input id="ciSp_${m.id}" value="${esc(m.space)}">` : ''}
    ${m.id === 'ollama' || m.id === 'comfyui' ? `<label>Dirección del servidor</label><input id="ciUrl_${m.id}" value="${esc(m.url)}" placeholder="${m.id === 'ollama' ? 'http://127.0.0.1:11434' : 'http://IP:8188'}">` : ''}
    ${m.id === 'comfyui' ? `<label>Flujo de ComfyUI exportado «para API» (JSON; usa {PROMPT} donde va el texto) ${m.flujo ? '· ✅ cargado' : ''}</label><textarea id="ciFl_${m.id}" rows="3" placeholder='{"3": {"class_type": "...", "inputs": {...}}}'></textarea>` : ''}
    ${m.via !== 'ai' ? `<label>Límite de usos por día (0 = sin límite)</label><input id="ciLim_${m.id}" type="number" min="0" value="${m.limite}" style="max-width:120px">` : ''}
    <div class="btns" style="margin-top:6px"><button class="b sm" data-act="ciGuardar" data-id="${m.id}">💾 Guardar</button></div></details>` : ''}</div>`;
}
VIEWS.centroia = () => {
  if (!CI || Date.now() - CIt > 5000) cargarCI(); if (!CI) return '<h1>🧠 Centro de IA</h1><div class="card">Cargando…</div>';
  const mot = CI.motores, vid = mot.filter(m => m.tipo !== 'texto' && m.activo && m.via !== 'ai');
  return `<h1>🧠 Centro de IA</h1><p class="sub">Todos tus motores de IA en un solo lugar: elige el adecuado para cada tarea, mira su estado y su consumo. Lo que ya funcionaba sigue igual.</p>
  ${!CI.hfToken ? `<div class="card" style="border:2px solid #fbbf24;background:#fffbeb"><b>🔑 Paso único para videos gratis:</b> crea tu cuenta gratis en <b>huggingface.co</b> → Settings → <b>Access Tokens</b> → «Create new token» (tipo <b>Read</b>) y pégalo en <b>Ajustes → Claves → HF_TOKEN</b>. Con él tienes tu propio cupo diario de GPU gratis (sin él, el cupo es compartido y casi siempre está agotado).</div>` : ''}
  <div class="card" id="ciNueva"><h2>✨ Generar</h2>
    <div class="row" style="display:flex;gap:10px;flex-wrap:wrap">
      <div style="flex:1;min-width:150px"><label>¿Qué quieres?</label><select id="ciTipo"><option value="video">🎬 Video desde texto</option><option value="animar">🖼️ Animar una imagen</option><option value="texto">✍️ Texto (guion, ideas…)</option></select></div>
      <div style="flex:1;min-width:150px"><label>Motor</label><select id="ciMotor"><option value="auto">🤖 Automático (el mejor con cupo)</option>${mot.filter(m => m.activo).map(m => `<option value="${m.id}">${esc(CI_TIPO[m.tipo].split(' ')[0] + ' ' + m.nombre)}</option>`).join('')}</select></div>
      <div style="min-width:120px"><label>Formato</label><select id="ciFmt"><option value="vertical">📱 Vertical</option><option value="horizontal">🖥️ Horizontal</option><option value="cuadrado">⬛ Cuadrado</option></select></div>
      <div style="width:110px"><label>Segundos</label><input id="ciSeg" type="number" min="1" max="10" placeholder="auto"></div></div>
    <label>Describe la escena (mejor en inglés para los modelos de video: escribe en español y Libretín puede traducir con 🌐)</label><textarea id="ciPrompt" rows="3" placeholder="Ej: A cute blue notebook cartoon character waving hello in a sunny classroom, pixar style, soft light"></textarea>
    <label>Imagen de partida (opcional; si el modelo la necesita y no subes una, se crea gratis con FLUX)</label><input id="ciImg" type="file" accept="image/*">
    <div class="btns" style="margin-top:8px"><button class="b" data-act="ciCrear">🚀 Poner en la cola</button><button class="b ghost" data-act="ciTraducir">🌐 Traducir y mejorar con IA</button></div>
    <p class="hint">Se genera en segundo plano: puedes seguir usando ShortForge. Si se acaba el cupo gratis, la tarea espera y sigue sola cuando vuelve (o usa otro motor en modo automático). ${vid.length} motores de video activos.</p></div>
  <div class="card"><h2>📜 Tareas e historial</h2>${CI.tareas.length ? CI.tareas.map(t => `<div style="border-top:1px solid #e5e7eb;padding:8px 0;display:flex;gap:10px;flex-wrap:wrap;align-items:flex-start">
    <div style="flex:1;min-width:220px"><b>${CI_EST[t.estado] || esc(t.estado)}</b> · <small class="hint">${esc(t.tipo)} · ${esc(t.motorUsado || t.motor)} · ${new Date(t.creado).toLocaleString('es-PE', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}${t.segundos ? ' · ' + t.segundos + ' s' : ''}</small><div>${esc(t.prompt.slice(0, 160))}</div>
    ${t.avance && t.estado !== 'listo' ? `<div class="hint">${esc(t.avance)}</div>` : ''}${t.texto ? `<pre style="white-space:pre-wrap;background:#f8fafc;padding:8px;border-radius:8px;max-height:220px;overflow:auto">${esc(t.texto)}</pre>` : ''}
    ${t.historial?.length && t.estado !== 'listo' ? `<details><summary class="hint" style="cursor:pointer">Ver pasos</summary><div class="hint">${t.historial.map(esc).join('<br>')}</div></details>` : ''}</div>
    ${t.archivo ? `<video src="/api/centroia/archivo?id=${t.id}" controls loop playsinline style="width:160px;max-height:260px;border-radius:10px;background:#000"></video>` : t.imagen ? `<img src="/api/centroia/imagen?id=${t.id}" style="width:90px;border-radius:8px">` : ''}
    <div class="btns" style="flex-direction:column">${t.archivo ? `<a class="b sm" href="/api/centroia/archivo?id=${t.id}" download="${t.id}.mp4">⬇️ Descargar</a>` : ''}${['error', 'cancelado', 'esperando cupo'].includes(t.estado) ? `<button class="b ghost sm" data-act="ciAccion" data-a="reintentar" data-id="${t.id}">🔁 Reintentar ya</button>` : ''}${['en cola', 'esperando cupo'].includes(t.estado) ? `<button class="b ghost sm" data-act="ciAccion" data-a="cancelar" data-id="${t.id}">Cancelar</button>` : ''}${t.estado !== 'trabajando' ? `<button class="b ghost sm" data-act="ciAccion" data-a="borrar" data-id="${t.id}">🗑️</button>` : ''}</div></div>`).join('') : '<p class="hint">Aún no hay tareas.</p>'}</div>
  <div class="card"><div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap"><h2 style="flex:1;margin:0">🔌 Motores</h2><button class="b ghost sm" data-act="ciProbar" data-id="*">🔌 Probar todos</button></div>
  ${['texto', 'video', 'animar'].map(tp => `<h3 style="margin:14px 0 4px">${CI_TIPO[tp]}</h3>${mot.filter(m => m.tipo === tp).map(ciMotor).join('')}`).join('')}
  <p class="hint">🔐 Las claves se guardan solo en tu servidor (Ajustes → Claves) y nunca se muestran. Los videos gratis usan las GPU gratuitas de Hugging Face (ZeroGPU): el cupo es diario, así que salen unos cuantos clips al día.</p></div>`;
};
// ---- 🎓 Libretín (sistema para docentes y familias, se cobra por membresía) ----
let LB = null, LBt = 0;
let ptMsgs = [], ptBusy = false, ptAgente = 'director'; // 🧭 Command Center · agente activo
const cargarLB = () => api('/api/libretin').then(r => { LB = r; LBt = Date.now(); if (tab === 'profetok' && !ptBusy) render(); }).catch(() => {});
function libretinCard() {
  if (!LB || Date.now() - LBt > 5000) cargarLB(); const l = LB || {};
  return `<div class="card" style="border:2px solid #7dd3fc"><h2>🎓 ProfeTok · sistema para docentes y familias</h2><p class="hint">Asistencia, notas, tareas, bitácora, alertas tempranas y panel para padres. Los docentes pagan su membresía por Yape/Plin y tú la apruebas en tu panel de dueño. Funciona aparte de Yupitok (sin anuncios).</p>
  <p>Estado: <b>${l.on ? (l.estado === 'encendido' ? '🟢 Encendido' : '🟡 ' + esc(l.estado || '')) : '⚪ Apagado'}</b>${l.on ? ` · <a href="${esc(l.local)}" target="_blank">Abrir en este equipo</a>` : ''}</p>
  <label>Tu correo de dueño (con él entras a tu panel de ProfeTok)</label><input id="lbEmail" value="${esc(l.email || '')}" placeholder="tucorreo@gmail.com">
  <label>Tu número de Yape / WhatsApp de soporte (con 51)</label><input id="lbSop" value="${esc(l.soporte || '')}" placeholder="51987654321">
  ${l.on && l.clave ? `<p class="hint">🔑 Tu contraseña inicial de dueño: <b>${esc(l.clave)}</b> (cámbiala en «Mi cuenta» al entrar).</p>` : ''}
  <div class="btns" style="margin-top:8px">${l.on ? '<button class="b sm" data-act="lbOn">💾 Guardar y reiniciar</button><button class="b ghost sm" data-act="lbOff">Apagar</button>' : '<button class="b sm" data-act="lbOn">▶️ Encender ProfeTok</button>'}</div>
  ${l.on ? `<div style="margin-top:12px;padding:12px;border-radius:12px;background:#ecfeff;border:1px solid #67e8f9"><b>🔗 Enlace para que tus amistades lo prueben</b>
    <p class="hint" style="margin:4px 0"><b>Opción fija (recomendada): https://profetok.yupitok.com</b> → en Cloudflare → Zero Trust → Networks → Tunnels → tu túnel → «Public Hostname» → <i>Add</i>: subdominio <b>profetok</b>, dominio <b>yupitok.com</b>, servicio <b>HTTP</b> → <b>localhost:3400</b>. Listo en 1 minuto y no cambia nunca.</p>
    ${l.enlace ? `<p style="margin:6px 0">Enlace instantáneo: <a href="${esc(l.enlace)}" target="_blank"><b>${esc(l.enlace)}</b></a> <button class="b ghost sm" data-act="lbCopiar" data-u="${esc(l.enlace)}">📋 Copiar</button> <a class="b sm" target="_blank" href="https://wa.me/?text=${encodeURIComponent('🎓 Te invito a probar ProfeTok, el sistema para docentes: asistencia, notas, tareas y un asistente con IA. Pruébalo gratis 15 días: ' + l.enlace)}">🟢 Enviar por WhatsApp</a></p><p class="hint">⚠️ Este enlace cambia si se reinicia ShortForge o la PC.</p>` : l.prueba ? '<p class="hint">⏳ Creando el enlace instantáneo…</p>' : ''}
    <div class="btns">${l.prueba ? '<button class="b ghost sm" data-act="lbPrueba" data-on="0">Apagar enlace instantáneo</button>' : '<button class="b sm" data-act="lbPrueba" data-on="1">⚡ Crear enlace instantáneo</button>'}</div></div>` : ''}
  ${l.log?.length ? `<details style="margin-top:8px"${l.log.some(x => /error|Error|ERR|salió mal|EADDRINUSE|no se/i.test(x)) ? ' open' : ''}><summary class="hint" style="cursor:pointer">🩺 Registro de ProfeTok (para revisar errores)</summary><pre style="white-space:pre-wrap;font-size:.78rem;background:#0f172a;color:#e2e8f0;padding:10px;border-radius:10px;max-height:240px;overflow:auto">${esc(l.log.join('\n'))}</pre></details>` : ''}
  <p class="hint" style="margin-top:8px">🌐 Para verlo en internet: en Cloudflare → Zero Trust → Networks → Tunnels → tu túnel → «Public Hostname» → agrega tu dominio (ej. profetok.com) con servicio <b>http://localhost:3400</b>. Es el mismo túnel de la página viral.</p></div>`;
}
// 🧭 Agentes del Command Center (funcionan de verdad; reusan el orquestador + lib/ai.js)
const PT_AGENTES = {
  director: { nom: 'Director IA', emoji: '🧠', tab: 'Director', ph: 'Ej.: Dame un plan para conseguir 10 colegios este mes…', intro: 'Pídeme un plan para conseguir colegios, una campaña, un guion de video o un análisis.', quick: ['Plan para conseguir 10 colegios este mes', 'Escribe un guion de video de 30s para Facebook', 'Ideas de campaña para directores de colegio'] },
  comercial: { nom: 'Agente Comercial', emoji: '🤝', tab: 'Comercial', ph: 'Ej.: Guion de WhatsApp para un director de colegio privado…', intro: 'Soy tu vendedor. Te armo guiones de WhatsApp, manejo de objeciones, argumentario y planes para conseguir colegios. No invento datos reales de colegios.', quick: ['Guion de primer contacto por WhatsApp para un director', 'Manejo de 5 objeciones típicas de directores', 'Argumentario de venta de ProfeTok (1 página)', 'Plan de captación de colegios en 7 días'] },
  marketing: { nom: 'Agente Marketing', emoji: '📣', tab: 'Marketing', ph: 'Ej.: Guion de un Reel de 20s para enganchar a directores…', intro: 'Hago guiones de videos cortos, copys para Facebook, titulares, ganchos y calendario de publicaciones, con el estilo ProfeTok (Libretín, música y efectos).', quick: ['Guion de un Reel de 20s para directores de colegio', 'Copy para un post de Facebook (con emojis y CTA)', '5 titulares/ganchos para captar colegios', 'Calendario de publicaciones de una semana'] },
  desarrollo: { nom: 'Agente Desarrollador', emoji: '💻', tab: 'Desarrollo', ph: 'Ej.: ¿Cómo agrego un botón para exportar notas a Excel?…', intro: 'Asistente técnico: explico en simple, propongo mejoras, escribo fragmentos de código o specs y te ayudo a diagnosticar. No despliego nada en producción desde aquí.', quick: ['Explícame en simple cómo funciona ProfeTok por dentro', 'Propón 5 mejoras técnicas para ProfeTok', 'Escribe una especificación para una función nueva', 'Ayúdame a diagnosticar un error (te lo pego)'] },
  auditoria: { nom: 'Agente Auditor', emoji: '🛡️', tab: 'Auditoría', ph: 'Ej.: Revisa este texto de campaña y dime riesgos…', intro: 'Reviso calidad, claridad, seguridad y privacidad (Ley 29733) de tus campañas, textos y procesos. Te doy checklist, riesgos y recomendaciones.', quick: ['Checklist de privacidad (Ley 29733) para ProfeTok', 'Revisa un texto de campaña (te lo pego)', 'Riesgos de seguridad a cuidar en el negocio', 'Checklist antes de lanzar una promoción'] },
  educativo: { nom: 'Agente Educativo', emoji: '🎓', tab: 'Educativo', ph: 'Ej.: Sesión de aprendizaje de fracciones para 4° de primaria…', intro: 'Con el espíritu de Libretín: creo sesiones de aprendizaje, actividades, fichas y explicaciones alineadas al CNEB, para primaria y secundaria.', quick: ['Sesión de aprendizaje alineada al CNEB (dime grado y tema)', 'Ficha de actividades para un tema', 'Explica un tema como Libretín, paso a paso', 'Ideas de actividades para el aula'] },
  investigador: { nom: 'Agente Investigador', emoji: '🔎', tab: 'Investigador', ph: 'Ej.: Analiza estos datos que te pego…', intro: 'Resumo, comparo y analizo lo que me pegues, y estructuro preguntas de investigación. Ojo: aquí no navego la web en vivo; pégame los datos y los analizo.', quick: ['Analiza unos datos que te pego', 'Estructura una investigación sobre un tema', 'Resume y saca conclusiones de un texto', 'Compara dos opciones con pros y contras'] },
  video: { nom: 'AI Video Studio', emoji: '🎬', tab: 'Video Studio', ph: 'Ej.: Guion de un video educativo de fracciones de 60s…', intro: 'Diseño el video completo: guion por escenas, texto en pantalla, voz y música con el estilo ProfeTok. Aquí entrego el guion listo; el render del MP4 se hace aparte con el pipeline.', quick: ['Guion por escenas de un video educativo (dime el tema)', 'Guion de un video de marketing de 30s (9:16)', 'Guion con Libretín explicando un tema', 'Plan de voz, música y efectos para un video'] }
};
function ptMsgsHtml() {
  const a = PT_AGENTES[ptAgente] || PT_AGENTES.director;
  if (!ptMsgs.length) return `<div class="ptempty">${a.emoji} <b>${esc(a.nom)}.</b> ${esc(a.intro)} <span class="hint">El chat ya funciona con tu IA.</span></div>`;
  return ptMsgs.map((m, i) => `<div class="ptmsg ${m.role}${ptBusy && i === ptMsgs.length - 1 && m.role === 'assistant' ? ' live' : ''}">${m.role === 'assistant' ? (md(m.content) || '…') : esc(m.content)}</div>`).join('');
}
const PT_EQUIPO = [['🧠 Director IA', 'ok'], ['🤝 Agente Comercial', 'ok'], ['📣 Agente Marketing', 'ok'], ['💻 Agente Desarrollador', 'ok'], ['🛡️ Agente Auditor', 'ok'], ['🎓 Agente Educativo', 'ok'], ['🔎 Agente Investigador', 'ok'], ['🎬 AI Video Studio', 'ok']];
const PT_DEPTOS = [['🤝', 'Comercial', '#f6c343', 'comercial'], ['📣', 'Marketing', '#b39ddb', 'marketing'], ['💻', 'Desarrollo', '#4dd0a7', 'desarrollo'], ['🛡️', 'Auditoría', '#ffb074', 'auditoria'], ['🎓', 'Educativo', '#7fd1f0', 'educativo'], ['🔎', 'Investigador', '#f48fb1', 'investigador'], ['🎬', 'AI Video Studio', '#90caf9', 'video']];
VIEWS.profetok = () => `<style>
  .ptcc{--bg:#0f1b34;--pan:#17254a;--pan2:#1d2e58;--bd:#2b3f73;--tx:#eaf1ff;--mut:#9fb2d8;--brand:#ffd54a;color:var(--tx)}
  .ptcc h1,.ptcc h2,.ptcc h3{color:var(--tx)}
  .ptwrap{background:var(--bg);border-radius:18px;padding:18px;border:1px solid var(--bd)}
  .ptbanner{background:#4a3a0e;border:1px solid #8a6d13;color:#ffe9a8;border-radius:12px;padding:9px 14px;font-size:.86rem;margin-bottom:14px}
  .pthead{display:flex;align-items:center;gap:12px;margin-bottom:16px;flex-wrap:wrap}
  .ptlogo{font-size:34px}
  .ptname{font-size:1.5rem;font-weight:800;line-height:1.1}.ptname b{color:var(--brand)}
  .ptname small{display:block;font-size:.8rem;font-weight:500;color:var(--mut)}
  .pttiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px;margin-bottom:8px}
  .pttile{background:var(--pan);border:1px solid var(--bd);border-radius:14px;padding:14px}
  .pttile .n{font-size:1.9rem;font-weight:800}.pttile .t{color:var(--mut);font-size:.82rem}
  .ptgrid{display:grid;grid-template-columns:1.4fr 1fr;gap:14px;margin-top:14px}
  @media(max-width:860px){.ptgrid{grid-template-columns:1fr}}
  .ptcard{background:var(--pan);border:1px solid var(--bd);border-radius:16px;padding:16px}
  .ptcard h3{margin:0 0 10px;font-size:1rem}
  .ptchat{display:flex;flex-direction:column;height:420px}
  .ptmsgs{flex:1;overflow:auto;background:var(--bg);border:1px solid var(--bd);border-radius:12px;padding:12px;display:flex;flex-direction:column;gap:10px}
  .ptempty{color:var(--mut);font-size:.9rem;line-height:1.5}
  .ptmsg{max-width:88%;padding:9px 13px;border-radius:14px;font-size:.92rem;line-height:1.5;white-space:pre-wrap}
  .ptmsg.user{align-self:flex-end;background:var(--brand);color:#1a1300;font-weight:500}
  .ptmsg.assistant{align-self:flex-start;background:var(--pan2);border:1px solid var(--bd)}
  .ptmsg.assistant p{margin:.3em 0}.ptmsg.assistant ol,.ptmsg.assistant ul{margin:.3em 0 .3em 1.1em}
  .ptin{display:flex;gap:8px;margin-top:10px}
  .ptin textarea{flex:1;height:48px;resize:vertical;background:var(--bg);color:var(--tx);border:1px solid var(--bd);border-radius:10px;padding:10px}
  .ptrow{display:flex;flex-direction:column;gap:8px}
  .ptitem{display:flex;align-items:center;justify-content:space-between;background:var(--pan2);border:1px solid var(--bd);border-radius:10px;padding:8px 11px;font-size:.88rem}
  .ptbadge{font-size:.72rem;padding:2px 9px;border-radius:999px;font-weight:700}
  .ptbadge.ok{background:#17502f;color:#7cf0ad}.ptbadge.wip{background:#4a3a0e;color:#ffd98a}
  .ptdeptos{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:10px;margin-top:14px}
  .ptdep{border-radius:14px;padding:14px;color:#0c1326;font-weight:700;position:relative;min-height:74px}
  .ptdep small{display:block;font-weight:600;font-size:.72rem;opacity:.85;margin-top:4px}
  .ptquick{display:flex;flex-wrap:wrap;gap:8px;margin-top:10px}
  .ptquick button{background:var(--pan2);color:var(--tx);border:1px solid var(--bd);border-radius:999px;padding:6px 12px;font-size:.82rem;cursor:pointer}
  .ptags{display:flex;gap:8px;margin-bottom:10px;flex-wrap:wrap}
  .pttag{background:var(--pan2);color:var(--mut);border:1px solid var(--bd);border-radius:999px;padding:5px 13px;font-size:.84rem;font-weight:600;cursor:pointer}
  .pttag.on{background:var(--brand);color:#1a1300;border-color:var(--brand)}
  .ptdep.on{cursor:pointer;box-shadow:0 0 0 2px #ffffff55 inset}
</style>
<div class="ptcc"><div class="ptwrap">
  <div class="ptbanner">✅ <b>Los 8 agentes ya funcionan</b> (usan tu IA gratis): Director, Comercial, Marketing, Desarrollo, Auditoría, Educativo, Investigador y AI Video Studio. Elígelos en las pestañas del chat o tocando su tarjeta. El <b>AI Video Studio</b> entrega el guion listo; el render del MP4 se hace aparte con el pipeline. Las cifras del tablero son <b>de ejemplo</b>.</div>
  <div class="pthead"><span class="ptlogo">🦉</span><div class="ptname"><span>ProfeTok <b>AI Command Center</b></span><small>Transformando la educación, creando oportunidades</small></div></div>
  <div class="pttiles">
    <div class="pttile"><div class="n">—</div><div class="t">🏫 Colegios en foco</div></div>
    <div class="pttile"><div class="n">—</div><div class="t">📣 Campañas creadas</div></div>
    <div class="pttile"><div class="n">—</div><div class="t">✅ Tareas completadas</div></div>
    <div class="pttile"><div class="n">—</div><div class="t">⭐ Proyectos activos</div></div>
  </div>
  <div class="ptgrid">
    ${(() => { const a = PT_AGENTES[ptAgente] || PT_AGENTES.director; return `<div class="ptcard"><h3>💬 ${a.emoji} ${esc(a.nom)} <span class="ptbadge ok">funciona</span></h3>
      <div class="ptags">${Object.keys(PT_AGENTES).map(k => `<button class="pttag ${ptAgente === k ? 'on' : ''}" data-act="ptAgente" data-a="${k}">${PT_AGENTES[k].emoji} ${esc(PT_AGENTES[k].tab)}</button>`).join('')}</div>
      <div class="ptchat"><div class="ptmsgs" id="ptMsgs">${ptMsgsHtml()}</div>
        <div class="ptin"><textarea id="ptIn" placeholder="${esc(a.ph)}" ${ptBusy ? 'disabled' : ''}></textarea><button class="b" data-act="ptSend" ${ptBusy ? 'disabled' : ''}>Enviar</button></div>
        <div class="ptquick">${a.quick.map(x => `<button data-act="ptQuick" data-q="${esc(x)}">${esc(x)}</button>`).join('')}</div>
      </div></div>`; })()}
    <div class="ptcard"><h3>👥 Estado del equipo</h3><div class="ptrow">${PT_EQUIPO.map(([n, s]) => `<div class="ptitem"><span>${n}</span><span class="ptbadge ${s}">${s === 'ok' ? 'Listo' : 'En construcción'}</span></div>`).join('')}</div></div>
  </div>
  <div class="ptcard" style="margin-top:14px"><h3>🗂️ Departamentos de agentes <span class="hint" style="color:var(--mut)">(se activan por fases)</span></h3>
    <div class="ptdeptos">${PT_DEPTOS.map(([e, t, c, key]) => { const on = !!key; return `<div class="ptdep${on ? ' on' : ''}" style="background:${c}" ${on ? `data-act="ptAgente" data-a="${key}"` : ''}>${e} ${t}<small>${on ? 'Listo · abrir ▸' : 'En construcción'}</small></div>`; }).join('')}</div></div>
</div></div>
<details class="card" style="margin-top:16px"><summary style="cursor:pointer;font-weight:700">⚙️ Configuración de la plataforma ProfeTok (encender, correo de dueño, enlace de prueba)</summary>
  <div style="margin-top:12px">${libretinCard()}
  <div class="card"><h2>📋 Cómo probarlo y venderlo</h2><ol style="line-height:1.7;margin:0;padding-left:20px">
  <li><b>Enciéndelo</b> arriba con tu correo y tu Yape. Entra con «Abrir en este equipo».</li>
  <li><b>Como docente:</b> «Probar gratis» → crea un aula → pega la lista de alumnos → asistencia, notas y 🤖 Mi asistente.</li>
  <li><b>Como papá:</b> en Alumnos toca 👨‍👩‍👧 → copia el enlace → ábrelo en una ventana de incógnito.</li>
  <li><b>Como dueño:</b> entra con tu correo y la contraseña de arriba → apruebas pagos, cambias precios y envías campañas.</li>
  <li><b>Para internet:</b> compra el dominio (profetok.com y profetok.pe) y conéctalo al túnel de Cloudflare → <code>http://localhost:3400</code>.</li>
  <li><b>Correos:</b> crea tu cuenta gratis en Brevo con hola@profetok.com y pega la API key en tu panel de dueño de ProfeTok.</li></ol></div></div></details>`;
VIEWS.viral = () => {
  if (!VS || Date.now() - VSt > 4000) loadViral().catch(() => {});
  const v = VS || {};
  return `<h1>📣 Página viral</h1><p class="sub">Juegos para compartir (horóscopo, test de amor, ruleta…) que llevan gente a tus videos y juntan suscriptores para tus notificaciones.</p>
  ${yupiVideosCard()}
  <div class="card" id="vf-top">${viralTop()}</div>
  ${apoyoCard()}
  <details class="card" ${v.fijo ? '' : 'open'}><summary><b>🔗 Dirección fija (tu dominio) — recomendado</b></summary>
    <ol class="steps" style="margin-top:8px">
      <li>Compra un dominio barato (ej. en Cloudflare, Namecheap o Porkbun, ~10 dólares al año) y agrégalo a tu cuenta de <b>Cloudflare</b> (la misma de las imágenes).</li>
      <li>En <a href="https://one.dash.cloudflare.com/" target="_blank">one.dash.cloudflare.com</a> → <b>Redes → Túneles</b> (Networks → Tunnels) → <b>Crear un túnel</b> → tipo <b>Cloudflared</b> → nombre "pagina-viral".</li>
      <li>En "Instalar y ejecutar un conector" copia el comando de Windows: tiene un texto largo que empieza con <code>eyJ</code>. Pégalo aquí (puedes pegar el comando entero).</li>
      <li>En <b>Nombres de host públicos</b>: subdominio (ej. <code>suerte</code>), tu dominio, Tipo <b>HTTP</b>, URL <b>localhost:3300</b>. Guarda.</li>
      <li>Escribe aquí esa dirección (ej. <code>https://suerte.tudominio.com</code>) y guarda.</li>
      <li>Opcional (para ver la ciudad de cada visitante): en Cloudflare → tu dominio → <b>Reglas → Transformaciones administradas</b> → activa <b>"Add visitor location headers"</b>.</li></ol>
    <div class="row"><label>Token del túnel<input id="vf-tok" type="password" placeholder="${v.fijo ? '✓ guardado (pega otro para cambiarlo)' : 'eyJ...'}"></label>
      <label>Dirección de tu página<input id="vf-url" value="${esc(v.urlFija || '')}" placeholder="https://suerte.tudominio.com"></label>
      <label>Tu correo (lo piden las notificaciones)<input id="vf-mail" value="${esc(v.email || '')}" placeholder="tu@correo.com"></label></div>
    <div class="btns"><button class="b sm" data-act="vfDirSave">Guardar</button>${v.fijo ? '<button class="b ghost sm" data-act="vfTemp">Volver a dirección temporal</button>' : ''}</div></details>
  ${v.on && v.panel && v.estado === 'encendida' ? `<div class="card" style="padding:0;overflow:hidden"><iframe id="vf-frame" src="${esc(v.panel)}" style="width:100%;height:1400px;border:0;display:block" title="Panel de la página viral"></iframe></div>`
    : '<div class="card"><p class="hint">Cuando la página esté encendida, aquí verás el panel: visitantes por país y ciudad, suscriptores, campañas de notificaciones, encuesta del día y más.</p></div>'}
  ${v.on && v.url ? `<details class="card"><summary><b>🔗 Enlaces para compartir</b> <span class="hint">(cada test con su imagen para Facebook y WhatsApp)</span></summary>
    <div class="row" style="margin-top:8px"><label>¿Dónde lo vas a publicar? (para saber qué trae más gente)<input id="vf-src" value="fb" placeholder="fb, whatsapp, tiktok-bio, grupo-x…"></label></div>
    <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:10px;margin-top:8px">${[{ id: '', t: 'Portada (todos los tests)', e: '✨' }, ...(v.tests || [])].map(t => `<div class="card" style="margin:0;padding:8px">
      <img src="${esc(v.local)}/og/${t.id || 'general'}.png" alt="" loading="lazy" style="width:100%;border-radius:8px;display:block">
      <div style="font-size:13px;margin:6px 0"><b>${esc(t.e)} ${esc(t.t)}</b></div>
      <div class="btns" style="margin:0"><button class="b sm" data-act="vfLink" data-g="${t.id}">Copiar enlace</button><a class="b ghost sm" target="_blank" href="https://developers.facebook.com/tools/debug/?q=${encodeURIComponent(v.url + '/' + (t.id ? '?g=' + t.id : ''))}" style="text-decoration:none">Revisar en Facebook</a></div></div>`).join('')}</div>
    <p class="hint" style="margin-top:8px">Si Facebook todavía muestra la vista previa vieja, pulsa "Revisar en Facebook" → <b>"Volver a extraer"</b> (Facebook guarda las vistas previas por un tiempo).</p></details>` : ''}
  <div class="card"><h3>Antes de compartirla</h3><ul class="hint" style="margin:0 0 0 18px"><li>Completa la <b>política de privacidad</b> en el panel de abajo → <b>Ajustes</b> (tu nombre y correo).</li>
    <li>Ley 29733 (Perú): inscribe tu banco de datos en la Autoridad Nacional de Protección de Datos Personales (gratis).</li>
    <li>En Facebook pon el enlace en el primer comentario o en una Historia (con enlace en el texto llega a menos gente). Usa <code>?src=</code> para saber qué publicación trae más gente, ej. <code>/?g=ruleta&src=fb-reel-1</code>.</li></ul></div>`;
};

// ---------- Archivos en el asistente ----------
let chatAdj = [];
const ADJ_ICO = { imagen: '🖼️', video: '🎬', texto: '📄' };
function adjHtml(adj) {
  if (!adj?.length) return '';
  return '<div class="adjs">' + adj.map(a => a.tipo === 'imagen' ? `<img src="/api/chat/adjunto?id=${encodeURIComponent(a.id)}" alt="${esc(a.nombre)}" title="${esc(a.nombre)}">`
    : a.tipo === 'video' ? `<span class="adjc">🎬 ${esc(a.nombre)}</span>${(a.frames || []).slice(0, 3).map(f => `<img src="/api/chat/adjunto?id=${encodeURIComponent(f)}" alt="">`).join('')}`
    : `<span class="adjc">📄 ${esc(a.nombre)}</span>`).join('') + '</div>';
}
function adjPend() { return chatAdj.map((a, i) => `<span class="adjc">${a.subiendo ? '⏳' : ADJ_ICO[a.tipo] || '📎'} ${esc(a.nombre)} <button class="adjx" data-act="adjDel" data-i="${i}" title="Quitar">✕</button></span>`).join(''); }
async function subirAdj(files) {
  for (const f of [...files].slice(0, 8)) {
    if (f.size > 60e6) { toast(f.name + ': muy pesado (máx. 60 MB)'); continue; }
    const a = { nombre: f.name || 'captura.png', subiendo: true }; chatAdj.push(a); $('#adjBox') && ($('#adjBox').innerHTML = adjPend());
    try {
      const r = await fetch('/api/chat/adjunto', { method: 'POST', headers: { 'x-sf': '1', 'x-name': encodeURIComponent(a.nombre) }, body: f });
      const j = await r.json(); if (!r.ok || j.error) throw new Error(j.error || 'Error ' + r.status);
      Object.assign(a, j, { subiendo: false });
    } catch (e) { chatAdj.splice(chatAdj.indexOf(a), 1); toast(e.message); }
    if ($('#adjBox')) $('#adjBox').innerHTML = adjPend();
  }
}
document.addEventListener('paste', e => { if (tab !== 'chat') return; const fs2 = [...(e.clipboardData?.files || [])]; if (fs2.length) { e.preventDefault(); subirAdj(fs2); } });
document.addEventListener('dragover', e => { if (tab === 'chat' && e.target.closest?.('.chat')) e.preventDefault(); });
document.addEventListener('drop', e => { if (tab !== 'chat' || !e.target.closest?.('.chat')) return; e.preventDefault(); if (e.dataTransfer?.files?.length) subirAdj(e.dataTransfer.files); });

VIEWS.chat = () => {
  const c = S.channels.find(x => x.active) || S.channels[0];
  const quick = [
    c && `Dame 10 ideas de temas virales para mi canal ${c.name}`,
    '¿Cuál de mis nichos tiene más potencial para monetizar en Latinoamérica y por qué?',
    'Te pego datos de un canal de competencia (nombre, vistas, temas de sus videos más vistos). Analízalo y dime qué copiar y qué evitar:',
    'Mejora este gancho para que retenga más:',
    'Escribe respuestas cortas y amables para estos comentarios:',
  ].filter(Boolean);
  return `<h1>Asistente IA</h1><p class="sub">Conoce tus canales. Pídele ideas, nichos, análisis de competencia, ganchos o estrategia.</p>
  <div class="chat"><div class="msgs">${chatMsgs.length ? chatMsgs.map((m, i) => m.role === 'assistant' && !m.content ? '' : `<div class="msg ${m.role}${chatBusy && i === chatMsgs.length - 1 && m.role === 'assistant' ? ' live' : ''}">${m.role === 'assistant' ? md(m.content) || '…' : adjHtml(m.adj) + esc(m.content)}</div>`).join('') : '<div class="empty">Escribe tu pregunta o usa un atajo.</div>'}${chatBusy && (chatMsgs.at(-1)?.role === 'user' || !chatMsgs.at(-1)?.content) ? '<div class="msg assistant" id="thinking">Pensando…</div>' : ''}</div>
  <div class="quick">${quick.map(q => `<button class="b ghost sm" data-act="quick" data-q="${esc(q)}">${esc(q.length > 60 ? q.slice(0, 58) + '…' : q)}</button>`).join('')}<button class="b ghost sm" data-act="clearChat">Borrar chat</button></div>
  <div id="adjBox" class="adjbox">${adjPend()}</div>
  <div class="chatin"><label class="b ghost" title="Adjuntar fotos, capturas, videos o archivos de texto" style="display:flex;align-items:center;cursor:pointer;font-size:20px;padding:0 12px">📎<input type="file" id="chatFile" multiple accept="image/*,video/*,.txt,.csv,.tsv,.md,.json,.srt,.vtt,.log,.html,.xml" hidden></label>
    <textarea id="chatIn" placeholder="Escribe aquí… o pega una captura (Ctrl+V), arrastra archivos o usa 📎. Enter para enviar."></textarea><button class="b" data-act="send" ${chatBusy ? 'disabled' : ''}>Enviar</button></div></div>`;
};

let rec = null;
const READ_TEXT = 'Hola, soy la voz de este canal. Cada día te traigo datos curiosos, consejos útiles y historias que vale la pena conocer. Si te gusta lo que ves, quédate hasta el final, porque siempre hay una sorpresa. ¿Listo? Empecemos. Uno, dos, tres: ¡vamos con todo!';
const presetOptions = (cur, withAuto = true, clones = false) => `<option value="" ${!cur ? 'selected' : ''}>Sin efecto (la voz tal cual)</option>${withAuto ? `<option value="auto" ${cur === 'auto' ? 'selected' : ''}>✨ Automático según el video</option>` : ''}` +
  (clones && (S.myVoices || []).length ? `<optgroup label="🎤 Mis voces clonadas">${S.myVoices.map(v => `<option value="clon:${v.id}" ${cur === 'clon:' + v.id ? 'selected' : ''}>${esc(v.name)}</option>`).join('')}</optgroup>` : '') +
  Object.entries((S.voicePresets || []).reduce((a, p) => ((a[p.grupo] = a[p.grupo] || []).push(p), a), {})).map(([g, ps]) => `<optgroup label="${esc(g)}">${ps.map(p => `<option value="${p.id}" ${cur === p.id ? 'selected' : ''}>${esc(p.nombre)}</option>`).join('')}</optgroup>`).join('');
const DEMO = { 'Niños y jóvenes': '¡Mamá, mamá! ¿Sabías que el plátano te da energía para jugar todo el día?', Adultos: 'Hoy te voy a enseñar un truco casero que poca gente conoce. Presta atención.', Mayores: 'Ay, mijito... este remedio me lo enseñó mi abuela hace muchísimos años.', Narradores: 'Nadie sabía lo que estaba a punto de pasar... hasta esa noche.', 'Graciosos (dibujos)': '¡Oye, oye! ¿Me vas a comer? ¡No, no, no! ¡Primero escucha lo que tengo que decirte!', Personajes: '¡Nadie me había dicho que este bosque era tan misterioso! Pero aquí estoy.', Acentos: '¿Sabías que este truco casero te ahorra dinero todos los meses? Te lo cuento.' };
VIEWS.voces = () => {
  const by = {};
  S.voices.filter(v => v.engine !== 'clon').forEach(v => (by[v.group] = by[v.group] || []).push(v));
  return `<h1>Voces</h1><p class="sub">Todas con licencia para usar en canales monetizados. Elige la voz de cada canal en Canales → Editar.</p>
  <div class="card"><h2 style="margin-top:0">🎭 Tipos de voz</h2><p class="hint">Voces nuevas creadas a partir de las voces con licencia: niños, jóvenes, adultos, abuelos, narradores y voces graciosas de dibujos. No imitan a nadie: son originales de tu canal. Úsalas en Canales → Editar (narrador y cada personaje), o elige "Automático según el video" y la IA escoge la voz según el tono (comedia, misterio, consejos...).</p>
  ${Object.entries((S.voicePresets || []).reduce((a, p) => ((a[p.grupo] = a[p.grupo] || []).push(p), a), {})).map(([g, ps]) => `<h3>${esc(g)}</h3><div class="quick">${ps.map(p => `<button class="b ghost sm" data-act="playPreset" data-p="${p.id}" data-t="${esc(DEMO[g] || '')}">▶ ${esc(p.nombre)}</button>`).join('')}</div>`).join('')}</div>
  <div class="card"><h3>🎤 Mis voces (clonadas con permiso)</h3>
  <p class="hint">Clona <b>tu voz</b> o la de alguien que te dé <b>permiso por escrito</b>. Así tienes voces únicas que nadie más usa. Clonar voces de famosos, actores de doblaje, creadores o personajes sin permiso no está permitido: daña a esas personas y te pueden tumbar el canal.</p>
  ${S.myVoices.length ? S.myVoices.map(v => `<div class="item"><div><b>${esc(v.name)}</b> <span class="hint">· voz de ${esc(v.owner)} · ${v.seconds || '?'} s de muestra · permiso confirmado el ${esc((v.consentAt || '').slice(0, 10))}${v.origen?.video ? ' · sacada del video «' + esc(v.origen.video) + '»' : ''}</span></div><div class="btns" style="margin:0">${S.tools?.chatterbox ? `<button class="b ghost sm" data-act="playVoice" data-v="clon:${v.id}" data-slow="1">▶ Probar</button>` : ''}<audio controls src="/files/voces/${v.id}.wav" style="height:32px"></audio><button class="b ghost sm" data-act="renVoice" data-id="${v.id}" data-n="${esc(v.name)}">Renombrar</button><button class="b ghost sm" data-act="delVoice" data-id="${v.id}">Eliminar</button></div></div>`).join('') : '<p class="hint">Todavía no tienes voces propias.</p>'}
  ${S.tools?.chatterbox ? '' : '<p class="hint" style="color:var(--warn)">Para usar las voces clonadas en los videos instala Chatterbox con <b>instalar_ia_local.bat</b>. Mientras tanto puedes ir grabándolas.</p>'}
  <h2>Agregar una voz</h2>
  <div class="row"><label>Nombre de la voz<input id="v-name" placeholder="Ej: Josefino narrador"></label><label>¿De quién es la voz?<input id="v-owner" placeholder="Ej: José (yo)"></label><label>Género<select id="v-gender"><option value="M">Hombre</option><option value="F">Mujer</option></select></label></div>
  <p class="hint">Graba entre <b>15 y 30 segundos</b> en un lugar silencioso, leyendo este texto con la energía que quieres en los videos:</p>
  <div class="copy" style="padding-right:10px">${READ_TEXT}</div>
  <div class="btns"><button class="b" id="v-rec" data-act="recStart">● Grabar</button><button class="b red" id="v-stop" data-act="recStop" hidden>■ Detener</button><span id="v-state" class="hint" style="align-self:center"></span></div>
  <audio id="v-play" controls hidden style="margin-top:8px"></audio>
  <label>…o sube un audio <small>(wav, mp3 o m4a, una sola persona hablando, sin música)</small><input type="file" id="v-file" accept="audio/*"></label>
  <label style="font-weight:600"><input type="checkbox" id="v-consent">Confirmo que esta es mi voz, o que la persona me dio permiso por escrito para clonarla y usarla en mis canales.</label>
  <div class="btns"><button class="b big" data-act="saveVoice">Guardar voz</button></div></div>
  ${Object.entries(by).map(([g, vs]) => `<div class="card"><h3>${esc(g)}</h3><div class="quick">${vs.map(v => `<button class="b ghost sm" data-act="playVoice" data-v="${v.id}">▶ ${esc(v.name)} (${v.gender === 'F' ? 'mujer' : 'hombre'})</button>`).join('')}</div>${g.startsWith('Kokoro') && !S.tools?.kokoro ? '<p class="hint">Necesita instalar_ia_local.bat</p>' : ''}</div>`).join('')}`;
};

VIEWS.reeditar = () => {
  const chs = [...S.channels].sort((a, b) => b.active - a.active);
  if (!chs.length) return `<h1>Reeditar mis videos</h1><div class="card empty">Primero crea un canal.</div>`;
  const sel = store.get('reCh') || chs[0].id, c = S.channels.find(x => x.id === sel) || chs[0];
  const jobs = S.jobs.filter(j => j.kind === 'reedit').slice(-12).reverse();
  return `<h1>Reeditar mis videos</h1><p class="sub">Sube videos tuyos (hechos con cualquier IA o grabados por ti). El sistema los deja listos para cada plataforma con calidad pro, y se reparten 1 por día en el calendario.</p>
  ${(() => { const el = S.jobs.filter(j => j.status === 'elegir' && j.pre && j.kind === 'reedit'); return el.length ? `<div class="card"><h3>🎭 Videos esperando que elijas las voces (${el.length})</h3>${el.map(j => `<p style="margin:10px 0 0"><b>${esc(nice(j.title || 'Video'))}</b></p>` + eligeBox(j)).join('')}</div>` : ''; })()}
  ${(() => { const pend = S.jobs.filter(j => j.kind === 'reedit' && j.vozPregunta === 'pendiente'); return pend.length ? `<div class="card"><h3>🎤 Voces encontradas en tus videos (${pend.length})</h3><p class="hint">Tú decides cuáles clonar. Las que se parecen a una que ya tienes vienen desmarcadas.</p>${pend.map(vozPropuesta).join('')}</div>` : ''; })()}
  <div class="card"><div class="row"><label>Canal<select id="re-ch" data-act-change="reCh">${chs.map(x => `<option value="${x.id}" ${x.id === c.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label>
  <label>Qué hacer con el audio<select id="re-mode"><option value="mejorar" ${(c.reeditMode || 'mejorar') === 'mejorar' ? 'selected' : ''}>Conservar mi audio y mejorar el video</option><option value="doblaje" ${c.reeditMode === 'doblaje' ? 'selected' : ''}>🎭 Dar voz a los personajes (doblaje; si ya tiene voces, las cambia)</option><option value="nueva_voz" ${c.reeditMode === 'nueva_voz' ? 'selected' : ''}>Guion nuevo con voz nueva (sobre mis imágenes)</option></select></label></div>
  <label style="display:flex;gap:8px;align-items:flex-start;font-weight:400;margin:8px 0"><input type="checkbox" id="re-unir" style="width:auto;margin-top:4px"><span><b>🎞️ Unir todos los clips en UN solo video</b> <small class="hint">(para clips cortos hechos con una IA de video, de 5–10 s cada uno: se unen en orden por nombre, 1, 2, 3…, con transiciones suaves; luego se les pone voz, subtítulos, efectos y el cierre de tu canal. Si tus clips no tienen sonido, se usa solo "Guion nuevo con voz nueva". Máx 12 clips.)</small></span></label>
  <div id="drop" class="drop">Arrastra aquí tus videos (puedes soltar varios a la vez)<br><small>o</small><br><input type="file" id="re-files" accept="video/*" multiple></div>
  <div id="re-prog" class="hint"></div>
  <ul class="check" style="list-style:none;padding:0;margin-top:14px;font-size:14px">
   <li>✓ Vertical 9:16 (si es horizontal, fondo difuminado)</li><li>✓ Subtítulos karaoke, gancho grande y CTAs en el momento justo</li>
   <li>✓ Director de efectos: punch zoom, sacudida, destellos, glitch y sonidos sincronizados a las palabras</li>
   <li>✓ Logo, barra de progreso, cierre con Suscríbete/Síguenos, portada y SEO</li><li>✓ Videos de más de 75 s: la IA elige los mejores tramos y los corta en Shorts</li></ul>
  <details class="seo"><summary>📁 Sin subir nada: carpeta de entrada</summary><p class="hint">Copia tus videos a <code>${esc(S.inbox)}\\${esc(c.name)}</code> y el sistema los toma solo cada 30 segundos (puedes copiar 30 videos de una vez).</p></details></div>
  <h2>Últimos videos reeditados</h2>${jobs.length ? jobs.map(j => `<div class="item"><div><b>${esc(chName(j.channelId))}</b> · ${esc(nice(j.title || j.topic || 'video'))}${j.segment ? ` <span class="hint">(${Math.round(j.segment.inicio)}–${Math.round(j.segment.fin)} s)</span>` : ''}<div class="times">publicar el ${esc(j.publishDate)}</div></div><div>${status(j.status)}</div></div>`).join('') : '<p class="hint">Todavía no hay videos reeditados.</p>'}`;
};

const KEYINFO = [
  ['GEMINI_API_KEY', 'Google Gemini', 'IA principal (gratis, recomendado)', 'https://aistudio.google.com/apikey'],
  ['PEXELS_API_KEY', 'Pexels', 'Fotos de fondo (gratis, recomendado)', 'https://www.pexels.com/api/'],
  ['PIXABAY_API_KEY', 'Pixabay', 'Más fotos (gratis, opcional)', 'https://pixabay.com/api/docs/'],
  ['GROQ_API_KEY', 'Groq', 'IA de respaldo (gratis)', 'https://console.groq.com/keys'],
  ['NVIDIA_API_KEY', 'NVIDIA', 'IA de respaldo (gratis)', 'https://build.nvidia.com/'],
  ['ANTHROPIC_API_KEY', 'Claude', 'IA de pago (opcional, la mejor en español)', 'https://console.anthropic.com/'],
  ['ELEVENLABS_API_KEY', 'ElevenLabs', 'Voz premium para videos virales (de pago: gasta tu saldo). Sin clave no aparece.', 'https://elevenlabs.io/app/settings/api-keys'],
  ['CF_ACCOUNT_ID', 'Cloudflare: Account ID', 'Imágenes con IA (gratis, 1 cuenta). Está en dash.cloudflare.com → Workers AI', 'https://dash.cloudflare.com/'],
  ['CF_API_TOKEN', 'Cloudflare: API Token', 'Crea un token con permiso "Workers AI"', 'https://dash.cloudflare.com/profile/api-tokens'],
  ['YOUTUBE_API_KEY', 'YouTube Data API', 'El Cerebro: analiza a la competencia de tu nicho', 'https://console.cloud.google.com/'],
  ['CEREBRAS_API_KEY', 'Cerebras (reserva)', 'Textos muy rápidos, gratis. cloud.cerebras.ai → API Keys', 'https://cloud.cerebras.ai/'],
  ['GITHUB_TOKEN', 'GitHub Models (reserva)', 'Gratis con tu cuenta de GitHub; puede mirar imágenes. Crea un token "fine-grained" con el permiso Models: read', 'https://github.com/settings/personal-access-tokens/new'],
  ['MISTRAL_API_KEY', 'Mistral (reserva)', 'Plan gratis "Experiment"; buen español y mira imágenes. console.mistral.ai → API Keys', 'https://console.mistral.ai/api-keys'],
  ['OPENROUTER_API_KEY', 'OpenRouter (reserva)', 'Usa solo modelos gratis (:free). openrouter.ai → Keys', 'https://openrouter.ai/settings/keys'],
  ['TELEGRAM_BOT_TOKEN', 'Telegram: token del bot', 'Avisos al celular gratis. En Telegram habla con @BotFather → /newbot → copia el token', 'https://t.me/BotFather'],
  ['MESHY_API_KEY', 'Meshy (modelos 3D)', 'Agente del Juego: convierte tus imágenes en personajes 3D profesionales. Necesita el plan Pro con API. meshy.ai → Settings → API', 'https://www.meshy.ai/settings/api'],
  ['HF_TOKEN', 'Hugging Face (videos gratis)', 'Centro de IA: tu cupo diario de GPU gratis para LTX-Video, Wan 2.2, HunyuanVideo, CogVideoX y FramePack. huggingface.co → Settings → Access Tokens → Create new token (tipo Read)', 'https://huggingface.co/settings/tokens'],
  ['OMNIROUTE_API_KEY', 'OmniRoute (opcional)', 'Solo si en su panel activas «Require API key». Está en su panel → Endpoints', 'http://localhost:20128/dashboard'],
  ['FREESOUND_API_KEY', 'Freesound', 'Biblioteca gratis de efectos y música CC0', 'https://freesound.org/apiv2/apply'],
  ['GOOGLE_CLIENT_ID', 'Google OAuth: Client ID', 'Para publicar en YouTube (ver guía abajo)', 'https://console.cloud.google.com/apis/credentials'],
  ['GOOGLE_CLIENT_SECRET', 'Google OAuth: Client Secret', 'Para publicar en YouTube', 'https://console.cloud.google.com/apis/credentials'],
  ['FB_APP_ID', 'Facebook: App ID', 'Para publicar en tus páginas (ver guía abajo)', 'https://developers.facebook.com/apps/'],
  ['FB_APP_SECRET', 'Facebook: App Secret', 'Para publicar en tus páginas', 'https://developers.facebook.com/apps/'],
  ['FB_CONFIG_ID', 'Facebook: Identificador de configuración', 'Solo si Facebook lo pide (Inicio de sesión para empresas → Configuraciones)', 'https://developers.facebook.com/apps/'],
];
// 🔀 OmniRoute (relevo local de IA gratis): estado que se pide aparte
let OM = null, OMt = 0, OMcarga = false, OMprueba = null;
async function loadOM() { if (OMcarga) return; OMcarga = true; try { OM = await api('/api/omniroute'); } catch (e) { OM = { error: e.message }; } OMt = Date.now(); OMcarga = false;
  if (tab === 'ajustes' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) render();
  if (OM && (OM.instalando || OM.arrancando)) setTimeout(loadOM, 5000); }
function omniCard() {
  if (!OM || Date.now() - OMt > 30000) setTimeout(loadOM, 0);
  if (!OM) return `<div class="card"><h3>🔀 OmniRoute</h3><p class="hint">Cargando…</p></div>`;
  if (OM.error) return `<div class="card"><h3>🔀 OmniRoute</h3><p class="hint">${esc(OM.error)}</p></div>`;
  const est = OM.instalando ? '⏳ Instalando…' : OM.arrancando ? '⏳ Encendiendo…' : OM.corriendo ? '🟢 Encendido' : OM.instalado ? (OM.activo ? '🟠 Instalado, encendiéndose…' : '⚪ Instalado, apagado') : '⚪ No instalado';
  return `<div class="card" style="border:2px solid #f97316"><h3>🔀 OmniRoute: que nunca se acabe la IA</h3>
  <p class="hint">Relevo gratis y de código abierto: cuando Gemini, Groq, NVIDIA y los demás agotan su cupo del día, ShortForge sigue trabajando con <b>cientos de modelos gratis</b> detrás de una sola dirección. Además comprime los pedidos para gastar menos. ShortForge lo instala, lo enciende y lo vigila solo (si se cae, lo vuelve a encender). Por seguridad escucha <b>solo en esta PC</b>.</p>
  <p><b>Estado:</b> ${est}${OM.version ? ` · v${esc(OM.version)}` : ''} · Node ${esc(OM.node)} ${OM.nodeOk ? '✅' : '❌'}</p>
  ${OM.nodeOk ? '' : `<p style="color:#b91c1c"><b>Falta Node.js 24 LTS.</b> Descárgalo de <a href="https://nodejs.org/en/download" target="_blank" rel="noopener">nodejs.org</a> (instalador .msi para Windows), instálalo y reinicia ShortForge.</p>`}
  ${OM.msg ? `<p class="hint">📋 ${esc(OM.msg)}</p>` : ''}
  <div class="btns">${!OM.instalado ? `<button class="b" data-act="omni" data-a="instalar" ${OM.instalando || !OM.nodeOk ? 'disabled' : ''}>⬇ Instalar OmniRoute</button>` : OM.activo ? `<button class="b ghost" data-act="omni" data-a="apagar">⏸ Apagar</button>` : `<button class="b" data-act="omni" data-a="encender">▶ Encender</button>`}
  ${OM.instalado ? `<button class="b ghost" data-act="omni" data-a="instalar" ${OM.instalando ? 'disabled' : ''}>🔄 Actualizar OmniRoute</button>` : ''}
  ${OM.corriendo ? `<a class="b ghost" href="${esc(OM.panel)}" target="_blank" rel="noopener">⚙️ Abrir su panel</a><button class="b ghost" data-act="omni" data-a="claves" ${OM.sincronizando ? 'disabled' : ''}>🔗 Conectar mis claves</button><button class="b ghost" data-act="testEng" data-p="omniroute" data-out="test-omni-card">🧪 Probar</button>` : ''}</div>
  ${OM.corriendo ? `<p class="hint">🔗 Claves tuyas conectadas en OmniRoute: <b>${OM.claves.length ? esc(OM.claves.join(', ')) : 'ninguna todavía'}</b>. ShortForge las conecta solo (y vuelve a hacerlo si cambias o agregas una clave en «Claves»).</p>` : ''}
  <div class="hint" id="test-omni-card" style="color:${OMprueba?.ok ? 'var(--brand)' : 'var(--bad)'}">${OMprueba ? esc(OMprueba.txt) : ''}</div>
  <details style="margin-top:8px"><summary class="hint" style="cursor:pointer">📖 Cómo sacarle el máximo provecho</summary><ol class="hint" style="margin:6px 0 0 18px">
  <li><b>Tus claves gratis se conectan solas</b> (Gemini, Groq, NVIDIA, OpenRouter, Cerebras, Mistral; GitHub Models no existe en OmniRoute, pero ShortForge lo sigue usando directo): no tienes que copiarlas. Para sumar más relevos, crea claves gratis de Cerebras y Mistral y pégalas en «Claves» de ShortForge.</li>
  <li>La primera vez que abras su panel te pedirá crear una contraseña: anótala solo en tu Excel.</li>
  <li>En «Motores de IA» (arriba) aparece como un motor más. Por defecto va <b>antes</b> de Cloudflare y de Claude: entra cuando los demás se agotan. Si quieres que trabaje primero, súbelo con ↑.</li>
  <li>Compresión: deja el perfil por defecto. Si notas textos peores, baja a <b>Lite</b> en su panel.</li>
  <li>No conectes cuentas de pago ni uses proveedores que su panel marque como «no recomendados».</li></ol></details></div>`;
}
VIEWS.ajustes = () => {
  const s = S.settings, eng = s.engines;
  const usage = S.usage[today()] || {};
  return `<h1>Ajustes</h1><p class="sub">Todo gratis. Las claves se guardan solo en tu PC (archivo .env).</p>
  <div class="card"><h3>Claves</h3><p class="hint">Para empezar solo necesitas <b>Gemini</b> y <b>Pexels</b>. Deja vacío lo que no quieras cambiar.</p>
  ${KEYINFO.map(([k, n, d, url]) => k === 'GEMINI_API_KEY'
    ? `<label>${n} <small>— ${d} · <a href="${url}" target="_blank" rel="noopener">sacar clave</a></small>
       <textarea autocomplete="off" data-key="${k}" data-multi="1" rows="5" style="width:100%;font-family:monospace;font-size:.82rem;resize:vertical" placeholder="${S.keys[k] ? '✓ clave(s) guardada(s) — pega de nuevo para cambiarlas' : 'Pega aquí tus claves de Gemini, UNA POR LÍNEA (empiezan con AIzaSy...):\nAIzaSy...primera\nAIzaSy...segunda\nAIzaSy...tercera'}"></textarea>
       <small class="hint">🔑 <b>Rotación automática:</b> pega TODAS tus claves de Gemini, una por línea (cada proyecto gratis = un cupo extra). Cuando una llega a su límite del día, el sistema salta solo a la siguiente. Con varias claves casi nunca te quedas sin IA.</small></label>`
    : `<label>${n} <small>— ${d} · <a href="${url}" target="_blank" rel="noopener">sacar clave</a></small><input type="password" autocomplete="off" data-key="${k}" placeholder="${S.keys[k] ? '✓ guardada (pega otra para cambiarla)' : 'pega tu clave aquí'}"></label>`).join('')}
  <div class="btns"><button class="b" data-act="saveKeys">Guardar claves</button></div></div>

  <div class="card"><h3>Motores de IA</h3><p class="hint">Se usan en este orden y van rotando solos: si uno falla o se agota su cupo gratis del día, pasa al siguiente. Para mirar imágenes se usa Gemini primero y luego los que pueden ver (pulsa Probar para saberlo). Cloudflare AI usa la misma clave que tus imágenes. El modelo se elige solo (el más nuevo); puedes fijarlo a mano.</p>
  ${eng.map((p, i) => { const P = S.providers[p]; return `<div class="item" style="align-items:center"><div><b>${i + 1}. ${esc(P.label)}</b> ${S.keys[P.key] ? '<span class="chip st-aprobado">con clave</span>' : '<span class="chip">sin clave</span>'} <span class="hint">· usado hoy: ${usage[p] || 0}</span>
    <div class="hint" id="test-${p}"></div><div class="row" style="margin-top:6px"><select data-model="${p}"><option value="">Automático${s.models[p] ? '' : ' (recomendado)'}</option>${s.models[p] ? `<option selected>${esc(s.models[p])}</option>` : ''}</select></div></div>
    <div class="btns" style="margin:0"><button class="b ghost sm" data-act="mv" data-i="${i}" data-d="-1">↑</button><button class="b ghost sm" data-act="mv" data-i="${i}" data-d="1">↓</button><button class="b ghost sm" data-act="testEng" data-p="${p}">Probar</button><button class="b ghost sm" data-act="loadModels" data-p="${p}">Ver modelos</button></div></div>`; }).join('')}
  <div class="btns"><button class="b" data-act="saveModels">Guardar modelos</button></div></div>
  ${omniCard()}

  <div class="card"><h3>Producción</h3>
  <label><input type="checkbox" id="set-agenda" ${s.agenda !== false ? 'checked' : ''}><b>📅 Producir según los horarios</b>: el sistema siempre deja listos los videos de hoy y mañana para cada hora de publicación de tus canales (YouTube, Facebook y TikTok).</label>
  <label><input type="checkbox" id="set-autovol" ${s.autoVolume !== false ? 'checked' : ''}>Calcular solo los videos por día (suma de las "publicaciones por día" de tus canales activos: ${S.channels.filter(c => c.active).reduce((t, c) => t + Math.max(1, Math.min(3, +c.perDay || 1)), 0)})</label>
  <div class="row"><label>Videos por día <small>(si no se calcula solo)</small><input type="number" id="set-vpd" min="0" max="30" value="${s.videosPerDay}"></label>
  <label>Hora de la producción nocturna<input type="time" id="set-time" value="${esc(s.nightly.time)}"></label></div>
  <label><input type="checkbox" id="set-night" ${s.nightly.enabled ? 'checked' : ''}>Producir automáticamente cada noche</label>
  <label><input type="checkbox" id="set-fc" ${s.factCheck ? 'checked' : ''}>Verificar datos antes de armar cada video (recomendado)</label>
  <label><input type="checkbox" id="set-kar" ${s.karaoke ? 'checked' : ''}>Subtítulos karaoke (palabra resaltada; necesita Whisper instalado)</label>
  <label>Precisión de Whisper<select id="set-wm">${[['tiny', 'Rápida (menos precisa)'], ['base', 'Normal (recomendada para tu PC)'], ['small', 'Alta (más lenta)']].map(([k, l]) => `<option value="${k}" ${s.whisperModel === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
  <label><input type="checkbox" id="set-cont" ${s.continuous ? 'checked' : ''}>Producir todo el día (mantiene la cola llena para los próximos días)</label>
  <div class="row"><label>Días por adelantado<input type="number" id="set-buf" min="0" max="7" value="${s.bufferDays ?? 1}"></label><label>Máx. subidas a YouTube por día <small>(cuota gratis ≈ 6)</small><input type="number" id="set-ytmax" min="1" max="50" value="${s.ytDailyMax || 6}"></label></div>
  <div class="row"><label><input type="checkbox" id="set-reserve" ${s.reserveGemini !== false ? 'checked' : ''}>💎 Cuidar la cuota de Gemini: guiones y textos con Groq/NVIDIA primero; Gemini se guarda para mirar imágenes y videos (recomendado)</label></div>
  <div class="row"><label><input type="checkbox" id="set-natural" ${s.naturalVoice !== false ? 'checked' : ''}>🎙️ Voz natural: ecualización cálida, compresión y ambiente suave en todas las voces (menos sonido a robot)</label></div>
  <div class="row"><label><input type="checkbox" id="set-cloneslow" ${s.cloneSlow ? 'checked' : ''}>🎤 Usar voces clonadas aunque mi PC sea lenta ${s.cloneSpeed ? `<span class="hint">(tu PC tarda ~${s.cloneSpeed} s por frase${s.cloneSpeed > 45 ? ': ahora se usan voces normales parecidas para que los videos salgan en minutos' : ''})</span>` : ''}</label></div>
  <div class="row"><label><input type="checkbox" id="set-seopro" ${s.seoPro !== false ? 'checked' : ''}>🔎 SEO con búsquedas reales: título, etiquetas y hashtags según lo que la gente escribe en YouTube y lo que usan los Shorts más vistos (recomendado)</label></div>
  <div class="row"><button class="b ghost sm" data-act="seoTodos">🔎 Mejorar el SEO de todos mis videos</button><span class="hint" style="align-self:center">${S.seoMasivo?.on ? `Trabajando: ${S.seoMasivo.hechos}/${S.seoMasivo.total}…` : S.seoMasivo?.fin ? `Listo: ${S.seoMasivo.hechos} videos (${S.seoMasivo.errores} con error)` : 'Los que ya están en YouTube se actualizan allí (título, descripción y etiquetas).'}</span></div>
  <div class="row"><label><input type="checkbox" id="set-guionpro" ${s.guionPro !== false ? 'checked' : ''}>⭐ <b>Guion pro</b>: lo escribe siempre el mejor motor (Gemini), lo revisa un crítico de OTRO motor y lo pule hasta 9/10 (recomendado)</label></div>
  <div class="row"><label><input type="checkbox" id="set-subsanim" ${s.subsAnimados !== false ? 'checked' : ''}>💬 <b>Subtítulos palabra por palabra</b> con la palabra que se dice resaltada (estilo CapCut), aunque no tengas Whisper (recomendado)</label></div>
  <div class="row"><label>🎥 <b>Movimiento en los videos</b><select id="set-motion">${[['max', '🎬 Máximo: clips de video reales en cada escena (recomendado)'], ['mixto', '🎞️ Mixto: video real en las escenas de stock; las 3 primeras con imagen IA'], ['off', '🖼️ Solo imágenes con movimiento de cámara (como antes)']].map(([k, l]) => `<option value="${k}" ${(s.motion || 'max') === k ? 'selected' : ''}>${l}</option>`).join('')}</select><small class="hint">Clips gratis de Pexels y Pixabay (usa tus mismas claves). Si una escena no tiene un clip que encaje, usa imagen. Los canales con personajes animados siguen con sus escenas dibujadas.</small></label></div>
  <div class="row"><label><input type="checkbox" id="set-waitimg" ${s.waitAiImages !== false ? 'checked' : ''}>🖼️ Si se acaba el cupo de imágenes con IA, esperar al día siguiente en vez de usar fotos de stock que no coinciden con el guion (recomendado)</label></div>
  <div class="row"><label><input type="checkbox" id="set-critic" ${s.critic !== false ? 'checked' : ''}>✍️ Crítico: mejora el guion si saca menos de 8/10</label>
  <label><input type="checkbox" id="set-cimg" ${s.checkImages !== false ? 'checked' : ''}>🎯 Coherencia: director visual + revisar cada imagen y rehacer las que no coinciden (gasta algo más de cupo de imágenes)</label></div>
  <div class="row"><label><input type="checkbox" id="set-rev" ${s.review !== false ? 'checked' : ''}>🔍 Analista: revisar cada video terminado, ponerle nota y aprender (necesita Gemini)</label>
  <label>Nota mínima para aprobar solo<input type="number" id="set-minnota" min="1" max="10" value="${s.minNota || 6}"></label></div>
  <p class="hint">Plan para subir poco a poco: semanas 1–2: <b>3</b> · semanas 3–4: <b>5–7</b> · desde la semana 5: <b>10</b> (1 por canal).</p>
  <div class="btns"><button class="b" data-act="saveSettings">Guardar</button></div></div>

  <div class="card"><h3>💾 Tus datos</h3>
  <p class="hint">Tus claves, canales, logos, personajes, voces y videos se guardan en <code>${esc(S.userdata)}</code>, fuera de la carpeta del programa. Al actualizar ShortForge <b>no se pierden</b>.</p>
  <div class="btns"><button class="b" data-act="backup">Hacer respaldo ahora</button></div>
  <p class="hint">Además se hace un respaldo automático cada día (se guardan los últimos 7).</p></div>
  <div class="card"><h3>🔄 Actualizaciones</h3>
  <p>Tienes la versión <b>${esc(S.act?.version || '?')}</b>.${S.act?.nueva ? ` <b style="color:var(--brand)">¡Hay una mejora nueva: v${esc(S.act.nueva)}!</b>` : S.act?.ultima ? ' Estás al día ✓' : ''}</p>
  ${S.act?.nueva && S.act.notas ? `<pre class="hint" style="white-space:pre-wrap;background:var(--soft,#f5f5f4);padding:10px;border-radius:8px">${esc(S.act.notas)}</pre>` : ''}
  ${S.act?.error ? `<p class="hint">${esc(S.act.error)}</p>` : ''}
  <div class="btns">${S.act?.nueva ? '<button class="b" data-act="actInstalar">⬇ Instalar la mejora</button>' : ''}<button class="b ghost" data-act="actBuscar">Buscar actualizaciones</button></div>
  <p class="hint">Se descarga de tu GitHub y reemplaza solo el programa: tus claves, canales, voces y videos no se tocan. Al terminar, ShortForge se reinicia solo (unos segundos).</p><label><input type="checkbox" id="set-autoact" ${s.autoActualizar !== false ? 'checked' : ''} onchange="fetch('/api/settings',{method:'POST',headers:{'x-sf':'1','content-type':'application/json'},body:JSON.stringify({autoActualizar:this.checked})})">🌙 Instalar solas las mejoras de madrugada (3 a 5 a. m., hora de Perú)</label></div>
  <div class="card"><h3>🩺 Mantenimiento</h3>
  <p class="hint">El sistema revisa los motores de IA al iniciar y cada mañana, limpia temporales y te avisa si falta espacio o si una clave está por vencer.</p>
  <label><input type="checkbox" id="set-clean" ${s.autoClean !== false ? 'checked' : ''}>Borrar los videos ya publicados hace más de 30 días (libera espacio; el registro del video se conserva)</label>
  <div class="btns"><button class="b" data-act="reporte">📋 Generar reporte (sin claves)</button><button class="b ghost" data-act="revMotores">Revisar motores ahora</button><button class="b ghost" data-act="limpiar">Limpiar ahora</button></div>
  <p class="hint" id="mant-out"></p></div>
  <div class="card"><h3>📱 Avisos al celular (Telegram, gratis)</h3>
  <p class="hint">1) En Telegram busca <b>@BotFather</b> → escribe <b>/newbot</b> → ponle un nombre → copia el token y pégalo arriba en <b>Telegram: token del bot</b> → Guardar claves. 2) Abre tu bot nuevo y escríbele <b>/start</b>. 3) Pulsa <b>Detectar mi chat</b>.</p>
  <p class="hint">Te avisa: videos listos, errores, comentarios delicados, videos que despegan y un resumen cada mañana.</p>
  <div class="btns"><button class="b" data-act="tgDetect" ${S.keys.TELEGRAM_BOT_TOKEN ? '' : 'disabled'}>Detectar mi chat</button><button class="b ghost" data-act="tgTest" ${S.keys.TELEGRAM_BOT_TOKEN ? '' : 'disabled'}>Enviar prueba</button></div></div>

  <div class="card"><h3>🔊 Biblioteca de sonidos y música (gratis, CC0)</h3>
  <p class="hint">Descarga de Freesound efectos (whoosh, impactos, suspenso, monedas, risas, ambientes...) y música de fondo por ánimo, todo con licencia Creative Commons 0: uso libre y comercial. Tienes <b>${S.efectos}</b> archivos.</p>
  ${S.freesound.running ? `<p><b>Descargando… ${S.freesound.done} de ${S.freesound.total} categorías</b></p>` : `<div class="btns"><button class="b" data-act="sounds" ${S.keys.FREESOUND_API_KEY ? '' : 'disabled title="Pon tu clave de Freesound arriba"'}>Descargar biblioteca</button></div>`}
  ${S.freesound.error ? `<p class="hint" style="color:var(--bad)">${esc(S.freesound.error)}</p>` : ''}</div>

  <div class="card"><h3>📤 Publicación automática</h3>
  <p class="hint">Se usa la API oficial de cada plataforma. Luego, en cada canal (Canales → Editar) conectas su YouTube, eliges su página de Facebook y activas la publicación.</p>
  <details class="seo"><summary>Guía: YouTube (15 minutos, una sola vez)</summary><ol class="steps">
    <li>Entra a <a href="https://console.cloud.google.com/" target="_blank">console.cloud.google.com</a>, crea un proyecto (ej. "ShortForge") y habilita <b>YouTube Data API v3</b>.</li>
    <li>"Pantalla de consentimiento de OAuth": tipo <b>Externo</b>, pon tu correo, agrega el permiso <code>youtube.upload</code> y en "Usuarios de prueba" agrega los correos de tus canales.</li>
    <li>Pulsa <b>"Publicar app" → En producción</b> (si la dejas en "Prueba", el permiso caduca a los 7 días). Google mostrará un aviso de "app no verificada": es normal porque es tu propia app.</li>
    <li>"Credenciales" → Crear credenciales → <b>ID de cliente de OAuth</b> → tipo <b>Aplicación web</b> → URI de redireccionamiento: <code>http://localhost:3200/oauth/google</code>.</li>
    <li>Copia el Client ID y el Client Secret arriba y guarda.</li>
    <li><b>Importante:</b> hasta que Google apruebe tu proyecto (formulario gratis "YouTube API Services - Audit", tarda semanas), los videos subidos por API quedan <b>privados</b>. Mientras tanto puedes cambiarlos a público en YouTube Studio con un clic.</li></ol></details>
  <details class="seo"><summary>Guía: Facebook (10 minutos, una sola vez)</summary><ol class="steps">
    <li>Entra a <a href="https://developers.facebook.com/apps/" target="_blank">developers.facebook.com/apps</a> → Crear app → caso de uso <b>"Administrar todo en tu página"</b>.</li>
    <li>En "Inicio de sesión con Facebook" → Configuración → URI de redireccionamiento válido: <code>http://localhost:3200/oauth/facebook</code>.</li>
    <li>Configuración básica: copia el <b>App ID</b> y la <b>Clave secreta</b> arriba y guarda.</li>
    <li>Pulsa el botón de abajo y acepta los permisos para tus páginas. Como eres el administrador, funciona sin revisión de Meta.</li></ol></details>
  <div class="btns"><a class="b" href="/oauth/facebook/start" style="text-decoration:none">${S.publish.facebookPages.length ? 'Reconectar' : 'Conectar'} Facebook</a>${S.publish.facebookPages.length ? `<span class="hint" style="align-self:center">✓ ${S.publish.facebookPages.length} página(s): ${S.publish.facebookPages.map(p => esc(p.name)).join(', ')}</span>` : ''}</div>
  <p class="hint">TikTok: su API exige aprobación de la app; mientras tanto, los textos quedan listos para pegar. YouTube hoy: <b>${S.publish.ytToday}</b> subidas.</p></div>

  <div class="card"><h3>Herramientas en tu PC</h3><ul class="check" style="list-style:none;padding:0">
    <li class="${S.tools?.ffmpeg ? 'ok' : 'no'}">${S.tools?.ffmpeg ? '✓' : '✗'} ffmpeg ${S.tools?.ffmpeg ? '' : '— en PowerShell: <code>winget install Gyan.FFmpeg</code>'}</li>
    <li class="${S.tools?.edge ? 'ok' : 'no'}">${S.tools?.edge ? '✓' : '✗'} Voces de Edge ${S.tools?.edge ? '' : '— instala Python (<code>winget install Python.Python.3.12</code>) y luego <code>python -m pip install edge-tts</code>. Reinicia start.bat.'}</li>
    <li class="${S.tools?.kokoro ? 'ok' : 'no'}">${S.tools?.kokoro ? '✓' : '✗'} Kokoro (voz sin internet, respaldo)</li>
    <li class="${S.tools?.whisper ? 'ok' : 'no'}">${S.tools?.whisper ? '✓' : '✗'} Whisper (subtítulos karaoke)</li>
    <li class="${S.tools?.chatterbox ? 'ok' : 'no'}">${S.tools?.chatterbox ? '✓' : '✗'} Chatterbox (clonar tu voz)</li></ul>
    ${S.tools?.kokoro && S.tools?.whisper && S.tools?.chatterbox ? '' : '<p class="hint">Para instalar lo que falta: cierra ShortForge y haz doble clic en <b>instalar_ia_local.bat</b> (descarga unos 3 GB, una sola vez).</p>'}
    <p class="hint">Imágenes IA (Cloudflare): ${S.cf.ready ? `hoy usadas <b>${S.cf.usadasHoy}</b>, quedan aprox. <b>${S.cf.quedanAprox}</b>` : 'faltan las claves'}. · Efectos de sonido: <b>${S.efectos}</b> archivos en la carpeta <b>efectos</b>.</p>
    <p class="hint">Música: pon archivos .mp3 con licencia (por ejemplo de la Biblioteca de audio de YouTube) en la carpeta <b>musica</b>.</p></div>`;
};

// ---------- Editor de canal ----------
let edit = null;
function voiceOptions(sel) {
  const by = {};
  S.voices.forEach(v => (by[v.group] = by[v.group] || []).push(v));
  let out = Object.entries(by).map(([c, vs]) => `<optgroup label="${esc(c)}">${vs.map(v => `<option value="${v.id}" ${v.id === sel ? 'selected' : ''}>${esc(v.name)} (${v.gender === 'F' ? 'Mujer' : 'Hombre'})</option>`).join('')}</optgroup>`).join('');
  // Si la voz elegida aún no está en la lista cargada (p. ej. ElevenLabs con clave recién puesta), la conservamos.
  if (sel && !S.voices.some(v => v.id === sel)) out = `<optgroup label="Voz elegida"><option value="${esc(sel)}" selected>${esc(sel)}</option></optgroup>` + out;
  return out;
}
function openChannel(id) {
  const c = S.channels.find(x => x.id === id);
  edit = c ? JSON.parse(JSON.stringify(c)) : { name: '', niche: '', style: 'fotos', voice: 'es-MX-JorgeNeural', rate: 0, pitch: 0, color: '#14532d', tone: '', notes: '', active: true, priority: 0, times: { youtube: '18:00', tiktok: '20:00', facebook: '13:00' }, handles: {}, characters: [] };
  drawChannel();
  $('#modal').hidden = false;
  if (!c) setTimeout(() => $('#e-name')?.focus(), 50);
}
function drawChannel() {
  const e = edit, isNew = !e.id;
  $('#modalBox').innerHTML = `<h1>${isNew ? 'Nuevo canal' : esc(e.name)}</h1>
  <label>¿Cómo se llama tu canal?<input id="e-name" value="${esc(e.name)}" placeholder="Ej: Plata Clara"></label>
  <label>Sube tu logo <small>(PNG con fondo transparente, cuadrado; aparece en todos los videos)</small></label>
  <div class="ch">${e.id ? logoHtml(e) : ''}<input type="file" id="e-logo" accept="image/*"></div>
  <div class="card" style="background:#faf5ff;border:1px solid #e9d5ff;margin:8px 0;padding:10px 12px">
    <b>🎬 Modo entretenimiento viral</b> <span class="hint">(solo gasta tu saldo de narración ElevenLabs)</span>
    <p class="hint" style="margin:4px 0 8px">Un clic deja el canal listo: nicho, longitud viral, la voz ElevenLabs que elijo por ti, <b>3 videos al día en automático (7:00, 13:00 y 19:00, hora de Perú)</b> y autopublicación en YouTube, Facebook e Instagram.${S.keys && S.keys.ELEVENLABS_API_KEY ? '' : ' <b style="color:#b45309">Falta tu clave de ElevenLabs (Ajustes → claves): por ahora usará una voz gratis parecida.</b>'}</p>
    <div class="quick">${[['historias', '😱 Historias y relatos'], ['datos', '🤯 Datos curiosos'], ['top', '🏆 Top y rankings'], ['motivacion', '🔥 Motivación']].map(([k, l]) => `<button class="b ${e.entretenimiento === k ? '' : 'ghost'} sm" data-act="entret" data-k="${k}">${l}</button>`).join('')}</div>
    ${e.entretenimiento ? `<p class="hint" style="margin:6px 0 0">Activo: <b>${esc({ historias: 'Historias y relatos', datos: 'Datos curiosos', top: 'Top y rankings', motivacion: 'Motivación' }[e.entretenimiento] || e.entretenimiento)}</b>. Puedes ajustar el nicho y la voz abajo.</p>
    <div class="quick" style="margin-top:8px"><button class="b ${e.style === 'personaje' ? '' : 'ghost'} sm" data-act="entretChar" data-on="${e.style === 'personaje' ? '0' : '1'}">🎭 ${e.style === 'personaje' ? 'Con personaje narrador ✓' : 'Agregar personaje narrador'}</button></div>
    ${e.style === 'personaje' ? `<p class="hint" style="margin:6px 0 0">El personaje cuenta la historia dentro de cada escena (como el video de ejemplo). Baja a <b>Personajes</b> y pulsa <b>✨ Crear con IA</b> una vez para generar su carita${S.cf && S.cf.ready ? '' : ' (necesita tus claves de Cloudflare en Ajustes)'}.</p>` : ''}` : ''}
  </div>
  <label>Nicho<input id="e-niche" value="${esc(e.niche)}" placeholder="Ej: Finanzas personales y ahorro"></label>
  <div class="row"><label>Estilo de video<select id="e-style"><option value="fotos" ${e.style !== 'personaje' ? 'selected' : ''}>Fotos + narración</option><option value="personaje" ${e.style === 'personaje' ? 'selected' : ''}>Personajes que hablan (frutas, etc.)</option></select></label>
  <label>Imágenes<select id="e-images">${[['mixto', 'Mixto: IA en las 3 primeras escenas (recomendado)'], ['ia', 'Todo con IA (gasta más cupo)'], ['stock', 'Solo fotos de Pexels/Pixabay']].map(([k, l]) => `<option value="${k}" ${(e.images || 'mixto') === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
  <label>🎥 Movimiento<select id="e-motion">${[['', 'Usar el de Ajustes'], ['max', '🎬 Clips de stock reales (curiosidades, salud, dinero, naturaleza…)'], ['mixto', '🎞️ Mixto (stock + 3 primeras con IA)'], ['off', '🖼️ Solo imágenes con movimiento de cámara'], ['propios', '🎮 Clips propios del canal (tus grabaciones: ideal para Yupitok)']].map(([k, l]) => `<option value="${k}" ${(e.motion || '') === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
  <label>Color del canal<input type="color" id="e-color" value="${esc(e.color || '#14532d')}"></label></div>
  <label>Tono <small>(cómo habla el canal)</small><input id="e-tone" value="${esc(e.tone)}" placeholder="Ej: cercano, divertido y confiable"></label>
  <label>Notas para la IA <small>(opcional: temas a evitar, público, estilo)</small><textarea id="e-notes" style="min-height:60px">${esc(e.notes)}</textarea></label>
  ${e.id ? `<details ${e.motion === 'propios' ? 'open' : ''} style="margin:8px 0;border:1px solid #e5e7eb;border-radius:10px;padding:8px 10px"><summary style="cursor:pointer"><b>🎮 Clips propios</b> <span class="hint">(${(e.clips || []).length} clips · se usan si «Movimiento» = Clips propios)</span></summary>
    <p class="hint">Sube grabaciones de pantalla <b>verticales</b> de 10 a 60 segundos (por ejemplo, jugando cada juego de Yupitok en tu celular). Ponle a cada una un nombre que diga qué se ve, como <i>«huerto defensores plantas»</i> o <i>«joyas combo explosión»</i>: el guion elige el clip que encaja con lo que se dice. Se guardan sin audio.</p>
    <div class="row"><label>Nombre (qué se ve)<input id="e-clipnom" maxlength="80" placeholder="Si lo dejas vacío, uso el nombre del archivo"></label><label>Videos<input type="file" id="e-clipfile" accept="video/*" multiple></label></div>
    <div class="btns"><button class="b sm" data-act="clipSubir">⬆ Subir clips</button><span class="hint" id="e-clipest"></span></div>
    <div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:6px">${(e.clips || []).map(c => `<div style="width:96px;text-align:center"><img src="/files/clips/${e.id}/${c.id}.jpg" alt="" style="width:96px;height:170px;object-fit:cover;border-radius:8px;background:#111"><div class="hint" style="font-size:.72rem;line-height:1.2">${esc(c.nombre)} · ${c.dur || '?'} s</div><button class="b ghost sm" data-act="clipBorrar" data-id="${c.id}">🗑</button></div>`).join('')}</div></details>` : '<p class="hint">🎮 Guarda el canal primero para poder subir clips propios.</p>'}
  <h2>Voz</h2>
  <div class="row"><label>Tipo de voz del narrador<select id="e-vpreset">${presetOptions(e.voicePreset || '')}</select></label></div>
  <div class="row"><label>Voz principal<select id="e-voice">${voiceOptions(e.voice)}</select></label>
  <label>Velocidad <small id="e-rate-v">${e.rate || 0}%</small><input type="range" id="e-rate" min="-30" max="30" value="${e.rate || 0}"></label>
  <label>Tono de voz <small id="e-pitch-v">${e.pitch || 0} Hz</small><input type="range" id="e-pitch" min="-20" max="20" value="${e.pitch || 0}"></label></div>
  <div class="btns"><button class="b ghost sm" data-act="listen">▶ Escuchar</button><audio id="e-audio" controls hidden></audio></div>
  <h2>Horarios de publicación <small class="hint">(iniciales; ajústalos con tus estadísticas)</small></h2>
  <div class="row"><label>Publicaciones por día en este canal<select id="e-perday" onchange="document.querySelectorAll('[data-slot]').forEach(r => r.hidden = +r.dataset.slot >= +this.value)">${[1, 2, 3].map(n => `<option value="${n}" ${(+e.perDay || 1) === n ? 'selected' : ''}>${n} ${n === 1 ? 'video' : 'videos'} al día</option>`).join('')}</select></label></div>
  ${[0, 1, 2].map(k => `<div class="row" data-slot="${k}" ${k >= (+e.perDay || 1) ? 'hidden' : ''}>${['youtube', 'tiktok', 'facebook'].map(p => { const key = k ? p + (k + 1) : p; return `<label>${k ? `${k + 1}.ª publicación · ` : (+e.perDay || 1) > 1 ? '1.ª publicación · ' : ''}${p === 'youtube' ? 'YouTube' : p === 'tiktok' ? 'TikTok' : 'Facebook'}<input type="time" data-time="${key}" value="${esc(e.times?.[key] || (k ? ['', '13:00', '19:00'][k] : ''))}"></label>`; }).join('')}</div>`).join('')}
  <p class="hint">Si eliges 2 o 3 videos al día, sube también "Videos por día" en Ajustes → Producción (es el total entre todos tus canales).</p>
  <div class="row">${['youtube', 'tiktok', 'facebook'].map(p => `<label>@ en ${p === 'youtube' ? 'YouTube' : p === 'tiktok' ? 'TikTok' : 'Facebook'}<input data-handle="${p}" value="${esc(e.handles?.[p] || '')}" placeholder="@usuario"></label>`).join('')}</div>
  <div class="row"><label>Prioridad <small>(sube la del canal que más crece)</small><select id="e-prio">${[0, 1, 2].map(n => `<option value="${n}" ${+e.priority === n ? 'selected' : ''}>${['Normal', 'Alta', 'Máxima'][n]}</option>`).join('')}</select></label>
  <label style="margin-top:38px"><input type="checkbox" id="e-active" ${e.active ? 'checked' : ''}>Canal activo (entra en la producción diaria)</label></div>
  <h2>Edición y efectos</h2>
  <div class="row"><label>Duración de los videos nuevos<select id="e-len">${[['viral', 'Viral: 25-45 s (más vistas y repeticiones)'], ['corto', 'Corto: 45-55 s'], ['medio', 'Medio: 60-80 s (recomendado)'], ['largo', 'Largo: 80-110 s']].map(([k, l]) => `<option value="${k}" ${(e.length || 'medio') === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label></div>
  <div class="row"><label>Efectos del director<select id="e-fx">${[['baja', 'Pocos (sobrio)'], ['media', 'Normal (recomendado)'], ['alta', 'Muchos (energético)']].map(([k, l]) => `<option value="${k}" ${(e.fxDensity || 'media') === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
  <label>Música<select id="e-mood"><option value="">Automática según el nicho</option>${['alegre', 'suspenso', 'epica', 'lofi', 'motivacional', 'tecnologia'].map(m => `<option ${e.mood === m ? 'selected' : ''}>${m}</option>`).join('')}</select></label></div>
  <p class="hint"><b>Reeditar mis videos</b> en este canal:</p>
  <div class="row"><label>Color<select id="e-relook"><option value="">Variado (recomendado)</option>${[['cine', 'Cine (naranja y azul)'], ['calido', 'Cálido'], ['vibrante', 'Vibrante'], ['frio', 'Frío'], ['suave', 'Suave y luminoso'], ['dramatico', 'Dramático'], ['vintage', 'Vintage']].map(([k, l]) => `<option value="${k}" ${e.reeditLook === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
  <label>Audio<select id="e-remode"><option value="mejorar" ${(e.reeditMode || 'mejorar') === 'mejorar' ? 'selected' : ''}>Conservar mi audio</option><option value="doblaje" ${e.reeditMode === 'doblaje' ? 'selected' : ''}>Doblaje: voces a los personajes</option><option value="nueva_voz" ${e.reeditMode === 'nueva_voz' ? 'selected' : ''}>Guion y voz nuevos</option></select></label>
  <div><label><input type="checkbox" id="e-resubs" ${e.reeditSubs !== false ? 'checked' : ''}>Subtítulos karaoke</label>
  <label><input type="checkbox" id="e-askvoices" ${e.askVoices !== false ? 'checked' : ''}>🎭 Antes de reeditar, preguntarme qué voz ponerle a cada personaje (con sus fotos)</label>
  <label><input type="checkbox" id="e-askclone" ${e.askClone !== false ? 'checked' : ''}>🎤 Preguntarme si quiero clonar las voces de cada video que reedite (recomendado)</label>
  <label><input type="checkbox" id="e-autoclone" ${e.autoClone ? 'checked' : ''}>Clonarlas automáticamente sin preguntar</label>
  <label style="margin-left:24px"><input type="checkbox" id="e-autoclone-ok" ${e.autoCloneConsentAt ? 'checked' : ''}><small>Confirmo que las voces de los videos que subo a este canal son mías, de personas que me dieron permiso o voces sintéticas que mi plan me deja usar; no son imitaciones de personas o personajes famosos.</small></label>
  <label><input type="checkbox" id="e-autodub" ${e.autoDub !== false ? 'checked' : ''}>Si el video no tiene voces, darle voz a los personajes (doblaje automático)</label>
  <label><input type="checkbox" id="e-rerep" ${e.reeditReplaceSubs !== false ? 'checked' : ''}>Tapar los subtítulos que ya trae el video y poner los nuevos</label>
  <label><input type="checkbox" id="e-revary" ${e.reeditVary !== false ? 'checked' : ''}>Que no quede igual al original <small>(otro encuadre y ritmo un poco más ágil)</small></label>
  <label><input type="checkbox" id="e-remus" ${e.reeditMusic ? 'checked' : ''}>Agregar música de fondo</label>
  <label><input type="checkbox" id="e-cut" ${e.cutLong !== false ? 'checked' : ''}>Cortar videos largos en Shorts</label></div></div>
  ${(e.reparto || []).length ? `<h2>🎭 Reparto de tus videos <small class="hint">(personajes que el doblaje reconoció; cada uno suena siempre igual)</small></h2>
  ${e.reparto.map((r, i) => `<div class="row" style="align-items:end"><label>Personaje<input data-rpn="${i}" value="${esc(r.nombre)}"><small class="hint">${esc(r.descripcion)}</small></label><label>Tipo de voz<select data-rpp="${i}">${presetOptions(r.preset || (String(r.voice).startsWith('clon:') ? r.voice : 'hombre'), false, true).replace('<option value="" ', '<option value="hombre" ')}</select></label>
   <div class="btns" style="margin:0"><button class="b ghost sm" data-act="rpPlay" data-i="${i}">▶</button><button class="b ghost sm" data-act="rpDel" data-i="${i}">Quitar</button></div></div>`).join('')}` : ''}
  ${(e.manual || []).length ? `<h2>📘 Manual del canal <small class="hint">(lo que el analista aprendió de tus videos${e.notas?.length ? ' · nota promedio últimos ' + e.notas.length + ': ' + (e.notas.reduce((a, b) => a + b, 0) / e.notas.length).toFixed(1) : ''})</small></h2>
  <ol class="hint">${e.manual.map(m => `<li>${esc(m.t)}</li>`).join('')}</ol><div class="btns"><button class="b ghost sm" data-act="clearManual">Borrar manual y empezar de cero</button></div>` : ''}
  <h2>Automatización y publicación</h2>
  <label><input type="checkbox" id="e-auto" ${e.autoApprove ? 'checked' : ''}>Aprobar solo (sin revisión). <small>Recomendado solo cuando el canal ya da buenos resultados; en salud y finanzas mejor revisar.</small></label>
  <div class="row"><label>Frase de cierre del canal <small>(su "firma", opcional)</small><input id="e-frase" maxlength="80" value="${esc(e.frase || '')}" placeholder="Ej: ¡La naturaleza te cuida!"></label>
  <label>Canal de Telegram del canal <small>(opcional, ej. @huertahabla)</small><input id="e-tg" value="${esc(e.telegram || '')}" placeholder="@micanal"></label></div>
  <div class="row"><label><input type="checkbox" id="e-pl" ${e.playlists !== false ? 'checked' : ''}>Playlists automáticas en YouTube por serie</label>
  <label><input type="checkbox" id="e-comu" ${e.community ? 'checked' : ''}>Publicación de Comunidad cada <input type="number" id="e-comuevery" min="1" max="7" value="${e.communityEvery || 2}" style="width:60px;display:inline-block"> días <small>(en Facebook se publica sola si eliges la página)</small></label></div>
  <div class="row"><label>Responder comentarios<select id="e-cm">${[['off', 'No'], ['revisar', 'La IA propone y yo apruebo'], ['auto', 'Automático (responde sola, de a poco)']].map(([k, l]) => `<option value="${k}" ${(e.comments || 'off') === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
  <label>Máximo de respuestas automáticas por día<input id="e-cmmax" type="number" min="1" max="100" value="${e.commentsMax || 30}"></label></div>
  <div class="card" style="margin:8px 0;padding:14px"><b>📩 Palabra clave → mensaje privado automático</b>
  <p class="hint" style="margin:4px 0 8px">Cuando alguien comenta la palabra (ej. «PROFE»), ShortForge le manda tu mensaje por <b>privado en Facebook</b> y le responde en público «¡Te escribí por privado!». Funciona en los videos del canal y en las publicaciones recientes de la página (también las que subes a mano). En YouTube no existen los mensajes privados: ahí responde en público. Usa <code>{nombre}</code> para el nombre de la persona. No le escribe dos veces el mismo día a la misma persona.</p>
  ${[0, 1, 2].map(i => { const k = (e.palabrasClave || [])[i] || {}; return `<div class="row" style="align-items:flex-start;margin-bottom:6px"><label style="max-width:150px">Palabra<input data-pc="${i}" data-pcf="palabra" maxlength="30" value="${esc(k.palabra || '')}" placeholder="${['PROFE', 'GUIA', 'PRECIO'][i]}"></label>
  <label>Mensaje privado<textarea data-pc="${i}" data-pcf="privado" rows="2" maxlength="900" placeholder="Hola {nombre} 👋 Aquí tienes… (tu enlace)">${esc(k.privado || '')}</textarea></label>
  <label>Respuesta pública<input data-pc="${i}" data-pcf="publico" maxlength="300" value="${esc(k.publico || '')}" placeholder="¡Listo, {nombre}! Te escribí por privado 📩"></label>
  <label>En YouTube (público)<input data-pc="${i}" data-pcf="youtube" maxlength="300" value="${esc(k.youtube || '')}" placeholder="{nombre}, aquí está: (enlace)"></label></div>`; }).join('')}
  <p class="hint" style="margin:0">Para los mensajes privados, Facebook debe estar conectado con el permiso «Administrar mensajes de la página»: si lo conectaste antes de esta versión, desconéctalo y vuelve a conectarlo en Ajustes.</p></div>
  <label><input type="checkbox" id="e-aidis" ${e.aiDisclosure !== false ? 'checked' : ''}>Marcar en YouTube "contenido alterado o sintético" (recomendado para videos hechos con IA realista)</label>
  ${e.id ? `<div class="row" style="margin-top:8px"><div class="card" style="margin:0;padding:14px"><b>YouTube</b><br>${S.publish.google[e.id] ? `<span class="hint">✓ ${esc(S.publish.google[e.id].title)}</span> <button class="b ghost sm" data-act="disc" data-kind="google">Desconectar</button>` : `<a class="b sm" href="/oauth/google/start?channel=${e.id}" style="text-decoration:none;display:inline-block;margin-top:6px">Conectar YouTube</a>`}
    <label><input type="checkbox" id="e-pyt" ${e.autoPublish?.youtube ? 'checked' : ''} ${S.publish.google[e.id] ? '' : 'disabled'}>Publicar solo a la hora del canal</label></div>
   <div class="card" style="margin:0;padding:14px"><b>Facebook</b><select id="e-fbpage" style="margin-top:6px"><option value="">${S.publish.facebookPages.length ? 'Elige la página…' : 'Conecta Facebook en Ajustes'}</option>${S.publish.facebookPages.map(p => `<option value="${p.id}" ${e.fbPageId === p.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select>
    <label><input type="checkbox" id="e-pfb" ${e.autoPublish?.facebook ? 'checked' : ''} ${S.publish.facebookPages.length ? '' : 'disabled'}>Publicar solo a la hora del canal</label>
    <label><input type="checkbox" id="e-fbcom" ${e.fbFirstComment !== false ? 'checked' : ''}>Poner el primer comentario (pregunta + enlace a tu YouTube)</label>
    <label><input type="checkbox" id="e-fbstory" ${e.fbStory ? 'checked' : ''}>Publicarlo también como Historia de la página</label></div></div>
  <div class="row" style="margin-top:8px"><div class="card" style="margin:0;padding:14px"><b>Instagram Reels</b><br>${(() => { const pg = S.publish.facebookPages.find(p => p.id === e.fbPageId); return pg?.ig ? `<span class="hint">✓ @${esc(pg.ig)}</span>` : `<span class="hint">Usa la cuenta de Instagram profesional vinculada a la página de Facebook.</span>`; })()} <button class="b ghost sm" data-act="igCheck" data-id="${e.id}" ${e.fbPageId ? '' : 'disabled'}>Comprobar</button>
    <label><input type="checkbox" id="e-pig" ${e.autoPublish?.instagram ? 'checked' : ''}>Publicar solo a la hora de Facebook</label></div>
   <div class="card" style="margin:0;padding:14px"><b>Bluesky</b><br>${S.publish.bluesky?.[e.id] ? `<span class="hint">✓ @${esc(S.publish.bluesky[e.id])}</span> <button class="b ghost sm" data-act="bskyOff" data-id="${e.id}">Quitar</button>` : `<input id="e-bsky-h" placeholder="usuario.bsky.social" style="margin-top:6px"><input id="e-bsky-p" type="password" placeholder="contraseña de app (no la normal)" style="margin-top:6px"><button class="b ghost sm" data-act="bskyOn" data-id="${e.id}" style="margin-top:6px">Conectar</button>`}
    <label><input type="checkbox" id="e-pbsky" ${e.autoPublish?.bluesky ? 'checked' : ''}>Publicar solo a la hora de Facebook</label></div></div>
  <div class="row" style="margin-top:8px"><div class="card" style="margin:0;padding:14px"><b>Blogger</b> <span class="hint">(artículo en Google con tu Short)</span><br><span class="hint">Usa la cuenta de Google de YouTube. Crea un blog gratis en blogger.com y pulsa "Reconectar" YouTube una vez.</span>
    <label><input type="checkbox" id="e-pblog" ${e.autoPublish?.blogger ? 'checked' : ''} ${S.publish.google[e.id] ? '' : 'disabled'}>Publicar cuando salga en YouTube</label></div>
   <div class="card" style="margin:0;padding:14px"><b>Mastodon</b><br>${S.publish.mastodon?.[e.id] ? `<span class="hint">✓ ${esc(S.publish.mastodon[e.id])}</span> <button class="b ghost sm" data-act="redOff" data-red="mastodon" data-id="${e.id}">Quitar</button>` : `<input id="e-mast-s" placeholder="servidor (ej. mastodon.social)" style="margin-top:6px"><input id="e-mast-t" type="password" placeholder="token de acceso" style="margin-top:6px"><button class="b ghost sm" data-act="redOn" data-red="mastodon" data-id="${e.id}" style="margin-top:6px">Conectar</button>`}
    <label><input type="checkbox" id="e-pmast" ${e.autoPublish?.mastodon ? 'checked' : ''}>Publicar solo a la hora de Facebook</label></div>
   <div class="card" style="margin:0;padding:14px"><b>Discord</b> <span class="hint">(tu servidor de fans)</span><br>${S.publish.discord?.[e.id] ? `<span class="hint">✓ conectado</span> <button class="b ghost sm" data-act="redOff" data-red="discord" data-id="${e.id}">Quitar</button>` : `<input id="e-disc-u" type="password" placeholder="webhook del canal de anuncios" style="margin-top:6px"><button class="b ghost sm" data-act="redOn" data-red="discord" data-id="${e.id}" style="margin-top:6px">Conectar</button>`}
    <label><input type="checkbox" id="e-pdisc" ${e.autoPublish?.discord ? 'checked' : ''}>Avisar cuando salga en YouTube/Facebook</label></div></div>
  <div class="card" style="margin:10px 0 0;padding:14px"><b>📣 Crecer</b>
    <label><input type="checkbox" id="e-xlinks" ${e.crossLinks !== false ? 'checked' : ''}>Poner enlaces a mis otras redes al final de cada descripción (usa los @ de arriba)</label>
    ${S.publish.facebookPages.length > 1 ? `<p class="hint" style="margin:8px 0 4px">Promoción cruzada: compartir los Reels de este canal en estas otras páginas tuyas del mismo tema (máx. 1 al día por página):</p><div style="display:flex;flex-wrap:wrap;gap:4px 14px">${S.publish.facebookPages.filter(p => p.id !== e.fbPageId).map(p => `<label style="font-weight:400"><input type="checkbox" data-share="${p.id}" ${(e.fbShareTo || []).includes(p.id) ? 'checked' : ''}>${esc(p.name)}</label>`).join('')}</div>` : ''}</div>` : '<p class="hint">Guarda el canal para conectar YouTube y Facebook.</p>'}
  ${e.style === 'personaje' ? `<label>Cómo se ven los personajes<select id="e-look">${[['escena', 'Escena completa: los personajes dentro de cada escena con IA (recomendado)'], ['pegado', 'Personaje encima del fondo (gasta menos cupo de imágenes)']].map(([k, l]) => `<option value="${k}" ${(e.look || 'escena') === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>` + charEditor() : ''}
  <div class="btns" style="margin-top:22px"><button class="b big" data-act="saveCh">Guardar canal</button><button class="b ghost" data-act="closeModal">Cancelar</button>${e.id ? '<button class="b red" data-act="delCh" style="margin-left:auto">Eliminar canal</button>' : ''}</div>`;
  $('#e-rate').oninput = ev => $('#e-rate-v').textContent = ev.target.value + '%';
  $('#e-pitch').oninput = ev => $('#e-pitch-v').textContent = ev.target.value + ' Hz';
  $('#e-style').onchange = () => { readChannel(); drawChannel(); };
}
function charEditor() {
  const e = edit;
  return `<h2>Personajes</h2><p class="hint">Cada personaje necesita una imagen con la <b>boca cerrada</b> y otra con la <b>boca abierta</b> (así parece que habla), con fondo transparente. Con Cloudflare puedes <b>crearlas con IA</b> en un clic; o súbelas tú. En los videos los personajes pueden conversar entre ellos, cada uno con su voz.</p>
  <details class="seo"><summary>Cómo crear las imágenes gratis</summary><ol class="steps">
    <li>Abre un generador de imágenes gratis (por ejemplo, Microsoft Designer / Bing Image Creator o la app de Gemini).</li>
    <li>Pide: <i>“Personaje 3D estilo animación de un limón simpático con cara, ojos grandes, boca cerrada sonriendo, cuerpo completo, fondo blanco liso”</i>.</li>
    <li>Luego: <i>“El mismo personaje exactamente igual pero con la boca abierta hablando”</i>.</li>
    <li>Quita el fondo gratis: Paint de Windows 11 tiene “Quitar fondo”, o usa remove.bg. Guarda como PNG.</li>
    <li>Súbelas aquí. Se reutilizan en todos los videos y el canal se vuelve reconocible.</li></ol></details>
  ${e.id ? (e.characters || []).map((c, i) => `<div class="charrow"><label>Nombre<input data-cname="${i}" value="${esc(c.name)}"></label><label>Voz<select data-cvoice="${i}">${voiceOptions(c.voice || e.voice)}</select></label><label>Tipo de voz<select data-cpreset="${i}">${presetOptions(c.voicePreset || '')}</select></label>
    <label>Boca cerrada ${c.closed ? `<img src="/files/chars/${c.closed}">` : ''}<input type="file" accept="image/*" data-cup="closed" data-cid="${c.id}"></label>
    <label>Boca abierta ${c.open ? `<img src="/files/chars/${c.open}">` : ''}<input type="file" accept="image/*" data-cup="open" data-cid="${c.id}"></label>
    <label>Descripción para crearlo con IA <small>(en inglés o español)</small><input data-cdesc="${i}" value="${esc(c.description || '')}" placeholder="Ej: lemon with green leaf hat"></label>
    <div class="btns" style="margin:0;align-items:end"><button class="b sm" data-act="aiChar" data-cid="${c.id}" data-i="${i}" ${S.cf.ready ? '' : 'disabled title="Pon tus claves de Cloudflare en Ajustes"'}>✨ Crear con IA</button><button class="b ghost sm" data-act="delChar" data-i="${i}">Quitar</button></div></div>`).join('') + '<div class="btns"><button class="b ghost sm" data-act="addChar">+ Agregar personaje</button></div>'
    : '<p class="hint">Guarda el canal primero para agregar personajes.</p>'}`;
}
// 🎬 Deja un canal listo para un nicho de entretenimiento viral (yo elijo la voz ElevenLabs).
function aplicarEntret(e, k) {
  const VOZ = { historias: 'eleven:VR6AewLTigWG4xSOukaG', datos: 'eleven:pNInz6obpgDQGcFmaJgB', top: 'eleven:TxGEqnHWrfWFTfGW9XjX', motivacion: 'eleven:21m00Tcm4TlvDq8ikWAM' };
  const CFG = {
    historias: { niche: 'Historias y relatos virales (suspenso, misterio, historias reales con giro)', tone: 'intrigante y envolvente, de contador de historias', vpreset: 'misterio' },
    datos: { niche: 'Datos curiosos sorprendentes (ciencia, espacio, historia, animales, cuerpo humano)', tone: 'claro, enérgico y asombroso', vpreset: '' },
    top: { niche: 'Top y rankings ("los 5 más…", conteos impactantes)', tone: 'enérgico y de conteo, que mantiene la intriga', vpreset: '' },
    motivacion: { niche: 'Motivación y reflexión (mentalidad, superación, estoicismo)', tone: 'grave, pausado y firme, como un maestro', vpreset: 'epico' },
  }[k];
  if (!CFG) return;
  e.entretenimiento = k;
  e.niche = CFG.niche;
  e.tone = CFG.tone;
  e.length = 'viral';
  if (e.style === 'personaje') e.look = e.look || 'escena'; else e.style = 'fotos';
  e.images = e.images || 'mixto';
  e.voicePreset = CFG.vpreset;
  // Voz premium ElevenLabs solo si hay clave; si no, se deja la que tenga (caerá a una gratis parecida).
  if (S.keys && S.keys.ELEVENLABS_API_KEY) e.voice = VOZ[k];
  e.autoPublish = Object.assign({}, e.autoPublish, { youtube: true, facebook: true, instagram: true });
  // 3 videos al día, en automático, a las 7:00, 13:00 y 19:00 (hora de Perú).
  e.perDay = 3;
  e.autoApprove = true;
  e.active = true;
  e.times = Object.assign({}, e.times, {
    youtube: '07:00', youtube2: '13:00', youtube3: '19:00',
    tiktok: '07:00', tiktok2: '13:00', tiktok3: '19:00',
    facebook: '07:00', facebook2: '13:00', facebook3: '19:00',
  });
}
// 🎭 Activa/desactiva el personaje que CUENTA la historia dentro de cada escena (estilo videos virales).
function aplicarEntretChar(e, on) {
  if (!on) { e.style = 'fotos'; return; }
  e.style = 'personaje';
  e.look = e.look || 'escena';
  e.characters = e.characters || [];
  if (!e.characters.length) e.characters.push({
    id: Math.random().toString(36).slice(2, 8), name: 'Narrador', voice: e.voice,
    description: 'cute friendly 3D cartoon storyteller character, round head, big expressive eyes, warm smile, simple Pixar style, soft studio lighting, solid color background',
  });
}
function readChannel() {
  const e = edit, v = id => $('#' + id)?.value;
  Object.assign(e, { name: v('e-name').trim(), niche: v('e-niche').trim(), style: v('e-style'), images: v('e-images'), motion: v('e-motion'), look: v('e-look') || e.look, color: v('e-color'), tone: v('e-tone'), notes: v('e-notes'), voice: v('e-voice'), rate: +v('e-rate'), pitch: +v('e-pitch'), priority: +v('e-prio'), active: $('#e-active').checked,
    length: v('e-len'), fxDensity: v('e-fx'), mood: v('e-mood'), reeditMode: v('e-remode'), autoDub: $('#e-autodub').checked, autoClone: $('#e-autoclone').checked, askClone: $('#e-askclone').checked, askVoices: $('#e-askvoices').checked, autoCloneConsent: $('#e-autoclone-ok').checked, reeditSubs: $('#e-resubs').checked, reeditReplaceSubs: $('#e-rerep').checked, reeditVary: $('#e-revary').checked, reeditLook: v('e-relook'), reeditMusic: $('#e-remus').checked, cutLong: $('#e-cut').checked,
    autoApprove: $('#e-auto').checked, aiDisclosure: $('#e-aidis').checked, fbPageId: v('e-fbpage') ?? e.fbPageId,
    comments: v('e-cm'), voicePreset: v('e-vpreset'), frase: v('e-frase').trim(), telegram: v('e-tg').trim(), playlists: $('#e-pl').checked, community: $('#e-comu').checked, communityEvery: +v('e-comuevery') || 2, fbCommunity: $('#e-comu').checked, commentsMax: +v('e-cmmax') || 30, autoPublish: { youtube: !!$('#e-pyt')?.checked, facebook: !!$('#e-pfb')?.checked, instagram: !!$('#e-pig')?.checked, bluesky: !!$('#e-pbsky')?.checked, blogger: !!$('#e-pblog')?.checked, mastodon: !!$('#e-pmast')?.checked, discord: !!$('#e-pdisc')?.checked },
    ...($('#e-fbcom') ? { fbFirstComment: $('#e-fbcom').checked, fbStory: $('#e-fbstory').checked, crossLinks: $('#e-xlinks').checked, fbShareTo: [...document.querySelectorAll('[data-share]')].filter(x => x.checked).map(x => x.dataset.share) } : {}) });
  e.palabrasClave = [0, 1, 2].map(i => { const k = {}; document.querySelectorAll(`[data-pc="${i}"]`).forEach(x => k[x.dataset.pcf] = x.value.trim()); return k; }).filter(k => k.palabra && k.privado);
  e.times = {}; document.querySelectorAll('[data-time]').forEach(i => { if (i.value) e.times[i.dataset.time] = i.value; }); e.perDay = +($('#e-perday')?.value || 1);
  e.handles = {}; document.querySelectorAll('[data-handle]').forEach(i => e.handles[i.dataset.handle] = i.value.trim());
  document.querySelectorAll('[data-cname]').forEach(i => e.characters[+i.dataset.cname].name = i.value.trim());
  document.querySelectorAll('[data-cvoice]').forEach(i => e.characters[+i.dataset.cvoice].voice = i.value);
  document.querySelectorAll('[data-rpn]').forEach(i => e.reparto[+i.dataset.rpn].nombre = i.value.trim() || e.reparto[+i.dataset.rpn].nombre);
  document.querySelectorAll('[data-rpp]').forEach(i => { const r = e.reparto[+i.dataset.rpp]; if (i.value.startsWith('clon:')) { r.voice = i.value; r.preset = ''; } else if (r.preset !== i.value) { r.preset = i.value; r.voice = ''; } });
  document.querySelectorAll('[data-cpreset]').forEach(i => e.characters[+i.dataset.cpreset].voicePreset = i.value);
  document.querySelectorAll('[data-cdesc]').forEach(i => e.characters[+i.dataset.cdesc].description = i.value.trim());
}
async function saveChannel(close) {
  readChannel();
  if (!edit.name) throw new Error('Escribe el nombre del canal');
  if (!edit.niche) throw new Error('Escribe el nicho del canal');
  const logo = $('#e-logo').files[0];
  const saved = await api('/api/channel', edit);
  edit.id = saved.id;
  if (logo) await uploadFile(logo, { kind: 'logo', channel: saved.id });
  await refresh();
  if (close) { $('#modal').hidden = true; edit = null; render(); toast('Canal guardado'); }
  else { edit = JSON.parse(JSON.stringify(S.channels.find(c => c.id === saved.id))); drawChannel(); }
}

// Subida de videos propios con barra de progreso (uno por uno).
async function uploadVideos(files) {
  const ch = $('#re-ch').value, out = $('#re-prog'); let mode = $('#re-mode').value;
  if ($('#re-unir')?.checked && files.length > 1) { if (mode === 'mejorar') mode = 'nueva_voz'; // 🎞️ todos los clips → un solo video
    if (files.length > 12) throw new Error('Máximo 12 clips por video');
    const L = [...files].sort((a, b) => a.name.localeCompare(b.name, 'es', { numeric: true })), grupo = Math.random().toString(36).slice(2, 12) + Date.now().toString(36);
    for (const [i, f] of L.entries()) await new Promise((ok, no) => {
      const x = new XMLHttpRequest();
      x.open('POST', '/api/reedit/upload?' + new URLSearchParams({ channel: ch, mode, name: f.name, grupo, parte: i, total: L.length }));
      x.setRequestHeader('x-sf', '1');
      x.upload.onprogress = e => { out.textContent = `Subiendo clip ${i + 1} de ${L.length}: ${f.name} (${Math.round(e.loaded / e.total * 100)}%)`; };
      x.onload = () => { const j = JSON.parse(x.responseText || '{}'); if (x.status >= 400 || j.error) no(new Error(j.error || 'Error')); else ok(j); };
      x.onerror = () => no(new Error('No se pudo subir ' + f.name)); x.send(f);
    });
    out.textContent = `🎞️ Uniendo ${L.length} clips en un solo video (1–2 minutos). Cuando termine aparece aquí abajo y se reedita solo.`;
    setTimeout(() => refresh(true), 60000); return;
  }
  for (const [i, f] of files.entries()) {
    await new Promise((ok, no) => {
      const x = new XMLHttpRequest();
      x.open('POST', '/api/reedit/upload?' + new URLSearchParams({ channel: ch, mode, name: f.name }));
      x.setRequestHeader('x-sf', '1');
      x.upload.onprogress = e => { out.textContent = `Subiendo ${i + 1} de ${files.length}: ${f.name} (${Math.round(e.loaded / e.total * 100)}%)`; };
      x.onload = () => { const j = JSON.parse(x.responseText || '{}'); if (x.status >= 400 || j.error) no(new Error(j.error || 'Error')); else ok(j); };
      x.onerror = () => no(new Error('No se pudo subir ' + f.name));
      x.send(f);
    });
  }
  out.textContent = `✓ ${files.length} video(s) en la cola. Se reparten 1 por día en el calendario.`;
  await refresh(true);
}
document.addEventListener('dragover', e => { const d = e.target.closest?.('#drop'); if (d) { e.preventDefault(); d.classList.add('over'); } });
document.addEventListener('dragleave', e => { const d = e.target.closest?.('#drop'); if (d) d.classList.remove('over'); });
document.addEventListener('drop', e => { const d = e.target.closest?.('#drop'); if (!d) return; e.preventDefault(); d.classList.remove('over'); const fs = [...e.dataTransfer.files].filter(f => /video|\.(mp4|mov|mkv|webm|m4v)$/i.test(f.type + f.name)); if (fs.length) uploadVideos(fs).catch(err => alert(err.message)); });

// 🎤 Subida de audios (uno por uno o una carpeta entera): cada audio crea un video dibujado en el Almacén.
async function uploadAudios(files) {
  const out = $('#au-prog'), chSel = $('#au-ch'), chId = chSel ? chSel.value : '';
  const auds = [...files].filter(f => /audio|\.(mp3|wav|m4a|aac|ogg|oga|opus|flac)$/i.test((f.type || '') + ' ' + f.name));
  if (!auds.length) { if (out) out.textContent = 'No encontré audios en lo que soltaste.'; return; }
  let hechos = 0;
  for (const [i, f] of auds.entries()) {
    try {
      await new Promise((ok, no) => {
        const x = new XMLHttpRequest();
        x.open('POST', '/api/virales/audio?' + new URLSearchParams({ name: f.name, ...(chId ? { channel: chId } : {}) }));
        x.setRequestHeader('x-sf', '1');
        x.upload.onprogress = ev => { if (out) out.textContent = `Subiendo ${i + 1} de ${auds.length}: ${f.name} (${Math.round(ev.loaded / ev.total * 100)}%)`; };
        x.onload = () => { const j = JSON.parse(x.responseText || '{}'); if (x.status >= 400 || j.error) no(new Error(j.error || 'Error')); else ok(j); };
        x.onerror = () => no(new Error('No se pudo subir ' + f.name));
        x.send(f);
      });
      hechos++;
    } catch (e) { if (out) out.textContent = '⚠ ' + e.message; }
  }
  if (out) out.textContent = `✓ ${hechos} audio(s) en cola. Se van dibujando y aparecen aquí con ▶ para verlos.`;
  await refresh(true);
}
// Reproductor flotante para ver un video terminado dentro del Almacén.
function mostrarVideo(src, titulo) {
  let ov = document.getElementById('vov');
  if (!ov) { ov = document.createElement('div'); ov.id = 'vov'; ov.className = 'vov'; ov.hidden = true; document.body.appendChild(ov);
    ov.addEventListener('click', e => { if (e.target === ov || e.target.classList.contains('vovx')) { try { ov.querySelector('video')?.pause(); } catch (x) {} ov.hidden = true; } }); }
  ov.innerHTML = `<div class="vovbox"><button class="vovx" title="Cerrar">✕</button><video src="${src}" controls autoplay playsinline></video><div class="vovt">${esc(titulo || '')}</div></div>`;
  ov.hidden = false;
}
document.addEventListener('dragover', e => { const d = e.target.closest?.('#au-drop'); if (d) { e.preventDefault(); d.classList.add('over'); } });
document.addEventListener('dragleave', e => { const d = e.target.closest?.('#au-drop'); if (d) d.classList.remove('over'); });
document.addEventListener('drop', e => { const d = e.target.closest?.('#au-drop'); if (!d) return; e.preventDefault(); d.classList.remove('over'); if (e.dataTransfer.files.length) uploadAudios([...e.dataTransfer.files]).catch(err => alert(err.message)); });

// ---------- Acciones ----------

// ---------- Desarmar video ----------
let DS = null, DSt = 0;
async function loadDS(redraw) { DSt = Date.now(); const old = JSON.stringify(DS); DS = (await api('/api/desarmados')).items; if (tab === 'desarmar' && (redraw || old !== JSON.stringify(DS)) && !(document.activeElement && ['TEXTAREA', 'INPUT', 'SELECT'].includes(document.activeElement.tagName))) render(); }
const EST = { cola: '⏳ En cola', transcribiendo: '🎧 Escuchando…', analizando: '🔬 La IA lo está desarmando…', listo: '✅ Listo', error: '⚠ Error' };
VIEWS.desarmar = () => {
  if (!DS) { loadDS(true).catch(e => toast(e.message)); return '<h1>Desarmar video</h1><div class="card">Cargando…</div>'; }
  const chs = S.channels;
  return `<h1>🔬 Desarmar video</h1><p class="sub">Sube un video y la IA lo desarma escena por escena: prompts de cada imagen, personajes, estilo, cámara, diálogos, ritmo y por qué funciona. Después el sistema lo <b>vuelve a crear desde cero, mejorado</b>.</p>
  <div class="card"><label>Sube uno o varios videos (mp4, mov, webm)<input type="file" id="ds-files" accept="video/*" multiple></label><p class="hint" id="ds-prog"></p></div>
  ${DS.length ? DS.map(d => { const b = d.bp || {};
    const allPrompts = b.escenas ? [`ESTILO: ${b.estilo_visual || ''}`, ...(b.personajes || []).map(p => `PERSONAJE ${p.nombre}: ${p.prompt}`), ...b.escenas.map((e, i) => `ESCENA ${i + 1} (${e.inicio}-${e.fin}s): ${e.prompt_imagen}`)].join('\n\n') : '';
    return `<div class="card"><div class="vid">${d.estado === 'listo' || d.bp ? `<img src="/files/desarmados/${d.id}.jpg" style="width:150px;border-radius:12px" onerror="this.remove()">` : ''}<div style="min-width:0;flex:1">
    <h3 style="margin-top:0">${esc(d.titulo || d.nombre)}</h3><span class="chip">${EST[d.estado] || esc(d.estado)}</span>${d.dur ? ` <span class="hint">${d.dur} s · ${b.escenas?.length || 0} escenas</span>` : ''}
    ${d.error ? `<p class="hint" style="color:var(--bad)">${esc(d.error)}</p>` : ''}
    ${b.resumen ? `<p>${esc(b.resumen)}</p><p class="hint"><b>Por qué funciona:</b> ${esc(b.por_que_funciona || '')}</p><p class="hint"><b>Gancho:</b> ${esc(b.gancho || '')} · <b>Ritmo:</b> ${esc(b.ritmo || '')}</p>` : ''}
    </div></div>
    ${b.escenas ? `
    ${b.mejoras?.length ? `<details open><summary><b>🚀 Cómo superarlo</b></summary><ul>${b.mejoras.map(m => `<li>${esc(m)}</li>`).join('')}</ul></details>` : ''}
    <details><summary><b>🎨 Estilo y personajes</b></summary>${copyBox('Estilo visual', b.estilo_visual)}${(b.personajes || []).map(p => copyBox(`${p.nombre} · voz: ${p.voz || '-'}`, p.prompt)).join('')}</details>
    <details><summary><b>🎬 Escenas y prompts (${b.escenas.length})</b></summary>${b.escenas.map((e, i) => `<div style="border-top:1px solid var(--line,#eee);padding:8px 0"><b>Escena ${i + 1}</b> <span class="hint">${esc(e.inicio)}–${esc(e.fin)} s · ${esc(e.camara || '')}</span><p>${esc(e.que_pasa || '')}</p>${(e.dialogo || []).length ? `<p class="hint">${e.dialogo.map(x => `<b>${esc(x.personaje)}:</b> ${esc(x.texto)}`).join('<br>')}</p>` : ''}${copyBox('Prompt', e.prompt_imagen)}</div>`).join('')}
      ${copyBox('Todos los prompts', allPrompts)}</details>
    <h3>✨ Crearlo desde cero</h3>
    <div class="row"><label>Canal<select id="dsc-${d.id}">${chs.map(c => `<option value="${c.id}">${esc(c.name)}</option>`).join('')}</select></label>
     <label>Cómo<select id="dsm-${d.id}"><option value="mio">Es mi video: misma historia, mejorada</option><option value="otro">Es de otro creador: su técnica con otro tema (original)</option></select></label>
     <label>Cuántas versiones<input type="number" id="dsn-${d.id}" min="1" max="5" value="1"></label></div>
    <label>Indicaciones (opcional)<input id="dsi-${d.id}" placeholder="Ej: que el burro sea el héroe, más chistes, final sorpresa"></label>
    <div class="btns"><button class="b" data-act="dsCrear" data-id="${d.id}" ${chs.length ? '' : 'disabled'}>Crear video</button><button class="b ghost" data-act="dsIdeas" data-id="${d.id}" ${chs.length ? '' : 'disabled'}>💡 Proponme 3 ideas para este canal</button><button class="b ghost sm" data-act="dsBorrar" data-id="${d.id}">Eliminar</button></div>
    ${Object.entries(d.ideas || {}).map(([cid, L]) => { const cn = chs.find(c => c.id === cid)?.name || ''; return `<h3>💡 Ideas para ${esc(cn)} <span class="hint">(hazme uno como este)</span></h3><div class="row" style="align-items:stretch">${L.map((x, k) => `<div class="card" style="margin:0;flex:1;min-width:220px"><b>${esc(x.titulo)}</b><p style="margin:6px 0">${esc(x.idea)}</p><p class="hint" style="margin:0 0 4px"><b>Gancho:</b> ${esc(x.gancho)}</p><p class="hint" style="margin:0 0 4px">✅ <b>Conserva:</b> ${x.conserva.map(esc).join(' · ')}</p><p class="hint" style="margin:0 0 8px">🔄 <b>Cambia:</b> ${x.cambia.map(esc).join(' · ')}</p><button class="b sm" data-act="dsIdea" data-id="${d.id}" data-ch="${cid}" data-k="${k}">Crear esta</button></div>`).join('')}</div>`; }).join('')}`
    : `<div class="btns">${d.estado === 'error' && d.src ? `<button class="b sm" data-act="dsRetry" data-id="${d.id}">↻ Reintentar</button>` : ''}<button class="b ghost sm" data-act="dsBorrar" data-id="${d.id}">Eliminar</button></div>`}</div>`; }).join('') : '<div class="card empty">Todavía no desarmaste ningún video.</div>'}`;
};
async function uploadDS(files) {
  const out = $('#ds-prog');
  for (const [i, f] of files.entries()) {
    await new Promise((ok, no) => {
      const x = new XMLHttpRequest();
      x.open('POST', '/api/desarmar/upload?' + new URLSearchParams({ name: f.name }));
      x.setRequestHeader('x-sf', '1');
      x.upload.onprogress = e => { out.textContent = `Subiendo ${i + 1} de ${files.length}: ${f.name} (${Math.round(e.loaded / e.total * 100)}%)`; };
      x.onload = () => { const j = JSON.parse(x.responseText || '{}'); if (x.status >= 400 || j.error) no(new Error(j.error || 'Error')); else ok(j); };
      x.onerror = () => no(new Error('No se pudo subir ' + f.name));
      x.send(f);
    });
  }
  out.textContent = `✓ ${files.length} video(s) subidos. La IA los está desarmando (1 a 3 minutos cada uno).`;
  await loadDS(true);
}

// ---------- Estadísticas y Cerebro ----------
let BR = null, BRt = 0;
async function loadBrain(redraw) { BRt = Date.now(); BR = await api('/api/brain'); if (tab === 'estadisticas' && redraw) render(); }
const bar = (v, max, label) => { const p = Math.min(100, Math.round(100 * (v || 0) / max)); return `<div style="margin:6px 0"><div class="hint">${label}: <b>${(v || 0).toLocaleString('es')}</b> de ${max.toLocaleString('es')} (${p}%)</div><div style="background:var(--line,#e5e5e5);border-radius:8px;height:12px;overflow:hidden"><div style="width:${p}%;height:100%;background:var(--brand,#15803d)"></div></div></div>`; };
VIEWS.estadisticas = () => {
  if (!BR) { loadBrain(true).catch(e => toast(e.message)); return '<h1>Estadísticas</h1><div class="card">Cargando…</div>'; }
  const cs = BR.canales.filter(c => S.channels.find(x => x.id === c.id)?.active);
  return `<h1>Estadísticas y Cerebro</h1><p class="sub">Tus números reales de YouTube, el camino a la monetización y lo que el Cerebro aprendió de la competencia. Se actualiza solo (estadísticas cada 6 horas, competencia 1 vez por semana por canal).</p>
  <div class="card"><div class="btns" style="margin:0"><button class="b" data-act="brainRun">🧠 Analizar todo ahora</button><button class="b ghost" data-act="brainReload">Actualizar pantalla</button></div>
   ${!S.keys.YOUTUBE_API_KEY ? '<p class="hint">Para analizar la competencia, pega tu clave <b>YouTube Data API</b> en Ajustes.</p>' : ''}
   ${BR.state.running ? '<p class="hint">Pensando… (puede tardar unos minutos)</p>' : ''}
   ${BR.state.log.length ? `<details><summary class="hint">Registro del Cerebro</summary><div class="log">${BR.state.log.map(esc).join('<br>')}</div></details>` : ''}</div>
  ${cs.length ? cs.map(c => { const st = c.stats || {}, nota = c.notas.length ? (c.notas.reduce((a, b) => a + b, 0) / c.notas.length).toFixed(1) : null;
    const perDay = (st.shortsViews90 || 0) / 90, faltan = 10e6 - (st.shortsViews90 || 0);
    const comu = (S.channels.find(x => x.id === c.id)?.comunidad || []).slice(-2).reverse();
    return `<div class="card"><h2 style="margin-top:0">${esc(c.name)}</h2>
    ${c.stats ? `<p class="hint">${(st.subs ?? 0).toLocaleString('es')} suscriptores · ${(st.views ?? 0).toLocaleString('es')} vistas totales · ${st.videos ?? 0} videos${nota ? ' · calidad promedio ' + nota + '/10' : ''}${st.analyticsError ? ' · <span style="color:var(--bad)">' + esc(st.analyticsError) + '</span>' : ''}</p>
      <h3>💰 Camino a la monetización</h3>${bar(st.subs, 1000, 'Suscriptores')}${bar(st.shortsViews90, 10e6, 'Vistas de Shorts (últimos 90 días)')}
      <p class="hint">${faltan <= 0 && (st.subs || 0) >= 1000 ? '🎉 ¡Cumples los requisitos! Revisa el canal y pide la monetización en YouTube Studio.' : perDay > 0 ? `Al ritmo actual (${Math.round(perDay).toLocaleString('es')} vistas/día) te faltan unos ${Math.ceil(Math.max(0, faltan) / perDay)} días para las vistas. Un solo viral lo acelera muchísimo.` : 'Aún sin vistas registradas.'}</p>
      ${c.top.length ? `<h3>🏆 Tus mejores videos</h3><ol>${c.top.map(v => `<li>${v.url ? `<a href="${esc(v.url)}" target="_blank">${esc(v.title)}</a>` : esc(v.title)} — ${v.views.toLocaleString('es')} vistas${v.pct ? ` · ${v.pct}% visto` : ''}${v.subsGained ? ` · +${v.subsGained} subs` : ''}</li>`).join('')}</ol>` : ''}`
    : `<p class="hint">Conecta YouTube en este canal (Canales → Editar) para ver tus estadísticas y el camino a la monetización.${nota ? ' Calidad promedio de tus videos: ' + nota + '/10.' : ''}</p>`}
    ${c.brain ? `<h3>🧠 Lo que aprendió el Cerebro <small class="hint">(${esc(new Date(c.brain.at).toLocaleDateString('es'))})</small></h3><p>${esc(c.brain.resumen)}</p>
      ${c.insights.length ? `<p class="hint"><b>Qué funciona:</b></p><ul>${c.insights.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
      ${c.tendencias.length ? `<p class="hint"><b>Tendencias del nicho:</b> ${c.tendencias.map(esc).join(' · ')}</p>` : ''}
      ${c.keywords.length ? `<p class="hint"><b>Búsquedas reales para SEO:</b> ${c.keywords.map(esc).join(', ')}</p>` : ''}
      ${c.brain.comp?.length ? `<details><summary class="hint">Shorts más fuertes de la competencia (${c.brain.comp.length})</summary><ol>${c.brain.comp.map(v => `<li><a href="${esc(v.url)}" target="_blank">${esc(v.title)}</a> — ${esc(v.canal)} · ${v.views.toLocaleString('es')} vistas · ${v.dur}s${v.ratio >= 5 ? ' · <b>🔥 fuera de serie</b>' : ''}</li>`).join('')}</ol></details>` : ''}`
    : '<p class="hint">El Cerebro todavía no analizó este canal.</p>'}
    <div class="btns"><button class="b ghost sm" data-act="brainRun" data-id="${c.id}">Analizar este canal</button><button class="b ghost sm" data-act="communityNew" data-id="${c.id}">📢 Crear publicación de Comunidad</button></div>
    ${comu.map(p => `<div class="copy" style="white-space:pre-wrap"><span class="k">Comunidad · ${esc(p.tipo)} · ${esc(new Date(p.at).toLocaleDateString('es'))}${p.fb?.ok ? ' · ✓ publicada en Facebook' : ''}</span>${esc(p.texto)}${p.opciones.length ? '\n' + p.opciones.map((o, i) => `${i + 1}. ${esc(o)}`).join('\n') : ''}<button class="b ghost sm" data-act="copy">Copiar para YouTube</button></div>`).join('')}
    </div>`; }).join('') : '<div class="card empty">Activa al menos un canal.</div>'}`;
};

// ---------- Comentarios ----------
let CM = null, CMt = 0, cmFilter = 'propuesta';
async function loadComments(redraw) {
  CMt = Date.now();
  const old = CM && JSON.stringify(CM.items.map(x => x.id + x.status));
  CM = await api('/api/comments');
  const n = CM.items.filter(x => x.status === 'propuesta').length;
  $('#cbadge').textContent = n || '';
  const typing = document.activeElement && document.activeElement.tagName === 'TEXTAREA';
  if (tab === 'comentarios' && (redraw || (!typing && old !== JSON.stringify(CM.items.map(x => x.id + x.status))))) render();
}
const TIPO = { pregunta: '❓ Pregunta', elogio: '💚 Elogio', critica: '⚠ Crítica', delicado: '🩺 Delicado', otro: '💬 Comentario' };
VIEWS.comentarios = () => {
  if (!CM) { loadComments(true).catch(e => toast(e.message)); return '<h1>Comentarios</h1><div class="card">Cargando…</div>'; }
  const on = S.channels.filter(c => c.comments && c.comments !== 'off');
  const F = { propuesta: 'Por responder', respondido: 'Respondidos', ignorado: 'Ignorados' };
  const items = CM.items.filter(x => x.status === cmFilter);
  const ideas = CM.items.filter(x => x.idea && !x.ideaUsed);
  return `<h1>Comentarios</h1><p class="sub">La IA lee los comentarios nuevos de YouTube y Facebook cada 30 minutos y propone una respuesta. En modo <b>automático</b> responde sola de a poco (las críticas y preguntas de salud personal siempre quedan para ti).</p>
  <div class="card">${on.length ? `<p>Activado en: <b>${on.map(c => esc(c.name) + (c.comments === 'auto' ? ' (automático)' : ' (tú apruebas)')).join(', ')}</b></p>` : `<p><b>Todavía no está activado en ningún canal.</b> Ve a Canales → Editar → "Responder comentarios".</p>`}
   <p class="hint">Respuestas hoy: <b>${CM.today}</b> · Cuota de YouTube disponible para responder hoy: <b>${CM.budget}</b> respuestas (se reserva lo necesario para tus subidas)${CM.state.last ? ' · Última revisión: ' + esc(new Date(CM.state.last).toLocaleTimeString('es')) : ''}</p>
   ${CM.state.error ? `<p class="hint" style="color:var(--bad)">${esc(CM.state.error)}</p>` : ''}
   <div class="btns"><button class="b" data-act="cmCheck" ${on.length ? '' : 'disabled'}>Buscar comentarios ahora</button></div></div>
  ${ideas.length ? `<div class="card"><h3>💡 Ideas de video sacadas de tus comentarios</h3>${ideas.slice(0, 8).map(x => `<div class="item"><div><b>${esc(x.idea)}</b><br><span class="hint">${esc(x.channel)} · pedido por ${esc(x.author)}</span></div><div class="btns" style="margin:0"><button class="b sm" data-act="cmIdea" data-id="${esc(x.id)}">Crear video</button><button class="b ghost sm" data-act="cmIdeaNo" data-id="${esc(x.id)}">Descartar</button></div></div>`).join('')}</div>` : ''}
  <div class="quick">${Object.entries(F).map(([k, v]) => `<button class="b sm ${cmFilter === k ? '' : 'ghost'}" data-act="cmFilter" data-f="${k}">${v} (${CM.items.filter(x => x.status === k).length})</button>`).join('')}</div>
  ${items.length ? items.slice(0, 60).map(x => `<div class="card">
    <div class="hint">${x.plat === 'youtube' ? 'YouTube' : 'Facebook'} · ${esc(x.channel)}${x.video ? ' · ' + esc(x.video) : ''} · ${esc(new Date(x.at).toLocaleString('es', { dateStyle: 'short', timeStyle: 'short' }))} ${x.tipo ? `<span class="chip">${TIPO[x.tipo] || esc(x.tipo)}</span>` : ''}${x.liked ? ' <span class="chip">👍 me gusta</span>' : ''}</div>
    <p><b>${esc(x.author)}:</b> ${esc(x.text)}</p>
    ${x.status === 'propuesta' ? `<textarea id="cm-${esc(x.id)}" rows="2">${esc(x.reply || '')}</textarea>
      ${x.error ? `<p class="hint" style="color:var(--bad)">${esc(x.error)}</p>` : ''}
      <div class="btns"><button class="b sm" data-act="cmSend" data-id="${esc(x.id)}">Responder</button><button class="b ghost sm" data-act="cmRedo" data-id="${esc(x.id)}">Otra respuesta</button><button class="b ghost sm" data-act="cmIgnore" data-id="${esc(x.id)}">Ignorar</button></div>`
    : x.reply ? `<p class="hint">↳ Tu respuesta: ${esc(x.reply)}</p>` : ''}</div>`).join('') : '<div class="card empty">Nada por aquí.</div>'}`;
};

const ACT = {
  flAdd: () => { flRecoger(); (FL.regalos = FL.regalos || []).push({ nombre: '', etiqueta: '', valor: 1, clip: '' }); render(); },
  flDel: el => { flRecoger(); FL.regalos.splice(+el.dataset.i, 1); render(); },
  flSave: guard(async () => { flRecoger(); await api('/api/fakelive/config', FL); toast('💾 Guardado'); }),
  mdReporte: guard(async () => { await api('/api/mando/reporte', {}); MD = await api('/api/mando'); toast('📨 Reporte generado y enviado a Telegram'); render(); }),
  mdLink: guard(async () => { const url = $('#md-url').value.trim(); if (!url) throw new Error('Pega un link de YouTube'); MD = await api('/api/mando/link', { url, nota: $('#md-nota').value, transcripcion: $('#md-tr').value, auto: $('#md-auto').checked }); MDt = Date.now(); toast('🎬 El agente Creativo lo está analizando…'); render(); }),
  mdArmar: guard(async el => { const c = document.querySelector(`[data-mdcanal="${el.dataset.id}"]`)?.value; MD = await api('/api/mando/link/accion', { id: el.dataset.id, accion: 'armar', canal: c }); toast('🎬 ¡A producir! Lo verás en Videos'); render(); }),
  mdDejar: guard(async el => { MD = await api('/api/mando/link/accion', { id: el.dataset.id, accion: 'dejar' }); render(); }),
  mdRe: guard(async el => { MD = await api('/api/mando/link/accion', { id: el.dataset.id, accion: 'reanalizar' }); render(); }),
  mdBorrar: guard(async el => { MD = await api('/api/mando/link/accion', { id: el.dataset.id, accion: 'borrar' }); render(); }),
  mdIngreso: guard(async () => { MD = await api('/api/mando/ingreso', { fuente: $('#md-fu').value, monto: $('#md-mo').value, fecha: $('#md-fe').value }); toast('💰 Ingreso anotado'); render(); }),
  flNuevo: guard(async () => { toast('✍️ Escribiendo los prompts…'); MD = await api('/api/mando/flow', { tema: $('#fl-tema').value }); toast('🎬 Prompts listos: cópialos en Flow'); render(); }),
  guIdea: el => { const i = $('#gu-tema'); if (i) { i.value = el.dataset.t; i.focus(); } },
  jgCrear: guard(async () => { const prueba = $('#jg-prueba').checked, f = $('#jg-img').files[0];
    if (!prueba && !confirm('Crear un modelo 3D gasta créditos de tu cuenta de Meshy. ¿Continuar?')) return;
    let imagen = null; if (f) { if (f.size > 10e6) throw new Error('La imagen pesa más de 10 MB'); imagen = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(f); }); }
    JG = await api('/api/mando/juego/crear', { pj: $('#jg-pj').value, estilo: $('#jg-est').value, extra: $('#jg-extra').value, imagen, prueba }); toast('🧊 Enviado a Meshy. Tarda unos minutos; te aviso por Telegram cuando esté listo.'); render(); }),
  jgMod: guard(async el => { const a = el.dataset.a; if (a === 'borrar' && !confirm('¿Borrar este modelo?')) return; if (a === 'usar' && !confirm('¿Poner este modelo en el juego? Reemplaza al personaje hecho con código (puedes volver atrás cuando quieras).')) return;
    JG = await api('/api/mando/juego/modelo', { id: el.dataset.id, accion: a, giro: +el.dataset.g || 0 }); toast(a === 'usar' ? '🎮 ¡Listo! El personaje nuevo ya está en el juego' : a === 'quitar' ? '↩️ Volvió el personaje de código' : a === 'giro' ? '🔄 Girado' : '🗑️ Borrado'); render(); }),
  jgSalud: guard(async () => { JG = await api('/api/mando/juego/salud', {}); toast('🩺 Revisión lista'); render(); }),
  jgIdeas: guard(async () => { toast('💡 Pensando ideas…'); JG = await api('/api/mando/juego/ideas', {}); render(); }),
  jgPreg: guard(async () => { toast('✍️ Escribiendo preguntas…'); JG = await api('/api/mando/juego/preguntas', { materia: $('#jg-mat').value }); render(); }),
  agCrear: guard(async () => { AG = await api('/api/mando/academia/crear', { tipo: $('#ag-tipo').value, curso: $('#ag-curso').value, edad: $('#ag-edad').value, idea: $('#ag-idea').value }); toast('✍️ El redactor está trabajando. Tarda 1 o 2 minutos; luego lo revisa el supervisor.'); render(); }),
  agNarrar: guard(async el => { AG = await api('/api/mando/academia/narrar', { slug: el.dataset.slug }); toast('🎙️ Narrando el cuento… tarda unos minutos'); render(); }),
  agAcc: guard(async el => { const a = el.dataset.a; let motivo; if (a === 'rechazar') { motivo = prompt('¿Por qué lo rechazas? Escribe una frase corta (ej: "da miedo", "muy largo", "esa palabra es difícil"). El agente aprende de esto.'); if (!motivo) return; }
    if (a === 'ocultar' && !confirm('¿Ocultar este cuento de yupitok.com?')) return; AG = await api('/api/mando/academia/accion', { id: el.dataset.id, accion: a, motivo }); toast(a === 'aprobar' ? '✅ Publicado en yupitok.com/academia/cuentos' : a === 'rechazar' ? '❌ Rechazado: el agente lo tendrá en cuenta' : '✅ Listo'); render(); }),
  dfReg: guard(async el => { DF = await api('/api/mando/difusion', { accion: 'registro', k: el.dataset.k }); render(); }),
  dfAcc: guard(async el => { const a = el.dataset.a, id = el.dataset.id; if (a === 'borrar' && !confirm('¿Desconectar esta cuenta?')) return;
    const o = { accion: a, id }; if (a === 'horas') o.horas = [...document.querySelectorAll(`.df-h[data-id="${id}"]:checked`)].map(x => +x.value); if (a === 'probar') toast('🚀 Publicando…');
    DF = await api('/api/mando/difusion', o); toast(a === 'probar' ? '✅ Publicado: ' + (DF.resultado?.titulo || '') : '✅ Listo'); render(); }),
  dfPinAuth: guard(async () => { const r = await api('/api/mando/difusion', { accion: 'pinApp', appId: $('#df-pin-id').value, secret: $('#df-pin-sec').value }); location.href = r.resultado?.url || '/oauth/pinterest/start'; }),
  dfPinSalir: guard(async () => { if (!confirm('¿Quitar el permiso de Pinterest? Dejará de publicar pines.')) return; DF = await api('/api/mando/difusion', { accion: 'pinSalir' }); render(); }),
  dfConectar: guard(async () => { const red = $('#df-red').value, box = document.querySelector(`.df-campos[data-red="${red}"]`), cred = {}; box.querySelectorAll('[data-campo]').forEach(i => cred[i.dataset.campo] = i.value);
    DF = await api('/api/mando/difusion', { accion: 'conectar', red, idioma: $('#df-idioma').value, nombre: $('#df-nombre').value, cred }); toast('🔗 Cuenta conectada. Pulsa «Probar» para la primera publicación.'); render(); }),
  dfKit: guard(async () => { toast('✍️ Preparando los textos de hoy…'); DF = await api('/api/mando/difusion', { accion: 'kit', forzar: !!DF?.kit }); render(); }),
  dfKitHecho: guard(async el => { DF = await api('/api/mando/difusion', { accion: 'kitHecho', k: el.dataset.k }); render(); }),
  dfKitIdiomas: guard(async () => { DF = await api('/api/mando/difusion', { accion: 'kitIdiomas', idiomas: [...document.querySelectorAll('.df-kl:checked')].map(x => x.value) }); toast('💾 Idiomas del kit guardados'); render(); }),
  dfCopiar: guard(async el => { try { await navigator.clipboard.writeText(el.dataset.t); toast('📋 Copiado'); } catch (e) { prompt('Copia el texto:', el.dataset.t); } }),
  agCrecer: guard(async () => { const g = k => +$('#cr-' + k).value; AG = await api('/api/mando/academia/ajustes', { crecer: { on: $('#cr-on').checked, dibujos: g('dibujos'), cuentos: g('cuentos'), lecciones: g('lecciones'), trivia: g('trivia') } }); toast('🌱 Plan de crecimiento guardado'); render(); }),
  agCrecerYa: guard(async () => { if (!confirm('¿Hacer crecer la Academy ahora? El agente trabajará varios minutos y te dejará todo en la cola.')) return; AG = await api('/api/mando/academia/crecer', {}); toast('🌱 Creciendo… revisa la cola en unos minutos'); render(); }),
  agAprobarVarios: guard(async () => { const ids = [...document.querySelectorAll('.ag-dib:checked')].map(x => x.value); if (!ids.length) return toast('Marca al menos un dibujo'); toast('Publicando ' + ids.length + ' dibujos…'); AG = await api('/api/mando/academia/accion', { accion: 'aprobarVarios', ids }); toast('✅ Dibujos publicados en yupitok.com/academia/colorear'); render(); }),
  agPausa: guard(async () => { AG = await api('/api/mando/academia/ajustes', { pausa: !AG?.pausa }); render(); }),
  agAuto: guard(async el => { AG = await api('/api/mando/academia/ajustes', { auto: +el.value }); toast(+el.value ? `🌙 El agente creará ${el.value} contenido(s) cada noche` : 'Contenidos por noche apagados'); }),
  jgPregOk: guard(async () => { JG = await api('/api/mando/juego/preguntas', { accion: 'aprobar' }); toast('✅ Preguntas agregadas al Sabio Búho'); render(); }),
  jgPregNo: guard(async () => { JG = await api('/api/mando/juego/preguntas', { accion: 'descartar' }); render(); }),
  guNueva: guard(async () => { MD = await api('/api/mando/guia', { tema: $('#gu-tema').value }); toast('✍️ El Creativo está escribiendo tu guía (1–2 min)'); render(); }),
  guPub: guard(async el => { if (!confirm('¿Ya leíste el borrador y quieres publicarlo en Yupitok?')) return; MD = await api('/api/mando/guia', { id: el.dataset.id, accion: 'publicar' }); toast('✅ Guía publicada: ' + (MD.url || '')); render(); }),
  guRe: guard(async el => { MD = await api('/api/mando/guia', { id: el.dataset.id, accion: 'rehacer' }); render(); }),
  guBorrar: guard(async el => { if (!confirm('¿Borrar esta guía?')) return; MD = await api('/api/mando/guia', { id: el.dataset.id, accion: 'borrar' }); render(); }),
  devOk: guard(async el => { if (!confirm('¿Ya probaste el juego y es apto para todo público? Se publicará en la portada.')) return; MD = await api('/api/mando/dev', { id: el.dataset.id, estado: 'aprobado' }); toast('✅ Juego publicado'); render(); }),
  devNo: guard(async el => { const m = prompt('¿Por qué no se aprueba? (el desarrollador lo verá en su panel)', 'No carga bien en celular'); if (m === null) return; MD = await api('/api/mando/dev', { id: el.dataset.id, estado: 'rechazado', motivo: m }); render(); }),
  yvCrear: guard(async () => { await api('/api/viral/yupitok', {}); await refresh(true); toast('🎬 Canal de videos de Yupitok creado: ahora conecta su YouTube'); render(); }),
  yvActivar: guard(async () => { await api('/api/viral/yupitok', { active: true }); await refresh(true); render(); }),
  yvAhora: guard(async () => { await api('/api/mando/short', {}); await refresh(true); toast('🎬 Video de Yupitok en producción: míralo en Videos'); render(); }),
  grNuevo: guard(async () => { if (!$('#gr-p').checked) throw new Error('Primero confirma que leíste las reglas del grupo y que permite promociones'); MD = await api('/api/mando/grupo', { nombre: $('#gr-n').value, url: $('#gr-u').value, idioma: $('#gr-i').value, tema: $('#gr-t').value, cada: $('#gr-c').value, permite: true }); toast('🤝 Grupo guardado: ya tiene su propio enlace para medir'); render(); }),
  grPub: guard(async el => { MD = await api('/api/mando/grupo', { id: el.dataset.id, accion: 'publique' }); toast('✅ ¡Bien! Vuelve a tocar en unos días'); render(); }),
  grPausa: guard(async el => { MD = await api('/api/mando/grupo', { id: el.dataset.id, accion: 'pausar' }); render(); }),
  grBorrar: guard(async el => { if (!confirm('¿Quitar este grupo de tu lista?')) return; MD = await api('/api/mando/grupo', { id: el.dataset.id, accion: 'borrar' }); render(); }),
  mkNueva: guard(async () => { MD = await api('/api/mando/campana', { nombre: $('#mk-n').value, tipo: $('#mk-t').value, destino: $('#mk-d').value, gasto: $('#mk-g').value }); toast('🔗 Enlace de campaña creado'); render(); }),
  mkBorrar: guard(async el => { if (!confirm('¿Borrar esta campaña?')) return; MD = await api('/api/mando/campana', { borrar: el.dataset.id }); render(); }),
  mkCopiar: el => navigator.clipboard.writeText(el.dataset.t).then(() => toast('📋 Copiado')),
  mdLang: el => { MDlang = el.dataset.l; render(); },
  mdCopiar: el => { const k = MD.embajador?.kit, [l, r] = el.dataset.k.split('.'), t = l === 'bio' ? k?.bio : k?.textos?.[l]?.[r]; if (t) navigator.clipboard.writeText(t).then(() => toast('📋 Copiado: pégalo en tu red')); },
  mdFB: guard(async () => { if (!confirm('¿Publicar ahora el post del día en tu página de Facebook?')) return; MD = await api('/api/mando/fb', {}); toast('📘 Publicado en tu página'); render(); }),
  mdShort: guard(async () => { MD = await api('/api/mando/short', {}); toast('🎬 Short de Yupitok en producción: míralo en Videos'); render(); }),
  mdIngBorrar: guard(async el => { if (!confirm('¿Borrar este ingreso?')) return; MD = await api('/api/mando/ingreso', { borrar: el.dataset.id }); render(); }),
  go: el => { tab = el.dataset.tab; store.set('tab', tab); render(); },
  fvir: el => { fVir = el.dataset.c; render(); },
  playVir: el => { const j = S.jobs.find(x => x.id === el.dataset.id); if (!j?.result?.files?.youtube) return; mostrarVideo(`/files/videos/${j.result.dir}/${j.result.files.youtube}`, j.title || j.topic || 'Video'); },
  recibir: guard(async el => { const on = el.dataset.on === '1'; await api('/api/channel/recibir', { channelId: el.dataset.id, on }); await refresh(true); toast(on ? 'Canal listo para recibir videos 📡' : 'El canal ya no recibe'); }),
  recopBuild: guard(async el => { toast('Uniendo videos… puede tardar un par de minutos'); const r = await api('/api/recop/build', { channelId: el.dataset.id }); await loadRecop(); toast('🎞️ Recopilación #' + r.n + ' lista (' + fmtS(r.dur) + ') ✓'); }),
  filter: el => { filter = el.dataset.f; store.set('filter', filter); render(); },
  vaciarCola: guard(async () => {
    const n = S.jobs.filter(j => j.status !== 'produciendo' && !(j.pub && Object.values(j.pub).some(p => p && p.ok))).length;
    if (!n) { toast('No hay videos en cola para borrar (solo quedan publicados o en producción).'); return; }
    if (!confirm(`¿Borrar ${n} video(s) de la cola?\n\nSe eliminan los que NO están publicados (los ya publicados y los que se están produciendo NO se tocan) y se libera espacio en disco. Esto no se puede deshacer.`)) return;
    const r = await api('/api/jobs/vaciar', {});
    toast(`🗑️ Borrados ${r.borrados} video(s). Quedan ${r.quedan}.`);
    await refresh(true);
  }),
  plan: guard(async el => { const r = await api('/api/plan', { date: el.dataset.date }); toast(r.n ? `${r.n} videos agregados a la cola` : 'Ya hay videos para ese día (o no hay canales activos)'); await refresh(true); }),
  presets: guard(async () => { const r = await api('/api/channel/presets', {}); toast(`${r.n} canales creados. Activé 3 para empezar.`); await refresh(true); }),
  editCh: el => openChannel(el.dataset.id),
  closeModal: () => { $('#modal').hidden = true; edit = null; },
  saveCh: guard(() => saveChannel(true)),
  entret: guard(async el => { readChannel(); aplicarEntret(edit, el.dataset.k); drawChannel(); await saveChannel(false); toast('Canal listo para entretenimiento viral ✓'); }),
  entretChar: guard(async el => { readChannel(); aplicarEntretChar(edit, el.dataset.on === '1'); drawChannel(); await saveChannel(false); toast(edit.style === 'personaje' ? 'Personaje narrador activado 🎭' : 'Solo narrador (sin personaje)'); }),
  delCh: guard(async () => { if (!confirm('¿Eliminar este canal? Sus videos ya hechos se conservan.')) return; await api('/api/channel/delete', { id: edit.id }); $('#modal').hidden = true; await refresh(true); }),
  toggleCh: guard(async el => { const c = S.channels.find(x => x.id === el.dataset.id); await api('/api/channel', { id: c.id, active: !c.active }); await refresh(true); }),
  quickJob: el => { store.set('lastCh', el.dataset.id); tab = 'crear'; store.set('tab', tab); render(); },
  listen: guard(async el => {
    el.disabled = true; el.textContent = 'Generando…';
    try { const pr = $('#e-vpreset').value; const r = await api('/api/voice/preview', { voice: $('#e-voice').value, rate: +$('#e-rate').value, pitch: +$('#e-pitch').value, preset: pr === 'auto' ? '' : pr, text: `Hola, soy la voz de ${$('#e-name').value || 'tu canal'}. ¿Te gusta cómo sueno?` }); const a = $('#e-audio'); a.src = r.url; a.hidden = false; a.play(); }
    finally { el.disabled = false; el.textContent = '▶ Escuchar'; }
  }),
  addChar: guard(async () => { readChannel(); edit.characters.push({ id: Math.random().toString(36).slice(2, 8), name: 'Nuevo personaje', voice: edit.voice }); await saveChannel(false); }),
  delChar: guard(async el => { readChannel(); edit.characters.splice(+el.dataset.i, 1); await saveChannel(false); }),
  inspire: guard(async () => { const ch = $('#in-ch').value; store.set('lastCh', ch); await api('/api/inspire', { channelId: ch, transcript: $('#in-tr').value, notes: $('#in-notes').value, publishDate: $('#in-date').value }); toast('En la cola: la IA creará un video original'); filter = 'cola'; store.set('filter', filter); tab = 'videos'; store.set('tab', tab); await refresh(true); }),
  aiChar: guard(async el => {
    readChannel(); await api('/api/channel', edit);
    el.disabled = true; el.textContent = 'Creando… (1-2 min)';
    try { await api('/api/character/ai', { channelId: edit.id, charId: el.dataset.cid, description: edit.characters[+el.dataset.i].description || edit.characters[+el.dataset.i].name }); await refresh(); edit = JSON.parse(JSON.stringify(S.channels.find(c => c.id === edit.id))); drawChannel(); toast('Personaje creado'); }
    finally { el.disabled = false; el.textContent = '✨ Crear con IA'; }
  }),
  recStart: guard(async el => {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    rec = { chunks: [], mr: new MediaRecorder(stream), t0: Date.now() };
    rec.mr.ondataavailable = e => rec.chunks.push(e.data);
    rec.mr.onstop = () => { stream.getTracks().forEach(t => t.stop()); rec.blob = new Blob(rec.chunks, { type: rec.mr.mimeType }); $('#v-play').src = URL.createObjectURL(rec.blob); $('#v-play').hidden = false; $('#v-state').textContent = `Grabado: ${Math.round((Date.now() - rec.t0) / 1000)} s`; };
    rec.mr.start(); el.hidden = true; $('#v-stop').hidden = false; $('#v-state').textContent = '● Grabando… lee el texto con calma';
  }),
  recStop: el => { rec?.mr.stop(); el.hidden = true; $('#v-rec').hidden = false; },
  saveVoice: guard(async el => {
    const file = $('#v-file').files[0] || rec?.blob;
    if (!file) throw new Error('Graba tu voz o sube un archivo de audio');
    if (!$('#v-consent').checked) throw new Error('Debes confirmar que tienes permiso para usar esta voz');
    el.disabled = true; el.textContent = 'Revisando la calidad…';
    try {
      const r = await fetch('/api/voices/clone?' + new URLSearchParams({ name: $('#v-name').value, owner: $('#v-owner').value, gender: $('#v-gender').value, consent: '1' }), { method: 'POST', headers: { 'x-sf': '1' }, body: file });
      const j = await r.json(); if (!r.ok || j.error) throw new Error(j.error);
      rec = null; toast(`Voz guardada (${j.seconds} s de muestra)`); await refresh(true);
    } finally { el.disabled = false; el.textContent = 'Guardar voz'; }
  }),
  delVoice: guard(async el => { if (!confirm('¿Eliminar esta voz?')) return; await api('/api/voices/delete', { id: el.dataset.id }); await refresh(true); }),
  playVoice: guard(async el => {
    const old = el.textContent; el.disabled = true; el.textContent = el.dataset.slow ? 'Generando (puede tardar 1-3 min)…' : 'Generando…';
    try { const r = await api('/api/voice/preview', { voice: el.dataset.v, rate: 0, pitch: 0 }); const a = new Audio(r.url); a.play(); }
    finally { el.disabled = false; el.textContent = old; }
  }),
  backup: guard(async () => { const r = await api('/api/backup', {}); alert('Respaldo guardado en:\n' + r.dest); }),
  sounds: guard(async () => { await api('/api/sounds/download', {}); toast('Descargando biblioteca de sonidos…'); await refresh(true); }),
  disc: guard(async el => { await api('/api/publish/disconnect', { kind: el.dataset.kind, channelId: edit.id }); await refresh(); edit = JSON.parse(JSON.stringify(S.channels.find(c => c.id === edit.id))); drawChannel(); }),
  createJobs: guard(async () => { const ch = $('#cj-ch').value; store.set('lastCh', ch); const r = await api('/api/jobs', { channelId: ch, topics: $('#cj-topics').value, count: $('#cj-n').value, publishDate: $('#cj-date').value }); toast(`${r.n} video(s) en la cola`); filter = 'cola'; store.set('filter', filter); tab = 'videos'; store.set('tab', tab); await refresh(true); }),
  igCheck: guard(async el => { readChannel(); await api('/api/channel', edit); const r = await api('/api/instagram/check', { channelId: el.dataset.id }); toast('Instagram conectado: @' + r.username); await refresh(); edit = JSON.parse(JSON.stringify(S.channels.find(c => c.id === edit.id))); drawChannel(); }),
  bskyOn: guard(async el => { readChannel(); await api('/api/channel', edit); await api('/api/bluesky', { channelId: el.dataset.id, handle: $('#e-bsky-h').value, pass: $('#e-bsky-p').value }); toast('Bluesky conectado ✓'); await refresh(); edit = JSON.parse(JSON.stringify(S.channels.find(c => c.id === edit.id))); drawChannel(); }),
  redOn: guard(async el => { readChannel(); await api('/api/channel', edit); const red = el.dataset.red; await api('/api/red', red === 'mastodon' ? { red, channelId: el.dataset.id, server: $('#e-mast-s').value, token: $('#e-mast-t').value } : { red, channelId: el.dataset.id, url: $('#e-disc-u').value }); toast((red === 'mastodon' ? 'Mastodon' : 'Discord') + ' conectado ✓'); await refresh(); edit = JSON.parse(JSON.stringify(S.channels.find(c => c.id === edit.id))); drawChannel(); }),
  redOff: guard(async el => { await api('/api/red', { red: el.dataset.red, channelId: el.dataset.id, borrar: true }); await refresh(); drawChannel(); }),
  bskyOff: guard(async el => { await api('/api/bluesky', { channelId: el.dataset.id, handle: '' }); await refresh(); drawChannel(); }),
  adjDel: el => { chatAdj.splice(+el.dataset.i, 1); $('#adjBox').innerHTML = adjPend(); },
  vfYupicards: guard(async () => { VS = await api('/api/viral/yupicards-arte', {}); toast('🃏 Creando las ilustraciones de YUPI CARDS…'); render(); }),
  lbOn: guard(async () => { const email = $('#lbEmail')?.value.trim(); if (!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(email || '')) return toast('Escribe tu correo de dueño'); LB = await api('/api/libretin/encender', { email, soporte: $('#lbSop')?.value || '' }); toast('🎓 ProfeTok encendido'); render(); }),
  lbPrueba: guard(async el => { LB = await api('/api/libretin/prueba', { on: el?.dataset?.on === '1' }); render(); }),
  lbCopiar: guard(async el => { navigator.clipboard?.writeText(el.dataset.u); toast('📋 Enlace copiado'); }),
  lbOff: guard(async () => { LB = await api('/api/libretin/apagar', {}); render(); }),
  vfHuerto: guard(async () => { VS = await api('/api/viral/huerto-medios', {}); toast('🌱 Creando voces e ilustraciones de Huerto Defensor…'); render(); }),
  apReload: () => { AP = null; render(); },
  apAgregar: b => { if (AP.metodos.length >= 12) return alert('Máximo 12 métodos'); const t = b.dataset.t; AP.metodos.push({ tipo: t, nombre: b.dataset.n === 'Otro' ? '' : b.dataset.n, valor: '', ...(t === 'cripto' ? { red: b.dataset.r || (AP.redes || [])[0] } : {}) }); render(); },
  apQuitarQR: b => { delete AP.metodos[+b.dataset.i].qr; render(); },
  apQuitar: b => { AP.metodos.splice(+b.dataset.i, 1); render(); },
  apMover: b => { const i = +b.dataset.i, j = i + +b.dataset.d; if (j < 0 || j >= AP.metodos.length) return; [AP.metodos[i], AP.metodos[j]] = [AP.metodos[j], AP.metodos[i]]; render(); },
  apGuardar: guard(async () => { if (AP.metodos.some(m => /^eyJ[\w-]{20,}|^(sk|pk|rk)[-_]|[A-Za-z0-9_-]{60,}/.test(String(m.valor || '').trim()) && m.tipo !== 'cripto')) throw new Error('⚠️ Uno de los métodos tiene algo que parece una clave o token (por ejemplo, el token del túnel). Bórralo: esos datos se publican en la página.'); const r = await api('/api/viral/apoyo', { on: AP.on, mensaje: AP.mensaje, metodos: AP.metodos.filter(m => String(m.valor || '').trim() || m.qr) }); AP = { ...r, metodos: r.metodos || [] }; toast('💛 Métodos de apoyo guardados'); render(); }),
  vfArte: guard(async () => { VS = await api('/api/viral/arte-glory', {}); toast('🎨 Creando las ilustraciones de GLORY BROWN…'); render(); }),
  vfClave: guard(async () => { if (!confirm('¿Cambiar la contraseña del panel? La anterior dejará de servir.')) return; VS = await api('/api/viral/nueva-clave', {}); toast('🔐 Contraseña cambiada'); render(); }),
  vfEscenas: guard(async () => { VS = await api('/api/viral/escenas', {}); toast('🏞️ Pintando los escenarios de los juegos…'); render(); }),
  vfVocesIdiomas: guard(async () => { VS = await api('/api/viral/voces-idiomas', {}); toast('🌍 Grabando voces en 6 idiomas (déjalo trabajando)…'); render(); }),
  vfVocesTodas: guard(async () => { VS = await api('/api/viral/voces-todas', {}); toast('🎙️ Grabando voces naturales para todos los juegos…'); render(); }),
  vfVoces: guard(async () => { VS = await api('/api/viral/voces-glory', {}); toast('🎙️ Grabando las voces de GLORY BROWN…'); render(); }),
  vfOn: guard(async () => { VS = await api('/api/viral/encender', {}); toast('Encendiendo la página…'); render(); }),
  vfOff: guard(async () => { if (!confirm('¿Apagar la página viral? Nadie podrá entrar mientras esté apagada.')) return; VS = await api('/api/viral/apagar', {}); render(); }),
  vfLink: el => { const u = VS.url + '/?' + (el.dataset.g ? 'g=' + el.dataset.g + '&' : '') + 'src=' + encodeURIComponent(($('#vf-src')?.value || 'fb').trim().replace(/\s+/g, '-').slice(0, 40)); navigator.clipboard.writeText(u).then(() => toast('Enlace copiado: ' + u)); },
  vfCopy: el => navigator.clipboard.writeText(el.dataset.u).then(() => toast('Dirección copiada')),
  vfDirSave: guard(async () => { const o = { url: $('#vf-url').value, email: $('#vf-mail').value }; if ($('#vf-tok').value.trim()) o.tokenTunel = $('#vf-tok').value; VS = await api('/api/viral/config', o); toast('Guardado ✓'); render(); }),
  vfTemp: guard(async () => { if (!confirm('¿Quitar la dirección fija y usar una temporal?')) return; VS = await api('/api/viral/config', { tokenTunel: '', url: '' }); render(); }),
  radarScan: guard(async el => { el.disabled = true; el.textContent = '📡 Buscando… (1 o 2 minutos)'; try { await api('/api/radar', { channelId: el.dataset.id }); toast('Radar actualizado'); } finally { await refresh(true); } }),
  radarJob: guard(async el => { await api('/api/jobs', { channelId: el.dataset.id, topics: el.dataset.t }); toast('Video agregado a la cola ✓'); await refresh(true); }),
  kit: guard(async el => {
    const j = S.jobs.find(x => x.id === el.dataset.id), box = $('#modalBox'); $('#modal').hidden = false;
    box.innerHTML = '<h2>📣 Kit para compartir en grupos</h2><p>Preparando textos…</p>';
    const k = await api('/api/kit', { id: j.id }), url = j.pub.facebook.url;
    box.innerHTML = `<h2>📣 Kit para compartir en grupos</h2>
      <p class="hint">Compártelo <b>tú</b>, en grupos donde ya participas y que aceptan este tipo de contenido. Usa un texto distinto en cada grupo y no más de 3 a 5 grupos al día.</p>
      ${k.textos.map((t, i) => copyBox('Texto ' + (i + 1), t + '\n\n' + url)).join('')}
      <p><b>Grupos que puedes buscar en Facebook:</b><br>${k.grupos.map(g => `<a href="https://www.facebook.com/search/groups/?q=${encodeURIComponent(g)}" target="_blank">${esc(g)}</a>`).join(' · ')}</p>
      <ul class="hint">${k.consejos.map(c => `<li>${esc(c)}</li>`).join('')}</ul>
      <div class="btns"><a class="b" href="https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}" target="_blank" style="text-decoration:none">Abrir Facebook para compartir</a><button class="b ghost" data-act="closeModal">Cerrar</button></div>`;
  }),
  pub: guard(async el => {
    const id = el.dataset.id, ps = el.dataset.p.split(','), j = S.jobs.find(x => x.id === id), c = S.channels.find(x => x.id === j?.channelId) || {};
    if (ps.includes('tiktok')) {
      const tt = j.seo?.tiktok || {};
      try { await navigator.clipboard.writeText((tt.caption || '') + '\n\n' + tagLine(tt.hashtags)); } catch (e) {}
      const a = document.createElement('a'); a.href = `/files/videos/${j.result.dir}/${j.result.files.social}`; a.download = fname(j, 'tiktok'); document.body.appendChild(a); a.click(); a.remove();
      window.open('https://www.tiktok.com/upload', '_blank');
      if (!confirm('TikTok no deja publicar automático sin su aprobación, así que:\n1) Ya se descargó el video.\n2) El texto con hashtags ya está copiado (pégalo con Ctrl+V).\n3) Se abrió TikTok para subirlo.\n\n¿Lo marco como subido a TikTok?' + (ps.length > 1 ? '\n(Las otras redes se publican igual.)' : ''))) { if (ps.length === 1) return; ps.splice(ps.indexOf('tiktok'), 1); }
    }
    if (!ps.length) return;
    el.disabled = true; el.textContent = '⏳ Publicando…';
    try { const r = await api('/api/job/action', { id, action: 'publicar', plats: ps }); if (r.fallo.length) alert('Publicado: ' + (r.hecho.join(', ') || 'nada') + '\n\nNo se pudo:\n' + r.fallo.join('\n')); else toast('✓ ' + r.hecho.join(', ')); }
    finally { await refresh(true); }
  }),
  seoTodos: guard(async () => { if (!confirm('¿Mejorar el SEO de todos los videos que aún no tienen puntaje? Los que ya están en YouTube se actualizan allí. Tarda unos segundos por video.')) return; const r = await api('/api/seo/todos', {}); toast(`Mejorando ${r.total} videos en segundo plano`); await refresh(true); }),
  job: guard(async el => {
    const a = el.dataset.a;
    if (a === 'delete' && !confirm('¿Eliminar este video y sus archivos?')) return;
    if (a === 'seo') { el.disabled = true; el.textContent = '🔎 Buscando lo que la gente escribe…'; try { const r = await api('/api/job/action', { id: el.dataset.id, action: 'seo' }); toast(`SEO mejorado: ${r.nota}/100${r.youtube ? ' · actualizado en YouTube' : ''}`); } finally { await refresh(true); } return; }
    await api('/api/job/action', { id: el.dataset.id, action: a === 'redoNew' ? 'redo' : a, newTopic: a === 'redoNew' });
    toast({ approve: 'Aprobado. Ahora prográmalo.', scheduled: 'Marcado como programado', published: '¡Publicado!', redo: 'Rehaciendo…', redoNew: 'Rehaciendo con otro tema…', delete: 'Eliminado' }[a]);
    await refresh(true);
  }),
  copy: el => { const box = el.parentElement, txt = [...box.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent).join(''); navigator.clipboard.writeText(txt).then(() => { el.textContent = '¡Listo!'; setTimeout(() => el.textContent = 'Copiar', 1200); }, () => alert('No se pudo copiar')); },
  quick: el => { $('#chatIn').value = el.dataset.q + (el.dataset.q.endsWith(':') ? '\n' : ''); $('#chatIn').focus(); },
  clearChat: () => { chatMsgs = []; store.set('chat', chatMsgs); render(); },
  send: guard(async () => {
    let t = $('#chatIn').value.trim(); if (chatBusy) return;
    if (chatAdj.some(a => a.subiendo)) return toast('Espera a que terminen de subir los archivos');
    if (!t && !chatAdj.length) return;
    const adj = chatAdj.map(({ subiendo, ...a }) => a); chatAdj = [];
    if (!t) t = adj.some(a => a.tipo !== 'texto') ? 'Analiza esto y dime qué ves y cómo lo puedo aprovechar para mis canales.' : 'Analiza este archivo.';
    chatMsgs.push({ role: 'user', content: t, ...(adj.length ? { adj } : {}) }); chatBusy = true; render();
    const m = { role: 'assistant', content: '' };
    const t0 = Date.now(), tick = setInterval(() => { const el = $('#thinking'); if (el) el.textContent = `Pensando… ${Math.round((Date.now() - t0) / 1000)} s`; }, 1000);
    try {
      const r = await fetch('/api/chat', { method: 'POST', headers: { 'x-sf': '1', 'content-type': 'application/json' }, body: JSON.stringify({ messages: chatMsgs }) });
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || 'Error ' + r.status);
      chatMsgs.push(m); render();
      const rd = r.body.getReader(), dec = new TextDecoder();
      for (;;) {
        const { done, value } = await rd.read(); if (done) break;
        m.content += dec.decode(value, { stream: true });
        const el = document.querySelector('.msg.live');
        if (el) { el.innerHTML = md(m.content); const box = $('.msgs'); box.scrollTop = box.scrollHeight; } else if (tab === 'chat') render();
      }
    } catch (e) { if (!chatMsgs.includes(m)) chatMsgs.push(m); m.content += '⚠ ' + e.message; }
    finally { clearInterval(tick); chatBusy = false; store.set('chat', chatMsgs.slice(-60)); if (tab === 'chat') render(); }
  }),
  saveKeys: guard(async () => { const o = {}; document.querySelectorAll('[data-key]').forEach(i => { const v = i.value.trim(); if (!v) return; o[i.dataset.key] = i.dataset.multi ? v.split(/[\s,;]+/).map(s => s.trim()).filter(Boolean).join(',') : v; }); if (!Object.keys(o).length) return toast('No pegaste ninguna clave nueva'); await api('/api/keys', o); const g = o.GEMINI_API_KEY ? o.GEMINI_API_KEY.split(',').filter(Boolean).length : 0; toast(g > 1 ? `✅ Claves guardadas · ${g} de Gemini listas para rotar` : 'Claves guardadas'); await refresh(true); }),
  mv: guard(async el => { const e = [...S.settings.engines], i = +el.dataset.i, j = i + +el.dataset.d; if (j < 0 || j >= e.length) return; [e[i], e[j]] = [e[j], e[i]]; await api('/api/settings', { engines: e }); await refresh(true); }),
  testEng: guard(async el => { const p = el.dataset.p, out = $('#' + (el.dataset.out || 'test-' + p)); out.textContent = 'Probando… (puede tardar hasta 2 minutos)'; if (p === 'omniroute') OMprueba = { ok: true, txt: '⏳ Probando… (puede tardar hasta 2 minutos)' }; const r = await api('/api/engine/test', { provider: p }); out.textContent = (r.ok ? '✓ ' : '✗ ') + r.msg; out.style.color = r.ok ? 'var(--brand)' : 'var(--bad)'; if (p === 'omniroute') { OMprueba = { ok: r.ok, txt: (r.ok ? '✓ ' : '✗ ') + r.msg }; if (tab === 'ajustes') render(); } }),
  loadModels: guard(async el => { const p = el.dataset.p, sel = document.querySelector(`[data-model="${p}"]`), r = await api('/api/engine/models', { provider: p }); const cur = S.settings.models[p] || ''; sel.innerHTML = `<option value="">Automático (${esc(r.auto)})</option>` + r.models.map(m => `<option ${m === cur ? 'selected' : ''}>${esc(m)}</option>`).join(''); toast(r.models.length + ' modelos disponibles'); }),
  omni: guard(async el => { el.disabled = true; OM = await api('/api/omniroute', { accion: el.dataset.a }); toast(el.dataset.a === 'claves' ? '🔗 Conectando tus claves en OmniRoute…' : el.dataset.a === 'instalar' ? '⬇ Instalando OmniRoute… (2 a 5 minutos)' : el.dataset.a === 'encender' ? '▶ Encendiendo OmniRoute…' : '⏸ Apagado'); render(); setTimeout(loadOM, 4000); }),
  clipSubir: guard(async el => { const fs_ = [...($('#e-clipfile')?.files || [])]; if (!fs_.length) throw new Error('Elige uno o más videos'); if (!edit?.id) throw new Error('Guarda el canal primero');
    readChannel(); await api('/api/channel', edit); el.disabled = true; const nom = $('#e-clipnom').value.trim();
    try { for (const [k, f] of fs_.entries()) { $('#e-clipest').textContent = `Subiendo y preparando ${k + 1} de ${fs_.length}… (puede tardar)`; await uploadFile(f, { kind: 'clip', channel: edit.id, nombre: nom ? (fs_.length > 1 ? nom + ' ' + (k + 1) : nom) : f.name }); } }
    finally { el.disabled = false; }
    await refresh(); edit = JSON.parse(JSON.stringify(S.channels.find(c => c.id === edit.id))); drawChannel(); toast('🎮 Clips listos'); }),
  clipBorrar: guard(async el => { if (!confirm('¿Borrar este clip?')) return; await api('/api/channel/clip/delete', { channel: edit.id, id: el.dataset.id }); await refresh(); edit = JSON.parse(JSON.stringify(S.channels.find(c => c.id === edit.id))); drawChannel(); }),
  saveModels: guard(async () => { const m = {}; document.querySelectorAll('[data-model]').forEach(s => { if (s.value) m[s.dataset.model] = s.value; }); await api('/api/settings', { models: m }); toast('Guardado'); await refresh(true); }),
  saveSettings: guard(async () => { await api('/api/settings', { motion: $('#set-motion')?.value, guionPro: $('#set-guionpro')?.checked, subsAnimados: $('#set-subsanim')?.checked, agenda: $('#set-agenda').checked, autoVolume: $('#set-autovol').checked, videosPerDay: $('#set-vpd').value, nightly: { enabled: $('#set-night').checked, time: $('#set-time').value }, factCheck: $('#set-fc').checked, karaoke: $('#set-kar').checked, whisperModel: $('#set-wm').value, continuous: $('#set-cont').checked, bufferDays: $('#set-buf').value, ytDailyMax: $('#set-ytmax').value, review: $('#set-rev').checked, critic: $('#set-critic').checked, waitAiImages: $('#set-waitimg').checked, seoPro: $('#set-seopro').checked, cloneSlow: $('#set-cloneslow').checked, naturalVoice: $('#set-natural').checked, reserveGemini: $('#set-reserve').checked, autoClean: $('#set-clean')?.checked, checkImages: $('#set-cimg').checked, minNota: $('#set-minnota').value }); toast('Ajustes guardados'); await refresh(true); }),
};

Object.assign(ACT, {
  clearManual: () => { if (confirm('¿Borrar todo lo aprendido de este canal?')) { edit.manual = []; readChannel(); edit.manual = []; drawChannel(); toast('Se borrará al guardar el canal'); } },
  cmFilter: el => { cmFilter = el.dataset.f; render(); },
  cmCheck: guard(async () => { await api('/api/comments/check', {}); toast('Buscando comentarios… tarda un momento'); setTimeout(() => loadComments(true), 8000); }),
  cmSend: guard(async el => { const id = el.dataset.id; el.disabled = true; await api('/api/comments/action', { id, act: 'send', text: document.getElementById('cm-' + id).value }); toast('Respuesta publicada ✓'); await loadComments(true); }),
  cmRedo: guard(async el => { el.disabled = true; await api('/api/comments/action', { id: el.dataset.id, act: 'redo' }); await loadComments(true); }),
  cmIgnore: guard(async el => { await api('/api/comments/action', { id: el.dataset.id, act: 'ignore' }); await loadComments(true); }),
  cmIdeaNo: guard(async el => { await api('/api/comments/action', { id: el.dataset.id, act: 'idea_done' }); await loadComments(true); }),
  cmIdea: guard(async el => { const x = CM.items.find(i => i.id === el.dataset.id); await api('/api/jobs', { channelId: x.chId, topics: x.idea }); await api('/api/comments/action', { id: x.id, act: 'idea_done' }); toast('Video agregado a la cola ✓'); await loadComments(true); }),
});

Object.assign(ACT, {
  actBuscar: guard(async el => { el.disabled = true; try { const r = await api('/api/actualizar/buscar', {}); toast(r.nueva ? '¡Hay una mejora nueva: v' + r.nueva + '!' : r.error || 'Ya tienes la última versión ✓'); await refresh(true); } finally { el.disabled = false; } }),
  actInstalar: guard(async el => { if (!confirm('¿Instalar la mejora? ShortForge se reiniciará solo al terminar (si tu internet es lento, la descarga puede tardar unos minutos).')) return; el.disabled = true; el.textContent = 'Preparando…';
    const antes = S.act?.version, r = await api('/api/actualizar/instalar', {}), meta = r.version, t0 = Date.now(); let cayo = false;
    const mirar = async () => { let s = null; try { s = await api('/api/actualizar'); } catch (e) {}
      if (s && s.version && s.version !== antes) { toast('✅ ShortForge actualizado a la v' + s.version); return setTimeout(() => location.reload(), 1500); }
      if (s && cayo && !s.instalando && s.version === antes) { el.disabled = false; el.textContent = '⬇ Instalar la mejora'; return alert('ShortForge se reinició pero la mejora no terminó de instalarse.' + (s.error ? '\n' + s.error : '') + '\nVuelve a pulsar «Instalar la mejora».'); }
      if (s && s.error && !s.instalando) { el.disabled = false; el.textContent = '⬇ Instalar la mejora'; return alert('No se pudo actualizar: ' + s.error + '\nVuelve a intentarlo en unos minutos.'); }
      if (s && s.instalando) el.textContent = s.fase === 'Descargando' ? `Descargando… ${(s.bajado / 1e6).toFixed(1)}${s.total ? ' de ' + (s.total / 1e6).toFixed(1) : ''} MB` : (s.fase || 'Instalando') + '…';
      else if (!s) { cayo = true; el.textContent = 'Reiniciando…'; }
      if (Date.now() - t0 < 50 * 60000) setTimeout(mirar, 3000); else { el.disabled = false; el.textContent = '⬇ Instalar la mejora'; } };
    toast('Descargando la mejora v' + meta + '…'); setTimeout(mirar, 2000); }),
  reporte: guard(async () => { const r = await api('/api/reporte', {}); const a = document.createElement('a'); a.href = r.url; a.download = r.name; a.click(); $('#mant-out').textContent = '✓ Reporte descargado (' + r.name + '). Mándamelo: no tiene ninguna clave.'; }),
  revMotores: guard(async el => { el.disabled = true; $('#mant-out').textContent = 'Probando todos los motores… (1 a 2 minutos)'; try { const r = await api('/api/motores/revisar', {}); const e = Object.entries(r.engines); $('#mant-out').innerHTML = e.map(([p, x]) => `${x.ok ? '✅' : '❌'} ${esc(S.providers[p]?.label || p)}: ${esc(x.msg)}`).join('<br>'); await refresh(); } finally { el.disabled = false; } }),
  limpiar: guard(async () => { const r = await api('/api/limpiar', {}); $('#mant-out').textContent = `✓ Limpieza lista: ${r.liberadoMB} MB liberados${r.videosBorrados ? `, ${r.videosBorrados} videos publicados hace más de 30 días` : ''}.`; await refresh(true); }),
});
Object.assign(ACT, {
  playPreset: guard(async el => {
    const old = el.textContent; el.disabled = true; el.textContent = 'Generando…';
    try { const r = await api('/api/voice/preview', { preset: el.dataset.p, text: el.dataset.t }); new Audio(r.url).play(); }
    finally { el.disabled = false; el.textContent = old; }
  }),
});
Object.assign(ACT, {
  brainRun: guard(async el => { await api('/api/brain/run', { channelId: el.dataset.id || '' }); toast('El Cerebro está analizando… vuelve en unos minutos'); setTimeout(() => loadBrain(true), 6000); }),
  brainReload: guard(async () => { await loadBrain(true); }),
  communityNew: guard(async el => { el.disabled = true; toast('Creando publicación…'); await api('/api/community/new', { channelId: el.dataset.id }); await refresh(true); await loadBrain(true); }),
  tgDetect: guard(async () => { const r = await api('/api/telegram/detect', {}); toast('Telegram conectado: ' + r.name); await refresh(true); }),
  tgTest: guard(async () => { await api('/api/telegram/test', {}); toast('Mensaje de prueba enviado'); }),
});

Object.assign(ACT, {
  dsCrear: guard(async el => { const id = el.dataset.id; el.disabled = true; const r = await api('/api/desarmar/crear', { id, channelId: $('#dsc-' + id).value, modo: $('#dsm-' + id).value, count: $('#dsn-' + id).value, notas: $('#dsi-' + id).value }); toast(`${r.n} video(s) en la cola ✓ (míralos en Videos)`); el.disabled = false; await refresh(true); }),
  dsIdeas: guard(async el => { const id = el.dataset.id; el.disabled = true; el.textContent = '💡 Pensando ideas…'; try { await api('/api/desarmar/ideas', { id, channelId: $('#dsc-' + id).value }); await loadDS(true); } finally { el.disabled = false; } }),
  dsIdea: guard(async el => { const d = DS.find(x => x.id === el.dataset.id), x = d?.ideas?.[el.dataset.ch]?.[+el.dataset.k]; if (!x) return; el.disabled = true;
    await api('/api/desarmar/crear', { id: d.id, channelId: el.dataset.ch, modo: 'otro', count: 1, notas: `Haz ESTA idea: «${x.titulo}». ${x.idea} Gancho: ${x.gancho}. Conserva de la referencia: ${x.conserva.join('; ')}. Cambia: ${x.cambia.join('; ')}.` });
    toast('Video en la cola ✓ (míralo en Videos)'); el.textContent = '✓ En la cola'; await refresh(true); }),
  dsRetry: guard(async el => { await api('/api/desarmar/reintentar', { id: el.dataset.id }); toast('Reintentando…'); await loadDS(true); }),
  dsBorrar: guard(async el => { if (!confirm('¿Eliminar este análisis?')) return; await api('/api/desarmar/borrar', { id: el.dataset.id }); await loadDS(true); }),
  rpPlay: guard(async el => { readChannel(); const r = edit.reparto[+el.dataset.i]; const old = el.textContent; el.textContent = '…'; try { const x = await api('/api/voice/preview', { preset: r.preset, voice: r.voice, who: r.nombre, text: `¡Hola! Soy ${r.nombre}. ¿Te gusta cómo sueno?` }); new Audio(x.url).play(); } finally { el.textContent = old; } }),
  rpDel: el => { readChannel(); edit.reparto.splice(+el.dataset.i, 1); drawChannel(); },
});

Object.assign(ACT, {
  vzPlay: guard(async el => {
    const sel = document.querySelector(`[data-vz="${el.dataset.job}"][data-vn="${CSS.escape(el.dataset.vn)}"]`);
    const old = el.textContent; el.disabled = true; el.textContent = 'Generando…';
    try { const x = await api('/api/voice/preview', { ...(sel.value.startsWith('clon:') ? { voice: sel.value } : { preset: sel.value }), who: el.dataset.vn, text: `¡Hola! Soy ${el.dataset.vn}. ¿Te gusta cómo sueno en este video?` }); new Audio(x.url).play(); }
    finally { el.disabled = false; el.textContent = old; }
  }),
  vzApply: guard(async el => {
    const voces = {}; document.querySelectorAll(`[data-vz="${el.dataset.id}"]`).forEach(s => voces[s.dataset.vn] = s.value);
    el.disabled = true; await api('/api/job/action', { id: el.dataset.id, action: 'revoice', voces });
    toast('Rehaciendo con las voces elegidas… (mismo guion e imágenes)'); await refresh(true);
  }),
});

// Propuesta de clonar las voces detectadas en un video reeditado (tú autorizas).
const vozPropuesta = j => j.vozPregunta !== 'pendiente' || !(j.vozGrupos || []).length ? '' : `<div class="card" style="margin:10px 0 0;padding:12px;border:2px solid var(--brand,#15803d)"><b>🎤 ¿Quieres clonar estas voces?</b> <span class="hint">Encontré ${j.vozGrupos.length} voz(ces) en «${esc(j.title || '')}». Marca las que quieras sumar a Mis voces.</span>
  ${j.vozGrupos.map(g => `<div class="row" style="align-items:center;margin-top:6px"><label style="font-weight:400"><input type="checkbox" data-pg="${j.id}" data-gid="${g.id}" ${g.parecidaA.length ? '' : 'checked'}> Voz ${esc(g.tipo)} (${g.gender === 'F' ? 'mujer/aguda' : 'hombre/grave'}, ${g.dur} s)${g.parecidaA.length ? ` <span class="chip st-error">parecida a: ${g.parecidaA.map(esc).join(', ')}</span>` : ''}</label>
   <input data-pgn="${j.id}-${g.id}" placeholder="Nombre (ej: Ajo, Limón)" style="max-width:220px"><button class="b ghost sm" data-act="pgPlay" data-job="${j.id}" data-gid="${g.id}">▶ Escuchar</button></div>`).join('')}
  <label style="font-weight:400;margin-top:6px"><input type="checkbox" id="pgok-${j.id}"><small>Confirmo que son voces mías, con permiso o sintéticas que mi plan me deja usar (no imitaciones de famosos).</small></label>
  <div class="btns"><button class="b sm" data-act="pgYes" data-job="${j.id}">Sí, clonar las marcadas</button><button class="b ghost sm" data-act="pgNo" data-job="${j.id}">No, gracias</button></div></div>`;
Object.assign(ACT, {
  vzBuscar: guard(async el => { el.disabled = true; el.textContent = 'Escuchando el video… (1-2 min)'; try { const r = await api('/api/voices/buscar', { jobId: el.dataset.id }); toast(`Encontré ${r.n} voz(ces): decide arriba si las clonas`); await refresh(true); } finally { el.disabled = false; el.textContent = '🔎 Buscar voces para clonar'; } }),
  pjPlay: guard(async el => {
    const sel = document.querySelector(`[data-pj="${el.dataset.job}"][data-vn="${CSS.escape(el.dataset.vn)}"]`);
    const old = el.textContent; el.disabled = true; el.textContent = 'Generando…';
    try { const x = await api('/api/voice/preview', { ...(sel.value.startsWith('clon:') ? { voice: sel.value } : { preset: sel.value }), who: el.dataset.vn, text: `¡Hola! Soy ${el.dataset.vn}. ¿Te gusta cómo sueno?` }); new Audio(x.url).play(); }
    finally { el.disabled = false; el.textContent = old; }
  }),
  pjDub: guard(async el => {
    const voces = {}; document.querySelectorAll(`[data-pj="${el.dataset.id}"]`).forEach(s => voces[s.dataset.vn] = s.value);
    el.disabled = true; await api('/api/job/action', { id: el.dataset.id, action: 'dubWith', voces });
    toast('Dando voz a los personajes… (mismo video, voces nuevas)'); await refresh(true);
  }),
  pgPlay: guard(async el => { const x = await api('/api/voices/propuesta/muestra', { jobId: el.dataset.job, gid: el.dataset.gid }); new Audio(x.url).play(); }),
  pgNo: guard(async el => { await api('/api/voices/propuesta', { jobId: el.dataset.job, no: true }); await refresh(true); }),
  pgYes: guard(async el => {
    const id = el.dataset.job, grupos = [...document.querySelectorAll(`[data-pg="${id}"]:checked`)].map(c => ({ id: +c.dataset.gid, name: (document.querySelector(`[data-pgn="${id}-${c.dataset.gid}"]`) || {}).value || '' }));
    if (!grupos.length) return toast('Marca al menos una voz');
    el.disabled = true; el.textContent = 'Clonando…';
    try { const r = await api('/api/voices/propuesta', { jobId: id, grupos, consent: $('#pgok-' + id).checked }); toast(`${r.n} voz(ces) guardadas en Voces → Mis voces ✓`); await refresh(true); }
    finally { el.disabled = false; el.textContent = 'Sí, clonar las marcadas'; }
  }),
});

// Opciones de sonido de fondo (se usan antes y después de reeditar).
function fondoOpciones(id, f, conOriginal) {
  const grupos = {}; (FD?.items || []).forEach(x => (grupos[x.grupo] = grupos[x.grupo] || []).push(x));
  const vol = f.modo === 'ajustar' ? Math.round((f.vol || 1) * 100) : Math.round((f.vol || 0.32) * 100);
  return `<div style="display:flex;flex-wrap:wrap;gap:14px;margin:8px 0">
      <label style="font-weight:400"><input type="radio" name="fm-${id}" value="original" ${!f.modo || f.modo === 'original' ? 'checked' : ''}> Mantener como está</label>
      ${conOriginal ? `<label style="font-weight:400"><input type="radio" name="fm-${id}" value="ajustar" ${f.modo === 'ajustar' ? 'checked' : ''}> Mantener el fondo original con otro volumen</label>` : ''}
      <label style="font-weight:400"><input type="radio" name="fm-${id}" value="quitar" ${f.modo === 'quitar' ? 'checked' : ''}> Quitar el fondo (solo voces)</label>
      <label style="font-weight:400"><input type="radio" name="fm-${id}" value="cambiar" ${f.modo === 'cambiar' ? 'checked' : ''}> Cambiar por otro</label></div>
    <div class="row" style="align-items:end">${FD?.items?.length ? `<label>Fondo nuevo (si eliges cambiar)<select id="fs-${id}">${Object.entries(grupos).map(([g, xs]) => `<optgroup label="${esc(g)}">${xs.map(x => `<option value="${x.id}" data-url="${esc(x.url)}">${esc(x.nombre)}</option>`).join('')}</optgroup>`).join('')}</select></label><div class="btns" style="margin:0"><button class="b ghost sm" data-act="fPlay" data-id="${id}">▶ Escuchar</button></div>` : '<p class="hint">Sin música en tu biblioteca: Ajustes → Biblioteca de sonidos → Descargar.</p>'}
      <label>Volumen del fondo <small id="fvv-${id}">${vol}%</small><input type="range" id="fv-${id}" min="0" max="200" value="${vol}" oninput="document.getElementById('fvv-${id}').textContent=this.value+'%'"><small class="hint">Original: 100% = igual que ahora; más = más fuerte. Música nueva: 30% es lo normal.</small></label></div>`;
}
const fondoLeer = id => { const modo = document.querySelector(`input[name="fm-${id}"]:checked`)?.value || 'original', v = (+$('#fv-' + id)?.value || 0) / 100; return { modo, id: $('#fs-' + id)?.value, vol: modo === 'ajustar' ? v : Math.min(0.7, Math.max(0.05, v)) }; };
// Antes de reeditar: fotos de los personajes, su lista de voces y el sonido de fondo.
function eligeBox(j) {
  if (!FD) { loadFondos().catch(() => {}); }
  const p = j.pre;
  return `<div class="card" style="margin:10px 0 0;padding:12px;border:2px solid var(--brand,#15803d)"><b>🎭 ¿Qué voz le pones a cada ${p.nuevo ? 'uno que habla' : 'personaje'}?</b> <span class="hint">Elige y luego pulsa "${p.nuevo ? 'Crear el video' : 'Reeditar con esto'}". ${esc(p.descripcion || '')} Si no eliges en 12 horas, sigue solo con las sugeridas.</span>
    ${p.nuevo ? '' : p.teniaVoces ? `<label style="font-weight:400;margin-top:6px"><input type="checkbox" id="eo-${j.id}"> Mantener las voces originales del video (no cambiar nada de las voces)</label>` : '<p class="hint">Este video no tiene voces: la IA les escribirá sus diálogos con las voces que elijas.</p>'}
    <div style="display:flex;flex-wrap:wrap;gap:12px;margin-top:8px">${p.personajes.map(c => `<div style="width:170px;background:var(--soft,#f5f5f4);border-radius:12px;padding:8px">
      ${c.img ? `<img src="${esc(c.img)}" style="width:100%;height:150px;object-fit:cover;border-radius:8px;background:#ddd" onerror="this.style.visibility='hidden'">` : `<div style="width:100%;height:150px;border-radius:8px;background:#e7e5e4;display:grid;place-items:center;font-size:48px">${c.nombre === 'Narrador' ? '🎙️' : '🎭'}</div>`}
      <b style="display:block;margin:6px 0 2px">${esc(c.nombre)}</b><small class="hint" style="display:block;min-height:30px">${esc(c.descripcion)}</small>
      <select data-pre="${j.id}" data-vn="${esc(c.nombre)}" style="width:100%">${presetOptions(c.sugerida, false, true).replace('<option value="" ', '<option value="hombre" ')}</select>
      <button class="b ghost sm" style="margin-top:6px;width:100%" data-act="preePlay" data-job="${j.id}" data-vn="${esc(c.nombre)}">▶ Escuchar</button></div>`).join('')}</div>
    <details style="margin-top:8px"><summary><b>🎵 Sonido de fondo</b> <span class="hint">(opcional)</span></summary>${fondoOpciones(j.id, {}, p.audio)}</details>
    <p class="hint" id="pe-${j.id}" style="color:var(--bad);font-weight:600"></p>
    <div class="btns"><button class="b big" data-act="preGo" data-id="${j.id}">✅ ${p.nuevo ? 'Crear el video con estas voces' : 'Reeditar con esto'}</button><button class="b ghost sm" data-act="preSkip" data-id="${j.id}">${p.nuevo ? 'Seguir con las sugeridas' : 'Saltar (reeditar sin cambiar voces)'}</button></div></div>`;
}
Object.assign(ACT, {
  preePlay: guard(async el => {
    const sel = document.querySelector(`[data-pre="${el.dataset.job}"][data-vn="${CSS.escape(el.dataset.vn)}"]`);
    const old = el.textContent; el.disabled = true; el.textContent = 'Generando…';
    try { const x = await api('/api/voice/preview', { ...(sel.value.startsWith('clon:') ? { voice: sel.value } : { preset: sel.value }), who: el.dataset.vn, text: `¡Hola! Soy ${el.dataset.vn}. ¿Te gusta cómo sueno?` }); new Audio(x.url).play(); }
    finally { el.disabled = false; el.textContent = old; }
  }),
  preGo: async el => {
    const id = el.dataset.id, voces = {}, out = $('#pe-' + id); document.querySelectorAll(`[data-pre="${id}"]`).forEach(s => voces[s.dataset.vn] = s.value);
    const old = el.textContent; el.disabled = true; el.textContent = 'Enviando…'; if (fAudio) fAudio.pause(); if (out) out.textContent = '';
    try { await api('/api/job/action', { id, action: 'elegido', voces, original: !!$('#eo-' + id)?.checked, fondo: fondoLeer(id) }); toast('¡Listo! Reeditando con tus voces…'); await refresh(true); }
    catch (e) { if (out) out.textContent = '⚠ ' + e.message; toast(e.message); }
    finally { el.disabled = false; el.textContent = old; }
  },
  preSkip: guard(async el => { await api('/api/job/action', { id: el.dataset.id, action: 'saltarVoces' }); toast('Sigo con las voces sugeridas'); await refresh(true); }),
});

// ---------- Sonido de fondo de cada video ----------
let FD = null;
async function loadFondos() { FD = await api('/api/fondos'); if (tab === 'videos') render(); }
const FONDO_TXT = { 'original ajustado': 'el fondo original con tu volumen', original: 'el audio original del video', música: 'música de la biblioteca', cambiado: 'el fondo que elegiste', quitado: 'sin fondo (solo voces)', ninguno: 'sin sonido de fondo' };
function fondoBox(j) {
  if (!FD) { loadFondos().catch(() => {}); return ''; }
  const r = j.result, f = j.fondo || {}, grupos = {};
  FD.items.forEach(x => (grupos[x.grupo] = grupos[x.grupo] || []).push(x));
  const cur = r.fondo || 'música';
  return `<details class="voces" style="margin-top:8px" ${j.kind === 'reedit' && j.status === 'revisar' && cur === 'original' && r.teniaVoces ? 'open' : ''}><summary><b>🎵 Sonido de fondo</b> <span class="hint">(ahora: ${esc(FONDO_TXT[cur] || cur)}) — ¿lo quitas o lo cambias?</span></summary>
    ${fondoOpciones(j.id, f, j.kind === 'reedit' && /original/.test(cur))}
    ${j.kind === 'reedit' && cur === 'original' && !FD.demucs ? '<p class="hint" style="color:var(--bad)">Para quitar el fondo de tu audio original falta <b>Demucs</b>: ejecuta instalar_ia_local.bat otra vez.</p>' : ''}
    <div class="btns"><button class="b sm" data-act="fApply" data-id="${j.id}">🎵 Aplicar fondo</button><span class="hint" style="align-self:center">Mismo video y mismas voces; solo cambia el fondo.</span></div></details>${coberturasBox(j.id)}`;
}
// 🔲 Tapar logos y marcas (difuminar, tapar con color o con una imagen). Coordenadas en % → el render las convierte.
const COB_SZ = { chico: { w: 14, h: 7 }, medio: { w: 22, h: 11 }, grande: { w: 32, h: 16 } };
function cobPos(z, w, h) { const m = 3; if (z === 'si') return { x: m, y: m }; if (z === 'sd') return { x: 100 - m - w, y: m }; if (z === 'ii') return { x: m, y: 100 - m - h }; if (z === 'id') return { x: 100 - m - w, y: 100 - m - h }; return { x: 50 - w / 2, y: 50 - h / 2 }; }
const cobImg = f => new Promise(res => { const rd = new FileReader(); rd.onload = () => { const im = new Image(); im.onload = () => { const mx = 600, sc = Math.min(1, mx / Math.max(im.width, im.height)); const cv = document.createElement('canvas'); cv.width = Math.round(im.width * sc); cv.height = Math.round(im.height * sc); cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height); res(cv.toDataURL('image/png')); }; im.onerror = () => res(null); im.src = rd.result; }; rd.onerror = () => res(null); rd.readAsDataURL(f); });
function filaCobHTML() { return `<div class="cobfila row" style="gap:6px;align-items:center;margin:6px 0;flex-wrap:wrap">
<select class="cob-zona"><option value="sd">↗ Arriba derecha</option><option value="si">↖ Arriba izquierda</option><option value="id">↘ Abajo derecha</option><option value="ii">↙ Abajo izquierda</option><option value="c">⊙ Centro</option></select>
<select class="cob-sz"><option value="chico">Chico</option><option value="medio" selected>Mediano</option><option value="grande">Grande</option></select>
<select class="cob-tipo" onchange="this.parentNode.querySelector('.cob-img').hidden=this.value!=='img'"><option value="blur">Difuminar</option><option value="box-000000">Tapar negro</option><option value="box-ffffff">Tapar blanco</option><option value="img">Subir imagen</option></select>
<input type="file" class="cob-img" accept="image/png,image/jpeg,image/webp" hidden>
<button class="b ghost sm" data-act="cobDel">✕</button></div>`; }
function coberturasBox(id) { return `<details class="voces" style="margin-top:8px"><summary><b>🔲 Tapar logos y marcas</b> <span class="hint">(cubre marcas de agua o logos con derechos: difumina, tapa con color o pon tu imagen)</span></summary>
<div id="cob-${id}">${filaCobHTML()}</div>
<button class="b ghost sm" data-act="cobAdd" data-id="${id}">➕ Agregar otra</button>
<div class="btns" style="margin-top:8px"><button class="b sm" data-act="cobApply" data-id="${id}">🔲 Tapar y rehacer el video</button><span class="hint" style="align-self:center">Rehace el video cubriendo lo que marcaste.</span></div></details>`; }
async function coberturasLeer(id) { const box = document.getElementById('cob-' + id); if (!box) return []; const out = []; for (const r of [...box.querySelectorAll('.cobfila')]) { const z = r.querySelector('.cob-zona').value, sz = COB_SZ[r.querySelector('.cob-sz').value] || COB_SZ.medio, t = r.querySelector('.cob-tipo').value, p = cobPos(z, sz.w, sz.h); const cov = { x: p.x, y: p.y, w: sz.w, h: sz.h, desde: 0, hasta: 0 }; if (t.indexOf('box-') === 0) { cov.tipo = 'box'; cov.color = t.slice(4); } else if (t === 'img') { const f = r.querySelector('.cob-img').files[0]; if (f) { cov.tipo = 'img'; cov.img = await cobImg(f); } else cov.tipo = 'blur'; } else cov.tipo = 'blur'; out.push(cov); } return out; }
let fAudio = null;
Object.assign(ACT, {
  fPlay: el => { const sel = $('#fs-' + el.dataset.id), url = sel?.selectedOptions[0]?.dataset.url; if (!url) return; if (fAudio) fAudio.pause(); fAudio = new Audio(url); fAudio.volume = Math.min(1, (+$('#fv-' + el.dataset.id)?.value || 30) / 60); fAudio.play(); setTimeout(() => fAudio && fAudio.pause(), 15000); },
  fApply: guard(async el => {
    const id = el.dataset.id, modo = fondoLeer(id).modo;
    if (fAudio) fAudio.pause();
    el.disabled = true;
    const fl = fondoLeer(id);
    await api('/api/job/action', { id, action: 'refondo', modo: fl.modo, fondo: fl.id, vol: fl.vol, coberturas: await coberturasLeer(id) });
    toast(modo === 'quitar' ? 'Quitando el fondo… (separa la voz de la música)' : modo === 'cambiar' ? 'Cambiando el fondo…' : 'Rehaciendo con el fondo original…'); await refresh(true);
  }),
  cobAdd: el => { const box = document.getElementById('cob-' + el.dataset.id); if (box) box.insertAdjacentHTML('beforeend', filaCobHTML()); },
  cobDel: el => { const f = el.closest('.cobfila'); if (f) f.remove(); },
  cobApply: guard(async el => { const id = el.dataset.id, cobs = await coberturasLeer(id); if (!cobs.length) return toast('Agrega al menos una tapadita'); el.disabled = true; const fl = fondoLeer(id); await api('/api/job/action', { id, action: 'refondo', modo: fl.modo, fondo: fl.id, vol: fl.vol, coberturas: cobs }); toast('🔲 Tapando y rehaciendo el video…'); await refresh(true); }),
});

// ---------- Clonar voz desde un video reeditado ----------
async function openCloneModal(jobId) {
  const box = $('#modalBox'); $('#modal').hidden = false;
  box.innerHTML = '<h2>🎤 Clonar voz de este video</h2><p>Escuchando el video para encontrar las frases… (puede tardar 1 o 2 minutos)</p>';
  let fr;
  try { fr = (await api('/api/voices/fromvideo/frases', { jobId })).frases; }
  catch (e) { box.innerHTML = `<h2>🎤 Clonar voz</h2><p style="color:var(--bad)">${esc(e.message)}</p><div class="btns"><button class="b ghost" data-act="closeModal">Cerrar</button></div>`; return; }
  box.innerHTML = `<h2>🎤 Clonar voz de este video</h2>
   <p class="hint">Marca las frases de <b>UNA sola persona</b> (escúchalas con ▶). Junta de <b>15 a 30 segundos</b>. Si hablan varias, clona cada voz por separado. Funciona mejor con frases sin música fuerte de fondo.</p>
   <div style="max-height:320px;overflow:auto;border:1px solid var(--line,#e5e5e5);border-radius:10px;padding:6px">${fr.map((f, i) => `<label style="display:flex;gap:8px;align-items:center;padding:4px 2px;font-weight:400"><input type="checkbox" data-vf="${i}" data-d="${(f.fin - f.inicio).toFixed(2)}"><button class="b ghost sm" data-act="vfPlay" data-job="${jobId}" data-i="${i}">▶</button><span class="hint" style="min-width:70px">${f.inicio.toFixed(1)}–${f.fin.toFixed(1)} s</span><span>${esc(f.texto)}</span></label>`).join('')}</div>
   <p><b id="vf-total">0 s</b> elegidos (mínimo 10, ideal 15–30)</p>
   <div class="row"><label>Nombre de la voz<input id="vf-name" placeholder="Ej: Narrador de mis videos"></label><label>¿De quién es?<input id="vf-owner" placeholder="Ej: José (yo) / voz IA de mi plan"></label><label>Género<select id="vf-g"><option value="M">Hombre</option><option value="F">Mujer</option></select></label></div>
   <label style="font-weight:600"><input type="checkbox" id="vf-consent">Confirmo que es mi voz, la de alguien que me dio permiso, o una voz sintética que mi plan me permite usar. No es una imitación de una persona o personaje famoso.</label>
   <div class="btns"><button class="b" data-act="vfSave" data-job="${jobId}">Guardar en Mis voces</button><button class="b ghost" data-act="closeModal">Cancelar</button></div>`;
}
document.addEventListener('change', e => { if (e.target.id === 'df-red') document.querySelectorAll('.df-campos').forEach(d => d.hidden = d.dataset.red !== e.target.value); });
document.addEventListener('change', e => { if (e.target.dataset && e.target.dataset.vf !== undefined) { const t = [...document.querySelectorAll('[data-vf]:checked')].reduce((a, x) => a + +x.dataset.d, 0); const el = $('#vf-total'); if (el) el.textContent = t.toFixed(0) + ' s'; } });
Object.assign(ACT, {
  renVoice: guard(async el => { const n = prompt('Nuevo nombre de la voz (ej: Ajo, Limón, Narrador):', el.dataset.n); if (!n) return; await api('/api/voices/rename', { id: el.dataset.id, name: n }); toast('Nombre cambiado'); await refresh(true); }),
  cloneFromVideo: el => openCloneModal(el.dataset.id),
  vfPlay: guard(async el => { const x = await api('/api/voices/fromvideo/clip', { jobId: el.dataset.job, i: el.dataset.i }); new Audio(x.url).play(); }),
  vfSave: guard(async el => {
    const frases = [...document.querySelectorAll('[data-vf]:checked')].map(x => +x.dataset.vf);
    el.disabled = true;
    try { const r = await api('/api/voices/fromvideo/save', { jobId: el.dataset.job, frases, name: $('#vf-name').value, owner: $('#vf-owner').value, gender: $('#vf-g').value, consent: $('#vf-consent').checked }); $('#modal').hidden = true; toast(`Voz guardada en Voces → Mis voces (${r.seconds} s) ✓`); await refresh(true); }
    finally { el.disabled = false; }
  }),
});

document.addEventListener('click', e => {
  const n = e.target.closest('nav button'); if (n) { tab = n.dataset.tab; store.set('tab', tab); render(); return; }
  const ha = e.target.closest('[data-act-hora]'); if (ha) { e.preventDefault(); api('/api/job/action', { id: ha.dataset.id, action: 'hora', hora: '' }).then(() => { toast('Usará el horario del canal'); refresh(true); }); return; }
  const b = e.target.closest('[data-act]'); if (b && ACT[b.dataset.act]) { e.preventDefault(); ACT[b.dataset.act](b); }
  if (e.target.id === 'modal') { $('#modal').hidden = true; edit = null; }
});
document.addEventListener('change', guard(async e => {
  const t = e.target;
  if (t.dataset.actChange === 'reCh') { store.set('reCh', t.value); render(); return; }
  if (t.id === 're-files' && t.files.length) { await uploadVideos([...t.files]); return; }
  if (t.id === 'ds-files' && t.files.length) { await uploadDS([...t.files]); return; }
  if ((t.id === 'au-files' || t.id === 'au-dir') && t.files.length) { await uploadAudios([...t.files]); t.value = ''; return; }
  if (t.id === 'chatFile' && t.files.length) { await subirAdj(t.files); t.value = ''; return; }
  if (t.id === 'vf-dest') { VS = await api('/api/viral/ajustes', { destacado: t.checked }); toast(t.checked ? 'Tu último video será el destacado' : 'Desactivado'); return; }
  if (t.dataset.actChange === 'embAj') { if (t.id === 'emb-fb' && t.checked && !confirm('El Embajador publicará 1 post al día (el kit del día, en español) en tu página de Facebook. ¿Activar?')) { t.checked = false; return; } MD = await api('/api/mando/embajador', { fbAuto: $('#emb-fb').checked, hora: $('#emb-hora').value, shortsSemana: $('#emb-sh').value }); toast('🌍 Embajador actualizado'); render(); return; }
  if (['yvFb', 'yvAuto', 'yvYt', 'yvFbAuto', 'yvPer'].includes(t.dataset.actChange)) { const k = t.dataset.actChange, o = k === 'yvFb' ? { fbPageId: t.value } : k === 'yvAuto' ? { autoApprove: t.checked } : k === 'yvYt' ? { yt: t.checked } : k === 'yvFbAuto' ? { fb: t.checked } : { perDay: +t.value };
    if (k === 'yvAuto' && t.checked && !confirm('Los videos de Yupitok se aprobarán solos y saldrán sin que los revises. ¿Activar?')) { t.checked = false; return; }
    await api('/api/viral/yupitok', o); await refresh(true); toast('🎬 Guardado'); render(); return; }
  if (t.dataset.actChange === 'mkGasto') { MD = await api('/api/mando/campana', { gastoDe: t.dataset.id, gasto: t.value }); toast('💸 Gasto anotado'); render(); return; }
  if (t.dataset.actChange === 'embMision') { MD = await api('/api/mando/mision', { id: t.dataset.id, hecha: t.checked }); if (t.checked) toast('🎯 ¡Misión cumplida!'); render(); return; }
  if (t.dataset.actChange === 'radarCh') { store.set('radarCh', t.value); render(); return; }
  if (t.dataset.actChange === 'hora') { await api('/api/job/action', { id: t.dataset.id, action: 'hora', hora: t.value }); toast('Hora cambiada (hora Perú)'); await refresh(true); return; }
  if (t.dataset.actChange === 'canal') {
    const j = S.jobs.find(x => x.id === t.dataset.id), destino = t.options[t.selectedIndex].text;
    const pub = Object.values(j?.pub || {}).some(p => p.ok);
    if (!confirm(pub ? `Este video ya se publicó. ¿Hago una COPIA para "${destino}"? (el original se queda donde está)` : `¿Pasar este video al canal "${destino}"?\nOjo: el logo y la marca dentro del video son del canal anterior; si quieres los del nuevo, luego pulsa Rehacer.`)) { t.value = j.channelId; return; }
    const r = await api('/api/job/action', { id: t.dataset.id, action: 'canal', channelId: t.value });
    toast(r.copia ? 'Copia creada en ' + destino + ' (queda para Revisar)' : 'Video pasado a ' + destino); await refresh(true); return;
  }
  if (t.dataset.actChange === 'date') { await api('/api/job/action', { id: t.dataset.id, action: 'date', date: t.value }); toast('Fecha cambiada'); await refresh(true); }
  if (t.dataset.cup) { readChannel(); await api('/api/channel', edit); await uploadFile(t.files[0], { kind: t.dataset.cup, channel: edit.id, char: t.dataset.cid }); await refresh(); edit = JSON.parse(JSON.stringify(S.channels.find(c => c.id === edit.id))); drawChannel(); toast('Imagen subida'); }
}));
// 🧭 Command Center · chat del Director IA
Object.assign(ACT, {
  ptQuick: el => { const i = $('#ptIn'); if (i) { i.value = el.dataset.q || ''; i.focus(); } },
  ptAgente: el => { if (ptBusy) return; const a = el.dataset.a; if (!PT_AGENTES[a] || a === ptAgente) return; ptAgente = a; render(); const i = $('#ptIn'); if (i) i.focus(); },
  ptSend: guard(async () => {
    const el = $('#ptIn'); if (!el) return; const t = el.value.trim(); if (ptBusy || !t) return;
    ptMsgs.push({ role: 'user', content: t }); el.value = ''; ptBusy = true;
    const m = { role: 'assistant', content: '' }; ptMsgs.push(m); render();
    try {
      const r = await fetch('/api/profetok/director', { method: 'POST', headers: { 'x-sf': '1', 'content-type': 'application/json' }, body: JSON.stringify({ texto: t, agente: ptAgente }) });
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || 'Error ' + r.status);
      const rd = r.body.getReader(), dec = new TextDecoder();
      for (;;) {
        const { done, value } = await rd.read(); if (done) break;
        m.content += dec.decode(value, { stream: true });
        const live = document.querySelector('.ptmsg.live');
        if (live) { live.innerHTML = md(m.content); const box = $('#ptMsgs'); if (box) box.scrollTop = box.scrollHeight; } else if (tab === 'profetok') render();
      }
    } catch (e) { m.content += '⚠ ' + e.message; }
    finally { ptBusy = false; ptMsgs = ptMsgs.slice(-40); if (tab === 'profetok') render(); }
  })
});
document.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { if (e.target.id === 'chatIn') { e.preventDefault(); ACT.send(); } else if (e.target.id === 'ptIn') { e.preventDefault(); ACT.ptSend(); } } });

refresh(true).catch(e => { $('#main').innerHTML = `<div class="card">No se pudo conectar con el servidor. ¿Está abierta la ventana de ShortForge? (${esc(e.message)})</div>`; });
setInterval(() => refresh().catch(() => {}), 3000);

// ---- 🧠 Centro de IA: acciones ----
const leerImg = f => new Promise((ok, no) => { if (!f) return ok(null); if (f.size > 8e6) return no(new Error('La imagen pesa más de 8 MB')); const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => no(new Error('No se pudo leer la imagen')); r.readAsDataURL(f); });
Object.assign(ACT, {
  ciProbar: guard(async el => { el.disabled = true; el.textContent = '⏳ Probando…'; CI = await api('/api/centroia/probar', { id: el.dataset.id }); CIt = Date.now(); render(); }),
  ciOn: guard(async el => { await api('/api/centroia/motor', { id: el.dataset.id, on: el.dataset.on === '1' }); await cargarCI(); render(); }),
  ciGuardar: guard(async el => { const id = el.dataset.id, o = { id }; const v = x => document.getElementById(x + id);
    if (v('ciSp_')) o.space = v('ciSp_').value; if (v('ciUrl_')) o.url = v('ciUrl_').value; if (v('ciLim_')) o.limite = v('ciLim_').value; if (v('ciFl_') && v('ciFl_').value.trim()) o.flujo = v('ciFl_').value;
    await api('/api/centroia/motor', o); toast('✅ Guardado'); await api('/api/centroia/probar', { id }); await cargarCI(); render(); }),
  ciCrear: guard(async el => { const prompt = $('#ciPrompt').value.trim(); if (prompt.length < 3) return toast('Describe qué quieres generar');
    el.disabled = true; const imagen = await leerImg($('#ciImg').files[0]);
    await api('/api/centroia/tarea', { tipo: $('#ciTipo').value, motor: $('#ciMotor').value, formato: $('#ciFmt').value, seg: $('#ciSeg').value, prompt, imagen });
    toast('🚀 En la cola: se genera en segundo plano'); $('#ciPrompt').value = ''; await cargarCI(); render(); }),
  ciTraducir: guard(async el => { const t = $('#ciPrompt').value.trim(); if (!t) return toast('Escribe primero la idea'); el.disabled = true; el.textContent = '⏳…';
    const r = await api('/api/centroia/mejorar', { texto: t }).catch(e => (toast('⚠️ ' + e.message), null));
    if (r?.texto) $('#ciPrompt').value = r.texto; else toast('No se pudo traducir ahora'); el.disabled = false; el.textContent = '🌐 Traducir y mejorar con IA'; }),
  ciAccion: guard(async el => { if (el.dataset.a === 'borrar' && !confirm('¿Borrar esta tarea y su archivo?')) return; await api('/api/centroia/accion', { id: el.dataset.id, a: el.dataset.a }); await cargarCI(); render(); }),
});
