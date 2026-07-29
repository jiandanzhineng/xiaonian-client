# 新手安装指南

本指南用于从完整项目安装 SillyTavern、酒馆插件和本机控制终端。安装器会优先复用电脑上已有的有效酒馆；没有时准备固定版本的官方酒馆，再部署插件与控制终端。使用期间控制终端需要保持运行。

> 从来没用过终端、不确定电脑上有没有 Node.js？请看 [INSTALL-FIRST-TIME.md](INSTALL-FIRST-TIME.md)，那份从"什么是终端"讲起，并包含酒馆打不开时的分步排查。本文假设你已具备基本的终端与路径操作能力。

## 先准备

只需要先取得本项目的完整安装文件夹。电脑没有 Node.js 20+ 时，macOS 与 Windows 入口会优先使用随包离线运行时，否则下载并校验固定的官方 Node.js；没有 SillyTavern 时也会优先使用随包离线本体，否则下载并校验固定的官方 `1.18.0`。不要把模型 API Key、Wi-Fi 密码或设备令牌写入安装脚本。

安装器按“随包离线资源、用户指定来源、当前系统来源、国内备用来源”的顺序准备依赖。Node 官方源失败后会尝试 npmmirror，并继续使用同一个固定 SHA-256；npm 失败后会在本次进程内尝试 npmmirror，Electron 二进制同步使用对应镜像；BLE Python 会优先读取随包 wheelhouse，最后尝试清华 PyPI 镜像。这些回退不会修改用户的全局 npm 或 pip 配置。

当前源码安装器仍可能联网获取 npm 与 BLE Python 依赖。完全断网可安装的签名 DMG/EXE 发行包和全依赖离线资源尚未交付，不能把“具有离线入口和镜像回退”描述成“当前已经全程无网安装”。

## macOS

双击项目根目录的 `install-macos.command`。脚本会依次准备 Node.js、SillyTavern、插件、控制终端和隔离 BLE Python 环境，把酒馆固定到 `8001`，保留 `8000`，并验证启动的网站确实是 SillyTavern、设备插件确实已加载。已有酒馆位于常见目录时会直接复用；不存在时默认安装到用户目录的 `SillyTavern-release`。

若 macOS 阻止首次打开，请在 Finder 中按住 Control 点击该文件，选择“打开”。若要指定已有酒馆目录，可在终端运行：

```bash
node scripts/install-plugin.js --sillytavern-dir "/你的/SillyTavern/目录"
```

## Windows

双击项目根目录的 `install-windows.cmd`。它会在当前窗口临时启动安装器，不会永久修改系统 PowerShell 执行策略。Windows 会准备酒馆、插件和控制终端，但当前设备接入仅支持 MQTT；本机 BLE 尚未交付，安装器会明确提示而不会把它写成完成。Windows 便携 Node 引导目前只有静态合约证据，正式发布前仍需在全新 Windows 机器实测。

也可以右键 `install-windows.ps1`，选择“使用 PowerShell 运行”。若需要手动运行：

```powershell
powershell -ExecutionPolicy Bypass -File .\install-windows.ps1
```

如果希望直接指定目录，可运行：

```powershell
node .\scripts\install-plugin.js --sillytavern-dir "C:\你的\SillyTavern\目录"
```

## 安装后

安装器会启动新安装的 SillyTavern；如果检测到酒馆原本就在运行，会要求重启一次以加载新的服务端插件。在控制终端“设备接入”确认设备在线：macOS 可使用 BLE 或 MQTT，Windows 当前使用 MQTT。随后完成模型配置和低风险联调，再返回酒馆原生聊天页使用 HUD。

若安装失败，先阅读最后一个明确阶段。下载中断可直接重新运行续传；本体完整性校验失败会拒绝解压；目标目录已有未知文件时不会覆盖。依赖安装失败时，检查网络、磁盘空间和目录权限后重新运行即可。需要手动指定本地酒馆本体包时使用 `--sillytavern-archive "/路径/SillyTavern-1.18.0.zip"`，安装包仍必须匹配内置 SHA-256。

发行文件夹可按以下位置附带离线资源；安装器只在内容存在且通过后续校验时使用：`offline/SillyTavern-1.18.0.zip`、`offline/node-v22.23.0-<平台>-<架构>.<格式>`、`offline/npm-cache[/<平台>-<架构>]`、`offline/electron-cache[/<平台>-<架构>]`、`offline/python-wheels[/<平台>-<架构>]`。自定义联网来源使用 `ST_IOT_NODE_URL`、`ST_IOT_SILLYTAVERN_URLS`、`ST_IOT_NPM_REGISTRIES`、`ST_IOT_ELECTRON_MIRROR`、`ST_IOT_PYPI_INDEX_URLS`；需要严格禁止内置镜像时设置 `ST_IOT_DISABLE_MIRRORS=1`。
