# 🧠 ProfeTok AI Command Center — Auditoría (Fase 0)

> **Alcance de este documento:** SOLO auditoría y plan. No se programó, instaló ni modificó nada.
> Presupuesto obligatorio para IA y licencias: **S/ 0**. Espera tu aprobación explícita antes de tocar código.
> Fecha: 2026-12-29 · Autor: Claude (Opus 4.8), como arquitecto de software.

---

## 0. Resumen en una frase

**No hay que construir un cerebro nuevo: ShortForge ya tiene casi todas las piezas de un equipo de IA (enrutador de modelos gratis, Centro de IA con cola de tareas, un Centro de Mando con 4 agentes, buscador de clientes, investigador de tendencias, analista de calidad, respaldos y actualización).** Lo que falta es **un director que las coordine y una sola pantalla para darle órdenes en lenguaje natural**. Eso es un trabajo de *integración*, no de reinventar.

---

## 1. Diagnóstico del sistema actual

### 1.1 Qué es cada cosa (aclaración importante)
Hay **dos ProfeTok** y conviene no confundirlos:
- **ProfeTok-aula** (`aula/`): la plataforma educativa real (profetok.yupitok.com) para docentes/familias. Node + `node:sqlite`. **No se toca** en este proyecto.
- **Menú “ProfeTok” dentro de ShortForge** (`public/app.js` → `VIEWS.profetok`, `lib/libretin.js`): **hoy es solo un lanzador/config** que enciende el aula en `localhost:3400` y da el enlace de Cloudflare. **Aquí** es donde construiríamos el Command Center.

### 1.2 Cómo funciona la IA HOY en ShortForge (lo más importante)
| Pieza | Archivo | Qué hace | Reutilizable |
|---|---|---|---|
| **Motor de IA con relevo** | `lib/ai.js` (462 líneas) | Llama a **9 proveedores gratis** en formato OpenAI con **respaldo automático** (si uno se agota, salta al siguiente): Gemini, Groq, NVIDIA, OpenRouter, Cerebras, GitHub Models, Mistral, Cloudflare (+ Claude opcional de pago, apagable). Elige el mejor modelo vivo por proveedor. | ⭐ **Núcleo del nuevo sistema** |
| **OmniRoute** | `lib/omniroute.js` | Pasarela local (solo `127.0.0.1:20128`) compatible con OpenAI que releva tus claves gratis. Se instala, enciende y vigila sola. | ⭐ Capa de “multi-modelo por tarea” |
| **Centro de IA** | `lib/centroia.js` (246) | Motores modulares con **cola de tareas**, control de cupo y espera/reintento. Ya contempla **Ollama (local)**, Hugging Face y **Spaces ZeroGPU** (video/imagen gratis). | ⭐ Patrón de cola/tareas |
| **Centro de Mando** | `lib/mando.js` (461) | **Ya son “agentes”**: 📊 Data, 🛠️ Guardián, 🎬 Creativo, 🌍 Embajador, 📣 Marketing. “Hacen el trabajo gastando muy pocos créditos”. | ⭐ Patrón de agentes |
| **Cerebro** | `lib/cerebro.js` | Investiga competencia, mide resultados y **aprende** (guarda “insights” y tendencias = memoria). | ✅ Agente Investigador/Educativo |
| **Radar** | `lib/radar.js` | Tendencias desde fuentes públicas (YouTube, Google, Wikipedia). | ✅ Investigador |
| **Analista** | `lib/analista.js` | Revisa el resultado, **le pone nota, señala fallos y guarda lecciones**. | ✅ **Agente Auditor/QA** |
| **Buscador de clientes** | `buscador-clientes/` | URL → prospectos con señal pública, puntaje y reporte HTML (ya adaptado a docentes peruanos). | ✅ **Agente Comercial** (semilla) |
| **Agencia / CRM** | `lib/agencia.js` + `public/crm.js` | Página vendedora + chatbot + **CRM** de contactos. | ✅ Seguimiento comercial |
| **Producción audiovisual** | `lib/worker.js`, `render.js`, `tts.js`, `reedit.js`, `desarmar.js`… | Fábrica de videos, voces, reedición. | ✅ **Agente Marketing** (producción) |

