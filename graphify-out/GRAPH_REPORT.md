# Graph Report - actualizaciones  (2026-12-09)

## Corpus Check
- 203 files · ~790,896 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 31 file(s) not represented in the graph (top: .xml 10, (none) 7, .bat 4)

## Summary
- 4963 nodes · 10882 edges · 220 communities (161 shown, 59 thin omitted)
- Extraction: 90% EXTRACTED · 10% INFERRED · 0% AMBIGUOUS · INFERRED: 1049 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `0a1decc5`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- three.min.js
- parseJSON
- aula/public/app.js
- It
- zi
- yupicards.js
- hc
- viral/server.js
- util.js
- api
- oe
- abrirEditor
- aula/server.js
- publish.js
- crear
- batalla.js
- Zt
- Ti
- huerto.js
- draw.js
- .copy
- comments.js
- ai.js
- Dt
- Mi
- difusion.js
- public/app.js
- lib/webs.js
- trabajos.js
- steps
- agencia.js
- centroia.js
- server.js
- ie
- li
- worker.js
- constructor
- server
- api
- Ce
- accion
- ae
- he
- libretin-3d.js
- lib/academia.js
- imagenes.js
- viral.js
- chat.js
- hh
- Ue
- uh
- perfil.js
- yupicards_online.js
- .copy
- perfect-freehand.js
- Kl
- kn
- ref_crypto
- crear
- jsQR.js
- store.js
- jugar
- tres.js
- GLTFParser
- $c
- getS
- omniroute.js
- esc
- gemini.js
- juego.js
- gltf-loader.js
- .assignTexture
- iniciar
- ao
- Mt
- anim/director.js
- .constructor
- ba
- An
- Ye
- json
- sc
- anim/render.js
- package.json
- Bs
- _i
- ze
- clipper_viral.py
- grabar2.js
- nube.js
- prompts.js
- recop.js
- rn
- 🎓 ProfeTok · sistema para docentes y familias
- abrir
- api
- .copy
- ys
- xl
- ks
- Xe
- lib/avisos.js
- libretin.js
- construir
- arte.js
- bt
- generar_reporte.py
- listener.py
- browser.js
- cerebro.js
- arcade.js
- .parse
- Plano 03 — Notas de voz a apoderados (+ transcripción y traducción)
- prueba_carga.js
- js
- Js
- 1. Documento de diseño del videojuego (GDD)
- tic-extra.js
- voz_local.py
- desarmar.js
- huerto_frases.js
- rs
- nh
- alinear.py
- nivel
- .constructor
- parseObject
- adsRevision
- trivia.js
- xlsx.js
- videoCard
- an
- Da
- ExampleInstrumentedTest.java
- crear
- editar2.py
- 🃏 Guía: publicar Yupicards en Google Play (con AdMob)
- og.js
- media.js
- textosPortal.js
- encenderTunel
- say
- 🎭 Biblia de personajes de Yupitok
- yc
- webpush.js
- q
- Plano 04 — Integración con Genially / Wordwall (recursos interactivos)
- Herramientas instaladas (revisadas con SkillSpector antes de instalar)
- Pn
- Eo
- ka
- Plano 01 — Arquitectura offline-first y sincronización
- herramientas-aula.js
- abrirMuro
- 🔎 Buscador de primeros clientes — ProfeTok
- .updateMatrix
- .constructor
- correccion.js
- Plano 05 — Motor de aprendizaje adaptativo + certificación
- GenericGFPoly
- 🎭 Fake Live TikTok
- ref_child_process
- 🗺️ Plan de Yupitok (aprobado por el dueño el 9 de noviembre de 2026)
- drawChannel
- .loadTextureImage
- s
- izipay.js
- pagos.js
- decodeMatrix
- _this
- 🧰 Catálogo de IA de código abierto (para ShortForge, ProfeTok y Yupitok)
- dominios.js
- autoGSC
- GLTFLightsExtension
- fs
- demo.js
- crear
- public/amigos.js
- sonido.js
- ycDar
- GenericGF
- fotos.js
- 👑 GLORY BROWN — El Choque de los Reinos
- GLTFCubicSplineInterpolant
- i18n.js
- yupiads.js
- D
- Matrix
- crear
- xa
- instalar.sh
- public/crecer.js
- BitMatrix
- galeria
- Oc
- aula/director.js
- BitStream
- recursos_tic.js
- com.getcapacitor.BridgeActivity
- Sl
- Vc
- actualizar.sh

## God Nodes (most connected - your core abstractions)
1. `api()` - 121 edges
2. `oe` - 112 edges
3. `It` - 88 edges
4. `api()` - 70 edges
5. `parseJSON()` - 68 edges
6. `api()` - 67 edges
7. `abrirEditor()` - 64 edges
8. `ie` - 61 edges
9. `li` - 60 edges
10. `Zt` - 57 edges

## Surprising Connections (you probably didn't know these)
- `🚪 Portería con QR — porteria.js` --references--> `alInstante()`  [INFERRED]
  PROFETOK.md → aula/avisos.js
- `decode()` --indirect_call--> `stream()`  [INFERRED]
  aula/public/lib/jsQR.js → viral/herramientas/prueba_carga.js
- `p()` --indirect_call--> `O()`  [INFERRED]
  aula/public/lib/perfect-freehand.js → viral/public/three.min.js
- `cargar_config()` --indirect_call--> `f()`  [INFERRED]
  fake-live-tiktok/listener.py → aula/demo/video/editar2.py
- `main()` --indirect_call--> `f()`  [INFERRED]
  python/voz_clonada.py → aula/demo/video/editar2.py

