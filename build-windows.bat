@echo off
chcp 65001 >nul
title ساخت نسخه ویندوز — سینا فاکتور
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo   Node.js نصب نیست. از https://nodejs.org نسخه 24 را نصب کنید.
  echo.
  pause
  exit /b 1
)

if not exist node_modules (
  echo.
  echo   نصب وابستگی‌ها...
  call npm install
  if errorlevel 1 goto fail
)

echo.
echo   ساخت خروجی ویندوز...
node scripts\make-release.mjs windows
if errorlevel 1 goto fail

echo.
echo   ✓ فایل خروجی ساخته شد: release\sinafactor-windows.zip
echo   آن را از حالت فشرده خارج کنید و روی start.bat دوبار کلیک کنید.
echo.
start "" release
pause
exit /b 0

:fail
echo.
echo   ساخت خروجی ناموفق بود. متن خطا در بالا را بررسی کنید.
pause
exit /b 1
