@echo off
chcp 65001 >nul
title ShortForge / ProfeTok - Blindaje (arranque automatico)
cd /d "%~dp0"
echo.
echo   ====================================================================
echo    🛡️  BLINDAJE DE SHORTFORGE / PROFETOK
echo   ====================================================================
echo.
echo    Esto hace que el servidor ARRANQUE SOLO cada vez que enciendas o
echo    reinicies la PC (al iniciar sesion con tu usuario). Asi, si Windows
echo    se reinicia por una actualizacion, ProfeTok vuelve solo.
echo.
echo    Solo necesitas correr esto UNA VEZ.
echo.
echo   --------------------------------------------------------------------
echo.

rem Registra una tarea programada que abre start.bat al iniciar sesion.
schtasks /Create /TN "ShortForge" /TR "\"%~dp0start.bat\"" /SC ONLOGON /RL HIGHEST /F >nul 2>nul
if errorlevel 1 (
  echo    [!] No se pudo crear la tarea automatica.
  echo        Cierra esta ventana, haz CLIC DERECHO en "blindaje.bat"
  echo        y elige  "Ejecutar como administrador".
  echo.
  pause
  exit /b 1
)

echo    ✅ LISTO. ShortForge arrancara solo al iniciar sesion en Windows.
echo.
echo    - Si reinicias la PC, al entrar con tu usuario se abre solo.
echo    - Para que funcione 24/7 sin que nadie entre, activa el inicio de
echo      sesion automatico de Windows (netplwiz - quitar la casilla de
echo      "Los usuarios deben escribir su nombre y contrasena").
echo.
echo    Para quitar el arranque automatico algun dia:
echo        schtasks /Delete /TN "ShortForge" /F
echo.
echo   --------------------------------------------------------------------
echo    Puedes cerrar esta ventana. (Para abrir el servidor ahora mismo sin
echo    reiniciar, abre "start.bat" como siempre.)
echo.
pause
