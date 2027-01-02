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

// «1 | título | situación… Reto: ¿…? | competencias»
function leerUnidades(bloque) {
  const out = [];
  for (const l of String(bloque || '').split('\n')) {
    const p = l.trim().replace(/^\||\|$/g, '').split('|').map(x => x.trim());
    if (p.length >= 4 && /^\d{1,2}$/.test(p[0])) out.push({ num: +p[0], titulo: p[1], situacion: p[2], competencias: p.slice(3).join(', ') });
  }
  return out.sort((a, b) => a.num - b.num);
}
const tablaUnidades = (plan, datos) => '## ORGANIZACIÓN DE LAS UNIDADES\n| N.º | Periodo | Semanas | Título | Situación significativa | Competencias |\n|---|---|---|---|---|---|\n'
  + plan.map((p, i) => { const d = datos[i] || {}; return `| ${i + 1} | ${p.periodo} | ${p.semanas} semanas: ${p.inicio} a ${p.inicio + p.semanas - 1} (${p.fechas}) | ${celda(d.titulo) || '[Título]'} | ${celda(d.situacion) || '[Situación significativa]'} | ${celda(d.competencias) || '[Competencias]'} |`; }).join('\n');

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

// Pone las partes del código en su marca; si la IA no dejó la marca, van antes de la evaluación o al final.
function colocarEn(md, marca, bloque, antesDe) {
  if (md.includes(marca)) return md.replace(marca, () => bloque).split(marca).join('');
  if (!bloque) return md;
  const m = antesDe && antesDe.exec(md);
  return m ? md.slice(0, m.index) + bloque + '\n\n' + md.slice(m.index) : md + '\n\n' + bloque;
}
const sinSeccion = (md, re) => String(md).split(/(?=^##[ \t])/m).filter(p => !(/^##[ \t]/.test(p) && re.test(p.split('\n')[0]) && !p.includes('[['))).join('');

module.exports = { semanasDePeriodos, unidades, evaluaciones, calendarizacion, leerUnidades, tablaUnidades, leerEnfoques, tablaEnfoques, colocarEn, sinSeccion };
