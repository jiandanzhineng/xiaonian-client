$ErrorActionPreference = 'Stop'
$rootDir = Split-Path -Parent $MyInvocation.MyCommand.Path

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
    Write-Host ''
    Write-Host '未检测到 Node.js。请先安装 Node.js 20 或更高版本，再重新运行本文件。' -ForegroundColor Yellow
    Read-Host '按回车键关闭'
    exit 1
}

try {
    & node (Join-Path $rootDir 'scripts\install-plugin.js') @args
    if ($LASTEXITCODE -ne 0) {
        throw "安装器退出代码：$LASTEXITCODE"
    }
    Write-Host ''
    Write-Host '安装已完成。重启 SillyTavern 后，在控制终端打开“使用指南”继续。' -ForegroundColor Green
} catch {
    Write-Host ''
    Write-Host "安装未完成：$($_.Exception.Message)" -ForegroundColor Red
    exit 1
}
