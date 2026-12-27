# Cómo cambiar ProfeTok de SQLite (VPS) a Postgres (Supabase)

El motor (la app Node) sigue en el VPS. Solo la **base de datos** pasa a Supabase.
Todo esto está **probado** contra un Postgres real (83 comprobaciones + barrido de los 84 GET + copia de datos verificada).

> Mientras no hagas estos pasos, tu VPS sigue EXACTAMENTE igual (SQLite). Nada se activa solo.

## Antes de empezar (una vez)
1. En Supabase, en tu proyecto, aplica el esquema: el contenido de `01_esquema_postgres.sql`
   (ya lo validamos en tu proyecto `profetok-colegios`). Crea las 81 tablas.
2. Ten a mano los datos de conexión de Supabase (Settings → Database): host, puerto, base, usuario, contraseña.

## El cambio (en el VPS)
1. `npm install` dentro de `aula/` (instala el cliente `pg`; ya está en package.json).
2. Pon estas variables de entorno (en tu panel o `.env` del VPS), con los datos de Supabase:
   ```
   AULA_PG=1
   AULA_PG_HOST=db.xxxxx.supabase.co     (o el host del pooler)
   AULA_PG_PORT=5432                      (o 6543 si usas el pooler)
   AULA_PG_DB=postgres
   AULA_PG_USER=postgres
   AULA_PG_PASS=tu-contraseña-de-supabase
   AULA_PG_SSL=1
   ```
   La contraseña va en el panel/variables del VPS, **nunca por el chat**.
3. **Copia tus datos una sola vez** (con AULA_PG todavía SIN activar, o en una terminal aparte):
   ```
   node --experimental-sqlite aula/migracion/copiar_a_postgres.mjs
   ```
   Al final debe decir «✅ Todas las tablas coinciden en cantidad de filas».
4. Reinicia ProfeTok con `AULA_PG=1`. En el arranque verás en el log: `[ProfeTok] Base de datos: Postgres`.

## Si algo sale mal (retorno inmediato)
Quita `AULA_PG` (o ponlo en 0) y reinicia: ProfeTok vuelve a usar el SQLite del VPS **al instante**,
con todos tus datos intactos (el copiador NO borra el `aula.db`).

## Qué quedó probado
- Camino del docente, funciones de staff, aislamiento entre colegios, académico, estado del sistema.
- Los 84 endpoints de lectura (GET) responden sin error en Postgres.
- El copiador deja las mismas filas en ambos lados y las secuencias de `id` quedan al día
  (puedes seguir creando alumnos/notas sin choques).
