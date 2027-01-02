// 📚 Biblioteca común del Planificador: lo que un docente aprueba y decide compartir, otro lo usa y adapta SIN gastar IA.
// Reglas: nada se comparte sin aceptación; pasa validaciones por código; las versiones no se alteran; sin datos de alumnos ni del colegio.
// Confianza: «nuevo» → «confiable» (3 docentes más lo usaron en clase y lo aprobaron) · «observación» si tiene un error reportado.
const cneb = require('./cneb');
const documento = require('./documento');
const MOTIVOS = ['competencia equivocada', 'desempeño de otro grado', 'tiempos', 'redacción', 'otro'];
const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
const celda = t => String(t).replace(/\|/g, '/').replace(/\s+/g, ' ').trim();
const palabras = s => new Set(norm(s).split(' ').filter(w => w.length > 2 && !['del', 'los', 'las', 'una', 'con', 'para', 'por', 'que'].includes(w)));

// Niveles (cantidades configurables con AULA_NIVELES="3,15,40,100"). Las insignias suben solas.
function niveles(env) {
  const [a, b, c, d] = String((env || {}).AULA_NIVELES || '3,15,40,100').split(',').map(x => Math.max(1, parseInt(x, 10) || 0));
  return [{ nombre: 'Profe Colaborador', ic: '🥉', meta: 'aportes', n: a || 3, texto: 'aportes aprobados' }, { nombre: 'Profe Constructor', ic: '🥈', meta: 'usados', n: b || 15, texto: 'aportes usados por otros' }, { nombre: 'Profe Mentor', ic: '🥇', meta: 'valorados', n: c || 40, texto: 'aportes bien valorados' }, { nombre: 'Profe Insigne', ic: '🏅', meta: 'valorados', n: d || 100, texto: 'aportes bien valorados' }];
}

