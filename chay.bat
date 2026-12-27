@echo off
cd /d "%~dp0"
if exist "%ProgramFiles%\nodejs\node.exe" set "PATH=%ProgramFiles%\nodejs;%PATH%"
if not exist node_modules\electron (echo Chua cai dat. Hay chay cai-dat.bat truoc. & pause & exit /b 1)
call npm run build
if errorlevel 1 (echo Dung app that bai. & pause & exit /b 1)
call npm start
