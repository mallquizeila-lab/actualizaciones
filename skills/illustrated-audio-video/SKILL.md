---
name: illustrated-audio-video
description: >
  Convierte una narración/voz en off en un video animado ilustrado (2D con
  profundidad 2.5D). Analiza el audio, arma un plan de escenas con tiempos,
  crea personajes y escenarios por capas, anima cámara y objetos, quema
  subtítulos sincronizados, renderiza, mezcla el sonido y verifica la calidad.
  Úsalo para explicadores, historias educativas, relatos históricos o de
  ciencia, y videos narrados cortos (TikTok/Shorts/Reels) o de lección.
  Para ProfeTok y ShortForge. Mejorado para video vertical social con dos
  presets de estilo. Revisar con SkillSpector antes de instalar (ver CLAUDE.md).
---

# Video ilustrado desde una narración: voz → animación ilustrada → video final

> **Antes de instalar o ejecutar nada de un skill externo:** pásalo por
> `skillspector scan <carpeta> --no-llm` y lee sus hooks a mano (regla del
> `CLAUDE.md`). Este documento solo describe el método; no instala nada.

## 0. Encaja con lo que ya existe (no reinventes el motor)

Este proyecto **ya** renderiza video con código (Canvas/WebGL/SVG + Playwright
+ ffmpeg, sin modelo de video) mediante el plugin **Lemo-Opuscar** y la tubería
de **ShortForge**. Antes de montar un pipeline nuevo:

1. Si Lemo-Opuscar está disponible, **usa su motor de render y su `build.sh`**;
   este skill aporta el *estilo* y el *método de guion/escenas*, no un render
   paralelo.
2. Reutiliza de ShortForge lo que ya hay: `faster-whisper` (transcribir),
   separación de voz/música (UVR/demucs), y las voces locales
   (`voz_local.py` = kokoro, `voz_clonada.py` = chatterbox).
3. Trabaja local o en el VPS, **no en la nube de chat**: un render de miles de
   cuadros es pesado y caro. En la nube solo arma el plan, el estilo y un
   preview corto; el render largo va al VPS o a una PC.

## Objetivo

Convertir la narración del usuario en un video animado completo y pulido. **La
narración manda**: define duración, ritmo, orden de escenas y emoción. Nunca
reescribas, reacomodes, estires, cambies el tono ni "limpies" la voz salvo que
el usuario lo pida. El look es **2D ilustrado con profundidad 2.5D**, no 3D
fotorrealista ni "diapositivas con zoom".

## 1. Formato primero (lo más importante y lo que el skill viejo tenía al revés)

Pregunta/define el formato ANTES de diseñar. Por defecto en este proyecto:

| Destino | Aspecto | Resolución | Subtítulos | Duración típica |
|---|---|---|---|---|
| **Social (TikTok/Shorts/Reels)** ← por defecto | **9:16 vertical** | 1080×1920 | **Quemados, palabra por palabra (ON)** | 30–90 s |
| Lección / YouTube | 16:9 | 1920×1080 | Opcionales | 2–10 min |
| Cuadrado (feed) | 1:1 | 1080×1080 | ON | 30–60 s |

30 fps CFR, color Rec.709, H.264 MP4, audio AAC. Duración EXACTA de la voz
(`frames = round(seg × fps)`). **Corrección vs. el skill original:** en social
los subtítulos van **activados** por defecto (todas las referencias del usuario
los llevan); el "sin subtítulos" solo aplica a piezas cinematográficas 16:9 si
el usuario lo pide.

## 2. Dos presets de estilo (elige uno por proyecto; no los mezcles)

### Preset A — "Cinemático 2.5D" (historias, ciencia, épica, ProfeTok premium)
- **Personajes:** silueta redondeada y simple, cuerpo oscuro/túnica, ojos y
  boca pequeños muy expresivos, gestos legibles. Un protagonista reconocible.
- **Escenarios:** ricos y detallados (salón de piedra, trono, castillo,
  laboratorio, taller, túnel), con props, arquitectura y capas de paisaje.
- **Luz:** pozos de luz cálida/fría motivados, sombras suaves, bruma, un foco
  claro. Paleta por capítulo, colores ricos y apagados con acentos brillantes.
- **Profundidad:** 4+ capas (primer plano, personaje, props, arquitectura,
  fondo lejano) con parallax y deriva de cámara.
- Más lento de producir; resérvalo para piezas de mayor valor.

### Preset B — "Doodle / monigotes" (humor, cotidiano, explicador rápido)
- **Personajes:** cabeza redonda blanca, extremidades de palito, trazo de
  caricatura tipo sketch; expresiones simples y exageradas.
- **Escenarios:** planos, pocos colores pero vivos (oficina, calle, cuarto);
  profundidad ligera, no fotográfica.
- **Luz:** plana con sombras simples; contraste por color de pared/bloque.
- Rápido de producir; ideal para muchos videos cortos de ShortForge.

