@echo off
setlocal
cd /d "%~dp0..\.." || exit /b 1
chcp 65001 >nul
node "operators\node_modules\@cloudbase\cli\bin\tcb" login --flow device
pause
exit /b