## Import Cycles
- 2-file cycle: `lib/ai.js -> lib/avisos.js -> lib/ai.js`
- 2-file cycle: `lib/avisos.js -> lib/publish.js -> lib/avisos.js`
- 2-file cycle: `lib/agencia.js -> lib/trabajos.js -> lib/agencia.js`
- 2-file cycle: `lib/agencia.js -> lib/webs.js -> lib/agencia.js`
- 2-file cycle: `lib/trabajos.js -> lib/webs.js -> lib/trabajos.js`
- 2-file cycle: `lib/comments.js -> lib/publish.js -> lib/comments.js`
- 2-file cycle: `lib/crecer.js -> lib/publish.js -> lib/crecer.js`
- 2-file cycle: `lib/seo.js -> lib/worker.js -> lib/seo.js`
- 2-file cycle: `lib/publish.js -> lib/redes.js -> lib/publish.js`
- 3-file cycle: `lib/avisos.js -> lib/publish.js -> lib/comments.js -> lib/avisos.js`
- 3-file cycle: `lib/crecer.js -> lib/publish.js -> lib/redes.js -> lib/crecer.js`
- 3-file cycle: `lib/agencia.js -> lib/trabajos.js -> lib/webs.js -> lib/agencia.js`
- 3-file cycle: `lib/agencia.js -> lib/textosPortal.js -> lib/webs.js -> lib/agencia.js`
- 3-file cycle: `lib/agencia.js -> lib/webs.js -> lib/og.js -> lib/agencia.js`
- 3-file cycle: `lib/agencia.js -> lib/webs.js -> lib/trabajos.js -> lib/agencia.js`
- 4-file cycle: `lib/ai.js -> lib/avisos.js -> lib/publish.js -> lib/comments.js -> lib/ai.js`
- 4-file cycle: `lib/ai.js -> lib/avisos.js -> lib/publish.js -> lib/crecer.js -> lib/ai.js`
- 4-file cycle: `lib/agencia.js -> lib/trabajos.js -> lib/webs.js -> lib/og.js -> lib/agencia.js`
- 4-file cycle: `lib/agencia.js -> lib/textosPortal.js -> lib/webs.js -> lib/og.js -> lib/agencia.js`
- 4-file cycle: `lib/agencia.js -> lib/textosPortal.js -> lib/webs.js -> lib/trabajos.js -> lib/agencia.js`

## Communities (220 total, 59 thin omitted)

### Community 0 - "three.min.js"
Cohesion: 0.03
Nodes (62): _activateAction(), _addInactiveAction(), _addInactiveBinding(), Ar(), At(), _bindAction(), br(), clipAction() (+54 more)

### Community 1 - "parseJSON"
Cohesion: 0.04
Nodes (103): analizar(), frames(), fs, guionDe(), path, reviewP(), AMBIENTES, casa() (+95 more)

### Community 2 - "aula/public/app.js"
Cohesion: 0.07
Nodes (89): pagina(), abrirRecurso(), activarPush(), api(), asistenciaFam(), asistenteV(), aula(), avanceAlumno() (+81 more)

### Community 3 - "It"
Cohesion: 0.03
Nodes (8): Co, go(), It, Ki(), moveTo(), oo, Ro, To

### Community 4 - "zi"
Cohesion: 0.04
Nodes (20): Al, Ci, Do, El, gl, p(), Io, v() (+12 more)

### Community 5 - "yupicards.js"
Cohesion: 0.08
Nodes (77): compartir(), entrar(), inicio(), marcador(), pintar(), unir(), abrirSobre(), album() (+69 more)

### Community 6 - "hc"
Cohesion: 0.03
Nodes (33): bindSkeletons(), clone(), dc, fc, hc, lc, load(), loadAsync() (+25 more)

### Community 7 - "viral/server.js"
Cohesion: 0.03
Nodes (74): ACAD, altDe(), APOYO_LINKS, CACHE_ARCH, CAT_EN, CAT_ES, CATALOGO, catalogoPro() (+66 more)

### Community 8 - "util.js"
Cohesion: 0.05
Nodes (67): autoNoche(), buscar(), cmp(), estado(), fs, instalar(), INTENTO, liberarEspacio() (+59 more)

### Community 9 - "api"
Cohesion: 0.07
Nodes (75): crearPreguntas(), accionGuia(), accionLink(), AJ(), ajustesEmbajador(), analizarLink(), ARC, borrarCampana() (+67 more)

### Community 10 - "oe"
Cohesion: 0.04
Nodes (3): oe, Tl, Us

### Community 11 - "abrirEditor"
Cohesion: 0.06
Nodes (64): abrirEditor(), abrirQuitarFondo(), ajustar(), apiPub(), aplicarOps(), aplicarRemoto(), applySel(), bajar() (+56 more)

### Community 12 - "aula/server.js"
Cohesion: 0.04
Nodes (52): activarPago(), adaptM, ahora(), API, ARCH, asistente, audit(), avisar() (+44 more)

### Community 13 - "publish.js"
Cohesion: 0.07
Nodes (62): cruzada(), despuesDeFacebook(), enlaces(), fs, graph(), historia(), kitGrupos(), limpio() (+54 more)

### Community 14 - "crear"
Cohesion: 0.07
Nodes (60): cargarGlory(), crear(), delta(), emitir(), empezar(), finSala(), http(), iniciarMotor() (+52 more)

### Community 15 - "batalla.js"
Cohesion: 0.09
Nodes (58): abrirCofre(), amigo(), arteManifest(), batalla(), ambiente(), aplicarEstado(), barraTorre3D(), compartirVideo() (+50 more)

