$ErrorActionPreference = 'Stop'
$rootDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$isHelp = $args -contains '--help' -or $args -contains '-h'
if ($args -contains '--require-offline') {
    $env:ST_IOT_REQUIRE_OFFLINE = '1'
    $env:ST_IOT_DISABLE_MIRRORS = '1'
}

try {
    $nodeExe = & (Join-Path $rootDir 'scripts\bootstrap-node-windows.ps1') -PrintPath
    if (-not $nodeExe) { throw 'Node.js 运行环境准备失败。' }
    & $nodeExe (Join-Path $rootDir 'scripts\install-plugin.js') @args
    if ($LASTEXITCODE -ne 0) {
        throw "安装器退出代码：$LASTEXITCODE"
    }
    if (-not $isHelp) {
        Write-Host ''
        Write-Host '一键安装流程执行完成；请按上方步骤继续首次接入。' -ForegroundColor Green
    }
} catch {
    Write-Host ''
    Write-Host "安装未完成：$($_.Exception.Message)" -ForegroundColor Red
    exit 1
}
