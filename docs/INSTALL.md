# 新手安装指南

本指南用于从完整项目安装酒馆插件和本机控制终端。安装器会准备两部分运行环境，使用期间控制终端需要保持运行。

## 先准备

安装前需要：已安装 SillyTavern、已安装 Node.js 18 或更高版本，以及已下载本项目完整文件夹。不要把模型 API Key、Wi-Fi 密码或设备令牌写入安装脚本。

## macOS

双击项目根目录的 `install-macos.command`。脚本会优先识别用户目录、文稿、桌面或下载目录中的 `SillyTavern-release` / `SillyTavern`，复制插件、启用服务端插件、安装插件与控制终端依赖、创建隔离的 BLE Python 环境，并启动控制终端。找不到酒馆目录时会提示粘贴。

若 macOS 阻止首次打开，请在 Finder 中按住 Control 点击该文件，选择“打开”。若 SillyTavern 不在常见位置，可在终端运行：

```bash
node scripts/install-plugin.js --sillytavern-dir "/你的/SillyTavern/目录"
```

## Windows

双击项目根目录的 `install-windows.cmd`。它会以当前窗口临时允许的方式启动安装器，不会修改系统的 PowerShell 执行策略。找不到 SillyTavern 时，粘贴其安装目录即可。

也可以右键 `install-windows.ps1`，选择“使用 PowerShell 运行”。若需要手动运行：

```powershell
powershell -ExecutionPolicy Bypass -File .\install-windows.ps1
```

如果希望直接指定目录，可运行：

```powershell
node .\scripts\install-plugin.js --sillytavern-dir "C:\你的\SillyTavern\目录"
```

## 安装后

重启 SillyTavern，在已启动的控制终端“设备接入”确认设备通过 BLE 或 MQTT 在线。随后在“使用指南”完成模型配置和低风险联调，再返回酒馆主聊天页使用真机 HUD。

若安装失败，确认 Node.js 版本后重新运行脚本。插件安装完成但依赖安装失败时，可以进入 SillyTavern 的 `plugins/st-iot-bridge` 目录执行 `npm ci --omit=dev`。