### Community 16 - "Zt"
Cohesion: 0.05
Nodes (13): Ft(), kt(), Kt, qs, $s, setFromCartesianCoords(), setFromVector3(), St() (+5 more)

### Community 17 - "Ti"
Cohesion: 0.06
Nodes (6): Ai, Ei, Lt(), na, Rt(), Ti

### Community 18 - "huerto.js"
Cohesion: 0.08
Nodes (45): final(), narrar(), pagina(), palabras(), preguntas(), premio(), aji(), cargarArteH() (+37 more)

### Community 19 - "draw.js"
Cohesion: 0.09
Nodes (47): actor(), bibliotecaBG(), boca(), bosqueNocheBG(), botas(), BR, candle(), cascoGriego() (+39 more)

### Community 20 - ".copy"
Cohesion: 0.05
Nodes (15): $a, bi, bl, distanceToPoint(), Dl, Fl, Ga, Il (+7 more)

### Community 21 - "comments.js"
Cohesion: 0.10
Nodes (45): action(), AUTO_OK, autoSend(), C, check(), claveDe(), fbFetch(), FILE (+37 more)

### Community 22 - "ai.js"
Cohesion: 0.09
Nodes (43): active(), agotado, altCache, ask(), askStream(), BUSY, callOne(), cmpVer() (+35 more)

### Community 24 - "Mi"
Cohesion: 0.07
Nodes (24): al(), cl(), dl(), el(), hl(), Ho(), il(), jo() (+16 more)

### Community 25 - "difusion.js"
Cohesion: 0.08
Nodes (43): accion(), AMABLE(), BASE(), ciclo(), contenido(), crypto, CTA, D (+35 more)

### Community 26 - "public/app.js"
Cohesion: 0.05
Nodes (29): ACT, ADJ_ICO, adjPend(), almacenEstado(), AP_RAPIDOS, AP_TIPOS, AYUDA, chatAdj (+21 more)

### Community 27 - "lib/webs.js"
Cohesion: 0.08
Nodes (42): autoCrear(), chequeo(), clienteP(), coherentes(), cola, COMUNES, crypto, CSS() (+34 more)

### Community 28 - "trabajos.js"
Cohesion: 0.12
Nodes (41): accionPortal(), borrarTrabajo(), buscar(), cambiarColor(), colaV, conocimiento(), corto(), crypto (+33 more)

### Community 29 - "steps"
Cohesion: 0.05
Nodes (36): defaults, runs-on, steps, run, YC_KEY_ALIAS, YC_KEY_PASSWORD, YC_KEYSTORE_FILE, YC_KEYSTORE_PASSWORD (+28 more)

### Community 30 - "agencia.js"
Cohesion: 0.11
Nodes (40): accion(), anotarConsulta(), avisar(), C, cfg(), chat(), chatNegocio(), conocimiento() (+32 more)

### Community 31 - "centroia.js"
Cohesion: 0.11
Nodes (38): accion(), activo(), archivo(), bajarVideo(), candidatos(), cfg(), comfy(), configurar() (+30 more)

### Community 32 - "server.js"
Cohesion: 0.07
Nodes (30): chatSystem(), DIR, fs, hacer(), hoy(), iniciar(), path, clavesPorVencer() (+22 more)

### Community 35 - "worker.js"
Cohesion: 0.12
Nodes (35): armar(), shortYupitok(), { execFile }, num(), revisar(), addDays(), pick(), addOwnVideo() (+27 more)

### Community 36 - "constructor"
Cohesion: 0.07
Nodes (16): constructor(), a(), o(), ee, _initMemoryManager(), Ja, qc, Qt() (+8 more)

### Community 37 - "server"
Cohesion: 0.08
Nodes (35): 0. Qué es y qué NO es, 1. Ley 29733 (datos personales) — reglas duras, 2. De dónde sale cada parte (reutilizar, no reinventar), 3. Tabla nueva: `seguimiento`, 4. Cifrado de campo (sin librerías externas), 5. Vista "Expediente" (UI), 6. Reportes y "planes de intervención", 7. Endpoints (borrador) (+27 more)

### Community 38 - "api"
Cohesion: 0.07
Nodes (36): acadLecc(), actividadSegura(), admin(), api(), archivo(), clientIp(), clip(), csv() (+28 more)

### Community 39 - "Ce"
Cohesion: 0.09
Nodes (3): _a(), Ce, vn

### Community 40 - "accion"
Cohesion: 0.22
Nodes (34): accion(), ai(), aprobarBuenas(), ASSETS(), aWebp(), datosDesdePortal(), diario(), enCola() (+26 more)

### Community 43 - "libretin-3d.js"
Cohesion: 0.13
Nodes (29): asistente(), chat(), arrancarRec(), enviar(), chatCss(), decir(), decirNavegador(), desbloquearVoz() (+21 more)

### Community 44 - "lib/academia.js"
Cohesion: 0.12
Nodes (30): A, accion(), ajustes(), BASE(), contexto(), crear(), crearDibujo(), crecerHoy() (+22 more)

### Community 45 - "imagenes.js"
Cohesion: 0.13
Nodes (31): imagenBase(), costo(), cupo(), DIMS, fs, generar(), guardar(), hoyUTC() (+23 more)

### Community 46 - "viral.js"
Cohesion: 0.08
Nodes (32): admin(), ARQ_EN, arteJob, BIN, CF_EXE, crypto, DATOS, destacar() (+24 more)

### Community 47 - "chat.js"
Cohesion: 0.11
Nodes (25): apodo(), AVATARES, crear(), admin(), bot(), emitir(), http(), jugar() (+17 more)

