# ST IoT Bridge 酒馆插件

`v1.1.20` | 本目录是可独立安装到 SillyTavern 的服务端插件和聊天页 UI 扩展。

它把支持 function calling 的角色模型连接到本机控制终端，不让浏览器或模型直接访问设备。服务端统一执行设备解析、权限、上限、冷却、自动停止、急停和审计；聊天页 HUD 负责显示真机状态和手动安全控制。

完整项目、控制终端源码、BLE/MQTT 接入和首次部署说明见仓库根目录 [README](../../README.md)。

## 安装

下载本目录所在的完整项目文件夹后，按系统双击对应安装器。入口会准备便携 Node.js，复用已有 SillyTavern；没有酒馆时会优先使用随包离线本体，否则下载固定版本并校验完整性。

macOS 使用 `install-macos.command`；Windows 使用 `install-windows.cmd`。安装器会查找常见的 SillyTavern 目录，找不到时提示输入目录路径。

macOS 当前支持 BLE 或 MQTT 设备接入；Windows 当前只支持 MQTT，本机 BLE 尚未交付，安装器不会把 Windows BLE 标成完成。完整无网签名发行包仍未交付，源码安装可能使用 npm、Electron 或 Python 依赖镜像。

安装脚本会复制服务端插件和 UI 扩展，初始化关闭状态的 `.env`，并启用 `enableServerPlugins: true`。重启 SillyTavern 后，先在插件设置中确认本机网关与设备状态，再返回主聊天页使用真机 HUD。完整说明见 [新手安装指南](docs/INSTALL.md)。

需要直接指定目录时，运行 `node scripts/install-plugin.js --sillytavern-dir "/你的/SillyTavern/目录"`。

## 使用前条件

控制终端必须已启动，且至少有一台设备通过 BLE 或 MQTT 显示为在线。设备 ID 可以在插件中指定；若仅有唯一匹配能力的在线设备，也可以自动解析。

模型必须支持 function calling。可在控制终端的“剧情模型”区域填写模型 API，也可以在 SillyTavern 原生连接设置中配置；无论使用哪种方式，最终都要确认工具调用已启用。

## 角色可调用工具

| 工具 | 作用 |
|---|---|
| `trigger_shock` / `stop_shock` | 电刺激的首选启动与停止工具 |
| `set_device_strength` / `stop_device_strength` | 震动或强度通道的定时输出与停止 |
| `set_device_reporting` | 变更设备上报频率 |
| `get_device_snapshot` | 读取设备在线状态、能力和实时字段 |
| `invoke_device_capability` | 调用完整的能力接口 |
| `start_game` / `adjust_game` / `trigger_game_event` / `stop_game` | 启动和管理剧情玩法 |
| `get_scene_context` / `check_game_state` | 读取当前场景、限制和玩法状态 |

角色应先读取场景上下文，再根据剧情决定是否调用工具。工具调用被拒绝、冷却或被钳制时，模型会收到明确结果，不能绕过本地安全限制。

## 安全与急停

- 默认 `IOT_ENABLED=false`，实际输出前需要在 HUD 接受当前安全说明并明确开启。
- 酒馆插件和控制终端双层钳制最大输出、最长时长和冷却，并分别保障自动停止。
- `/shock-off` 停止电刺激，`/stop-all` 停止全部可控输出。
- 聊天页 HUD 始终提供设备状态、最近动作、安全上限和急停；窄窗口会折叠为入口。
- 非本机请求需要 `X-ST-IOT-Token`，不要将插件接口直接暴露到公网。

## 常用设置

| 变量 | 默认值 | 说明 |
|---|---:|---|
| `IOT_GATEWAY_URL` | `http://127.0.0.1:3000` | 本机控制终端地址 |
| `IOT_DEVICE_ID` | 空 | 可选默认设备；唯一在线匹配设备可自动解析 |
| `IOT_MAX_VALUE` | `50` | 服务端最大输出上限 |
| `IOT_MAX_DURATION_MS` | `5000` | 单次最长输出时间 |
| `IOT_MIN_DURATION_MS` | `200` | 单次最短直接控制时长 |
| `IOT_COOLDOWN_MS` | `3000` | 直接控制冷却时间 |
| `IOT_ENABLED` | `false` | 总控制开关 |
| `IOT_CONTROL_TOKEN` | 空 | 非本机访问所需令牌 |

密钥和令牌仅写入本机运行配置，不应提交到仓库或粘贴到角色卡中。

## 诊断与验证

```bash
npm test
npm run doctor
```

先确认设备在线、状态刷新和急停正常，再执行低风险 Test Pulse。真实硬件通道和 MQTT 配网仍需要在目标设备与局域网环境中人工确认。
