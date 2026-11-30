@echo off
title Stop GPT Service Lite
echo Stopping GPT Service Lite...
taskkill /f /im node.exe /fi "WINDOWTITLE eq GPT Service Lite*" >nul 2>&1
for /f "tokens=5" %%a in ('netstat -aon ^| findstr ":8099 "') do (
    taskkill /f /pid %%a >nul 2>&1
)
echo GPT Service Lite has been stopped.
timeout /t 2 >nul
exit