### Community 48 - "hh"
Cohesion: 0.07
Nodes (5): bind(), getValue(), hh, setValue(), subscribe_()

### Community 51 - "perfil.js"
Cohesion: 0.17
Nodes (24): avanzar(), aviso(), codigo(), crearCuenta(), entrar(), entrarSocial(), evento(), ganar() (+16 more)

### Community 52 - "yupicards_online.js"
Cohesion: 0.16
Nodes (28): azar(), BOTS, codigoNuevo(), COLS, crear(), avisar(), botsAtrapan(), empezar() (+20 more)

### Community 53 - ".copy"
Cohesion: 0.08
Nodes (3): clampPoint(), ic, Mo

### Community 54 - "perfect-freehand.js"
Cohesion: 0.19
Nodes (26): A(), b(), c(), d(), ee(), f(), g(), h() (+18 more)

### Community 55 - "Kl"
Cohesion: 0.10
Nodes (7): Gl(), Jl, kl(), Kl, _l, Ql, Vl()

### Community 56 - "kn"
Cohesion: 0.15
Nodes (7): Gn(), Hn(), Ji, jn(), kn, Vn(), Wn()

### Community 57 - "ref_crypto"
Cohesion: 0.08
Nodes (13): crypto, crear(), crypto, crypto, crypto, crear(), crypto, fs (+5 more)

### Community 58 - "crear"
Cohesion: 0.14
Nodes (25): crear(), alPagar(), alRegistrar(), avisarDueno(), contacto(), fichas(), porCorreo(), porPush() (+17 more)

### Community 59 - "jsQR.js"
Cohesion: 0.14
Nodes (23): computeDimension(), countBlackWhiteRun(), countBlackWhiteRunTowardsPoint(), decode(), decodeAlphanumeric(), decodeByte(), decodeKanji(), decodeNumeric() (+15 more)

### Community 60 - "store.js"
Cohesion: 0.16
Nodes (25): auto(), buscar(), clip(), frases(), fs, fuente(), grupos(), guardar() (+17 more)

### Community 61 - "jugar"
Cohesion: 0.15
Nodes (24): cerrar(), css(), fabrica(), hacerRetratos(), jugar(), abrirPrueba(), bucle(), completarNivel() (+16 more)

### Community 62 - "tres.js"
Cohesion: 0.22
Nodes (24): alado(), animar(), bestia(), coloso(), construir(), crear(), animarSprite(), matSprite() (+16 more)

### Community 63 - "GLTFParser"
Cohesion: 0.17
Nodes (6): addUnknownExtensionsToUserData(), assignExtrasToUserData(), createDefaultMaterial(), GLTFParser, toTrianglesDrawMode(), updateMorphTargets()

### Community 65 - "getS"
Cohesion: 0.21
Nodes (27): academia(), avisoCampeones(), avisoHoraFeliz(), avisoRacha(), avisoReto(), contar(), cuentos(), descEs() (+19 more)

### Community 66 - "omniroute.js"
Cohesion: 0.19
Nodes (25): ajustar(), anota(), arrancar(), cfg(), CLAVES, cli(), corriendo(), detener() (+17 more)

### Community 67 - "esc"
Cohesion: 0.10
Nodes (24): academiaCard(), adjHtml(), apoyoCard(), ciMotor(), difusionCard(), embajadorCard(), esc(), flowCard() (+16 more)

### Community 68 - "gemini.js"
Cohesion: 0.14
Nodes (20): crear(), claveDocente(), preguntar(), aContenidos(), callGemini(), callGeminiResiliente(), cifrar(), clave32() (+12 more)

### Community 69 - "juego.js"
Cohesion: 0.16
Nodes (24): accion(), accionPreguntas(), archivo(), clave(), crear(), creditos(), DIR, estado() (+16 more)

### Community 70 - "gltf-loader.js"
Cohesion: 0.15
Nodes (20): addMorphTargets(), addPrimitiveAttributes(), clone(), computeBounds(), createAttributesKey(), createPrimitiveKey(), getBoneByName(), getBones() (+12 more)

### Community 71 - ".assignTexture"
Cohesion: 0.08
Nodes (6): GLTFMaterialsClearcoatExtension, GLTFMaterialsIridescenceExtension, GLTFMaterialsSheenExtension, GLTFMaterialsSpecularExtension, GLTFMaterialsTransmissionExtension, GLTFMaterialsVolumeExtension

### Community 72 - "iniciar"
Cohesion: 0.18
Nodes (21): alt(), iniciar(), animar(), bucle(), construir(), portal(), decorar(), emojiSprite() (+13 more)

### Community 74 - "Mt"
Cohesion: 0.08
Nodes (15): cn, Cn(), Gs(), hn, Mt(), wt(), Ln(), _n() (+7 more)

### Community 75 - "anim/director.js"
Cohesion: 0.13
Nodes (23): aBeat(), anotarFaltan(), bannerLimpio(), clamp(), crypto, DIR, escribir(), F_FALTAN (+15 more)

### Community 76 - ".constructor"
Cohesion: 0.09
Nodes (5): GLTFLoader, GLTFMaterialsEmissiveStrengthExtension, GLTFMaterialsIorExtension, GLTFMeshGpuInstancing, GLTFMeshoptCompression

### Community 77 - "ba"
Cohesion: 0.10
Nodes (3): Ac, ba, ec

### Community 78 - "An"
Cohesion: 0.09
Nodes (8): An(), d(), f(), g(), u(), so, vo(), wo