// Validaciones por código. Devuelve la lista de problemas (vacía = puede publicarse).
function validar(doc, prohibidos) {
  const p = doc.plan, md = doc.md, fallas = [];
  if (!['sesion', 'unidad'].includes(p.tipo)) return ['Solo se comparten unidades y sesiones.'];
  if (p.revision && p.revision.length) fallas.push('Requiere revisión: ' + p.revision.join(' '));
  if (p.incompleto || /\[\[|===/.test(md) || md.length < 300) fallas.push('El texto no está completo.');
  const of = cneb.oficial(p.area, p.nivel, p.grado);
  const filas = []; let dentro = false;
  for (const l of md.split('\n')) {
    if (/^##\s/.test(l)) dentro = /PROPÓSITOS DE APRENDIZAJE \(currículo oficial\)/.test(l);
    else if (dentro && l.trim().startsWith('|') && !/^\|\s*(Competencia\s*\||-{2,})/.test(l.trim())) filas.push(l.trim().replace(/^\||\|$/g, '').split('|').map(x => x.trim()));
  }
  if (!of || !filas.length) fallas.push('Falta la tabla oficial de propósitos de aprendizaje.');
  else {
    let actual = null;
    for (const [comp, caps, des] of filas) {
      if (comp) actual = of.comps.find(c => celda(c.nombre) === comp) || null;
      if (!actual || (comp && caps !== celda(actual.caps.join('. ')))) { fallas.push('Las competencias o capacidades no son idénticas a las oficiales.'); break; }
      if (!actual.des.some(x => celda(x.texto) === des)) { fallas.push(actual.des.length ? 'Hay un desempeño que no es de ese grado o fue modificado.' : 'Los desempeños oficiales de ese nivel aún no están cargados en ProfeTok.'); break; }
    }
  }
  if (p.tipo === 'sesion') {
    const total = parseInt((/(\d{2,3})\s*min/i.exec(p.duracion || '') || [])[1], 10) || 90;
    const momento = m => { const r = new RegExp(m + '[^\\n\\d]{0,40}(\\d{1,3})\\s*(?:min|’|\')', 'i').exec(md); return r ? +r[1] : null; };
    const t = ['INICIO', 'DESARROLLO', 'CIERRE'].map(momento);
    if (t.some(x => x === null)) fallas.push('No encuentro los minutos de Inicio, Desarrollo y Cierre (escríbelos como «INICIO (15 minutos)»).');
    else if (t[0] + t[1] + t[2] !== total) fallas.push(`Los tiempos suman ${t[0] + t[1] + t[2]} minutos y la sesión dura ${total}.`);
  }
  const propio = documento.sinDatos(md); // los datos generales no se comparten
  const todo = ' ' + norm(propio + ' ' + doc.titulo + ' ' + (p.contexto || '')) + ' ';
  if (prohibidos.some(x => todo.includes(' ' + x + ' '))) fallas.push('Aparece el nombre del colegio, del docente o de un alumno. Quítalo antes de compartir.');
  if (/(^|\D)\d{8}(\D|$)/.test(propio)) fallas.push('Aparece un número de 8 cifras (¿un DNI?). Quítalo antes de compartir.');
  return fallas;
}

function crear({ q, q1, run, limpio, E, ia, leerDoc, colocar, heredar }) {
  run(`create table if not exists bib_items (id integer primary key, tipo text, anio integer, nivel text, grado text, area text, autor_id integer, autor_visible integer default 0, creado text default (datetime('now')))`);
  run(`create table if not exists bib_versiones (bib_id integer, n integer, titulo text, tema text, duracion text, contexto text, md text, items text, creado text default (datetime('now')), primary key(bib_id, n))`);
  run(`create table if not exists bib_usos (bib_id integer, usuario_id integer, version integer, voto text, creado text default (datetime('now')), primary key(bib_id, usuario_id))`);
  run(`create table if not exists bib_reportes (id integer primary key, bib_id integer, version integer, usuario_id integer, seccion text, motivo text, detalle text, resuelto integer default 0, creado text default (datetime('now')))`);
  // Fase 4: revisores de especialidad (solicitud + currículum, aprueba ProfeTok) y permiso de difusión.
  run(`create table if not exists bib_revisores (usuario_id integer, area text, mensaje text, cv blob, estado text default 'pendiente', codigo text, creado text default (datetime('now')), resuelto text, primary key(usuario_id, area))`);
  run(`create table if not exists bib_difusion (usuario_id integer primary key, desde text default (datetime('now')))`);
  const API = {};
  const esRevisor = (uid, area) => !!q1("select 1 ok from bib_revisores where usuario_id=? and area=? and estado='aprobado'", uid, area);
  const gestiona = u => ['docente', 'director', 'dueno'].includes(u.rol);
  const solo = u => { if (!gestiona(u)) throw 403; };

  const ultima = id => q1('select * from bib_versiones where bib_id=? order by n desc limit 1', id);
  const abiertos = (id, n) => q1('select count(*) n from bib_reportes where bib_id=? and version=? and resuelto=0', id, n).n;
  const aprobaron = (it, n) => q1("select count(*) n from bib_usos where bib_id=? and version=? and voto='si' and usuario_id<>?", it.id, n, it.autor_id).n;
  const usos = it => q1('select count(*) n from bib_usos where bib_id=? and usuario_id<>?', it.id, it.autor_id).n;
  function ficha(it, u) {
    const v = ultima(it.id), ok = aprobaron(it, v.n);
    const estado = abiertos(it.id, v.n) ? 'observacion' : ok >= 3 ? 'confiable' : 'nuevo';
    const autor = it.autor_visible ? (q1('select nombre from usuarios where id=?', it.autor_id)?.nombre || '') : '';
    const insignia = it.autor_visible ? insigniaDe(it.autor_id, it.area) : '';
    return { id: it.id, version: v.n, tipo: it.tipo, titulo: v.titulo, anio: it.anio, nivel: it.nivel, grado: it.grado, area: it.area, duracion: v.duracion, contexto: v.contexto, estado, usos: usos(it), aprobaron: ok, autor, insignia, mio: it.autor_id === u.id };
  }

  // Lo que no puede aparecer en algo compartido: colegio, docente y alumnos del colegio del autor.
  function prohibidos(u) {
    const out = [q1('select nombre from colegios where id=?', u.colegio_id)?.nombre, q1('select nombre from usuarios where id=?', u.id)?.nombre];
    for (const a of q('select nombres, apellidos from alumnos where colegio_id=?', u.colegio_id)) {
      const n = String(a.nombres || '').trim().split(/\s+/)[0], ap = String(a.apellidos || '').trim().split(/\s+/)[0];
      if (n && ap) out.push(n + ' ' + ap, a.nombres + ' ' + a.apellidos);
    }
    return out.map(norm).filter(x => x.length >= 5 && x.includes(' '));
  }

  // Buscar antes de gastar IA. Los materiales con un error reportado no se recomiendan.
  API['POST /api/bib/buscar'] = async ({ u, b }) => {
    solo(u);
    let f = { tipo: b.tipo, anio: +b.anio, nivel: b.nivel, grado: b.grado, area: b.area }, tema = b.tema || '';
    if (b.padre) { const h = heredar(u, b.tipo, b.padre, b.num); f = { tipo: b.tipo, ...h.base }; tema = h.item; }
    const cond = [], val = [];
    for (const k of ['tipo', 'anio', 'nivel', 'grado', 'area']) if (f[k]) { cond.push(k + '=?'); val.push(f[k]); }
    const pedido = palabras(tema);
    const res = q('select * from bib_items' + (cond.length ? ' where ' + cond.join(' and ') : '') + ' order by id desc limit 400', ...val).map(it => {
      const v = ultima(it.id), tiene = palabras(v.tema + ' ' + v.titulo), comunes = [...pedido].filter(w => tiene.has(w)).length;
      return { ...ficha(it, u), parecido: pedido.size ? comunes / pedido.size : 0 };
    }).filter(x => x.estado !== 'observacion' && (!pedido.size || x.parecido >= 0.5))
      .sort((a, b) => b.parecido - a.parecido || (b.estado === 'confiable') - (a.estado === 'confiable') || b.aprobaron - a.aprobaron || b.usos - a.usos).slice(0, 12);
    return { resultados: res };
  };

  API['GET /api/bib/ver'] = async ({ u, url }) => {
    solo(u); const it = q1('select * from bib_items where id=?', +url.searchParams.get('id')); if (!it) throw 404;
    return { ...ficha(it, u), texto: ultima(it.id).md.replace('[[DATOS]]\n', '') };
  };

  // «Usar y adaptar»: copia en los documentos del docente, atada a una versión fija. No usa IA.
  API['POST /api/bib/usar'] = async ({ u, b }) => {
    solo(u); const it = q1('select * from bib_items where id=?', +b.bib); if (!it) throw 'Ese material ya no está.';
    const v = ultima(it.id); if (abiertos(it.id, v.n)) throw 'Ese material está en observación por un error reportado.';
    const suelta = it.tipo === 'sesion' && !!b.suelta;
    const h = suelta ? { base: { anio: it.anio, nivel: it.nivel, grado: it.grado, area: it.area, seccion: limpio(b.seccion, 10) }, item: v.tema } : heredar(u, it.tipo, b.padre, b.num);
    if (['anio', 'nivel', 'grado', 'area'].some(k => String(h.base[k]) !== String(it[k]))) throw 'Ese material es de otro grado, área o año.';
    const plan = { tipo: it.tipo, ...h.base, ...(suelta ? { suelta: true } : { padre: h.padre.id, num: h.num }), items: JSON.parse(v.items || '[]'), incompleto: false, tema: v.tema, duracion: v.duracion, origen: { bib: it.id, version: v.n } };
    if (it.tipo === 'unidad') { plan.inicio = Math.max(1, Math.min(45, Math.floor(+b.inicio) || 1)); plan.porSemana = Math.max(1, Math.min(10, Math.floor(+b.porSemana) || 2)); }
    if (it.tipo === 'sesion') plan.planificada = new Date().toISOString();
    const titulo = `${it.tipo === 'unidad' ? 'Unidad ' + (h.num || '') : suelta ? 'Clase suelta' : 'Sesión ' + h.num} — ${h.item}`.slice(0, 120);
    const md = v.md.replace('[[DATOS]]', () => documento.datos(q1, u, plan));
    const id = colocar(u, titulo, md, plan);
    if (it.autor_id !== u.id) run('insert into bib_usos(bib_id, usuario_id, version) values(?,?,?) on conflict(bib_id, usuario_id) do update set version=excluded.version, voto=case when version=excluded.version then voto else null end', it.id, u.id, v.n);
    return { id, titulo, texto: md, items: plan.items };
  };

  // Antes de compartir: qué dicen las validaciones.
  API['POST /api/bib/validar'] = async ({ u, b }) => {
    solo(u); const d = leerDoc(u, b.id); if (!d) throw 'Documento no válido';
    return { fallas: validar(d, prohibidos(u)) };
  };
  // Segunda mirada de la IA (con la clave del docente): propone cambios, nunca publica ni modifica.
  API['POST /api/bib/revisar'] = async ({ u, b }) => {
    solo(u); const d = leerDoc(u, b.id); if (!d) throw 'Documento no válido';
    const t = await ia([{ role: 'system', content: 'Eres especialista pedagógico del Perú. Revisa coherencia (propósito, actividades, evidencia y criterios) y redacción. Responde en máximo 6 líneas numeradas con cambios concretos. No propongas cambiar los textos oficiales de competencias, capacidades ni desempeños. Si está bien, dilo en una línea.' }, { role: 'user', content: documento.sinDatos(d.md).slice(0, 14000) }], 700, { u });
    return { sugerencias: String(t || '').trim() };
  };
  API['POST /api/bib/publicar'] = async ({ u, b }) => {
    solo(u); const d = leerDoc(u, b.id); if (!d) throw 'Documento no válido';
    if (!b.aprobado || !b.compartir) throw 'Para compartir marca tu aprobación y tu consentimiento.';
    const fallas = validar(d, prohibidos(u)); if (fallas.length) throw fallas.join(' ');
    const p = d.plan, visible = b.autor ? 1 : 0, comun = documento.sinDatos(d.md, '[[DATOS]]');
    // Una mejora del propio autor es una versión nueva; la de otro docente, un aporte aparte (nadie altera lo ajeno).
    const prev = p.origen && q1('select * from bib_items where id=?', p.origen.bib);
    let it = prev && prev.autor_id === u.id ? prev : null;
    if (prev && !it && ultima(prev.id).md === comun) throw 'No has cambiado nada respecto del material que usaste.';
    if (it && ultima(it.id).md === comun) throw 'Ya está compartido tal cual.';
    if (!it) {
      if (q1('select 1 ok from bib_items i join bib_versiones v on v.bib_id=i.id where i.autor_id=? and v.md=?', u.id, comun)) throw 'Ya está compartido tal cual.';
      const id = run('insert into bib_items(tipo, anio, nivel, grado, area, autor_id, autor_visible) values(?,?,?,?,?,?,?)', p.tipo, p.anio, p.nivel, p.grado, p.area, u.id, visible).lastInsertRowid;
      it = q1('select * from bib_items where id=?', id);
    } else run('update bib_items set autor_visible=? where id=?', visible, it.id);
    const n = (q1('select max(n) n from bib_versiones where bib_id=?', it.id).n || 0) + 1;
    const tema = p.tema || d.titulo.replace(/^[^—]*—\s*/, '');
    run('insert into bib_versiones(bib_id, n, titulo, tema, duracion, contexto, md, items) values(?,?,?,?,?,?,?,?)', it.id, n, limpio(tema, 120), limpio(tema, 300), p.duracion || '', limpio(p.contexto, 200), comun, JSON.stringify(p.items || []));
    return { bib: it.id, version: n };
  };

  // «¿Te funcionó?»: solo quien lo usó y marcó la clase como realizada; un voto por docente; el autor no vota.
  API['POST /api/bib/voto'] = async ({ u, b }) => {
    solo(u); const d = leerDoc(u, b.id), voto = ['si', 'cambios', 'no'].includes(b.voto) ? b.voto : '';
    if (!d || !d.plan.origen || !d.plan.realizada || !voto) throw 'Primero marca la clase como realizada.';
    const it = q1('select * from bib_items where id=?', d.plan.origen.bib); if (!it || it.autor_id === u.id) throw 'No se puede votar este material.';
    run('insert into bib_usos(bib_id, usuario_id, version, voto) values(?,?,?,?) on conflict(bib_id, usuario_id) do update set version=excluded.version, voto=excluded.voto', it.id, u.id, d.plan.origen.version, voto);
    return { ok: 1 };
  };
  API['POST /api/bib/reportar'] = async ({ u, b }) => {
    solo(u); const it = q1('select * from bib_items where id=?', +b.bib); if (!it) throw 'Ese material ya no está.';
    const motivo = MOTIVOS.includes(b.motivo) ? b.motivo : 'otro', n = ultima(it.id).n;
    if (q1('select 1 ok from bib_reportes where bib_id=? and version=? and usuario_id=? and resuelto=0', it.id, n, u.id)) throw 'Ya lo reportaste; está en observación.';
    run('insert into bib_reportes(bib_id, version, usuario_id, seccion, motivo, detalle) values(?,?,?,?,?,?)', it.id, n, u.id, limpio(b.seccion, 100), motivo, limpio(b.detalle, 500));
    return { ok: 1 };
  };

  // El autor (o ProfeTok) retira un material de la biblioteca. Las copias que otros ya hicieron siguen siendo suyas.
  API['POST /api/bib/quitar'] = async ({ u, b }) => {
    solo(u); const it = q1('select * from bib_items where id=?', +b.bib); if (!it) throw 'Ese material ya no está.';
    if (it.autor_id !== u.id && u.rol !== 'dueno') throw 403;
    for (const t of ['bib_versiones', 'bib_usos', 'bib_reportes']) run(`delete from ${t} where bib_id=?`, it.id);
    run('delete from bib_items where id=?', it.id); return { ok: 1 };
  };

  // Aportes propios, nivel e insignia.
  function medidas(uid) {
    const mios = q('select * from bib_items where autor_id=?', uid);
    return { aportes: mios.length, usados: mios.filter(it => usos(it) > 0).length, valorados: mios.filter(it => q1("select count(*) n from bib_usos where bib_id=? and voto='si' and usuario_id<>?", it.id, uid).n > 0).length };
  }
  const nivelDe = uid => { const m = medidas(uid); return { medidas: m, logrados: niveles(E).filter(n => m[n.meta] >= n.n), siguiente: niveles(E).find(n => m[n.meta] < n.n) || null }; };
  const insigniaDe = (uid, area) => [nivelDe(uid).logrados.slice(-1).map(n => n.ic + ' ' + n.nombre)[0], esRevisor(uid, area) ? '🔍 Revisor de ' + area : ''].filter(Boolean).join(' · ');
  // Un error lo puede dar por resuelto el autor, el revisor de esa área, o un Profe Mentor que ya aporta en ella.
  const puedeAtender = (u, it) => it.autor_id === u.id || esRevisor(u.id, it.area) || (nivelDe(u.id).logrados.some(n => n.meta === 'valorados') && !!q1('select 1 ok from bib_items where autor_id=? and area=?', u.id, it.area));
  API['GET /api/bib/mio'] = async ({ u }) => {
    solo(u);
    const reportes = q('select r.*, i.autor_id, i.area from bib_reportes r join bib_items i on i.id=r.bib_id where r.resuelto=0 order by r.id desc limit 100')
      .filter(r => puedeAtender(u, { autor_id: r.autor_id, area: r.area })).map(r => ({ id: r.id, bib: r.bib_id, seccion: r.seccion, motivo: r.motivo, detalle: r.detalle, titulo: ultima(r.bib_id).titulo }));
    const revisor = q('select area, estado, codigo, resuelto, creado from bib_revisores where usuario_id=? order by area', u.id);
    return { ...nivelDe(u.id), revisor, nombre: q1('select nombre from usuarios where id=?', u.id)?.nombre || '', difusion: !!q1('select 1 ok from bib_difusion where usuario_id=?', u.id), aportes: q('select * from bib_items where autor_id=? order by id desc limit 100', u.id).map(it => ficha(it, u)), reportes };
  };
  API['POST /api/bib/resolver'] = async ({ u, b }) => {
    solo(u); const r = q1('select * from bib_reportes where id=?', +b.id), it = r && q1('select * from bib_items where id=?', r.bib_id);
    if (!it || !puedeAtender(u, it)) throw 403;
    run('update bib_reportes set resuelto=1 where id=?', r.id); return { ok: 1 };
  };
  API['POST /api/bib/difusion'] = async ({ u, b }) => {
    solo(u);
    if (b.permiso) run('insert into bib_difusion(usuario_id) values(?) on conflict(usuario_id) do nothing', u.id); else run('delete from bib_difusion where usuario_id=?', u.id);
    return { difusion: !!b.permiso };
  };
  // Solicitud para revisar una especialidad. El currículum es dato personal: solo lo ve ProfeTok.
  API['POST /api/bib/solicitar'] = async ({ u, b }) => {
    solo(u); const area = limpio(b.area, 60);
    if (!area) throw 'Elige tu especialidad.';
    if (!b.consentimiento) throw 'Autoriza el uso de tu currículum para evaluar la solicitud.';
    const cv = Buffer.from(String(b.cv || '').replace(/^data:[^,]*,/, ''), 'base64');
    if (cv.length < 100 || cv.subarray(0, 4).toString() !== '%PDF') throw 'Adjunta tu currículum en PDF.';
    if (cv.length > 2 * 1024 * 1024) throw 'El PDF pesa más de 2 MB. Redúcelo e inténtalo otra vez.';
    if (esRevisor(u.id, area)) throw 'Ya eres revisor de esa área.';
    run("insert into bib_revisores(usuario_id, area, mensaje, cv) values(?,?,?,?) on conflict(usuario_id, area) do update set mensaje=excluded.mensaje, cv=excluded.cv, estado='pendiente', creado=datetime('now'), resuelto=null", u.id, area, limpio(b.mensaje, 500), cv);
    return { ok: 1 };
  };
  API['POST /api/bib/retirar'] = async ({ u, b }) => { solo(u); run('delete from bib_revisores where usuario_id=? and area=?', u.id, String(b.area || '')); return { ok: 1 }; };

  const soloProfeTok = u => { if (u.rol !== 'dueno') throw 403; };
  const persona = 'u.nombre, u.email, (select nombre from colegios where id=u.colegio_id) colegio';
  API['GET /api/bib/admin'] = async ({ u }) => {
    soloProfeTok(u);
    return {
      solicitudes: q(`select r.usuario_id uid, r.area, r.mensaje, r.estado, r.creado, ${persona} from bib_revisores r join usuarios u on u.id=r.usuario_id order by r.estado<>'pendiente', r.creado desc`),
      difusion: q(`select d.usuario_id uid, d.desde, ${persona} from bib_difusion d join usuarios u on u.id=d.usuario_id order by u.nombre`)
        .map(p => ({ ...p, aportes: q('select * from bib_items where autor_id=?', p.uid).map(it => ultima(it.id).titulo) }))
    };
  };
  API['GET /api/bib/cv'] = async ({ u, url }) => {
    soloProfeTok(u); const r = q1('select cv from bib_revisores where usuario_id=? and area=?', +url.searchParams.get('uid'), url.searchParams.get('area'));
    if (!r || !r.cv) throw 404; return { pdf: Buffer.from(r.cv).toString('base64') };
  };
  // Aprobar da la constancia; rechazar (o retirar) borra el currículum.
  API['POST /api/bib/decidir'] = async ({ u, b }) => {
    soloProfeTok(u); const uid = +b.uid, area = String(b.area || '');
    if (!q1('select 1 ok from bib_revisores where usuario_id=? and area=?', uid, area)) throw 404;
    if (b.aprobar) run("update bib_revisores set estado='aprobado', codigo=coalesce(codigo, ?), resuelto=datetime('now') where usuario_id=? and area=?", 'PT-' + require('crypto').randomBytes(4).toString('hex').toUpperCase(), uid, area);
    else run("update bib_revisores set estado='rechazado', cv=null, codigo=null, resuelto=datetime('now') where usuario_id=? and area=?", uid, area);
    return { ok: 1 };
  };
  return { API };
}
module.exports = { crear, validar, niveles, MOTIVOS };
