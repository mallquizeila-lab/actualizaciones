# Plano 03 — Notas de voz a apoderados (+ transcripción y traducción)

> Documento de diseño (no es código aún). Objetivo: que el docente grabe y envíe **notas de voz cortas** a la familia, con **transcripción** de texto vinculada al alumno y **traducción** opcional (ej. a lengua originaria o a un idioma del apoderado). Stack REAL: PWA + Node `node:sqlite`. Meta de costo: **S/ 0** usando lo del propio dispositivo; se marca claramente qué parte podría costar.

## 0. Lo barato primero (regla del proyecto)
Hay dos formas de transcribir/traducir: en el **dispositivo del docente** (gratis, navegador) o en un **servicio en la nube** (preciso pero cuesta). Este plano usa el dispositivo por defecto y deja la nube como opción que el dueño activa a conciencia.

## 1. Grabar y enviar la nota de voz (núcleo, gratis)
- **Grabar**: `MediaRecorder` del navegador → audio `audio/webm; codecs=opus` (pesa poco). Límite 60–90 s.
- **Guardar**: igual que las fotos de exámenes (`guardarImagen`-style para binarios) en `ARCH`, privado. Nueva tabla `notas_voz` (§4).
- **Enviar a la familia**: aviso push + (si hay correo) enlace privado para escuchar, igual que los exámenes publicados. El audio se sirve con token (`?t=TOK`) como las demás descargas privadas.
- **Escuchar**: el apoderado abre su panel y reproduce el audio + lee la transcripción.

Esto ya es 100% gratis y útil por sí solo. Transcripción y traducción son **capas encima**.

## 2. Transcripción
### Opción A — en el dispositivo (gratis, recomendada por defecto)
`SpeechRecognition` / `webkitSpeechRecognition` (Web Speech API) transcribe mientras el docente habla, en `es-PE`. El texto sale listo antes de enviar; el docente lo corrige si hace falta.
- **Pro**: gratis, nada sale del dispositivo hasta que el docente envía.
- **Contra**: disponible en Chrome/Edge/Android; en iOS Safari es limitado. Si no hay soporte, se envía la voz **sin** transcripción (degrada, no rompe).

### Opción B — en la nube (opcional, cuesta)
Whisper (API) o similar. Solo si el dueño lo activa y acepta el costo. **Flag de costo** 💰. No se envían apellidos ni más contexto del necesario.

**Decisión recomendada**: lanzar con Opción A. Nada de nube hasta que el socio lo pida.

## 3. Traducción
### Opción A — en el dispositivo (gratis, si el navegador lo trae)
La **Translator API** del navegador (Chrome reciente) traduce local, sin red. Donde no exista, se oculta el botón.
### Opción B — nube (opcional, cuesta) 💰
Un servicio de traducción. Útil para **lenguas originarias** (quechua, aimara) que el dispositivo no cubre — pero la cobertura real de esas lenguas en servicios gratuitos es pobre. **Marcar expectativa**: la traducción a lengua originaria hoy es limitada y puede salir imperfecta; se ofrece como ayuda, no como traducción oficial.

**Decisión recomendada**: traducción solo si el navegador la trae (gratis). La nube queda documentada pero apagada.

## 4. Tabla `notas_voz`
```
create table if not exists notas_voz (
  id integer primary key,
  alumno_id integer,
  autor_id integer,
  audio text,              -- archivo en ARCH (privado)
  duracion integer,        -- segundos
  transcripcion text,      -- texto (revisado por el docente)
  idioma text default 'es-PE',
  traduccion text,         -- opcional
  idioma_traduccion text,  -- opcional
  publicado integer default 0,
  creado text default (datetime('now'))
);
```
La transcripción **queda vinculada al expediente** del alumno (Plano 02): aparece en su línea de tiempo como entrada de comunicación.

## 5. Privacidad (Ley 29733)
- El audio y la transcripción son privados del aula; la familia de ESE alumno los ve, nadie más.
- Si se usa nube (B), el texto va **sin** apellidos ni DNI; el audio no se sube salvo que sea estrictamente la función contratada, y se avisa al colegio.
- Retención: el docente puede borrar una nota de voz; al dar de baja al alumno se borran sus audios.

## 6. Endpoints (borrador)
- `POST /api/nota-voz` → sube audio + transcripción + traducción opcional; crea fila.
- `POST /api/nota-voz/publicar` → avisa a la familia.
- `GET /api/nota-voz-audio/ID?t=TOK` → sirve el audio privado (como `examen-foto`).
- `GET /api/notas-voz-alumno?id=ID` → lista para la familia/docente.

## 7. Orden de implementación
1. Grabar + guardar + enviar + escuchar (sin transcripción). Ya es útil.
2. Transcripción en dispositivo (Web Speech) con corrección del docente.
3. Vinculación al expediente (Plano 02).
4. Traducción en dispositivo si existe.
5. (Solo si el socio lo pide y acepta costo) nube para transcripción/lenguas originarias.

## 8. Decisiones abiertas
- ¿Límite de duración? Propuesto 90 s (pesa poco, obliga a mensajes concretos).
- ¿Guardar el audio para siempre o solo la transcripción tras X días? Propuesto: conservar audio 90 días, transcripción permanente (ahorra disco del VPS).
- Confirmar con el socio que NO quiere nube al inicio (coherente con "todo gratis").
