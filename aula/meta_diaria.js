'use strict';
// 🔥 Meta diaria + Racha + 🛡️ Escudo de racha — del Aula de Refuerzo.
// Inspirado en lo que mejor funciona en plataformas famosas (Duolingo, Khan Academy): un hábito diario de bajo
// esfuerzo con protección contra el desánimo de perder la racha.
//   • La RACHA se mantiene con SOLO 1 actividad al día (un ejercicio de práctica O un juego). Separada de la META.
//   • La META del día (3 actividades) es un objetivo que motiva, no un requisito para la racha.
//   • El ESCUDO DE RACHA (streak freeze de Duolingo) cubre AUTOMÁTICAMENTE hasta 2 días perdidos para que la racha
//     no se rompa. Se GANA practicando: cada 5 días de actividad = 1 escudo (nada que pagar). Se consume solo al
//     faltar, y queda registrado para no gastarse dos veces (idempotente, a prueba de recargas de la página).
// NO crea sistema aparte: reutiliza intentos_item (práctica, incl. Relámpago) y recompensas de juego.
// Privado por alumno (el servidor valida pertenencia). Costo S/ 0.

function crear({ db, q, q1, run, veAlumno, alumnosVisibles }) {
  const META = 3, POR_ESCUDO = 5, MAX_PUENTE = 2; // 1 escudo cada 5 días de actividad; cubre hasta 2 días seguidos
  try { db.exec(`create table if not exists racha_escudo (alumno_id integer, dia text, ts text default (datetime('now')), primary key (alumno_id, dia)) without rowid;`); } catch (e) {}

  const dnum = s => Math.round(new Date(s + 'T00:00:00Z').getTime() / 864e5);
  const isoNum = n => new Date(n * 864e5).toISOString().slice(0, 10);
  const hoyNum = () => Math.round(new Date(Date.now() - 5 * 3600e3).setUTCHours(0, 0, 0, 0) / 864e5);
  const limaDay = () => q1("select date('now','-5 hours') d").d;

  // Días (hora de Lima) con ALGUNA actividad REAL: práctica (intentos_item) o juegos (recompensas tipo juego).
  const diasActivos = aid => {
    let dias = [];
    try {
      const a = q("select distinct date(ts,'-5 hours') d from intentos_item where alumno_id=?", aid).map(r => r.d);
      let b = [];
      try { b = q("select distinct date(ts,'-5 hours') d from recompensas where alumno_id=? and tipo='juego'", aid).map(r => r.d); } catch (e) {}
      dias = [...new Set([...a, ...b])].filter(Boolean).sort();
    } catch (e) {}
    return dias;
  };
  const freezeDias = aid => { try { return q('select dia from racha_escudo where alumno_id=? order by dia', aid).map(r => r.dia).filter(Boolean); } catch (e) { return []; } };
  // Racha actual: días consecutivos que terminan HOY o AYER (si terminan ayer, sigue viva pero pendiente de hoy).
  const racha = dias => {
    if (!dias.length) return 0;
    const h = hoyNum(), ult = dnum(dias[dias.length - 1]);
    if (ult !== h && ult !== h - 1) return 0;
    let r = 1; for (let i = dias.length - 2; i >= 0; i--) { if (dnum(dias[i]) === dnum(dias[i + 1]) - 1) r++; else break; }
    return r;
  };
  const mejorRacha = dias => { let best = 0, run = 0, prev = null; for (const d of dias) { const n = dnum(d); run = (prev != null && n === prev + 1) ? run + 1 : 1; best = Math.max(best, run); prev = n; } return best; };
  const actividadesHoy = aid => {
    const d = limaDay(); let p = 0, j = 0;
    try { p = q1("select count(distinct item_id) n from intentos_item where alumno_id=? and date(ts,'-5 hours')=?", aid, d)?.n || 0; } catch (e) {}
    try { j = q1("select count(*) n from recompensas where alumno_id=? and tipo='juego' and date(ts,'-5 hours')=?", aid, d)?.n || 0; } catch (e) {}
    return { practica: p, juegos: j, total: p + j };
  };
  // Últimos 7 días: activo (práctica/juego), protegido (escudo) o inactivo.
  const semana = (raw, freeze) => {
    const act = new Set(raw.map(dnum)), fre = new Set(freeze.map(dnum)); const h = hoyNum(); const L = ['D', 'L', 'M', 'M', 'J', 'V', 'S']; const out = [];
    for (let k = 6; k >= 0; k--) { const n = h - k; const dt = new Date(n * 864e5); out.push({ dia: L[dt.getUTCDay()], activo: act.has(n), escudo: !act.has(n) && fre.has(n), hoy: k === 0 }); }
    return out;
  };
  const HITOS = [3, 7, 14, 30, 60, 100, 180, 365];
  const proximoHito = r => HITOS.find(h => h > r) || null;

  const quien = (u, url) => {
    if (u.rol === 'alumno') { const s = alumnosVisibles(u); const mio = s && s.size ? [...s][0] : null; if (!mio) throw 403; return mio; }
    const aid = +((url && url.searchParams.get('alumno')) || 0);
    if (!aid || !veAlumno(u, aid)) throw 403; return aid;
  };

  // Calcula el estado completo (y consume escudos si hace falta, de forma persistente e idempotente).
  const estado = aid => {
    const raw = diasActivos(aid);
    const totalDias = raw.length; // los escudos se GANAN solo con actividad real: 1 cada POR_ESCUDO días
    const ganados = Math.floor(totalDias / POR_ESCUDO);
    let freeze = freezeDias(aid);
    let escudos = Math.max(0, ganados - freeze.length); // disponibles = ganados − ya usados (registrados)
    const h = hoyNum();
    // Conjunto YA cubierto (sin costo): actividad real + días ya protegidos antes.
    const cubierto = new Set([...raw, ...freeze].map(dnum));
    const ordenados = [...cubierto].sort((a, b) => a - b);
    // 🛡️ Racha con escudo: recorre hacia atrás desde hoy/ayer; si aparece un hueco (≤ MAX_PUENTE días seguidos) y hay
    // escudos, lo cubre para no cortar la racha, y REGISTRA cada día cubierto (idempotente: no se gasta al recargar).
    const nuevos = [];
    let top = cubierto.has(h) ? h : h - 1; // la racha solo puede terminar hoy o ayer
    let day = top, r = 0;
    while (true) {
      if (cubierto.has(day)) { r++; day--; continue; }
      if (day <= h - 1 && escudos > 0) {
        const abajo = ordenados.filter(n => n < day);
        const cercano = abajo.length ? abajo[abajo.length - 1] : null; // día cubierto más cercano por debajo
        if (cercano != null) {
          const hueco = day - cercano; // días seguidos faltantes entre 'day' y el siguiente real por debajo
          if (hueco <= MAX_PUENTE && escudos >= hueco) { for (let g = day; g > cercano; g--) { nuevos.push(g); escudos--; r++; } day = cercano; continue; }
        }
      }
      break;
    }
    for (const g of nuevos) { try { run('insert or ignore into racha_escudo(alumno_id, dia) values(?,?)', aid, isoNum(g)); } catch (e) {} }
    if (nuevos.length) freeze = freezeDias(aid);
    const freNums = new Set(freeze.map(dnum));
    const todos = [...new Set([...raw, ...freeze])].sort();
    const hoyAct = actividadesHoy(aid);
    return {
      alumno_id: aid, meta: META,
      hoy: hoyAct.total, practica: hoyAct.practica, juegos: hoyAct.juegos,
      racha: r, mejorRacha: mejorRacha(todos),
      hoyActivo: hoyAct.total >= 1, metaCumplida: hoyAct.total >= META,
      escudos, escudoUsado: freNums.has(h - 1) || freNums.has(h - 2),
      faltanEscudo: POR_ESCUDO - (totalDias % POR_ESCUDO),
      proximoHito: proximoHito(r), hitoHoy: HITOS.includes(r) && hoyAct.total >= 1,
      semana: semana(raw, freeze),
    };
  };

  const API = {};
  API['GET /api/mi-meta'] = async ({ u, url }) => estado(quien(u, url));
  return { API, estado, _racha: racha, _mejorRacha: mejorRacha, _diasActivos: diasActivos, _semana: semana, _proximoHito: proximoHito };
}
module.exports = { crear };
