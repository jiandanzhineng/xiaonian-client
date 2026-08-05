# 小念客户端独立仓库迁移计划

> 状态：实施收口中；P1-P7 代码与隔离虚拟设备联调已完成，P8 远端切换待发布条件具备
>
> 源仓库：`E:\smart\project\st-iot-bridge`
>
> 目标仓库工作名：`xiaonian-client`
>
> 主客户端：`E:\smart\project\control-panel`

## 1. 已确认决定

| 编号 | 决定 | 本轮处理 |
| --- | --- | --- |
| S1 | 建立新的小念客户端仓库；迁移完成后不保留原 `st-iot-bridge` 仓库 | 做 |
| S2 | 删除 `integrations/control-panel` 主客户端副本 | 做，但必须在主仓 watchdog 可用后删除 |
| S3 | 新增统一 `controlPanelClient`，所有设备调用只经过该模块 | 做 |
| S4 | 接入主仓 watchdog：输出前心跳、周期刷新、失败关闭、退出时全停 | 做 |
| S5 | 保留单次输出上限、冷却、定时停止和审计 | 做 |
| S6 | 删除对副本专属 `device-spirit`、`controller-hub`、`reporting-lease` 的依赖 | 做 |
| S7 | 实时上报直接调用主仓现有 `reporting.setReportDelay` | 做 |
| S8 | 本轮不迁移配网；隐藏或禁用 provision 入口 | 做 |
| S9 | `integrations/sillytavern/` 作为酒馆插件唯一源码目录 | 做 |
| S10 | 抽取小念 UI、聊天、主动回合、语音和波形，不搬设备实现 | 做 |
| S11 | 本轮建立独立小念 backend，酒馆插件和小念前端都通过它访问主仓 | 做 |
| S12 | 安装与离线发布不再包含主客户端源码 | 做 |
| S13 | 重写测试门禁，删除对内嵌主客户端目录的依赖 | 做 |
| S14 | 本轮交付 Electron 壳 | 做 |

## 2. 最终架构

```text
SillyTavern 浏览器
  -> integrations/sillytavern/ui
  -> SillyTavern server plugin
  -> http://127.0.0.1:5280/api/tavern/*
                                      \
                                       -> 小念 backend
                                      /      |
Electron BrowserWindow -> 小念 frontend      |
                                             v
                                    controlPanelClient
                                      | HTTP / SSE
                                      v
                       control-panel 显式 URL 或 127.0.0.1:5278/3000
                                      |
                                      v
                                   真实设备
```

核心原则：

1. 小念 frontend 不直接访问主客户端。
2. 酒馆 UI 只访问酒馆同源 server plugin。
3. 酒馆 server plugin 不再直接访问主客户端，只转发到小念 backend。
4. 只有 `controlPanelClient` 知道主客户端端口、路径、响应形状和失败模式。
5. Electron 只封装新仓 frontend/backend，不携带或启动主客户端源码。

## 3. 新仓目录结构

```text
xiaonian-client/
├── backend/
│   ├── index.js
│   ├── routes/
│   │   ├── chat.js
│   │   ├── xiaonian.js
│   │   ├── tavern.js
│   │   ├── voice.js
│   │   └── waveforms.js
│   ├── services/
│   │   ├── controlPanelClient.js
│   │   ├── watchdogClient.js
│   │   ├── outputScheduler.js
│   │   ├── xiaonianService.js
│   │   ├── autoPilotService.js
│   │   ├── voiceService.js
│   │   └── waveformService.js
│   └── tests/
├── frontend/
│   └── src/
│       ├── views/
│       ├── components/
│       └── api/
├── integrations/
│   └── sillytavern/          # 酒馆插件唯一源码
├── electron/
│   ├── main.js
│   └── preload.js
├── scripts/
│   ├── install-sillytavern-plugin.js
│   └── verify-delivery.js
├── tests/
│   ├── contract/
│   ├── installer/
│   └── electron/
├── package.json
└── README.md
```

