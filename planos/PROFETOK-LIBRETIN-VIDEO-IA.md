# ProfeTok — Módulo «Libretín Video IA»
### El profe escribe un tema → Libretín devuelve un video educativo terminado

> **Estado:** diseño para tu decisión. **No implementado.** No toca producción.
> **Prueba viva:** los dos videos que ya te entregué (fracciones y «Tu colegio merece avanzar») se hicieron con **este mismo motor**. O sea, el prototipo **ya funciona** y cuesta **S/0**.

---

## 1. Qué hace

El docente escribe, por ejemplo: *«Explícame el sistema solar para 5.º de primaria»*. Libretín entrega un **microvideo vertical (9:16) terminado**, de **30 s, 1, 3 o hasta 5 minutos**, con:

1. Escenas animadas del tema.
2. Libretín explicando, con su identidad oficial intacta.
3. Narración en **español peruano**.
4. **Subtítulos** sincronizados + **música** + **efectos**.
5. Todo ensamblado **sin que el profe edite nada**.

## 2. Cómo lo arma (pipeline ya probado)

```
Tema del profe
   │
[1] Guionista IA (LLM)  →  guion por escenas + preguntas + cierre   (nube gratis)
   │                        (usa el catálogo MINEDU: no inventa)
[2] Voz es-PE           →  narración por escena + tiempos de palabra  (edge-tts / Piper, S/0)
[3] Escenógrafo         →  elige plantillas de escena y la BIBLIOTECA de Libretín
[4] Render por código   →  Chromium + Canvas/SVG → fotogramas          (S/0)
[5] Ensamblador         →  ffmpeg: escenas + voz + música + SFX + subtítulos
   │
Video terminado (MP4 9:16)
```

Los pasos **2–5 ya están construidos y probados** (carpetas `marketing/videos-prueba/`). Falta automatizar el **paso 1** (guion→escenas) y una **biblioteca de plantillas** por tipo de tema.

## 3. Las tres vías para “el video” — comparación honesta

| Vía | Calidad | Mantiene a Libretín | Recursos | Costo | Veredicto |
|---|---|---|---|---|---|
| **A. Animación por código (actual)** | Alta, estilo caricatura consistente | **Sí, idéntico** | Chromium+ffmpeg (ya está) | **S/0** | ✅ **Base de producción** |
| **B. Modelos open-weight de video** (LTX, Wan, Hunyuan…) | Media-alta, realista | ❌ Difícil conservar identidad; cambia la cara | Necesitan **GPU** potente (no hay en el VPS) | S/0 pero inviable local | 🔶 Solo como **fondos/b-roll** vía Spaces gratis, con cuidado |
| **C. Veo (Google) y similares** | **Muy alta, cinematográfico** | ❌ No respeta la mascota; **de pago** | API en la nube | **$** (rompe el S/0) | 🔷 Opcional premium, más adelante |

**Recomendación:** producir con **A** (identidad garantizada, S/0) y, cuando quieras realismo, usar **B/C solo para fondos o tomas de ambiente**, nunca para Libretín (su cara debe seguir siendo la oficial). Esto encaja con tu consejo del Video 2: el **3D/realista** (Three.js o un modelo de video) va como **mejora de fondo**, no como reemplazo del personaje.

## 4. Duraciones y ensamblado por escenas

- **30 s:** 1 idea (gancho + concepto + cierre).
- **1 min:** 3–4 escenas.
- **3 min:** 6–9 escenas + **preguntas interactivas** (tu consejo C: “¿en cuántas partes?”, revelar, felicitar).
- **5 min:** varias secciones encadenadas.

El ensamblador une escenas automáticamente (ya lo hace `compose_final.sh`).

## 5. Biblioteca maestra de Libretín (clave para la serie)

Libretín se construye **una vez** como set de poses/acciones reutilizables: `saludar · parpadear · hablar · señalar · caminar · celebrar · explicar · pensar`. Cada video nuevo **reusa** la biblioteca y solo cambia guion + escenas. Para expresiones reales (boca, cejas) se evoluciona a **rigging por capas** (Fase 2), sin rediseñar la mascota.

## 6. Costos

| Recurso | Costo |
|---|---|
| Guion (LLM nube gratis) | S/0 |
| Voz (edge-tts / Piper) | S/0 |
| Render + ensamblado (Chromium + ffmpeg) | S/0 |
| Música/efectos por código (o tus pistas de Suno) | S/0 |
| **Total** | **S/0** |

## 7. Plan por fases (esperando tu OK)

- **Fase 1 — Plantillas:** 4–6 tipos de escena reusables (título, concepto con icono, comparación, pregunta-respuesta, cierre) + biblioteca de Libretín.
- **Fase 2 — Guionista IA:** del tema del profe a un guion por escenas que **cita el MINEDU** y no inventa.
- **Fase 3 — Un botón en ProfeTok:** “Crear video” → elige tema/duración → genera y lo deja listo para descargar/compartir. (Primero en la rama de trabajo, nunca en producción sin tu OK.)
- **Fase 4 — Expresividad:** rigging por capas (boca/cejas) y, opcional, fondos realistas con B/C.

## 8. Lo que NO se hace todavía
- No se instala nada nuevo ni se toca producción.
- Libretín conserva **siempre** su identidad oficial.
- Veo y modelos de video de pago quedan como opción futura, fuera del S/0.
