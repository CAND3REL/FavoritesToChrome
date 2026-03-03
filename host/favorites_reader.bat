@echo off
:: Favorites to Chrome - Native Messaging Host Launcher
:: Invokes the PowerShell script that reads IE favorites.
powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass -File "%~dp0favorites_reader.ps1"
