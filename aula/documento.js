// 📄 Lo que el CÓDIGO escribe (o corrige) en los documentos del Planificador, para no depender de la IA:
// datos generales desde el perfil (nunca nombres inventados), calendarización, horas, nombres cortos y títulos sin repetir.
const DIA = 86400000, MES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'set', 'oct', 'nov', 'dic'];
const t = s => Date.parse(s + 'T00:00:00Z'), iso = n => new Date(n).toISOString().slice(0, 10);
const bonita = s => { const d = new Date(t(s)); return d.getUTCDate() + ' ' + MES[d.getUTCMonth()] + ' ' + d.getUTCFullYear(); };
const lunes = n => n - ((new Date(n).getUTCDay() + 6) % 7) * DIA;
const fechaOk = f => /^\d{4}-\d{2}-\d{2}$/.test(f || '') && !isNaN(t(f));

// Lunes de cada semana lectiva del calendario [ini1, fin1, ini2, fin2].
function semanas(cal) {
  const out = [];
  for (const [i, f] of [[cal[0], cal[1]], [cal[2], cal[3]]]) for (let s = lunes(t(i)); s <= t(f) && out.length < 45; s += 7 * DIA) out.push(s);
  return out;
}
// Periodos: los que puso el docente; si no, se reparten las semanas lectivas en partes iguales.
function periodos(b, cal) {
  const tipo = b.periodo === 'trimestre' ? 'trimestre' : 'bimestre', k = tipo === 'bimestre' ? 4 : 3, ws = semanas(cal), n = Math.ceil(ws.length / k);
  const dados = Array.from({ length: k }, (_, i) => [b['p' + (i + 1) + 'i'], b['p' + (i + 1) + 'f']]);
  if (dados.some(x => x[0] || x[1])) {
    const plano = dados.flat();
    if (!plano.every(fechaOk) || plano.some((f, i) => i && f <= plano[i - 1])) throw 'Revisa las fechas de los periodos: deben ir en orden.';
  }
  const lista = dados.map(([i, f], j) => {
    if (!i) { const g = ws.slice(j * n, (j + 1) * n); i = iso(g[0]); f = iso(g[g.length - 1] + 4 * DIA); }
    return { nombre: ['I', 'II', 'III', 'IV'][j] + ' ' + tipo, ini: i, fin: f, semanas: ws.filter(s => s >= lunes(t(i)) && s <= t(f)).length };
  });
  return { tipo, lista };
}
const tablaPeriodos = (lista, horas) => '## CALENDARIZACIÓN\n| Periodo | Inicio | Fin | Semanas lectivas |' + (horas ? ' Horas |' : '') + '\n|---|---|---|---|' + (horas ? '---|' : '') + '\n'
  + lista.map(p => `| ${p.nombre} | ${bonita(p.ini)} | ${bonita(p.fin)} | ${p.semanas} |` + (horas ? ` ${p.semanas * horas} |` : '')).join('\n')
  + `\n| Total |  |  | ${lista.reduce((a, p) => a + p.semanas, 0)} |` + (horas ? ` ${lista.reduce((a, p) => a + p.semanas, 0) * horas} |` : '');

// Datos generales: salen del perfil; lo que no sabemos queda como [etiqueta] para que el docente la complete.
const celda = x => String(x).replace(/\|/g, '/').replace(/\s+/g, ' ').trim();
function datos(q1, u, plan) {
  const col = u.colegio_id && q1('select nombre from colegios where id=?', u.colegio_id)?.nombre;
  const yo = q1('select nombre from usuarios where id=?', u.id)?.nombre;
  const dir = u.colegio_id && q1("select nombre from usuarios where colegio_id=? and rol='director' and id<>? and activo=1 order by id limit 1", u.colegio_id, u.id)?.nombre;
  const anual = plan.tipo === 'anual', filas = [['Institución educativa', col || '[Institución educativa]']];
  if (anual) filas.push(['UGEL', '[UGEL]'], ['Director(a)', dir || '[Nombre del director(a)]']);
  filas.push(['Docente', yo || '[Nombre del docente]'], ['Nivel', plan.nivel], ['Grado y sección', plan.grado + (plan.seccion ? ' «' + plan.seccion + '»' : ' [Sección]')], ['Área', plan.area], ['Año lectivo', plan.anio]);
  if (plan.tipo !== 'sesion') filas.push(['Horas semanales del área', plan.horas || '[Horas semanales]']);
  if (anual) filas.push(['Total anual de horas', plan.horas && plan.periodos ? plan.horas * plan.periodos.reduce((a, p) => a + p.semanas, 0) : '[Total de horas]']);
  else filas.push(['Duración', plan.duracion || (plan.tipo === 'sesion' ? '90 minutos' : '[Duración]')]);
  if (plan.tipo === 'sesion') filas.push(['Fecha', '[Fecha]']);
  return '## DATOS GENERALES\n| Dato | Detalle |\n|---|---|\n' + filas.map(([a, b]) => `| ${a} | ${celda(b)} |`).join('\n');
}
const RE_DATOS = /^##[ \t]*DATOS GENERALES[^\n]*\n(?:(?!##[ \t])[^\n]*(?:\n|$))*/im;
const sinDatos = (md, marca) => String(md).replace(RE_DATOS, marca ? marca + '\n' : '');

