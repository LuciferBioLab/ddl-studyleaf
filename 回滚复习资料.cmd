@echo off
cd /d "%~dp0"
py -3 -B -X utf8 "%~dp0tools\manage_books.py" --rollback
if errorlevel 1 pause
