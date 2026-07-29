# ST IoT Bridge

`v1.1.25` | 本地设备控制、控制终端与 SillyTavern 剧情联动的一体化交付。

本项目让 SillyTavern 中的角色通过 function calling 调用本机已连接的真实设备。真实控制不会直接暴露给浏览器或模型：设备接入、控制权协调、上限钳制、自动停止、急停和审计都由本地控制终端与酒馆服务端插件处理。

## 本次交付包含什么

- `integrations/control-panel/`：完整控制终端源码，包含前端、后端、桌面端入口、BLE 直连、BLUFI 配网、MQTT、本地网关、设备能力、实时 HUD、玩法运行时、测试与文档。
- `integrations/sillytavern/`：可独立安装的 SillyTavern 服务端插件和 UI 扩展源码。
- 根目录：用于直接安装酒馆插件的同一份插件源码、安装脚本、冒烟测试和诊断工具。
- `docs/REQUIREMENTS.md`：产品边界和验收基线。
- `docs/INSTALL-FIRST-TIME.md`：从"什么是终端"讲起的零基础安装与排查指南。
- `docs/INSTALL.md`：面向 macOS 与 Windows 的新手安装说明。
- `docs/RELEASE_NOTES.md`：版本功能说明、验证记录与已知后续事项。

运行期的 Wi-Fi 信息、模型 API 密钥、设备数据、日志、构建产物和 `node_modules` 不会提交到仓库。

## 整体工作方式

```text
真实设备
  -> BLE 直连 或 Wi-Fi/MQTT
  -> 本地控制终端
  -> 共享控制中心与安全限制
  -> SillyTavern 服务端插件
  -> 支持 function calling 的剧情模型
  -> 酒馆内真机 HUD、角色对话与急停
```

控制端和酒馆插件共享同一个本地设备控制入口。无论来自控制端联调、酒馆 HUD、剧情工具还是浏览器桥接，控制权都会被统一记录和协调，避免多个页面同时抢占同一台设备。

## 连接方式

| 方式 | 适用场景 | 是否需要 Wi-Fi 配网 |
|---|---|---|
| BLE | 设备直接连接当前电脑，适合首次接入和本机使用 | 不需要 |
| MQTT | 设备通过局域网与本机 broker/网关通信，适合已完成配网后的使用 | 需要一次 |

BLE 与 MQTT 是任选其一的设备接入路径，不要求同一设备同时连接两者。选择 MQTT 时，才需要在控制端中为设备完成首次 Wi-Fi 与 broker 配置；选择 BLE 时，设备出现在线状态后即可进行本机控制。

## 设备与实时能力

控制端以能力而不是设备名称做适配。已接入设备会公开其可用能力，酒馆工具和 HUD 会据此解析目标。

| 能力 | 用途 |
|---|---|
| `strength` | 震动、马达或强度输出，支持定时停止 |
| `shock` | 电刺激启动与停止，支持电压/强度限制和自动停止 |
| `reporting` | 设置设备上报频率，用于快速刷新状态 |
| `pressure` / `weight` / `distance` / `buttonInput` | 实时传感器状态与剧情判断输入 |
| `lock` | 受控开合状态 |

例如 `CUNZHI01` 会以 `strength`、`shock`、`pressure` 和 `reporting` 能力进入统一设备注册表。HUD 显示的是真机连接、上报、最近动作和控制归属，而不是模拟数据。

## 从首次部署到剧情联动

### 1. 启动控制终端

桌面使用推荐从控制终端目录启动：

```bash
cd integrations/control-panel
npm install
npm --prefix backend install
npm --prefix frontend install
npm run electron:dev
```

桌面端启动后会提供本机控制接口，默认地址为 `http://127.0.0.1:3000`。开发时也可以运行 `npm run dev:all`，此时前后端使用开发端口。

### 2. 接入真机

在控制终端的“设备接入”页面选择路径：

1. 使用 BLE 时，扫描并连接设备，确认设备卡片显示在线，再进行低风险通道测试。
2. 使用 MQTT 时，先完成 BLUFI 首次配网，写入当前网络和 broker 信息，等待设备通过 MQTT 上报为在线。
3. 在当前真机区域确认设备 ID、能力、上报状态与默认剧情目标。

只有 MQTT 路径需要设备 Wi-Fi 信息。手机和电脑都可以各自通过 BLE 完成直接配对，但只有当前运行控制终端的电脑会成为酒馆剧情控制的本地网关。

### 3. 完成安全联调

在“真机联调”中先逐个测试已公开的能力，再保存剧情桥接的默认设备和安全限制。控制端可提供低风险测试与停止入口；真实输出前请确认急停正常可用。

### 4. 配置剧情模型

在控制终端的“剧情模型”区域选择服务商、填写模型名称和 API Key 后保存。该配置会写入酒馆所需的连接配置，界面只显示“已保存”状态，不回显密钥。模型必须支持 function calling，否则角色只能生成文字，不能主动调用真机工具。

### 5. 一键集成安装（推荐）

