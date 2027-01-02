// 🛠️ Herramientas de creación del Centro (Etapa 1B): Planificador de clases y Generador de fichas.
// Reutilizan el MISMO motor de IA de Libretín (interactivo.js): la clave propia del docente si la conectó,
// o la IA compartida de ProfeTok, con el mismo tope diario. No se duplica la lógica de IA.
// Devuelven contenido estructurado del CNEB, listo para guardar (con /api/centro/trabajo) e imprimir.
// Privacidad (Ley 29733): a la IA solo va el TEMA y parámetros pedagógicos; NUNCA datos de alumnos.
const { extraer } = require('./jsonia'); // parseo robusto del JSON de la IA (repara comas faltantes, cercos, texto cortado…)
const cneb = require('./cneb'); // competencias/capacidades oficiales del CNEB para inyectarlas en el Planificador
const doc = require('./documento'); // datos generales, calendarización, nombres cortos y títulos: los pone el código
const rev = require('./revision'); // revisión automática antes de mostrar
const arm = require('./armado'); // unidades, semanas de evaluación y enfoques, puestos por el código
function crear({ limpio, ia, tope, leerClave, E, iaPropia, iakeys, q, q1, run }) {
  const gestiona = u => ['docente', 'director', 'dueno'].includes(u.rol); // la secretaria no crea contenido pedagógico
  const iaActiva = () => !!(E.AULA_SF_URL && E.AULA_IA_TOKEN);
  // ¿Tiene IA propia (panel nuevo «🔌 Mis IA» o clave antigua)? Exime del tope y activa la función aunque no haya cupo compartido.
  const tienePropia = uid => { try { return iaPropia ? !!iaPropia(uid) : !!leerClave(uid); } catch (e) { return !!leerClave(uid); } };
  const NIVELES = ['inicial', 'primaria', 'secundaria'];
  const API = {};

  async function generar(u, sistema, pedido, max) {
    if (!gestiona(u)) throw 403;
    if (!tienePropia(u.id) && tope(u.id, 40)) throw 'Por hoy ya creaste bastante material, profe. Volvamos mañana 🙂';
    if (!iaActiva() && !tienePropia(u.id)) return { texto: '', aviso: 'Para usar la IA, conecta tu propia clave en «🔌 Mis IA» (Google Gemini es gratis, toma 1 minuto).' };
    const texto = await ia([{ role: 'system', content: sistema }, { role: 'user', content: pedido }], max, { u });
    return { texto: String(texto || '').trim() };
  }

  // 🔎 Revisión automática: código + segunda mirada de IA. Corrige solo lo que falla (máximo 2 intentos)
  // antes de mostrar; el aviso al docente es el último recurso.
  const bloqueDe = (texto, m) => ((new RegExp('===\\s*' + m + '\\s*===([\\s\\S]*?)(?====|$)').exec(texto) || [])[1] || '').trim();
  async function revisar(u, e) {
    let { md, items, orden, enfoques, unidades } = e, aviso = '';
    const comprobar = () => rev.problemas({ ...e, md, items, orden, enfoques, unidades });
    const completo = () => e.armar(md, enfoques, unidades);
    let sugerencias = [];
    unidades = unidades.map(arm.normalizar);
    const segunda = async () => {
      try {
        const texto = doc.sinDatos(completo()).slice(0, 14000), contexto = e.contexto ? 'Consideraciones del docente: ' + e.contexto + '\n\n' : '';
        const t = String(await ia([{ role: 'system', content: 'Revisas documentos pedagógicos del Perú. Responde una observación por línea, con este formato:\nCONTRADICCION | frase exacta 1 | frase exacta 2 | explicación de máximo 12 palabras\nSUGERENCIA | consejo de máximo 20 palabras\nCONTRADICCION es solo un choque claro y comprobable entre dos frases copiadas literalmente (p. ej. «no hay internet» y «buscan en internet», o usar algo antes de producirlo). Gustos de estilo o pedagogía son SUGERENCIA. Con «pocos materiales» los impresos sencillos (fichas, carteles, fotocopias) SÍ están permitidos. Máximo 3 de cada tipo. Si no hay nada responde exactamente OK.' }, { role: 'user', content: contexto + texto }], 700, { u }) || '').trim();
        if (!t) throw 0;
        const r = rev.leerRevision(t, contexto + texto); sugerencias = r.sugerencias; return r.fallas;
      } catch (err) { aviso = 'No se pudo hacer la segunda revisión de la IA. Léelo con atención.'; return []; }
    };
    // Los enfoques sin una actitud visible se intentan corregir; si siguen así, quedan como sugerencia (no bloquean).
    const flojos = () => rev.sinActitud(e.tipo === 'anual' ? arm.enfoquesDeUnidades(unidades) : (enfoques || [])).map(x => `La actividad «${x.actividad}» no muestra la actitud del ${x.enfoque}. Reescribe SOLO esa actividad como una acción concreta, en una frase natural y sin paréntesis.`);
    let fallas = comprobar(); if (!fallas.length) fallas = await segunda();
    for (let i = 0; i < 2 && (fallas.length || (!i && !e.soloTexto && flojos().length)); i++) {
      let r = '';
      try { r = String(await ia([{ role: 'system', content: 'Corriges un documento pedagógico. Devuelve SOLO lo que cambia: las secciones, cada una completa y con su mismo título «## », y si hace falta estos bloques completos: ===LISTA=== (títulos de las sesiones), ===ORDEN=== («1 | produce: a | necesita: nada»), ===UNIDADES=== (SOLO las unidades que cambian, cada una así: «### 1», «TITULO:», «SITUACION: … Reto: ¿…?», «COMPETENCIAS:», «ACTIVIDADES: a; b; c», «ENFOQUES: Enfoque ambiental -> 2», con el número de la actividad), ===ENFOQUES=== («Enfoque ambiental | número de unidad o sesión, o momento | actividad»). No expliques. Sin códigos como C1 o D2. Los enfoques solo pueden ser: ' + cneb.ENFOQUES.join('; ') + '.' }, { role: 'user', content: `PROBLEMAS A CORREGIR:\n${[...fallas, ...(e.soloTexto ? [] : flojos())].join('\n')}\n${e.nSesiones ? 'Deben ser ' + e.nSesiones + ' sesiones.\n' : ''}${e.nUnidades ? 'Deben ser ' + e.nUnidades + ' unidades.\n' : ''}${e.sinEq ? 'No hay equipos ni internet.\n' : ''}\nDOCUMENTO:\n${doc.sinDatos(completo()).slice(0, 14000)}` }], 4500, { u }) || ''); } catch (err) { aviso = 'Tu IA no pudo terminar la corrección.'; break; }
      const limpio2 = r.replace(/===\s*FIN\s*===/g, '');
      md = rev.reemplazar(md, doc.sinCodigos(limpio2.split(/===\s*(?:LISTA|ORDEN|UNIDADES|ENFOQUES)\s*===/)[0], e.of), e.tipo, e.soloTexto);
      if (e.tipo === 'unidad' && bloqueDe(limpio2, 'LISTA')) items = lista(bloqueDe(limpio2, 'LISTA'));
      if (e.tipo === 'unidad' && bloqueDe(limpio2, 'ORDEN')) orden = rev.leerOrden(bloqueDe(limpio2, 'ORDEN'));
      if (e.tipo === 'anual' && bloqueDe(limpio2, 'UNIDADES')) { const nuevas = arm.leerUnidades(doc.sinCodigos(bloqueDe(limpio2, 'UNIDADES'), e.of)); unidades = [...unidades.filter(x => !nuevas.some(n => n.num === x.num)), ...nuevas].sort((a, b) => a.num - b.num); } // solo se rehace el bloque con error
      if (bloqueDe(limpio2, 'ENFOQUES')) enfoques = arm.leerEnfoques(doc.sinCodigos(bloqueDe(limpio2, 'ENFOQUES'), e.of), e.tipo, e.tipo === 'anual' ? e.nUnidades : items.length);
      fallas = comprobar(); if (!fallas.length) fallas = await segunda();
    }
    const extraSug = e.soloTexto ? [] : flojos();
    return { md: doc.concordar(completo()), cuerpo: md, enfoques, items, orden, unidades, revision: fallas, sugerencias: [...extraSug, ...sugerencias].slice(0, 4), aviso };
  }

  // Junta el texto de la IA con lo que pone el código (datos, tablas, orden de secciones y calendario).
  function armador(u, tipo, base, dur) {
    const cabeza = doc.datos(q1, u, { tipo, ...base, duracion: dur });
    return (cuerpoMd, enf, unis) => {
      const texto = doc.sinDatos(cuerpoMd);
      if (!texto.trim()) return '';
      // Solo se muestran los enfoques que coinciden con una actividad de su lugar.
      const filas = tipo === 'anual' ? arm.enfoquesDeUnidades(unis) : arm.enfoquesQueCoinciden(enf, texto, tipo);
      const partes = [texto, arm.tablaEnfoques(filas, tipo), tipo === 'anual' ? arm.tablaUnidades(base.unidades, unis) : ''].filter(Boolean).join('\n\n');
      return doc.concordar([cabeza, arm.plantilla(partes, tipo), tipo === 'anual' ? arm.calendarizacion(base.periodos, base.horas) : ''].filter(Boolean).join('\n\n'));
    };
  }

  // Botón «Corregir»: vuelve a pasar la corrección automática sobre un documento marcado.
  API['POST /api/herr/corregir'] = async ({ u, b }) => {
    if (!gestiona(u)) throw 403;
    const d = leerDoc(u, b.id); if (!d || !(d.plan.revision || []).length) throw 'Ese documento no tiene nada que corregir.';
    if (!tienePropia(u.id) && (tope(u.id, 40) || !iaActiva())) throw 'Conecta tu clave en «🔌 Mis IA» para corregir.';
    const p = d.plan, br = p.borrador, of = cneb.oficial(p.area, p.nivel, p.grado);
    const comun = { tipo: p.tipo, sinEq: p.sinEquipos, contexto: p.contexto, of, items: p.items || [], orden: p.orden || [] };
    const rv = await revisar(u, br
      ? { ...comun, md: br.cuerpo, enfoques: br.enfoques, unidades: br.unidades, nSesiones: br.nSesiones, nUnidades: br.nUnidades, armar: armador(u, p.tipo, p, p.duracion) }
      : { ...comun, md: d.md, enfoques: null, unidades: [], soloTexto: true, armar: x => x }); // editado a mano
    if (rv.aviso && rv.revision.length) throw rv.aviso;
    const titulos = p.tipo === 'anual' && br ? (p.items || []).map((x, i) => limpio(rv.unidades.find(n => n.num === i + 1)?.titulo, 200) || x) : rv.items;
    ponerDoc(d.id, null, rv.md, { ...p, items: titulos, orden: rv.orden.length ? rv.orden : undefined, revision: rv.revision.length ? rv.revision : undefined, sugerencias: rv.sugerencias.length ? rv.sugerencias : undefined,
      ...(br ? { borrador: { ...br, cuerpo: rv.cuerpo, enfoques: rv.enfoques, unidades: rv.unidades } } : {}), ...(p.tipo === 'anual' && br ? { bloques: rv.unidades } : {}) });
    return { id: d.id, titulo: d.titulo, texto: rv.md, revision: rv.revision };
  };

  // 🗂️ Planificador en CADENA: programación anual → unidad → sesión. Cada documento nace del anterior y hereda
  // nivel, grado, área y año. Única excepción: la «clase suelta» (una sesión marcada fuera de la programación).
  const leerDoc = (u, id) => {
    const r = q1("select id, titulo, datos from ch_trabajos where id=? and usuario_id=? and tool='planificador'", +id || 0, u.id);
    if (!r) return null;
    try { const d = JSON.parse(r.datos); return d && d.plan ? { id: r.id, titulo: r.titulo, md: d.md || '', plan: d.plan } : null; } catch (e) { return null; }
  };
  const lista = v => (Array.isArray(v) ? v : String(v || '').split('\n')).map(x => limpio(String(x).replace(/^\s*(?:(?:unidad|sesi[oó]n)\s*)?\d{1,2}\s*[.):-]\s*/i, ''), 200)).filter(Boolean).slice(0, 40);
  const guardarDoc = (u, titulo, md, plan) => run("insert into ch_trabajos(usuario_id, colegio_id, tool, titulo, datos, actualizado) values(?,?,'planificador',?,?,datetime('now'))", u.id, u.colegio_id, limpio(titulo, 120), JSON.stringify({ _pt: 1, md, plan })).lastInsertRowid;
  run('create table if not exists ch_calendario (usuario_id integer, anio integer, datos text, primary key(usuario_id, anio))');
  const datosBase = b => ({ seccion: limpio(b.seccion, 10), nivel: NIVELES.includes(b.nivel) ? b.nivel : '', grado: limpio(b.grado, 30), area: limpio(b.area, 50), anio: Math.min(2100, Math.max(2026, Number(b.anio) || new Date().getFullYear())) });

  const ponerDoc = (id, titulo, md, plan) => run("update ch_trabajos set titulo=coalesce(?, titulo), datos=?, actualizado=datetime('now') where id=?", titulo ? limpio(titulo, 120) : null, JSON.stringify({ _pt: 1, md, plan }), id);
  const ahora = () => new Date().toISOString();
  // Calendario del docente (fechas editables). Por defecto, el año escolar 2027.
  const CAL = { 2027: ['2027-03-08', '2027-07-23', '2027-08-09', '2027-12-17'], 2026: ['2026-03-16', '2026-07-24', '2026-08-10', '2026-12-18'] };
  const fechaOk = f => /^\d{4}-\d{2}-\d{2}$/.test(f || '') && !isNaN(Date.parse(f));
  API['POST /api/herr/calendario'] = async ({ u, b }) => {
    if (!gestiona(u)) throw 403;
    const anio = Math.floor(+b.anio), f = [b.ini1, b.fin1, b.ini2, b.fin2].map(String);
    if (!(anio >= 2026 && anio <= 2100) || !f.every(fechaOk) || !(f[0] < f[1] && f[1] < f[2] && f[2] < f[3])) throw 'Revisa las fechas: deben ir en orden.';
    run('insert into ch_calendario(usuario_id, anio, datos) values(?,?,?) on conflict(usuario_id, anio) do update set datos=excluded.datos', u.id, anio, JSON.stringify(f));
    return { ok: 1 };
  };
  // Marcas del docente sobre una sesión. «Planificada» la pone el sistema al guardar el documento completo.
  API['POST /api/herr/marca'] = async ({ u, b }) => {
    if (!gestiona(u)) throw 403;
    const d = leerDoc(u, b.id), m = ['revisada', 'realizada'].includes(b.marca) ? b.marca : '';
    if (!d || d.plan.tipo !== 'sesion' || !m) throw 'Marca no válida';
    const plan = { ...d.plan, [m]: b.on ? ahora() : null }; ponerDoc(d.id, null, d.md, plan);
    return { [m]: plan[m] };
  };
  // Mover una sesión a otra semana (no duplica nada: la semana es un dato de su unidad).
  API['POST /api/herr/mover'] = async ({ u, b }) => {
    if (!gestiona(u)) throw 403;
    const d = leerDoc(u, b.unidad), num = Math.floor(+b.num), semana = Math.floor(+b.semana);
    if (!d || d.plan.tipo !== 'unidad' || !(d.plan.items || [])[num - 1] || !(semana >= 1 && semana <= 45)) throw 'No se pudo mover.';
    const hecha = q("select datos from ch_trabajos where usuario_id=? and tool='planificador'", u.id).some(r => { try { const p = JSON.parse(r.datos).plan; return p.padre === d.id && p.num === num && p.realizada; } catch (e) { return false; } });
    if (hecha) throw 'Esa clase ya está marcada como realizada.';
    ponerDoc(d.id, null, d.md, { ...d.plan, sem: { ...(d.plan.sem || {}), [num]: semana } });
    return { ok: 1 };
  };
  // Edición del texto por el docente: lo que guarda así queda como completo.
  API['POST /api/herr/editar'] = async ({ u, b }) => {
    if (!gestiona(u)) throw 403;
    const d = leerDoc(u, b.id); if (!d) throw 'Documento no válido';
    const md = String(b.texto || '').replace(/<[^>]*>/g, '').trim().slice(0, 100000); if (md.length < 20) throw 'El documento quedó casi vacío.';
    const quedan = d.plan.revision ? rev.problemas({ md, sinEq: d.plan.sinEquipos, tipo: d.plan.tipo, items: [], orden: [], soloTexto: true }) : [];
    ponerDoc(d.id, null, md, { ...d.plan, borrador: undefined, sugerencias: undefined, revision: quedan.length ? quedan : undefined, incompleto: false, revisada: null, ...(d.plan.tipo === 'sesion' ? { planificada: d.plan.planificada || ahora() } : {}) });
    return { ok: 1 };
  };

  // Eliminar = enviar a la papelera (30 días). Se lleva lo que depende de él; la lista del anual o de la unidad
  // conserva el título, así se puede crear de nuevo. La fila no se mueve, por eso su número no se reutiliza.
  const planDe = r => { try { return JSON.parse(r.datos).plan || {}; } catch (e) { return {}; } };
  const cambiar = (r, tool, extra) => { let d; try { d = JSON.parse(r.datos); } catch (e) { return; } d.plan = { ...d.plan, ...extra }; run('update ch_trabajos set tool=?, datos=? where id=?', tool, JSON.stringify(d), r.id); };
  const DIAS = 30;
  function papelera(u) {
    const filas = q("select id, titulo, datos from ch_trabajos where usuario_id=? and tool='planificador_borrado'", u.id), viejo = Date.now() - DIAS * 86400000;
    return filas.filter(r => { const t = Date.parse(planDe(r).borrado); if (t < viejo) { run('delete from ch_trabajos where id=?', r.id); return false; } return true; });
  }
  API['POST /api/herr/borrar'] = async ({ u, b }) => {
    if (!gestiona(u)) throw 403;
    const d = leerDoc(u, b.id); if (!d) throw 'Documento no válido';
    const todos = q("select id, datos from ch_trabajos where usuario_id=? and tool='planificador'", u.id), ids = [d.id];
    for (let i = 0; i < ids.length; i++) ids.push(...todos.filter(r => planDe(r).padre === ids[i] && !ids.includes(r.id)).map(r => r.id));
    const borrado = ahora();
    for (const r of todos.filter(r => ids.includes(r.id))) cambiar(r, 'planificador_borrado', { borrado, lote: d.id });
    return { borrados: ids.length };
  };
  API['GET /api/herr/papelera'] = async ({ u }) => {
    if (!gestiona(u)) throw 403;
    const filas = papelera(u);
    return { eliminados: filas.filter(r => planDe(r).lote === r.id).map(r => { const p = planDe(r), lote = filas.filter(x => planDe(x).lote === r.id && x.id !== r.id).map(planDe);
      return { id: r.id, titulo: r.titulo, tipo: p.tipo, dias: Math.max(1, DIAS - Math.floor((Date.now() - Date.parse(p.borrado)) / 86400000)), unidades: lote.filter(x => x.tipo === 'unidad').length, sesiones: lote.filter(x => x.tipo === 'sesion').length }; }).reverse() };
  };
  API['POST /api/herr/recuperar'] = async ({ u, b }) => {
    if (!gestiona(u)) throw 403;
    const filas = papelera(u), raiz = filas.find(r => r.id === +b.id && planDe(r).lote === r.id); if (!raiz) throw 'Ya no se puede recuperar.';
    const p = planDe(raiz);
    if (p.padre) {
      if (!leerDoc(u, p.padre)) throw p.tipo === 'unidad' ? 'Primero recupera su programación anual.' : 'Primero recupera su unidad.';
      if (q("select datos from ch_trabajos where usuario_id=? and tool='planificador'", u.id).some(r => { const x = planDe(r); return x.padre === p.padre && x.num === p.num; })) throw 'Ya creaste otra en ese lugar. Elimínala primero para recuperar esta.';
    }
    const lote = filas.filter(r => planDe(r).lote === raiz.id);
    for (const r of lote) cambiar(r, 'planificador', { borrado: undefined, lote: undefined });
    return { recuperados: lote.length };
  };

  // Regla de la cadena: una unidad nace de un anual y una sesión de una unidad.
  function heredar(u, tipo, idPadre, n) {
    const padre = leerDoc(u, idPadre), necesita = tipo === 'unidad' ? 'anual' : 'unidad';
    if (!padre || padre.plan.tipo !== necesita) throw tipo === 'unidad' ? 'Primero crea tu programación anual.' : 'Primero crea la unidad de esta sesión.';
    const num = Math.floor(+n) || 0, item = (padre.plan.items || [])[num - 1];
    if (!item) throw 'Elige cuál de la lista quieres preparar.';
    const p = padre.plan;
    return { padre, num, item, base: { nivel: p.nivel, grado: p.grado, area: p.area, anio: p.anio, seccion: p.seccion || '', ...(p.horas ? { horas: p.horas } : {}) } };
  }
  // Guarda un documento en su lugar: si esa sesión ya existía, se reemplaza (nunca queda duplicada).
  function colocar(u, titulo, md, plan) {
    const previa = plan.tipo === 'sesion' && plan.padre ? q("select id, datos from ch_trabajos where usuario_id=? and tool='planificador'", u.id).map(x => { try { return { id: x.id, plan: JSON.parse(x.datos).plan }; } catch (e) { return {}; } }).find(x => x.plan && x.plan.padre === plan.padre && x.plan.num === plan.num) : null;
    if (!previa) return guardarDoc(u, titulo, md, plan);
    if (plan.incompleto && previa.plan.planificada) throw 'El nuevo texto salió cortado. Conservé el que ya tenías; vuelve a intentarlo.';
    ponerDoc(previa.id, titulo, md, { ...plan, realizada: previa.plan.realizada || null });
    return previa.id;
  }

  // Todo lo planificado por el docente, sin el contenido (para dibujar el árbol).
  API['GET /api/herr/cadena'] = async ({ u }) => {
    if (!gestiona(u)) throw 403;
    const docs = q("select id, titulo, datos, actualizado from ch_trabajos where usuario_id=? and tool='planificador' order by id", u.id).map(r => { try { const p = JSON.parse(r.datos).plan; if (!p) return null;
      if (p.tipo === 'sesion' && p.planificada === undefined && !p.incompleto) p.planificada = r.actualizado; // sesiones creadas antes de las marcas
      delete p.borrador; return { id: r.id, titulo: r.titulo, ...p }; } catch (e) { return null; } }).filter(Boolean);
    const calendario = { ...CAL };
    for (const r of q('select anio, datos from ch_calendario where usuario_id=?', u.id)) try { calendario[r.anio] = JSON.parse(r.datos); } catch (e) {}
    return { docs, calendario };
  };
  // El docente corrige la lista de unidades (del anual) o de sesiones (de la unidad).
  API['POST /api/herr/lista'] = async ({ u, b }) => {
    if (!gestiona(u)) throw 403;
    const d = leerDoc(u, b.id); if (!d || d.plan.tipo === 'sesion') throw 'Documento no válido';
    const items = lista(b.items); if (!items.length) throw 'Escribe al menos una línea.';
    run("update ch_trabajos set datos=?, actualizado=datetime('now') where id=?", JSON.stringify({ _pt: 1, md: d.md, plan: { ...d.plan, items } }), d.id);
    return { items };
  };
  // «Pegar mi programación»: quien ya tiene su plan anual no lo rehace. No usa IA.
  API['POST /api/herr/propia'] = async ({ u, b }) => {
    if (!gestiona(u)) throw 403;
    const base = datosBase(b), md = String(b.texto || '').replace(/[<>]/g, '').trim().slice(0, 60000), items = lista(b.items);
    if (!base.nivel || !base.grado || !base.area) throw 'Elige nivel, grado y área.';
    if (!items.length) throw 'Escribe tus unidades, una por línea.';
    const titulo = `Programación anual — ${base.area} ${base.grado} ${base.anio}`;
    return { id: guardarDoc(u, titulo, md || '## UNIDADES\n' + items.map((x, i) => `${i + 1}. ${x}`).join('\n'), { tipo: 'anual', ...base, items }), titulo };
  };

  API['POST /api/herr/plan'] = async ({ u, b }) => {
    if (!gestiona(u)) throw 403;
    const tipo = ['anual', 'unidad', 'sesion'].includes(b.tipo) ? b.tipo : 'sesion';
    const suelta = tipo === 'sesion' && !!b.suelta;
    let padre = null, num = 0, base = datosBase(b), tema = limpio(b.tema, 300);
    if (tipo !== 'anual' && !suelta) {
      const h = heredar(u, tipo, b.padre, b.num);
      padre = h.padre; num = h.num; base = h.base;
      tema = limpio(h.item + (tema ? '. ' + tema : ''), 500);
    }
    const { nivel, grado, area, anio } = base;
    if (!nivel || !grado || !area) throw 'Elige nivel, grado y área.';
    if (suelta && !tema) throw 'Escribe el tema de la clase.';
    let dur = limpio(b.duracion, 40); const extra = limpio(b.extra, 500);
    const nombreTipo = { anual: 'una PROGRAMACIÓN ANUAL', unidad: 'una UNIDAD DIDÁCTICA', sesion: 'una SESIÓN DE APRENDIZAJE' }[tipo];
    // Qué es cada documento y qué alcance tiene (para no confundir una sesión con una unidad ni con el anual).
    const campos = {
      anual: `Una PROGRAMACIÓN ANUAL es la planificación de TODO EL AÑO escolar de un área y grado: distribuye las unidades en los periodos. Estructura:
## PRESENTACIÓN (propósito del área en ese grado).
## DIAGNÓSTICO (necesidades, intereses y nivel de partida esperado del grupo; usa solo el contexto que dio el docente y deja entre corchetes lo que él debe completar, por ejemplo [Resultado de la evaluación diagnóstica]).
NO escribas las unidades ni los enfoques dentro del texto: van en el bloque ===UNIDADES=== y el sistema arma las tablas.
## ORIENTACIONES PARA LA EVALUACIÓN (diagnóstica, formativa y de cierre: momentos, instrumentos y retroalimentación).
## MATERIALES Y RECURSOS. NO desarrolles ninguna sesión paso a paso (nada de Inicio-Desarrollo-Cierre): eso NO va en el anual.`,
      unidad: `Una UNIDAD DIDÁCTICA es un conjunto de VARIAS sesiones (unas 2 a 5 semanas) en torno a una situación significativa. Estructura:
## TÍTULO DE LA UNIDAD. ## SITUACIÓN SIGNIFICATIVA (problema del contexto, producto o evidencia final y un reto escrito así: «Reto: ¿…?»).
## PROPÓSITOS DE APRENDIZAJE (tabla con: competencia, sus capacidades y los desempeños del grado).
## SECUENCIA DE SESIONES (lista numerada: título y una o dos líneas de lo que se hará en cada sesión; SIN desarrollar los momentos minuto a minuto).
## EVIDENCIAS DE APRENDIZAJE. ## CRITERIOS DE EVALUACIÓN E INSTRUMENTOS (tabla). NO desarrolles una sola clase con su Inicio-Desarrollo-Cierre detallado: eso es la sesión.`,
      sesion: `Una SESIÓN DE APRENDIZAJE es UNA sola clase (una o dos horas pedagógicas). Estructura:
## TÍTULO Y PROPÓSITO DE APRENDIZAJE.
## CRITERIOS DE EVALUACIÓN, EVIDENCIA E INSTRUMENTO.
## SECUENCIA DIDÁCTICA con los tres momentos INICIO, DESARROLLO y CIERRE (titula cada uno así: «INICIO (15 minutos)»; los tres deben sumar exactamente la duración de la sesión, 90 minutos si no se indica), cada uno con las actividades y los materiales/recursos.
## REFLEXIONES SOBRE EL APRENDIZAJE (preguntas de autoevaluación del docente). NO planifiques varias sesiones ni todo el año: es una sola clase.`
    }[tipo];
    const of = cneb.oficial(area, nivel, grado);
    const refCNEB = !of ? cneb.referencia(area, nivel, grado) : `CURRÍCULO OFICIAL (solo para que elijas y planifiques; NO lo copies en tu texto):\n${cneb.listado(of)}\nNO escribas tablas ni listas de competencias, capacidades o desempeños: el sistema las inserta con el texto oficial. Donde iría esa sección escribe solo una línea, sin ponerle título: [[PROPOSITOS]]
Cuando menciones una competencia usa su nombre corto, nunca códigos como C1 o D2. Nombres cortos: ${of.comps.map(c => `${c.cod} = ${doc.corto(c.nombre)}`).join('; ')} (los códigos solo se usan en la línea de selección).
La competencia TIC solo se considera si planificas una actividad digital concreta.`;
    const sistema = `Actúas como especialista pedagógico del Perú y experto en el Currículo Nacional de la Educación Básica (CNEB) del MINEDU. Elabora ${nombreTipo} clara, realista y bien estructurada, en español del Perú, para el año lectivo ${anio} (usa ese año salvo que el tema indique otro; nunca uses años pasados).

QUÉ DEBES ENTREGAR:
${campos}

MARCO CURRICULAR OBLIGATORIO (CNEB oficial — úsalo al pie de la letra):
${refCNEB}
Reglas de rigor curricular: no inventes ni fusiones competencias ni capacidades; cópialas EXACTAMENTE como figuran arriba. Elige solo las pertinentes al tema y grado. Si arriba figuran DESEMPEÑOS OFICIALES, usa solo esos, copiados literalmente. Si no figuran, los desempeños deben ser propios del grado indicado, observables, en tercera persona y coherentes con la capacidad a la que pertenecen. Los criterios de evaluación se derivan de los desempeños y también son observables.

FORMATO (el documento se exporta y se edita en Word): entrega texto limpio, SIN marcas de formato: no uses asteriscos (* ni **), no uses guiones ni viñetas con «-», y no escribas etiquetas HTML (nada de <br>, <b>, etc.). Lo único permitido es «## » al inicio de la línea para los títulos de sección y tablas con «|» para los datos estructurados; ambos se vuelven encabezados y tablas reales de Word, sin símbolos visibles. Para enumerar usa números (1., 2., 3.).

NO escribas «DATOS GENERALES» ni la calendarización: el sistema los inserta. NO inventes nombres de personas, instituciones, comunidades ni lugares: usa solo los que dio el docente y, si falta uno, deja una etiqueta entre corchetes, como [Nombre de la comunidad]. No repitas títulos.

Es una propuesta EDITABLE: no la presentes como documento normativo oficial validado. Devuelve solo el contenido, listo para imprimir y editar.`;
    if (tipo === 'anual') {
      let cal = CAL[anio] || CAL[2027];
      const mio = q1('select datos from ch_calendario where usuario_id=? and anio=?', u.id, anio); if (mio) try { cal = JSON.parse(mio.datos); } catch (e) {}
      const p = doc.periodos(b, cal), horas = Math.max(0, Math.min(20, Math.floor(+b.horas) || 0));
      const periodos = arm.evaluaciones(p.lista, cal, b);
      const porPeriodo = Math.max(1, Math.min(4, Math.floor(+b.porPeriodo) || (p.tipo === 'bimestre' ? 2 : 3)));
      base = { ...base, periodo: p.tipo, periodos, unidades: arm.unidades(periodos, cal, porPeriodo), ...(horas ? { horas } : {}) };
    }
    // La unidad toma del anual en qué semana empieza y cuántas dura (el docente puede cambiarlo).
    const delAnual = tipo === 'unidad' ? padre.plan.unidades?.[num - 1] : null;
    if (delAnual && !dur) dur = delAnual.semanas + ' semanas';
    const nUnidades = tipo === 'anual' ? base.unidades.length : 0;
    const calendario = tipo === 'anual' ? `\nPeriodos (${base.periodo}s): ${base.periodos.map(p => `${p.nombre}, ${p.semanas} semanas`).join('; ')}.\nSon ${nUnidades} unidades: ${base.unidades.map((x, i) => `${i + 1} (${x.periodo}, ${x.semanas} semanas)`).join('; ')}.${base.horas ? ' Horas semanales del área: ' + base.horas + '.' : ''} No escribas fechas ni semanas de evaluación: las pone el sistema. La evaluación formativa es durante todo el proceso.` : '';
    const escala = nivel === 'inicial' ? '' : anio >= 2027 ? '\nEvaluación: desde 2.º grado de primaria la calificación es de 0 a 20 (en 1.º de primaria se mantiene literal).' : '';
    const heredado = padre ? `\n\nEste documento es ${tipo === 'unidad' ? 'la unidad' : 'la sesión'} N.º ${num} de «${padre.titulo}». Debe ser coherente con él (mismas competencias, enfoques y propósito). Extracto:\n${doc.sinDatos(padre.md).slice(0, 7000)}` : '';
    const suBloque = tipo === 'unidad' && (padre.plan.bloques || []).find(x => x.num === num);
    const propio = suBloque ? `\nEsta unidad, según el anual: ${suBloque.titulo}. ${suBloque.situacion} Competencias: ${suBloque.competencias}. Actividades: ${suBloque.actividades.join('; ')}. Enfoques: ${suBloque.enfoques.map(x => x.enfoque + ' en «' + x.actividad + '»').join('; ')}.` : '';
    const sinEq = rev.sinEquipos(extra + ' ' + tema + ' ' + (padre?.plan.contexto || ''));
    const nSesiones = tipo === 'unidad' ? rev.semanasDe(dur) * Math.max(1, Math.min(10, Math.floor(+b.porSemana) || 2)) : 0;
    const previas = tipo === 'sesion' && padre ? (padre.plan.orden || []) : [], mia = previas.find(x => x.num === num);
    const reglas = [sinEq ? 'El aula tiene pocos materiales o no tiene internet ni equipos: NO exijas ninguna actividad ni producto digital. Sí puedes usar recursos impresos sencillos (fichas, carteles, fotocopias, papelotes).' : '',
      nSesiones ? `La unidad tiene exactamente ${nSesiones} sesiones.` : '',
      `Enfoques transversales: usa SOLO estos 7, con su nombre exacto: ${cneb.ENFOQUES.join('; ')}. Elige solo los que de verdad se trabajen. No escribas su tabla. La actividad ligada a un enfoque debe ser una acción concreta que lo practique (en el ambiental, por ejemplo, pensar soluciones para no desperdiciar agua, no solo subrayar datos). Escribe cada actividad como una frase natural y breve, sin paréntesis ni fórmulas repetidas.`,
      tipo !== 'anual' ? `Al final, antes de ===FIN===, escribe una línea exactamente ===ENFOQUES=== y debajo una línea por enfoque: «nombre | ${tipo === 'unidad' ? 'número de sesión' : 'Inicio, Desarrollo o Cierre'} | la actividad, con las mismas palabras que usaste en ese lugar».` : '',
      tipo === 'anual' ? `Antes de ===FIN===, escribe una línea exactamente ===UNIDADES=== y debajo ${nUnidades} bloques, uno por unidad, cada uno con estas líneas: «### 1», «TITULO: …», «SITUACION: contexto y problema. Reto: ¿Cómo…?», «COMPETENCIAS: nombres cortos», «ACTIVIDADES: actividad; actividad; actividad», «ENFOQUES: Enfoque ambiental -> 2» (el número de la actividad de esa unidad que lo practica; para dos enfoques sepáralos con «;»). Los enfoques de cada unidad salen de SUS actividades.` : '',
      'Respeta el orden: ninguna actividad usa algo que todavía no se haya producido (por ejemplo, no se lee un texto propio antes de escribirlo).',
      mia ? `Esta sesión produce: ${mia.produce.join('; ') || 'lo indicado'}. Usa lo producido antes: ${mia.necesita.join('; ') || 'nada'}. No uses nada que aún no exista.` : '',
      tipo === 'unidad' ? 'Al final, antes de ===FIN===, escribe una línea exactamente ===ORDEN=== y debajo una línea por sesión: «1 | produce: cosa; cosa | necesita: nada». En «necesita» pon SOLO productos de sesiones anteriores, con el mismo nombre con que aparecen en «produce».' : ''].filter(Boolean).join('\n');
    const cierre = tipo !== 'unidad' ? '\n\nAl terminar todo, escribe en una línea aparte exactamente: ===FIN===' : `\n\nAl terminar el documento, escribe en una línea aparte exactamente ===LISTA=== y debajo los títulos de las sesiones, uno por línea y en orden, los mismos del documento, sin nada más. Después escribe en una línea aparte exactamente: ===FIN===`;
    const pedido = `Nivel: ${nivel} · Grado: ${grado} · Área: ${area} · Año: ${anio}${dur ? ' · Duración: ' + dur : ''}\nTema / situación significativa: ${tema || '(propón las situaciones según el grado y el área)'}${extra ? '\nConsideraciones del docente: ' + extra : ''}${calendario}${escala}${heredado}${propio}`;
    const eleccion = of && tipo !== 'anual' ? '\nDespués' + (tipo === 'unidad' ? ' de la lista' : ' del documento') + ', antes de ===FIN===, escribe una línea exactamente ===SELECCION=== y debajo los códigos elegidos, una competencia por línea, así: C1: D2, D5' + (of.hayDesempenos ? '' : ' (si no hay desempeños, solo el código de la competencia, así: C1)') : '';
    const r = await generar(u, sistema + '\n\nREGLAS DE COHERENCIA:\n' + reglas + cierre + eleccion, pedido, tipo === 'anual' ? 7000 : 4500);
    if (!r.texto) return r;
    let completo = /===\s*FIN\s*===/.test(r.texto);
    const limpia = r.texto.replace(/===\s*FIN\s*===/g, '');
    const seleccion = bloqueDe(limpia, 'SELECCION'), orden = tipo === 'unidad' ? rev.leerOrden(bloqueDe(limpia, 'ORDEN')) : [];
    const cuerpo = limpia.split(/===\s*(?:LISTA|SELECCION|ORDEN|UNIDADES|ENFOQUES)\s*===/)[0];
    let md = arm.sinSeccion(doc.sinCodigos(doc.sinDatos(cuerpo.trim()), of), /ENFOQUES TRANSVERSALES|ORGANIZACI[OÓ]N DE LAS UNIDADES|CALENDARIZACI/i).trim();
    const items = tipo === 'unidad' ? lista(doc.sinCodigos(bloqueDe(limpia, 'LISTA'), of)) : [];
    const unidades = tipo === 'anual' ? arm.leerUnidades(doc.sinCodigos(bloqueDe(limpia, 'UNIDADES'), of)) : [];
    const enfoques = tipo === 'anual' ? [] : arm.leerEnfoques(doc.sinCodigos(bloqueDe(limpia, 'ENFOQUES'), of), tipo, items.length);
    if (of) {
      const tabla = cneb.tabla(of, seleccion, tipo, !sinEq && !!doc.exigeDigital(md, tipo, unidades.flatMap(x => x.actividades)));
      if (!tabla) completo = false;
      md = md.includes('[[PROPOSITOS]]') ? md.replace('[[PROPOSITOS]]', () => tabla || '').replace(/\[\[PROPOSITOS\]\]/g, '') : [tabla, md].filter(Boolean).join('\n\n');
    }
    const armar = armador(u, tipo, base, dur);
    const entrada = { md, items, orden, enfoques, unidades, tipo, sinEq, nSesiones, nUnidades, of, armar, contexto: extra };
    const rv = completo ? await revisar(u, entrada) : { md: armar(md, enfoques, unidades), items, orden, unidades, revision: [] };
    md = rv.md;
    const titulos = tipo === 'anual' ? base.unidades.map((x, i) => limpio(rv.unidades[i]?.titulo, 200) || `Unidad ${i + 1}`) : rv.items;
    const etiqueta = { anual: 'Programación anual', unidad: `Unidad ${num}`, sesion: suelta ? 'Clase suelta' : `Sesión ${num}` }[tipo];
    const titulo = `${etiqueta} — ${tipo === 'anual' ? `${area} ${grado} ${anio}` : tema}`.slice(0, 120);
    const plan = { tipo, ...base, ...(padre ? { padre: padre.id, num } : {}), ...(suelta ? { suelta: true } : {}), items: titulos, incompleto: !completo, tema, duracion: dur, contexto: extra, ...(rv.orden.length ? { orden: rv.orden } : {}), ...(rv.revision.length ? { revision: rv.revision } : {}), ...(sinEq ? { sinEquipos: true } : {}), ...(rv.sugerencias?.length ? { sugerencias: rv.sugerencias } : {}), ...(rv.revision.length ? { borrador: { cuerpo: rv.cuerpo, enfoques: rv.enfoques, unidades: rv.unidades, nSesiones, nUnidades } } : {}) };
    if (tipo === 'anual') plan.bloques = rv.unidades;
    if (tipo === 'unidad') { plan.inicio = Math.max(1, Math.min(45, Math.floor(+b.inicio) || delAnual?.inicio || 1)); plan.porSemana = Math.max(1, Math.min(10, Math.floor(+b.porSemana) || 2)); }
    if (tipo === 'sesion') plan.planificada = completo ? ahora() : null;
    const id = colocar(u, titulo, md, plan);
    return { id, titulo, texto: md, items: titulos, incompleto: !completo, revision: rv.revision, aviso2: rv.aviso };
  };

  // 📄 Generador de fichas de trabajo por área, grado, dificultad y cantidad de ejercicios.
  API['POST /api/herr/ficha'] = async ({ u, b }) => {
    const tipos = { lectura: 'de comprensión lectora (incluye un texto corto original y luego las preguntas)', matematica: 'de matemática', ciencia: 'de ciencia y tecnología', comunicacion: 'de comunicación', historia: 'de personal social / historia', ingles: 'de inglés', razonamiento: 'de razonamiento (lógico o verbal)', practica: 'de actividades prácticas' };
    const tipo = tipos[b.tipo] ? b.tipo : 'lectura';
    const grado = limpio(b.grado, 30), tema = limpio(b.tema, 200);
    const dif = ['facil', 'media', 'dificil'].includes(b.dificultad) ? b.dificultad : 'media';
    const cant = Math.max(3, Math.min(20, parseInt(b.cantidad, 10) || 6));
    if (!tema) throw 'Escribe el tema de la ficha.';
    const difTxt = { facil: 'fácil (de refuerzo)', media: 'intermedia', dificil: 'desafiante (de extensión)' }[dif];
    const sistema = `Eres «Libretín», docente del Perú (CNEB). Crea una FICHA DE TRABAJO ${tipos[tipo]} lista para imprimir, en español de Perú, con dificultad ${difTxt}. Empieza con un encabezado (Nombre: ______  Grado: ${grado || '____'}  Fecha: ______) y el título. Incluye exactamente ${cant} ejercicios o preguntas, numerados y con espacio para responder. Si ayuda, agrega un ejemplo resuelto. AL FINAL, en una sección separada titulada «## CLAVE DE RESPUESTAS», pon todas las respuestas. Usa «## », «- » y tablas con | cuando ayuden. Devuelve solo la ficha.`;
    const pedido = `Tema: ${tema} · Grado: ${grado || '(no indicado)'} · Dificultad: ${difTxt} · Cantidad: ${cant}`;
    return generar(u, sistema, pedido, 3000);
  };

  // 📸 Sesión Lista: lee FOTOS de las páginas del libro del MINEDU y arma la sesión de aprendizaje
  // con el estilo de enseñanza elegido. Privacidad (Ley 29733): a la IA solo van las fotos del LIBRO
  // (nunca datos ni fotos de alumnos) y no se guardan en el servidor.
  const str = v => v == null ? '' : String(v);
  const arrL = v => Array.isArray(v) ? v.filter(x => x != null && String(x).trim() !== '') : (v ? [v] : []);
  const reparto = total => { const ini = Math.round(total * 0.17 / 5) * 5 || 5, cie = Math.round(total * 0.15 / 5) * 5 || 5; return [ini, total - ini - cie, cie]; };
  const ESTILOS = [
    { id: 'ludico', grupo: 'clasico', nombre: 'Lúdico', lema: 'Aprende jugando' },
    { id: 'directo', grupo: 'clasico', nombre: 'Paso a paso', lema: 'Simple y directo' },
    { id: 'visual', grupo: 'clasico', nombre: 'Ilustrativo', lema: 'Ver para entender' },
    { id: 'narrativo', grupo: 'clasico', nombre: 'Narrativo', lema: 'Un cuento lo explica' },
    { id: 'poetico', grupo: 'clasico', nombre: 'Poético', lema: 'Rima y ritmo' },
    { id: 'indagacion', grupo: 'clasico', nombre: 'Indagación', lema: 'Pregunta y descubre' },
    { id: 'vivencial', grupo: 'clasico', nombre: 'Vivencial', lema: 'Con las manos y el entorno' },
    { id: 'dialogico', grupo: 'clasico', nombre: 'Dialógico', lema: 'Preguntas que guían' },
    { id: 'singapur', grupo: 'moderno', nombre: 'Método Singapur', lema: 'Concreto → pictórico → abstracto' },
    { id: 'invertida', grupo: 'moderno', nombre: 'Aula invertida', lema: 'Lo ven en casa, lo trabajan en clase' },
    { id: 'gamificacion', grupo: 'moderno', nombre: 'Gamificación', lema: 'Misiones, puntos y niveles' },
    { id: 'abp', grupo: 'moderno', nombre: 'Basado en proyectos', lema: 'Un producto real para la comunidad' },
    { id: 'rutinas', grupo: 'moderno', nombre: 'Rutinas de pensamiento', lema: 'Veo, pienso, me pregunto' },
    { id: 'cooperativo', grupo: 'moderno', nombre: 'Cooperativo', lema: 'Roles y metas compartidas' }
  ];
  const AREA_NOMBRE = { mat: 'Matemática', cyt: 'Ciencia y Tecnología', ps: 'Personal Social', com: 'Comunicación', art: 'Arte y Cultura', ef: 'Educación Física', rel: 'Educación Religiosa', dpcc: 'Desarrollo Personal, Ciudadanía y Cívica', cs: 'Ciencias Sociales', ept: 'Educación para el Trabajo', ing: 'Inglés como lengua extranjera' };
  const COMPETENCIAS = {
    mat: ['Resuelve problemas de cantidad', 'Resuelve problemas de regularidad, equivalencia y cambio', 'Resuelve problemas de forma, movimiento y localización', 'Resuelve problemas de gestión de datos e incertidumbre'],
    cyt: ['Indaga mediante métodos científicos para construir sus conocimientos', 'Explica el mundo natural y artificial en base a conocimientos sobre seres vivos; materia y energía; biodiversidad, Tierra y universo', 'Diseña y construye soluciones tecnológicas para resolver problemas de su entorno'],
    ps: ['Construye su identidad', 'Convive y participa democráticamente en la búsqueda del bien común', 'Construye interpretaciones históricas', 'Gestiona responsablemente el espacio y el ambiente', 'Gestiona responsablemente los recursos económicos'],
    com: ['Se comunica oralmente en su lengua materna', 'Lee diversos tipos de textos escritos en su lengua materna', 'Escribe diversos tipos de textos en su lengua materna'],
    art: ['Aprecia de manera crítica manifestaciones artístico-culturales', 'Crea proyectos desde los lenguajes artísticos'],
    ef: ['Se desenvuelve de manera autónoma a través de su motricidad', 'Asume una vida saludable', 'Interactúa a través de sus habilidades sociomotrices'],
    rel: ['Construye su identidad como persona humana, amada por Dios, digna, libre y trascendente', 'Asume la experiencia del encuentro personal y comunitario con Dios'],
    dpcc: ['Construye su identidad', 'Convive y participa democráticamente en la búsqueda del bien común'],
    cs: ['Construye interpretaciones históricas', 'Gestiona responsablemente el espacio y el ambiente', 'Gestiona responsablemente los recursos económicos'],
    ept: ['Gestiona proyectos de emprendimiento económico o social'],
    ing: ['Se comunica oralmente en inglés como lengua extranjera', 'Lee diversos tipos de textos escritos en inglés como lengua extranjera', 'Escribe diversos tipos de textos en inglés como lengua extranjera']
  };
  function normalizar(s, meta) {
    s = s && typeof s === 'object' ? s : {}; const g = s.guia || {}, v = s.visual || {}, l = s.libro || {}, o = v.organizador || {};
    const c = (n, max) => limpio(str(n), max);
    return {
      estilo: meta.estilo, area: meta.area, grado: meta.grado, duracion: meta.duracion,
      titulo: c(s.titulo, 160) || 'Sesión de aprendizaje', tema: c(s.tema, 200),
      libro: { resumen: c(l.resumen, 600), paginas: arrL(l.paginas).map(x => limpio(str(x), 160)).slice(0, 12), advertencias: c(l.advertencias, 400) },
      proposito: c(s.proposito, 400), competencia: c(s.competencia, 300), capacidades: arrL(s.capacidades).map(x => limpio(str(x), 240)).slice(0, 8), desempeno: c(s.desempeno, 500),
      criterios: arrL(s.criterios).map(x => limpio(str(x), 240)).slice(0, 8), evidencia: c(s.evidencia, 400), instrumento: c(s.instrumento, 80) || 'Lista de cotejo',
      antes: arrL(s.antes).map(x => limpio(str(x), 240)).slice(0, 8), materiales: arrL(s.materiales).map(x => limpio(str(x), 160)).slice(0, 20),
      momentos: arrL(s.momentos).map(m => ({ fase: limpio(str(m && m.fase), 20), minutos: Math.max(0, Math.min(300, parseInt(m && m.minutos, 10) || 0)), actividades: arrL(m && m.actividades).map(x => limpio(str(x), 400)).slice(0, 8) })).slice(0, 4),
      guia: { idea_clave: c(g.idea_clave, 400), explicacion: limpio(str(g.explicacion), 1000), preguntas: arrL(g.preguntas).map(x => limpio(str(x), 240)).slice(0, 8), errores: arrL(g.errores).map(x => ({ error: limpio(str(x && x.error), 240), correccion: limpio(str(x && x.correccion), 300) })).slice(0, 6), adaptaciones: arrL(g.adaptaciones).map(x => limpio(str(x), 300)).slice(0, 6), consejo_estilo: c(g.consejo_estilo, 300) },
      visual: { pizarra: arrL(v.pizarra).map(x => limpio(str(x), 120)).slice(0, 10), organizador: { centro: limpio(str(o.centro), 60), ramas: arrL(o.ramas).map(r => ({ titulo: limpio(str(r && r.titulo), 60), detalle: limpio(str(r && r.detalle), 160) })).slice(0, 8) }, imagenes: arrL(v.imagenes).map(x => limpio(str(x), 300)).slice(0, 8), recurso: c(v.recurso, 300) },
      fuentes: arrL(s.fuentes).map(f => ({ titulo: limpio(str(f && f.titulo), 200), detalle: limpio(str(f && f.detalle), 240) })).slice(0, 10),
      // 📄 Ficha de trabajo PARA EL ALUMNO: con qué trabajan en clase (actividades concretas que resuelven).
      ficha: { titulo: c((s.ficha || {}).titulo, 140), indicaciones: c((s.ficha || {}).indicaciones, 300), actividades: arrL((s.ficha || {}).actividades).map(x => ({ consigna: limpio(str(x && x.consigna), 500), ayuda: limpio(str(x && x.ayuda), 200) })).filter(x => x.consigna).slice(0, 8) }
    };
  }
  async function iaFotos(messages, max, uid = null) {
    // ¿Hay fotos del libro? Si NO (sesión automática por tema, puro texto), NO forzamos Gemini: dejamos que
    // use Groq/NVIDIA primero y Gemini se reserva para las fotos y las imágenes. Así el cupo gratis rinde más.
    const tieneFotos = messages.some(m => Array.isArray(m.content) && m.content.some(c => c && c.type === 'image_url'));
    // Hasta 2 intentos: si la IA devuelve un JSON ilegible (una coma de menos, cercos, texto cortado…) lo
    // reparamos; y si aun así no se puede, pedimos de nuevo UNA vez, en vez de romper con un error feo.
    for (let intento = 0; intento < 2; intento++) {
      let text = null;
      // 1) Clave propia del docente (panel «🔌 Mis IA»): si hay fotos, con visión; con SU cupo gratis.
      if (iakeys && uid) {
        try { const g = await iakeys.pedir(uid, messages, { json: true, max, vision: tieneFotos }); text = g.text; }
        catch (e) { if (String((e && e.message) || e) !== 'sin-claves' && !iaActiva()) throw new Error('Tu IA no pudo con esto: ' + String((e && e.message) || e).slice(0, 200)); }
      }
      // 2) Pool compartido de ProfeTok.
      if (text == null) {
        if (!iaActiva()) throw new Error('Para usar la IA, conecta tu propia clave en «🔌 Mis IA» (Google Gemini es gratis, toma 1 minuto).');
        const r = await fetch(E.AULA_SF_URL + '/api/libretin-ia', { method: 'POST', headers: { 'content-type': 'application/json', 'x-sf-token': E.AULA_IA_TOKEN }, signal: AbortSignal.timeout(120000), body: JSON.stringify({ messages, max, json: true, prefiere: tieneFotos, tarea: 'centro-sesion' }) });
        const j = await r.json().catch(() => ({}));
        if (!r.ok || !j.text) {
          const em = String(j.error || '');
          // Cupo compartido agotado → en vez de "avísale al administrador", invitamos a conectar su clave GRATIS.
          if (/l[íi]mite del d[íi]a|sin cupo|cupo del d[íi]a|Ning[úu]n motor|quota|agotad/i.test(em))
            throw new Error('Por hoy se acabó el cupo de IA compartido de ProfeTok. Conecta tu propia clave GRATIS en «🔌 Mis IA» y tendrás tu propio cupo, sin esperas (toma 1 minuto).');
          throw new Error(em ? 'La IA no respondió: ' + em.slice(0, 260) : 'La IA no respondió. Intenta de nuevo.');
        }
        text = j.text;
      }
      const d = extraer(text);
      if (d) return d;
    }
    throw new Error('Libretín se enredó al escribir y no terminó bien. Por favor, vuelve a intentarlo 🙂');
  }

  API['POST /api/herr/sesion'] = async ({ u, b }) => {
    if (!gestiona(u)) throw 403;
    if (!iaActiva() && !tienePropia(u.id)) return { aviso: 'Para usar la IA, conecta tu propia clave en «🔌 Mis IA» (Google Gemini es gratis, toma 1 minuto).' };
    if (!tienePropia(u.id) && tope(u.id, 40)) throw 'Por hoy ya creaste bastante material, profe. Volvamos mañana 🙂';
    const fotos = (Array.isArray(b.fotos) ? b.fotos : []).filter(f => typeof f === 'string' && /^data:image\/(jpeg|jpg|png|webp);base64,/i.test(f)).slice(0, 8);
    const textos = (Array.isArray(b.textos) ? b.textos : []).filter(d => d && typeof d.text === 'string' && d.text.trim()).slice(0, 6).map(d => ({ name: limpio(d.name, 120) || 'documento', text: String(d.text).slice(0, 16000) }));
    const temaAuto = limpio(b.tema, 200); // modo automático: sin libro, Libretín desarrolla el tema
    if (!fotos.length && !textos.length && !temaAuto) throw 'Sube fotos/PDF del libro, o escribe un tema para generarla automáticamente.';
    const grado = limpio(b.grado, 30) || '3.er grado';
    const areaKey = AREA_NOMBRE[b.area] ? b.area : 'mat';
    const est = ESTILOS.find(e => e.id === b.estilo) || ESTILOS[0];
    const dur = Math.max(30, Math.min(180, parseInt(b.duracion, 10) || 90));
    const [m1, m2, m3] = reparto(dur);
    const ctx = limpio(b.contexto, 400);
    const esSec = /secundaria/i.test(grado);
    const nivelTxt = esSec ? 'Secundaria' : 'Primaria';
    const sistema = `Eres «Libretín», especialista en planificación curricular de Educación ${nivelTxt} del Perú (currículo nacional vigente: Currículo Nacional de la Educación Básica y Programa Curricular de Educación ${nivelTxt} del MINEDU, en su versión vigente y sus modificatorias más recientes). Diseñas sesiones de aprendizaje claras, realistas y bien estructuradas, en español de Perú, con ejemplos y materiales del contexto peruano y de bajo costo.${esSec ? ' Ajusta el lenguaje, la exigencia cognitiva y los ejemplos a adolescentes de Secundaria.' : ''} Es una propuesta EDITABLE; no la presentes como documento normativo oficial validado.`;
    const envio = fotos.length
      ? `Te envío ${fotos.length} imagen(es), en orden, de páginas del libro o cuaderno de trabajo del MINEDU para esta clase.`
      : textos.length
        ? `No te envío imágenes; trabaja con el contenido en texto de los documentos que te paso.`
        : `No tengo el libro a la mano: NO hay imágenes ni documentos. Genera la sesión completa sobre el TEMA indicado, desarrollando tú mismo el contenido, las actividades, los ejemplos y los recursos apropiados para el grado, según el currículo nacional vigente. Deja libro.resumen y libro.paginas vacíos.`;
    const bloqueTexto = textos.length
      ? '\nAdemás te paso el contenido en texto de ' + textos.length + ' documento(s) del libro o de apoyo:\n' + textos.map((d, i) => `--- Documento ${i + 1}: ${d.name} ---\n${d.text}`).join('\n\n') + '\n'
      : '';
    const pedido = `${envio}${bloqueTexto}
DATOS
${temaAuto ? '- Tema de la sesión (desarróllalo tú): ' + temaAuto + '\n' : ''}- Grado: ${grado}
- Área: ${AREA_NOMBRE[areaKey]}
- Duración: ${dur} minutos (Inicio ${m1}, Desarrollo ${m2}, Cierre ${m3}; puedes ajustar ±5)
- Estilo de enseñanza: ${est.nombre} — ${est.lema}${est.grupo === 'moderno' ? ' (método actual: aplícalo con sus rasgos propios y reconocibles)' : ''}
${ctx ? '- Contexto del aula: ' + ctx : ''}
- Competencias oficiales del área: ${COMPETENCIAS[areaKey].join(' | ')}
TAREA
1. Lee las imágenes y el contenido en texto que te envié. Identifica el tema, las actividades y los ejemplos del libro. Si una página no se lee bien, dilo en libro.advertencias y trabaja con lo legible.
2. Diseña la sesión con la estructura del MINEDU usando el contenido real de esas páginas y el estilo elegido en TODAS las actividades, la explicación y los recursos. El estilo cambia el camino, no el propósito ni los criterios.
3. Usa una de las competencias oficiales listadas, sus capacidades oficiales y un desempeño propio del grado. Criterios observables, en tercera persona.
4. Fuentes: cita solo el currículo nacional vigente (Currículo Nacional de la Educación Básica y Programa Curricular de Primaria, en la versión oficial más reciente que conozcas con certeza, con su año), el libro proporcionado (con número de página si se ve) u otros documentos oficiales del MINEDU que conozcas con certeza. No inventes enlaces ni títulos.
Responde SOLO con un objeto JSON con esta forma exacta:
{"titulo":"","tema":"","libro":{"resumen":"","paginas":["p. 34: …"],"advertencias":""},"proposito":"Hoy …","competencia":"","capacidades":[""],"desempeno":"","criterios":[""],"evidencia":"","instrumento":"Lista de cotejo","antes":[""],"materiales":[""],"momentos":[{"fase":"Inicio","minutos":${m1},"actividades":[""]},{"fase":"Desarrollo","minutos":${m2},"actividades":[""]},{"fase":"Cierre","minutos":${m3},"actividades":[""]}],"guia":{"idea_clave":"","explicacion":"explicación del tema tal como la diría el docente en este estilo, 3-6 oraciones","preguntas":[""],"errores":[{"error":"","correccion":""}],"adaptaciones":[""],"consejo_estilo":""},"visual":{"pizarra":["líneas cortas tal como se escriben en la pizarra"],"organizador":{"centro":"","ramas":[{"titulo":"","detalle":""}]},"imagenes":["qué dibujar o mostrar y cómo"],"recurso":""},"ficha":{"titulo":"Ficha de trabajo: …","indicaciones":"qué debe hacer el alumno, en 1-2 líneas","actividades":[{"consigna":"tarea o pregunta CONCRETA que el alumno resuelve en su hoja","ayuda":"pista corta opcional"}]},"fuentes":[{"titulo":"","detalle":""}]}
5. Incluye SIEMPRE la "ficha": una hoja de trabajo PARA EL ALUMNO con 3 a 6 actividades concretas (preguntas, ejercicios o consignas que resuelve en su hoja), acordes al tema, grado y estilo, para que tengan material con qué trabajar. Si no hay libro, créala tú a partir del tema.
Extensión: Inicio 2-3 actividades, Desarrollo 3-5, Cierre 2-3 (incluye metacognición); 3-4 criterios; 3 errores frecuentes; 4-6 líneas de pizarra; 3-5 ramas; ficha con 3-6 actividades.`;
    const messages = [{ role: 'system', content: sistema }, { role: 'user', content: [{ type: 'text', text: pedido }, ...fotos.map(f => ({ type: 'image_url', image_url: { url: f } }))] }];
    const data = await iaFotos(messages, 7000, u.id); // más espacio: la sesión completa (con guía, apoyo visual y ficha) no cabía en 4000 y se cortaba a la mitad
    const s = normalizar(data, { estilo: est.id, area: AREA_NOMBRE[areaKey], grado, duracion: dur });
    if (!s.momentos.length || !s.proposito) throw 'La respuesta salió incompleta. Intenta de nuevo con fotos o un PDF más nítidos.';
    return { sesion: s };
  };

  const SINPLAN = ['POST /api/herr/plan', 'POST /api/herr/ficha', 'POST /api/herr/sesion'];
  return { API, SINPLAN, leerDoc, colocar, heredar };
}
module.exports = { crear };
