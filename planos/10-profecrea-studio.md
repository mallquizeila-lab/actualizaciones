# Plano / Prompt maestro — «ProfeCrea Studio» (editor de diseño tipo Canva para docentes)

> **Cómo usar este archivo:** todo lo que está bajo «PROMPT LISTO PARA PEGAR» (al final) se puede copiar tal cual y pegar en Claude para que implemente por fases. Las secciones previas son el material de arquitectura (contexto, inventario real, modelo de datos, API, fases y criterios de aceptación) que ese prompt referencia. No reconstruir lo que ya existe: **ampliar** el editor actual.

---

## 0) Contexto del proyecto (no negociable)

- **Producto:** ProfeTok — plataforma educativa peruana para docentes/colegios/institutos. Mascota: **Libretín**. Dominio real: profetok.yupitok.com.
- **Stack:** Node.js con `node:sqlite` (`DatabaseSync`). Frontend **vanilla JS** en IIFE, sin frameworks ni librerías externas. Canvas 2D propio (sin fabric.js, sin konva: por licencia y peso).
- **Patrón de módulos (servidor):** cada archivo exporta `crear({ db, q, q1, run, limpio, ... })` y devuelve `{ API, ... }` donde las claves de `API` son `'METHOD /api/ruta'`. Se montan en `server.js` con `for (const [k,f] of Object.entries(M.API)) API[k]=f;`.
- **Handlers:** GET → `({ u, url })` con `url.searchParams.get('x')`. POST → `({ u, b })`. Errores: `throw 403` → «No tienes permiso…», `throw 404`, `throw '<texto>'` → 400 con ese texto.
- **Roles:** dueno · director · secretaria · docente · padre · alumno. La secretaría **no** gestiona contenido pedagógico.
- **Archivos reales a tocar:**
  - `aula/public/tic.js` (~1164 líneas): **el editor** (Pizarra Mágica + **ProfeCrea Studio**, modo `diseno`). Aquí vive el lienzo, herramientas, export y colaboración.
  - `aula/public/plantillas.js` (~159 líneas): generador de **plantillas** (16 diseños × 12 temas = 192) → `window.PLANTILLAS.galeria(onPick)`.
  - `aula/public/tic.css` / `estilos.css`: estilos (clases `tic-*`).
  - `aula/server.js` + un nuevo módulo servidor `aula/profecrea.js` (para guardado, colaboración y recursos) montado con el patrón `crear({...})`.
  - `aula/public/index.html`: cache-bust `app.js?v=` / `estilos.css?v=` (+ `tic.js?v=` si se versiona).
- **Reglas duras (Ley 29733 / negocio):**
  - **Nunca** enviar nombres, apellidos, DNI, fotos de alumnos ni datos sensibles a IA externa. El texto→diseño usa solo el contenido que el docente escribe.
  - Nunca pedir claves/tokens por chat (van en el panel o en el formulario seguro).
  - No poner el WhatsApp del usuario en el código.
  - Gratis y barato: nada de dependencias con costo ni APIs de pago nuevas sin avisar.
  - Probar antes de publicar; subir `VERSION` (sin salto de línea final) + nota arriba en `NOVEDADES.txt` + cache-bust `?v=`.
  - No usar modelos de video; imágenes IA ya resueltas (Gemini-first + respaldo gratis).

---

## 1) Inventario — lo que ProfeCrea YA tiene (NO reconstruir)

Verificado en `tic.js` y `plantillas.js`:

