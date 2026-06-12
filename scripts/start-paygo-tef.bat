@echo off
setlocal

set APP_DIR=%~dp0
cd /d "%APP_DIR%"

if "%PORT%"=="" set PORT=5177
if "%PAYGO_DLL_PATH%"=="" set PAYGO_DLL_PATH=C:\Program Files (x86)\PayGo\PGWebLib\x64\PGWebLib.dll
if "%PAYGO_WORKING_DIR%"=="" set PAYGO_WORKING_DIR=C:\Program Files (x86)\PayGo\PGWebLib\x64

echo PayGo TEF PinPad iniciado em http://localhost:%PORT%
echo.
node dist\server\index.js

endlocal
