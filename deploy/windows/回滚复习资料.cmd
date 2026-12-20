@echo off
cd /d "%~dp0..\.." || exit /b 1
py -3 -B -X utf8 -m tools.admin.manage_books --rollback
if errorlevel 1 pause
