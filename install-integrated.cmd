@echo off
chcp 65001 >nul
setlocal
set "ROOT_DIR=%~dp0"

echo.
echo   ST IoT Bridge - 一键安装
echo   酒馆插件、本机控制终端与运行环境将由同一安装器完成。
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo   未检测到 Node.js。请先安装 Node.js 20 或更高版本后重试。
  pause
  exit /b 1
)

call node "%ROOT_DIR%scripts\install-plugin.js" %*
set "STATUS=%ERRORLEVEL%"
echo.
if "%STATUS%"=="0" (
  echo   安装与运行环境检查已完成。请启动或重启酒馆，再打开控制终端完成低强度联调。
) else (
  echo   安装未完成。上方最后一个失败步骤就是需要修复的位置。
)
pause
exit /b %STATUS%
