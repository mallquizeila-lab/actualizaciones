// 🔎 Revisión automática de un documento antes de mostrarlo. Todo aquí es código (no IA).
const doc = require('./documento');
const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();

// «Pocos materiales», «sin internet»… salvo que diga que sí hay equipos.
const sinEquipos = texto => { const t = norm(texto); return /pocos materiales|sin internet|sin equipos|sin computadora|sin tablet|no hay internet|no tenemos internet|no contamos con/.test(t) && !/tenemos (tablets|computadoras|laptops)/.test(t); };

const semanasDe = duracion => +((/(\d{1,2})\s*semana/i.exec(duracion || '') || [])[1] || 0);

// Bloque «1 | produce: a; b | necesita: c» → [{num, produce:[], necesita:[]}]
const cosas = s => String(s || '').split(/;|,/).map(x => x.trim()).filter(x => x && !/^(nada|ninguno|ninguna|-|—)\.?$/i.test(x)).slice(0, 8);
function leerOrden(bloque) {
  const out = [];
  for (const l of String(bloque || '').split('\n')) {
    const m = /^\s*(\d{1,2})\s*\|\s*produce\s*:([^|]*)\|\s*necesita\s*:(.*)$/i.exec(l);
    if (m) out.push({ num: +m[1], produce: cosas(m[2]), necesita: cosas(m[3]) });
  }
  return out.sort((a, b) => a.num - b.num);
}
const parecidas = (a, b) => { const x = new Set(norm(a).split(' ').filter(w => w.length > 2)), y = new Set(norm(b).split(' ').filter(w => w.length > 2)); if (!x.size) return false; return [...x].filter(w => y.has(w)).length / x.size >= 0.6; };
function ordenMal(orden) {
  const hecho = [], fallas = [];
  for (const s of orden) {
    for (const n of s.necesita) if (!hecho.some(p => parecidas(n, p))) fallas.push(`La sesión ${s.num} usa «${n}», que ninguna sesión anterior produce.`);
    hecho.push(...s.produce);
  }
  return fallas;
}

// Lo que el código puede comprobar solo. Devuelve frases claras (vacío = todo bien).
// Lo que dice el revisor de IA. Una contradicción solo cuenta si cita dos frases que de verdad están escritas;
// el resto son sugerencias y no bloquean.
function leerRevision(texto, fuente) {
  const plano = norm(fuente), fallas = [], sugerencias = [];
  for (const l of String(texto || '').split('\n')) {
    const p = l.replace(/^\s*[-•\d.)]*\s*/, '').split('|').map(x => x.trim());
    const tipo = norm(p[0]), cita = s => String(s || '').replace(/^[«"“']+|[»"”'.]+$/g, '').trim();
    if (tipo === 'contradiccion') {
      const a = cita(p[1]), b = cita(p[2]);
      if (a && b && norm(a).length >= 8 && norm(b).length >= 8 && norm(a) !== norm(b) && plano.includes(norm(a)) && plano.includes(norm(b)))
        // Sobre lo digital, una de las dos frases tiene que EXIGIRLO; si solo se menciona, no es contradicción.
        if (!/internet|digital|computadora|laptop|tablet|celular|virtual/.test(norm(a + ' ' + b)) || [a, b].some(x => doc.exigeDigital('## SECUENCIA\n' + x, 'sesion')))
          fallas.push(`Se contradicen «${a}» y «${b}».${p[3] ? ' ' + p.slice(3).join(' ') : ''}`);
    } else if (tipo === 'sugerencia' && p[1]) sugerencias.push(p.slice(1).join(' '));
  }
  return { fallas: fallas.slice(0, 3), sugerencias: sugerencias.slice(0, 3) };
}

// Un enfoque se ve en una actitud: proponer, cuidar, acordar… No basta con subrayar o copiar datos.
const ACTITUD = /propon|cuid|acuerd|respet|ayud|compromet|decid|organiz|compart|valor|reconoc|evit|reutiliz|recicl|colabor|incluy|escuch|dialog|turno|solidar|particip|mejor|esfuerz|supera|reflexion|defiend|protege|ahorr|agradec|apoy/;
const sinActitud = lista => lista.filter(e => !ACTITUD.test(norm(e.actividad)));

function problemas({ md, sinEq, tipo, items, nSesiones, orden, enfoques, unidades, nUnidades, soloTexto }) {
  const arm = require('./armado');
  const f = [], cuerpo = doc.sinDatos(md);
  for (const s of arm.faltan(cuerpo, tipo)) f.push(`Falta la sección «## ${s}».`);
  const digital = sinEq ? doc.exigeDigital(cuerpo, tipo, (unidades || []).flatMap(x => x.actividades)) : '';
  if (digital) f.push(`Pide algo digital y el aula no tiene equipos o internet: «${digital}»`);
  if (soloTexto) return f; // documento editado a mano: solo lo que se comprueba en el texto
  if (tipo === 'unidad' && !items.length) f.push('Falta la lista de sesiones.');
  if (tipo === 'anual') {
    if (unidades.length !== nUnidades) f.push(`Deben ser ${nUnidades} unidades en el bloque ===UNIDADES=== y salieron ${unidades.length}.`);
    const sinReto = unidades.filter(x => !/reto\s*:/i.test(x.situacion)).map(x => x.num);
    if (sinReto.length) f.push(`A la situación significativa de la unidad ${sinReto.join(', ')} le falta su «Reto: ¿…?».`);
    for (const x of unidades) {
      if (!x.actividades.length) f.push(`A la unidad ${x.num} le faltan sus actividades.`);
      else if (!x.enfoques.length) f.push(`En la unidad ${x.num}, ningún enfoque corresponde a una de sus actividades.`);
    }
  }
  if (tipo === 'unidad') {
    if (nSesiones && items.length && items.length !== nSesiones) f.push(`Deben ser ${nSesiones} sesiones y salieron ${items.length}.`);
    if (orden.length !== items.length) f.push('Falta indicar qué produce y qué necesita cada sesión.'); else f.push(...ordenMal(orden));
  }
  if (tipo !== 'anual' && !arm.enfoquesQueCoinciden(enfoques || [], cuerpo, tipo).length) f.push('Ningún enfoque coincide con una actividad de su ' + (tipo === 'unidad' ? 'sesión' : 'momento') + ': en el bloque ===ENFOQUES=== cita la actividad tal como está escrita.');
  return f;
}

// Reemplaza solo las secciones corregidas (mismo título «## »). No toca las que pone el código.
const titulo = p => norm((/^##[ \t]*([^\n]*)/.exec(p) || [])[1]).replace(/ curriculo oficial$/, '');
function reemplazar(md, arreglo, tipo, tablas) {
  const partes = String(md).split(/(?=^##[ \t])/m);
  for (const nueva of String(arreglo).split(/(?=^##[ \t])/m).filter(p => p.startsWith('##'))) {
    const t = titulo(nueva);
    if (!t || /datos generales|propositos de aprendizaje|calendarizacion/.test(t) || (!tablas && /enfoques transversales|organizacion de las unidades/.test(t))) continue;
    const arm = require('./armado'), c = arm.canon(t, tipo);
    const i = partes.findIndex(p => titulo(p) === t || (c && arm.canon(titulo(p), tipo) === c));
    if (i >= 0) partes[i] = nueva.trim() + '\n\n'; else if (c) partes.push('\n\n' + nueva.trim());
  }
  return partes.join('').trim();
}
module.exports = { sinEquipos, semanasDe, leerOrden, ordenMal, leerRevision, sinActitud, problemas, reemplazar };
