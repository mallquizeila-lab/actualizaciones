// 🗂️ Casos fijos del Planificador (IA simulada, sin costo): tres niveles, varias áreas, con y sin internet,
// bimestres y trimestres. Cada error nuevo que aparezca se agrega aquí. Uso: node pruebas/planificador.mjs
import { spawn } from 'node:child_process'; import { createRequire } from 'node:module'; import fs from 'node:fs'; import http from 'node:http'; import os from 'node:os'; import path from 'node:path';
import { fileURLToPath } from 'node:url';
const AULA = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
let fallos = 0, hechas = 0; const ok = (c, t) => { hechas++; if (!c) { fallos++; console.log('FALLA ' + t); } };

// IA simulada: escribe «mal» a propósito (orden cambiado, códigos, concordancia, enfoque inventado).
function responder(b) {
  const q = JSON.parse(b), m = q.messages || [], sis = m.map(x => x.content).join('\n') || b;
  if (/Revisas documentos|Corriges un documento/.test(sis)) return 'OK';
  const sel = '===SELECCION===\nC1: D1, D2\n';
  const nU = +(/Son (\d+) unidades/.exec(sis) || [])[1] || 0;
  if (nU) return '## MATERIALES Y RECURSOS\nPapelotes y semillas.\n## PROPÓSITOS DE APRENDIZAJE\n[[PROPOSITOS]]\n## ORIENTACIONES PARA LA EVALUACIÓN\nDurante los ocho unidades se observa.\n## DIAGNÓSTICO\nGrupo diverso.\n## PRESENTACIÓN\nEl área en los ' + nU + ' unidades.\n===UNIDADES===\n'
    + Array.from({ length: nU }, (_, i) => `### ${i + 1}\nTITULO: Cuidamos el agua ${i + 1}\nSITUACION: Falta agua. Reto: ¿Cómo la cuidamos?\nCOMPETENCIAS: C1\nACTIVIDADES: Recorremos la escuela buscando fugas de agua; Escribimos acuerdos para ahorrar agua\nENFOQUES: Enfoque ambiental -> Recorremos la escuela buscando fugas de agua; Enfoque de moda -> nada\n`).join('') + '===FIN===';
  if (/===ORDEN===/.test(sis)) return '## SECUENCIA DE SESIONES\n1. Recorremos la escuela buscando fugas de agua.\n2. Escribimos acuerdos para ahorrar agua.\n## SITUACIÓN SIGNIFICATIVA\nReto: ¿Cómo la cuidamos?\n## TÍTULO DE LA UNIDAD\nAgua\n[[PROPOSITOS]]\n===LISTA===\nBuscamos fugas\nEscribimos acuerdos\n===ORDEN===\n1 | produce: lista de fugas | necesita: nada\n2 | produce: acuerdos | necesita: lista de fugas\n===ENFOQUES===\nEnfoque ambiental | 1 | Recorremos la escuela buscando fugas de agua\nEnfoque intercultural | 2 | Bailamos una danza de la selva\n' + sel + '===FIN===';
  return '## SECUENCIA DIDÁCTICA\n## INICIO (15 minutos)\nConversamos sobre las fugas de agua (D1).\n## DESARROLLO (60 minutos)\nRecorremos la escuela y anotamos.\n## CIERRE (15 minutos)\nCompartimos lo anotado.\n## TÍTULO Y PROPÓSITO DE APRENDIZAJE\nBuscamos fugas.\n[[PROPOSITOS]]\n===ENFOQUES===\nEnfoque ambiental | Inicio | Conversamos sobre las fugas de agua\n' + sel + '===FIN===';
}
const ia = http.createServer((q, r) => { let b = ''; q.on('data', c => b += c); q.on('end', () => { r.setHeader('content-type', 'application/json'); r.end(JSON.stringify({ text: responder(b) })); }); }).listen(39712);
const datos = fs.mkdtempSync(path.join(os.tmpdir(), 'plan-'));
const srv = spawn(process.execPath, ['server.js'], { cwd: AULA, env: { ...process.env, AULA_DATA: datos, AULA_PORT: '39711', AULA_SF_URL: 'http://127.0.0.1:39712', AULA_IA_TOKEN: 'prueba', AULA_IA_COMPARTIDA: '1', NO_PROXY: '127.0.0.1' }, stdio: 'ignore' });
const CASOS = [['inicial', '5 años', 'Comunicación', 'bimestre', ''], ['inicial', '4 años', 'Matemática', 'trimestre', 'Sin internet'], ['primaria', '3.°', 'Comunicación', 'bimestre', 'Pocos materiales'], ['primaria', '3.°', 'Matemática', 'trimestre', ''], ['primaria', '6.°', 'Personal Social', 'bimestre', 'Sin internet'], ['secundaria', '2.°', 'Ciencia y Tecnología', 'trimestre', ''], ['secundaria', '5.°', 'Comunicación', 'bimestre', 'Sin internet']];
const titulos = t => [...t.matchAll(/^## (.+)$/gm)].map(x => x[1].replace(/ \(.*\)/, ''));
try {
  await new Promise(r => setTimeout(r, 2500));
  let token; const api = async (p, b) => (await fetch('http://127.0.0.1:39711/api/' + p, { method: b ? 'POST' : 'GET', headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) }, body: b ? JSON.stringify(b) : undefined })).json();
  token = (await api('registro', { nombre: 'Docente Prueba', email: 'p@prueba.pe', clave: 'clave1234', colegio: 'IE Prueba', tipo: 'colegio' })).token;
  for (const [nivel, grado, area, periodo, extra] of CASOS) {
    const c = `${nivel} ${grado} ${area} (${periodo}${extra ? ', ' + extra : ''}):`;
    const a = await api('herr/plan', { tipo: 'anual', nivel, grado, area, anio: 2027, horas: 4, periodo, extra });
    ok(a.texto && !a.revision?.length, `${c} anual sin errores ${a.error || (a.revision || []).join(' / ')}`);
    if (!a.texto) continue;
    const ta = titulos(a.texto);
    ok(ta.join('|') === 'DATOS GENERALES|PRESENTACIÓN|DIAGNÓSTICO|PROPÓSITOS DE APRENDIZAJE|ENFOQUES TRANSVERSALES|ORGANIZACIÓN DE LAS UNIDADES|ORIENTACIONES PARA LA EVALUACIÓN|MATERIALES Y RECURSOS|CALENDARIZACIÓN', `${c} orden de secciones: ${ta.join(', ')}`);
    ok(a.items.length === (periodo === 'bimestre' ? 8 : 9), `${c} número de unidades ${a.items.length}`);
    ok(!/Enfoque de moda/i.test(a.texto), `${c} solo los 7 enfoques`);
    ok(!/los (ocho|nueve|\d) unidades/i.test(a.texto) && !/\b[CD]\d\b/.test(a.texto), `${c} concordancia y sin códigos`);
    const u = await api('herr/plan', { tipo: 'unidad', padre: a.id, num: 1, porSemana: 2, extra });
    // 5 semanas × 2 = 10 sesiones pedidas; la simulación trae 2, así que debe avisar justo eso.
    ok(u.texto && titulos(u.texto).indexOf('SITUACIÓN SIGNIFICATIVA') < titulos(u.texto).indexOf('SECUENCIA DE SESIONES'), `${c} unidad ordenada ${u.error || ''}`);
    ok((u.revision || []).every(x => /sesiones/.test(x)), `${c} unidad: ${(u.revision || []).join(' / ')}`);
    ok(/Enfoque ambiental \| 1 \|/.test(u.texto) && !/intercultural/i.test(u.texto), `${c} el enfoque coincide con su sesión`);
    const s = await api('herr/plan', { tipo: 'sesion', padre: u.id, num: 1, extra });
    ok(s.texto && !s.revision?.length, `${c} sesión sin errores ${s.error || (s.revision || []).join(' / ')}`);
    ok(s.texto && !/\bD1\b/.test(s.texto) && titulos(s.texto).at(-1) === 'SECUENCIA DIDÁCTICA', `${c} sesión ordenada y sin códigos`);
    if (extra) ok(![a, u, s].some(x => /entornos virtuales|Personaliza entornos/i.test(x.texto || '')), `${c} sin TIC`);
  }
  // Casos añadidos por errores encontrados.
  const arm = createRequire(import.meta.url)('../armado.js');
  ok(arm.enfoquesQueCoinciden([{ donde: 'Inicio', actividad: 'Conversamos sobre el agua' }], '## SECUENCIA DIDÁCTICA\n| INICIO (15) | Conversamos sobre el agua |\n| CIERRE (15) | Fin |', 'sesion').length === 1, 'momentos escritos en tabla');
  ok(arm.enfoquesQueCoinciden([{ donde: 2, actividad: 'Escribimos acuerdos' }], '## SECUENCIA DE SESIONES\n### Sesión 1: Fugas\nObservamos.\n### Sesión 2: Acuerdos\nEscribimos acuerdos del aula.', 'unidad').length === 1, 'sesiones escritas como subtítulos');
  // Revisor: solo bloquea lo comprobable.
  const rev = createRequire(import.meta.url)('../revision.js'), fuente = 'Aula sin internet. Los niños buscan en internet los datos del agua.';
  ok(rev.leerRevision('CONTRADICCION | sin internet | buscan en internet | No hay conexión', fuente).fallas.length === 1, 'contradicción con dos citas reales bloquea');
  ok(!rev.leerRevision('CONTRADICCION | frase que no existe | buscan en internet | x', fuente).fallas.length, 'cita inventada se descarta');
  ok(!rev.leerRevision('- La actividad es poco motivadora\nCONTRADICCION | sin internet', fuente).fallas.length, 'sin dos citas se descarta');
  const sg = rev.leerRevision('SUGERENCIA | Añadir un juego al inicio', fuente); ok(!sg.fallas.length && sg.sugerencias.length === 1, 'la sugerencia no bloquea');
  ok(rev.sinActitud([{ actividad: 'Subrayan datos del agua' }, { actividad: 'Proponen cómo cuidar el agua' }]).length === 1, 'enfoque sin actitud se detecta');
  // Aviso digital: solo si se EXIGE. Anual que no debe dar aviso (frases negativas, diagnóstico y contexto).
  const doc = createRequire(import.meta.url)('../documento.js');
  const ANUAL = '## PRESENTACIÓN\nEl área promueve la ciudadanía digital y la lectura crítica de lo que circula en internet.\n## DIAGNÓSTICO\nAula sin internet. Algunos usan el celular de sus padres en casa.\n## ORGANIZACIÓN DE LAS UNIDADES\n| N.º | Título | Situación significativa | Actividades principales |\n|---|---|---|---|\n| 1 | La brecha digital | En el barrio no hay internet. Reto: ¿Cómo nos informamos? | Conversan sobre la brecha digital; Crean carteles sin usar computadoras |\n## ORIENTACIONES PARA LA EVALUACIÓN\nNo se requerirá internet ni equipos digitales.\n## MATERIALES Y RECURSOS\nPapelotes y fichas impresas. No se requerirá computadoras, tablets ni internet.';
  ok(doc.exigeDigital(ANUAL, 'anual') === '', 'anual sin aviso: ' + doc.exigeDigital(ANUAL, 'anual'));
  for (const [frase, esperado] of [['Buscan información en internet sobre el agua.', true], ['Graban un audio con el celular.', true], ['Elaboran una infografía digital.', true], ['Conversan sobre la huella digital.', false], ['No buscan en internet: preguntan a sus abuelos.', false], ['Sin internet, computadoras ni tablets.', false]])
    ok(!!doc.exigeDigital('## SECUENCIA DIDÁCTICA\n' + frase, 'sesion') === esperado, 'exige digital: ' + frase);
  ok(doc.exigeDigital('## MATERIALES Y RECURSOS\nPapelotes, tablets.', 'anual') !== '', 'material digital exigido');
  ok(!rev.leerRevision('CONTRADICCION | Aula sin internet | la ciudadanía digital | x', 'Aula sin internet y la ciudadanía digital').fallas.length, 'la IA no bloquea por una mención');
  // Anual real de Comunicación 3.º que daba falsa alarma (sin nombres de personas ni del colegio).
  const real = fs.readFileSync(path.join(AULA, 'pruebas', 'anual_comunicacion_3.md'), 'utf8');
  ok(doc.exigeDigital(real, 'anual') === '', 'anual real sin aviso: ' + doc.exigeDigital(real, 'anual'));
  ok(doc.exigeDigital(real.replace('escuchar relatos familiares;', 'grabar relatos familiares con el celular;'), 'anual') === 'grabar relatos familiares con el celular', 'y si se pide, avisa con la frase exacta');
  // Anual real: «el reto de *¿…?*», relleno «(proponer…, acordar…)» y enfoques en otros formatos.
  const [un] = arm.leerUnidades('### 1\nTITULO: Historias\nSITUACION: Los niños escuchan relatos y se les plantea el reto de *¿Cómo contar una tradición?*\nCOMPETENCIAS: Lectura\nACTIVIDADES:\n- escucha de relatos (proponer ideas, cuidar el turno y acordar reglas)\n- dramatización grupal de la historia\nENFOQUES:\n- Enfoque intercultural -> 2\n- Derechos: escucha de relatos\n');
  ok(un.situacion === 'Los niños escuchan relatos. Reto: ¿Cómo contar una tradición?', 'reto ordenado por código: ' + un.situacion);
  ok(un.actividades.join('|') === 'escucha de relatos|dramatización grupal de la historia', 'sin relleno: ' + un.actividades.join('|'));
  ok(un.enfoques.length === 2 && un.enfoques[0].actividad === 'dramatización grupal de la historia', 'enfoques por número y en varias líneas: ' + JSON.stringify(un.enfoques));
} finally { srv.kill(); ia.close(); fs.rmSync(datos, { recursive: true, force: true }); }
console.log(fallos ? `❌ PLANIFICADOR: ${fallos} de ${hechas} fallaron.` : `✅ PLANIFICADOR OK — ${hechas} comprobaciones en ${CASOS.length} casos.`);
process.exit(fallos ? 1 : 0);