**Lienzo y herramientas (modo `diseno`):** select, lápiz, marcador, resaltador, borrador, línea, flecha, rectángulo, elipse, triángulo, **texto**, nota adhesiva, **imagen**, mano (pan). Relleno/contorno, grosor, tamaño, **opacidad (alpha)**, negrita.
**Tipografías:** 6 familias (Arial, Georgia, Trebuchet, Comic, Impact, Mono).
**Capas:** panel «Capas» (orden/opacidad).
**Marca:** marca de agua PROFETOK (posición/tamaño/opacidad) + **«Mi marca» (Brand Kit)**: colores, fuentes y logo reutilizables.
**Quitar fondo:** `abrirQuitarFondo()` ya existe.
**Export:** PNG, SVG (vectorial) y PDF, con pintado unificado (`objPaint`, `bgFill`).
**IA:** «Imagen IA» (texto→imagen), **«Diseña con IA»** (texto→diseño), **«Edita hablando»** (voz→edición), **Presentaciones** (tema→diapositivas).
**Plantillas:** 192 (16 diseños × 12 temas) + rápidas (Diploma, Normas del aula, Horario, Portada, Alumno del mes, Frase, En blanco) + tamaños (Post 1:1, Historia 9:16, Post 4:5, Presentación 16:9, A4 vertical/horizontal).
**Guardado y colaboración:** guardado por usuario (`Guardar`, lista de diseños), y colaboración en vivo embrionaria (`colabTok`, chip «En vivo»).

> Conclusión: gran parte de lo pedido **ya está**. El trabajo es cerrar **huecos** concretos y subir el pulido a nivel Canva.

---

## 2) Análisis de huecos (lo que realmente falta)

| # | Pedido del usuario | Estado | Acción |
|---|---|---|---|
| A | Guías de ajuste (snap) + alinear/distribuir | ❌ falta | Implementar smart guides + barra de alineación |
| B | Biblioteca de recursos (ilustraciones, iconos, formas, stickers) | 🟡 parcial (Clipart/Formas) | Ampliar con sets educativos SVG propios, buscador y categorías |
| C | Motor de texto: combos de fuentes, efectos, **texto curvo** | 🟡 parcial (6 fuentes) | +fuentes Google (educativas), efectos (sombra/contorno/resaltado), **texto en curva** |
| D | Quitar fondo + **filtros de imagen** | 🟡 (quitar fondo sí) | +filtros básicos (brillo/contraste/saturación/B&N/sepia/desenfoque) en Canvas |
| E | Permisos de colaboración (ver/comentar/editar) + tiempo real | 🟡 embrionario | Roles por enlace (ver/comentar/editar), presencia y comentarios |
| F | Export: **modo presentación** + Google Classroom/Drive | 🟡 (PNG/SVG/PDF sí) | +modo presentación a pantalla completa; +compartir a Classroom/Drive |
| G | Biblioteca categorizada de plantillas educativas | 🟡 (192) | +categorías (plan de lección, worksheet, flashcards, afiche, slide, certificado) |
| H | Texto→worksheet / texto→slide con IA | 🟡 (diseño/slides) | Afinar presets «hoja de trabajo» y «flashcards» |
| I | Generador de enlace de tarea para alumnos | ❌ falta | Link público read-only / «completar» del diseño |
| J | Kits de marca reutilizables del aula | 🟡 (Mi marca) | Guardar varios kits y aplicarlos por aula |

---

## 3) Arquitectura de datos (nuevo módulo `aula/profecrea.js`)

Tablas `node:sqlite` (crear con `create table if not exists`):

```sql
-- Diseños guardados (ya puede existir algo equivalente: unificar, no duplicar)
create table if not exists disenos (
  id integer primary key, usuario_id integer, colegio_id integer,
  titulo text, tipo text,            -- afiche|diploma|worksheet|flashcards|slide|portada|libre
  data text,                         -- JSON del lienzo {w,h,bg,objs:[...],marca,...}
  thumb text,                        -- dataURL pequeño para la galería (<= 40 KB)
  actualizado text default (datetime('now')), creado text default (datetime('now'))
);
create index if not exists dis_user on disenos(usuario_id);

-- Colaboración por enlace
create table if not exists diseno_colab (
  id integer primary key, diseno_id integer,
  token text unique,                 -- va en el enlace
  permiso text,                      -- ver | comentar | editar
  creado text default (datetime('now'))
);

-- Comentarios sobre el diseño (ancla opcional x,y)
create table if not exists diseno_comentario (
  id integer primary key, diseno_id integer, autor text, texto text,
  x real, y real, resuelto integer default 0, creado text default (datetime('now'))
);

-- Kits de marca reutilizables (varios por usuario/aula)
create table if not exists brand_kit (
  id integer primary key, usuario_id integer, aula_id integer,
  nombre text, colores text,         -- JSON ["#..",..]
  fuente_titulo text, fuente_texto text, logo text, creado text default (datetime('now'))
);

-- Enlace de tarea para alumnos (entrega read-only o rellenable)
create table if not exists diseno_tarea (
  id integer primary key, diseno_id integer, aula_id integer,
  token text unique, modo text,      -- ver | completar
  titulo text, vence text, creado text default (datetime('now'))
);
```