> Define el preset elegido en `work/STYLE_GUIDE.md` con paleta (hex nombrados),
> grosor de trazo, proporciones, reglas de cara/expresión y de capas. **Una
> sola guía para todo el video**; no dejes que cada escena derive de estilo.

## 3. Reglas de contenido (duras)

1. La voz es la línea de tiempo maestra; el video dura exactamente eso (±1
   cuadro).
2. No alteres contenido, velocidad, tono ni pausas de la voz.
3. No inventes palabras habladas ni afirmes que la narración dice algo que no
   se puede verificar.
4. Interpretación visual original; no copies otro video plano por plano.
5. Mantén continuidad de personaje, vestuario, escala y lugar entre planos.
6. Cada escena comunica la frase exacta que se narra en ese momento.
7. Nada de relleno genérico ni zoom repetitivo sin motivo.
8. **Subtítulos:** en social, quemados y legibles (ver §6). Texto dentro del
   mundo (letreros, portadas, diagramas) solo si está bien escrito.
9. **Personas reales:** no uses la cara ni el nombre de una persona real o
   identificable como personaje sin permiso; nada de mascotas o logos de marcas
   sin derechos.
10. Nada de violencia gráfica; temas sensibles, con respeto e informativos.
11. **Privacidad (Ley 29733):** si el video es de ProfeTok, no metas nombres,
    apellidos ni datos de alumnos reales; usa ejemplos inventados.
12. No des por hecho que un render/export/QA salió bien hasta verificar la
    salida del comando.

## 4. Audio: análisis y tiempos

1. `ffprobe` al audio: duración exacta, sample rate, canales, codec, picos,
   silencios de inicio/fin y pausas grandes. **Copia el original como asset de
   solo lectura; nunca lo sobrescribas.**
2. Transcribe y alinea, en este orden: (a) guion del usuario alineado con
   timestamps; (b) `faster-whisper` con timestamps por palabra; (c) un forced
   aligner (WhisperX) si está; (d) alineación por frases con los segmentos
   detectados; (e) si nada da timing fiable, pide el guion exacto.
3. Genera `work/transcript.txt`, `work/words.json`, `work/phrases.json`,
   `work/audio_report.md`. Marca palabras dudosas; no armes un chiste visual
   sobre una transcripción insegura.
4. `frame = round(seg × fps)`, una sola línea de tiempo global (no acumules
   duraciones redondeadas). El **primer cuadro** ya trae el gancho visual; el
   último golpe visual cae en o justo antes de las últimas palabras.

## 5. Guion visual (`work/PLAN.md` antes de programar)

Divide la narración en beats por cambio de sujeto/lugar/tiempo/acción/
emoción/revelación. No un plano mecánico por oración: junta frases cortas que
son una sola acción; parte oraciones largas con varias acciones.

Una fila por plano: **Plano · Tiempo (seg/cuadros) · Narración exacta · Idea
visual (1 frase) · Lugar · Elenco (pose/expresión) · Acción · Cámara (tamaño,
ángulo, movimiento) · Capas · Luz · Transición · SFX**.

Varía tamaños de plano (gran plano de establecimiento, medio de acción,
primer plano de reacción, inserto de objeto). Reserva el mejor movimiento de
cámara y la mejor revelación para el beat más importante.

## 6. Subtítulos sincronizados (social) — pieza nueva y obligatoria

Las referencias del usuario llevan subtítulos palabra por palabra. Hazlos así:
- Una o dos palabras grandes a la vez, centradas en el **tercio inferior**,
  fuente gruesa (ej. Montserrat/Plus Jakarta ExtraBold), texto blanco con borde
  o sombra fuerte para leerse sobre cualquier fondo.
- **Resaltado tipo karaoke** usando `words.json` (la palabra activa cambia de
  color/escala en su ventana de tiempo).
- Impleméntalos como una capa más del render (SVG/HTML sobre la escena) para
  que queden en el mismo cuadro, o quémalos con ffmpeg `subtitles`/`ass` si se
  generó un `.ass` desde los timestamps.
- Zona segura: deja margen inferior (barra de la UI de TikTok) ~12–15 % y no
  tapes la cara del personaje.

## 7. Build técnico

- HTML/CSS/JS para estructura y lógica; **SVG** para personajes, props,
  diagramas y escenografía; Three.js o transforms CSS 3D para profundidad y
  cámara; **Playwright + Chromium** para captura determinista de cuadros;
  **ffmpeg** para armado/codificado/QA; Python para audio, timing, contact
  sheets y QA. Usa Chromium headless con `--no-sandbox`.
- Anima como **funciones puras del número de cuadro absoluto**: `sceneAt`,
  `cameraAt`, `charactersAt`, `propsAt`, `effectsAt`. Así el render es
  reproducible y **se puede reanudar** tras una interrupción.
- Easing natural (anticipación → acción → asentar). Los personajes nunca se
  congelan en holds largos: respiración, parpadeo, micro-giros, gestos.
  Lip-sync solo si el personaje es visiblemente el narrador; con `words.json`
  si hay, si no ciclos sobrios de boca sin prometer exactitud de fonemas.
