// 🧱 Partes del Planificador que arma el CÓDIGO: semanas de cada unidad, semanas de evaluación y los 7 enfoques del CNEB.
const doc = require('./documento');
const cneb = require('./cneb');
const DIA = 86400000, MES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'set', 'oct', 'nov', 'dic'];
const t = s => Date.parse(s + 'T00:00:00Z'), iso = n => new Date(n).toISOString().slice(0, 10);
const corta = n => { const d = new Date(n); return d.getUTCDate() + ' ' + MES[d.getUTCMonth()]; };
const lunes = n => n - ((new Date(n).getUTCDay() + 6) % 7) * DIA;
const celda = x => String(x || '').replace(/\|/g, '/').replace(/\s+/g, ' ').trim();

// Semanas lectivas (número dentro del año) de cada periodo.
function semanasDePeriodos(periodos, cal) {
  const ws = doc.semanas(cal);
  return periodos.map(p => ws.map((s, i) => ({ n: i + 1, s })).filter(w => w.s >= lunes(t(p.ini)) && w.s <= t(p.fin)));
}
// Unidades: por defecto 2 por bimestre (5+5, 5+5, 5+5, 5+4) o 3 por trimestre.
function unidades(periodos, cal, porPeriodo) {
  const por = semanasDePeriodos(periodos, cal), out = [];
  por.forEach((ws, i) => {
    const k = Math.max(1, Math.min(porPeriodo, ws.length || 1)); let desde = 0;
    for (let j = 0; j < k; j++) {
      const n = Math.floor(ws.length / k) + (j < ws.length % k ? 1 : 0), g = ws.slice(desde, desde += n);
      if (g.length) out.push({ periodo: periodos[i].nombre, inicio: g[0].n, semanas: g.length, fechas: `${corta(g[0].s)} – ${corta(g[g.length - 1].s + 4 * DIA)}` });
    }
  });
  return out;
}
// Semana de evaluación de cada periodo: la que puso el docente (e1..e4) o, si no, la última.
function evaluaciones(periodos, cal, b) {
  const por = semanasDePeriodos(periodos, cal);
  return periodos.map((p, i) => {
    const dada = b['e' + (i + 1)];
    if (dada && !(/^\d{4}-\d{2}-\d{2}$/.test(dada) && dada >= p.ini && dada <= p.fin)) throw `La semana de evaluación del ${p.nombre} debe estar dentro de ese periodo.`;
    const ini = dada ? lunes(t(dada)) : (por[i][por[i].length - 1] || { s: lunes(t(p.fin)) }).s;
    return { ...p, eval: iso(ini) };
  });
}
const calendarizacion = (periodos, horas) => {
  const total = periodos.reduce((a, p) => a + p.semanas, 0);
  return '## CALENDARIZACIÓN\n| Periodo | Inicio | Fin | Semanas lectivas |' + (horas ? ' Horas |' : '') + ' Semana de evaluación |\n|---|---|---|---|' + (horas ? '---|' : '') + '---|\n'
    + periodos.map(p => `| ${p.nombre} | ${doc.bonita(p.ini)} | ${doc.bonita(p.fin)} | ${p.semanas} |` + (horas ? ` ${p.semanas * horas} |` : '') + ` Del ${corta(t(p.eval))} al ${corta(t(p.eval) + 4 * DIA)} |`).join('\n')
    + `\n| Total |  |  | ${total} |` + (horas ? ` ${total * horas} |` : '') + ' |\nLa evaluación formativa se realiza durante todo el proceso; la semana de evaluación cierra cada periodo.';
};

