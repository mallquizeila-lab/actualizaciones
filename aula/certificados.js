// 🎓 Certificados verificables con firma digital Ed25519 (plano 05).
// Cada centro (colegio/instituto) tiene su propio par de llaves Ed25733 generado en el servidor.
// El certificado se FIRMA con la llave privada; cualquiera puede comprobarlo en una página pública
// (/verificar?c=ID) sin iniciar sesión. Así un instituto entrega constancias/diplomas que NO se pueden falsificar.
// Ley 29733: NO guarda biometría. Solo el nombre del alumno, el centro, el curso/título y las horas. Nada sale a ninguna IA.
const crypto = require('crypto');
function crear({ db, q, q1, run, limpio, veAlumno, aulaDe, esStaff, audit = () => {}, baseUrl }) {
  db.exec(`create table if not exists cert_claves (
    colegio_id integer primary key,
    priv text, pub text,
    creado text default (datetime('now'))
  );
  create table if not exists certificados (
    id text primary key,
    colegio_id integer,
    alumno_id integer,
    emisor_id integer,
    titulo text,
    horas integer,
    datos text,
    firma text,
    emitido text default (datetime('now')),
    anulado integer default 0
  );
  create index if not exists cert_al on certificados(alumno_id);
  create index if not exists cert_col on certificados(colegio_id);`);

  // 🔑 Par de llaves por centro (se crea solo la primera vez que emite un certificado)
  const llavesDe = (colegioId) => {
    let k = q1('select * from cert_claves where colegio_id=?', colegioId);
    if (!k) {
      const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
      const priv = privateKey.export({ type: 'pkcs8', format: 'pem' });
      const pub = publicKey.export({ type: 'spki', format: 'pem' });
      run('insert into cert_claves(colegio_id, priv, pub) values(?,?,?)', colegioId, priv, pub);
      k = { colegio_id: colegioId, priv, pub };
    }
    return k;
  };

  // Cadena canónica que se firma: orden fijo de campos, para que la comprobación sea idéntica siempre.
  const canon = (d) => JSON.stringify({ id: d.id, centro: d.centro, alumno: d.alumno, titulo: d.titulo, horas: d.horas, detalle: d.detalle, emitido: d.emitido });

  const puede = u => esStaff(u); // docente/director/secretaria/dueño; cada uno con acceso al alumno
  const puedeAnular = (u, c) => ['director', 'dueno'].includes(u.rol) || u.id === c.emisor_id;
  const API = {};

  // ➕ Emitir un certificado firmado para un alumno
  API['POST /api/certificado'] = async ({ u, b }) => {
    const aid = +b.alumno_id; if (!puede(u) || !veAlumno(u, aid)) throw 403;
    const al = q1('select id, nombres, apellidos, colegio_id, aula_id from alumnos where id=?', aid); if (!al) throw 404;
    const col = q1('select id, nombre, tipo from colegios where id=?', al.colegio_id); if (!col) throw 404;
    const titulo = limpio(b.titulo, 140); if (titulo.length < 3) throw 'Escribe el nombre del curso o reconocimiento (mínimo 3 letras)';
    const detalle = limpio(b.detalle, 600);
    const horas = Math.max(0, Math.min(100000, parseInt(b.horas, 10) || 0));
    const id = 'PT' + crypto.randomBytes(9).toString('base64url'); // id corto, imposible de adivinar
    const emitido = new Date().toISOString().slice(0, 10);
    const datos = {
      id, centro: col.nombre || 'Centro educativo',
      alumno: [al.nombres, al.apellidos].filter(Boolean).join(' ').trim(),
      titulo, horas, detalle, emitido
    };
    const msg = canon(datos);
    const firma = crypto.sign(null, Buffer.from(msg, 'utf8'), crypto.createPrivateKey(llavesDe(col.id).priv)).toString('base64');
    run('insert into certificados(id, colegio_id, alumno_id, emisor_id, titulo, horas, datos, firma, emitido) values(?,?,?,?,?,?,?,?,?)',
      id, col.id, aid, u.id, titulo, horas, msg, firma, emitido);
    audit(u.id, 'emitir certificado', `${id} · alumno ${aid}`);
    return { id, url: (baseUrl() || '') + '/verificar?c=' + id, datos };
  };

  // 📜 Certificados de un alumno (staff con acceso, o la familia/alumno que lo ve)
  API['GET /api/certificados'] = async ({ u, url }) => {
    const aid = +url.searchParams.get('alumno');
    if (!veAlumno(u, aid)) throw 403; // veAlumno ya distingue staff y familia
    const rows = q('select id, titulo, horas, emitido, anulado, emisor_id from certificados where alumno_id=? order by emitido desc, rowid desc', aid);
    return { gestiona: esStaff(u), director: ['director', 'dueno'].includes(u.rol), certificados: rows.map(r => ({ id: r.id, titulo: r.titulo, horas: r.horas, emitido: r.emitido, anulado: !!r.anulado, mio: r.emisor_id === u.id, url: (baseUrl() || '') + '/verificar?c=' + r.id })) };
  };

  // 🚫 Anular (revocar) un certificado — queda registrado, no se borra
  API['POST /api/certificado-anular'] = async ({ u, b }) => {
    const c = q1('select * from certificados where id=?', String(b.id || '')); if (!c) throw 404;
    if (!veAlumno(u, c.alumno_id) || !puedeAnular(u, c)) throw 403;
    run('update certificados set anulado=? where id=?', b.anular === false ? 0 : 1, c.id);
    audit(u.id, b.anular === false ? 'reactivar certificado' : 'anular certificado', c.id);
    return { ok: 1, anulado: b.anular !== false };
  };

  // 🔎 Comprobación pública (sin iniciar sesión): ¿la firma es válida?
  const verificar = (id) => {
    const c = q1('select * from certificados where id=?', String(id || '')); if (!c) return null;
    let ok = false;
    try { ok = crypto.verify(null, Buffer.from(c.datos, 'utf8'), crypto.createPublicKey(llavesDe(c.colegio_id).pub), Buffer.from(c.firma, 'base64')); } catch (e) { ok = false; }
    let d = {}; try { d = JSON.parse(c.datos); } catch (e) {}
    return { id: c.id, valido: ok && !c.anulado, firmaOk: ok, anulado: !!c.anulado, datos: d };
  };
  API['GET /api/verificar'] = async ({ url }) => {
    const r = verificar(url.searchParams.get('c')); if (!r) throw 404; return r;
  };

  // 🌐 Página pública de comprobación (la abre el QR del certificado)
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[m]));
  const paginaVerificar = (res, id, SEG) => {
    const r = verificar(id);
    const estado = !r ? { ico: '❓', t: 'No encontramos este certificado', c: '#64748b', sub: 'Revisa el código o el enlace.' }
      : r.valido ? { ico: '✅', t: 'Certificado auténtico', c: '#16a34a', sub: 'La firma digital es válida y el certificado está vigente.' }
      : r.anulado ? { ico: '🚫', t: 'Certificado anulado', c: '#dc2626', sub: 'El centro educativo anuló este certificado.' }
      : { ico: '⚠️', t: 'Certificado no válido', c: '#dc2626', sub: 'La firma no coincide: este documento pudo ser alterado.' };
    const d = r?.datos || {};
    const detalle = r && (r.valido || r.anulado) ? `
      <div class="d"><span>Otorgado a</span><b>${esc(d.alumno)}</b></div>
      <div class="d"><span>Por</span><b>${esc(d.titulo)}</b></div>
      ${d.horas ? `<div class="d"><span>Horas</span><b>${esc(d.horas)}</b></div>` : ''}
      ${d.detalle ? `<div class="d"><span>Detalle</span><b>${esc(d.detalle)}</b></div>` : ''}
      <div class="d"><span>Centro</span><b>${esc(d.centro)}</b></div>
      <div class="d"><span>Emitido</span><b>${esc(d.emitido)}</b></div>
      <div class="d"><span>Código</span><b style="font-family:monospace">${esc(d.id)}</b></div>` : '';
    const html = `<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Verificar certificado · ProfeTok</title>
<style>:root{color-scheme:light}*{box-sizing:border-box}body{font-family:system-ui,Arial,sans-serif;background:#f0f9ff;margin:0;padding:24px;display:grid;place-items:center;min-height:100vh;color:#0f172a}
.card{background:#fff;border-radius:18px;max-width:440px;width:100%;padding:26px;box-shadow:0 10px 40px #0ea5e91f}.ico{font-size:3.4rem;text-align:center}
h1{font-size:1.3rem;text-align:center;margin:.3rem 0 .1rem}.sub{text-align:center;color:#475569;margin:0 0 16px}
.d{display:flex;justify-content:space-between;gap:12px;padding:9px 0;border-top:1px solid #e2e8f0;font-size:.97rem}.d span{color:#64748b}.d b{text-align:right}
.foot{margin-top:18px;text-align:center}.foot img{width:92px}.foot a{color:#0284c7;text-decoration:none;font-weight:600}</style>
<div class="card"><div class="ico">${estado.ico}</div><h1 style="color:${estado.c}">${estado.t}</h1><p class="sub">${esc(estado.sub)}</p>
${detalle}
<div class="foot"><img src="/libretin.svg" alt=""><p style="color:#64748b;font-size:.85rem">Comprobado con firma digital Ed25519 · <a href="/">ProfeTok</a></p></div></div>`;
    res.writeHead(r ? 200 : 404, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', ...(SEG || {}) });
    res.end(html);
  };

  return { API, verificar, paginaVerificar };
}
module.exports = { crear };
