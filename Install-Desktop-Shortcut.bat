@echo off
title Install GPT Service Lite Desktop Shortcut
cd /d "%~dp0"

echo ========================================================
echo       GPT Service Lite - Desktop Shortcut Installer
echo ========================================================
echo.

powershell -NoProfile -ExecutionPolicy Bypass -Command "$ws = New-Object -ComObject WScript.Shell; $desktop = [Environment]::GetFolderPath('Desktop'); $s = $ws.CreateShortcut((Join-Path $desktop 'GPT Service Lite.lnk')); $s.TargetPath = 'wscript.exe'; $s.Arguments = '\"%~dp0Launch-App.vbs\"'; $s.WorkingDirectory = '%~dp0'; $s.Description = 'GPT Service Lite Desktop Application'; $s.Save();"

echo Shortcut created on your Desktop!
echo You can now launch GPT Service Lite directly from your Desktop icon.
echo.
pause
