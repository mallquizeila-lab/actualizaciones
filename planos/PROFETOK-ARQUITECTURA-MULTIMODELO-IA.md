# ProfeTok — Arquitectura multimodelo de IA para Libretín
### Informe comparativo, arquitectura propuesta, costos y plan de pruebas

> **Estado:** informe para tu decisión. **No implementado.**
> **Reglas respetadas:** no se toca producción, no se elimina Gemini, no se instala ningún modelo sin tu OK, y no se envían datos personales de alumnos a terceros (Ley 29733). Primero el informe; esperar autorización para implementar.

---

## 1. Resumen ejecutivo (en una frase)

Tu VPS (**4 vCPU, 4 GB RAM, sin GPU, ~7 GB libres, Windows**) **no puede ejecutar modelos de lenguaje grandes en local**. La arquitectura más económica y eficiente es: **mantener Gemini**, añadir una **capa de orquestación** que enrute cada pedido al modelo adecuado usando **APIs en la nube con capa gratuita** (lo que ShortForge ya hace con `lib/ai.js`), y correr **solo modelos pequeños en local** (voz, transcripción y OCR) **si realmente caben**. Todo a **S/0**.

## 2. Realidad del VPS vs. lo que piden los modelos

| Modelo | Tipo | Memoria mínima realista | ¿Corre en tu VPS (4 GB, sin GPU)? |
|---|---|---|---|
| **GPT-OSS 20B** | LLM razonamiento | ~16 GB (cuantizado MXFP4); 32 GB sin cuantizar | ❌ No |
| **GPT-OSS 120B** | LLM razonamiento | ~65–80 GB (GPU) | ❌ No |
| **Qwen3 / "Qwen 3.5"** (8B–32B) | LLM educativo | 8B ≈ 6–8 GB; 32B ≈ 60 GB GPU | ❌ No en local (sí vía nube) |
| **Gemma 3 / "Gemma 4"** (4B–27B) | LLM explicaciones | 4B ≈ 4–6 GB (muy justo/lento); 12–27B mucho más | ⚠️ Solo 1B–4B, lento; mejor nube |
| **BGE-M3** | Embeddings (búsqueda semántica) | ~2–4 GB RAM (CPU) | ⚠️ Posible pero deja al VPS sin aire |
| **Piper TTS** | Voz | decenas de MB (CPU) | ✅ Sí |
| **Whisper** (tiny/base) | Reconocimiento de voz | tiny ≈ 1 GB, base ≈ 1–2 GB (CPU, lento) | ✅ Sí (tiny/base; `faster-whisper`) |
| **PaddleOCR** | Lectura de documentos | ~1–2 GB (CPU) | ✅ Sí (lento, por lotes) |

**Conclusión:** los que **razonan** (Qwen, Gemma grande, GPT-OSS) van por **nube**. Los **pequeños** (Piper, Whisper, PaddleOCR) pueden ir **en el VPS**, pero como solo tienes 4 GB y ~7 GB de disco, **no se pueden correr todos a la vez**: se activan **por tarea y bajo demanda**, no residentes.

## 3. Veredicto modelo por modelo

| Modelo | Para qué lo quieres | Recomendación |
|---|---|---|
| **Qwen3 (3.5)** | razonamiento/generación educativa | **Nube gratis** (OpenRouter/Cerebras/Groq suelen servir Qwen). Úsalo para tareas complejas. |
| **Gemma 3/4** | explicaciones rápidas | **Nube gratis** (Google AI Studio sirve Gemma). Local solo 1B para respuestas triviales si algún día hay más RAM. |
| **GPT-OSS** | razonamiento complejo | **Nube gratis** (Groq/OpenRouter sirven gpt-oss-20b/120b). No local. |
| **BGE-M3** | búsqueda semántica (RAG del MINEDU) | **Opción A (recomendada):** embeddings por **API gratis** (Gemini/Cloudflare/Jina free). **Opción B:** BGE-M3 local solo si liberamos RAM. |
| **Piper TTS** | voz natural | **Local en el VPS** (CPU, gratis). Para la app. (Para promos de juegos sigue mandando tu voz de Suno, según tu regla.) |
| **Whisper** | voz→texto (notas de voz a apoderados) | **Local tiny/base** o `faster-whisper`. Ya está contemplado en tu plano 03 (transcripción en dispositivo). |
| **PaddleOCR** | leer fotos de tareas/documentos | **Local por lotes**. Complementa “Corregir con Libretín” (que hoy usa OCR). |

## 4. Arquitectura propuesta (capa de orquestación)

**No hay que reescribir nada grande: ShortForge ya tiene el 70%.** Se formaliza un **Orquestador** delgado encima de lo que existe:

```
Pedido del usuario (Libretín)
      │
      ▼
[1] Clasificador de intención  →  decide la TAREA
      │   (chat simple · explicación · razonamiento · búsqueda · voz · OCR)
      ▼
[2] Router de modelos  →  elige el modelo por tarea + presupuesto
      │   (barato/rápido para lo simple; potente solo si hace falta)
      ▼
[3] lib/ai.js + OmniRoute (ya existen)
      │   proveedores nube gratis con AUTO-FALLBACK  +  Gemini (se mantiene)
      │   modelos locales (Piper/Whisper/PaddleOCR) bajo demanda
      ▼
[4] Respuesta en STREAMING + telemetría
          (latencia, tokens, proveedor, errores, reintentos, caché anti-duplicados)
```