**API (claves `'METHOD /api/...'` en `profecrea.js`):**

```
GET  /api/disenos?aula=         → lista {id,titulo,tipo,thumb,actualizado}
GET  /api/diseno?id=            → {..., data}
POST /api/diseno                → crear/actualizar {id?,titulo,tipo,data,thumb}; borrar con {borrar:id}
POST /api/diseno-colab          → {diseno_id, permiso} → {token, url}   (solo dueño del diseño)
GET  /api/diseno-colab?token=   → {diseno_id, permiso, data}            (acceso por enlace)
POST /api/diseno-comentario     → {diseno_id|token, texto, x?, y?}; {resolver:id}
GET  /api/diseno-comentarios?diseno=
POST /api/brand-kit             → guardar/borrar kit; GET /api/brand-kits?aula=
POST /api/diseno-tarea          → {diseno_id, aula_id, modo, titulo, vence} → {token,url}
GET  /api/tarea?token=          → vista pública (sin login) read-only/rellenable
```
Validaciones: `limpio()` en textos; `data` acotado (p. ej. ≤ 512 KB, ≤ 300 objetos); permisos verificados contra `aulaDe`/propiedad; el acceso por `token` nunca expone datos de alumnos.

---

## 4) Especificación por módulo (UI + técnica)

### A. Guías de ajuste (snap) y alineación — `tic.js`
- Al mover/redimensionar un objeto, calcular bordes y centros de los demás objetos y del lienzo; si |delta| ≤ 6 px, **enganchar** y dibujar una guía magenta temporal (líneas en el overlay, no en el export).
- Barra de alineación para el objeto o selección múltiple: izquierda/centro-H/derecha, arriba/centro-V/abajo, **distribuir** horizontal/vertical.
- Selección múltiple: `Shift+clic` y marco de selección; mover/alinear en grupo.
- Teclado: flechas (1 px), `Shift`+flechas (10 px), `Ctrl+D` duplicar, `Supr` borrar, `Ctrl+Z/Ctrl+Y` (ya hay `snap()` de historial — reutilizar).

### B. Biblioteca de recursos — `plantillas.js` + nuevo `recursos-svg.js`
- Sets **SVG propios** (código, sin licencia de terceros): útiles escolares, naturaleza, formas geométricas, flechas/llaves, banderas de burbuja, íconos de áreas CNEB, stickers de estímulo («¡Excelente!», estrellas, caritas).
- Panel lateral con **buscador** y categorías; insertar como objeto `{t:'svg', path/paths, fill}` pintable por `objPaint` y exportable a SVG/PDF.
- Mantener tono vibrante y limpio (paletas de `TEMAS`).

### C. Motor de texto — `tic.js`
- Añadir familias educativas vía Google Fonts (cargar solo las elegidas; respetar CSP si luego va a artefacto): p. ej. Nunito, Baloo 2, Quicksand, Patrick Hand, Fredoka.
- **Combos** (title+body) de 1 clic: «Primaria divertida», «Secundaria sobria», «Afiche impacto».
- Efectos por objeto texto: sombra, contorno, resaltado (caja), espaciado, mayúsculas.
- **Texto curvo:** nuevo `{t:'textpath', text, cx, cy, r, inicio, barrido, ...}` dibujado carácter a carácter sobre un arco (medir cada glifo y rotar el canvas). Export SVG con `<textPath>`.

