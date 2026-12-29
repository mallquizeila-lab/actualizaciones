# Informe de producción — VIDEO 2 «Libretín te enseña las fracciones»

**Prueba de producción real · Presupuesto S/0 · No publicado**
Formato vertical 9:16 (1080×1920) · Duración 58.1 s · H.264 + AAC · ~7 MB

---

## 1. Qué se entregó

| Entregable | Archivo |
|---|---|
| Video final | `out/Libretin_Fracciones_9x16.mp4` |
| Fuentes animación | `stage.html` (escenario determinista, 6 escenas) |
| Voz + subtítulos | `gen_voz.py`, `audio/sN.mp3`, `audio/sN.srt`, `subs.ass` |
| Música y efectos | `audio/musica.wav`, `audio/sfx/*` (generados por código) |
| Ensamblado 1-clic | `compose_final.sh` |
| Imagen oficial usada | `../libretin/libretin_oficial_transparente.png` |

Todo quedó commiteado en la rama `profetok-ai-command-center` para reutilizarlo en la serie.

## 2. Guion y pedagogía (6 escenas)

1. **Intro** — Libretín saluda y presenta el tema (globo + 🍕).
2. **El todo** — la pizza entera = *un todo*.
3. **Dos partes iguales** — corte por la mitad (cuchillo + whoosh).
4. **Un medio (1/2)** — se toma una de dos partes iguales; tarjeta 1/2.
5. **Un cuarto (1/4)** — cuatro partes iguales; tarjeta 1/4.
6. **Repaso + cierre** — las tres pizzas (todo · 1/2 · 1/4) + «¡Lo lograron, campeones!».

Matemática verificada: 1/2 = una de dos partes iguales; 1/4 = una de cuatro. Sin inventar contenido.

## 3. Control de calidad (lo que cuidaste)

- ✅ **Identidad de Libretín intacta** — se usa la PNG oficial, sin rediseñar (libreta celeste, lentes redondos, mejillas rosadas, lápiz amarillo, estrella dorada AD, etiqueta LIBRETA).
- ✅ **Movimientos naturales** — parpadeo automático, balanceo, "bob" al hablar sincronizado con la envolvente de la voz (`env.json`).
- ✅ **Voz es-PE cálida** — edge-tts `es-PE-CamilaNeural` (+2% ritmo, +6 Hz tono), gratuita.
- ✅ **Pizza correcta** — sin cortes falsos en "el todo"; cortes reales al dividir.
- ✅ **1/2 y 1/4 correctas** — resaltado de la parte tomada vs. atenuada.
- ✅ **Subtítulos sincronizados** — a partir de los tiempos reales de la voz (SRT), palabras clave resaltadas en celeste; reubicados para **no tapar a Libretín**.
- ✅ **Logo ProfeTok** (corregido: antes salía Yupitok).
- ✅ Música suave + efectos (corte, "pop" de fracción, campanita final).

### Limitaciones honestas
- **Boca:** se mantiene la cara oficial 100% intacta; el "hablar" es movimiento de cuerpo + parpadeo, **no** sincronía labial real (visemas). Es una decisión para no deformar la mascota. La sincronía labial queda para una Fase 2 (ver §5, técnica E).
- **Música:** generada por código (progresión Do–Fa–Sol–Do), **no** es de librería licenciada. Etiquetada como tal; si quieres una pista de Suno, la cambiamos en 1 línea del `compose_final.sh`.

## 4. Costos reales

| Recurso | Costo |
|---|---|
| Voz (edge-tts) | S/0 |
| Animación (Chromium + Canvas + ffmpeg) | S/0 |
| Música y efectos (código) | S/0 |
| Render (CPU de esta sesión) | S/0 |
| **Total** | **S/0** |

Tiempo de máquina: ~7 min de render de fotogramas + ~1 min de ensamblado. Reutilizable y repetible.

## 5. Evaluación comparativa: 5 técnicas de animación (lo que pediste)

Objetivo: elegir una técnica para la **fábrica audiovisual reutilizable** y la **biblioteca maestra de Libretín**.

| Técnica | Calidad | Expresividad | Continuidad | Dificultad | Recursos VPS | Costo |
|---|---|---|---|---|---|---|
| **A. Canvas 2D (la usada)** | Alta | Media | **Excelente** (misma PNG siempre) | Baja | Muy bajo | S/0 |
| **B. Rigging por piezas/capas** | Alta | **Alta** (brazos, boca, cejas) | Excelente | Media | Bajo | S/0 |
| **C. Spritesheets** | Media | Media | Alta | Media-alta (dibujar cuadros) | Bajo | S/0 |
| **D. Motion graphics (After Effects/Lottie)** | Muy alta | Alta | Alta | Alta (herramienta/curva) | Medio | S/0 (Lottie) |
| **E. Lip-sync por análisis de audio** | Alta | **Muy alta** (boca real) | Media (riesgo de deformar) | Alta | Bajo-medio | S/0 |

**Recomendación:** quedarnos en **A (ya probada)** y evolucionar a **B (rigging por piezas)** para la serie. B conserva la identidad (la libreta no cambia) pero separa **boca, ojos, cejas y brazos** en capas, lo que da expresividad y abre la puerta a **E (lip-sync)** sin rediseñar la mascota. C y D no compensan el costo de producción para nuestro caso. Nada de esto necesita instalar herramientas nuevas: todo corre con Chromium + ffmpeg que ya tenemos.

## 6. Biblioteca maestra de Libretín (reutilizable para la serie)

`stage.html` ya es la base. Se formaliza como librería de "poses/acciones" para construir a Libretín **una sola vez** y reusarlo:
`saludar · parpadear · hablar · señalar · caminar · celebrar · explicar`.
Cada microclase futura (sistema solar, sumas, sílabas…) reusa el mismo motor cambiando solo el guion y las escenas → esto **es el prototipo de "Libretín Video IA"** que planteaste (profe escribe un tema → video terminado).

## 7. Siguientes pasos sugeridos (espera tu OK)

1. Tu veredicto sobre este Video 2 (¿aprobado como piloto de la serie?).
2. Si lo apruebas → produzco el **Video 1** «Tu colegio merece avanzar».
3. Formalizar la **biblioteca maestra** (técnica B, capas) para acelerar la serie.
4. Analizar tu encargo de **arquitectura multimodelo** (Qwen/Gemma/GPT-OSS/BGE-M3/Piper/Whisper/PaddleOCR) + **Libretín Video IA** en un informe aparte.

> Nada de esto toca la plataforma educativa ProfeTok ni producción.
