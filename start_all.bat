@echo off
title Mellow Cafe - Launcher
echo ===================================================
echo   Starting Mellow Cafe Discord Bot + Web Server
echo ===================================================
echo.

echo [1/2] Launching Discord Activity Bot (Port 8253)...
start "Mellow Discord Bot" cmd /k "cd /d "%~dp0bot" && node bot.js"

echo [2/2] Launching Mellow Cafe Website (Vite Dev Server)...
start "Mellow Cafe Web" cmd /k "cd /d "%~dp0" && npm run dev"

echo.
echo ===================================================
echo  Both servers launched successfully!
echo   Website:  http://localhost:5173
echo   Bot API:  http://localhost:8253
echo ===================================================
echo.
timeout /t 5
