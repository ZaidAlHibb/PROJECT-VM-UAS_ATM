@echo off
cd /d "%~dp0"
echo Menghentikan server ATM yang sedang berjalan...
taskkill /f /im node.exe >nul 2>&1
git pull
call npm install --omit=dev
echo.
echo Update selesai. Restart VM agar versi baru aktif.
