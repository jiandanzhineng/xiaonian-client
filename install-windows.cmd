@echo off
setlocal
set "ROOT_DIR=%~dp0"

powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%ROOT_DIR%install-windows.ps1" %*
set "STATUS=%ERRORLEVEL%"

if not "%STATUS%"=="0" (
  echo.
  echo 安装未完成。请查看上方提示后重试。
)

pause
exit /b %STATUS%