### D. Filtros de imagen — `tic.js`
- Por objeto imagen, propiedad `filtro:{brillo,contraste,saturacion,bn,sepia,blur}`; aplicar con `ctx.filter` al pintar y al exportar (PNG/PDF); para SVG usar `<filter>` o rasterizar ese objeto.
- Panel con sliders + miniatura en vivo; «Restablecer».

### E. Colaboración (ver/comentar/editar) + tiempo real — `tic.js` + `profecrea.js`
- Enlace por permiso (`/api/diseno-colab`): **ver** (solo lectura), **comentar** (lectura + comentarios), **editar** (sincroniza cambios).
- Tiempo real sin WebSocket nuevo si no hay infra: **polling** cada 2–3 s de un `rev` incremental del diseño (barato, ya hay fetch). Si existe canal SSE/WS, usarlo; si no, polling con merge por último `rev`.
- Presencia: lista de quién está mirando (nombre propio, nunca datos de alumnos).
- Comentarios anclados a `x,y` con pin en el lienzo; resolver/borrar.

### F. Export avanzado — `tic.js`
- **Modo presentación:** render a pantalla completa, flechas ← →, índice de páginas (si el diseño es multipágina), tecla `Esc` para salir. Reutiliza el pintado del lienzo.
- **Google Classroom / Drive:** botón «Compartir a Classroom» (abre `https://classroom.google.com/share?url=...` con el enlace público del diseño/PDF) y «Guardar en Drive» (vía selector de Google solo si el usuario conecta su cuenta; si no hay integración, exportar PDF + enlace). **No** subir datos de alumnos.
- PDF de alta resolución para imprimir (ya existe; verificar DPI y sangrado para A4).

### G/H. Plantillas categorizadas + IA por tipo — `plantillas.js` + IA
- Taxonomía: **Plan de lección · Hoja de trabajo · Flashcards · Afiche de aula · Diapositiva · Certificado** (+ las actuales). Cada categoría con 6–12 diseños.
- Presets de IA: «texto→hoja de trabajo» (encabezado, instrucciones, N ejercicios, pie con nombre/fecha — **campos en blanco**, nunca alumnos reales) y «texto→flashcards» (grilla de tarjetas anverso/reverso).

### I. Enlace de tarea para alumnos — `profecrea.js`
- Desde un diseño: «Generar enlace para alumnos» (modo **ver** o **completar**), con título y fecha de entrega.
- Vista pública `/#/tarea/<token>` o `/tarea?token=`: muestra el diseño; en modo «completar» permite escribir respuestas y descargar PDF (no se guardan datos personales salvo que el aula lo habilite y con consentimiento).

### J. Kits de marca por aula — `profecrea.js`
- Guardar varios Brand Kits (colores, fuentes, logo) y aplicarlos con 1 clic; asignables por aula para coherencia visual del colegio.

---

## 5) Plan por fases (incremental, cada una desplegable y probada)

- **Fase 1 — Edición pro (sin servidor):** A (snap+alinear) · C (efectos de texto + combos + texto curvo) · D (filtros). Solo `tic.js`/CSS. Versión menor.
- **Fase 2 — Recursos y plantillas:** B (sets SVG + buscador) · G (categorías) · H (presets IA worksheet/flashcards).
- **Fase 3 — Guardado y kits:** módulo `profecrea.js` con `disenos` + `brand_kit` (J). Unificar con el guardado actual.
- **Fase 4 — Colaboración:** E (enlaces ver/comentar/editar + comentarios + presencia + sync por `rev`).
- **Fase 5 — Compartir/exportar:** F (modo presentación + Classroom/Drive) · I (enlace de tarea).

Cada fase: pruebas end-to-end con Playwright (`.cjs`, `require('playwright')`, inyectar token con `addInitScript` **antes** de `goto`), `node pruebas/humo.mjs`, subir `VERSION`, nota en `NOVEDADES.txt`, cache-bust `?v=`, commit y push a `main`.

---

## 6) Criterios de aceptación (por fase)

