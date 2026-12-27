@echo off
cd /d "%~dp0"
where node >nul 2>nul && goto :cai
if exist "%ProgramFiles%\nodejs\node.exe" goto :path
echo Chua co Node.js, dang tu cai...
winget install -e --id OpenJS.NodeJS.LTS --accept-package-agreements --accept-source-agreements
if not exist "%ProgramFiles%\nodejs\node.exe" (echo Khong tu cai duoc. Tai Node.js LTS tai https://nodejs.org roi chay lai. & pause & exit /b 1)
:path
set "PATH=%ProgramFiles%\nodejs;%PATH%"
:cai
call npm install
if errorlevel 1 (echo Cai dat that bai. & pause & exit /b 1)
call npm install --omit=dev --prefix external\bar\TikTokBridge
if errorlevel 1 (echo Cai dat game Di bar that bai. & pause & exit /b 1)
echo Cai dat xong. Chay chay.bat de mo app.
pause
