# 🎭 Fake Live TikTok

Un **personaje IA interactivo para TikTok LIVE** que **reacciona a los regalos** de los espectadores
con clips/coreografías, los agradece **por nombre con voz**, y muestra en pantalla una **barra de meta**
y un **top de donadores** para animar a regalar.

> **Importante (para no ser baneado):** de cara al público preséntalo como un **personaje virtual / VTuber**,
> nunca como "una persona real en vivo". Los regalos son de gente real; el personaje es virtual y transparente.
> **No** uses bots para inflar vistas, comentarios o regalos — eso sí es baneo seguro.

---

## 🧩 Cómo funciona (en simple)
```
TikTok LIVE  →  listener.py (lee los regalos)  →  WebSocket  →  overlay.html (dibuja y reacciona)
                                                                      ↑
                                                           OBS filma esta página
                                                                      ↓
                                                            la manda a TikTok (RTMP)
```
La "magia" vive en `overlay.html`. OBS solo la filma. Así evitamos navegadores pesados.

---

## ✅ Qué necesitas (una vez)
1. **Python 3.10+** instalado.
2. **OBS Studio** (gratis) — o **TikTok Live Studio**.
3. Una **cuenta de TikTok con acceso a LIVE** (TikTok lo da normalmente con cierto número de seguidores y edad mínima).
4. Tus **clips de video** (idle + uno por regalo) en la carpeta `clips/`.

## ▶️ Probar SIN TikTok (modo demo)
Para ver el overlay funcionando antes de conectarlo a TikTok:
```bash
cd fake-live-tiktok
pip install -r requirements.txt
python listener.py --demo
```
Luego abre `overlay.html` en tu navegador (doble clic). Verás regalos inventados cada pocos segundos:
la barra de meta sube, aparece el top de donadores y el toast de "🎁 fulano → Rosa".
*(Pon tus clips en `clips/` para ver los bailes; sin clips, igual funcionan los textos.)*

## 🔴 Conectar al LIVE real
1. Edita **`config.json`**:
   - `usuario_tiktok`: tu usuario (ej. `@tu_cuenta`).
   - `regalos`: el **nombre exacto del regalo en TikTok** → su clip y su valor. (Ej.: `Rose`, `Doughnut`, `Finger Heart`…)
   - `meta`: el objetivo y el premio.
2. Arranca el escucha-regalos:
   ```bash
   python listener.py
   ```
3. Monta el overlay en **OBS**:
   - Fuente → **Navegador** (Browser Source).
   - **URL local**: la ruta a `overlay.html` (ej. `file:///C:/.../fake-live-tiktok/overlay.html`).
   - Tamaño **1080 x 1920** (vertical).
   - Marca **"Control de audio mediante OBS"** para que se oiga la voz de agradecimiento.
4. En OBS → **Ajustes → Emisión**, pon la **clave RTMP de TikTok** (te la da TikTok Live Studio o el panel de LIVE) y dale **Iniciar transmisión**.

---

## 🎬 Tus clips (carpeta `clips/`)
- `idle.mp4` — el loop del personaje "en espera" (que se repite siempre).
- un `.mp4` por cada regalo (ej. `rosa.mp4`, `dona.mp4`, `galaxia.mp4`).
- opcional `especial.mp4` — el premio al llegar a la meta.

Puedes crearlos con tu plataforma (ShortForge: IA de video o render con código) o con cualquier editor.
Idealmente verticales 1080x1920, cortos (3–8 s), que empiecen y terminen parecido al idle para que el corte no se note.

---

## ⚠️ Lo honesto (léelo)
- **Elegibilidad / RTMP**: TikTok **solo da la clave RTMP** a cuentas habilitadas para LIVE (seguidores/edad).
  Sin eso, no se puede emitir. Si tu cuenta aún no califica, primero toca hacerla crecer.
- **Headless en VPS**: emitir a TikTok 24/7 desde un servidor Linux sin pantalla es complicado (TikTok Live Studio es de escritorio).
  Lo realista para empezar es correrlo en **tu PC**.
- **Reglas de TikTok**: penalizan los lives **sin una persona responsable**. Ten supervisión y modera. No simules actividad humana.
- **Euler Stream / TikTokLive**: la librería puede fallar o limitar si TikTok cambia su API; el `listener.py` reintenta solo.

---

## 🗺️ Estado y siguiente
- **Fase 1 (esto):** escucha-regalos + overlay con clips, meta, top-3 y voz. ✔️
- **Fase 2:** mini-panel para editar el mapa regalo→clip sin tocar `config.json`; combos; más sorpresas.
- **Fase 3 (opcional):** avatar en tiempo real o IA conversando en vivo (más potente, más riesgo).
