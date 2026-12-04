@echo off
setlocal EnableExtensions
cd /d "%~dp0"

echo ==========================================
echo       SHADOW MARK STORE - Windows Build
echo ==========================================

where g++ >nul 2>nul
if errorlevel 1 (
  echo ERROR: g++ not found.
  echo Install MSYS2 UCRT64 and add C:\msys64\ucrt64\bin to PATH.
  pause
  exit /b 1
)

where pkg-config >nul 2>nul
if errorlevel 1 (
  echo ERROR: pkg-config not found.
  echo Open the MSYS2 UCRT64 terminal and install:
  echo pacman -S --needed mingw-w64-ucrt-x86_64-gcc mingw-w64-ucrt-x86_64-curl mingw-w64-ucrt-x86_64-pkgconf
  pause
  exit /b 1
)

pkg-config --exists libcurl
if errorlevel 1 (
  echo ERROR: libcurl development package not found.
  echo Install it from MSYS2 UCRT64:
  echo pacman -S --needed mingw-w64-ucrt-x86_64-curl
  pause
  exit /b 1
)

for /f "delims=" %%i in ('pkg-config --cflags --libs libcurl') do set "CURL_FLAGS=%%i"

echo.
echo Building server.cpp...
g++ -std=c++17 -O2 -Wall -Wextra -pthread server.cpp -o shadow_mark_server.exe %CURL_FLAGS% -lws2_32 -lbcrypt
if errorlevel 1 (
  echo.
  echo BUILD FAILED. Check the compiler errors above.
  pause
  exit /b 1
)

echo.
echo Build successful: shadow_mark_server.exe
echo Start it with: .\shadow_mark_server.exe
pause
