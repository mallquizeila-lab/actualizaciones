/* 📊 Tablero del director (cliente). Expone window.TABLERO.montar(cont, ctx).
   Solo lectura: rankings del colegio + resumen ejecutivo de Libretín. */
(function () {
  const h = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  let CTX, cont;
  const api = (r, b) => CTX.api(r, b);
  const TIT = /^(prof\.?|profe|profesor|profesora|miss|teacher|sr\.?|sra\.?|srta\.?|lic\.?|mg\.?|dr\.?|dra\.?)$/i;
  const primN = s => { const ps = String(s || '').trim().split(/\s+/).filter(Boolean); const i = ps.length > 1 && TIT.test(ps[0]) ? 1 : 0; return ps[i] || ps[0] || ''; };

  function ensureCSS() {
    if (document.getElementById('tabCSS')) return;
    const s = document.createElement('style'); s.id = 'tabCSS';
    s.textContent = `
    .tab-libre{background:linear-gradient(135deg,#eef2ff,#faf5ff);border:1px solid #e0e7ff;border-radius:16px;padding:14px 16px;margin:10px 0}
    .tab-libre .cab{display:flex;align-items:center;gap:10px;margin-bottom:6px}
    .tab-libre .cab b{font-size:1.05rem}
    .tab-libre p{margin:4px 0 10px;line-height:1.5;color:#334155}
    .tab-acc{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:6px}
    .tab-acc li{display:flex;gap:8px;align-items:flex-start;background:#fff;border:1px solid #e2e8f0;border-radius:10px;padding:8px 10px;font-size:.92rem}
    .tab-acc li span{color:#7c3aed;font-weight:700}
    .tab-kpis{display:grid;grid-template-columns:repeat(2,1fr);gap:10px;margin:10px 0}
    @media(min-width:520px){.tab-kpis{grid-template-columns:repeat(4,1fr)}}
    .tab-kpi{background:#fff;border:1px solid #e2e8f0;border-radius:14px;padding:12px;text-align:center}
    .tab-kpi .n{font-size:1.6rem;font-weight:800;line-height:1}
    .tab-kpi .t{font-size:.78rem;color:#64748b;margin-top:4px}
    .tab-sec{background:#fff;border:1px solid #e2e8f0;border-radius:14px;padding:12px 14px;margin:12px 0}
    .tab-sec h3{margin:0 0 8px;font-size:1rem;display:flex;align-items:center;gap:8px}
    .tab-bar{display:flex;align-items:center;gap:8px;margin:6px 0;font-size:.9rem}
    .tab-bar .lbl{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .tab-bar .track{flex:1.4;height:10px;border-radius:999px;background:#f1f5f9;overflow:hidden}
    .tab-bar .fill{display:block;height:100%;border-radius:999px}
    .tab-bar .val{width:48px;text-align:right;font-weight:700;color:#334155}
    .tab-rchip{display:inline-flex;align-items:center;gap:6px;border-radius:999px;padding:5px 10px;margin:3px;font-size:.85rem;font-weight:600;border:1px solid}
    .tab-rchip.alto{background:#fef2f2;border-color:#fecaca;color:#b91c1c}
    .tab-rchip.medio{background:#fffbeb;border-color:#fde68a;color:#b45309}
    .tab-doc{display:flex;align-items:flex-start;gap:8px;padding:8px 0;border-top:1px solid #f1f5f9;font-size:.9rem}
    .tab-doc:first-of-type{border-top:0}
    .tab-doc .sem{font-size:1.1rem;line-height:1.4}
    .tab-doc .mot{color:#64748b;font-size:.82rem}
    .tab-serie{display:flex;gap:8px;align-items:flex-end;height:90px;margin-top:6px}
    .tab-serie .col{flex:1;display:flex;flex-direction:column;align-items:center;gap:4px;justify-content:flex-end;height:100%}
    .tab-serie .col .ba{width:70%;border-radius:8px 8px 0 0;background:linear-gradient(180deg,#60a5fa,#2563eb);min-height:4px}
    .tab-serie .col small{font-size:.72rem;color:#64748b}
    .tab-vacio{color:#94a3b8;font-size:.88rem;padding:4px 0}
    @media print{nav.menu{display:none!important}}`;
    document.head.appendChild(s);
  }

  const colorNota = n => n >= 3.5 ? '#16a34a' : n >= 2.5 ? '#2563eb' : n >= 1.75 ? '#d97706' : '#dc2626';
  const colorAsis = p => p >= 90 ? '#16a34a' : p >= 80 ? '#d97706' : '#dc2626';

  async function montar(contenedor, ctx) {
    CTX = ctx; cont = contenedor; ensureCSS();
    cont.innerHTML = '<div class="card vacio">Cargando el tablero…</div>';
    let D; try { D = await api('tablero'); } catch (e) { cont.innerHTML = `<div class="card vacio">${h(e.message)}</div>`; return; }
    if (!cont.isConnected) return;
    const r = D.resumen;
    const fecha = new Date(D.hoy + 'T12:00:00').toLocaleDateString('es-PE', { weekday: 'long', day: 'numeric', month: 'long' });

    const barra = (lbl, val, max, color, sufijo) => `<div class="tab-bar"><span class="lbl">${h(lbl)}</span>
      <span class="track"><span class="fill" style="width:${Math.max(3, Math.round(val / (max || 100) * 100))}%;background:${color}"></span></span>
      <span class="val">${val}${sufijo || ''}</span></div>`;

    const secInasis = D.inasistencia.length
      ? D.inasistencia.map(a => barra(a.nombre + (a.docente ? ' · ' + primN(a.docente) : ''), a.asistencia, 100, colorAsis(a.asistencia), '%')).join('')
      : '<div class="tab-vacio">Aún no hay asistencia registrada para comparar.</div>';

    const secCursos = D.cursos.length
      ? D.cursos.map(c => `<div class="tab-bar"><span class="lbl">${h(c.nombre)}</span>
          <span class="track"><span class="fill" style="width:${Math.max(3, Math.round(c.num / 4 * 100))}%;background:${colorNota(c.num)}"></span></span>
          <span class="val">${h(c.letra)}</span></div>`).join('')
      : '<div class="tab-vacio">Aún no hay notas registradas para comparar.</div>';

    const secDoc = D.docPend.length
      ? D.docPend.map(d => `<div class="tab-doc"><span class="sem">${d.nivel === 'rojo' ? '🔴' : '🟡'}</span>
          <div style="flex:1"><b>${h(d.nombre)}</b><div class="mot">${h(d.motivos.join(' · '))}</div></div></div>`).join('')
      : '<div class="tab-vacio">Todo tu equipo está al día 🟢</div>';

    const secRiesgo = D.riesgo.lista.length
      ? `<div style="margin:-3px">${D.riesgo.lista.map(a => `<span class="tab-rchip ${a.nivel}" title="${h(a.motivos.join(' · '))}">${a.nivel === 'alto' ? '🔴' : '🟡'} ${h(a.nombre)} · ${h(a.aula)}</span>`).join('')}</div>
         ${D.riesgo.alto + D.riesgo.medio > D.riesgo.lista.length ? `<div class="mot" style="margin-top:6px">y más… (${D.riesgo.alto} alto · ${D.riesgo.medio} medio en total)</div>` : ''}`
      : '<div class="tab-vacio">Ningún alumno en riesgo por ahora 💙</div>';

    const secFam = D.familias.length
      ? D.familias.map(a => barra(a.nombre, a.familias, 100, a.familias >= 60 ? '#16a34a' : a.familias >= 30 ? '#d97706' : '#dc2626', '%')).join('')
      : '<div class="tab-vacio">Sin datos de familias todavía.</div>';

    const ev = D.evolucion, maxBim = Math.max(1, ...ev.serie.map(x => x.num));
    const secEvol = `<div class="fila" style="gap:16px;flex-wrap:wrap">
        <div><div class="mot">Promedio general</div>${ev.bimActual ? `<div style="font-size:1.3rem;font-weight:800">${h(ev.bimActual.letra)} <small class="muted" style="font-weight:400">bim. ${ev.bimActual.b}</small></div>${ev.bimAnterior ? `<div class="mot">antes ${h(ev.bimAnterior.letra)} (bim. ${ev.bimAnterior.b}) ${ev.bimActual.num >= ev.bimAnterior.num ? '▲' : '▼'}</div>` : ''}` : '<div class="tab-vacio">Sin notas aún</div>'}</div>
        <div><div class="mot">Asistencia 30 días</div>${ev.asis30 != null ? `<div style="font-size:1.3rem;font-weight:800;color:${colorAsis(ev.asis30)}">${ev.asis30}%</div>${ev.asisPrev != null ? `<div class="mot">antes ${ev.asisPrev}% ${ev.asis30 >= ev.asisPrev ? '▲' : '▼'}</div>` : ''}` : '<div class="tab-vacio">Sin datos</div>'}</div>
      </div>
      ${ev.serie.length > 1 ? `<div class="tab-serie">${ev.serie.map(x => `<div class="col"><small>${h(x.letra)}</small><div class="ba" style="height:${Math.round(x.num / maxBim * 100)}%"></div><small>B${x.b}</small></div>`).join('')}</div>` : ''}`;

    cont.innerHTML = `
      <div class="fila entre" style="align-items:center">
        <div><h2 style="margin:0">📊 Tablero del director</h2><small class="muted" style="text-transform:capitalize">${h(fecha)}</small></div>
        <button class="btn sec sm" id="tabImp">🖨️ Imprimir</button>
      </div>

      <div class="tab-libre">
        <div class="cab"><span style="font-size:26px">📓</span><b>Resumen de Libretín</b></div>
        <p>${h(D.libretin.texto)}</p>
        <ul class="tab-acc">${D.libretin.acciones.map(a => `<li><span>➜</span><div>${h(a)}</div></li>`).join('')}</ul>
      </div>

      <div class="tab-kpis">
        <div class="tab-kpi"><div class="n" style="color:${r.asistencia != null ? colorAsis(r.asistencia) : '#94a3b8'}">${r.asistencia != null ? r.asistencia + '%' : '–'}</div><div class="t">Asistencia 30 días</div></div>
        <div class="tab-kpi"><div class="n">${r.aulasHoy}/${r.aulasTotal}</div><div class="t">Aulas con asistencia hoy</div></div>
        <div class="tab-kpi"><div class="n" style="color:${D.riesgo.alto ? '#dc2626' : '#16a34a'}">${D.riesgo.alto}</div><div class="t">Alumnos en riesgo alto</div></div>
        <div class="tab-kpi"><div class="n" style="color:${r.familias >= 60 ? '#16a34a' : '#d97706'}">${r.familias}%</div><div class="t">Familias conectadas</div></div>
      </div>

      <div class="tab-sec"><h3>📉 Aulas con más inasistencia</h3>${secInasis}</div>
      <div class="tab-sec"><h3>📚 Cursos con menor rendimiento</h3>${secCursos}</div>
      <div class="tab-sec"><h3>👩‍🏫 Docentes que necesitan atención</h3>${secDoc}</div>
      <div class="tab-sec"><h3>🚸 Alumnos en riesgo</h3>${secRiesgo}</div>
      <div class="tab-sec"><h3>👨‍👩‍👧 Familias por conectar</h3>${secFam}</div>
      <div class="tab-sec"><h3>📈 Cómo evoluciona</h3>${secEvol}</div>`;

    const imp = cont.querySelector('#tabImp'); if (imp) imp.onclick = () => window.print();
  }

  window.TABLERO = { montar };
})();
