@echo off
chcp 65001 >nul
title Arena Combat: 1 vs 1000

:: ─────────────────────────────────────────────────────────────
:: Auto-elevate to Administrator if not already elevated
:: ─────────────────────────────────────────────────────────────
net session >nul 2>&1
if %errorLevel% neq 0 (
    echo Membutuhkan akses Administrator untuk membuka firewall...
    powershell -Command "Start-Process -FilePath '%~f0' -Verb RunAs"
    exit /b
)

cd /d "%~dp0"

:: ─────────────────────────────────────────────────────────────
:: Buka Firewall Windows untuk port 3000
:: ─────────────────────────────────────────────────────────────
echo [1/3] Membuka port 3000 di Windows Firewall...
netsh advfirewall firewall delete rule name="Arena Combat Port 3000" >nul 2>&1
netsh advfirewall firewall add rule name="Arena Combat Port 3000" dir=in action=allow protocol=TCP localport=3000 >nul 2>&1
echo       SELESAI.

:: ─────────────────────────────────────────────────────────────
:: Matikan proses lama yang pakai port 3000 (jika ada)
:: ─────────────────────────────────────────────────────────────
echo [2/3] Membebaskan port 3000...
powershell -NoProfile -Command "$p=(Get-NetTCPConnection -LocalPort 3000 -State Listen -EA SilentlyContinue).OwningProcess; if($p){Stop-Process -Id $p -Force -EA SilentlyContinue; Write-Host '      Proses lama dimatikan (PID '$p').'}else{Write-Host '      Port sudah bebas.'}"

:: ─────────────────────────────────────────────────────────────
:: Jalankan server
:: ─────────────────────────────────────────────────────────────
echo [3/3] Menjalankan Server Arena Combat...
echo.
echo ================================================
echo  Buka browser di PC:   http://localhost:3000
echo  Setelah server muncul, buka /arena di browser
echo  HP scan QR Code atau buka URL /controller
echo ================================================
echo.
node server.js

echo.
echo Server berhenti. Tekan sembarang tombol untuk keluar.
pause >nul
