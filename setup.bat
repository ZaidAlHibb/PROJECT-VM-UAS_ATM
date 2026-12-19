@echo off
setlocal
cd /d "%~dp0"
echo === Setup database ATM BRSK ===
set "MYSQL=C:\Program Files\MySQL\MySQL Server 8.0\bin\mysql.exe"
if not exist "%MYSQL%" set "MYSQL=mysql"
echo.
echo Gunakan huruf dan angka saja untuk password (tanpa spasi atau simbol).
set /p DBPASS=Password baru untuk user database "brsk": 
if "%DBPASS%"=="" (
  echo Password tidak boleh kosong.
  exit /b 1
)
(
echo CREATE DATABASE IF NOT EXISTS brsk_atm CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
echo CREATE USER IF NOT EXISTS 'brsk'@'localhost' IDENTIFIED BY '%DBPASS%';
echo CREATE USER IF NOT EXISTS 'brsk'@'127.0.0.1' IDENTIFIED BY '%DBPASS%';
echo ALTER USER 'brsk'@'localhost' IDENTIFIED BY '%DBPASS%';
echo ALTER USER 'brsk'@'127.0.0.1' IDENTIFIED BY '%DBPASS%';
echo GRANT ALL PRIVILEGES ON brsk_atm.* TO 'brsk'@'localhost';
echo GRANT ALL PRIVILEGES ON brsk_atm.* TO 'brsk'@'127.0.0.1';
echo FLUSH PRIVILEGES;
) > "%TEMP%\brsk-setup.sql"
echo.
echo Masukkan password ROOT MySQL saat diminta:
"%MYSQL%" -u root -p < "%TEMP%\brsk-setup.sql"
if errorlevel 1 (
  del "%TEMP%\brsk-setup.sql"
  echo GAGAL. Periksa password root dan pastikan service MySQL berjalan.
  exit /b 1
)
del "%TEMP%\brsk-setup.sql"
(
echo DB_HOST=127.0.0.1
echo DB_USER=brsk
echo DB_PASS=%DBPASS%
echo DB_NAME=brsk_atm
) > .env
echo.
echo Selesai. File .env dibuat. Jalankan: npm start