- Profundidad: capas a distinto ritmo (parallax), cámara motivada, sin pasar
  por geometría ni tapar la acción; DOF solo si ayuda.
- SVG: viewBox consistente, grupos por parte del cuerpo/cara/ropa/props,
  trazos legibles a 1080p, sin detalles que desaparezcan, revisado en el
  render real del navegador.

Estructura: `input/ assets/{characters,environments,props,textures,audio}/
work/{transcript,words,phrases,audio_report,PLAN,STYLE_GUIDE,SOUND_PLAN,qa}/
web/ frames/ renders/ audio/ out/`.

## 8. Voz y sonido

- **La narración es el audio maestro.** Copia intacta; no recortes respiros ni
  pausas; no estires, cambies tono, "limpies", comprimas ni normalices salvo
  pedido. No cambies el inicio de la voz respecto al video.
- **Qué voz usar en este proyecto:**
  - Promos de juegos (Yupitok): SIEMPRE la voz del usuario de
    `voces/promo_juegos_yupicards.mp3` (regla del `CLAUDE.md`). Nada de
    edge-tts en promos de juegos.
  - Educativo/ShortForge en español: voz local del proyecto (kokoro/chatterbox)
    o la voz propia del usuario.
  - **Nunca clones la voz de una persona identificable de un video de terceros
    sin permiso** (riesgo legal y de la regla "clonación con permiso").
- Música/SFX opcionales solo si suman y no compiten con la voz: música ~18 dB
  bajo la RMS de la narración, SFX atados a acciones visibles, sin ducking
  agresivo. Documenta en `work/SOUND_PLAN.md`. Si no hay assets/síntesis
  fiables, entrega con la voz sola; no inventes un resultado de sonido.

## 9. Preview y QA visual (antes del render largo)

Renderiza stills: gancho (primer cuadro), punto medio de cada plano, cuadros
de acción clave, transiciones y el golpe final. Arma un **contact sheet**
(`python3 sheet.py frames_preview work/qa/contact_sheet.jpg`) y revísalo al
aspecto real. **Muestra el contact sheet al usuario y espera su OK antes del
render completo.** Checklist: diseño de personaje consistente; props/
proporciones estables; composición legible a resolución final; acción
coincide con la narración; no se corta la cara; sin clipping/z-fighting;
trazos legibles; luz/paleta coherentes; texto bien escrito y no espejado;
transiciones limpias; ningún plano estático de más; primer y último momento
intencionales; **subtítulos legibles y bien sincronizados**.

## 10. Render, armado y export

- Renderiza del cuadro 0 al final en proceso de fondo; monitorea hasta
  terminar; detecta exit codes ≠ 0; si se corta, reanuda desde el último
  cuadro verificado (no saltes cuadros en silencio).
- Arma con ffmpeg (CFR) y muxea la voz original o una copia compatible. Usa
  `-shortest` solo tras verificar que cuadros y audio están alineados.

```bash
ffmpeg -framerate 30 -i frames/f%05d.png \
  -c:v libx264 -pix_fmt yuv420p -crf 18 -r 30 -vsync cfr renders/picture.mp4
```

- Export final: MP4/H.264, pix_fmt `yuv420p`, 30 fps CFR, AAC, duración de la
  narración, CRF 17–20; resolución según formato (1080×1920 social / 1920×1080
  lección). Si se usó música/SFX, mézclalas como stems sin tocar la voz.

## 11. QA final y entrega

`ffprobe` + análisis de cuadros negros/congelados y loudness: archivo existe y
no vacío; stream de video; dimensiones y fps correctos; duración = voz (±1
cuadro); audio presente y en su inicio; sin spans negros/congelados; sin
silencios ni clipping raros; último cuadro intencional; abre y reproduce. Si
algo falla, corrige la causa y repite; **nunca marques como OK un check que
falló.**

Entrega: el MP4 final; resumen de escenas y estilo; duración/resolución/fps
reales; confirmación de que la voz quedó intacta; limitaciones conocidas. No
afirmes que entregaste un archivo si no está realmente disponible. Guarda
assets reutilizables (personajes/escenarios) para los siguientes videos. Luego
ofrece un paso útil (revisar una escena, versión 16:9, otro video).

## Manejo de fallos

Sin audio → pide la voz. Audio ilegible → pide WAV/MP3. Transcripción dudosa →
pide el guion. Timing no alinea → no adivines, pide guion/regrabación.
Dependencia o GPU ausente → ruta de software si es viable, dilo con franqueza.
Render falla → logs, corrige, reanuda. Desfase audio/video → corrige cuadros o
muxeo, nunca retimes la voz. Poco tiempo/cómputo → entrega el preview y di qué
falta; no digas que el render final está listo si no lo está.

## Estándar de completado

Listo solo cuando el MP4 final está renderizado, armado con la narración,
inspeccionado técnicamente y disponible para el usuario. Un guion, storyboard,
contact sheet o preview NO es un video terminado.
