@echo off
setlocal

set "HOST_NAME=com.favoritestochrome.reader"

echo ===================================================
echo   Favorites to Chrome - Native Host Uninstaller
echo ===================================================
echo.

:: Remove registry entries.
reg delete "HKCU\Software\Google\Chrome\NativeMessagingHosts\%HOST_NAME%" /f >nul 2>&1
echo Removed Chrome registration.

reg delete "HKCU\Software\Microsoft\Edge\NativeMessagingHosts\%HOST_NAME%" /f >nul 2>&1
echo Removed Edge registration.

reg delete "HKCU\Software\Chromium\NativeMessagingHosts\%HOST_NAME%" /f >nul 2>&1
echo Removed Chromium registration.

:: Remove the generated manifest file.
set "SCRIPT_DIR=%~dp0"
del "%SCRIPT_DIR%host\%HOST_NAME%.json" 2>nul
echo Removed host manifest.

echo.
echo ===================================================
echo   Uninstallation complete.
echo ===================================================
echo.
pause
