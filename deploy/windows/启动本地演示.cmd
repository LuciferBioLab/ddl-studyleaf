@echo off
setlocal
cd /d "%~dp0..\.." || exit /b 1
where npm >nul 2>&1
if errorlevel 1 (
  echo Please install Node.js 24.11 or later with npm. See README.md.
  pause
  exit /b 1
)
if not exist "node_modules\@electric-sql\pglite\package.json" (
  echo First run: install dependencies from the project lockfile via npm.
  call npm ci --ignore-scripts --no-audit --no-fund
  if errorlevel 1 (
    pause
    exit /b 1
  )
)
call npm start
if errorlevel 1 pause
