// 🧑‍🎓 Perfil educativo individual del alumno — personalización real por alumno (plano 08).
// COMPONE datos que ya existen (fichaAlumno, riesgo, logros, dominio Elo, intentos_item, recursos) para que
// Libretín conozca a CADA alumno: qué domina, qué aprende, en qué se equivoca, qué reforzar y qué sigue.
// No inventa nada: todo se deriva de datos reales y verificables. No duplica tablas ni contenido. Sin IA, S/ 0.
// Seguridad: valida veAlumno en el servidor en cada solicitud (un padre solo ve a sus hijos autorizados).
function crear({ q, q1, veAlumno, fichaAlumno, riesgo, logros }) {
  const API = {};
  const norm = s => String(s || '').trim().toLowerCase();
  const DOMINA = 70, APRENDE = 40; // umbrales de dominio (0–100) para «domina» / «aprendiendo» / «reforzar»

  // Dominio real por (curso, tema) del alumno (solo temas que tienen ejercicios en el banco).
  const dominioAlumno = (aid, aulaId) =>
    q(`select d.curso_id, c.nombre curso, c.color, d.tema, round(d.valor) valor, d.intentos
       from dominio d join cursos c on c.id=d.curso_id
       where d.alumno_id=? and c.aula_id=? and exists(select 1 from items i where i.curso_id=d.curso_id and i.tema=d.tema)
       order by d.valor asc`, aid, aulaId);

  // Errores frecuentes: temas donde más se equivoca (intentos fallidos agrupados por tema).
  const erroresFrecuentes = aid =>
    q(`select i.tema, c.nombre curso, c.color, count(*) fallos
       from intentos_item t join items i on i.id=t.item_id join cursos c on c.id=i.curso_id
       where t.alumno_id=? and t.correcto=0 group by c.id, i.tema order by fallos desc limit 5`, aid);

  // Recursos (clases grabadas / videos / material) del aula cuyo tema coincide con lo que el alumno debe reforzar.
  const recursosDeTemas = (aulaId, temas) => {
    if (!temas.length) return [];
    const todos = q(`select id, titulo, tipo, tema, unidad, curso_id, proveedor, duracion from recursos_interactivos where aula_id=? and coalesce(tema,'')<>'' order by creado desc`, aulaId);
    const set = new Set(temas.map(norm));
    return todos.filter(r => set.has(norm(r.tema))).slice(0, 12)
      .map(r => ({ id: r.id, titulo: r.titulo, tipo: r.tipo || 'recurso', tema: r.tema, unidad: r.unidad || '', curso_id: r.curso_id, proveedor: r.proveedor, duracion: r.duracion || 0 }));
  };

  // GET /api/perfil?alumno=<id> — el perfil educativo individual que usa Libretín y el cPanel del padre.
  API['GET /api/perfil'] = async ({ u, url }) => {
    const aid = +url.searchParams.get('alumno');
    if (!aid || !veAlumno(u, aid)) throw 403; // aislamiento: validado en el servidor, no solo en el navegador
    const f = fichaAlumno(aid, u);
    const aulaId = f.aula.id;
    const dom = dominioAlumno(aid, aulaId);

    // Clasificación por dominio (datos reales de la práctica)
    const domina = dom.filter(d => d.valor >= DOMINA);
    const aprendiendo = dom.filter(d => d.valor >= APRENDE && d.valor < DOMINA && d.intentos > 0);
    let reforzar = dom.filter(d => d.valor < APRENDE);
    // Si practicó pero nada está «flojo», reforzar = lo relativamente más bajo (hasta 2), sin inventar dificultades.
    if (!reforzar.length && dom.length) reforzar = dom.slice(0, Math.min(2, dom.length)).filter(d => d.valor < DOMINA);

    // Calificaciones reales (de la ficha) y curso de menor promedio
    const cursos = (f.cursos || []).map(c => ({ id: c.id, nombre: c.nombre, color: c.color, curso_padre: c.curso_padre || null, promedio: c.promedio, num: c.num }));
    const conNota = cursos.filter(c => c.num != null);
    const peor = conNota.length ? conNota.reduce((a, b) => (b.num < a.num ? b : a)) : null;

    // Recomendación REAL de Libretín (qué estudiar después), con destino accionable si existe contenido.
    let recomendacion;
    if (reforzar.length) {
      const r0 = reforzar[0];
      const clase = q1(`select id, titulo from recursos_interactivos where aula_id=? and curso_id=? and coalesce(tema,'')=? order by creado desc limit 1`, aulaId, r0.curso_id, r0.tema)
        || q1(`select id, titulo from recursos_interactivos where aula_id=? and curso_id=? order by creado desc limit 1`, aulaId, r0.curso_id);
      recomendacion = {
        general: false, curso: r0.curso, curso_id: r0.curso_id, tema: r0.tema, dominio: r0.valor,
        practicable: true, claseId: clase?.id || null, claseTitulo: clase?.titulo || null,
        motivo: `Es el tema donde ${f.alumno.nombres.split(' ')[0]} tiene el dominio más bajo (${r0.valor}/100). Reforzarlo ahora le da más seguridad.`,
      };
    } else if (peor) {
      const evs = []; // último tema evaluado del curso más flojo (tema a reforzar cuando aún no hay práctica)
      const curFicha = (f.cursos || []).find(c => c.id === peor.id);
      const tema = (curFicha?.evaluaciones || []).filter(e => e.titulo).slice(-1)[0]?.titulo || null;
      const clase = q1(`select id, titulo from recursos_interactivos where aula_id=? and curso_id=? order by creado desc limit 1`, aulaId, peor.id);
      recomendacion = {
        general: false, curso: peor.nombre, curso_id: peor.id, tema, dominio: null,
        practicable: !!q1('select 1 from items where curso_id=?', peor.id), claseId: clase?.id || null, claseTitulo: clase?.titulo || null,
        motivo: `Es el curso con el promedio más bajo de ${f.alumno.nombres.split(' ')[0]} (${peor.promedio}). Reforzarlo le ayuda a avanzar con más confianza.`,
      };
    } else {
      recomendacion = { general: true, curso: null, curso_id: null, tema: null, dominio: null, practicable: false, claseId: null,
        motivo: `Aún estamos conociendo a ${f.alumno.nombres.split(' ')[0]}. Cuando practique o tenga sus primeras notas, Libretín le recomendará temas a su medida.` };
    }

    // Actividades pendientes reales (tareas sin entregar)
    const pendientes = (f.tareas || []).filter(t => t.estado === 'pendiente').slice(0, 8)
      .map(t => ({ id: t.id, titulo: t.titulo, curso: t.curso || '', entrega: t.entrega }));

    // Historial de ejercicios (real)
    const h = q1('select count(*) tot, coalesce(sum(correcto),0) ok, count(distinct item_id) distintos from intentos_item where alumno_id=?', aid) || { tot: 0, ok: 0, distintos: 0 };
    const rg = f.riesgo || {}, lg = f.logros || {};
    const domProm = dom.length ? Math.round(dom.reduce((s, d) => s + d.valor, 0) / dom.length) : null;

    // Temas a reforzar (nombres) → recursos sugeridos del aula que coinciden (videos/clases según sus temas)
    const temasReforzar = reforzar.map(r => r.tema);
    if (recomendacion.tema) temasReforzar.push(recomendacion.tema);
    const recursosSugeridos = recursosDeTemas(aulaId, [...new Set(temasReforzar)]);

    return {
      alumno: {
        id: f.alumno.id, nombres: f.alumno.nombres, apellidos: f.alumno.apellidos, foto: f.alumno.foto,
        grado: f.aula.grado, seccion: f.aula.seccion, nivel: f.aula.nivel, aula: f.aula.nombre, colegio: f.colegio.nombre, docente: f.docente || '',
      },
      cursos,
      domina: domina.map(d => ({ curso: d.curso, color: d.color, tema: d.tema, valor: d.valor })),
      aprendiendo: aprendiendo.map(d => ({ curso: d.curso, color: d.color, tema: d.tema, valor: d.valor })),
      reforzar: reforzar.map(d => ({ curso: d.curso, color: d.color, curso_id: d.curso_id, tema: d.tema, valor: d.valor })),
      erroresFrecuentes: erroresFrecuentes(aid),
      recomendacion,
      recursosSugeridos,
      pendientes,
      historial: { ejercicios: h.tot || 0, aciertos: h.ok || 0, distintos: h.distintos || 0 },
      progreso: {
        dominioPromedio: domProm, tendencia: rg.tendencia || null, asistencia: rg.asistencia != null ? rg.asistencia : null,
        riesgo: rg.nivel || null, xp: lg.xp || 0, nivel: lg.nivel || 1, nivelNombre: lg.nivelNombre || '', nivelEmoji: lg.nivelEmoji || '⭐',
      },
      logros: { xp: lg.xp || 0, nivel: lg.nivel || 1, nivelNombre: lg.nivelNombre || '', nivelEmoji: lg.nivelEmoji || '⭐', progreso: lg.progreso || 0, ganadas: lg.ganadas || 0, total: (lg.insignias || []).length, insignias: lg.insignias || [], estrellas: lg.estrellas || 0, rachaDias: lg.rachaDias || 0, mejorRachaDias: lg.mejorRachaDias || 0, rachaAciertos: lg.rachaAciertos || 0 },
    };
  };

  return { API };
}
module.exports = { crear };