不创建第二份酒馆插件镜像。安装目标目录和发行压缩包都从 `integrations/sillytavern/` 生成。

## 4. 主客户端 seam

### 4.1 `controlPanelClient` interface

```js
discover()
listDevices()
getDevice(deviceId)
getDeviceTypeConfig(type)
invokeCapability(deviceId, capability, action, input)
executeOperation(deviceId, operation, params)
setReportDelay(deviceId, ms)
openMonitorStream(deviceId, handlers)
heartbeatWatchdog({ clientId, ttlSeconds })
stopAll({ clientId, reason })
```

生产 adapter 使用主客户端现有 HTTP/SSE interface；测试使用内存 adapter。业务模块不得自行拼接 `127.0.0.1`、端口或 `/api/devices` 路径。

### 4.2 主客户端发现

候选规则：

1. 用户显式配置 `CONTROL_PANEL_URL` 时，它是唯一候选；连接失败或身份不符时直接报告离线，不得静默切换到其它本机实例。
2. 未配置时，先探测 Electron 主客户端 `http://127.0.0.1:5278`，再探测裸 backend `http://127.0.0.1:3000`。

使用现有 `/api/hello` 与 `/api/devices` 确认目标身份和设备接口可用。不得因为某端口返回任意 HTTP 200 就认定它是主客户端。

发现结果在内存中短期缓存。请求出现连接拒绝、超时或身份不符时清除缓存；显式模式只重试同一目标，自动发现模式才重新遍历默认候选。

### 4.3 复用的主仓 interface

| 用途 | 主仓路径 |
| --- | --- |
| 设备列表 | `GET /api/devices` |
| 设备详情 | `GET /api/devices/:id` |
| 设备类型 | `GET /api/device-types/:type/config` |
| 精确能力调用 | `POST /api/devices/:id/capabilities/:capability/actions/:action` |
| 兼容旧设备操作 | `POST /api/devices/:id/operations/:operation` |
| 当前监控值 | `GET /api/devices/:id/monitor-data` |
| 实时监控 | `GET /api/devices/:id/monitor-stream` |
| 调整上报频率 | `reporting.setReportDelay` 能力动作 |
| watchdog 心跳 | `POST /api/device-watchdog/heartbeat` |
| 全设备停止 | `POST /api/device-watchdog/stop-all` |

本轮不要求主仓提供 `device-spirit`、`controller-hub`、`reporting-lease`、版本查询或 provision。

## 5. watchdog 客户端行为

固定 `clientId=xiaonian-client`，避免小念和酒馆各自建立租约后互相误停。它们都经过同一个 backend，因此属于同一个外部客户端进程。

1. backend 启动后不立即建立租约，第一次准备非零输出前先调用 heartbeat。
2. 默认 `ttlSeconds=30`，成功后每 `10` 秒刷新；允许通过本地配置调整，但不得超过主仓允许的 `600` 秒。
3. 每次非零输出前检查最近一次 heartbeat 是否仍在有效窗口内；无有效租约时失败关闭。
4. 连续两次 heartbeat 失败后：
   - 停止新的 AI、玩法和酒馆非零输出；
   - 清空本地待执行队列；
   - 尝试调用主仓 `stop-all`；
   - 在 UI/HUD 显示设备控制不可用。
5. 正常关闭 Electron、backend 收到 `SIGINT/SIGTERM`、酒馆联动被关闭时调用 `stop-all`。
6. watchdog 只处理进程失联。每次输出仍必须使用本地短时定时停止，不能把 watchdog TTL 当作单次输出时长。

## 6. 输出安全保留项

以下实现从当前酒馆插件迁入小念 backend，并由小念与酒馆共用：

- 强度、电压和单次时长上限。
- 总开关与能力通道开关。
- 冷却时间。
- AI 工具参数失败关闭。
- `outputScheduler` 的逐设备、逐通道自动停止。
- 正常退出时冲刷待停止任务。
- 输出、钳制、停止和失败审计。

