'use strict';
// 🔥 Meta diaria + Racha del Aula de Refuerzo — inspirado en lo que mejor funciona en plataformas famosas
// (Duolingo, Khan Academy): un hábito diario de bajo esfuerzo.
// Hallazgo clave de Duolingo: la RACHA debe mantenerse con MUY POCO esfuerzo (1 actividad al día), separada de
// una META más ambiciosa; si la meta es la barrera, la racha se pierde y el hábito se rompe. Por eso:
//   • La racha se conserva con SOLO 1 actividad hoy (un ejercicio de práctica O un juego).
//   • La "meta del día" (3 actividades) es un objetivo adicional que motiva, no un requisito para la racha.
// NO crea sistema aparte: reutiliza intentos_item (práctica, incluido el Relámpago) y recompensas de juego.
// Privado por alumno (el servidor valida pertenencia). Costo S/ 0.

function crear({ db, q, q1, veAlumno, alumnosVisibles }) {
  const META = 3;
  const dnum = s => Math.round(new Date(s + 'T00:00:00Z').getTime() / 864e5);
  const hoyNum = () => Math.round(new Date(Date.now() - 5 * 3600e3).setUTCHours(0, 0, 0, 0) / 864e5);
  const limaDay = () => q1("select date('now','-5 hours') d").d;

  // Días (hora de Lima) con ALGUNA actividad de aprendizaje: práctica (intentos_item) o juegos (recompensas tipo juego).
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
  // Últimos 7 días con marca de actividad (para la fila de días estilo app famosa).
  const semana = dias => {
    const set = new Set(dias.map(dnum)); const h = hoyNum(); const L = ['D', 'L', 'M', 'M', 'J', 'V', 'S']; const out = [];
    for (let k = 6; k >= 0; k--) { const n = h - k; const dt = new Date(n * 864e5); out.push({ dia: L[dt.getUTCDay()], activo: set.has(n), hoy: k === 0 }); }
    return out;
  };
  // Próximo hito de racha (3, 7, 14, 30, 60, 100 días) para motivar.
  const HITOS = [3, 7, 14, 30, 60, 100, 180, 365];
  const proximoHito = r => HITOS.find(h => h > r) || null;

  const quien = (u, url) => {
    if (u.rol === 'alumno') { const s = alumnosVisibles(u); const mio = s && s.size ? [...s][0] : null; if (!mio) throw 403; return mio; }
    const aid = +((url && url.searchParams.get('alumno')) || 0);
    if (!aid || !veAlumno(u, aid)) throw 403; return aid;
  };

  const API = {};
  API['GET /api/mi-meta'] = async ({ u, url }) => {
    const aid = quien(u, url);
    const dias = diasActivos(aid);
    const h = actividadesHoy(aid);
    const r = racha(dias);
    return {
      alumno_id: aid, meta: META,
      hoy: h.total, practica: h.practica, juegos: h.juegos,
      racha: r, mejorRacha: mejorRacha(dias),
      hoyActivo: h.total >= 1, metaCumplida: h.total >= META,
      proximoHito: proximoHito(r), hitoHoy: HITOS.includes(r) && h.total >= 1,
      semana: semana(dias),
    };
  };
  return { API, _racha: racha, _mejorRacha: mejorRacha, _diasActivos: diasActivos, _semana: semana, _proximoHito: proximoHito };
}
module.exports = { crear };
