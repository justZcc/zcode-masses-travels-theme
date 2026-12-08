@echo off
chcp 65001 >nul
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 goto nonode
echo.
echo Installing the Masses' Travels theme into ZCode.
echo A full backup of app.asar is made before anything is written.
echo If ZCode is still in the tray, this window waits until you quit it.
echo.
node "plugin\bin\zcode-mt.mjs" wait
if errorlevel 1 goto failed
echo.
echo Done. Reopen ZCode.
pause
exit /b 0
:nonode
echo node.exe was not found. Install Node.js or add it to PATH.
pause
exit /b 1
:failed
echo Installation did not complete. Read the message above.
pause
exit /b 1