酒馆 server plugin 可保留基础格式校验，但不得再维护第二份冷却、调度器或设备状态。安全策略的权威实现在小念 backend。

## 7. 酒馆插件收敛

### 7.1 唯一源码

保留：

```text
integrations/sillytavern/
├── index.js
├── src/
├── ui/
├── package.json
├── package-lock.json
└── README.md
```

删除根目录下作为插件镜像存在的：

- `index.js`
- `src/`
- `ui/`
- 插件专属测试镜像
- 依赖根插件布局的安装和发布断言

删除前先逐文件比较两份插件。当前已知 `ui/extension.js`、`ui/style.css` 和 `src/safetyConsent.js` 存在漂移，必须先确认保留内容，不能直接用一个目录覆盖另一个。

### 7.2 server plugin 变薄

保留酒馆需要的：

- `/api/plugins/st-iot-bridge/*` 路由形状。
- CSRF/同源调用方式。
- function tool 注册所需的响应结构。
- HUD 静态文件和斜杠急停命令。
- 小念 backend 不在线时的友好错误。

移到小念 backend：

- 设备发现与目标解析。
- 安全配置和冷却。
- 输出调度和自动停止。
- 玩法状态机。
- 设备审计汇总。
- 主客户端端口探测和请求重试。

server plugin 通过 `http://127.0.0.1:5280/api/tavern/*` 转发。它不直接访问 `5278/3000`。

## 8. 小念抽取范围

### 8.1 迁入新仓

| 分类 | 来源 | 处理方式 |
| --- | --- | --- |
| 小念浮窗 | `GlobalXiaoNianPet.vue` | 拆为独立页面和较小功能模块，不原样保留 2600 行单文件 |
| 波形界面 | `WaveformStudio.vue` | 迁入新 frontend，调用新 backend |
| 酒馆运行 HUD | `RealtimeControlHud.vue` 与酒馆 HUD | 合并数据模型，保留独立展示布局 |
| 聊天与人物 | `routes/chat.js`、`deviceSpiritService.js` 中 AI/人物部分 | 拆入 `xiaonianService` 与 `chat` 路由 |
| 主动回合 | `autoPilotService.js`、相关路由 | 改为依赖 `controlPanelClient` 和本地传感器派生状态 |
| 语音/视觉 | `voiceService.js`、相关路由 | 迁入；持续观察仍需显式授权 |
| 波形库 | `waveformLibraryService.js`、播放逻辑 | 迁入元数据和编排逻辑；真实下发通过 `controlPanelClient` |
| 本地玩法状态 | 当前 `src/games` 与游戏引擎 | 保留业务状态机，设备调用改走统一 client |
| 安全配置 | 插件 config、安全同意、冷却和审计 | 收敛到新 backend 的本地数据目录 |

### 8.2 不迁入新仓

- `deviceService`、设备注册表和能力定义。
- MQTT broker/client。
- BLE、BLUFI、Python bridge 和固件。
- mDNS、网络探测和设备配网。
- 固件 OTA。
- 主客户端游戏注册表和设备管理页面。
- `controllerHub`、`reportingLease` 等已经明确取消的接口。

### 8.3 禁止整文件照搬

不得原样复制以下混合模块：

- `SetupAssistantView.vue`。
- `deviceSpiritService.js`。
- `onboardingService.js`。
- `routes/install.js`。

这些文件同时包含小念、设备、安装和配网职责。实施时按上表逐项抽取，并通过 `controlPanelClient` 替换设备依赖。

## 9. 配网处理

本轮：

- 删除新仓 backend 对 `/api/provision/*` 的调用。
- 小念和酒馆 UI 不展示可点击的配网操作。
- 若旧链接或旧 HUD 仍请求配网，返回明确的 `PROVISION_NOT_AVAILABLE`，不得伪造空成功。
- 不复制 BLE/BLUFI/Python/固件文件到新仓。

主仓以后交付 provision 后，再单独恢复入口。

## 10. Electron 本轮交付

