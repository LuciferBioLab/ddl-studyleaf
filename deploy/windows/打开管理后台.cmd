@echo off
cd /d "%~dp0..\.." || exit /b 1
py -3 -B -X utf8 -m tools.admin.admin
if errorlevel 1 pause
