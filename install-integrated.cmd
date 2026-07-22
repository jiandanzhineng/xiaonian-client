@echo off
chcp 65001 >nul
setlocal EnableExtensions

set "ROOT_DIR=%~dp0"
cd /d "%ROOT_DIR%"

echo.
echo   ST IoT Bridge · 集成安装
echo   -------------------------------------
echo   一次装完：酒馆插件 + 本机控制终端
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo   X 未检测到 Node.js。请先安装 Node.js 18 或更高版本后重试。
  echo.
  pause
  exit /b 1
)

for /f "tokens=1,2 delims=v." %%a in ('node -v') do (
  set "NODE_MAJOR=%%a"
)
if %NODE_MAJOR% LSS 18 (
  echo   X Node.js 版本过低。需要 18 或更高版本，当前：v%NODE_MAJOR%
  echo.
  pause
  exit /b 1
)

REM 1. 装酒馆插件
echo.
echo   [1/3] 装酒馆插件
echo   -------------------------------------
echo   找不到 SillyTavern 目录时会提示粘贴。可直接关窗后续再装。
echo.
call node "%ROOT_DIR%scripts\install-plugin.js" %*
if errorlevel 1 echo   (酒馆插件未装，可稍后重试)

REM 2. 装控制终端
echo.
echo   [2/3] 装本机控制终端
echo   -------------------------------------
if exist "integrations\control-panel\backend" (
  echo   -^> 后端依赖
  call npm --prefix "integrations\control-panel\backend" install --omit=dev
)
if exist "integrations\control-panel\frontend" (
  echo   -^> 前端依赖
  call npm --prefix "integrations\control-panel\frontend" install
  echo   -^> 构建前端（首次较慢，约 30-60 秒）
  call npm --prefix "integrations\control-panel\frontend" run build
)

REM 3. 完成
echo.
echo   [3/3] 集成安装完成
echo.
echo   启动控制终端
echo   -------------------------------------
echo     cd integrations\control-panel
echo     npm run dev:all          :: 开发模式
echo     npm run electron:dev     :: 桌面端（推荐）
echo.
echo   控制终端默认地址：http://127.0.0.1:5278
echo   在「设备接入」页完成设备配对即可使用。
echo.
echo   启动酒馆：正常启动 SillyTavern，主聊天页会出现真机 HUD。
echo.
echo   单独装插件（备选，不装控制终端）：双击 install-windows.cmd
echo.
pause
endlocal