### 10.1 运行结构

- Electron 主进程加载 `electron/main.js`。
- backend 默认监听 `127.0.0.1:5280`，生产环境同时托管 frontend 构建产物。
- 开发环境使用 Vite，建议端口 `5174`，代理到 backend `5280`。
- BrowserWindow 只加载小念页面，不加载主客户端页面。
- `contextIsolation=true`、`nodeIntegration=false`，preload 只暴露必要的窗口和版本信息。
- 使用单实例锁，第二次启动只聚焦已有窗口。

### 10.2 生命周期

1. Electron 启动小念 backend。
2. backend 按上述候选规则连接主客户端，未找到时显示“主客户端未启动”，但小念设置和非设备功能仍可用。
3. 用户首次产生设备输出时建立 watchdog。
4. 关闭窗口、退出托盘或应用更新前，等待 `stop-all` 和本地待停止任务冲刷完成，再结束 backend。
5. 不自动杀死主客户端进程，不把主客户端作为 Electron 子进程。

### 10.3 打包

根 `package.json` 改为小念 Electron 应用，建议：

- `productName`: `XiaoNian`
- `appId`: `com.xiaonian.client`
- 打包 `electron/`、`backend/`、`frontend/dist/`、`integrations/sillytavern/`。
- 明确排除 `integrations/control-panel`、BLE runtime、MQTT broker 和主客户端依赖。
- 本轮至少生成 Windows unpacked 包和 NSIS 安装包；其它平台保持未验收，不从 Windows 构建外推。

## 11. 安装与发布改造

保留：

- SillyTavern 固定版本识别、CSRF 身份确认和 `8001` 端口策略。
- 酒馆 server plugin 与 UI extension 安装。
- Node 版本预检、依赖失败阶段提示和幂等重装。

删除：

- `--skip-control-panel`、`--no-start-control-panel` 等内嵌主客户端选项。
- 从 `integrations/control-panel` 复制源码、安装依赖或启动进程的逻辑。
- control-panel 的离线 npm 资产、SBOM、BLE runtime 和验证项。
- `dev-up.sh`、`quick-start.sh` 等直接进入内嵌 control-panel 的路径。

新增：

- 支持显式主客户端 URL；未配置时自动探测独立主客户端 `5278/3000`。
- 主客户端未安装或未启动时给出明确提示，不下载未知源码，不把任意网站当主客户端。
- 从唯一 `integrations/sillytavern/` 生成安装内容。
- Electron 安装完成后可从小念界面执行酒馆插件部署。

## 12. Git 仓库迁移

1. 记录当前源仓提交、分支、远端和工作树状态。当前本地 `main` 与远端存在 ahead/behind，必须先逐项核对，禁止直接强推覆盖。
2. 创建可恢复迁移标签，保留插件、安装器和小念代码的来源提交号。
3. 用完整 Git 历史创建新仓库工作副本，远端改为新的 `xiaonian-client` 仓库。
4. 在新仓完成目录重组、测试和 Electron 构建。
5. 验收通过前，旧远端只读冻结，不再接受功能提交。
6. 新仓完成发布并确认可回滚后，删除或归档原 `st-iot-bridge` 远端；最终只维护新仓，不保留两个产品仓。
7. 新仓继续保留当前 `AGPL-3.0` 声明；从主客户端抽取的代码记录来源和原许可证元数据，发布前补齐实际 LICENSE 文件。

“原仓不保留”指最终产品状态，不允许在迁移尚未验收时先删除唯一可恢复来源。

## 13. 实施阶段