### Community 79 - "Ye"
Cohesion: 0.10
Nodes (4): bs, Ss, ws(), Ye

### Community 80 - "json"
Cohesion: 0.13
Nodes (4): bloques(), log(), main(), slug()

### Community 81 - "sc"
Cohesion: 0.11
Nodes (6): ac(), jl(), sc, tc, Wl(), Zs()

### Community 82 - "anim/render.js"
Cohesion: 0.17
Nodes (20): beatBatalla(), beatMar(), dominio(), drawSrc, elegirTema(), EMOJI_MAP, emojisDe(), escenas() (+12 more)

### Community 83 - "package.json"
Cohesion: 0.12
Nodes (20): @capacitor/android, @capacitor/cli, @capacitor-community/admob, @capacitor/core, @capacitor/splash-screen, dependencies, @capacitor/android@^6.1.0, @capacitor-community/admob@^6.0.0 (+12 more)

### Community 84 - "Bs"
Cohesion: 0.11
Nodes (8): Bs(), x(), y(), ne, vs(), vt, xs(), zs

### Community 87 - "clipper_viral.py"
Cohesion: 0.19
Nodes (11): descargar(), editar(), extraer_audio(), fuente(), grupos(), img_texto(), llm(), main() (+3 more)

### Community 88 - "grabar2.js"
Cohesion: 0.11
Nodes (12): { chromium }, D, fs, lima0, path, PLAN, { chromium }, escena() (+4 more)

### Community 89 - "nube.js"
Cohesion: 0.15
Nodes (17): cifrar(), crear(), armar(), descarga(), s3(), subir(), crypto, descifrar() (+9 more)

### Community 90 - "prompts.js"
Cohesion: 0.22
Nodes (19): recrearP(), charLine(), charsOf(), criticP(), ENTRET, factP(), FORMATS, inspireP() (+11 more)

### Community 91 - "recop.js"
Cohesion: 0.22
Nodes (19): auto(), build(), dur(), esShort(), esViral(), { execFileSync }, fileOf(), fmt() (+11 more)

### Community 92 - "rn"
Cohesion: 0.11
Nodes (10): add(), en(), fl(), ln, ml(), pl, Qi(), rn (+2 more)

### Community 93 - "🎓 ProfeTok · sistema para docentes y familias"
Cohesion: 0.12
Nodes (16): crear(), alInstante(), encolar(), mensaje(), 📧 Correos a las familias (y email marketing), 🚀 Crecimiento: captar, convertir y cobrar en automático, 🎓 Cuenta demo para seminarios — demo.js, 👩‍🏫 Cupo de docentes del plan Colegio (+8 more)

### Community 94 - "abrir"
Cohesion: 0.20
Nodes (15): abrir(), baseShape(), cerrar(), down(), draw(), escribirTexto(), hit(), move() (+7 more)

### Community 95 - "api"
Cohesion: 0.22
Nodes (19): api(), cargarApoyo(), cargarCI(), cargarLB(), libretinCard(), loadBrain(), loadComments(), loadDS() (+11 more)

### Community 97 - "ys"
Cohesion: 0.11
Nodes (13): cs(), ds(), hs(), ls(), ms(), os(), Rs(), _s() (+5 more)

### Community 99 - "ks"
Cohesion: 0.23
Nodes (18): ks(), B(), et(), F(), G(), H(), it(), k() (+10 more)

### Community 101 - "lib/avisos.js"
Cohesion: 0.24
Nodes (17): anunciarProgramados(), avisar(), comunidad(), comunidadP(), detectarChat(), diario(), fs, horaTikTok() (+9 more)

### Community 102 - "libretin.js"
Cohesion: 0.20
Nodes (17): apagar(), crypto, DATOS, DIR, encender(), encenderProc(), enlacePrueba(), estado() (+9 more)

### Community 103 - "construir"
Cohesion: 0.24
Nodes (18): baseYupitok(), botWidget(), conBot(), conMedios(), construir(), esc(), fechaLarga(), formContacto() (+10 more)

### Community 104 - "arte.js"
Cohesion: 0.31
Nodes (17): alado(), arma(), bestia(), brillo(), cabeza(), capa(), coloso(), dibujar() (+9 more)

### Community 105 - "bt"
Cohesion: 0.14
Nodes (3): bt(), ea, Go

### Community 106 - "generar_reporte.py"
Cohesion: 0.32
Nodes (11): as_dict(), as_list(), banda(), build_html(), clamp(), esc(), main(), render_patron() (+3 more)

### Community 107 - "listener.py"
Cohesion: 0.21
Nodes (11): bucle_demo(), cargar_config(), correr_tiktok(), al_comentario(), al_conectar(), al_regalo(), emitir(), ev_regalo() (+3 more)

### Community 108 - "browser.js"
Cohesion: 0.18
Nodes (12): abrir(), buscarNavegador(), CDP, desdeComando(), existe(), fs, lanzar(), listarNavegadores() (+4 more)

### Community 109 - "cerebro.js"
Cohesion: 0.24
Nodes (16): aprender(), budget(), ciclo(), competencia(), despegues(), iso(), mirar(), misStats() (+8 more)

### Community 110 - "arcade.js"
Cohesion: 0.21
Nodes (6): fin(), JUEGOS, jugarBot(), mover(), siguiente(), tirar()

### Community 111 - ".parse"
Cohesion: 0.12
Nodes (5): GLTFBinaryExtension, GLTFDracoMeshCompressionExtension, GLTFMaterialsUnlitExtension, GLTFMeshQuantizationExtension, GLTFTextureTransformExtension

