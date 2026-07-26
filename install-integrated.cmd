@echo off
chcp 65001 >nul
setlocal
set "ROOT_DIR=%~dp0"
set "IS_HELP=0"
if /I "%~1"=="--help" set "IS_HELP=1"
if /I "%~1"=="-h" set "IS_HELP=1"

echo.
echo   ST IoT Bridge - 一键安装
echo   酒馆插件、本机控制终端与运行环境将由同一安装器完成。
echo.

call powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%ROOT_DIR%install-windows.ps1" %*
set "STATUS=%ERRORLEVEL%"
echo.
if not "%STATUS%"=="0" (
  echo   安装未完成。上方最后一个失败步骤就是需要修复的位置。
)
pause
exit /b %STATUS%
