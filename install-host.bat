@echo off
setlocal EnableDelayedExpansion

echo ===================================================
echo   Favorites to Chrome - Native Host Installer
echo ===================================================
echo.

:: ---------------------------------------------------------------------------
:: 1. Prompt for the extension ID
:: ---------------------------------------------------------------------------
set /p "EXT_ID=Enter your extension ID (from chrome://extensions): "

if "%EXT_ID%"=="" (
    echo.
    echo ERROR: Extension ID is required.
    echo Load the extension first, then copy the ID shown on the extension card.
    pause
    exit /b 1
)

:: ---------------------------------------------------------------------------
:: 2. Resolve paths
:: ---------------------------------------------------------------------------
set "HOST_NAME=com.favoritestochrome.reader"
set "SCRIPT_DIR=%~dp0"
set "BAT_PATH=%SCRIPT_DIR%host\favorites_reader.bat"
set "MANIFEST_PATH=%SCRIPT_DIR%host\%HOST_NAME%.json"

:: Escape backslashes for the JSON file.
set "BAT_ESC=%BAT_PATH:\=\\%"

:: ---------------------------------------------------------------------------
:: 3. Write the native messaging host manifest
:: ---------------------------------------------------------------------------
(
echo {
echo   "name": "%HOST_NAME%",
echo   "description": "Reads Internet Explorer favorites for the Favorites to Chrome extension",
echo   "path": "%BAT_ESC%",
echo   "type": "stdio",
echo   "allowed_origins": [
echo     "chrome-extension://%EXT_ID%/"
echo   ]
echo }
) > "%MANIFEST_PATH%"

echo Created manifest: %MANIFEST_PATH%
echo.

:: ---------------------------------------------------------------------------
:: 4. Register for Chromium-based browsers (user-level, no admin required)
:: ---------------------------------------------------------------------------
reg add "HKCU\Software\Google\Chrome\NativeMessagingHosts\%HOST_NAME%" /ve /t REG_SZ /d "%MANIFEST_PATH%" /f >nul 2>&1
echo Registered for Google Chrome.

reg add "HKCU\Software\Microsoft\Edge\NativeMessagingHosts\%HOST_NAME%" /ve /t REG_SZ /d "%MANIFEST_PATH%" /f >nul 2>&1
echo Registered for Microsoft Edge.

reg add "HKCU\Software\Chromium\NativeMessagingHosts\%HOST_NAME%" /ve /t REG_SZ /d "%MANIFEST_PATH%" /f >nul 2>&1
echo Registered for Chromium.

echo.
echo ===================================================
echo   Installation complete!
echo   Please restart your browser for changes to apply.
echo ===================================================
echo.
pause