### Community 112 - "Plano 03 — Notas de voz a apoderados (+ transcripción y traducción)"
Cohesion: 0.12
Nodes (15): 0. Lo barato primero (regla del proyecto), 1. Grabar y enviar la nota de voz (núcleo, gratis), 2. Transcripción, 3. Traducción, 4. Tabla `notas_voz`, 5. Privacidad (Ley 29733), 6. Endpoints (borrador), 7. Orden de implementación (+7 more)

### Community 113 - "prueba_carga.js"
Cohesion: 0.12
Nodes (7): agent, BASE, fs, http, https, lat, stream()

### Community 114 - "js"
Cohesion: 0.19
Nodes (5): copy(), dispose(), Hs, js, setSize()

### Community 115 - "Js"
Cohesion: 0.17
Nodes (10): Ct(), Js(), At(), Dt(), Ft(), i(), Nt(), Ot() (+2 more)

### Community 116 - "1. Documento de diseño del videojuego (GDD)"
Cohesion: 0.12
Nodes (15): 1.1 Concepto, 1.2 Historia, 1.3 Personajes, 1.4 Mundos, 1.5 Mecánicas, 1.6 Sistema educativo, 1.7 Economía, 1.8 Estilo visual (+7 more)

### Community 117 - "tic-extra.js"
Cohesion: 0.29
Nodes (14): cancion(), cargarLib(), copiar(), css(), deckDocHTML(), descargarDeck(), extraerTexto(), imprimirDeck() (+6 more)

### Community 118 - "voz_local.py"
Cohesion: 0.24
Nodes (7): alinear(), cargar_whisper(), kokoro(), log(), norm(), timing(), transcribe()

### Community 119 - "desarmar.js"
Cohesion: 0.24
Nodes (14): analizar(), borrar(), desarmarP(), DIR, FILE, fs, get(), ideas() (+6 more)

### Community 120 - "huerto_frases.js"
Cohesion: 0.14
Nodes (13): add(), DEF, ENE, FRASES, fs, idFrase(), lista, morado (+5 more)

### Community 121 - "rs"
Cohesion: 0.14
Nodes (6): is(), ns(), Qr, $r, rs, ts

### Community 123 - "alinear.py"
Cohesion: 0.27
Nodes (8): alinear(), dur(), sh(), voz_activa(), nota(), istft(), leer(), stft()

### Community 124 - "nivel"
Cohesion: 0.32
Nodes (13): cfg(), mapa(), nivel(), buscar(), cascada(), cerrar(), expandir(), ganar() (+5 more)

### Community 125 - ".constructor"
Cohesion: 0.15
Nodes (8): Et(), Vs, xn(), i(), r(), Xs, N(), O()

### Community 126 - "parseObject"
Cohesion: 0.14
Nodes (3): bc, parseObject(), ta

### Community 127 - "adsRevision"
Cohesion: 0.20
Nodes (14): adsCfg(), adsRevision(), adsScript(), COLOR_APOYO(), enviarHtml(), esc(), headNeon(), hrefl() (+6 more)

### Community 128 - "trivia.js"
Cohesion: 0.29
Nodes (13): ANIMALES, COLORES, crear(), cerrar(), emitir(), http(), paquete(), responder() (+5 more)

### Community 129 - "xlsx.js"
Cohesion: 0.24
Nodes (11): crear(), promCurso(), siagie(), colLetra(), crc32(), hojaXml(), libro(), TABLA (+3 more)

### Community 130 - "videoCard"
Cohesion: 0.18
Nodes (13): ayuda(), coberturasBox(), copyBox(), eligeBox(), filaCobHTML(), fname(), fondoBox(), fondoOpciones() (+5 more)

### Community 134 - "crear"
Cohesion: 0.20
Nodes (6): crear(), encolar(), plantilla(), procesar(), crypto, tls

### Community 135 - "editar2.py"
Cohesion: 0.38
Nodes (11): con_subs(), emoji(), escena(), f(), fondo(), imagen_clip(), lineas(), sh() (+3 more)

### Community 136 - "🃏 Guía: publicar Yupicards en Google Play (con AdMob)"
Cohesion: 0.17
Nodes (11): 🃏 Guía: publicar Yupicards en Google Play (con AdMob), ✅ Lo que YA dejé hecho (no tienes que tocar nada de esto), 📋 PASO 1 — Cuenta de Google Play Developer (US$ 25, una sola vez), 📋 PASO 2 — Cuenta de AdMob y tus IDs de anuncios, 📋 PASO 3 — La clave de firma (keystore) 🔐, 📋 PASO 4 — Compilar la app en la nube (sin tu PC), 📋 PASO 5 — Subir a Google Play, 📋 PASO 6 — Poner los IDs reales de AdMob (cuando ya tengas la app aprobada) (+3 more)

### Community 137 - "og.js"
Cohesion: 0.23
Nodes (11): quince(), claro(), crypto, fs, FUENTES, generar(), lineas(), paraWeb() (+3 more)

### Community 138 - "media.js"
Cohesion: 0.30
Nodes (11): bajarVideo(), download(), fotoWeb(), fs, pexels(), pexelsVideo(), photo(), pixabay() (+3 more)

### Community 139 - "textosPortal.js"
Cohesion: 0.32
Nodes (9): accion(), c(), cl(), deshacer(), guardar(), limpiar(), lineas(), renombrar() (+1 more)

### Community 140 - "encenderTunel"
Cohesion: 0.33
Nodes (12): setKeys(), ajustes(), apagar(), apagarTunel(), claves(), configurar(), encender(), encenderPagina() (+4 more)

