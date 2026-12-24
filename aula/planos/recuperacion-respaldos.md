# Respaldos y recuperación de ProfeTok (FASE 2)

**Fecha:** 24 dic 2026. Probado con datos ficticios (`aula/pruebas/respaldo.mjs`, 5/5).

## Qué respaldos existen hoy
1. **Local diario** (automático, en el VPS): `server.js` → `VACUUM INTO datos/respaldos/aula-AAAA-MM-DD.db`.
   Se guardan los **últimos 14 días**. Son copias sin cifrar DENTRO del mismo servidor.
2. **Nube cada 3 horas** (automático, si el dueño la configuró en el panel): `nube.js` →
   `VACUUM INTO` → gzip → **cifrado AES-256-GCM** con tu «clave de respaldo» → sube a un
   almacenamiento compatible con S3 (Cloudflare R2 / Backblaze B2 / Amazon S3). Se guardan
   los **últimos 30 días**. Ni el proveedor de la nube puede leer el contenido.
3. **Descarga manual** (panel del dueño → `/api/nube-descargar`): el mismo archivo cifrado,
   para guardarlo también en tu PC.

> La **clave de respaldo** NO se guarda con el archivo. Sin ella, nadie (ni tú) puede
> restaurar. Guárdala en un lugar seguro y aparte.

## Cómo restaurar (si el VPS se daña)
1. Consigue el archivo `*.db.gz.enc` (de la nube o de tu descarga manual).
2. En una PC con Node y una copia del proyecto:
   ```
   node restaurar.js ProfeTok-respaldo-AAAA-MM-DD.db.gz.enc "tu clave de respaldo" aula.db
   ```
   Si la clave es correcta, escribe `✅ Restaurado en aula.db`.
3. Apaga ProfeTok, reemplaza el `aula.db` de la carpeta de datos por el restaurado, y enciéndelo.
4. Verifica: entra, revisa que estén tus colegios, alumnos y notas.

## Recomendaciones (prioridad)
- **ALTA — Probar la restauración de verdad, una vez:** descarga el respaldo real del panel y
  restáuralo en tu PC siguiendo los pasos. Un respaldo no sirve hasta que se probó restaurarlo.
- **ALTA — Copia externa fuera del VPS:** el respaldo local (14 días) vive en el mismo servidor;
  si el disco muere, se pierde con él. La copia en la nube (R2/B2, 10 GB gratis) resuelve esto:
  conviene tenerla activa.
- **MEDIA — Guardar la «clave de respaldo» aparte** (gestor de contraseñas), nunca solo en el VPS.
- **MEDIA — 3-2-1:** 3 copias, 2 medios, 1 fuera del sitio. Hoy: local (VPS) + nube + descarga a PC.

## Estado de dependencias e infraestructura
- **Cero dependencias externas** (ni ProfeTok ni ShortForge usan librerías npm; solo Node nativo).
  No hay riesgo de supply-chain ni vulnerabilidades de paquetes. Nada que `npm audit` deba revisar.
- Node 22+ (usa `node:sqlite`, que el server activa con `--experimental-sqlite`).
- Git: historial limpio en `main`; cada actualización sube `VERSION` y nota en `NOVEDADES.txt`.

## Red de seguridad automática (barrera antes de desplegar)
`npm test` (en `aula/`) ahora corre las tres pruebas, con base desechable y datos ficticios:
- `humo.mjs` — el camino principal del docente funciona (16 comprobaciones).
- `aislamiento.mjs` — ninguna institución ve datos de otra (18 comprobaciones).
- `respaldo.mjs` — el respaldo cifrado se restaura y los datos quedan intactos (5 comprobaciones).
Si cualquiera falla, `npm test` sale con error y NO se debe desplegar.

## Pendiente (requiere tu acción o autorización)
- Confirmar que la nube de respaldos esté configurada en el panel (necesita credenciales de R2/B2;
  van en el panel o en el formulario seguro, nunca por chat). — Bloqueo si no está configurada.
- Decidir si quieres una segunda copia externa automática (otro bucket). — Requiere tu OK (posible gasto).
