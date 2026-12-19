@echo off
cd /d "%~dp0"
set "EDGE=C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
if not exist "%EDGE%" set "EDGE=C:\Program Files\Microsoft\Edge\Application\msedge.exe"
echo Menjalankan server ATM BRSK...
start "" /min node server.js
:tunggu
curl -s -f -o nul http://localhost:8080/api/cards
if errorlevel 1 (
  echo Menunggu server dan database siap...
  timeout /t 2 >nul
  goto tunggu
)
:loop
"%EDGE%" --kiosk http://localhost:8080 --edge-kiosk-type=fullscreen --no-first-run --disable-features=msEdgeSignIn
timeout /t 2 >nul
goto loop