### Community 141 - "say"
Cohesion: 0.27
Nodes (12): descargarCloudflared(), grabarLista(), huertoMedios(), idNarrador(), listaGlory(), listaHuerto(), listaNarrador(), say() (+4 more)

### Community 142 - "🎭 Biblia de personajes de Yupitok"
Cohesion: 0.17
Nodes (11): 1. 👑 Yupi (la mascota), 2. 🦙 Lulú, la llama gamer, 3. 🌽 Choki, el choclo guerrero (Huerto Defensor), 4. 🥥 Coquito, el coco caballero (Huerto Defensor), 5. 🌶️ Rocoto Rojo (Huerto Defensor), 6. 🪲 Gorgojo Grun (el villano), 7. 👸 La Reina de GLORY BROWN, 🎭 Biblia de personajes de Yupitok (+3 more)

### Community 144 - "webpush.js"
Cohesion: 0.27
Nodes (11): amigos, b64u(), crypto, encrypt(), generateVAPIDKeys(), hmac(), RFC-8291, RFC-8292 (+3 more)

### Community 145 - "q"
Cohesion: 0.21
Nodes (12): catsPro(), conEstilo(), estiloCss(), fanDe(), jugadas7(), mesCerrar(), proOcultos(), proVisibles() (+4 more)

### Community 146 - "Plano 04 — Integración con Genially / Wordwall (recursos interactivos)"
Cohesion: 0.18
Nodes (10): 0. La realidad de estas plataformas, 1. Qué construimos (realista y gratis), 2. Lista blanca de proveedores (seguridad), 3. Tabla `recursos_interactivos`, 4. Seguridad del iframe, 5. UI, 6. Endpoints (borrador), 7. Orden de implementación (+2 more)

### Community 147 - "Herramientas instaladas (revisadas con SkillSpector antes de instalar)"
Cohesion: 0.18
Nodes (10): 🌐 Agent Reach — leer YouTube, Reddit, X, GitHub y más (solo lectura), 🧰 Catálogo de IA de código abierto, 🗺️ Graphify — mapa del código, Guía para Claude en este repositorio, Herramientas instaladas (revisadas con SkillSpector antes de instalar), 🎬 Lemo-Opuscar (plugin) — videos hechos con código, ✂️ Ponytail — DESINSTALADO, Reglas del usuario (no romper) (+2 more)

### Community 151 - "Plano 01 — Arquitectura offline-first y sincronización"
Cohesion: 0.20
Nodes (9): 0. Antes que nada: ¿“Room”?, 1. Principios (para no rediseñar después), 2. Estandarización de datos (campos comunes a todo registro sincronizable), 3. Cliente — IndexedDB (equivalente a la entidad/DAO “Room”), 4. Protocolo de sincronización (en 2º plano), 5. Cómo aterriza en cada pedido del socio, 6. Plan por fases (incremental, sin romper lo actual), 7. Lo que cuesta S/ 0 y lo que no (+1 more)

### Community 152 - "herramientas-aula.js"
Cohesion: 0.42
Nodes (9): abrir(), dados(), estilos(), grupos(), listaNombres(), misAlumnos(), ruleta(), semaforo() (+1 more)

### Community 153 - "abrirMuro"
Cohesion: 0.29
Nodes (7): abrir(), abrirMuro(), formPost(), pintarFondo(), render(), vistaLista(), estilos()

### Community 154 - "🔎 Buscador de primeros clientes — ProfeTok"
Cohesion: 0.20
Nodes (9): 🔎 Buscador de primeros clientes — ProfeTok, Cómo se usa (con Claude en tu PC), Esquema del JSON, Paso 1 — Entender el producto y el cliente ideal, Paso 2 — Abrir los 5 «baldes» de búsqueda, Paso 3 — Verificar antes de calificar (lo más importante), Paso 4 — Puntuar (0 a 100), Paso 5 — Redactar el mensaje (NO enviarlo) (+1 more)

### Community 156 - ".constructor"
Cohesion: 0.24
Nodes (3): no, a(), o()

### Community 157 - "correccion.js"
Cohesion: 0.28
Nodes (6): crear(), corregirIA(), ia(), memoria(), fs, path

### Community 158 - "Plano 05 — Motor de aprendizaje adaptativo + certificación"
Cohesion: 0.22
Nodes (8): 0. Aterrizaje honesto (léelo primero, socio), 1. Motor adaptativo por reglas (gratis, explicable), 2. Certificación verificable (gratis, con `crypto`), 3. Identidad del alumno (sin biometría), 4. Orden de implementación, 5. Decisiones abiertas, Plano 05 — Motor de aprendizaje adaptativo + certificación, Tablas

### Community 160 - "🎭 Fake Live TikTok"
Cohesion: 0.22
Nodes (8): 🔴 Conectar al LIVE real, 🧩 Cómo funciona (en simple), 🗺️ Estado y siguiente, 🎭 Fake Live TikTok, ⚠️ Lo honesto (léelo), ▶️ Probar SIN TikTok (modo demo), ✅ Qué necesitas (una vez), 🎬 Tus clips (carpeta `clips/`)

### Community 161 - "ref_child_process"
Cohesion: 0.28
Nodes (5): liberarPuerto(), crear(), guardarBuffer(), http(), moderar()

### Community 162 - "🗺️ Plan de Yupitok (aprobado por el dueño el 9 de noviembre de 2026)"
Cohesion: 0.22
Nodes (8): 🤝 Asistente de grupos de Facebook (hecho, v7.71.0), Fase A · 🪙 Yupicoins (APROBADO), Fase B · 📺 Yupitok TV, 🛠️ Fase C · Desarrolladores (base hecha, v7.73.0), Fase C · 🛠️ Yupitok para desarrolladores, Fase D · 📣 Yupitok Ads (anunciantes), Ideas para más adelante, 🗺️ Plan de Yupitok (aprobado por el dueño el 9 de noviembre de 2026)