### 1.3 Datos, respaldo y actualización
- **Datos:** `lib/store.js` → archivos **JSON** en `C:\ShortForge-datos\` (fuera del programa; no se pierden al actualizar). Simple y robusto para este tamaño.
- **Respaldo:** `lib/respaldo.js` → copia diaria de los `.json`, conserva 14 días. Ya existe.
- **Actualización:** `lib/actualizar.js` → se baja de GitHub y se reinicia solo (visto en tu captura: “Instalar solas las mejoras de madrugada”).
- **Salud:** `lib/salud.js` → disco, limpieza, claves por vencer.

### 1.4 Hardware (dato que DEFINE el plan) — ✅ datos reales del VPS
**ShortForge corre en el VPS (Windows), junto con ProfeTok (el aula), al mismo tiempo.** Specs medidas (2026-12-29):

| Recurso | VPS | Veredicto |
|---|---|---|
| CPU | Intel Xeon (Cascadelake), **4 vCPU** | ok para llamadas a la nube |
| **RAM total** | **4 GB** | 🔴 crítico (compartida con aula + ShortForge) |
| GPU | ninguna (adaptador remoto) | sin IA local |
| **Disco libre C:** | **7 GB** | 🔴 crítico |

➡️ **Conclusión dura e innegociable:** con 4 GB de RAM y 7 GB de disco, y dos apps ya corriendo, **NO cabe ningún modelo local** (ni Ollama 3B: ~2 GB RAM + disco → *swap* → riesgo de tumbar el aula), **ni n8n, ni Qdrant/Chroma**. El **único** motor viable **y** S/0 son las **APIs gratis en la nube ya cableadas** en `ai.js` (Groq/Gemini/NVIDIA/OpenRouter/Cerebras/Mistral): solo HTTPS, **0 RAM/0 disco** del VPS. El Command Center debe ser **liviano**: misma proceso de ShortForge, datos JSON (pocos KB), **agentes secuenciales (nunca en paralelo)**.

> 🔐 **Seguridad:** durante la medición se pegaron claves tipo `AIzaSy…` (Gemini) en la terminal → quedan en el historial. **Regenerarlas** y cargarlas solo por el panel de ShortForge, nunca por chat/terminal.

---

## 2. Qué podemos reutilizar (no reconstruir)
1. **`lib/ai.js`** como “cerebro” de todos los agentes (texto + visión, 9 proveedores gratis, respaldo automático).
2. **OmniRoute** para enrutar por tarea/modelo sin reescribir nada.
3. **La cola de `centroia.js`** como base del sistema de tareas (estado, cupo, reintento).
4. **El patrón de agentes de `mando.js`** (ya separa trabajo con y sin IA para gastar poco).
5. **`cerebro.js` + `radar.js`** → Investigador y parte del Educativo.
6. **`analista.js`** → Auditor/Control de calidad (ya devuelve nota y lecciones).
7. **`buscador-clientes/` + CRM** → Comercial.
8. **Fábrica de video/voz de ShortForge** → Marketing (no crear otra).
9. **Respaldo, salud y actualización** existentes → no duplicar.
10. **Memoria:** hoy ShortForge ya guarda “insights/lecciones” por canal → base de la **Biblioteca de conocimientos**.

---

## 3. Qué falta construir (lo genuinamente nuevo)
1. **Director IA** (orquestador): recibe tu orden en lenguaje natural → la parte en tareas → asigna a cada agente → recoge, compara, detecta contradicciones → informe final → te consulta cuando toca aprobar. Con **memoria de proyectos persistente**.
2. **Modelo de datos de tareas/proyectos** (JSON, estilo store): proyecto → tareas (id, agente, estado, fecha, resultado, historial, revisión, aprobación, dependencias).
3. **Fichas de agente** (rol = prompt de sistema + herramientas permitidas + modelo preferido + nivel de permiso).
4. **Pantalla única “AI Command Center”** dentro del menú ProfeTok (chat con el Director + tableros).
5. **Sistema de permisos por niveles** (1 leer/investigar · 2 crear en borrador · 3 modificar con aprobación · 4 acciones externas con tu OK explícito).
6. **Puente de producción**: que el Director pueda pedirle a ShortForge “haz el video/voz” reutilizando su fábrica.

---

## 4. Arquitectura propuesta (sencilla, Node, S/0)

```
   TÚ (dueño)
     │  "Director IA, prepara la campaña para conseguir colegios"
     ▼