// Nombres cortos para el resto del documento (la tabla oficial conserva el nombre completo).
const CORTOS = [[/oralmente/, 'Comunicación oral'], [/^lee/, 'Lectura'], [/^escribe/, 'Escritura'], [/de cantidad/, 'Cantidad'], [/regularidad/, 'Regularidad y cambio'], [/movimiento y localiz/, 'Forma y localización'], [/gestion de datos/, 'Datos e incertidumbre'],
  [/motricidad/, 'Motricidad'], [/vida saludable/, 'Vida saludable'], [/sociomotrices/, 'Habilidades sociomotrices'], [/indaga/, 'Indagación científica'], [/explica el mundo/, 'Explicación del mundo físico'], [/soluciones tecnologicas/, 'Soluciones tecnológicas'],
  [/interpretaciones historicas/, 'Interpretación histórica'], [/espacio y el ambiente/, 'Espacio y ambiente'], [/recursos economicos/, 'Recursos económicos'], [/como persona humana/, 'Identidad religiosa'], [/encuentro personal/, 'Encuentro con Dios'],
  [/^construye su identidad/, 'Identidad'], [/convive/, 'Convivencia y participación'], [/aprecia/, 'Apreciación artística'], [/crea proyectos/, 'Creación artística'], [/emprendimiento/, 'Emprendimiento'], [/tic/, 'TIC'], [/aprendizaje de manera autonoma/, 'Aprendizaje autónomo']];
