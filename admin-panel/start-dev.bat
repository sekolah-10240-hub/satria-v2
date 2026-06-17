@echo off
echo ========================================
echo   SATRIA Admin Panel - Dev Server
echo ========================================
cd /d "%~dp0"
set PATH=C:\Program Files\nodejs;%PATH%
echo Memulakan server di http://localhost:3000
npm run dev