┌─────────────────────────────────────────────────────────────┐
│  MENÚ "ProfeTok" en ShortForge  →  AI COMMAND CENTER (nuevo) │
│                                                             │
│   DIRECTOR IA (orquestador, lib/ai.js)                      │
│     ├─ Planifica tareas y dependencias                      │
│     ├─ Memoria de proyectos (JSON en ShortForge-datos)      │
│     └─ Reparte a los agentes y audita el resultado          │
│                                                             │
│   AGENTES (roles = prompt + herramientas + modelo)          │
│     Comercial · Marketing · Desarrollador · Auditor ·       │
│     Educativo · Investigador                                │
│         │  (cada uno pide IA a…)                            │
│         ▼                                                   │
│   CAPA DE MODELOS  →  lib/ai.js  +  OmniRoute (127.0.0.1)   │
│     Nube gratis: Groq · Gemini · NVIDIA · OpenRouter ·      │
│     Cerebras · Mistral · GitHub Models                      │
│     Local opcional: Ollama (modelos chicos, respaldo)       │
│                                                             │
│   HERRAMIENTAS REUTILIZADAS de ShortForge                   │
│     Buscador-clientes · CRM · Radar · Cerebro · Analista ·  │
│     Fábrica de video/voz · Respaldo · Salud                 │
└─────────────────────────────────────────────────────────────┘
   Datos aislados en:  C:\ShortForge-datos\profetok-ai\*.json
