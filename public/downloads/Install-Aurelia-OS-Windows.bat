@echo off
setlocal
title Aurelia OS — Windows Desktop App Installer

echo.
echo  =========================================================
echo   Aurelia OS — Standalone Windows Desktop App Installer
echo  =========================================================
echo.

set "APP_URL=https://my-personal-os.cloud.run"
set "BROWSER="

if exist "%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe" set "BROWSER=%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe"
if exist "%ProgramFiles%\Microsoft\Edge\Application\msedge.exe" set "BROWSER=%ProgramFiles%\Microsoft\Edge\Application\msedge.exe"
if exist "%ProgramFiles%\Google\Chrome\Application\chrome.exe" set "BROWSER=%ProgramFiles%\Google\Chrome\Application\chrome.exe"
if exist "%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe" set "BROWSER=%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe"

if "%BROWSER%"=="" (
  echo [!] Neither Google Chrome nor Microsoft Edge was found in standard paths.
  echo Opening %APP_URL% in your default browser instead...
  start "" "%APP_URL%"
  pause
  exit /b 0
)

echo [1/2] Creating standalone Aurelia OS Desktop and Start Menu shortcuts (no browser tabs)...

powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$WshShell = New-Object -ComObject WScript.Shell; " ^
  "$DesktopPath = [Environment]::GetFolderPath('Desktop'); " ^
  "$StartPath = Join-Path $env:APPDATA 'Microsoft\Windows\Start Menu\Programs'; " ^
  "foreach ($dir in @($DesktopPath, $StartPath)) { " ^
  "  $s = $WshShell.CreateShortcut((Join-Path $dir 'Aurelia OS.lnk')); " ^
  "  $s.TargetPath = '%BROWSER%'; " ^
  "  $s.Arguments = '--app=%APP_URL% --new-window'; " ^
  "  $s.Description = 'Aurelia OS — Standalone Desktop Command Center'; " ^
  "  $s.Save(); " ^
  "}"

echo [2/2] Launching Aurelia OS Desktop App...
start "" "%BROWSER%" --app="%APP_URL%" --new-window

echo.
echo  DONE! You can now launch "Aurelia OS" directly from your Desktop or Start Menu
echo  (or right-click its taskbar icon and choose "Pin to taskbar").
echo.
timeout /t 4 >nul
endlocal
