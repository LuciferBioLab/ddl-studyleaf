@echo off
setlocal
cd /d "%~dp0..\.." || exit /b 1
chcp 65001 >nul
call :py tools\manage_books.py --rollback
pause
exit /b
:py
if exist .venv\Scripts\python.exe (
  .venv\Scripts\python.exe -B -X utf8 %*
) else (
  py -3 -B -X utf8 %*
)
exit /b %errorlevel%
