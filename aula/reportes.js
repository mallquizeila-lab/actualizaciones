'use strict';
// 📊 Reportes oficiales. Export de notas con estructura MINEDU (para transcribir/cargar en SIAGIE).
// Todo con los datos del propio colegio. Sin IA, sin dependencias, costo S/ 0.
function crear({ q, q1, aNum, letraDe, hoy }) {
  const xlsx = require('./xlsx');

  // Promedio de un alumno en un curso (área), opcionalmente filtrado por bimestre.
  function promCurso(aulaEscala, aid, cid, bimN) {
    const rows = bimN
      ? q('select n.valor from notas n join evaluaciones e on e.id=n.evaluacion_id where n.alumno_id=? and e.curso_id=? and e.bimestre=?', aid, cid, bimN)
      : q('select n.valor from notas n join evaluaciones e on e.id=n.evaluacion_id where n.alumno_id=? and e.curso_id=?', aid, cid);
    const vals = rows.map(r => aNum(r.valor, aulaEscala)).filter(v => v != null);
    if (!vals.length) return { num: null, letra: '' };
    const p = vals.reduce((a, b) => a + b, 0) / vals.length;
    return { num: p, letra: letraDe(p, aulaEscala) };
  }

  // Devuelve { buf, nombre } con el acta de notas de un aula en formato MINEDU.
  function siagie(aulaId, bim) {
    const au = q1('select * from aulas where id=?', aulaId); if (!au) throw 'Aula no encontrada';
    const col = q1('select * from colegios where id=?', au.colegio_id);
    const docente = q1('select nombre from usuarios where id=?', au.docente_id)?.nombre || '';
    const escala = au.escala, vig = escala === 'vigesimal';
    const perNom = ({ 2: 'Semestre', 3: 'Trimestre', 4: 'Bimestre' })[au.periodos] || 'Bimestre';
    // Jerarquía: las notas viven en el curso hoja. Columnas = hojas; un subcurso se rotula «Padre ▸ Hijo». Un colegio sin subcursos queda igual que antes.
    const todos = q('select id, nombre, curso_padre from cursos where aula_id=? order by id', aulaId);
    const cursos = [];
    for (const t of todos.filter(c => !c.curso_padre)) {
      const hijos = todos.filter(c => c.curso_padre === t.id);
      if (hijos.length) for (const h of hijos) cursos.push({ id: h.id, nombre: t.nombre + ' ▸ ' + h.nombre });
      else cursos.push({ id: t.id, nombre: t.nombre });
    }
    const alumnos = q('select id, dni, apellidos, nombres from alumnos where aula_id=? order by apellidos, nombres', aulaId);
    const bimN = /^[1-4]$/.test(String(bim || '')) ? +bim : null;

    const rows = [];
    rows.push([{ v: (col?.nombre || 'ProfeTok') + ' — Acta de notas (estructura MINEDU)', b: true }]);
    rows.push([{ v: `${au.nivel || ''} · ${au.grado || ''} ${au.seccion || ''}`.replace(/\s+/g, ' ').trim() }, '', { v: `Periodo: ${bimN ? perNom + ' ' + bimN : 'Todo el año'}` }]);
    rows.push([{ v: `Docente: ${docente}` }, '', { v: `Escala: ${vig ? 'Vigesimal (0–20)' : 'Literal (AD/A/B/C)'}` }, '', { v: `Emitido: ${hoy()}` }]);
    rows.push([]);
    rows.push([{ v: 'N°', b: true }, { v: 'DNI', b: true }, { v: 'Apellidos y Nombres', b: true },
      ...cursos.map(c => ({ v: c.nombre, b: true })),
      { v: 'Conclusiones descriptivas (estudiantes en inicio)', b: true }]);

    alumnos.forEach((al, i) => {
      const fila = [{ v: i + 1, n: true }, (al.dni || '').toString(), `${(al.apellidos || '').toUpperCase()}, ${al.nombres || ''}`.trim()];
      const enInicio = [];
      for (const c of cursos) {
        const r = promCurso(escala, al.id, c.id, bimN);
        if (vig) fila.push(r.num == null ? '' : Math.round(r.num * 5).toString());
        else fila.push(r.letra);
        const inicio = vig ? (r.num != null && r.num * 5 < 11) : (r.letra === 'C');
        if (inicio) enInicio.push(c.nombre);
      }
      fila.push(enInicio.length
        ? `En ${enInicio.join(', ')}: se encuentra en inicio; requiere acompañamiento para alcanzar los aprendizajes previstos. Se sugiere reforzamiento focalizado y seguimiento con la familia.`
        : '');
      rows.push(fila);
    });
    if (!alumnos.length) rows.push([{ v: 'Este aula aún no tiene alumnos.' }]);

    const marca = `${(au.grado || '').replace(/\s+/g, '')}${au.seccion || ''}`.replace(/[^\w-]/g, '') || 'aula';
    const nombre = `SIAGIE-${marca}-${bimN ? perNom[0] + bimN : 'anual'}-${hoy()}.xlsx`;
    return { buf: xlsx.libro('Notas', rows), nombre };
  }

  return { siagie };
}
module.exports = { crear };