// Cada unidad llega en un bloque con todo junto: título, reto, competencias, actividades y enfoques.
// El reto lo ordena el código: «…el reto de *¿X?*» queda como «… Reto: ¿X?».
function ordenarReto(s) {
  const t = String(s || '').replace(/[*_]+/g, '').trim(), preguntas = t.match(/¿[^¿?]{8,}\?/g);
  if (!preguntas) return t;
  const q = preguntas.at(-1), antes = t.replace(q, ' ')
    .replace(/[\s,;:]*(?:y\s+)?(?:se\s+les\s+plantea|enfrentando|afrontando|aceptando|respondiendo|superando|con)?\s*(?:(?:el|al|un)\s+)?\b(?:reto|desaf[ií]o)\b(?:\s+de)?\s*:?[\s,.]*$/i, '').replace(/[\s,;:.]+$/, '');
  return `${antes ? antes + '. ' : ''}Reto: ${q}`;
}
// Quita el relleno «(proponer…, cuidar…, acordar…)» que la IA copiaba en cada actividad.
const sinRelleno = a => String(a || '').replace(/\s*\((?=[^()]*\bpropo)(?=[^()]*\bacord)[^()]*(?:\)|$)/gi, '').trim();
const normalizar = u => ({ ...u, situacion: ordenarReto(u.situacion), actividades: u.actividades.map(sinRelleno).filter(Boolean), enfoques: u.enfoques.map(e => ({ ...e, actividad: sinRelleno(e.actividad) })) });
const ETIQUETA = 'T[IÍ]TULO|SITUACI[OÓ]N|COMPETENCIAS|ACTIVIDADES|ENFOQUES';
function leerUnidades(bloque) {
  const out = [];
  for (const parte of String(bloque || '').split(/^[ \t]*#{2,4}[ \t]*(?=(?:unidad[ \t]*)?\d)/im)) {
    const num = +((/^(?:unidad[ \t]*)?(\d{1,2})/i.exec(parte) || [])[1] || 0); if (!num) continue;
    // Un campo puede ocupar varias líneas: llega hasta la siguiente etiqueta.
    const campo = n => ((new RegExp(`^[ \\t*]*(?:${n})[ \\t*]*:([\\s\\S]*?)(?=^[ \\t*]*(?:${ETIQUETA})[ \\t*]*:|(?![\\s\\S]))`, 'im').exec(parte) || [])[1] || '').replace(/^\*+/, '').trim();
    const lista = s => s.split(/;|\n/).map(x => x.replace(/^\s*(?:[-•]\s*|\d{1,2}[.)]\s+)/, '').trim().replace(/\.$/, '')).filter(Boolean);
    const actividades = lista(campo('ACTIVIDADES')).filter(x => x.length > 5).slice(0, 8);
    const enfoques = [];
    for (const e of lista(campo('ENFOQUES'))) {
      const m = /^(.*?)(?:->|→|:|\s[-–—]\s)(.*)$/.exec(e) || /^(.*?)\((.*)\)\s*$/.exec(e); if (!m) continue;
      const i = CLAVES.findIndex(re => re.test(norm(m[1]))), cita = m[2].replace(/[«»"*]/g, '').trim();
      const n = (/^(?:actividad\s*)?(\d{1,2})\b/i.exec(cita) || [])[1]; // mejor por número: el texto lo pone el código
      const real = n ? actividades[n - 1] : actividades.find(a => coincide(cita, a));
      if (i >= 0 && real && !enfoques.some(x => x.enfoque === cneb.ENFOQUES[i])) enfoques.push({ enfoque: cneb.ENFOQUES[i], donde: num, actividad: celda(real) });
    }
    out.push(normalizar({ num, titulo: campo('T[IÍ]TULO'), situacion: campo('SITUACI[OÓ]N'), competencias: campo('COMPETENCIAS'), actividades, enfoques }));
  }
  return out.sort((a, b) => a.num - b.num);
}
const tablaUnidades = (plan, datos) => '## ORGANIZACIÓN DE LAS UNIDADES\n| N.º | Periodo | Semanas | Título | Situación significativa | Competencias | Actividades principales |\n|---|---|---|---|---|---|---|\n'
  + plan.map((p, i) => { const d = datos.find(x => x.num === i + 1) || {}; return `| ${i + 1} | ${p.periodo} | ${p.semanas} semanas: ${p.inicio} a ${p.inicio + p.semanas - 1} (${p.fechas}) | ${celda(d.titulo) || '[Título]'} | ${celda(d.situacion) || '[Situación significativa]'} | ${celda(d.competencias) || '[Competencias]'} | ${celda((d.actividades || []).join('; ')) || '[Actividades]'} |`; }).join('\n');
const enfoquesDeUnidades = datos => datos.flatMap(d => d.enfoques);

// ¿La actividad citada es realmente la de ese lugar? (coinciden la mayoría de sus palabras)
const VACIAS = new Set(['los', 'las', 'del', 'una', 'unos', 'con', 'para', 'por', 'que', 'sus', 'como', 'sobre', 'entre', 'este', 'esta']);
const raices = s => norm(s).replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter(w => w.length > 2 && !VACIAS.has(w)).map(w => w.slice(0, 5));
const coincide = (cita, lugar) => { const a = raices(cita), b = new Set(raices(lugar)); return a.length > 0 && a.filter(w => b.has(w)).length / a.length >= 0.5; };
// Texto de la sesión N (en la secuencia de la unidad) o del momento (en la sesión).
function lugar(md, donde, tipo) {
  const sec = String(md).split(/(?=^##[ \t])/m).filter(p => /^##[^\n]*SECUENCIA|^##[ \t]*(INICIO|DESARROLLO|CIERRE)/i.test(p)).join('\n');
  if (tipo === 'unidad') {
    const trozos = sec.split(/^(?=[ \t#]*\|?[ \t]*(?:sesi[oó]n[ \t]*)?\d{1,2}[ \t]*[.|):-])/im);
    return trozos.find(t => +((/^[ \t#]*\|?[ \t]*(?:sesi[oó]n[ \t]*)?(\d{1,2})/i.exec(t) || [])[1]) === donde) || '';
  }
  const partes = sec.split(/^(?=[^\n]{0,6}(?:INICIO|DESARROLLO|CIERRE)\b)/im);
  return partes.filter(t => new RegExp('^[^\\n]{0,6}' + donde, 'i').test(t)).join('\n');
}
const enfoquesQueCoinciden = (lista, md, tipo) => lista.filter(e => coincide(e.actividad, lugar(md, e.donde, tipo)));

// Los 7 enfoques: lista fija. La IA dice dónde se trabaja cada uno; el nombre lo pone el código.
const CLAVES = [/derecho/, /inclusiv|atencion a la diversidad/, /intercultural/, /igualdad de genero|enfoque de genero/, /ambiental/, /bien comun/, /excelencia/];
const norm = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const MOMENTOS = { inicio: 'Inicio', desarrollo: 'Desarrollo', cierre: 'Cierre' };
function leerEnfoques(bloque, tipo, total) {
  const out = [];
  for (const l of String(bloque || '').split('\n')) {
    const p = l.trim().replace(/^\||\|$/g, '').split('|').map(x => x.trim());
    if (p.length < 3) continue;
    const i = CLAVES.findIndex(re => re.test(norm(p[0]))); if (i < 0) continue;
    const donde = tipo === 'sesion' ? MOMENTOS[(/inicio|desarrollo|cierre/.exec(norm(p[1])) || [])[0]] : +((/\d{1,2}/.exec(p[1]) || [])[0] || 0);
    if (!donde || (tipo !== 'sesion' && donde > total) || p[2].length < 6) continue;
    out.push({ enfoque: cneb.ENFOQUES[i], donde, actividad: celda(p.slice(2).join(' ')).slice(0, 240) });
  }
  return out;
}
const tablaEnfoques = (lista, tipo) => lista.length ? '## ENFOQUES TRANSVERSALES\n| Enfoque | ' + { anual: 'Unidad', unidad: 'Sesión', sesion: 'Momento' }[tipo] + ' | Actividad donde se trabaja |\n|---|---|---|\n' + lista.map(e => `| ${e.enfoque} | ${e.donde} | ${e.actividad} |`).join('\n') : '';

// Plantilla fija: el orden y los títulos los pone el código, no la IA.
const PLANTILLA = {
  anual: [[/presentaci|descripcion del area/, 'PRESENTACIÓN', 1], [/diagnostic/, 'DIAGNÓSTICO', 1], [/proposito/, 'PROPÓSITOS DE APRENDIZAJE (currículo oficial)'], [/enfoque/, 'ENFOQUES TRANSVERSALES'], [/organizacion de las unidades|unidades/, 'ORGANIZACIÓN DE LAS UNIDADES'], [/evaluacion/, 'ORIENTACIONES PARA LA EVALUACIÓN', 1], [/material|recurso/, 'MATERIALES Y RECURSOS']],
  unidad: [[/titulo/, 'TÍTULO DE LA UNIDAD'], [/situacion/, 'SITUACIÓN SIGNIFICATIVA', 1], [/proposito/, 'PROPÓSITOS DE APRENDIZAJE (currículo oficial)'], [/enfoque/, 'ENFOQUES TRANSVERSALES'], [/secuencia/, 'SECUENCIA DE SESIONES', 1], [/criterio|instrumento/, 'CRITERIOS DE EVALUACIÓN E INSTRUMENTOS'], [/evidencia/, 'EVIDENCIAS DE APRENDIZAJE']],
  sesion: [[/proposito de aprendizaje.*curriculo|^propositos/, 'PROPÓSITOS DE APRENDIZAJE (currículo oficial)'], [/titulo/, 'TÍTULO Y PROPÓSITO DE APRENDIZAJE'], [/criterio|evidencia|instrumento/, 'CRITERIOS DE EVALUACIÓN, EVIDENCIA E INSTRUMENTO'], [/enfoque/, 'ENFOQUES TRANSVERSALES'], [/secuencia/, 'SECUENCIA DIDÁCTICA', 1], [/reflexion/, 'REFLEXIONES SOBRE EL APRENDIZAJE']]
};
const ORDEN = { sesion: ['TÍTULO Y', 'PROPÓSITOS', 'CRITERIOS', 'ENFOQUES', 'SECUENCIA', 'REFLEXIONES'], unidad: ['TÍTULO', 'SITUACIÓN', 'PROPÓSITOS', 'ENFOQUES', 'SECUENCIA', 'EVIDENCIAS', 'CRITERIOS'] };
const canon = (titulo, tipo) => { const x = PLANTILLA[tipo].find(([re]) => re.test(norm(titulo).trim())); return x ? x[1] : ''; };
function plantilla(md, tipo) {
  const cuerpos = new Map(); let actual = PLANTILLA[tipo].find(x => x[2])[1];
  for (const parte of String(md).replace(/\[\[[A-Z]+\]\]/g, '').split(/(?=^##[ \t])/m)) {
    const m = /^##[ \t]+([^\n]*)\n?([\s\S]*)$/.exec(parte), nombre = m && canon(m[1], tipo);
    // Un título que no está en la plantilla (p. ej. «## INICIO») se queda dentro de la sección anterior.
    const texto = (m ? (nombre ? m[2] : m[1] + '\n' + m[2]) : parte).trim(); if (nombre) actual = nombre;
    if (texto) cuerpos.set(actual, [cuerpos.get(actual), texto].filter(Boolean).join('\n'));
  }
  const orden = ORDEN[tipo] ? ORDEN[tipo].map(p => PLANTILLA[tipo].find(x => x[1].startsWith(p))[1]) : PLANTILLA[tipo].map(x => x[1]);
  return orden.filter(n => cuerpos.get(n)).map(n => '## ' + n + '\n' + cuerpos.get(n)).join('\n\n');
}
const faltan = (md, tipo) => { const hay = plantilla(md, tipo); return PLANTILLA[tipo].filter(x => x[2] && !hay.includes('## ' + x[1] + '\n')).map(x => x[1]); };
const sinSeccion = (md, re) => String(md).split(/(?=^##[ \t])/m).filter(p => !(/^##[ \t]/.test(p) && re.test(p.split('\n')[0]) && !p.includes('[['))).join('');

module.exports = { normalizar, ordenarReto, sinRelleno, semanasDePeriodos, unidades, evaluaciones, calendarizacion, leerUnidades, tablaUnidades, enfoquesDeUnidades, enfoquesQueCoinciden, coincide, leerEnfoques, tablaEnfoques, plantilla, canon, faltan, sinSeccion };
