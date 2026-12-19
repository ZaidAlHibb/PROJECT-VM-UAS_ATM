@echo off
setlocal
set "U=%~1"
if "%U%"=="" set "U=atm"
net session >nul 2>&1 || (echo Jalankan sebagai Administrator. & exit /b 1)
echo Membuka kunci kiosk untuk akun "%U%" (akun itu harus sudah sign out)...
reg load HKU\BRSKTMP "C:\Users\%U%\NTUSER.DAT" >nul 2>&1 || (echo Gagal memuat profil. Pastikan akun %U% sudah sign out. & exit /b 1)
reg delete "HKU\BRSKTMP\Software\Microsoft\Windows NT\CurrentVersion\Winlogon" /v Shell /f >nul 2>&1
reg delete "HKU\BRSKTMP\Software\Microsoft\Windows\CurrentVersion\Policies\System" /v DisableTaskMgr /f >nul 2>&1
reg delete "HKU\BRSKTMP\Software\Microsoft\Windows\CurrentVersion\Policies\System" /v DisableLockWorkstation /f >nul 2>&1
reg delete "HKU\BRSKTMP\Software\Microsoft\Windows\CurrentVersion\Policies\System" /v DisableChangePassword /f >nul 2>&1
timeout /t 2 >nul
reg unload HKU\BRSKTMP >nul 2>&1
echo Selesai. Akun %U% kembali memakai desktop Windows biasa.
