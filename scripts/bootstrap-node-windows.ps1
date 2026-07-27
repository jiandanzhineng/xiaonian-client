param(
    [switch]$PrintPath
)

$ErrorActionPreference = 'Stop'
$rootDir = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
$minimumMajor = 20
$nodeVersion = '22.23.0'
$runtimeDir = Join-Path $rootDir '.runtime\node'
$runtimeNode = Join-Path $runtimeDir 'node.exe'

function Test-UsableNode([string]$Candidate) {
    if (-not $Candidate -or -not (Test-Path -LiteralPath $Candidate -PathType Leaf)) { return $false }
    try {
        $major = [int](& $Candidate -p 'Number(process.versions.node.split(".")[0])' 2>$null)
        return $major -ge $minimumMajor
    } catch {
        return $false
    }
}

if ($env:ST_IOT_FORCE_PORTABLE_NODE -ne '1') {
    $systemNode = Get-Command node.exe -ErrorAction SilentlyContinue
    if ($systemNode -and (Test-UsableNode $systemNode.Source)) {
        Write-Output $systemNode.Source
        exit 0
    }
}
if (Test-UsableNode $runtimeNode) {
    Write-Output $runtimeNode
    exit 0
}

$architecture = [System.Runtime.InteropServices.RuntimeInformation]::OSArchitecture.ToString().ToLowerInvariant()
switch ($architecture) {
    'arm64' {
        $archive = "node-v$nodeVersion-win-arm64.zip"
        $expectedHash = '8d540a7a1eeb3ff6681f516c47d786964b874acdaa4fd83338d6898bbb4f68a4'
        $archiveRoot = "node-v$nodeVersion-win-arm64"
    }
    'x64' {
        $archive = "node-v$nodeVersion-win-x64.zip"
        $expectedHash = '425a5bd68cc95e8eb16bcccd0a75081b48983fc6a26f67126bd4d6c7198231e8'
        $archiveRoot = "node-v$nodeVersion-win-x64"
    }
    default { throw "当前 Windows 架构暂不受便携 Node 引导支持：$architecture" }
}

function Test-ArchiveHash([string]$File) {
    if (-not (Test-Path -LiteralPath $File -PathType Leaf)) { return $false }
    return (Get-FileHash -LiteralPath $File -Algorithm SHA256).Hash.ToLowerInvariant() -eq $expectedHash
}

$cacheBase = if ($env:LOCALAPPDATA) { $env:LOCALAPPDATA } else { $env:TEMP }
$cacheDir = Join-Path $cacheBase 'ST-IoT-Bridge\downloads'
$cacheFile = Join-Path $cacheDir $archive
$archiveCandidates = @(
    (Join-Path $rootDir "offline\$archive"),
    (Join-Path $rootDir $archive)
)
if ($env:ST_IOT_REQUIRE_OFFLINE -ne '1') { $archiveCandidates += $cacheFile }
$selectedArchive = $archiveCandidates | Where-Object { Test-ArchiveHash $_ } | Select-Object -First 1