取得完整安装文件夹后，按系统双击对应入口。安装器会复用已有酒馆，或准备固定官方版本，再安装酒馆插件、本机控制终端和 BLE 环境。Node.js 缺失时由入口准备便携运行时。

| 系统 | 集成安装入口 | 用途 |
|---|---|---|
| macOS | 双击 `install-macos.command` | 准备运行时、酒馆、插件、控制终端与 BLE |
| Windows | 双击 `install-windows.cmd` | 准备运行时、酒馆、插件与控制终端；当前设备接入仅支持 MQTT，BLE 尚未交付 |
| 命令行 | `bash install-integrated.sh --sillytavern-dir "/path/to/SillyTavern"` | 同上，跳过交互 |

找不到酒馆时，安装器优先查找随包 `offline/` 本体，否则从官方固定地址断点下载，并在 SHA-256、归档路径、应用身份和版本全部通过后才落盘。Node、npm、Electron 与 BLE Python 依赖采用离线优先、当前来源、国内备用来源的本次安装回退，不修改用户全局配置；完整无网签名发行包尚未交付。

控制终端默认使用 `http://127.0.0.1:3000`，SillyTavern 使用 `http://127.0.0.1:8001`，`8000` 保留给其他项目。安装器会检查 `8001` 的网站身份和插件状态，不能把其它网站冒充酒馆。完整步骤见 [新手安装指南](docs/INSTALL.md)。

### 6. 仅装酒馆插件（备选，不装控制终端）

适合已经有 SillyTavern 和独立控制终端、只需要重新部署酒馆插件的用户。缺少控制终端时不要选择此模式，否则 HUD 没有设备网关。

| 系统 | 入口 | 备注 |
|---|---|---|
| macOS / Windows | 命令行 | `node scripts/install-plugin.js --sillytavern-dir <path> --skip-control-panel` |

需要直接指定目录时，把 `--sillytavern-dir` 后跟酒馆根目录的绝对路径即可。
## 酒馆工具与 HUD

| 工具 | 用途 |
|---|---|
| `trigger_shock` / `stop_shock` | 首选电刺激启动与立即停止 |
| `set_device_strength` / `stop_device_strength` | 强度或震动通道的定时控制与停止 |
| `set_device_reporting` | 调整状态上报频率 |
| `get_device_snapshot` | 读取在线状态、能力和实时数据 |
| `invoke_device_capability` | 调用完整能力接口，如 `strength`、`shock`、`reporting`、`lock` |
| `start_game` / `adjust_game` / `trigger_game_event` / `stop_game` | 管理内置剧情玩法流程 |
| `get_scene_context` / `check_game_state` | 让角色先读取场景和设备状态再决定下一步 |

聊天页面内的 HUD 会持续展示当前目标、状态流、最近动作、安全上限与急停。窄窗口会折叠为入口，不会因为窗口变窄而消失。`/shock-off` 可立即停止电刺激，`/stop-all` 可停止全部可控输出。

## 安全边界

- 控制默认关闭；任何真实输出都受服务端按通道设置的震动强度、电击电压、时长、冷却和自动停止限制。
- 停止操作在禁用状态下仍可使用，且本机访问不需要额外令牌。
- 非本机控制请求必须提供 `X-ST-IOT-Token`；不要把本机控制接口暴露到公网。
- Test Pulse 使用比常规控制更保守的上限，适合验证链路而不是替代实际体验验收。
- 安全确认、实时状态、急停和最近动作始终在酒馆 HUD 中可见。

本项目不能替代设备制造商的安全说明、医疗建议或使用者的现场判断。硬件接入、四通道能力、急停和 MQTT 在线状态均应在实际设备与目标网络中再次验证。

## 验证与维护

```bash
# 酒馆插件功能冒烟与安装检查
npm test

# 酒馆安装、网关和设备诊断
npm run doctor

# 控制终端后端测试
npm --prefix integrations/control-panel/backend test -- --runInBand

# 控制终端前端生产构建
npm --prefix integrations/control-panel/frontend run build
```

`v1.1.25` 统一酒馆 HUD、剧情快照与 AI 工具的设备目标：自动模式只选择唯一在线且能力匹配的设备，固定目标离线时明确提示且不会暗中改向另一台真机；输出轨道随实时流原位更新。完整证据与尚未关闭的 MQTT 配网、主动回合、浏览器视觉、无网、Windows、签名发行缺口见 [当前验证矩阵](integrations/control-panel/docs/test/current-verification-matrix.md)。

## 相关文档

- [产品要求与验收基线](docs/REQUIREMENTS.md)
- [零基础安装与排查指南](docs/INSTALL-FIRST-TIME.md)
- [macOS 与 Windows 新手安装指南](docs/INSTALL.md)
- [发布说明与验证记录](docs/RELEASE_NOTES.md)
- [控制终端架构](integrations/control-panel/docs/architecture/ARCHITECTURE.md)
- [设备能力与映射](integrations/control-panel/docs/device/capabilities.md)
- [酒馆插件独立说明](integrations/sillytavern/README.md)
