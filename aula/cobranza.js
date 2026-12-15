// 💰 Cobranza: semáforo de mensualidades por alumno (🟢 al día, 🟡 por vencer, 🔴 vencido/no pagó, ⚫ retirado/viaje).
// Costo cero: todo con node:sqlite. El color se calcula solo por la fecha de vencimiento; el ⚫ es manual (motivo).
// La secretaria y el director registran pagos y configuran el monto; el alumno y su familia ven su propio estado.
function crear({ q, q1, run, hoy, limpio, esStaff, aulaDe, veAlumno, alumnosVisibles, audit = () => {}, pushUsuario = () => {} }) {
  const API = {};
  const DIAS_AVISO = 7; // 🟡 "por vencer" si faltan 7 días o menos
  const EDITA = u => ['director', 'secretaria', 'dueno'].includes(u.rol); // quién puede registrar pagos y configurar (la secretaria sí)
  const MOTIVOS = { retirado: '⚫ Ya no vendrá (retirado)', viaje: '⚫ De viaje', congelado: '⚫ Matrícula congelada' };

  const diasEntre = (desde, hasta) => Math.round((new Date(hasta + 'T12:00:00') - new Date(desde + 'T12:00:00')) / 864e5);
  const addMeses = (fecha, meses, dia) => { const d = new Date((fecha || hoy()) + 'T12:00:00'); d.setMonth(d.getMonth() + (+meses || 1)); if (dia) d.setDate(Math.min(+dia, 28)); return d.toISOString().slice(0, 10); };
  const fmt = f => { try { return new Date(f + 'T12:00:00').toLocaleDateString('es-PE', { day: 'numeric', month: 'short' }); } catch (e) { return f; } };

  // Calcula el estado/color de un alumno a partir de su configuración de pago
  function estado(al) {
    const monto = al.pago_monto || 0, dia = al.pago_dia || null, vence = al.pago_vence || null;
    if (al.pago_baja) return { color: 'negro', label: MOTIVOS[al.pago_baja] || '⚫ ' + al.pago_baja, baja: al.pago_baja, monto, dia, vence };
    if (['verde', 'amarillo', 'rojo'].includes(al.pago_color)) { // color forzado a mano
      const et = { verde: '🟢 Al día (manual)', amarillo: '🟡 Por vencer (manual)', rojo: '🔴 Debe (manual)' };
      return { color: al.pago_color, label: et[al.pago_color], manual: true, monto, dia, vence };
    }
    if (!vence) return { color: 'rojo', label: '🔴 Sin registrar pago', sinRegistro: true, monto, dia, vence: null };
    const d = diasEntre(hoy(), vence);
    if (d < 0) { const m = Math.max(1, Math.ceil(-d / 30)); return { color: 'rojo', label: `🔴 Venció hace ${-d} día${-d === 1 ? '' : 's'}`, dias: d, mesesAtraso: m, monto, dia, vence }; }
    if (d <= DIAS_AVISO) return { color: 'amarillo', label: d === 0 ? '🟡 Vence hoy' : `🟡 Vence en ${d} día${d === 1 ? '' : 's'}`, dias: d, monto, dia, vence };
    return { color: 'verde', label: `🟢 Al día · paga hasta ${fmt(vence)}`, dias: d, monto, dia, vence };
  }

  const vista = al => { const e = estado(al); return { id: al.id, nombres: al.nombres, apellidos: al.apellidos || '', foto: !!al.foto, aula_id: al.aula_id, aula: al.aula || '', ...e }; };

  // 📋 Lista de cobranza: de un aula (?aula=) o de todo el colegio/instituto (secretaria/director)
  API['GET /api/cobranza'] = async ({ u, url }) => {
    if (!esStaff(u)) throw 403;
    const aid = url.searchParams.get('aula');
    const nomAula = {}; q('select id, nombre from aulas where colegio_id=?', u.colegio_id).forEach(a => nomAula[a.id] = a.nombre);
    let alumnos;
    if (aid) { const a = aulaDe(u, +aid); if (!a) throw 403; alumnos = q('select * from alumnos where aula_id=? order by apellidos, nombres', a.id); }
    else { if (!['director', 'secretaria', 'dueno'].includes(u.rol)) throw 'Elige un aula'; const vis = alumnosVisibles(u); alumnos = q('select * from alumnos where colegio_id=? order by aula_id, apellidos, nombres', u.colegio_id).filter(al => vis === null || vis.has(al.id)); }
    const lista = alumnos.map(al => vista({ ...al, aula: nomAula[al.aula_id] }));
    const resumen = { total: lista.length, verde: 0, amarillo: 0, rojo: 0, negro: 0, porCobrar: 0 };
    for (const x of lista) { resumen[x.color]++; if (x.color === 'rojo') resumen.porCobrar += (x.monto || 0) * (x.mesesAtraso || 1); }
    const aulas = ['director', 'secretaria', 'dueno'].includes(u.rol) ? q('select id, nombre from aulas where colegio_id=? order by nombre', u.colegio_id) : [];
    return { alumnos: lista, resumen, aulas, puedeEditar: EDITA(u), diasAviso: DIAS_AVISO };
  };

  // 👧 Estado de un solo alumno (lo usa su propio panel y el de su familia)
  API['GET /api/cobranza-alumno'] = async ({ u, url }) => {
    const id = +url.searchParams.get('alumno'); if (!id || !veAlumno(u, id)) throw 403;
    const al = q1('select * from alumnos where id=?', id); if (!al) throw 404;
    const e = estado(al);
    // a la familia/alumno le mostramos lo esencial, sin textos administrativos del ⚫
    return { color: e.color, label: e.color === 'negro' ? '⚫ Matrícula en pausa' : e.label, monto: e.monto || 0, vence: e.vence || null, puedeEditar: EDITA(u) };
  };

  // ✍️ Acciones de cobranza (solo secretaria/director/dueño): configurar, registrar pago, dar de baja/reactivar, forzar color
  API['POST /api/cobranza'] = async ({ u, b }) => {
    if (!EDITA(u)) throw 403; const id = +b.alumno_id; if (!id || !veAlumno(u, id)) throw 403;
    const al = q1('select * from alumnos where id=?', id); if (!al) throw 404;

    if (b.config) { // configurar monto de mensualidad y día de vencimiento
      const monto = Math.max(0, Math.min(99999, +b.monto || 0)), dia = Math.max(1, Math.min(28, +b.dia || al.pago_dia || 5));
      run('update alumnos set pago_monto=?, pago_dia=? where id=?', monto, dia, id); audit(u.id, 'cobranza-config', `alumno ${id} S/${monto} día ${dia}`);
      return vista({ ...al, aula: '', pago_monto: monto, pago_dia: dia });
    }
    if (b.pagar) { // registrar el pago de uno o varios meses: avanza la fecha de vencimiento
      const meses = Math.max(1, Math.min(24, +b.meses || 1)), metodo = limpio(b.metodo || 'efectivo', 20);
      const nuevo = addMeses(al.pago_vence, meses, al.pago_dia || 5), monto = al.pago_monto || +b.monto || 0;
      run('update alumnos set pago_vence=?, pago_color=null, pago_baja=null where id=?', nuevo, id);
      run('insert into mensualidades(alumno_id, colegio_id, periodo, monto, metodo, nota, registrado_por) values(?,?,?,?,?,?,?)', id, al.colegio_id, nuevo.slice(0, 7), monto * meses, metodo, limpio(b.nota || '', 200), u.id);
      audit(u.id, 'cobranza-pago', `alumno ${id} ${meses} mes(es) -> ${nuevo}`);
      return vista({ ...al, aula: '', pago_vence: nuevo, pago_color: null, pago_baja: null });
    }
    if (b.baja !== undefined) { // ⚫ ya no vendrá / de viaje  (o reactivar con baja:'')
      const motivo = b.baja ? (MOTIVOS[b.baja] ? b.baja : limpio(b.baja, 40)) : null;
      run('update alumnos set pago_baja=? where id=?', motivo, id); audit(u.id, 'cobranza-baja', `alumno ${id} ${motivo || 'reactivado'}`);
      return vista({ ...al, aula: '', pago_baja: motivo });
    }
    if (b.color !== undefined) { // forzar color a mano (o '' para volver a automático)
      const c = ['verde', 'amarillo', 'rojo'].includes(b.color) ? b.color : null;
      run('update alumnos set pago_color=? where id=?', c, id); audit(u.id, 'cobranza-color', `alumno ${id} ${c || 'auto'}`);
      return vista({ ...al, aula: '', pago_color: c });
    }
    throw 'Acción no reconocida';
  };

  // 📜 Historial de pagos de un alumno
  API['GET /api/cobranza-historial'] = async ({ u, url }) => {
    const id = +url.searchParams.get('alumno'); if (!id || !veAlumno(u, id)) throw 403;
    return { pagos: q('select id, periodo, monto, metodo, nota, creado from mensualidades where alumno_id=? order by id desc limit 60', id) };
  };

  return { API, estado };
}
module.exports = { crear };
