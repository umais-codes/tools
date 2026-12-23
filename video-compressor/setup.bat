@echo off
title Media Tools - setup
cd /d "%~dp0"
echo This downloads what the image tools need, about 550 MB. It is needed only once.
echo.
rem --ignore-scripts: these packages work without running anything of their own during installation.
call npm ci --omit=dev --ignore-scripts --no-audit --no-fund
if %errorlevel% neq 0 goto failed
node setup.js
if %errorlevel% neq 0 goto failed
echo.
echo Setup is finished. You can start the app now. If it is already open, reload its window.
pause
exit /b

:failed
echo.
echo Setup did not finish. The message above shows the reason. The video compressor still works.
pause
exit /b 1
