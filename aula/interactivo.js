// 🧰 Herramientas TIC para docente (ProfeTok Interactivo).
// Por ahora: la PIZARRA MÁGICA y el ESTUDIO DE DISEÑO (reemplazo libre de Canva), ambos con el MISMO motor de
// Canvas propio (sin librerías externas, offline-first), y un ASISTENTE que reutiliza la IA de Libretín.
// GRATIS: estas rutas se agregan a ESCRIBE_SIN_PLAN en server.js, así cualquier docente las usa aunque no tenga plan
// (la idea es captar gente). Guarda cada trabajo como JSON por usuario; nada se expone a otros.
// Privacidad (Ley 29733): al asistente solo va el texto del tema que el docente escribe, nunca datos de alumnos.
const gem = require('./gemini');
const abierto = require('./abierto'); // respaldo gratis con modelo de código abierto (Llama/Qwen/DeepSeek)
const cripto = require('crypto');
const { extraer } = require('./jsonia'); // parseo robusto del JSON de la IA (repara comas faltantes, cercos, texto cortado…)
function crear({ db, q, q1, run, hoy, limpio, getS, setS, E, iakeys }) {
  // ¿El docente conectó claves en el panel nuevo «🔌 Mis IA»? (Gemini/Groq/OpenRouter/Cloudflare)
  const tieneIAk = uid => { try { return !!(iakeys && uid && iakeys.provsDe(uid).length); } catch (e) { return false; } };
  // ¿Tiene IA propia (panel nuevo o antiguo)? Con clave propia NO se aplica el límite diario de ayudas.
  const iaPropia = uid => { try { return !!leerClave(uid) || tieneIAk(uid); } catch (e) { return false; } };
  // 🔑 Clave de IA propia por docente (Gemini), guardada CIFRADA. Si existe, Libretín usa su cupo gratis.
  db.exec(`create table if not exists int_iakey(
    usuario_id integer primary key,
    proveedor text not null default 'gemini',
    datos text not null,                 -- clave API cifrada (AES-256-GCM, base64)
    modelo text not null default '${gem.MODELO_DEF}',
    cola text default '',                -- últimos 4 caracteres, solo para mostrar «····AbCd»
    creado text, actualizado text
  )`);
  let _sec = null;
  const secreto = () => _sec || (_sec = (getS && getS('secreto')) || (() => { const s = cripto.randomBytes(24).toString('hex'); if (setS) setS('secreto', s); return s; })());
  // Devuelve { key, modelo } descifrada del docente, o null si no conectó su IA.
  function leerClave(uid) {
    try {
      const r = q1('select datos, modelo from int_iakey where usuario_id=?', uid);
      if (!r) return null;
      const key = gem.descifrar(r.datos, secreto());
      return key ? { key, modelo: r.modelo || gem.MODELO_DEF } : null;
    } catch (e) { return null; }
  }
  db.exec(`create table if not exists int_pizarras(
    id integer primary key autoincrement,
    usuario_id integer not null,
    tipo text not null default 'pizarra',   -- 'pizarra' | 'diseno'
    titulo text not null default 'Sin título',
    datos text not null default '{}',        -- {bg, w, h, objs:[...]} en JSON
    creado text, actualizado text
  )`);
  try { db.exec('create index if not exists ix_intpiz_user on int_pizarras(usuario_id, tipo)'); } catch (e) {}
  // 🤝 Pizarra colaborativa: token para compartir + revisión + registro de cambios (para sincronizar por sondeo)
  for (const col of ['token text', 'rev integer not null default 0']) { try { db.exec('alter table int_pizarras add column ' + col); } catch (e) {} }
  try { db.exec('create index if not exists ix_intpiz_token on int_pizarras(token)'); } catch (e) {}
  db.exec(`create table if not exists int_piz_ops(
    id integer primary key autoincrement,
    pizarra_id integer not null,
    rev integer not null,
    op text not null,
    creado integer
  )`);
  try { db.exec('create index if not exists ix_pizops on int_piz_ops(pizarra_id, rev)'); } catch (e) {}
  db.exec(`create table if not exists int_muros(
    id integer primary key autoincrement,
    usuario_id integer not null,
    token text not null,
    titulo text not null default 'Mi muro',
    descripcion text default '',
    fondo text default 'grad1',
    creado text, actualizado text
  )`);
  db.exec(`create table if not exists int_posts(
    id integer primary key autoincrement,
    muro_id integer not null,
    autor text default '',
    texto text default '',
    img text default '',
    color text default '#fde68a',
    creado text
  )`);
  try { db.exec('create index if not exists ix_intmuro_user on int_muros(usuario_id)'); db.exec('create index if not exists ix_intpost_muro on int_posts(muro_id)'); } catch (e) {}
  // 🎨 Brand Kit por docente: colores, fuentes y logo propios para aplicar con un clic en los diseños.
  db.exec(`create table if not exists int_marcakit(usuario_id integer primary key, datos text not null default '{}', creado text, actualizado text)`);

  const API = {};
  const puede = u => ['docente', 'director', 'dueno'].includes(u.rol);
  // La secretaria puede CONVERSAR con Libretín (chat + voz) para sus tareas: asistencia, matrícula, comunicados a familias. No accede al resto de herramientas TIC (pizarra, diseño, generar imágenes…).
  const puedeChat = u => puede(u) || (u && u.rol === 'secretaria');
  // ¿Hay alguna IA disponible para contestar? IA compartida de ProfeTok, modelo de código abierto (AULA_OPEN_KEY), o la clave Gemini propia del docente.
  const iaActiva = u => !!(E.AULA_SF_URL && E.AULA_IA_TOKEN) || abierto.configurado(E) || !!(u && (leerClave(u.id) || tieneIAk(u.id)));
  const MAX_DATOS = 3.6e6; // ~3.6 MB por trabajo (protege el disco del VPS)

  // 🤝 Colaboración en tiempo (casi) real por sondeo
  const COLAB_MAX_OBJS = 1500;   // tope de objetos por pizarra compartida
  const COLAB_OPS_KEEP = 800;    // cuántos cambios recientes guardamos para los deltas
  const presencia = new Map();   // token -> Map(clienteId -> ts)
  const vivos = tok => { const m = presencia.get(tok); if (!m) return 0; const lim = Date.now() - 12000; for (const [k, ts] of m) if (ts < lim) m.delete(k); if (!m.size) { presencia.delete(tok); return 0; } return m.size; };
  const tocar = (tok, cid) => { if (!tok || !cid) return; let m = presencia.get(tok); if (!m) presencia.set(tok, m = new Map()); m.set(String(cid).slice(0, 40), Date.now()); if (presencia.size > 4000) presencia.clear(); };
  const colabLim = new Map();     // limitador suave de escrituras por token (~400 cambios por 10 s)
  const colabTope = tok => { const k = tok + '|' + Math.floor(Date.now() / 10000), n = (colabLim.get(k) || 0) + 1; colabLim.set(k, n); if (colabLim.size > 8000) colabLim.clear(); return n > 400; };
  // aplica un cambio al estado de la pizarra (objetos identificados por .id). Devuelve true si cambió algo.
  function aplicarOp(piz, op) {
    if (!op || typeof op !== 'object') return false;
    const objs = piz.objs;
    if (op.k === 'clear') { if (!objs.length) return false; objs.length = 0; return true; }
    if (op.k === 'bg') { if (typeof op.bg === 'string') piz.bg = op.bg.slice(0, 20); if (typeof op.bgColor === 'string') piz.bgColor = op.bgColor.slice(0, 24); return true; }
    if (op.k === 'del') { const i = objs.findIndex(o => o && o.id === op.id); if (i >= 0) { objs.splice(i, 1); return true; } return false; }
    if (op.k === 'add' || op.k === 'upd') {
      const o = op.o; if (!o || typeof o !== 'object' || !o.id) return false;
      const i = objs.findIndex(x => x && x.id === o.id);
      if (i >= 0) objs[i] = o; else { if (objs.length >= COLAB_MAX_OBJS) return false; objs.push(o); }
      return true;
    }
    return false;
  }

  // límite suave del asistente por usuario y día
  const LIM = new Map();
  const tope = (uid, max) => { const k = uid + '|' + hoy(), n = (LIM.get(k) || 0) + 1; LIM.set(k, n); if (LIM.size > 5000) LIM.clear(); return n > max; };

  // contador de imágenes con IA por docente y día (incrementa SOLO al generar con éxito, para que un fallo no gaste el cupo)
  const IMGLIM = new Map();
  const imgUsadas = uid => IMGLIM.get(uid + '|' + hoy()) || 0;
  const imgSuma = uid => { const k = uid + '|' + hoy(); IMGLIM.set(k, (IMGLIM.get(k) || 0) + 1); if (IMGLIM.size > 5000) IMGLIM.clear(); };

  const fila = r => ({ id: r.id, tipo: r.tipo, titulo: r.titulo, actualizado: r.actualizado });

  API['GET /api/tic/pizarras'] = async ({ u, url }) => {
    if (!puede(u)) throw 403;
    const tipo = url.searchParams.get('tipo');
    const rows = tipo
      ? q('select id,tipo,titulo,actualizado from int_pizarras where usuario_id=? and tipo=? order by actualizado desc', u.id, tipo === 'diseno' ? 'diseno' : 'pizarra')
      : q('select id,tipo,titulo,actualizado from int_pizarras where usuario_id=? order by actualizado desc', u.id);
    return { items: rows.map(fila) };
  };

  API['GET /api/tic/pizarra'] = async ({ u, url }) => {
    if (!puede(u)) throw 403;
    const r = q1('select * from int_pizarras where id=? and usuario_id=?', +url.searchParams.get('id') || 0, u.id);
    if (!r) throw 404;
    let datos = {}; try { datos = JSON.parse(r.datos); } catch (e) {}
    return { id: r.id, tipo: r.tipo, titulo: r.titulo, datos };
  };

  API['POST /api/tic/guardar'] = async ({ u, b }) => {
    if (!puede(u)) throw 403;
    const tipo = b.tipo === 'diseno' ? 'diseno' : 'pizarra';
    const titulo = limpio(b.titulo, 80) || 'Sin título';
    const datos = typeof b.datos === 'string' ? b.datos : JSON.stringify(b.datos || {});
    if (datos.length > MAX_DATOS) throw 'El trabajo pesa demasiado. Usa menos imágenes o más livianas.';
    try { JSON.parse(datos); } catch (e) { throw 'Datos no válidos'; }
    const t = new Date().toISOString();
    if (b.id) {
      const r = q1('select id from int_pizarras where id=? and usuario_id=?', +b.id, u.id);
      if (!r) throw 404;
      run('update int_pizarras set titulo=?, datos=?, actualizado=? where id=?', titulo, datos, t, r.id);
      return { id: r.id };
    }
    // tope anti-abuso: máximo 300 trabajos por usuario
    if (q1('select count(*) n from int_pizarras where usuario_id=?', u.id).n >= 300) throw 'Llegaste al máximo de trabajos guardados. Borra alguno para crear otro.';
    run('insert into int_pizarras(usuario_id,tipo,titulo,datos,creado,actualizado) values(?,?,?,?,?,?)', u.id, tipo, titulo, datos, t, t);
    return { id: q1('select last_insert_rowid() id').id };
  };

  API['POST /api/tic/borrar'] = async ({ u, b }) => {
    if (!puede(u)) throw 403;
    run('delete from int_pizarras where id=? and usuario_id=?', +b.id || 0, u.id);
    return { ok: 1 };
  };

  API['POST /api/tic/duplicar'] = async ({ u, b }) => {
    if (!puede(u)) throw 403;
    const r = q1('select * from int_pizarras where id=? and usuario_id=?', +b.id || 0, u.id);
    if (!r) throw 404;
    if (q1('select count(*) n from int_pizarras where usuario_id=?', u.id).n >= 300) throw 'Llegaste al máximo de trabajos guardados.';
    const t = new Date().toISOString();
    run('insert into int_pizarras(usuario_id,tipo,titulo,datos,creado,actualizado) values(?,?,?,?,?,?)', u.id, r.tipo, (r.titulo + ' (copia)').slice(0, 80), r.datos, t, t);
    return { id: q1('select last_insert_rowid() id').id };
  };

  // 🤖 Asistente: ayuda a preparar contenido para la pizarra/diseño. Solo texto del tema (nunca datos de alumnos).
  async function ia(messages, max = 1200, opt = {}) {
    const compartida = !!(E.AULA_SF_URL && E.AULA_IA_TOKEN);
    const abiertoOn = abierto.configurado(E);
    // 0) Claves del docente del panel nuevo «🔌 Mis IA» (texto/visión, multi-proveedor). Preferente.
    if (iakeys && opt.u && tieneIAk(opt.u.id)) {
      try {
        const vision = opt.vision || (Array.isArray(messages) && messages.some(m => Array.isArray(m.content) && m.content.some(x => x && x.type === 'image_url')));
        const g = await iakeys.pedir(opt.u.id, messages, { max, rapido: opt.rapido, json: !!opt.json, vision });
        return g.text;
      } catch (e) { if (String((e && e.message) || e) !== 'sin-claves' && !compartida && !abiertoOn && !(opt.u && leerClave(opt.u.id))) throw e; /* cae a los demás caminos */ }
    }
    // 1) Si el docente conectó su propia IA (Gemini) en el panel antiguo, úsala con SU cupo gratis.
    const propia = opt.u ? leerClave(opt.u.id) : null;
    if (propia) {
      try {
        const g = await gem.callGeminiResiliente(propia.key, propia.modelo, messages, { max, rapido: opt.rapido });
        if (g.modelo !== propia.modelo) { try { run('update int_iakey set modelo=?, actualizado=? where usuario_id=?', g.modelo, new Date().toISOString(), opt.u.id); } catch (e) {} } // se auto-corrigió al modelo que sí tiene la clave
        return g.texto;
      } catch (e) { if (!compartida && !abiertoOn) throw e; /* error puntual: si hay otro camino, caemos a él para no bloquear */ }
    }
    // 2) IA compartida de ProfeTok (Gemini por relay de ShortForge), si está configurada.
    if (compartida) {
      const r = await fetch(E.AULA_SF_URL + '/api/libretin-ia', { method: 'POST', headers: { 'content-type': 'application/json', 'x-sf-token': E.AULA_IA_TOKEN }, body: JSON.stringify({ messages, max, rapido: !!opt.rapido, prefiere: true, tarea: opt.tarea || 'tic' }), signal: AbortSignal.timeout(120000) }); // Libretín siempre con Gemini
      const j = await r.json().catch(() => ({}));
      if (!r.ok || j.error || !j.text) throw new Error(j.error || 'La IA no respondió. Intenta de nuevo en un momento.');
      return j.text;
    }
    // 3) Respaldo gratis con modelo de código abierto (Llama/Qwen/DeepSeek), si el VPS puso AULA_OPEN_KEY.
    if (abiertoOn) return await abierto.chat(messages, { E, max, temp: opt.rapido ? 0.5 : 0.6, timeout: 60000 });
    return null;
  }

  API['POST /api/tic/asistente'] = async ({ u, b }) => {
    if (!puede(u)) throw 403;
    if (!iaPropia(u.id) && tope(u.id, 60)) throw 'Alcanzaste el límite de ayudas de hoy. Vuelve mañana.';
    const tema = limpio(b.tema, 400);
    if (!tema) throw 'Escribe un tema o una instrucción.';
    const modo = ['ideas', 'esquema', 'pasos', 'preguntas', 'texto'].includes(b.modo) ? b.modo : 'ideas';
    if (!iaActiva(u)) return { texto: '', aviso: 'El asistente con IA aún no está activado. El docente puede escribir el contenido a mano; todo lo demás funciona.' };
    const guia = {
      ideas: 'Da entre 5 y 8 ideas o puntos breves, uno por línea, sin numerar, listos para pegar en una pizarra.',
      esquema: 'Devuelve un esquema jerárquico simple (tema central y ramas) en texto, una idea por línea, usando guiones para las ramas. Pensado para un mapa conceptual.',
      pasos: 'Explica el procedimiento en pasos cortos y numerados, claros para estudiantes.',
      preguntas: 'Crea entre 5 y 8 preguntas de repaso, una por línea.',
      texto: 'Escribe un texto corto y claro (máximo 120 palabras) para mostrar en una lámina.'
    }[modo];
    const sistema = `Eres «Libretín», asistente pedagógico de un(a) docente del Perú (CNEB). Respondes en español de Perú, claro y práctico. ${guia} No incluyas introducciones ni despedidas; solo el contenido pedido.`;
    const texto = await ia([{ role: 'system', content: sistema }, { role: 'user', content: tema }], 1000, { rapido: true, u });
    return { texto: String(texto || '').trim() };
  };

  // 🎨 Diseña con IA (Libretín): el docente escribe un tema y Libretín propone el diseño completo (formato, título, textos, emoji)
  API['POST /api/tic/diseno-ia'] = async ({ u, b }) => {
    if (!puede(u)) throw 403;
    if (!iaPropia(u.id) && tope(u.id, 60)) throw 'Alcanzaste el límite de ayudas de hoy. Vuelve mañana.';
    const tema = limpio(b.tema, 300);
    if (!tema) throw 'Escribe un tema o idea para el diseño.';
    if (!iaActiva(u)) return { aviso: 'El diseñador con IA aún no está activado. Puedes elegir una plantilla y escribir el texto a mano.' };
    const sistema = `Eres «Libretín», diseñador para docentes del Perú. A partir de un tema, propones un diseño escolar breve y bonito.
Responde ÚNICAMENTE con un objeto JSON válido (sin texto antes ni después, sin comillas de código) con EXACTAMENTE estas claves:
"tipo": uno de "cartel", "diploma", "portada", "frase", "felicitacion";
"titulo": título corto en MAYÚSCULAS si es cartel (máx 40 caracteres);
"subtitulo": frase de apoyo (máx 60 caracteres, puede ir vacío);
"cuerpo": una línea opcional (máx 110 caracteres, puede ir vacío);
"emoji": un solo emoji que represente el tema.
Español del Perú. No inventes datos de personas. No agregues nada fuera del JSON.`;
    const txt = await ia([{ role: 'system', content: sistema }, { role: 'user', content: 'Tema: ' + tema }], 500, { rapido: true, u });
    let d = null;
    try { d = extraer(txt); } catch (e) { d = null; }
    if (!d || typeof d !== 'object') d = { tipo: 'cartel', titulo: tema.slice(0, 40).toUpperCase(), subtitulo: '', cuerpo: '', emoji: '📌' };
    const tipos = ['cartel', 'diploma', 'portada', 'frase', 'felicitacion'];
    return {
      diseno: {
        tipo: tipos.includes(d.tipo) ? d.tipo : 'cartel',
        titulo: limpio(d.titulo, 60) || tema.slice(0, 40),
        subtitulo: limpio(d.subtitulo, 90),
        cuerpo: limpio(d.cuerpo, 160),
        emoji: (String(d.emoji || '📌').match(/\p{Extended_Pictographic}/u) || ['📌'])[0]
      }
    };
  };

  // 💬 Editor conversacional: el docente da una instrucción y la IA devuelve OPERACIONES de edición (vocabulario fijo,
  // no código). El cliente las valida y aplica sobre el diseño actual. Gratis (usa la IA de Libretín).
  API['POST /api/tic/diseno-chat'] = async ({ u, b }) => {
    if (!puede(u)) throw 403;
    if (!iaPropia(u.id) && tope(u.id, 80)) throw 'Alcanzaste el límite de ayudas de hoy. Vuelve mañana.';
    const instr = limpio(b.instruccion, 300);
    if (!instr) throw 'Escribe qué quieres cambiar.';
    if (!iaActiva(u)) return { ops: [], aviso: 'El editor con IA aún no está activado. Puedes editar a mano; todo lo demás funciona.' };
    const estado = Array.isArray(b.estado) ? b.estado.slice(0, 60) : [];
    const W = Math.max(100, Math.min(5000, +b.w || 1080)), H = Math.max(100, Math.min(5000, +b.h || 1080));
    const lista = estado.map(o => `#${o.i} ${o.t}${o.texto ? ' "' + String(o.texto).slice(0, 30) + '"' : ''} color=${o.color || '-'} pos=(${Math.round(o.x || 0)},${Math.round(o.y || 0)})${o.tam ? ' tam=' + o.tam : ''}`).join('\n') || '(lienzo vacío)';
    const sistema = `Eres el editor gráfico de ProfeTok (ProfeCrea). El docente te da una instrucción y devuelves SOLO JSON con las operaciones a aplicar sobre el diseño actual.
Lienzo: ${W}x${H}. Objetos actuales (con su índice #):
${lista}

Responde ÚNICAMENTE un objeto JSON: {"ops":[...],"mensaje":"confirmación breve en español"}.
Cada op es UNO de:
{"op":"add","tipo":"texto|rect|elipse|triangulo|linea|nota","texto":"...","color":"#rrggbb","x":0,"y":0,"w":200,"h":120,"tam":48,"relleno":true}
{"op":"editar","i":0,"color":"#rrggbb","texto":"...","tam":48,"x":0,"y":0,"w":0,"h":0,"opacidad":1,"negrita":true}
{"op":"borrar","i":0}
{"op":"fondo","fondo":"blanco|negro|grad1|grad2|grad3|grad4|grad5|grad6|color","color":"#rrggbb"}
{"op":"mover","i":0,"dx":0,"dy":0}
{"op":"formato","w":1080,"h":1920}
Reglas: usa los índices # que te di; coordenadas dentro del lienzo; colores en hex; textos en español del Perú; no inventes datos de alumnos. Solo el JSON, nada más.`;
    const txt = await ia([{ role: 'system', content: sistema }, { role: 'user', content: instr }], 1200, { rapido: true, u });
    let out = { ops: [], mensaje: '' };
    try { const j = extraer(txt); if (j && Array.isArray(j.ops)) out = { ops: j.ops.slice(0, 40), mensaje: limpio(j.mensaje, 140) }; } catch (e) {}
    return out;
  };

  // 🎨 Brand Kit (colores, fuentes y logo del docente)
  API['GET /api/tic/marca-kit'] = async ({ u }) => {
    if (!puede(u)) throw 403;
    const r = q1('select datos from int_marcakit where usuario_id=?', u.id);
    let kit = { colores: [], fuentes: [], logo: '' };
    if (r) { try { kit = JSON.parse(r.datos); } catch (e) {} }
    return { kit };
  };
  API['POST /api/tic/marca-kit'] = async ({ u, b }) => {
    if (!puede(u)) throw 403;
    const kit = {
      colores: (Array.isArray(b.colores) ? b.colores : []).filter(c => /^#[0-9a-f]{3,8}$/i.test(String(c))).slice(0, 16),
      fuentes: (Array.isArray(b.fuentes) ? b.fuentes : []).map(f => limpio(f, 40)).filter(Boolean).slice(0, 8),
      logo: (typeof b.logo === 'string' && b.logo.startsWith('data:image/') && b.logo.length < 7e5) ? b.logo : ''
    };
    const datos = JSON.stringify(kit), t = new Date().toISOString();
    if (q1('select usuario_id from int_marcakit where usuario_id=?', u.id)) run('update int_marcakit set datos=?, actualizado=? where usuario_id=?', datos, t, u.id);
    else run('insert into int_marcakit(usuario_id, datos, creado, actualizado) values(?,?,?,?)', u.id, datos, t, t);
    return { ok: 1 };
  };

  // 🖼️ Generar imagen con IA — modelo de CÓDIGO ABIERTO (FLUX vía Pollinations.ai): gratis, sin clave, 0 créditos.
  // Límite 15 imágenes al día por docente. Privacidad (Ley 29733): solo sale el texto que escribe el docente,
  // NUNCA datos de alumnos; safe=true para contenido apto de escuela.
  const IMG_TOPE = 15;
  const IMG_BASE = E.IMAGEN_IA_URL || 'https://image.pollinations.ai/prompt/';
  const SIN_RESPALDO_IMG = /^(1|true|si|sí)$/i.test(String(E.SIN_RESPALDO_IMG || '')); // si se activa, SOLO Gemini (sin respaldo gratis)
  // Genera una imagen. Orden: 1) Gemini del docente (máxima calidad; en Google la imagen por API es de pago),
  // 2) respaldo gratis (modelo abierto) con el MISMO prompt afinado, para que el docente nunca se quede sin imagen.
  // Devuelve {img, motor} o {aviso}. NO cuenta el cupo (eso lo hace quien llama al tener éxito).
  async function generarImagenIA(descripcion, W, H, u) {
    const idea = limpio(descripcion, 400);
    if (!idea) return { aviso: 'Dime qué imagen quieres (ej.: «un salón de clases alegre, estilo caricatura»).' };
    W = Math.max(256, Math.min(1280, Math.round(+W || 1024))); H = Math.max(256, Math.min(1280, Math.round(+H || 1024)));
    const kImg = (u && u.id) ? leerClave(u.id) : null;
    // Afinamos el prompt a inglés fiel y profesional. Con la clave del docente (texto Gemini, gratis) o con la IA compartida.
    let prompt = idea;
    const sysPrompt = 'Convierte la idea en un PROMPT de imagen EN INGLÉS, fiel y detallado (máx 60 palabras): respeta EXACTAMENTE lo que pide el usuario (sujeto, pose, acción, lugar, luz). Estilo fotográfico/ilustración profesional, buena composición e iluminación. Apto para escuela: sin texto escrito dentro de la imagen, sin personas reales identificables, sin marcas ni logos. Devuelve SOLO el prompt.';
    try {
      if (kImg) {
        const mej = await gem.callGeminiResiliente(kImg.key, kImg.modelo, [{ role: 'system', content: sysPrompt }, { role: 'user', content: idea }], { max: 180, rapido: true, timeout: 25000 });
        if (mej && mej.texto) prompt = mej.texto.trim().replace(/^["']|["']$/g, '').slice(0, 600);
      } else if ((u && tieneIAk(u.id)) || (E.AULA_SF_URL && E.AULA_IA_TOKEN)) {
        const en = await ia([{ role: 'system', content: sysPrompt }, { role: 'user', content: idea }], 180, { rapido: true, u });
        if (en && String(en).trim()) prompt = String(en).trim().replace(/^["']|["']$/g, '').slice(0, 600);
      }
    } catch (e) { /* si el afinado falla, usamos la idea tal cual */ }
    // 1) Gemini del docente (máxima calidad). En Google la generación de imágenes por API requiere facturación activa.
    let geminiMsg = '';
    if (kImg) {
      try {
        const gi = await gem.generarImagen(kImg.key, prompt, { model: kImg.modelo, timeout: 90000 });
        if (gi && gi.img) return { img: gi.img, motor: 'gemini' };
      } catch (e) {
        const m = String(e.message || '');
        if (e instanceof gem.ErrClave) geminiMsg = 'Tu clave de Gemini no pudo (revísala en «Conecta tu IA»).';
        else if (/no est|404|not found|NOT_FOUND|not supported/i.test(m)) geminiMsg = 'Tu Gemini aún no tiene imágenes (en Google son de pago: activa facturación para calidad Gemini).';
        else if (/cupo|agot|quota|RESOURCE_EXHAUSTED|429/i.test(m)) geminiMsg = 'Tu cupo de imágenes Gemini se agotó.';
      }
    }
    // 1.5) Cloudflare (Flux) con la clave del docente: calidad alta y GRATIS (a diferencia de Gemini imagen, que es de pago).
    if (iakeys && u && u.id && iakeys.puedeImagen(u.id)) {
      try { const ci = await iakeys.imagen(u.id, prompt, { w: W, h: H }); if (ci && ci.img) return { img: ci.img, motor: 'cloudflare' }; }
      catch (e) { const m = String((e && e.message) || e); if (/cupo|agot|quota|429|limit/i.test(m)) geminiMsg = (geminiMsg ? geminiMsg + ' ' : '') + 'Tu cupo de imágenes Cloudflare de hoy se agotó.'; }
    }
    if (SIN_RESPALDO_IMG) return { aviso: (geminiMsg || 'Gemini no generó la imagen.') + ' (Respaldo gratis desactivado.)' };
    // 2) Respaldo gratis (modelo abierto FLUX) con el prompt afinado, para no dejar al docente sin imagen.
    const url = IMG_BASE + encodeURIComponent(prompt + ', professional, highly detailed, sharp focus, good lighting') + `?width=${W}&height=${H}&model=flux&nologo=true&enhance=true&safe=true&seed=` + Math.floor(Math.random() * 1e6);
    let r;
    try { r = await fetch(url, { signal: AbortSignal.timeout(90000), headers: { accept: 'image/*' } }); }
    catch (e) { return { aviso: (geminiMsg ? geminiMsg + ' ' : '') + 'El generador gratis no respondió. Intenta de nuevo en un momento.' }; }
    if (!r || !r.ok) return { aviso: (geminiMsg ? geminiMsg + ' ' : '') + 'El generador gratis está ocupado ahora. Intenta de nuevo.' };
    const ct = (r.headers.get('content-type') || 'image/jpeg').split(';')[0].trim();
    if (!/^image\//.test(ct)) return { aviso: 'No se pudo generar la imagen. Intenta con otra descripción.' };
    let buf;
    try { buf = Buffer.from(await r.arrayBuffer()); } catch (e) { return { aviso: 'No se pudo leer la imagen. Intenta de nuevo.' }; }
    if (!buf.length || buf.length > 4e6) return { aviso: 'La imagen salió muy pesada. Intenta con un tamaño menor.' };
    return { img: 'data:' + ct + ';base64,' + buf.toString('base64'), motor: 'libre' };
  }
  API['POST /api/tic/imagen-ia'] = async ({ u, b }) => {
    if (!puede(u)) throw 403;
    if (imgUsadas(u.id) >= IMG_TOPE) throw `Llegaste al límite de ${IMG_TOPE} imágenes con IA por hoy. Vuelve mañana.`;
    if (!limpio(b.prompt, 300)) throw 'Escribe qué imagen quieres (ej.: «un salón de clases alegre, estilo caricatura»).';
    const res = await generarImagenIA(b.prompt, b.w, b.h, u);
    if (res.img) imgSuma(u.id); // solo cuenta cuando sí hubo imagen
    return res.img ? { img: res.img, motor: res.motor, restantes: Math.max(0, IMG_TOPE - imgUsadas(u.id)) } : res;
  };

  // ===== 📌 Muro Digital (estilo Padlet): tarjetas con texto, color e imagen; enlace público para compartir =====
  const nuevoToken = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
  const MAX_IMG = 1.2e6;
  const puedeMuro = m => m; // (reservado)

  API['GET /api/tic/muros'] = async ({ u }) => {
    if (!puede(u)) throw 403;
    return { items: q('select id,titulo,descripcion,token,actualizado from int_muros where usuario_id=? order by actualizado desc', u.id).map(m => ({ id: m.id, titulo: m.titulo, descripcion: m.descripcion, token: m.token, actualizado: m.actualizado, posts: q1('select count(*) n from int_posts where muro_id=?', m.id).n })) };
  };
  API['GET /api/tic/muro'] = async ({ u, url }) => {
    if (!puede(u)) throw 403;
    const m = q1('select * from int_muros where id=? and usuario_id=?', +url.searchParams.get('id') || 0, u.id);
    if (!m) throw 404;
    return { muro: { id: m.id, titulo: m.titulo, descripcion: m.descripcion, fondo: m.fondo, token: m.token }, posts: q('select id,autor,texto,img,color,creado from int_posts where muro_id=? order by id', m.id) };
  };
  API['POST /api/tic/muro-guardar'] = async ({ u, b }) => {
    if (!puede(u)) throw 403;
    const titulo = limpio(b.titulo, 80) || 'Mi muro', desc = limpio(b.descripcion, 200), fondo = limpio(b.fondo, 20) || 'grad1', t = new Date().toISOString();
    if (b.id) { const m = q1('select id from int_muros where id=? and usuario_id=?', +b.id, u.id); if (!m) throw 404; run('update int_muros set titulo=?,descripcion=?,fondo=?,actualizado=? where id=?', titulo, desc, fondo, t, m.id); return { id: m.id }; }
    if (q1('select count(*) n from int_muros where usuario_id=?', u.id).n >= 100) throw 'Llegaste al máximo de muros.';
    const tok = nuevoToken();
    run('insert into int_muros(usuario_id,token,titulo,descripcion,fondo,creado,actualizado) values(?,?,?,?,?,?,?)', u.id, tok, titulo, desc, fondo, t, t);
    return { id: q1('select last_insert_rowid() id').id, token: tok };
  };
  API['POST /api/tic/muro-borrar'] = async ({ u, b }) => {
    if (!puede(u)) throw 403;
    const m = q1('select id from int_muros where id=? and usuario_id=?', +b.id || 0, u.id);
    if (m) { run('delete from int_posts where muro_id=?', m.id); run('delete from int_muros where id=?', m.id); }
    return { ok: 1 };
  };
  API['POST /api/tic/post'] = async ({ u, b }) => {
    if (!puede(u)) throw 403;
    const m = q1('select id from int_muros where id=? and usuario_id=?', +b.muro_id || 0, u.id);
    if (!m) throw 404;
    const texto = limpio(b.texto, 1200), color = limpio(b.color, 16) || '#fde68a';
    let img = ''; if (b.img && /^data:image\/(png|jpeg|webp);base64,/.test(b.img)) { if (b.img.length > MAX_IMG) throw 'La imagen pesa mucho.'; img = b.img; }
    if (!texto && !img) throw 'Escribe algo o agrega una imagen.';
    if (b.id) { const p = q1('select id from int_posts where id=? and muro_id=?', +b.id, m.id); if (!p) throw 404; if (img) run('update int_posts set texto=?,color=?,img=? where id=?', texto, color, img, p.id); else run('update int_posts set texto=?,color=? where id=?', texto, color, p.id); return { id: p.id }; }
    if (q1('select count(*) n from int_posts where muro_id=?', m.id).n >= 300) throw 'Este muro llegó al máximo de tarjetas.';
    run('insert into int_posts(muro_id,autor,texto,img,color,creado) values(?,?,?,?,?,?)', m.id, limpio(u.nombre || '', 40), texto, img, color, new Date().toISOString());
    run('update int_muros set actualizado=? where id=?', new Date().toISOString(), m.id);
    return { id: q1('select last_insert_rowid() id').id };
  };
  API['POST /api/tic/post-borrar'] = async ({ u, b }) => {
    if (!puede(u)) throw 403;
    const p = q1('select p.id from int_posts p join int_muros m on m.id=p.muro_id where p.id=? and m.usuario_id=?', +b.id || 0, u.id);
    if (p) run('delete from int_posts where id=?', p.id);
    return { ok: 1 };
  };
  // público (sin login): ver un muro por su token (solo lectura)
  API['GET /api/tic/muro-publico'] = async ({ url }) => {
    const m = q1('select * from int_muros where token=?', String(url.searchParams.get('t') || '').slice(0, 60));
    if (!m) throw 404;
    return { muro: { titulo: m.titulo, descripcion: m.descripcion, fondo: m.fondo }, posts: q('select autor,texto,img,color,creado from int_posts where muro_id=? order by id', m.id) };
  };

  // ====== 🤝 PIZARRA COLABORATIVA ======
  // El docente genera (o renueva) el enlace para que sus alumnos editen la MISMA pizarra.
  API['POST /api/tic/piz-compartir'] = async ({ u, b }) => {
    if (!puede(u)) throw 403;
    const r = q1('select * from int_pizarras where id=? and usuario_id=?', +b.id || 0, u.id);
    if (!r) throw 404;
    if (r.tipo !== 'pizarra') throw 'Solo se pueden compartir las pizarras.';
    let tok = r.token;
    if (!tok || b.revocar) { tok = nuevoToken(); run('update int_pizarras set token=? where id=?', tok, r.id); if (b.revocar) run('delete from int_piz_ops where pizarra_id=?', r.id); }
    return { token: tok, rev: r.rev || 0, revocado: b.revocar ? 1 : 0 };
  };

  // Público (sin login): abrir una pizarra compartida para editarla.
  API['GET /api/tic/piz-abrir'] = async ({ url }) => {
    const tok = String(url.searchParams.get('t') || '').slice(0, 60);
    const r = tok && q1('select id,titulo,datos,rev from int_pizarras where token=?', tok);
    if (!r) throw 404;
    let datos = {}; try { datos = JSON.parse(r.datos); } catch (e) {}
    return { id: r.id, titulo: r.titulo, datos, rev: r.rev || 0, online: vivos(tok) };
  };

  // Público: enviar cambios (ops) a la pizarra compartida.
  API['POST /api/tic/piz-op'] = async ({ b }) => {
    const tok = String(b.t || '').slice(0, 60);
    const r = tok && q1('select * from int_pizarras where token=?', tok);
    if (!r) throw 404;
    tocar(tok, b.cid);
    const ops = Array.isArray(b.ops) ? b.ops.slice(0, 120) : [];
    if (!ops.length) return { rev: r.rev || 0, online: vivos(tok) };
    if (colabTope(tok)) throw 'Hay demasiados cambios muy rápido. Espera un momento.';
    let piz = {}; try { piz = JSON.parse(r.datos); } catch (e) {}
    piz.objs = Array.isArray(piz.objs) ? piz.objs : [];
    let rev = r.rev || 0, cambios = 0; const t = Date.now();
    for (const op of ops) {
      if (JSON.stringify(op).length > 900000) continue; // cambio gigante (imagen enorme): se ignora
      if (aplicarOp(piz, op)) { rev++; run('insert into int_piz_ops(pizarra_id,rev,op,creado) values(?,?,?,?)', r.id, rev, JSON.stringify(op), t); cambios++; }
    }
    if (!cambios) return { rev: r.rev || 0, online: vivos(tok) };
    const datos = JSON.stringify({ bg: piz.bg, bgColor: piz.bgColor, w: piz.w, h: piz.h, objs: piz.objs });
    if (datos.length > MAX_DATOS) throw 'La pizarra pesa demasiado. Quita algunas imágenes.';
    run('update int_pizarras set datos=?, rev=?, actualizado=? where id=?', datos, rev, new Date().toISOString(), r.id);
    run('delete from int_piz_ops where pizarra_id=? and rev<=?', r.id, rev - COLAB_OPS_KEEP);
    return { rev, online: vivos(tok) };
  };

  // Público: pedir los cambios desde cierta revisión (sondeo).
  API['GET /api/tic/piz-cambios'] = async ({ url }) => {
    const tok = String(url.searchParams.get('t') || '').slice(0, 60);
    const r = tok && q1('select id,datos,rev from int_pizarras where token=?', tok);
    if (!r) throw 404;
    tocar(tok, url.searchParams.get('cid'));
    const desde = Math.max(0, +url.searchParams.get('desde') || 0), rev = r.rev || 0, online = vivos(tok);
    if (desde >= rev) return { rev, ops: [], online };
    const min = (q1('select min(rev) m from int_piz_ops where pizarra_id=?', r.id) || {}).m;
    if (min == null || desde < min - 1) { let datos = {}; try { datos = JSON.parse(r.datos); } catch (e) {} return { rev, full: datos, online }; }
    const ops = q('select rev, op from int_piz_ops where pizarra_id=? and rev>? order by rev', r.id, desde).map(x => { try { return { rev: x.rev, op: JSON.parse(x.op) }; } catch (e) { return null; } }).filter(Boolean);
    return { rev, ops, online };
  };

  // 📋 Mis aulas con los nombres de pila de los alumnos (para la ruleta y el armador de grupos).
  // Es la propia data del docente; solo nombre + inicial del apellido; NUNCA se envía a ninguna IA.
  API['GET /api/tic/alumnos'] = async ({ u }) => {
    if (!puede(u)) throw 403;
    const aulas = u.rol === 'director' ? q('select id,nombre from aulas where colegio_id=? order by id', u.colegio_id)
      : u.rol === 'dueno' ? q('select id,nombre from aulas order by id')
        : q('select id,nombre from aulas where docente_id=? order by id', u.id);
    return {
      aulas: aulas.map(a => ({
        id: a.id, nombre: a.nombre,
        alumnos: q('select nombres,apellidos from alumnos where aula_id=? order by apellidos,nombres', a.id).map(x => {
          const pila = String(x.nombres || '').trim().split(/\s+/)[0] || 'Alumno', ini = (String(x.apellidos || '').trim()[0] || '').toUpperCase();
          return pila + (ini ? ' ' + ini + '.' : '');
        })
      }))
    };
  };

  // rutas que funcionan sin plan (gratis), para que server.js las marque libres de membresía
  // 🎤 Libretín conversacional (voz): el docente habla/escribe y Libretín razona y responde breve.
  API['POST /api/tic/chat'] = async ({ u, b }) => {
    if (!puedeChat(u)) throw 403;
    const propia = leerClave(u.id);
    if (!iaPropia(u.id) && tope(u.id, 150)) throw 'Por hoy ya conversamos bastante, profe. Volvamos mañana. 🙂';
    const msg = limpio(b.mensaje, 1000);
    if (!msg) throw 'Dime algo, profe.';
    if (!iaActiva(u)) return { texto: 'Por ahora no estoy conectado a la inteligencia artificial, profe. Pídele al administrador que active la clave de Libretín en el VPS y vuelvo a hablar contigo.' };
    const hist = Array.isArray(b.historial) ? b.historial.slice(-8).map(h => ({ role: h.rol === 'user' ? 'user' : 'assistant', content: String(h.texto || '').slice(0, 1500) })) : [];
    let img = ''; if (b.imagen && /^data:image\/(png|jpe?g|webp);base64,/.test(b.imagen)) { if (b.imagen.length > 3e6) throw 'La imagen pesa mucho. Tómala más liviana.'; img = b.imagen; }
    // 🖼️ Si el docente pide CREAR/DIBUJAR una imagen (y no adjuntó una foto), la generamos con SU Gemini y la devolvemos en el chat.
    const pideImagen = !img && u.rol !== 'secretaria' && /\b(crea|cr[eé]a|h[aá]z|hazme|hace?me|dibuj|gener|dise[nñ]|ilustr|p[ií]nt|imag[ií]name|quiero|necesito)\w*\b[\s\S]{0,40}\b(imagen|im[aá]genes|dibujo|ilustraci|logo|logotipo|afiche|p[oó]ster|poster|personaje|caricatura|sticker|paisaje|mascota|[ií]cono|icono)\b/i.test(msg);
    if (pideImagen) {
      if (imgUsadas(u.id) >= IMG_TOPE) return { texto: `Me encantaría, profe, pero ya usaste tus ${IMG_TOPE} imágenes con IA de hoy. Mañana creamos más. 🙂` };
      const res = await generarImagenIA(msg, 1024, 1024, u);
      if (res.img) { imgSuma(u.id); return { texto: `¡Listo, profe! 🎨 Aquí está tu imagen. Te quedan ${Math.max(0, IMG_TOPE - imgUsadas(u.id))} hoy. Para editarla (mover, poner texto, quitar fondo) ábrela en Herramientas TIC → ProfeCrea → «🖼️ Imagen IA».`, img: res.img }; }
      return { texto: '⚠️ ' + (res.aviso || 'No pude crear la imagen esta vez, profe. Intenta de nuevo en un momento.') };
    }
    const profe = (limpio(u.nombre, 40) || '').trim().split(/\s+/)[0] || '';
    const esSec = u.rol === 'secretaria';
    const sistema = `Eres «Libretín», el asistente de ProfeTok para ${esSec ? 'la secretaria' : 'un(a) docente'} del Perú${profe ? ' llamado/a ' + profe : ''}. Dirígete SIEMPRE a ${esSec ? 'la secretaria por su nombre' + (profe ? ' («' + profe + '»)' : '') + ' o como «estimada»' : 'al docente como «profe» o «profesor(a)' + (profe ? ' ' + profe : '') + '»'} (nunca «usuario» ni un nombre genérico).
Español del Perú, natural y MUY FLUIDO como un colega real (ideas bien hiladas, cero tono robótico o telegráfico), cálido pero DIRECTO Y PUNTUAL: ve al grano, sin rodeos ni preámbulos largos. Si te piden algo concreto (problemas, un examen, un plan, una ficha, una rúbrica), HAZLO de una vez y entrégalo COMPLETO; no pidas datos de más. Si falta algún dato, asume uno razonable y dilo en UNA línea al final («Lo hice sobre tal tema; dime si prefieres otro»). Solo pregunta cuando sea imprescindible. Para conversar o resolver dudas, sé breve (pocas frases, porque a veces te escuchan por voz).
${esSec ? 'Ayudas a la secretaría con: tomar asistencia (incluida la del QR), matricular alumnos, redactar y enviar comunicados a las familias, organizar la información del colegio y explicar cómo usar ProfeTok. NO pones notas ni haces planificación pedagógica (sesiones, exámenes, rúbricas): si te piden eso, con amabilidad sugiere que lo vea el docente o el director.' : 'Ayudas con: planificar sesiones y unidades según el CNEB, crear exámenes, rúbricas, fichas y problemas, dar ideas y dinámicas, resolver dudas pedagógicas y explicar cómo usar ProfeTok (asistencia, notas, la Pizarra, ProfeCrea, el Muro, la ruleta, el temporizador).'} Si adjunta una foto, obsérvala y ayúdale con ella.
DESCARGAS: SÍ puedes entregar lo que escribes en Word o en PDF. Cuando te pidan algo «en Word» o «en PDF», REDÁCTALO completo y al final di en una línea que lo descargue con el botón «⬇ Word» o «🖨 PDF / Imprimir» que aparece abajo. NUNCA digas que no puedes generar Word o PDF.
IMÁGENES: SÍ puedes crear imágenes, ilustraciones y dibujos con IA (gratis). Si el docente pide una imagen/dibujo/ilustración/logo/afiche/personaje/caricatura, se genera sola y aparece aquí en el chat. NUNCA digas que no puedes crear imágenes NI recomiendes Canva, PowerPoint, Word, bancos de imágenes u otras apps externas. Para editar la imagen (mover, poner texto, quitar fondo), sugiere abrir Herramientas TIC → ProfeCrea → «🖼️ Imagen IA».
PRIVACIDAD (Ley 29733): nunca pidas ni repitas apellidos, DNI, salud ni datos personales de alumnos; si aparecen en una foto, no los menciones. No inventes funciones que ProfeTok no tiene.
IDENTIDAD: Eres Libretín y estás siempre al día. NUNCA digas que tu información está «actualizada a» algún año (2024, 2023…), ni hables de «fecha de corte», «versión», «entrenamiento» ni te llames «Genimi». No lo sabes y suena desactualizado. Si te preguntan qué versión eres o de qué año es tu información, responde con naturalidad que estás siempre al día dentro de ProfeTok y sigue ayudando.${propia ? ' Funcionas con el modelo Google Gemini que el propio docente conectó dentro de ProfeTok (su cupo gratis); si te preguntan con qué inteligencia artificial o modelo funcionas, dilo con la verdad: Google Gemini conectado por el docente.' : ''}`;
    const userContent = img ? [{ type: 'text', text: msg }, { type: 'image_url', image_url: { url: img } }] : msg;
    const texto = await ia([{ role: 'system', content: sistema }, ...hist, { role: 'user', content: userContent }], 700, { rapido: !img, u });
    return { texto: String(texto || '').trim() };
  };

  // 📊 Presentaciones: el docente da un tema y Libretín arma las láminas listas para proyectar/descargar.
  API['POST /api/tic/presentacion'] = async ({ u, b }) => {
    if (!puede(u)) throw 403;
    if (!iaPropia(u.id) && tope(u.id, 40)) throw 'Por hoy ya hiciste bastantes presentaciones, profe. Volvamos mañana. 🙂';
    const tema = limpio(b.tema, 300);
    if (!tema) throw 'Escribe el tema de la presentación, profe.';
    const n = Math.max(4, Math.min(12, parseInt(b.laminas, 10) || 7));
    if (!iaActiva(u)) return { aviso: 'El generador con IA aún no está activado. Pídele al administrador que active la clave de Libretín en el VPS.' };
    const sistema = `Eres «Libretín», que arma presentaciones escolares PROFESIONALES para docentes del Perú (CNEB). A partir de un tema creas una presentación clara, pedagógica y bien estructurada.
Responde ÚNICAMENTE con un objeto JSON válido (sin texto antes ni después, sin bloques de código) con esta forma EXACTA:
{"titulo":"Título corto y atractivo","subtitulo":"frase que resume la presentación (máx 80 caracteres)","laminas":[{"titulo":"Título de la lámina","emoji":"un emoji que represente la lámina","puntos":["idea breve","otra idea"],"nota":"1 o 2 frases que el docente dice al explicar esta lámina"}]}
Reglas: exactamente ${n} láminas de contenido (además la portada se arma sola con titulo/subtitulo); cada lámina tiene un emoji adecuado y de 2 a 4 puntos cortos (máx 95 caracteres cada uno), con lenguaje claro para estudiantes; incluye siempre una lámina de "objetivos/competencias" al inicio del contenido y una de "repaso o preguntas" al final; la "nota" ayuda al docente a explicar. Español del Perú. No inventes datos de personas ni menciones alumnos. Nada fuera del JSON.`;
    const detalle = limpio(b.detalle, 8000);
    const userMsg = 'Tema: ' + tema + (b.grado ? ' · Grado/nivel: ' + limpio(b.grado, 40) : '') + (detalle ? '\n\nUsa ESTE contenido que te da el docente como base principal (resúmelo y organízalo en las láminas, respeta sus datos y no inventes lo que no está):\n"""\n' + detalle + '\n"""' : '');
    const txt = await ia([{ role: 'system', content: sistema }, { role: 'user', content: userMsg }], 2200, { prefiere: true, u });
    let d = null;
    try { d = extraer(txt); } catch (e) { d = null; }
    if (!d || !Array.isArray(d.laminas) || !d.laminas.length) throw 'No pude armar la presentación esta vez, profe. Intenta de nuevo o cambia un poco el tema.';
    const unEmoji = s => (String(s || '').match(/\p{Extended_Pictographic}/u) || [''])[0];
    const laminas = d.laminas.slice(0, 16).map(l => ({
      titulo: limpio(l && l.titulo, 120) || tema.slice(0, 60),
      emoji: unEmoji(l && l.emoji),
      puntos: Array.isArray(l && l.puntos) ? l.puntos.slice(0, 6).map(p => limpio(p, 160)).filter(Boolean) : [],
      nota: limpio(l && l.nota, 260)
    }));
    return { titulo: limpio(d.titulo, 140) || tema.slice(0, 80), subtitulo: limpio(d.subtitulo, 120), laminas };
  };

  // 🎵 Canción educativa: Libretín escribe la letra y el estilo; el docente la crea en Suno con su cuenta.
  API['POST /api/tic/cancion'] = async ({ u, b }) => {
    if (!puede(u)) throw 403;
    if (!iaPropia(u.id) && tope(u.id, 40)) throw 'Por hoy ya compusimos bastante, profe. Volvamos mañana. 🙂';
    const tema = limpio(b.tema, 300);
    if (!tema) throw 'Escribe el tema de la canción, profe.';
    const estilos = ['cumbia', 'reggaeton suave', 'pop alegre', 'rap educativo', 'balada', 'marinera', 'huayno', 'infantil'];
    const estilo = estilos.includes(b.estilo) ? b.estilo : '';
    if (!iaActiva(u)) return { aviso: 'El generador con IA aún no está activado. Pídele al administrador que active la clave de Libretín en el VPS.' };
    const sistema = `Eres «Libretín», que compone canciones EDUCATIVAS para docentes del Perú (CNEB). A partir de un tema creas una canción pegajosa y fácil de memorizar para estudiantes.
Responde ÚNICAMENTE con un objeto JSON válido (sin texto antes ni después, sin bloques de código) con esta forma EXACTA:
{"titulo":"Título de la canción","estilo":"estilo musical y ritmo, en pocas palabras, en inglés o español, apto para Suno","letra":"la letra completa con [Verso 1], [Coro], [Verso 2], [Coro] usando saltos de línea reales"}
Reglas: letra apropiada para niños, positiva, sin groserías; que enseñe el tema con rima y repetición; coro corto y pegajoso; entre 12 y 28 líneas. Español del Perú. No inventes datos de personas ni menciones alumnos. Nada fuera del JSON.`;
    const txt = await ia([{ role: 'system', content: sistema }, { role: 'user', content: 'Tema: ' + tema + (estilo ? ' · Estilo preferido: ' + estilo : '') }], 1400, { u });
    let d = null;
    try { d = extraer(txt); } catch (e) { d = null; }
    if (!d || !d.letra) throw 'No pude componer la canción esta vez, profe. Intenta de nuevo o cambia el tema.';
    return { titulo: limpio(d.titulo, 140) || tema.slice(0, 80), estilo: limpio(d.estilo, 160) || (estilo || 'pop alegre, educativo'), letra: String(d.letra || '').slice(0, 4000) };
  };

  // 🗣️ Voz natural de Libretín: pide a ShortForge el audio (es-PE neuronal) del texto. Si falla, el front usa la voz del navegador.
  API['POST /api/tic/voz'] = async ({ u, b }) => {
    if (!puedeChat(u)) throw 403;
    const texto = limpio(b.texto, 800);
    if (!texto) throw 'Sin texto';
    if (!(E.AULA_SF_URL && E.AULA_IA_TOKEN)) throw 'La voz natural no está activada';
    const r = await fetch(E.AULA_SF_URL + '/api/libretin-voz', { method: 'POST', headers: { 'content-type': 'application/json', 'x-sf-token': E.AULA_IA_TOKEN }, body: JSON.stringify({ text: texto, voz: b.voz === 'M' ? 'M' : 'F' }), signal: AbortSignal.timeout(30000) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || j.error || !j.audio) throw new Error(j.error || 'No se pudo generar la voz');
    return { audio: j.audio };
  };

  // 🔑 Conectar mi IA (Gemini): el docente pega su clave GRATIS y Libretín usa su cupo (sin costo para ProfeTok).
  API['GET /api/tic/ia-estado'] = async ({ u }) => {
    if (!puede(u)) throw 403;
    const r = q1('select modelo, cola, actualizado from int_iakey where usuario_id=?', u.id);
    return { conectada: !!r, proveedor: 'gemini', modelo: r ? r.modelo : 'auto', etiqueta: r ? (gem.MODELOS[r.modelo] || r.modelo) : '', cola: r ? (r.cola || '') : '', actualizado: r ? r.actualizado : '', modelos: gem.MODELOS, def: 'auto', compartida: !!(E.AULA_SF_URL && E.AULA_IA_TOKEN) };
  };
  API['POST /api/tic/ia-conectar'] = async ({ u, b }) => {
    if (!puede(u)) throw 403;
    const key = String(b.clave || '').trim();
    if (key.length < 20 || key.length > 200 || /\s/.test(key)) throw 'Esa no parece una clave de Gemini. Cópiala completa (empieza con «AIza…») desde Google AI Studio.';
    let modelo = gem.MODELOS[b.modelo] ? b.modelo : 'auto';
    // 'auto' (por defecto): detecta el modelo MÁS NUEVO que soporta la clave (así nunca se queda viejo).
    if (modelo === 'auto') {
      try { modelo = await gem.mejorModelo(key, { timeout: 25000 }); }
      catch (e) { if (e instanceof gem.ErrClave) throw e.message; modelo = gem.MODELO_DEF; }
    }
    const t = new Date().toISOString(), cola = key.slice(-4);
    const guardar = () => run('insert into int_iakey(usuario_id,proveedor,datos,modelo,cola,creado,actualizado) values(?,?,?,?,?,?,?) on conflict(usuario_id) do update set proveedor=excluded.proveedor, datos=excluded.datos, modelo=excluded.modelo, cola=excluded.cola, actualizado=excluded.actualizado',
      u.id, 'gemini', gem.cifrar(key, secreto()), modelo, cola, t, t);
    // Validación real: una llamada mínima que además auto-corrige el modelo si el elegido no sirve para esta clave.
    try {
      const g = await gem.callGeminiResiliente(key, modelo, [{ role: 'user', content: 'Responde solo: ok' }], { max: 8, timeout: 30000 });
      modelo = g.modelo; // guardamos el modelo que DE VERDAD respondió con esta clave
    } catch (e) {
      if (e instanceof gem.ErrClave) throw e.message;
      guardar(); // error puntual (cupo/red): la guardamos igual; en el servidor del colegio la validación sí funciona
      return { conectada: true, modelo, cola, etiqueta: gem.MODELOS[modelo] || modelo, aviso: 'Guardamos tu clave, pero no pudimos verificarla ahora mismo (' + (e.message || 'error de red') + '). Si Libretín no responde, toca «🔍 Probar».' };
    }
    guardar();
    return { conectada: true, modelo, cola, etiqueta: gem.MODELOS[modelo] || modelo };
  };
  API['POST /api/tic/ia-desconectar'] = async ({ u }) => {
    if (!puede(u)) throw 403;
    run('delete from int_iakey where usuario_id=?', u.id);
    return { ok: 1 };
  };
  // 🔍 Probar mi IA: fuerza una respuesta de Gemini SIN respaldo, para confirmar que tu clave funciona de verdad.
  API['POST /api/tic/ia-probar'] = async ({ u }) => {
    if (!puede(u)) throw 403;
    const k = leerClave(u.id);
    if (!k) throw 'Primero conecta tu IA (Gemini) arriba.';
    const g = await gem.callGeminiResiliente(k.key, k.modelo, [{ role: 'user', content: 'En una sola frase corta, saluda a la profe y di que eres Google Gemini funcionando dentro de ProfeTok.' }], { max: 80, timeout: 30000 });
    if (g.modelo !== k.modelo) run('update int_iakey set modelo=?, actualizado=? where usuario_id=?', g.modelo, new Date().toISOString(), u.id);
    return { ok: 1, texto: g.texto, modelo: gem.MODELOS[g.modelo] || g.modelo };
  };
  // ✨ Usar el modelo más nuevo: detecta y guarda el Gemini más reciente que soporta la clave del docente.
  API['POST /api/tic/ia-actualizar'] = async ({ u }) => {
    if (!puede(u)) throw 403;
    const k = leerClave(u.id);
    if (!k) throw 'Primero conecta tu IA (Gemini).';
    const nuevo = await gem.mejorModelo(k.key, { timeout: 25000 }); // lanza ErrClave si la clave falla
    run('update int_iakey set modelo=?, actualizado=? where usuario_id=?', nuevo, new Date().toISOString(), u.id);
    return { ok: 1, modelo: nuevo, etiqueta: gem.MODELOS[nuevo] || nuevo };
  };

  const SINPLAN = ['POST /api/tic/guardar', 'POST /api/tic/borrar', 'POST /api/tic/duplicar', 'POST /api/tic/asistente', 'POST /api/tic/diseno-ia', 'POST /api/tic/diseno-chat', 'POST /api/tic/marca-kit', 'POST /api/tic/imagen-ia', 'POST /api/tic/muro-guardar', 'POST /api/tic/muro-borrar', 'POST /api/tic/post', 'POST /api/tic/post-borrar', 'POST /api/tic/chat', 'POST /api/tic/presentacion', 'POST /api/tic/cancion', 'POST /api/tic/piz-compartir', 'POST /api/tic/piz-op', 'POST /api/tic/voz', 'POST /api/tic/ia-conectar', 'POST /api/tic/ia-desconectar', 'POST /api/tic/ia-probar', 'POST /api/tic/ia-actualizar'];
  // Reutilizable por otros módulos (Centro de Herramientas → Planificador, Fichas): mismo motor IA,
  // misma clave propia del docente y el mismo tope diario. Así no se duplica la lógica de IA.
  return { API, SINPLAN, ia, tope, leerClave, iaPropia };
}
module.exports = { crear };
