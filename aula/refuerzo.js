// 🎓 Aula de Refuerzo — vista para la familia (cuenta del padre/alumno).
// Fase 1: arma el panel REUTILIZANDO datos reales (fichaAlumno, riesgo, logros).
// No duplica biblioteca, práctica ni progreso: los compone. Valida en el servidor
// que el usuario solo vea el contenido de SU hijo (veAlumno) en cada solicitud.
function crear({ q, q1, veAlumno, fichaAlumno, riesgo, logros }) {
  const API = {};

  // Cuenta cuántos temas ha practicado el alumno (motor adaptativo), sin romper si la tabla aún no existe.
  const temasPracticados = aid => { try { return q1('select count(*) n from dominio where alumno_id=?', aid)?.n || 0; } catch (e) { return 0; } };
  // Recursos (biblioteca/clases) disponibles para el aula del alumno (los publica el docente). Fase 2 los muestra.
  const recursosAula = aulaId => { try { return q1('select count(*) n from recursos_interactivos where aula_id=?', aulaId)?.n || 0; } catch (e) { return 0; } };
  // Avance real de clases grabadas del alumno, SIN mezclar indicadores (iniciado → visto → completado).
  const avance = aid => {
    try {
      const rows = q('select pos, dur, completo from recurso_visto where alumno_id=?', aid);
      let iniciados = 0, vistos = 0, completados = 0;
      for (const v of rows) { const p = v.pos || 0, d = v.dur || 0; if (v.completo || (d > 0 && p / d >= 0.9)) completados++; else if (d > 0 && p / d >= 0.25) vistos++; else iniciados++; }
      return { iniciados, vistos, completados };
    } catch (e) { return { iniciados: 0, vistos: 0, completados: 0 }; }
  };
  // Prácticas realizadas por el alumno (motor adaptativo: cada intento registrado).
  const practicasRealizadas = aid => { try { return q1('select count(*) n from intentos_item where alumno_id=?', aid)?.n || 0; } catch (e) { return 0; } };

  // Recomendación REAL de Libretín: el curso con el promedio más bajo del alumno.
  // Si todavía no hay notas suficientes, devuelve una sugerencia GENERAL claramente marcada (no inventa dificultades).
  function recomendar(ficha) {
    const conNota = (ficha.cursos || []).filter(c => c.num != null);
    if (!conNota.length) {
      return { general: true, curso: null, tema: null, promedio: null, motivo: 'Aún no hay suficientes notas para una recomendación personal. Por ahora, repasa los temas del grado con tu hijo(a).' };
    }
    const peor = conNota.reduce((a, b) => (b.num < a.num ? b : a));
    const evs = (peor.evaluaciones || []).filter(e => e.titulo);
    const tema = evs.length ? evs[evs.length - 1].titulo : null; // la evaluación más reciente de ese curso = tema a reforzar
    return {
      general: false,
      curso: peor.nombre,
      tema,
      promedio: peor.promedio,
      motivo: `Es el curso con el promedio más bajo de ${ficha.alumno.nombres.split(' ')[0]} (${peor.promedio}). Reforzarlo le ayuda a avanzar con más confianza.`,
    };
  }

  // GET /api/refuerzo?alumno=<id> — todo lo que necesita el panel del Aula de Refuerzo de ese hijo.
  API['GET /api/refuerzo'] = async ({ u, url }) => {
    if (!['padre', 'alumno'].includes(u.rol)) throw 403;
    const aid = +url.searchParams.get('alumno');
    if (!aid || !veAlumno(u, aid)) throw 403; // el servidor valida el permiso en cada solicitud
    const f = fichaAlumno(aid, u);
    const r = f.riesgo || {}, lg = f.logros || {};
    return {
      alumno: { id: f.alumno.id, nombres: f.alumno.nombres, apellidos: f.alumno.apellidos, foto: f.alumno.foto },
      aula: { id: f.aula.id, grado: f.aula.grado, seccion: f.aula.seccion, nivel: f.aula.nivel, nombre: f.aula.nombre, meet: f.aula.meet || '', horario: f.aula.horario || '', anio: new Date().getFullYear() },
      colegio: { nombre: f.colegio.nombre },
      docente: f.docente || '',
      estado: { nivel: r.nivel || null, promedio: r.promedio != null ? r.promedio : null, asistencia: r.asistencia != null ? r.asistencia : null },
      logros: { xp: lg.xp || 0, nivel: lg.nivel || 1, nivelNombre: lg.nivelNombre || '', nivelEmoji: lg.nivelEmoji || '⭐', progreso: lg.progreso || 0, ganadas: lg.ganadas || 0, total: (lg.insignias || []).length, estrellas: lg.estrellas || 0, rachaDias: lg.rachaDias || 0, mejorRachaDias: lg.mejorRachaDias || 0, rachaAciertos: lg.rachaAciertos || 0 },
      recomendacion: recomendar(f),
      cursos: (f.cursos || []).map(c => ({ id: c.id, nombre: c.nombre, color: c.color || null, promedio: c.promedio, num: c.num })),
      stats: {
        asistencia: r.asistencia != null ? r.asistencia : null,
        temasPracticados: temasPracticados(aid),
        logrosGanados: lg.ganadas || 0,
        biblioteca: recursosAula(f.aula.id),
        practicasRealizadas: practicasRealizadas(aid),
        cursosPorReforzar: (f.cursos || []).filter(c => c.num != null && c.num < 2.4).length,
        claseEnVivo: !!(f.aula.meet && f.aula.meet.trim()),
        ...avance(aid), // iniciados, vistos, completados (reales, sin mezclar)
      },
    };
  };

  return { API };
}
module.exports = { crear };
