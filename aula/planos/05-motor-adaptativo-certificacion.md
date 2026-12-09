# Plano 05 — Motor de aprendizaje adaptativo + certificación

> Documento de diseño (no es código aún). Objetivo del socio: "motor adaptativo (ML en tiempo real), identidad biométrica, firmas criptográficas, base vectorial" y "certificación automatizada". Este plano **separa lo realista y gratis de lo que no lo es** para un producto solo, en Perú, con costo S/ 0. Stack REAL: PWA + Node `node:sqlite`.

## 0. Aterrizaje honesto (léelo primero, socio)
Lo pedido mezcla cosas muy distintas en costo y riesgo:
| Pedido | ¿Realista gratis y solo? | Qué hacemos |
|---|---|---|
| Adaptar el nivel de ejercicios al alumno | ✅ Sí, con reglas | Motor adaptativo **por reglas** (§1) |
| "ML en tiempo real" con modelo entrenado | ⚠️ No hace falta al inicio | Empezar por reglas; ML real solo si crece mucho |
| Identidad **biométrica** (huella/rostro) | ❌ Caro, invasivo, Ley 29733 (dato sensible de menores) | **No** biometría. Identidad = login + enlace privado (§3) |
| Firmas **criptográficas** del certificado | ✅ Sí, gratis con `crypto` | Firmar y verificar certificados (§2) |
| Base **vectorial** (embeddings) | ⚠️ Solo si hay IA/semántica | No al inicio; SQLite basta |
| Certificación "oficial" | ❌ ProfeTok no es ente certificador oficial (MINEDU/SUNEDU) | Certificado/constancia **de la institución**, verificable (§2) |

Conclusión: **sí** a un motor adaptativo por reglas y a certificados firmados y verificables. **No** a biometría ni a vender "certificación oficial" que ProfeTok no puede emitir.

## 1. Motor adaptativo por reglas (gratis, explicable)
Para institutos (carreras) y colegios: ejercicios/actividades que **suben o bajan de dificultad** según cómo le va al alumno.
- **Banco de ítems** por curso/módulo, cada ítem con `dificultad` (1–5) y `tema`.
- **Estado del alumno** por tema: un número de "dominio" 0–100 que sube con aciertos y baja con errores (modelo tipo *Elo*/promedio móvil; pura aritmética, sin ML).
```
dominio_nuevo = dominio + k * (acierto - esperado)   // esperado = f(dominio, dificultad del ítem)
```
- **Selección del siguiente ítem**: el que esté cerca del límite del alumno (ni trivial ni imposible) en el tema más flojo.
- **Explicable**: el docente ve *por qué* se eligió cada ejercicio (a diferencia de una caja negra de ML). Importa para confianza y para la Ley 29733 (decisiones automatizadas explicables).

**Por qué reglas y no ML al inicio**: con pocos alumnos no hay datos para entrenar nada; las reglas funcionan desde el primer alumno, son gratis, corren en el VPS y se entienden. ML real se evalúa solo si hay miles de alumnos y un problema que las reglas no resuelvan.

### Tablas
```
create table if not exists items (id integer primary key, curso_id integer, tema text, dificultad integer, enunciado text, opciones text, correcta text, creado text default (datetime('now')));
create table if not exists dominio (alumno_id integer, curso_id integer, tema text, valor real default 50, actualizado text, primary key(alumno_id, curso_id, tema));
create table if not exists intentos_item (id integer primary key, alumno_id integer, item_id integer, correcto integer, ts text);
```

## 2. Certificación verificable (gratis, con `crypto`)
Para institutos: al completar un módulo/carrera, emitir una **constancia de la institución** (no un título oficial), **firmada** y **verificable públicamente**.
- **Firma**: par de claves Ed25519 por institución (`crypto.generateKeyPairSync('ed25519')`). La privada vive en el VPS; la pública se publica.
- **Certificado** = JSON con `{alumno, carrera/módulo, horas, fecha, institución, id}` + `firma`. Nada sensible de más.
- **Verificación**: página pública `/verificar?c=ID` que recalcula la firma con la clave pública → "✅ Emitido por [Instituto] el [fecha]" o "❌ No válido".
- **QR** en el PDF que apunta a esa página. Así un empleador comprueba que la constancia es real y no fue alterada.
- **PDF** se arma en el cliente (como la libreta imprimible actual), con el logo del instituto.
```
create table if not exists certificados (id text primary key, colegio_id integer, alumno_id integer, titulo text, horas integer, datos text, firma text, emitido text, anulado integer default 0);
```
- `id` = UUID; `anulado` permite revocar (la verificación muestra "anulado").

**Expectativa clara**: es una constancia **institucional verificable**, con validez legal = la que tenga la propia institución. ProfeTok da la herramienta y la prueba de integridad; no reemplaza a MINEDU/SUNEDU.

## 3. Identidad del alumno (sin biometría)
- Identidad = cuenta del alumno (login) + enlace privado de invitación (ya existe en ProfeTok).
- Para exámenes "con control de identidad": el docente marca presencia (o QR de asistencia ya existente) al momento de la evaluación. **No** huella ni rostro: es dato biométrico sensible de menores (Ley 29733), caro y con riesgo legal/reputacional alto. Si un instituto lo exige para adultos, se evalúa aparte, con consentimiento explícito y asesoría legal.

## 4. Orden de implementación
1. Banco de ítems + `dominio` + motor adaptativo por reglas (un curso piloto).
2. UI de práctica adaptativa para el alumno + vista de avance para el docente.
3. Certificados firmados + página pública de verificación + QR.
4. (Solo si crece mucho) revisar si algún ML aporta sobre las reglas.

## 5. Decisiones abiertas
- ¿El socio quiere empezar por el **motor adaptativo** o por los **certificados**? (Los certificados para institutos pueden ser el gancho comercial frente a la competencia.)
- Dónde guardar la clave privada de firma (VPS, protegida) y política si se pierde (habría que re-emitir y re-firmar).
- Confirmar que NO vamos por biometría (recomendación fuerte: no).