### Community 163 - "drawChannel"
Cohesion: 0.31
Nodes (9): charEditor(), drawChannel(), logoHtml(), openChannel(), presetOptions(), readChannel(), saveChannel(), uploadFile() (+1 more)

### Community 165 - "s"
Cohesion: 0.36
Nodes (8): s(), B(), E(), F(), G(), k(), R(), z()

### Community 166 - "izipay.js"
Cohesion: 0.32
Nodes (7): crear(), consultar(), procesar(), token(), crypto, ENTORNO, METODOS

### Community 167 - "pagos.js"
Cohesion: 0.29
Nodes (5): crear(), cupon(), precio(), crypto, DESC_MESES

### Community 168 - "decodeMatrix"
Cohesion: 0.36
Nodes (8): buildFunctionPatternMask(), decodeMatrix(), getDataBlocks(), numBitsDiffering(), pushBit(), readCodewords(), readFormatInformation(), readVersion()

### Community 170 - "🧰 Catálogo de IA de código abierto (para ShortForge, ProfeTok y Yupitok)"
Cohesion: 0.25
Nodes (7): 🤖 Agentes y automatización, 🧰 Catálogo de IA de código abierto (para ShortForge, ProfeTok y Yupitok), 💡 Ideas sacadas de los videos que mandó el socio, 🖼️ Imagen, 🛡️ Seguridad, 🎬 Video con IA (editar, cortar, animar), 🎙️ Voz (narrar, clonar, transcribir)

### Community 171 - "dominios.js"
Cohesion: 0.43
Nodes (6): bootstrap(), cache, consultar(), disponible(), limpiar(), sugerir()

### Community 172 - "autoGSC"
Cohesion: 0.43
Nodes (8): autoGSC(), automatizar(), avisar(), baseDe(), conectarDominio(), domOk(), googleTok(), vivo()

### Community 174 - "fs"
Cohesion: 0.46
Nodes (6): fs(), G(), j(), V(), X(), Y()

### Community 175 - "demo.js"
Cohesion: 0.33
Nodes (6): crear(), armar(), borrar(), crypto, fs, path

### Community 176 - "crear"
Cohesion: 0.33
Nodes (3): crear(), anonimizar(), conIA()

### Community 177 - "public/amigos.js"
Cohesion: 0.57
Nodes (5): abrirAmigos(), cerrar(), chat(), lista(), nuevoGrupo()

### Community 178 - "sonido.js"
Cohesion: 0.48
Nodes (5): bufRuido(), pasoMusica(), programar(), soplo(), tono()

### Community 179 - "ycDar"
Cohesion: 0.38
Nodes (7): ipCorta(), YC(), ycDar(), ycEstado(), ycGastar(), ycHoyJuego(), ycSaldo()

### Community 181 - "fotos.js"
Cohesion: 0.33
Nodes (5): aprobadas, crypto, fs, path, valido()

### Community 182 - "👑 GLORY BROWN — El Choque de los Reinos"
Cohesion: 0.33
Nodes (5): Archivos, Contenido, Cómo se juega y se prueba, Estado por fases, 👑 GLORY BROWN — El Choque de los Reinos

### Community 184 - "i18n.js"
Cohesion: 0.47
Nodes (3): pedir(), recorrer(), traducir()

### Community 186 - "yupiads.js"
Cohesion: 0.47
Nodes (3): init(), intersticial(), prepInter()

### Community 188 - "Matrix"
Cohesion: 0.40
Nodes (3): binarize(), Matrix(), numBetween()

### Community 189 - "crear"
Cohesion: 0.50
Nodes (3): crear(), pagarConSaldo(), revisarAuto()

### Community 193 - "instalar.sh"
Cohesion: 0.60
Nodes (4): DEBIAN_FRONTEND, rojo(), instalar.sh script, verde()

### Community 194 - "public/crecer.js"
Cohesion: 0.83
Nodes (3): clic(), enviar(), pintar()

## Knowledge Gaps
- **5 isolated node(s):** `RFC-8291`, `RFC-8292`, `RFC-8291`, `RFC-8292`, `DEBIAN_FRONTEND`
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 1569 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **59 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `t()` connect `hc` to `three.min.js`, `zi`, `arcade.js`, `Ti`, `huerto_frases.js`?**
  _High betweenness centrality (0.141) - this node is a cross-community bridge._
- **Are the 2 inferred relationships involving `api()` (e.g. with `actividadSegura()` and `archivo()`) actually correct?**
  _`api()` has 2 INFERRED edges - model-reasoned connections that need verification._
- **What connects `RFC-8291`, `RFC-8292`, `RFC-8291` to the rest of the system?**
  _5 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `three.min.js` be split into smaller, more focused modules?**
  _Cohesion score 0.026094938368738527 - nodes in this community are weakly interconnected._
- **Why does `Ti` connect `Ti` to `three.min.js`, `zi`, `constructor`, `hc`, `Bs`, `kn`?**
  _High betweenness centrality (0.059) - this node is a cross-community bridge._
- **Should `parseJSON` be split into smaller, more focused modules?**
  _Cohesion score 0.04454614797864226 - nodes in this community are weakly interconnected._
- **Should `aula/public/app.js` be split into smaller, more focused modules?**
  _Cohesion score 0.065684899485741 - nodes in this community are weakly interconnected._