Requisitos que pediste y **cómo se cubren**:

| Requisito | Cómo |
|---|---|
| Identificar intención | Clasificador ligero (reglas + modelo pequeño) antes de enrutar. |
| Seleccionar modelo adecuado | Tabla “tarea → modelo” configurable (ya existe `db.settings.models`). |
| No usar modelos grandes para preguntas simples | El router manda lo trivial a un modelo chico/rápido (Groq/Cerebras). |
| Cambiar proveedor sin tocar la app | `lib/ai.js` ya abstrae proveedores (formato OpenAI). |
| Mantener Gemini en la transición | Gemini queda como proveedor y como **fallback**. |
| Streaming | Soportado por el formato OpenAI de `ai.js`; se expone al front. |
| Timeouts, errores, reintentos | Auto-fallback ya existe; se añade timeout + backoff por proveedor. |
| Latencia, consumo, costos | Capa de **telemetría** que registra cada llamada. |
| Evitar respuestas duplicadas | **Caché** por hash de (contexto+prompt) con TTL. |
| Evaluar calidad | Set de pruebas es-PE con rúbrica (ver §7). |

## 5. Especialización educativa (contexto MINEDU) — con protección de datos

Libretín recibe el **contexto autorizado**: institución, rol, grado, área, competencia, tema y nivel. Para “no inventar” contenido curricular:

- **RAG sobre catálogo MINEDU validado** (CNEB: competencias, capacidades, desempeños) → se indexa una sola vez; Libretín responde **citando** ese catálogo, no de memoria.
- **Ley 29733:** al buscar/responder se usan **solo** datos curriculares y el contexto del rol. **Nunca** se envían a terceros apellidos ni datos sensibles de alumnos; si un prompt los trae, se **anonimiza** antes de salir del VPS.

## 6. Costos

| Recurso | Costo |
|---|---|
| LLMs en la nube (Gemini, Groq, OpenRouter, Cerebras, Cloudflare, Mistral…) | **S/0** (capas gratuitas con límites) |
| Piper / Whisper / PaddleOCR en el VPS | **S/0** (CPU) |
| Orquestador (Node, reusa `ai.js`/OmniRoute) | **S/0** |
| **Total** | **S/0** |

> ⚠️ Las capas gratuitas tienen **límites de uso y condiciones que cambian**. Hay que **verificarlos con tus claves** (tu acción) antes de depender de uno; por eso el router lleva **fallback** entre varios.

## 7. Plan de pruebas (calidad en español peruano) — necesita tus claves del VPS

Yo no puedo medir desde aquí la latencia real ni la calidad con tus cuentas (no debo pedir claves por el chat). Cuando regeneres las claves de Gemini y pongas las demás en tu Panel, corremos:

1. **Latencia:** 20 prompts típicos × proveedor → p50/p95 de respuesta.
2. **Calidad es-PE:** rúbrica 1–5 (claridad, exactitud curricular, tono de profesor, nada inventado) sobre: explicar una competencia, corregir una tarea, resumir para un apoderado.
3. **Costo/estabilidad:** tasa de error, reintentos, cuántas veces cae en fallback.
4. **Veredicto:** tabla final “tarea → mejor modelo gratis” con el ganador por caso.

## 8. Plan por fases (esperando tu autorización)

- **Fase A — Orquestador mínimo:** router de intención + telemetría + caché, reusando `ai.js`/OmniRoute, con Gemini intacto. (Solo en la rama de trabajo.)
- **Fase B — Voz/OCR local:** Piper + faster-whisper + PaddleOCR bajo demanda (probando que el VPS aguanta).
- **Fase C — RAG MINEDU:** indexar el CNEB (embeddings por API gratis) + respuestas citadas.
- **Fase D — Pruebas es-PE** con tus claves y veredicto por tarea.
- **Fase E — Libretín Video IA** (documento aparte: `PROFETOK-LIBRETIN-VIDEO-IA.md`).

## 9. Lo que NO se hace todavía

- No se instala ningún modelo ni librería (SkillSpector primero, y tu OK).
- No se toca producción, ni la plataforma educativa, ni se elimina Gemini.
- No se envían datos de alumnos a terceros.

---

### Fuentes (requisitos de hardware de los modelos)
- [gpt-oss-120b & gpt-oss-20b Model Card (arXiv)](https://arxiv.org/pdf/2508.10925)
- [GPT-OSS-20B: Deployment-Centric Analysis (arXiv)](https://arxiv.org/pdf/2508.16700)
- [OpenAI lightweight open models run on 16 GB devices (Tom's Hardware)](https://www.tomshardware.com/tech-industry/artificial-intelligence/openai-intros-two-lightweight-open-model-language-models-that-can-run-on-consumer-gpus-optimized-to-run-on-devices-with-just-16gb-of-memory)
- [GPT-OSS Models — requisitos (NVIDIA NeMo docs)](https://docs.nvidia.com/nemo/microservices/25.9.0/fine-tune/models/gpt-oss.html)