- **A:** al arrastrar un objeto cerca del centro/bordes de otro aparece guía magenta y engancha; alinear/distribuir funciona con 2+ objetos; nada de esto aparece en el PNG/SVG exportado.
- **C:** se puede elegir una fuente nueva y verla en pantalla y en el export; texto curvo legible en PNG y SVG; efectos (sombra/contorno) visibles.
- **D:** sliders cambian la imagen en vivo y el cambio sale igual en PNG y PDF.
- **E:** con enlace «ver» no se puede editar; con «comentar» se añaden y resuelven comentarios; con «editar» dos pestañas ven los cambios en ≤ 3 s; ningún endpoint expone datos de alumnos.
- **F:** modo presentación a pantalla completa con teclado; botón Classroom abre con el enlace correcto; PDF A4 imprime nítido.
- **I:** el enlace de tarea abre sin login en solo-lectura; en «completar» se puede descargar el PDF; sin fugas de datos personales.
- **General:** sin dependencias nuevas de pago; humo 16/16; funciona en móvil (barra `tic-bar` desplazable).

---

## 7) PROMPT LISTO PARA PEGAR (cópialo en Claude)

```text
Actúa como ingeniero frontend senior y arquitecto de producto. Vas a AMPLIAR —no
reconstruir— el editor de diseño «ProfeCrea Studio» de ProfeTok (plataforma educativa
peruana, mascota Libretín). Trabaja dentro del código real y respeta TODO el contexto.

CONTEXTO Y RESTRICCIONES (obligatorio):
- Stack: Node.js con node:sqlite (DatabaseSync). Frontend vanilla JS en IIFE, SIN
  frameworks ni librerías externas. Canvas 2D propio (NO fabric.js/konva: licencia y peso).
- Módulos de servidor: cada archivo exporta crear({db,q,q1,run,limpio,...}) y devuelve
  {API,...} con claves 'METHOD /api/ruta'. GET→({u,url}), POST→({u,b}). Errores con
  throw 403 / 404 / 'texto'. Montaje en server.js con Object.entries(M.API).
- Archivos: el editor está en aula/public/tic.js (modo 'diseno'); las plantillas en
  aula/public/plantillas.js (window.PLANTILLAS). Crea el módulo servidor aula/profecrea.js.
  Cache-bust en aula/public/index.html (app.js?v=, estilos.css?v=, tic.js?v=).
- Roles: dueno/director/secretaria/docente/padre/alumno (la secretaría NO gestiona
  contenido pedagógico).
- LEY 29733: NUNCA enviar nombres, apellidos, DNI, fotos ni datos sensibles de alumnos a
  ninguna IA o servicio externo. El texto→diseño usa solo lo que el docente escribe. No
  pidas claves/tokens por chat. No pongas WhatsApp en el código. Gratis/barato: cero
  dependencias de pago.
- Flujo de release: probar antes de publicar (Playwright .cjs + node pruebas/humo.mjs),
  subir VERSION (sin salto de línea final), nota arriba en NOVEDADES.txt, cache-bust ?v=,
  commit y push a main. Nada de identificadores de modelo en el código/commits.

NO RECONSTRUIR (ya existe y funciona): lienzo con select/lápiz/marcador/resaltador/
borrador/línea/flecha/rect/elipse/triángulo/texto/nota/imagen/mano; opacidad, negrita,
6 fuentes, capas; marca de agua PROFETOK y «Mi marca» (brand kit); quitar fondo; export
PNG/SVG/PDF; «Imagen IA», «Diseña con IA», «Edita hablando», «Presentaciones»; 192
plantillas (16×12) + rápidas + tamaños; guardado y colaboración en vivo embrionaria.

IMPLEMENTA POR FASES (cada una desplegable, probada y con su versión):

FASE 1 — Edición profesional (solo tic.js/CSS):
  1) Guías de ajuste (snap): al mover/redimensionar, enganchar a bordes/centros de otros
     objetos y del lienzo (umbral 6px) y dibujar guías magenta SOLO en pantalla (no en el
     export). Barra de alineación (izq/centroH/der, arriba/centroV/abajo) y distribuir.
     Selección múltiple con Shift. Atajos: flechas, Shift+flechas, Ctrl+D, Supr, Ctrl+Z/Y.
  2) Motor de texto: añadir fuentes educativas (Nunito, Baloo 2, Quicksand, Patrick Hand,
     Fredoka), combos título+cuerpo de 1 clic, efectos por objeto (sombra, contorno,
     resaltado, espaciado, mayúsculas) y TEXTO CURVO (nuevo objeto {t:'textpath'} dibujado
     sobre un arco; exportar a SVG con <textPath>).
  3) Filtros de imagen por objeto: brillo/contraste/saturación/ByN/sepia/desenfoque con
     ctx.filter, visibles en pantalla y en PNG/PDF; panel con sliders y «Restablecer».

FASE 2 — Recursos y plantillas:
  4) Biblioteca de recursos SVG PROPIOS (útiles escolares, naturaleza, formas, flechas,
     burbujas, íconos de áreas CNEB, stickers de estímulo) con buscador y categorías;
     insertables como objeto {t:'svg'} pintable y exportable.
  5) Plantillas categorizadas: Plan de lección · Hoja de trabajo · Flashcards · Afiche de
     aula · Diapositiva · Certificado (6–12 por categoría), tipografía limpia y paletas
     vibrantes.
  6) Presets de IA: «texto→hoja de trabajo» (encabezado, instrucciones, N ejercicios, pie
     con campos EN BLANCO para nombre/fecha) y «texto→flashcards» (grilla anverso/reverso).

FASE 3 — Guardado y kits (crea aula/profecrea.js, node:sqlite):
  7) Tablas disenos y brand_kit (+ índices). API: GET/POST /api/disenos, /api/diseno,
     /api/brand-kit(s). Guardar miniatura (thumb dataURL <= 40KB). Unifica con el guardado
     actual sin duplicar. Varios brand kits por usuario/aula, aplicables con 1 clic.

FASE 4 — Colaboración (ver/comentar/editar) + tiempo real:
  8) Tablas diseno_colab y diseno_comentario. API: POST /api/diseno-colab {permiso} →
     {token,url}; GET /api/diseno-colab?token; comentarios anclados a x,y (crear/resolver).
     Permisos reales: ver (solo lectura), comentar, editar (sincroniza). Tiempo real por
     polling de un 'rev' incremental cada 2–3 s si no hay WS/SSE; presencia por nombre
     propio. Ningún endpoint expone datos de alumnos.

FASE 5 — Exportar y compartir:
  9) Modo presentación a pantalla completa (← →, Esc, índice si es multipágina).
  10) Compartir a Google Classroom (abrir classroom.google.com/share?url=<enlace público>)
      y «Guardar en Drive» solo si el usuario conecta su cuenta; si no, exportar PDF +
      enlace. PDF A4 de alta resolución para imprimir.
  11) Tabla diseno_tarea + API /api/diseno-tarea y vista pública /tarea?token= (modo ver o
      completar; en «completar» permite descargar PDF; sin guardar datos personales salvo
      que el aula lo habilite con consentimiento).

ENTREGABLES por fase: código completo editado en los archivos reales; pruebas Playwright
(.cjs, require('playwright'), chromium.launch(), inyectar token con addInitScript ANTES de
goto, waitUntil:'load'); humo 16/16; VERSION + NOVEDADES + cache-bust; y un resumen de qué
cambió y cómo se probó. Empieza por la FASE 1 y no avances a la siguiente sin que la
anterior esté probada end-to-end.
```

---

### Resumen
ProfeCrea ya es un editor potente; este plano lo lleva a nivel Canva cerrando huecos reales (snap/alineación, texto curvo y efectos, filtros, recursos SVG, plantillas categorizadas, colaboración con permisos, modo presentación, Classroom/Drive y enlaces de tarea), por fases desplegables y sin romper nada ni violar la Ley 29733.
