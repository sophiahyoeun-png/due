@echo off
title Publish Due
cd /d "%~dp0"
where node >nul 2>nul || (echo Node.js is not installed. Get it from https://nodejs.org & pause & exit /b 1)
node scripts\publish.mjs
echo.
pause