```

**Decisión de diseño clave:** un **orquestador propio en Node, en el mismo proceso de ShortForge**, NO un framework externo. Motivos en §5.

### Multi-modelo por tarea (tu pedido)
`ai.js` ya permite elegir modelo por proveedor (`db.settings.models`) y OmniRoute enruta. Asignamos a cada agente su **modelo preferido** (y respaldo), configurable sin reconstruir:
| Agente | Tarea | Modelo sugerido (gratis) | Vía |
|---|---|---|---|
| Desarrollador | programar | `gpt-oss-120b` (Groq) / `deepseek-v3` (NVIDIA) / Qwen-Coder (OpenRouter `:free`) | ai.js |
| Investigador/Educativo | leer/razonar | `llama-3.3-70b` (Groq, rapidísimo) | ai.js |
| Comercial/Marketing | redactar | `gemini-flash` / `qwen-2.5-72b` | ai.js |
| Auditor | revisar | modelo **distinto** al que generó (segunda opinión) | ai.js |
| Respaldo offline | cualquiera | Ollama `qwen2.5:3b`/`llama3.1:8b` (lento sin GPU) | OmniRoute/Ollama |

---

## 5. Herramientas open-source: qué SÍ y qué NO (con licencias)

### Las tres que pediste evaluar especialmente
| Herramienta | Veredicto | Por qué |
|---|---|---|
| **Ollama** (MIT) | ✅ **SÍ, opcional** | Modelos locales reales y S/0. Pero **sin GPU va lento** (CPU: ~3–8 palabras/seg con 7–8B). Úsalo como **respaldo offline/privado**, no como cerebro principal. Ya está contemplado en `centroia.js`. |
| **LangGraph** (MIT, **Python**) | ❌ **NO** | Es Python; ShortForge es **Node en un solo proceso**. Meter Python = dos runtimes, más fragilidad y mantenimiento. Su coordinación la logramos con ~1 archivo Node reusando `ai.js` + la cola de `centroia.js`. |
| **n8n** (Community = licencia **Sustainable Use**, *fair-code*, NO 100% libre) | ❌ **NO** | Necesita **su propio servidor + base de datos**, y su licencia restringe el uso comercial del propio n8n. Duplica el planificador/worker que **ya tienes** (`worker.js`, cola de `centroia.js`). Más piezas = más cosas que se rompen. |

➡️ **Combinación recomendada: solo Ollama (opcional) + orquestador Node propio.** Cumple todo tu caso sin instalar n8n/LangGraph/CrewAI.

### Otras evaluadas (del catálogo `IA_CODIGO_ABIERTO.md`)
| Herramienta | Licencia | ¿Usar? |
|---|---|---|
| **CrewAI** (Python) | MIT | ❌ mismo motivo que LangGraph (Python aparte) |
| **Flowise / Open WebUI** | Apache/MIT | ❌ son UIs separadas; ya tendremos la nuestra dentro de ShortForge |
| **Qdrant / Chroma** (memoria vectorial) | Apache | 🟡 **más adelante**: hoy la memoria JSON alcanza; si crece mucho, Chroma embebido |
| **Playwright** | Apache | ✅ **ya está** en el entorno; útil para que el Comercial lea webs públicas |
| **Whisper / faster-whisper / FFmpeg / ComfyUI** | MIT/BSD | ✅ **ya integrados** en ShortForge (voz, subtítulos, video) |
| **buscador-clientes** (first-customer-finder) | MIT | ✅ **ya adaptado** → Comercial |

**Honestidad sobre “gratis”:** los proveedores de nube (Groq, Gemini, etc.) son **gratis con registro y con límites de uso** (pueden cambiar sus términos), **no** open-source-local. Son S/0 y **no** son API de pago, así que cumplen tu regla; pero conviene tener 2–3 claves para que el relevo nunca se quede sin cupo. Lo 100% tuyo-y-offline es Ollama (lento sin GPU).

---

## 6. Modelos locales compatibles con tu PC (i9, **sin GPU**)
Con CPU-only, la regla es **modelos chicos cuantizados** (Q4). Estimación realista:
| Modelo (Ollama) | Tamaño | RAM que pide | Velocidad CPU | Para qué |
|---|---|---|---|---|
| `qwen2.5:3b` | ~2 GB | 8 GB | aceptable | redacción corta, clasificar |
| `llama3.1:8b` | ~5 GB | 16 GB | lento pero usable | razonar general |
| `qwen2.5-coder:7b` | ~5 GB | 16 GB | lento | ayudar a programar offline |
| `phi-3.5-mini` | ~2.3 GB | 8 GB | rápido | tareas simples |
> **Recomendación:** no instalar modelos de 70B en local (saturan el equipo). Para potencia, usar las **APIs gratis en la nube** (que SÍ corren 70B gratis). Ollama queda como respaldo offline. Si en el futuro consigues una **GPU ≥12–16 GB VRAM**, se abren modelos 14B–32B locales y ComfyUI para video local.

---

## 7. Coste real de cada componente
| Componente | Coste | Tipo |
|---|---|---|
| Orquestador Director + agentes (Node propio) | **S/ 0** | código nuestro |
| `ai.js` + OmniRoute (ya existen) | **S/ 0** | código nuestro |
| Claves de Groq/Gemini/NVIDIA/OpenRouter/Cerebras/Mistral | **S/ 0** | *gratis con registro + límites* |
| Ollama + modelos chicos | **S/ 0** | open-source local (usa tu CPU/RAM/disco) |
| Playwright, FFmpeg, Whisper, ComfyUI | **S/ 0** | open-source, ya instalados |
| Memoria JSON (y Chroma si crece) | **S/ 0** | local |
| n8n / LangGraph / CrewAI | — | **NO se instalan** |
| **TOTAL** | **S/ 0** | sin ninguna API de pago |

---

## 8. Riesgos y conflictos
1. **Límites de las APIs gratis:** si disparas muchos agentes en paralelo, se agota el cupo gratis. **Mitigación:** cola secuencial (ya la hay en `centroia.js`) + relevo entre proveedores + no correr agentes innecesarios en paralelo (tú lo pediste).
2. **Sin GPU:** modelos locales lentos. **Mitigación:** nube gratis como primario; local solo de respaldo.
3. **Alucinación / “dije que terminé sin hacerlo”:** **Mitigación:** el Auditor (`analista.js`) revisa cada entrega y puede devolverla; el Director nunca marca “hecho” sin resultado verificable.
4. **Tocar producción sin querer:** **Mitigación:** niveles de permiso; Nivel 4 (publicar, enviar, cambiar producción) **siempre** pide tu OK explícito. Datos del Command Center **aislados** en `C:\ShortForge-datos\profetok-ai\`.
5. **Estabilidad de ShortForge:** ya tiene “blindaje anticaídas” (un error no tumba el server). Antes de tocar: respaldo + plan de reversión (§11).
6. **Seguridad de claves:** nunca por el chat; van en el panel/variables de entorno (regla ya vigente). OmniRoute escucha solo en `127.0.0.1`.
7. **No duplicar:** prohibido crear otro CRM, otra fábrica de video u otra base de datos sin justificación.

---

## 9. Lo que necesito de ti (hardware) — 1 comando
No puedo leer el VPS desde aquí. **En el VPS** (Escritorio remoto → Windows), abre **PowerShell** y pega esto (no toca nada, solo lee):
```powershell
echo "CPU:"; (Get-CimInstance Win32_Processor).Name
echo "RAM total (GB):"; [math]::Round((Get-CimInstance Win32_ComputerSystem).TotalPhysicalMemory/1GB,1)
echo "GPU:"; (Get-CimInstance Win32_VideoController).Name
echo "Disco libre C: (GB):"; [math]::Round((Get-PSDrive C).Free/1GB,1)
echo "Windows:"; (Get-CimInstance Win32_OperatingSystem).Caption
```
Pégame el resultado y afino los modelos exactos.

---

## 10. Diseño visual del módulo (dentro de “ProfeTok” en ShortForge)

> 🎯 **El socio envió un mockup de referencia** (dashboard azul “ProfeTok · AI Command Center” con Libretín, tarjetas de métricas, “Estado del Equipo”, chat con el Director IA, departamentos de agentes y flujo de trabajo del proyecto). **Ese es el diseño objetivo** y la implementación debe parecerse a él.
>
> ⚠️ **Nota de alcance (confirmada por el socio):** **NO se toca la plataforma ProfeTok (aula / profetok.yupitok.com).** Todo esto es **solo** una vista nueva dentro del apartado “ProfeTok” de ShortForge, para marketing, comercial y operaciones. Datos aislados, módulo aditivo.

Respetando el estilo del mockup (fondo azul, Libretín, tarjetas, botón amarillo “Iniciar un nuevo proyecto”):
- **Panel principal (Hoy):** estado del equipo · Director IA · agentes disponibles/trabajando · tareas pendientes/hechas · alertas · historial.
- **Chat central:** una caja grande “Habla con el Director IA” + ejemplos (“Consigue 30 colegios”, “Crea una campaña”, “Revisa este código”).
- **Sala de colaboración:** tablero Kanban (Pendiente · En curso · En revisión · Aprobado) mostrando qué agente tiene cada tarea.
- **Departamentos:** una ficha por agente (especialidad, herramientas permitidas, modelo, nivel de permiso, trabajos hechos, encender/apagar).
- **Centro de proyectos:** proyectos comerciales/técnicos/educativos/publicitarios con su historial.
- **Biblioteca de conocimientos:** investigaciones, decisiones, resultados, documentos.
- **Configuración:** activar/desactivar agentes, elegir modelo por agente, permisos, consumo de recursos y cupos.

*(Puedo entregarte un mockup HTML navegable —sin lógica— para que apruebes el diseño antes de programar.)*

---

## 11. Plan de implementación por fases (con reversión)
- **Fase 0 — Auditoría (este documento).** ✅ Hecho. Falta: tus datos de hardware (§9) y tu **aprobación**.
- **Fase 1 — Arquitectura final + respaldo + plan de reversión.** Confirmar modelos por agente; crear rama git aparte; respaldo de `ShortForge-datos`.
- **Fase 2 — Núcleo:** Director IA + memoria de proyectos + sistema de tareas (JSON aislado). Sin tocar módulos existentes.
- **Fase 3 — Agentes:** los 6 roles sobre `ai.js`, reusando buscador-clientes, radar, cerebro, analista.
- **Fase 4 — Colaboración:** reparto de tareas, dependencias y revisión cruzada (Auditor devuelve trabajo).
- **Fase 5 — Automatización:** programaciones, reintentos, guardado de avances, notificaciones (reusa el planificador existente).
- **Fase 6 — Integración ShortForge:** puente controlado a la fábrica de video/voz y al CRM (sin duplicar).
- **Fase 7 — Pruebas y optimización:** seguridad, estabilidad, consumo, cupos.
- **Fase 8 — Evolución:** Ollama local, Chroma si la memoria crece, GPU si llega.

**Reversión:** todo en rama git nueva + el módulo es **aditivo** (una vista y archivos JSON propios); si algo falla, se apaga el menú y ShortForge sigue igual.

---

## 12. Mi recomendación honesta (resumen)
- **Sí se puede** tener tu equipo de IA con **S/ 0** y **sin API de pago**, porque ShortForge ya trae el 70 % hecho.
- **No instalar** n8n, LangGraph ni CrewAI: añaden piezas y runtimes que no necesitas. **Orquestador Node propio** + `ai.js`/OmniRoute + Ollama opcional.
- **Multi-modelo por tarea: sí**, ya es posible asignando modelo por agente.
- **Sin GPU**, el motor real son las **nubes gratis** (rápidas, 70B) con Ollama de respaldo; si consigues GPU, se abre el 100 % local.
- Empezaría por **Fase 2 (Director + tareas) + un agente (Comercial, que ya tienes semilla)** para ver resultados rápido, y crecer agente por agente.

**Espero tu aprobación para pasar a Fase 1. No tocaré código hasta tu OK.**
