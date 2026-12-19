@echo off
setlocal
cd /d "%~dp0"
net localgroup Administrators | findstr /x /i "%USERNAME%" >nul
if not errorlevel 1 (
  echo AKUN "%USERNAME%" ADALAH ADMINISTRATOR. Jangan dikunci.
  echo Login sebagai akun standar (misal: atm), lalu jalankan skrip ini lagi.
  exit /b 1
)
echo Mengunci akun "%USERNAME%" ke aplikasi ATM BRSK...
set "POL=HKCU\Software\Microsoft\Windows\CurrentVersion\Policies\System"
reg add "%POL%" /v DisableTaskMgr /t REG_DWORD /d 1 /f >nul
reg add "%POL%" /v DisableLockWorkstation /t REG_DWORD /d 1 /f >nul
reg add "%POL%" /v DisableChangePassword /t REG_DWORD /d 1 /f >nul
reg add "HKCU\Control Panel\Accessibility\StickyKeys" /v Flags /t REG_SZ /d 506 /f >nul
reg add "HKCU\Control Panel\Accessibility\Keyboard Response" /v Flags /t REG_SZ /d 122 /f >nul
reg add "HKCU\Control Panel\Accessibility\ToggleKeys" /v Flags /t REG_SZ /d 58 /f >nul
reg add "HKCU\Control Panel\Desktop" /v ScreenSaveActive /t REG_SZ /d 0 /f >nul
reg add "HKCU\Software\Microsoft\Windows\CurrentVersion\PushNotifications" /v ToastEnabled /t REG_DWORD /d 0 /f >nul
reg add "HKCU\Software\Microsoft\Windows NT\CurrentVersion\Winlogon" /v Shell /t REG_SZ /d "%~dp0start-atm.bat" /f >nul
echo.
echo Selesai. Sign out lalu login lagi (atau restart VM).
echo Setelah itu akun ini langsung membuka layar ATM terkunci.
echo Untuk membuka kunci: login sebagai admin, jalankan kiosk-off.bat.
