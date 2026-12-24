@echo off
cd /d "%~dp0"
:start
node server.js
rem 0: stopped, 3: already running, 4: damaged data file, 9009: Node.js is not installed. Anything else is a crash, so start again.
if "%errorlevel%"=="0" goto end
if "%errorlevel%"=="3" goto end
if "%errorlevel%"=="4" goto end
if "%errorlevel%"=="9009" goto end
timeout /t 2 /nobreak >nul
goto start
:end
pause
