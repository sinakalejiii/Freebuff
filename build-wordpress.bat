@echo off
chcp 65001 >nul
title ساخت افزونه وردپرس — سینا فاکتور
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
echo   ساخت بسته وردپرس...
node scripts\make-release.mjs wordpress
if errorlevel 1 goto fail

echo.
echo   ✓ فایل خروجی: release\sinafactor-wordpress.zip
echo.
echo   مراحل نصب در وردپرس:
echo     1) پیشخوان وردپرس - افزونه‌ها - افزودن - بارگذاری افزونه
echo     2) فایل زیپ را انتخاب و نصب کنید، سپس فعال کنید
echo     3) در تنظیمات - سینا فاکتور، آدرس API بک‌اند را وارد کنید
echo     4) شورت‌کد [sina_factor] را در یک برگه قرار دهید
echo.
start "" release
pause
exit /b 0

:fail
echo.
echo   ساخت خروجی ناموفق بود. متن خطا در بالا را بررسی کنید.
pause
exit /b 1
