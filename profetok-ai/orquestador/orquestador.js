'use strict';
// Orquestador multimodelo — Fase A (aislado, reutiliza lib/ai.js SIN modificarlo).
// Flujo: intención -> router -> caché(dedupe) -> ask/askStream con timeout+reintentos
//        -> telemetría. Gemini queda intacto (es un proveedor más dentro de ai.js).
// NO toca producción: nadie lo importa todavía; se prueba con `node test.js`.

const { clasificar } = require('./intencion');
const { plan } = require('./router');
const { crearCache } = require('./cache');
const { crearTelemetria } = require('./telemetria');

const espera_ = ms => new Promise(r => setTimeout(r, ms));
function conTimeout(promesa, ms) {
  let to;
  const limite = new Promise((_, rej) => { to = setTimeout(() => rej(new Error('timeout')), ms); });
  return Promise.race([Promise.resolve(promesa), limite]).finally(() => clearTimeout(to));
}
function modeloDeLogs(logs) {
  for (let i = logs.length - 1; i >= 0; i--) {
    const m = /\b([a-z0-9]+)\s*[\/|]\s*([a-z0-9.\-:]+)/i.exec(logs[i]);
    if (m) return m[1] + '/' + m[2];
  }
  return null;
}

// Prompt de sistema con el CONTEXTO AUTORIZADO (sin datos personales de alumnos).
function sistema(ctx = {}) {
  const partes = [];
  partes.push('Eres Libretín, el asistente educativo de ProfeTok. Explica como un buen profesor peruano: claro, cálido y paso a paso cuando convenga.');
  partes.push('No inventes contenido curricular; si no estás seguro, dilo. Adapta el lenguaje a primaria o secundaria según el grado.');
  const ctxBits = [];
  if (ctx.institucion) ctxBits.push('Institución: ' + ctx.institucion);
  if (ctx.rol)         ctxBits.push('Rol: ' + ctx.rol);
  if (ctx.grado)       ctxBits.push('Grado: ' + ctx.grado);
  if (ctx.area)        ctxBits.push('Área: ' + ctx.area);
  if (ctx.competencia) ctxBits.push('Competencia: ' + ctx.competencia);
  if (ctx.tema)        ctxBits.push('Tema: ' + ctx.tema);
  if (ctx.nivel)       ctxBits.push('Nivel de dificultad: ' + ctx.nivel);
  if (ctxBits.length) partes.push('Contexto autorizado -> ' + ctxBits.join(' · '));
  return partes.join(' ');
}

function crearOrquestador(deps = {}) {
  const ahora = deps.ahora || Date.now;
  const espera = deps.espera || espera_;
  const overrides = deps.overrides || {};
  const cache = deps.cache || crearCache({ ahora });
  const tele = deps.telemetria || crearTelemetria({ ahora, archivo: deps.archivoTelemetria || null });

  // Proveedor LLM: inyectable (tests sin claves). Por defecto reusa lib/ai.js.
  let _ai = deps.ai || null;
  const cargarAi = () => { if (_ai) return _ai; try { _ai = require('../../lib/ai'); } catch (e) { _ai = null; } return _ai; };
  const askFn = deps.ask || ((messages, opts) => { const a = cargarAi(); if (!a) throw new Error('lib/ai.js no disponible'); return a.ask(messages, opts); });
  const askStreamFn = deps.askStream || ((messages, onDelta, opts) => { const a = cargarAi(); if (!a) throw new Error('lib/ai.js no disponible'); return a.askStream(messages, onDelta, opts); });

  function aMensajes(entrada, ctx) {
    if (Array.isArray(entrada)) return entrada;
    const sys = sistema(ctx);
    return [{ role: 'system', content: sys }, { role: 'user', content: String(entrada) }];
  }
  const textoDe = entrada => Array.isArray(entrada)
    ? entrada.filter(m => m.role === 'user').map(m => m.content).join(' ')
    : String(entrada);

  async function responder(entrada, ctx = {}, opt = {}) {
    const t0 = ahora();
    const intent = clasificar(textoDe(entrada), ctx);
    const p = plan(intent.tarea, overrides);

    // Rutas no-LLM (voz/ocr): se derivan a motores locales en Fase B.
    if (!p.llm) {
      tele.registra({ tarea: intent.tarea, rapido: !!intent.rapido, cache: false, ok: true, latenciaMs: ahora() - t0, ruta: p.motor });
      return { tarea: intent.tarea, llm: false, ruta: p.motor, nota: p.nota, intencion: intent };
    }

    const messages = aMensajes(entrada, ctx);
    const k = cache.clave(messages, intent.tarea);

    if (!opt.stream) {
      const hit = cache.get(k);
      if (hit !== undefined) {
        tele.registra({ tarea: intent.tarea, rapido: p.rapido, cache: true, ok: true, latenciaMs: ahora() - t0 });
        return { texto: hit, tarea: intent.tarea, llm: true, cache: true, intentos: 0, latenciaMs: ahora() - t0, intencion: intent, plan: p };
      }
    }

    const logs = [];
    const askOpts = { max: p.max, rapido: p.rapido, tarea: p.tarea, log: (...a) => logs.push(a.join(' ')) };
    if (p.preferir) askOpts.preferir = p.preferir;

    let intentos = 0, ultimoErr = null, modelo = null;
    const maxR = Math.max(1, p.reintentos || 1);
    while (intentos < maxR) {
      intentos++;
      try {
        let texto;
        if (opt.stream && opt.onDelta) {
          let acc = '';
          await conTimeout(askStreamFn(messages, d => { acc += d; opt.onDelta(d); }, { max: p.max }), p.timeoutMs);
          texto = acc;
        } else {
          texto = await conTimeout(askFn(messages, askOpts), p.timeoutMs);
        }
        modelo = modeloDeLogs(logs);
        if (!opt.stream) cache.set(k, texto);
        tele.registra({ tarea: intent.tarea, rapido: p.rapido, cache: false, ok: true, intentos, modelo, latenciaMs: ahora() - t0 });
        return { texto, tarea: intent.tarea, llm: true, cache: false, intentos, modelo, latenciaMs: ahora() - t0, intencion: intent, plan: p };
      } catch (e) {
        ultimoErr = e;
        if (intentos < maxR) await espera(Math.min(1500, 250 * intentos));
      }
    }
    tele.registra({ tarea: intent.tarea, rapido: p.rapido, cache: false, ok: false, intentos, error: String((ultimoErr && ultimoErr.message) || ultimoErr), latenciaMs: ahora() - t0 });
    const err = new Error('orquestador: falló tras ' + intentos + ' intento(s): ' + ((ultimoErr && ultimoErr.message) || ultimoErr));
    err.intentos = intentos; err.tarea = intent.tarea;
    throw err;
  }

  return { responder, cache, telemetria: tele, sistema, cargarAi };
}

module.exports = { crearOrquestador, sistema };
