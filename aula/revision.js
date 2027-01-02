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

// Enfoques: solo quedan los que aparecen también en alguna actividad (fuera de su propia sección).
const ENF = [/derechos/, /inclusiv|atencion a la diversidad/, /intercultural/, /igualdad de genero/, /ambiental/, /bien comun/, /excelencia/];
function enfoques(md) {
  const partes = String(md).split(/(?=^##[ \t])/m), i = partes.findIndex(p => /^##[^\n]*ENFOQUES/i.test(p));
  if (i < 0) return { md, falta: false };
  const resto = norm(partes.filter((_, j) => j !== i).join('\n'));
  let quedan = 0;
  const lineas = partes[i].split('\n').filter((l, k) => {
    const idx = ENF.findIndex(re => re.test(norm(l)));
    if (k === 0 || idx < 0) return true;
    if (ENF[idx].test(resto)) { quedan++; return true; }
    return false;
  });
  partes[i] = lineas.join('\n');
  return { md: partes.join(''), falta: !quedan };
}

// Lo que el código puede comprobar solo. Devuelve frases claras (vacío = todo bien).
function problemas({ md, sinEq, tipo, items, nSesiones, orden, faltaEnfoque }) {
  const f = [], cuerpo = doc.sinDatos(md);
  if (sinEq && doc.hayDigital(cuerpo)) f.push('Pide actividades o productos digitales y el aula no tiene equipos o internet.');
  if (tipo !== 'sesion' && !items.length) f.push('Falta la lista de ' + (tipo === 'anual' ? 'unidades' : 'sesiones') + '.');
  if (tipo === 'unidad') {
    if (nSesiones && items.length && items.length !== nSesiones) f.push(`Deben ser ${nSesiones} sesiones y salieron ${items.length}.`);
    if (orden.length !== items.length) f.push('Falta indicar qué produce y qué necesita cada sesión.'); else f.push(...ordenMal(orden));
  }
  if (faltaEnfoque) f.push('Ningún enfoque transversal se trabaja en las actividades.');
  return f;
}

// Reemplaza solo las secciones corregidas (mismo título «## »). No toca las que pone el código.
const titulo = p => norm((/^##[ \t]*([^\n]*)/.exec(p) || [])[1]).replace(/ curriculo oficial$/, '');
function reemplazar(md, arreglo) {
  const partes = String(md).split(/(?=^##[ \t])/m);
  for (const nueva of String(arreglo).split(/(?=^##[ \t])/m).filter(p => p.startsWith('##'))) {
    const t = titulo(nueva);
    if (!t || /datos generales|propositos de aprendizaje|calendarizacion/.test(t)) continue;
    const i = partes.findIndex(p => titulo(p) === t);
    if (i >= 0) partes[i] = nueva.trim() + '\n\n';
  }
  return partes.join('').trim();
}
module.exports = { sinEquipos, semanasDe, leerOrden, ordenMal, enfoques, problemas, reemplazar };