| 阶段 | 内容 | 完成门槛 |
| --- | --- | --- |
| P0 | 主仓实现 watchdog；冻结旧仓；创建新仓与迁移标签 | 主仓 heartbeat/stop-all 自动化测试通过；新仓可恢复 |
| P1 | 建立新 backend、`controlPanelClient` 和内存 adapter | 模拟主仓下设备查询、输出、停止、监控全部可测 |
| P2 | 接入 watchdog、迁移安全策略和输出调度 | 心跳失联、主动退出、单次定时停止均能归零模拟设备 |
| P3 | 收敛酒馆插件唯一源码并改为转发新 backend | 酒馆工具、HUD、急停和 CSRF 流程通过 |
| P4 | 抽取小念 frontend/backend 业务 | 小念聊天、主动回合、语音、波形和设备状态可运行 |
| P5 | 禁用配网、删除主客户端副本和根插件镜像 | 仓库不存在 control-panel 源码，构建和测试不引用旧路径 |
| P6 | 完成 Electron 壳、安装器和发行配置 | Electron 可启动、单实例、退出全停、生成 Windows 安装包 |
| P7 | 干净环境端到端验收 | 独立主客户端 + 小念 Electron + 酒馆插件完整联调 |
| P8 | 切换远端并处置原仓 | 新仓已发布且具备回滚材料，原仓不再保留 |

## 14. 测试计划

### 14.1 `controlPanelClient`

- 显式 URL 失败时保持离线且不回退；未配置时优先发现 `5278`，再尝试 `3000`。
- 错误网站、无效 JSON、连接拒绝、超时不被当成主客户端。
- 设备不存在、能力不支持和主仓部分失败保持结构化错误。
- SSE 断线重连且不泄漏监听器。
- 内存 adapter 与生产 adapter 满足同一 interface 行为。

### 14.2 watchdog 与输出

- 首次输出前必须 heartbeat。
- 每 `10` 秒刷新时不会重复创建循环。
- 连续两次失败后拒绝新输出。
- backend/Electron 正常退出调用 `stop-all`。
- 每次输出自己的短时停止不依赖 watchdog 到期。
- 旧输出的定时器不能停止同设备通道的新输出。

### 14.3 酒馆

- server plugin 不直接请求 `5278/3000`。
- 新 backend 离线时工具快速失败，酒馆对话不卡死。
- function tools、斜杠急停、设置和 HUD 保持现有路径兼容。
- 插件源码与生成安装内容一致，不再有双份漂移。

### 14.4 Electron

- backend 启动失败时显示明确错误并退出，不出现空白窗口。
- 单实例锁有效。
- 主客户端离线时非设备功能可用，设备按钮失败关闭。
- 退出顺序为：停止新输出 -> 冲刷短时停止 -> 主仓 stop-all -> 关闭 backend。
- 打包产物不包含 control-panel、BLE、MQTT broker 或主仓 `node_modules`。

### 14.5 端到端

1. 启动独立 control-panel。
2. 启动小念 Electron。
3. 安装并启动 SillyTavern 插件。
4. 小念和酒馆均能读取同一设备状态。
5. 分别执行模拟的 strength/shock 短时输出并自动停止。
6. 运行中强制结束小念 backend，主仓 watchdog 到期后全停。
7. 重新启动小念并恢复控制。
8. 最终显式 stop-all，确认模拟设备所有输出字段为零。

真机测试只能在用户再次明确授权后进行，使用最低强度、最短时长，并记录目标输出、自动停止、最终独立归零读回。

## 15. 删除门槛

以下条件全部满足前，不得删除 `integrations/control-panel` 或原远端：

1. 主仓 watchdog 已实现并通过自动化测试。
2. 新仓 backend 和 Electron 能独立启动。
3. 小念和酒馆均只经 `controlPanelClient` 访问主仓。
4. 配网入口已失败关闭，不再引用副本 provision。
5. 酒馆唯一源码目录安装测试通过。
6. 仓库全文搜索不再存在运行期 `integrations/control-panel` 路径。
7. Windows Electron 安装包可安装、启动、退出并触发 stop-all。
8. 新仓已创建可恢复提交与发布工件。

## 16. 主要风险

