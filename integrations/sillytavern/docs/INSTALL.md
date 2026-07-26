# 新手安装指南

本指南用于从完整项目安装酒馆插件和本机控制终端。安装器会准备两部分运行环境，使用期间控制终端需要保持运行。

## 先准备

只需要取得本项目的完整安装文件夹。电脑没有 Node.js 20+ 时，安装入口会优先使用随包离线运行时，否则下载并校验固定版本；没有 SillyTavern 时也会优先使用随包离线本体，否则下载并校验固定的官方版本。不要把模型 API Key、Wi-Fi 密码或设备令牌写入安装脚本。

## macOS

双击项目根目录的 `install-macos.command`。脚本会准备 Node.js、SillyTavern、插件、控制终端和隔离 BLE Python 环境，把酒馆固定到 `8001`，保留 `8000`，并核对酒馆、插件和控制终端身份。

若 macOS 阻止首次打开，请在 Finder 中按住 Control 点击该文件，选择“打开”。若 SillyTavern 不在常见位置，可在终端运行：

```bash
node scripts/install-plugin.js --sillytavern-dir "/你的/SillyTavern/目录"
```

## Windows

双击项目根目录的 `install-windows.cmd`。它会以当前窗口临时允许的方式启动安装器，不会修改系统的 PowerShell 执行策略。Windows 当前支持 MQTT 设备接入；本机 BLE 尚未交付，安装器会明确提示而不会把 BLE 写成完成。

也可以右键 `install-windows.ps1`，选择“使用 PowerShell 运行”。若需要手动运行：

```powershell
powershell -ExecutionPolicy Bypass -File .\install-windows.ps1
```

如果希望直接指定目录，可运行：

```powershell
node .\scripts\install-plugin.js --sillytavern-dir "C:\你的\SillyTavern\目录"
```

## 安装后

重启 SillyTavern，在已启动的控制终端“设备接入”确认设备在线：macOS 可使用 BLE 或 MQTT，Windows 当前使用 MQTT。随后完成模型配置和低风险联调，再返回酒馆主聊天页使用 HUD。

若安装失败，先阅读最后一条明确提示。Node.js 未通过预检时，安装器不会修改酒馆文件；依赖安装失败时会恢复原依赖与插件托管文件，请检查网络、磁盘空间和目录权限后直接重新运行安装器。
