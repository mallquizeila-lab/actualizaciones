# Plano 04 — Integración con Genially / Wordwall (recursos interactivos)

> Documento de diseño (no es código aún). Objetivo: que el docente pueda poner actividades interactivas (juegos, presentaciones) de **Genially**, **Wordwall**, **LearningApps**, **YouTube**, etc. dentro de ProfeTok para sus alumnos. Stack REAL: PWA + Node. Costo S/ 0.

## 0. La realidad de estas plataformas
- **No tienen API gratuita de autoría**: no se pueden *crear* actividades de Wordwall/Genially desde nuestro código sin pagar/sin permiso. 
- **Sí permiten incrustar (embed)**: dan un `<iframe>` público para mostrar una actividad ya creada por el docente en su propia cuenta de esas plataformas.
- Por lo tanto la integración correcta y gratis es: **el docente crea en Genially/Wordwall y pega en ProfeTok el enlace o el embed. ProfeTok lo muestra seguro a sus alumnos y lleva el control de quién lo abrió.**

## 1. Qué construimos (realista y gratis)
Un módulo **"Recursos interactivos"** por aula/curso:
- El docente pega un **enlace** (o el código de embed) de una actividad.
- ProfeTok detecta el proveedor, valida el dominio (lista blanca) y guarda una **tarjeta de recurso**.
- Alumnos y familias ven las tarjetas y abren la actividad **dentro** de ProfeTok (iframe) o en pestaña nueva.
- Opcional: marcar "visto/completado" (lo marca el alumno; no leemos su puntaje porque esas plataformas no nos lo dan gratis).

## 2. Lista blanca de proveedores (seguridad)
Solo se incrustan dominios conocidos; cualquier otro enlace se abre en pestaña nueva, nunca en iframe (evita incrustar sitios maliciosos).
```
const EMBEBIBLES = [
  { id:'genially',  host:/(^|\.)genial\.?ly$|(^|\.)genially\.com$/, patron:/view\.genially\.com/ },
  { id:'wordwall',  host:/(^|\.)wordwall\.net$/,  patron:/wordwall\.net\/(resource|embed|play)/ },
  { id:'learningapps', host:/(^|\.)learningapps\.org$/ },
  { id:'youtube',   host:/(^|\.)youtube\.com$|(^|\.)youtu\.be$/, patron:/embed/ },
  { id:'liveworksheets', host:/(^|\.)liveworksheets\.com$/ },
];
```
- De un enlace "normal" derivamos la URL de **embed** oficial de cada proveedor (ej. YouTube `watch?v=X` → `youtube.com/embed/X`; Wordwall `/resource/123/x` → `/embed/123/x`).
- Si no reconocemos el proveedor: guardamos el recurso como **enlace** (botón "Abrir en pestaña nueva"), sin iframe.

## 3. Tabla `recursos_interactivos`
```
create table if not exists recursos_interactivos (
  id integer primary key,
  aula_id integer,
  curso_id integer,
  autor_id integer,
  titulo text,
  proveedor text,          -- genially | wordwall | youtube | enlace...
  url text,                -- URL original
  embed text,              -- URL de embed derivada (o null si no embebible)
  descripcion text,
  creado text default (datetime('now'))
);
create table if not exists recurso_visto (recurso_id integer, alumno_id integer, fecha text, primary key(recurso_id, alumno_id));
```

## 4. Seguridad del iframe
- `sandbox="allow-scripts allow-same-origin allow-popups allow-forms"` (lo mínimo para que la actividad corra, sin dar acceso a nuestra sesión).
- `referrerpolicy="no-referrer"`.
- Nada de nuestra sesión/token viaja al iframe; el iframe es un sitio de tercero aislado.
- Validar SIEMPRE el host contra la lista blanca en el **servidor** antes de guardar `embed` (no confiar en el cliente).

## 5. UI
- Pestaña **"🎮 Recursos"** en el aula (docente: agregar/editar/borrar; alumno/familia: ver y abrir).
- Tarjeta con proveedor (ícono), título, descripción y botón «▶ Abrir». 
- Al abrir: modal con el iframe a pantalla casi completa, o pestaña nueva si no es embebible.
- Contador simple de "visto por N de M alumnos" (lo marca el alumno).

## 6. Endpoints (borrador)
- `POST /api/recurso` → valida proveedor/host, deriva embed, guarda.
- `GET /api/recursos?aula=ID` → lista por aula/curso.
- `POST /api/recurso-visto` → el alumno marca que lo abrió.
- `POST /api/recurso-borrar` → docente.

## 7. Orden de implementación
1. Lista blanca + derivación de embed (servidor) + tabla.
2. UI docente para pegar enlaces.
3. UI alumno/familia + iframe seguro.
4. Marca "visto".

## 8. Qué NO se puede (expectativas claras para el socio)
- ❌ Crear juegos de Wordwall/Genially desde ProfeTok (no hay API gratis).
- ❌ Leer automáticamente el puntaje que el alumno saca en esas plataformas (no lo exponen gratis).
- ✅ Mostrar, organizar por curso, controlar acceso de los alumnos y registrar "visto". Eso sí, gratis y útil.
- Alternativa 100% propia: ProfeTok ya tiene actividades propias (ver `interactivo.js`); se puede crecer ESO en vez de depender de terceros.
