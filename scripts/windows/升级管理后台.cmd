@echo off
setlocal
cd /d "%~dp0..\.." || exit /b 1
chcp 65001 >nul
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0..\..\start.ps1" 12
pause
exit /b
