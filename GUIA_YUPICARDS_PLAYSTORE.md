# 🃏 Guía: publicar Yupicards en Google Play (con AdMob)

Socio, aquí está **todo listo** y los pasos para publicar. Lo técnico ya lo dejé hecho; esta guía es
lo que depende de **tus cuentas** (yo no puedo crearlas por ti). Tómalo con calma, es una sola vez.

---

## ✅ Lo que YA dejé hecho (no tienes que tocar nada de esto)

1. **Modo app** en la web: la app abre directo a Yupicards, sin el portal ni nada +18, a pantalla completa.
2. **La app Android** (carpeta `yupicards-app/`): es una "cáscara" que **carga el juego en vivo desde yupitok.com**.
   → Esto es clave: **sigues mejorando el juego desde aquí como siempre**, y la app lo muestra al instante.
   Solo recompilas la app cuando cambiemos los anuncios o el ícono (casi nunca).
3. **AdMob integrado**: anuncio **intersticial** (pantalla completa entre partidas, cada 2 partidas) y
   anuncio **premiado** (botón opcional "🎁 Sobre gratis" al terminar). **No** puse banner fijo porque taparía las cartas.
4. **Ícono propio** de Yupicards (abanico de cartas) en todas las medidas.
5. **Compilación en la nube** (GitHub Actions): el archivo para Play Store se genera solo, **sin tu PC**.
6. **Mejoras al juego de paso**: 2 reversos nuevos (Volcán, Arcoíris) y 2 mesas nuevas (Cosmos, Playa Yupi) desbloqueables.

> ⚠️ Mientras no pongas tus IDs reales de AdMob, la app usa los **anuncios de PRUEBA de Google**:
> se ven anuncios de mentira que **no ganan dinero pero tampoco sancionan**. Perfecto para probar.

---

## 📋 PASO 1 — Cuenta de Google Play Developer (US$ 25, una sola vez)

1. Entra a **https://play.google.com/console** con tu cuenta de Google.
2. Elige cuenta **Personal**, paga los **US$ 25** (pago único de por vida) y verifica tu identidad
   (te piden un documento; la verificación puede tardar 1-2 días).

> 🔴 **Dato honesto importante (cuentas personales nuevas):** Google exige que, antes de publicar al público,
> hagas una **prueba cerrada** con al menos **12 testers durante 14 días seguidos**. O sea: invitas a 12 personas
> (pueden ser tus profes, familia, el profe Víctor y sus docentes 😉), juegan 2 semanas, y recién ahí Google
> te habilita el botón de "Producción". No es opcional, es la regla nueva. Lo tenemos en cuenta en el plan.

---

## 📋 PASO 2 — Cuenta de AdMob y tus IDs de anuncios

1. Entra a **https://admob.google.com** con la misma cuenta de Google.
2. **Apps → Agregar app → Android →** "La app aún no está publicada". Ponle nombre **Yupicards**.
3. Copia tu **App ID** (se ve así: `ca-app-pub-0000000000000000~1111111111`, con `~`).
4. Dentro de esa app, crea **2 bloques de anuncios**:
   - Uno **Intersticial** → te da un ID (se ve `ca-app-pub-...../.....`, con `/`).
   - Uno **Recompensado** (premiado) → te da otro ID.
5. **Pásame esos 3 IDs** (el App ID y los 2 de anuncios) por tu panel seguro o el formulario — **no por el chat**.
   Yo los coloco en 2 archivos y recompilamos. (O si quieres hacerlo tú, está explicado abajo en "Dónde van los IDs".)

> Los IDs de anuncios **no son secretos** (van dentro de la app), pero igual los tratamos con cuidado.
> Lo que **nunca** se comparte por chat son contraseñas y la clave de firma.

---

## 📋 PASO 3 — La clave de firma (keystore) 🔐

Google firma cada app con una clave única. **Si la pierdes, nunca más podrás actualizar la app**, así que guárdala bien.

**Opción fácil (si no tienes computadora con herramientas):** avísame y la genero yo por ti en un paso seguro,
y te explico cómo subir los 4 "secrets" a GitHub.

**Opción tú mismo (en una PC con Java):**
```bash
keytool -genkey -v -keystore yupicards.keystore -alias yupicards -keyalg RSA -keysize 2048 -validity 10000
```
Te pedirá una contraseña y algunos datos. Guarda el archivo `yupicards.keystore` y la contraseña **en un lugar seguro
(no en el repositorio)**. Luego conviértelo a texto para GitHub:
```bash
base64 -w0 yupicards.keystore > yupicards.keystore.base64.txt
```

Después, en GitHub → tu repositorio → **Settings → Secrets and variables → Actions → New repository secret**,
crea estos **4 secrets**:

