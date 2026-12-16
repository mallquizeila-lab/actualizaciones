# 🔥 Prueba de humo — red de seguridad de la actualización

`humo.mjs` recorre el **camino principal** de ProfeTok con una base de datos
desechable (no toca tus datos ni llama a internet/IA) y avisa si algo básico se rompió.

## Correrla a mano

```
node aula/pruebas/humo.mjs
```

- Imprime **✅ TODO BIEN** y sale con **código 0** → es seguro actualizar.
- Imprime **❌ FALLÓ** y sale con **código 1** → **no** actualices; deja la versión anterior.

También funciona con `npm test` desde la carpeta `aula/`.

## Engancharla al actualizador del VPS (lo importante)

La idea: el actualizador debe correr la prueba **sobre la versión nueva ya descargada,
en una carpeta aparte**, y recién **copiar a producción y reiniciar si salió código 0**.
Así un bug de una versión nueva **nunca** llega a los docentes.

### Ejemplo en Windows (.bat / tarea programada)

```bat
REM 1) baja la versión nueva a una carpeta temporal (git pull / descarga) -> %NUEVA%
REM 2) corre la prueba de humo sobre esa carpeta nueva
cd /d %NUEVA%\aula
node pruebas\humo.mjs
if errorlevel 1 (
  echo La version nueva FALLO la prueba de humo. No se actualiza.
  exit /b 1
)
REM 3) solo si llegó aquí (codigo 0), recién publica:
REM    detener el servicio, copiar archivos a produccion, reiniciar el servicio.
```

### Ejemplo en bash (Linux)

```bash
cd "$NUEVA/aula"
if node pruebas/humo.mjs; then
  echo "OK: publicar la version nueva"
  # detener, copiar a produccion, reiniciar
else
  echo "FALLO la prueba de humo: NO actualizar"
  exit 1
fi
```

> Si el actualizador decide actualizar según `VERSION` + la primera línea de
> `NOVEDADES.txt`, mantén ese paso **después** de que la prueba de humo pase con código 0.

## Qué comprueba hoy

arranque del servidor · registro · sesión · crear aula (con sus cursos) · crear alumno ·
marcar asistencia · crear evaluación · poner una nota (y que quede guardada) ·
acceso de la familia · pantalla «Mi asistente» · que carguen app.js, centro.js, estilos.css, sw.js e index.html.

Cuando agregues algo central nuevo, suma un `paso(...)` aquí para que también quede protegido.
