// 📊 Tablero del director: una mirada ejecutiva del colegio.
//  Reutiliza equipo() (director.js) y agrega los rankings que pide la dirección:
//   - ¿Qué aulas tienen más inasistencias?  - ¿Qué cursos tienen menor rendimiento?
//   - ¿Qué docentes necesitan atención (notas/asistencia)?  - ¿Qué alumnos están en riesgo?
//   - ¿Qué familias no usan la plataforma?  - ¿Cómo evoluciona vs el bimestre anterior?
//  Libretín arma un resumen ejecutivo y sugiere acciones concretas.
//  TODO se calcula aquí (reglas simples). Nada de esto se envía a una IA externa (Ley 29733).
function crear({ q, q1, hoy, riesgo, aNum, letraDe, equipo }) {
  const DIA = 864e5, fecha = s => new Date(s + 'T12:00:00Z');
  const diasAtras = n => new Date(fecha(hoy()).getTime() - n * DIA).toISOString().slice(0, 10);
  const TIT = /^(prof\.?|profe|profesor|profesora|miss|teacher|sr\.?|sra\.?|srta\.?|lic\.?|mg\.?|dr\.?|dra\.?)$/i;
  const prim = s => { const ps = String(s || '').trim().split(/\s+/).filter(Boolean); const i = ps.length > 1 && TIT.test(ps[0]) ? 1 : 0; return ps[i] || ps[0] || ''; };
  const API = {};

  // promedio (escala 0–4) de todas las notas de un bimestre en el colegio
  function promBimestre(cid, b) {
    const vs = q('select n.valor, x.escala from notas n join evaluaciones e on e.id=n.evaluacion_id join aulas x on x.id=e.aula_id where x.colegio_id=? and e.bimestre=?', cid, b)
      .map(r => aNum(r.valor, r.escala)).filter(v => v != null);
    return vs.length ? { num: vs.reduce((a, c) => a + c, 0) / vs.length, n: vs.length } : null;
  }
  // % presente (estado distinto de 'F') en el rango [desde, hasta)
  function asisRango(cid, desde, hasta) {
    const r = q1("select count(*) n, sum(estado<>'F') p from asistencia a join aulas x on x.id=a.aula_id where x.colegio_id=? and a.fecha>=? and a.fecha<?", cid, desde, hasta);
    return r && r.n ? Math.round(r.p / r.n * 100) : null;
  }

  API['GET /api/tablero'] = async ({ u }) => {
    if (u.rol !== 'director') throw 403;
    const cid = u.colegio_id, E = equipo(cid);                 // reutiliza docentes/aulas/resumen
    const conAl = E.aulas.filter(a => a.alumnos);
    const nomDoc = id => (E.docentes.find(d => d.id === id) || {}).nombre || null;

    // 1) Aulas con más inasistencia (menor % de asistencia en 30 días)
    const inasistencia = conAl.filter(a => a.asistencia != null)
      .map(a => ({ id: a.id, nombre: a.nombre, asistencia: a.asistencia, inasist: 100 - a.asistencia, docente: nomDoc(a.docente_id) }))
      .sort((x, y) => y.inasist - x.inasist).slice(0, 6);

    // 2) Cursos/áreas con menor rendimiento (promedio por nombre de curso en todo el colegio)
    const porCurso = {};
    q('select c.nombre, n.valor, x.escala from notas n join evaluaciones e on e.id=n.evaluacion_id join cursos c on c.id=e.curso_id join aulas x on x.id=e.aula_id where x.colegio_id=?', cid)
      .forEach(r => { const v = aNum(r.valor, r.escala); if (v == null) return; const k = (r.nombre || 'Curso').trim(); (porCurso[k] = porCurso[k] || []).push(v); });
    const cursos = Object.entries(porCurso).map(([nombre, vs]) => { const num = vs.reduce((a, c) => a + c, 0) / vs.length; return { nombre, num, n: vs.length, letra: letraDe(num, 'literal') }; })
      .sort((a, b) => a.num - b.num).slice(0, 6);

    // 3) Docentes que necesitan atención (asistencia/notas/mensajes) — del semáforo de «Mi equipo»
    const docPend = E.docentes.filter(d => d.nivel !== 'verde' && d.motivos.length)
      .map(d => ({ id: d.id, nombre: d.nombre, nivel: d.nivel, motivos: d.motivos, pendientes: d.pendientes }))
      .sort((a, b) => (a.nivel === 'rojo' ? 0 : 1) - (b.nivel === 'rojo' ? 0 : 1));

    // 4) Alumnos en riesgo (reutiliza riesgo() del servidor)
    const alumnos = q('select a.id, a.nombres, a.apellidos, a.foto is not null foto, x.nombre aula from alumnos a join aulas x on x.id=a.aula_id where a.colegio_id=?', cid)
      .map(a => ({ ...a, r: riesgo(a.id) })).filter(a => a.r && a.r.nivel !== 'bajo').sort((a, b) => b.r.puntos - a.r.puntos);
    const riesgoAlto = alumnos.filter(a => a.r.nivel === 'alto').length, riesgoMedio = alumnos.filter(a => a.r.nivel === 'medio').length;
    const riesgoLista = alumnos.slice(0, 12).map(a => ({ id: a.id, nombre: `${prim(a.nombres)} ${prim(a.apellidos)}`.trim(), foto: !!a.foto, aula: a.aula, nivel: a.r.nivel, motivos: a.r.motivos }));

    // 5) Familias que aún no usan la plataforma (aulas con menor % de familias conectadas)
    const familias = conAl.map(a => ({ id: a.id, nombre: a.nombre, familias: a.familias })).sort((x, y) => x.familias - y.familias).slice(0, 6);

    // 6) Evolución: promedio general por bimestre + asistencia mes a mes
    const bims = [1, 2, 3, 4].map(b => { const p = promBimestre(cid, b); return p ? { b, num: p.num, n: p.n } : null; }).filter(Boolean);
    const act = bims[bims.length - 1] || null, ant = bims.length > 1 ? bims[bims.length - 2] : null;
    const asis30 = asisRango(cid, diasAtras(30), hoy()), asisPrev = asisRango(cid, diasAtras(60), diasAtras(30));
    const evolucion = {
      bimActual: act ? { b: act.b, num: +act.num.toFixed(2), letra: letraDe(act.num, 'literal') } : null,
      bimAnterior: ant ? { b: ant.b, num: +ant.num.toFixed(2), letra: letraDe(ant.num, 'literal') } : null,
      asis30, asisPrev,
      serie: bims.map(x => ({ b: x.b, num: +x.num.toFixed(2), letra: letraDe(x.num, 'literal') })) };

    const libre = libretin(E, { inasistencia, cursos, docPend, riesgoAlto, riesgoMedio, familias, evolucion });
    return { hoy: E.hoy, habil: E.habil, resumen: E.resumen, inasistencia, cursos, docPend, riesgo: { alto: riesgoAlto, medio: riesgoMedio, lista: riesgoLista }, familias, evolucion, libretin: libre };
  };

  // 📓 Libretín: resumen ejecutivo en palabras simples + acciones sugeridas (reglas, sin IA externa)
  function libretin(E, d) {
    const r = E.resumen, acc = [], fr = [];
    fr.push(`Hola, director(a). ${E.habil ? `Hoy se registró asistencia en ${r.aulasHoy} de ${r.aulasTotal} aulas.` : 'Es fin de semana: buen momento para revisar cómo cerró la semana.'}`);
    if (r.asistencia != null) fr.push(`La asistencia del colegio en 30 días es ${r.asistencia}%${d.evolucion.asisPrev != null ? (r.asistencia >= d.evolucion.asisPrev ? ` (subió desde ${d.evolucion.asisPrev}% 👏)` : ` (bajó desde ${d.evolucion.asisPrev}%)`) : ''}.`);
    const a0 = d.inasistencia[0];
    if (a0 && a0.asistencia < 85) { fr.push(`El aula con más inasistencia es ${a0.nombre} (${a0.asistencia}% de asistencia).`); acc.push(`Conversa con ${a0.docente ? prim(a0.docente) : 'el docente'} sobre la asistencia de ${a0.nombre}.`); }
    const c0 = d.cursos[0];
    if (c0 && c0.num < 2.5) { fr.push(`El curso con menor rendimiento es ${c0.nombre} (promedio ${c0.letra}).`); acc.push(`Revisa el refuerzo de ${c0.nombre}: es el de promedio más bajo del colegio.`); }
    const rojos = d.docPend.filter(x => x.nivel === 'rojo');
    if (rojos.length) { fr.push(`${rojos.length} docente(s) necesitan atención con su asistencia o sus notas.`); acc.push(`Envía un recordatorio con cariño a ${rojos.slice(0, 3).map(x => prim(x.nombre)).join(', ')} desde «Mi equipo».`); }
    if (d.riesgoAlto || d.riesgoMedio) { fr.push(`Hay ${d.riesgoAlto} alumno(s) en riesgo alto y ${d.riesgoMedio} en riesgo medio.`); if (d.riesgoAlto) acc.push(`Prioriza a los ${d.riesgoAlto} alumno(s) en riesgo alto (faltas, notas o incidencias).`); }
    const f0 = d.familias[0];
    if (f0 && f0.familias < 40) { fr.push(`En ${f0.nombre} solo el ${f0.familias}% de familias usa la plataforma.`); acc.push(`Impulsa el registro de familias en ${f0.nombre} (hoy ${f0.familias}% conectadas).`); }
    const ev = d.evolucion;
    if (ev.bimActual && ev.bimAnterior) fr.push(`El promedio general pasó de ${ev.bimAnterior.letra} (bim. ${ev.bimAnterior.b}) a ${ev.bimActual.letra} (bim. ${ev.bimActual.b})${ev.bimActual.num >= ev.bimAnterior.num ? ', vamos mejorando 💙' : '.'}`);
    if (!acc.length) acc.push('Todo marcha bien por ahora. Sigue acompañando a tu equipo 💙');
    return { texto: fr.join(' '), acciones: acc };
  }
  return { API };
}
module.exports = { crear };
