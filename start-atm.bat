@echo off
cd /d "%~dp0"
start "" /min node server.js
timeout /t 4 >nul
:loop
"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe" --kiosk http://localhost:8080 --edge-kiosk-type=fullscreen --no-first-run --disable-features=msEdgeSignIn
timeout /t 2 >nul
goto loop