| Nombre del secret | Qué pones |
|---|---|
| `YC_KEYSTORE_BASE64` | el contenido de `yupicards.keystore.base64.txt` |
| `YC_KEYSTORE_PASSWORD` | la contraseña del keystore |
| `YC_KEY_ALIAS` | `yupicards` (o el alias que elegiste) |
| `YC_KEY_PASSWORD` | la contraseña de la clave (si usaste la misma, repítela) |

---

## 📋 PASO 4 — Compilar la app en la nube (sin tu PC)

1. En GitHub, abre la pestaña **Actions**.
2. Elige el flujo **"App Yupicards (Android)"** → botón **"Run workflow"**.
3. Deja el número de versión en `1` la primera vez (la próxima publicación será `2`, luego `3`...).
4. Espera unos minutos. Al terminar, en **"Artifacts"** aparece **`yupicards-aab`**: descárgalo.
   Adentro está el archivo **`app-release.aab`** → ese es el que sube a Play Store.

---

## 📋 PASO 5 — Subir a Google Play

1. En **Play Console → Crear app**. Nombre: **Yupicards**. Tipo: **Juego**. Gratis.
2. **Sube el `.aab`** en: Producción (o primero Prueba cerrada, ver el dato del Paso 1) → Crear versión.
3. Completa la **ficha de Play Store**:
   - Título: **Yupicards**
   - Descripción corta y larga (te la dejo redactada abajo 👇).
   - **Capturas de pantalla** (mínimo 2 del teléfono): las saco yo del juego cuando digas.
   - **Ícono** de 512×512: te lo genero.
   - **Política de privacidad**: `https://yupitok.com/privacidad` ✅ (ya existe).
4. **Clasificación de contenido**: responde el cuestionario (el juego es apto para todos).
5. **Seguridad de los datos**: declara que muestra anuncios (AdMob recoge identificador de publicidad).
6. Envía a revisión. Google revisa en unas horas o pocos días.

---

## 📋 PASO 6 — Poner los IDs reales de AdMob (cuando ya tengas la app aprobada)

Cuando AdMob te apruebe, cambiamos los IDs de prueba por los reales y recompilamos (Paso 4 de nuevo).

**Dónde van los IDs (yo lo hago, o tú si quieres):**
- **App ID de AdMob** → archivo `yupicards-app/android/app/src/main/res/values/strings.xml`
  (la línea `admob_app_id`).
- **IDs de los anuncios** (intersticial y premiado) → archivo `viral/public/yupiads.js`, en la parte de arriba:
  reemplazar los valores de `inter` y `premio` por los tuyos. (El de la web se actualiza solo en el VPS.)

> ⚠️ **Regla de oro de AdMob:** **nunca toques tus propios anuncios** en la app (ni para probar).
> AdMob banea por "clics propios". Para probar se usan SIEMPRE los anuncios de prueba.

---

## 🔁 ¿Y seguir mejorando el juego?

**Igual que siempre, socio:**
- Mejoras Yupicards aquí → subes al VPS → **la app lo muestra al instante** (no hay que recompilar ni que la gente actualice). 🎉
- Solo recompilas la app (Paso 4) cuando cambiemos **los anuncios, el ícono o el nombre**.

---

## 📝 Textos listos para la ficha de Play Store

**Descripción corta (80 caracteres):**
> ¡El juego de cartas más divertido del Perú! Juega por colores y números con tus héroes Yupi.

**Descripción larga:**
> 🃏 **Yupicards** es el juego de cartas 100% peruano: juega por colores y números, usa cartas especiales
> (Saltar, Reversa, +2, Comodín) y grita "¡YUPI!" con tu última carta.
>
> 🎮 **Modo Aventura** con 20 niveles por la Costa, Sierra, Selva y el Lago Titicaca, con jefes que vencer.
> 🌟 **Héroes propios**: Brujita Lulú, Rey Choki, Idol Yupi y Coquito Travieso, cada uno con su poder.
> 🏆 Sube de nivel, gana estrellas, colecciona figuritas y compite en la liga semanal.
> 🎨 Desbloquea reversos y mesas espectaculares… **¡todo se gana jugando!**
>
> Juega contra la máquina en 3 dificultades o en modo entrenamiento. Cartas nítidas en cualquier pantalla,
> con sonidos y voces divertidas. ¡Gratis y hecho con cariño en el Perú! 🇵🇪

---

## ❗ Resumen honesto de lo que falta (de tu lado)

1. Crear la cuenta de **Play Developer** (US$ 25) y la de **AdMob** (gratis).
2. Pasarme los **3 IDs de AdMob** por el panel seguro.
3. La **clave de firma** (te ayudo).
4. La **prueba cerrada de 14 días** que exige Google a cuentas nuevas.

Cuando tengas las cuentas, me avisas y seguimos. ¡Lo dejamos encaminado, socio! 🚀