if (-not $selectedArchive) {
    if ($env:ST_IOT_REQUIRE_OFFLINE -eq '1') {
        throw '完整离线模式缺少或无法校验随包 Node.js 运行时，已拒绝联网下载。'
    }
    New-Item -ItemType Directory -Path $cacheDir -Force | Out-Null
    $partial = "$cacheFile.partial"
    Write-Host "正在准备本机运行环境 Node.js $nodeVersion..."

    $urls = @()
    if ($env:ST_IOT_NODE_URL) {
        $customUri = [Uri]$env:ST_IOT_NODE_URL
        $isLoopbackHttp = $customUri.Scheme -eq 'http' -and $customUri.IsLoopback
        if (($customUri.Scheme -ne 'https' -and -not $isLoopbackHttp) -or $customUri.UserInfo -or $customUri.Query -or $customUri.Fragment) {
            throw '自定义 Node.js 下载地址必须使用 HTTPS，且不能包含账号、密码、查询参数或片段。'
        }
        $urls += $customUri.AbsoluteUri
    }
    $urls += "https://nodejs.org/dist/v$nodeVersion/$archive"
    if ($env:ST_IOT_DISABLE_MIRRORS -ne '1') {
        $urls += "https://npmmirror.com/mirrors/node/v$nodeVersion/$archive"
    }

    $curl = Get-Command curl.exe -ErrorAction SilentlyContinue
    foreach ($url in ($urls | Select-Object -Unique)) {
        try {
            if ($curl) {
                & $curl.Source -L --fail --retry 2 --retry-all-errors --retry-delay 2 -C - -o $partial $url
                if ($LASTEXITCODE -ne 0) {
                    Remove-Item -LiteralPath $partial -Force -ErrorAction SilentlyContinue
                    & $curl.Source -L --fail --retry 2 --retry-all-errors --retry-delay 2 -o $partial $url
                    if ($LASTEXITCODE -ne 0) { continue }
                }
            } else {
                Invoke-WebRequest -Uri $url -OutFile $partial -UseBasicParsing
            }
            if (Test-ArchiveHash $partial) {
                Move-Item -LiteralPath $partial -Destination $cacheFile -Force
                $selectedArchive = $cacheFile
                break
            }
            Write-Warning '当前来源返回的 Node.js 文件未通过完整性校验，已拒绝使用。'
        } catch {
            Write-Warning '当前 Node.js 下载来源未完成，正在尝试下一来源。'
        } finally {
            if (-not $selectedArchive) { Remove-Item -LiteralPath $partial -Force -ErrorAction SilentlyContinue }
        }
    }
    if (-not $selectedArchive) {
        throw 'Node.js 运行环境下载未完成。请重新运行，或将固定版本离线包放入 offline 目录。'
    }
}

$archiveSnapshotDir = Join-Path ([System.IO.Path]::GetTempPath()) ('st-iot-node-archive-' + [Guid]::NewGuid().ToString('N'))
$archiveSnapshot = Join-Path $archiveSnapshotDir $archive
$stageDir = $null
try {
    New-Item -ItemType Directory -Path $archiveSnapshotDir -Force | Out-Null
    Copy-Item -LiteralPath $selectedArchive -Destination $archiveSnapshot -Force
    if (-not (Test-ArchiveHash $archiveSnapshot)) {
        throw 'Node.js 运行环境快照未通过二次完整性校验。'
    }

    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $zip = [System.IO.Compression.ZipFile]::OpenRead($archiveSnapshot)
    try {
        if ($zip.Entries.Count -eq 0) { throw 'Node.js 运行环境安装包为空。' }
        foreach ($entry in $zip.Entries) {
            $name = $entry.FullName.Replace('\', '/')
            if ($name.StartsWith('/') -or $name -match '^[A-Za-z]:' -or $name.Split('/') -contains '..') {
                throw "Node.js 运行环境包含不安全路径：$name"
            }
        }
    } finally {
        $zip.Dispose()
    }

    $runtimeParent = Split-Path -Parent $runtimeDir
    New-Item -ItemType Directory -Path $runtimeParent -Force | Out-Null
    $stageDir = Join-Path $runtimeParent ('.node-stage.' + [Guid]::NewGuid().ToString('N'))
    Expand-Archive -LiteralPath $archiveSnapshot -DestinationPath $stageDir -Force
    $extracted = Join-Path $stageDir $archiveRoot
    $extractedNode = Join-Path $extracted 'node.exe'
    if (-not (Test-UsableNode $extractedNode)) { throw '解压后的 Node.js 无法运行。' }
    if (Test-Path -LiteralPath $runtimeDir) {
        Move-Item -LiteralPath $runtimeDir -Destination "$runtimeDir.invalid.$([DateTimeOffset]::UtcNow.ToUnixTimeSeconds())"
    }
    Move-Item -LiteralPath $extracted -Destination $runtimeDir
} finally {
    if ($stageDir) { Remove-Item -LiteralPath $stageDir -Recurse -Force -ErrorAction SilentlyContinue }
    Remove-Item -LiteralPath $archiveSnapshotDir -Recurse -Force -ErrorAction SilentlyContinue
}

Write-Output $runtimeNode