const norm = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const corto = nombre => (CORTOS.find(([re]) => re.test(norm(nombre))) || [0, nombre])[1];
// Quita los códigos internos (C1, D3) que la IA pudiera haber copiado.
function sinCodigos(texto, of) {
  if (!of) return texto;
  const n = Object.fromEntries(of.comps.map(c => [c.cod, corto(c.nombre)]));
  return String(texto).replace(/\b(?:competencia[ \t]+)?(C\d{1,2})\b(?:[ \t]*[:\-–][ \t]*)?/gi, (m, c) => n[c.toUpperCase()] ? n[c.toUpperCase()] + (/[:\-–][ \t]*$/.test(m) ? ': ' : /[ \t]$/.test(m) ? ' ' : '') : m).replace(/[ \t]*\((?:D\d+(?:,[ \t]*)?)+\)/g, '').replace(/\bD\d{1,2}\b[ \t]*[:\-–]?[ \t]*/g, '');
}
// ¿Se EXIGE algo digital? No basta una palabra suelta («internet», «digital»): tiene que haber una actividad,
// evidencia o material que lo pida. Devuelve la frase exacta que lo pide, o '' si no hay ninguna.
const APARATO = '(?:computadoras?|laptops?|tabletas?|tablets?|celular(?:es)?|internet|aplicativos?|apps?|proyector(?:es)?|xo|scratch|power ?point|procesador de texto|hojas? de calculo|entornos? virtual(?:es)?|plataformas? virtual(?:es)?|paginas? web|sitios? web|blogs?|redes sociales|correo electronico|youtube|google|whatsapp|en linea)';
const USA = '(?:usa\\w*|utiliz\\w*|emple\\w*|busc\\w*|investig\\w*|naveg\\w*|grab\\w*|film\\w*|fotografi\\w*|envi\\w*|sub[aei]\\w*|public\\w*|descarg\\w*|escrib\\w*|crea\\w*|crean|elabor\\w*|disen\\w*|consult\\w*|ingres\\w*|acced\\w*|visit\\w*|visualiz\\w*|observa\\w*|compart\\w*|present\\w*|registr\\w*|proyect(?:an|aran|amos))';
const PIDE = new RegExp('\\b' + USA + '\\b[^.]{0,60}?\\b' + APARATO + '\\b|\\b(?:en|con|por|mediante|a traves de)\\s+(?:(?:el|la|los|las|un|una|su|sus)\\s+)?' + APARATO + '\\b|\\b(?:infografia|presentacion|video|afiche|mural|cuento|libro|portafolio|revista|mapa|encuesta|historieta)e?s?\\s+digital(?:es)?\\b|\\bpodcast\\b');
const LISTADO = new RegExp('\\b' + APARATO + '\\b'); // en «Materiales», nombrar el equipo ya es pedirlo
const NEGADA = /\b(?:sin|no|ni|tampoco|ningun\w*|carece\w*|evita\w*|en lugar de|en vez de)\b/;
const pide = (frase, esMaterial) => norm(frase).split(/,|\bpero\b|\bsino\b/).some(c => !NEGADA.test(c) && (esMaterial ? LISTADO : PIDE).test(c));
const ZONAS = { anual: /material|recurso|organizacion de las unidades/, unidad: /secuencia|evidencia|material|recurso/, sesion: /secuencia|evidencia|criterio|material|recurso|^inicio|^desarrollo|^cierre/ };
function exigeDigital(md, tipo, actividades) {
  const frases = s => String(s).split(/\n|;|(?<=\.)\s+/).map(x => x.replace(/^[\s|#\d.)-]+|[\s|]+$/g, '').trim()).filter(Boolean);
  for (const a of actividades || []) for (const f of frases(a)) if (pide(f)) return f;
  for (const parte of String(md).split(/(?=^##[ \t])/m)) {
    const titulo = norm((/^##[ \t]*([^\n]*)/.exec(parte) || [])[1] || '');
    if (!ZONAS[tipo].test(titulo)) continue; // diagnóstico, contexto y presentación no cuentan
    let cuerpo = parte.replace(/^##[^\n]*\n?/, '');
    if (/organizacion de las unidades/.test(titulo)) cuerpo = cuerpo.split('\n').map(l => l.trim().startsWith('|') ? l.trim().replace(/\|$/, '').split('|').pop() : '').join('\n'); // solo la columna de actividades
    for (const f of frases(cuerpo.replace(/\|/g, '\n'))) if (pide(f, /material|recurso/.test(titulo))) return f;
  }
  return '';
}

// Concordancia que suele fallar: «los ocho unidades» → «las ocho unidades».
const FEM = '(?:unidades|sesiones|semanas|competencias|capacidades|actividades|evidencias)';
const concordar = s => String(s).replace(new RegExp('\\b(los|estos|dichos|unos)(?=[ \\t]+(?:(?:dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce|\\d{1,2})[ \\t]+)?' + FEM + '\\b)', 'gi'), m => ({ los: 'las', estos: 'estas', dichos: 'dichas', unos: 'unas' }[m.toLowerCase()].replace(/^./, c => m[0] === m[0].toUpperCase() ? c.toUpperCase() : c)));

// Títulos repetidos o vacíos.
function sinRepetidos(md) {
  const clave = l => norm(l).replace(/^#+/, '').replace(/\(.*?\)/g, '').replace(/[^a-z ]/g, '').trim();
  const lineas = String(md).split('\n'), vistos = new Set(), out = [];
  for (let i = 0; i < lineas.length; i++) {
    const l = lineas[i];
    if (!/^##[ \t]/.test(l)) { out.push(l); continue; }
    let j = i + 1; while (j < lineas.length && !lineas[j].trim()) j++;
    const sig = lineas[j] || '', vacio = j >= lineas.length || /^##[ \t]/.test(sig);
    if (vacio && (/PROP[OÓ]SITOS DE APRENDIZAJE \(curr/i.test(sig) || clave(sig) === clave(l) || /^##[ \t]*(programaci[oó]n anual|unidad did[aá]ctica|sesi[oó]n de aprendizaje)\b/i.test(l))) continue;
    if (vistos.has(clave(l))) continue;
    vistos.add(clave(l)); out.push(l);
  }
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}
module.exports = { bonita, semanas, periodos, tablaPeriodos, datos, sinDatos, corto, sinCodigos, exigeDigital, sinRepetidos, concordar };
