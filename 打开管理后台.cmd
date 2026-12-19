@echo off
cd /d "%~dp0"
py -3 -B -X utf8 "%~dp0tools\admin.py"
if errorlevel 1 pause