| 风险 | 处理 |
| --- | --- |
| watchdog 心跳正常但单次输出逻辑失控 | 保留每次输出自己的时长上限和自动停止 |
| 酒馆与小念重复实现安全逻辑 | 统一移入新 backend，酒馆只做薄转发 |
| 删除副本后才发现小念仍依赖设备内部模块 | 删除前做路径扫描和内存 adapter 端到端测试 |
| 其它进程占用 `5280` | backend 启动失败关闭并提示占用进程，不自动换随机端口导致插件失联 |
| Electron 退出太快，stop-all 未发出 | 退出流程等待有上限的 stop-all 完成后再关闭 server |
| 主仓不在线 | 所有真实输出失败关闭；聊天、设置等非设备功能继续可用 |
| 原仓先删除导致历史或发布材料丢失 | 新仓验收和回滚材料完成后才处置原仓 |

## 17. 完成定义

- 最终只存在并维护新的 `xiaonian-client` 产品仓库。
- 新仓不包含 control-panel 源码、设备驱动、BLE、配网或 MQTT broker。
- `integrations/sillytavern/` 是唯一酒馆插件源码。
- 小念 frontend、酒馆插件和 Electron 都通过新 backend 工作。
- 新 backend 通过单一 `controlPanelClient` 调用独立主客户端。
- watchdog、短时自动停止和急停三条停止路径均有自动化证据。
- Electron Windows 安装包可生成并完成本机模拟端到端验收。
- 原 `st-iot-bridge` 仓库在新仓发布和回滚验证后不再保留。

## 18. 2026-08-06 实施收口

| 阶段 | 状态 | 当前证据 |
| --- | --- | --- |
| P0 | 已完成 | 主客户端 watchdog 位于提交 `b220770`，heartbeat、到期全停、主动全停和关闭清理测试通过 |
| P1-P2 | 已完成 | 单一 `controlPanelClient`、内存适配器、watchdog、安全策略、短时停止和审计均已接入 |
| P3 | 已完成 | 酒馆插件仅保留 `integrations/sillytavern/` 唯一源码；24 项代理/HUD 测试通过，原版五页签 HUD 已恢复，CSS 与原仓源码字节一致（SHA-256 `EE4F99F2FC721A78989D2F097D4168EF0D8E235D780074636A53746D53667FDC`），Fresh SillyTavern `1.18.0` 安装、四个只读接口与静默 SSE 均通过 |
| P4 | 已完成 | 原版小念浮窗结构、动态屏幕/VIEW 状态、`STOP / SENSE / AUTO / VIEW` 和 `对话 / 语音 / 看屏幕 / 联动` 已恢复；回复朗读、录音转写、单帧/持续屏幕理解、人物、聊天、设备上下文主动回合、波形创作/导入和八类传感器玩法已进入新 backend/runtime；媒体流与计时器均有释放和竞态测试 |
| P5 | 已完成 | 仓库和发行产物不含主客户端、BLE、BLUFI、MQTT broker、固件或可用配网入口 |
| P6 | 已完成 | Electron、固定端口生命周期、unpacked 和 NSIS 构建通过；最终 NSIS 已按主客户端调试文档通过 CDP `9222` 完成隔离安装/启动/界面检查/退出/卸载 |
| P7 | 已完成 | 202 项门禁、真实 DeepSeek、原版 UI 双主题响应式矩阵、浏览器语音和 Fresh SillyTavern 均通过；九阶段联合 E2E 证明 Electron 与酒馆共享设备、两类短输出自动停止、强退 watchdog 全停、重启恢复、最终全零和正常退出 |
| P8 | `blocked` | 尚未提供新托管仓库地址和发布授权；旧远端保持只读且未删除 |

本轮没有物理设备输出授权，因此所有设备输出证据仍为虚拟设备
`mock-tested`，不能写成 `hardware-tested`。P8 完成前不得删除或修改原
`st-iot-bridge` 远端。

最终安装包 `release/XiaoNian-0.1.0-x64.exe` 为 96,082,826 字节，
SHA-256 为
`CFCC0FB91E4F7538ED3EE0E0365074A1DC463339429ACFAC17130FF2208DACB0`。
