@echo off
cd /d "%~dp0"
if exist "%ProgramFiles%\nodejs\node.exe" set "PATH=%ProgramFiles%\nodejs;%PATH%"
if not exist node_modules\electron (echo Chua cai dat. Hay chay cai-dat.bat truoc. & pause & exit /b 1)
call npm run dist
if errorlevel 1 (echo Dong goi that bai. & pause & exit /b 1)
echo File cai dat nam trong thu muc release
pause
