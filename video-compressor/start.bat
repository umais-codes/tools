@echo off
title Video Compressor - keep this window open
cd /d "%~dp0"
node server.js --open
if %errorlevel% equ 0 exit /b

rem Something went wrong. This window may be minimized, so also show a message on the screen.
powershell -NoProfile -Command "[void](New-Object -ComObject WScript.Shell).Popup('Video Compressor is not running because of a problem. Open the black window in the taskbar to see the reason.', 0, 'Video Compressor', 4144)"
pause
