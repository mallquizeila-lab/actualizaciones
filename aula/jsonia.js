// 🧩 Parseo robusto del JSON que devuelve la IA.
// Los modelos (sobre todo los gratis) a veces devuelven JSON con pequeños errores: comas colgantes,
// una coma que falta entre elementos, cercos ```json, caracteres de control, o el texto se corta a la mitad.
// Antes un solo error de esos rompía toda la herramienta ("Expected ',' or ']'..."). Aquí lo reparamos.

// Repara los errores MÁS comunes sin tocar el contenido de los textos.
function reparar(s) {
  if (!s) return s;
  return s
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, ' ')          // caracteres de control (deja \t \n \r)
    .replace(/,\s*([}\]])/g, '$1')                                      // coma colgante:  [1,2,]  ->  [1,2]
    .replace(/([}\]])\s*(?=[{\[])/g, '$1,')                             // falta coma:  } {  ->  },{    ] [  ->  ],[
    .replace(/([}\]])\s*(?=")/g, '$1,')                                 // falta coma:  } "  ->  },"    ] "  ->  ],"
    .replace(/("(?:[^"\\]|\\.)*")\s*\n\s*(?=")/g, '$1,\n');             // "a"⏎"b"  ->  "a",⏎"b"  (solo cadenas completas)
}

// Si el texto se cortó (se acabó el cupo de tokens): cierra las comillas y balancea llaves/corchetes.
function cerrar(s) {
  if (!s) return s;
  let out = '', enStr = false, esc = false; const pila = [];
  for (let k = 0; k < s.length; k++) {
    const ch = s[k];
    if (esc) { out += ch; esc = false; continue; }
    if (ch === '\\') { out += ch; esc = true; continue; }
    if (ch === '"') { enStr = !enStr; out += ch; continue; }
    if (!enStr) { if (ch === '{' || ch === '[') pila.push(ch); else if (ch === '}' || ch === ']') pila.pop(); }
    out += ch;
  }
  if (enStr) out += '"';
  out = out.replace(/,\s*$/, '');
  while (pila.length) { out += (pila.pop() === '{' ? '}' : ']'); }
  return out;
}

// Devuelve el objeto parseado, o null si de plano no se pudo (el que llama decide reintentar o avisar bonito).
function extraer(texto) {
  let t = String(texto == null ? '' : texto).replace(/```+\s*json/gi, '```').replace(/```+/g, '').trim();
  const ini = t.indexOf('{'); if (ini < 0) return null;
  const fin = t.lastIndexOf('}');
  const base = fin > ini ? t.slice(ini, fin + 1) : t.slice(ini);
  for (const cand of [base, reparar(base), cerrar(base), reparar(cerrar(base))]) {
    if (!cand) continue;
    try { return JSON.parse(cand); } catch (e) {}
  }
  return null;
}

module.exports = { extraer, reparar, cerrar };
