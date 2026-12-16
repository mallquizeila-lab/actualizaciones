# ✅ Guía para activar lo que falta (3 cosas, todas con panel ya listo)

Socio: el **código ya está hecho**. Lo que queda son 3 activaciones que **solo tú puedes hacer** porque
necesitan **tus** llaves/cuentas. Nunca me pases claves por el chat: todas se pegan en los paneles de ProfeTok,
que ya guardan todo **cifrado en tu servidor** y nunca muestran la clave completa.

Las tres son **gratis** para empezar. Hazlas en este orden (de más útil a menos urgente).

---

## 1) 📧 Correo (avisos a familias + campañas a docentes) — ~10 min

**Para qué:** que salgan los correos de tareas, reuniones, comunicados, recuperación de contraseña y las
campañas de marketing a docentes. Hoy están "Sin configurar".

**Dónde:** Panel del dueño → tarjeta **«📧 Correos y email marketing»**.

**Pasos (recomendado Brevo, gratis 300 correos/día):**
1. Entra a **brevo.com** y crea tu cuenta.
2. Verifica tu **remitente** (ej. `hola@libretin.pe` o el correo de tu dominio).
3. En Brevo: **SMTP & API → API Keys → crear una API key** y cópiala.
4. En el panel de ProfeTok pega: **Proveedor = Brevo**, **Correo remitente** (el verificado),
   **Nombre del remitente**, y la **API key**.
5. Llena **«Dirección pública de ProfeTok»** con tu dominio real (ej. `https://libretin.pe`).
   ⚠️ Importante: sin esto los enlaces de los correos (recuperar contraseña, ver tarea) no salen bien.
6. Toca **«📨 Guardar y enviarme una prueba»** y revisa tu correo (y la carpeta de spam).

**Alternativa SMTP** (si prefieres Gmail o tu dominio, puerto 465): abre «Datos SMTP» y pon servidor,
puerto, usuario y **contraseña de aplicación** (en Gmail: una "contraseña de aplicación", no tu clave normal).
Para miles de docentes conviene Amazon SES (≈ US$ 0.10 por cada 1 000 correos).

---

## 2) 🤖 IA gratis de Gemini (Libretín + Herramientas TIC + imágenes) — ~2 min

**Para qué:** que Libretín responda y que las herramientas generen fichas/imágenes usando **tu cupo gratis**
de Google, sin gastar las consultas de tu plan. Cada docente puede conectar la suya.

**Dónde:** menú **«Mi asistente»** (`#/asistente`) → tarjeta **«Conecta tu propia IA (gratis)»**.

**Pasos:**
1. Abre **aistudio.google.com/apikey** con tu cuenta de Google (gratis).
2. **«Crear clave de API»** → acepta → **copia** la clave (empieza con `AIza…`).
3. Pégala en el formulario, elige el modelo y toca **Conectar**.
4. (Opcional) Toca **«🔍 Probar»** para confirmar que quedó.

**Privacidad (Ley 29733):** a la IA **nunca** se le envían apellidos ni datos de alumnos, solo contenido
pedagógico. La clave queda **cifrada** en tu servidor.

---

## 3) 🔐 Entrar con Google (login de 1 clic para docentes) — ~5 min

**Para qué:** que los docentes entren/se registren con un clic usando su cuenta de Google. Es opcional y gratis.

**Dónde:** Panel del dueño → tarjeta **«🔐 Entrar con Google»**.

**Pasos:**
1. Entra a **console.cloud.google.com** con tu cuenta.
2. Crea un proyecto → **«APIs y servicios» → «Credenciales» → «Crear credenciales» → «ID de cliente de OAuth»**.
3. Tipo: **Aplicación web**.
4. En **«Orígenes de JavaScript autorizados»** pon la dirección real de ProfeTok (ej. `https://libretin.pe`).
5. Copia el **ID de cliente** (termina en `.apps.googleusercontent.com`) y pégalo en el panel. **No es secreto.**
6. Guarda. (Déjalo vacío si quieres desactivar el botón.)

---

## Lo que YA quedó hecho por código (no necesitas tocar nada)

- **📴 Modo sin internet (9.162.0):** asistencia y notas se guardan en el dispositivo y se sincronizan solas
  al volver la señal. Aparece un aviso flotante «⏳ N cambios sin sincronizar». Nada de datos de alumnos
  queda en caché (dispositivos compartidos del colegio).
- Recuperación de contraseña, correo de bienvenida y enlaces de reseteo que da el director: **ya existen**
  en el código. Solo dependen de que el punto **1 (Correo)** esté activo.
- Acceso sin correo para familias, trimestres/semestres, libreta jerárquica, cohortes y export SIAGIE con
  subcursos: **ya funcionan**.

> Tip: cuando tengas el dominio final, revisa que **«Dirección pública de ProfeTok»** (punto 1) y los
> **orígenes autorizados** de Google (punto 3) usen exactamente esa dirección (con `https://`).
