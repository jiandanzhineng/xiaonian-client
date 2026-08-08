# ycy-controller-public 功能等价矩阵

日期：2026-08-08。

来源：`https://github.com/MrLing1202/ycy-controller-public`，临时只读克隆自
`main@d9aadfafcd7cd6aab17be8c25f0d80aa113ae16f`。用户声明本人是该仓库
作者，并授权本 GDDZ 任务读取、迁移和整合。用户还说明本地存在
token/令牌许可；token 只作为本机授权或访问凭据，不得写入本仓、日志、
截图、测试夹具、提交或发布产物。

本文件是第一版功能等价输入，也是把用户本人第一方旧仓能力融合进
`xiaonian-client` 的实施蓝图，不是“所有功能完成”声明。当前证据等级为：
静态审计和迁移矩阵是 `implemented`；YCY/Yokonex capability contract、
in-memory 虚拟设备 fixture、`outputScheduler` 的 `ycy.speed/ycy.mode` 安全映射、
语音寸止触发态 `runtime.emergencyStop`、预览确认后的音频跟随 `outputScheduler`
调度、定时暂停 gate 和敌意输入测试是 `mock-tested`；未运行 `ycy-controller-public`，未接入真实独立
主客户端 driver，未做 fresh install，未测试真实音频输入或真实硬件。

边界澄清：本矩阵只证明用户本人第一方 `ycy-controller-public` 的功能融合进度。
YCY/Yokonex 本身必须按与 DG-Lab 同级的品牌设备族继续补齐官方协议、官方接口、
官方/近官方桥接文档、公开 SDK、第三方游戏/语音/直播/自动化适配和社区实现。
因此，即使本矩阵未来全部验收，也不能单独代表“YCY/Yokonex 品牌所有功能完成”。
品牌级完成必须另有官方协议/生态能力矩阵、许可证审查、主客户端 driver 合同、
虚拟设备、UI 工作流、fresh install 和授权硬件读回证据。

## 1. 审计方法

本轮只读审计：

| 步骤 | 证据 |
| --- | --- |
| 仓库身份 | `git clone --depth 1` 到临时目录，`git rev-parse HEAD` 返回 `d9aadfafcd7cd6aab17be8c25f0d80aa113ae16f` |
| 目录结构 | `README.md`、`run.py`、`requirements.txt`、`start.bat`、`daemon.sh`、`templates/index.html`、`static/app.js`、`static/protect.js`、`personalities/balanced.json`、12 个 `.pyc` |
| README 功能 | 人格 AI、文字/语音对话、反向反馈、声音寸止、音频跟随、随机模式、停止/暂停、手动控制、自动模式、录制回放、Web Bluetooth、安全保护 |
| HTML 控件解析 | 三通道 A/B/C、模式 0-7、6 个 pattern、AI 设置、人格编辑、声音寸止参数、音频跟随文件/屏幕捕获、录制回放、急停 |
| `.pyc` 元信息 | 通过 Python `marshal` 读取 code object 名称、路由、事件、环境变量名和数据类字段；未把实现源码复制进本仓 |
| Secret 扫描 | 粗扫发现 `flask-socketio` 会被 `sk-...` 规则误报；严格 OpenAI/GitHub/JWT/private-key 规则未发现真实 secret 形态 |

## 2. 源文件与审计风险

| 类型 | 文件 | 结论 |
| --- | --- | --- |
| 入口 | `run.py` | 只负责从 `server.pyc` 启动；GDDZ 不直接嵌入该入口 |
| 后端 | `server.pyc` | Flask/SocketIO 服务，暴露 `/api/status`、`/api/ble-config`、`/api/personalities`、`/api/settings`、`/api/events`、`/api/cmd` |
| 设备层 | `core/device.pyc`、`device.pyc` | BLE 扫描、连接、断连、通知、查询、速度、模式、停止、急停；真实 BLE 驱动归独立主客户端 |
| 协议层 | `core/protocol.pyc`、`protocol.pyc` | 命令包括 query、set speed、set mode、stop all，环境变量包括 BLE device name 和 UUID |
| AI 层 | `core/ai_controller.pyc`、`ai_controller.pyc` | 人格加载、AI 循环、AI 反馈、叙事回调、声音寸止回调、OpenAI 兼容配置 |
| 玩法层 | `patterns.pyc` | `wave`、`pulse`、`escalate`、`random`、`combo`、`script` 六类节奏 |
| 声音层 | `voice_analyzer.pyc` | 音量、音调、密度、急促性、持续性五维评分，临界触发与冷却 |
| 前端 | `templates/index.html`、`static/app.js`、`static/protect.js` | 单页控制台，含混淆/压缩 JS；可迁移功能，不应把混淆产物当最终源码 |
| 人格 | `personalities/balanced.json` | 均衡人格样例，含强度上限、节奏、休息、通道权重和叙事风格 |
| 运维 | `start.bat`、`daemon.sh` | 启动脚本和远程隧道脚本；远程隧道不得默认迁入小念客户端 |

## 3. 功能等价矩阵

| 功能簇 | ycy-controller-public 证据 | GDDZ 等价目标 | 迁移边界 |
| --- | --- | --- | --- |
| 运行入口 | README 指向 `python run.py`，浏览器访问 `localhost:8080` | 小念 backend/Electron 内提供同等入口状态，不要求用户手动跑 Python 控制器 | 不把 Python 服务作为本仓默认 runtime；如需复用，交给独立主客户端或单独 driver 包 |
| AI 设置 | `AI_API_KEY`、`AI_BASE_URL`、`AI_MODEL`，前端有 API Key/Base URL/Model 输入 | 复用小念现有 process-only provider key 边界，配置可导入但不回显密钥 | 不把第一方 token、API key 或 `.env` 内容写进设置 API、截图或日志 |
| 人格系统 | `personalities/balanced.json`，`list_personalities`、detail/update/create | 转成小念角色卡/人格 profile，支持预览、编辑、导入导出和回滚 | 人格可迁移；设备权限、密钥、本地路径不随角色卡导出 |
| AI 自主控制 | `start_ai`、`stop_ai`、`ai_tick`、`ai_narration`，默认 max duration 1800 秒 | AI NPC 输出先编译成结构化计划，再经小念 watchdog、权限、上限、冷却、自动停止 | LLM 不能直接绕过 `outputScheduler` 控制设备 |
| 文字对话 | `ai_chat`、`ai_chat_response` | 进入小念 chat/persona 服务，保留设备状态上下文和审计 | 真实模型调用仍保持 process-only key |
| 语音消息 | `voice_message`、前端 MediaRecorder 控件 | 对接小念现有录音转写/语音输入路径 | Live STT provider 未验收前保持 `blocked` |
| 反向反馈 | `ai_feedback`、前端 👍/👎 | 映射为 AI director feedback 事件，影响节奏、强度和休息 | 反馈只改变计划建议，不能扩大安全上限 |
| 声音寸止 | `VoiceAnalyzer`、`voice_data`、`voice_climax_triggered`，阈值/保持/冷却配置 | 本地传感器事件进入小念玩法和安全策略；临界触发必须发出强制停止 | 需要 mock 音频帧测试误触、冷却、持续触发和最终归零 |
| 音频跟随 | 文件/屏幕音频输入、demo mode、simple/advanced、RMS/intensity/speed | 作为标准 sensor/game adapter，先输出节奏建议；用户明确预览确认并指定设备后，经 `outputScheduler` 写入 `ycy.speed` 虚拟能力 | 屏幕/系统音频捕获需显式授权；不直接写 BLE；真实音频流与硬件回读仍未验收 |
| 手动控制 | 三通道滑条 A/B/C，HTML 范围 0-100；CLI 文案写 speed 0-40 | GDDZ contract v1 同时保留 UI 百分比 0-100 与设备 raw speed 0-40，并验证两者一致 | 当前范围存在双标；实现已把冲突输入设为 fail closed |
| 内建模式 | `set_mode(channel, mode)`，mode 0-7，A/B/C 三通道 | 作为 `ycy.mode` 能力，支持 channel、mode、duration、auto stop 和 readback | 必须验证不支持的 mode fail closed |
| 停止/急停 | `stop_all`、`emergency_stop`、声音触发急停、停止按钮 | 复用小念 stop-all、逐通道自动停止、退出全停和最终全零读回 | 任何非零输出都必须同轮证明自动停止 |
| 定时暂停后恢复 | README 声明永久停止/定时暂停后自动恢复，UI 有 `stopDuration` 0-60 | 做成显式暂停 lease：先停止 YCY 输出，暂停期内阻断新的 YCY 调度，到期后只允许重新申请输出 | 自动恢复不能越过用户撤销或设备变化；当前 native/Tavern route 已 `mock-tested`，真机仍未验收 |
| 随机模式 | `start_random`，休息概率、interval min/max，多通道随机 | 可作为玩法策略，输出标准设备动作草案 | 随机不允许超过上限或绕过冷却 |
| 自动节奏 | `wave`、`pulse`、`escalate`、`random`、`combo`、`script` | 迁移为小念 waveform/game pattern source | `script` 需要沙箱 schema，不执行任意代码 |
| 录制回放 | `toggleRecord`、`playRecording`、`exportRecording` | 映射到波形导入/草稿/预览/播放流程 | 导出格式不得包含密钥、设备 token 或私密日志 |
| BLE 扫描/连接 | `scan`、`connect_device`、`disconnect_device`、`BLE_DEVICE_NAME`、UUID 配置 | 由独立主客户端实现真实 driver；本仓只消费 device snapshot/capability | `xiaonian-client` 不新增 BLE runtime |
| Web Bluetooth | README 与前端按钮显示手机浏览器直连设备 | 作为未来主客户端/移动 companion 需求，不放进 SillyTavern 插件 | 浏览器直连需权限、平台兼容和安全回读矩阵 |
| 电量/通知 | `BatteryReport`、`battery`、`parse_notification` | 映射到 device readback/status，供 UI、AI 和安全策略读取 | HTTP 2xx/通知到达不是物理输出证明 |
| 远程隧道 | `daemon.sh` 使用 `localhost.run` 远程转发 `8080` | 不进入默认产品；如保留仅作开发者显式 opt-in | 默认远程暴露本地控制台是高风险，必须关闭 |

## 4. GDDZ capability contract v1 输入

第一版合同只定义可安全虚拟化的能力，不声明真实硬件接入完成。

| 能力 | 参数 | 单位/范围 | Readback | 安全要求 |
| --- | --- | --- | --- | --- |
| `ycy.speed` | `channel=A/B/C`、`speedRaw/rawSpeed/speed` 或 `speedPercent/percent/value`、`durationMs` | raw 0-40；percent 0-100；同时传入时必须映射到同一值 | `speeds.{A,B,C}` 与 `speedPercents.{A,B,C}` | watchdog、上限、冷却、自动停止、最终全零 |
| `ycy.mode` | `channel=A/B/C`、`mode`、`durationMs` | 0-7，0 为关闭 | `modes.{A,B,C}` | 不支持 mode 拒绝；自动停止回到 0 |
| `ycy.stopAll` | `reason` | 无 | `speeds=0` 且 `modes=0` | 可随时调用；失败升级 |
| `ycy.battery` | 无 | percent 或状态枚举 | `battery.level/icon` | 只读，不影响输出上限 |
| `ycy.pattern` | `type`、`durationMs`、`interval`、`channelRanges`、`script` | `wave/pulse/escalate/random/combo/script` | 当前 pattern 状态 | 输出仍拆成 `ycy.speed`/`ycy.mode` 原子动作 |
| `ycy.voiceClimax` | 音频帧特征、阈值、保持、冷却 | score 0-100 | voice state | 只能触发 stop/degrade，不能直接增强输出 |
| `ycy.audioReactive` | RMS、sensitivity、attack/release、writeHz、channel weights | 建议强度，不是设备指令 | sensor/game event | 经玩法策略和安全调度转译 |

## 5. 第一轮不迁移项

| 项目 | 原因 | 下一步 |
| --- | --- | --- |
| 真实 BLE driver | 本仓边界禁止 BLE runtime | 给独立主客户端写 driver/capability 需求 |
| `.pyc` 作为运行依赖 | 字节码可审计性和平台兼容性不足 | 优先从用户第一方源码或规格重建 TypeScript/JS 合同 |
| 混淆 `static/app.js/protect.js` | 不是长期可维护源码 | 只把功能行为迁移到小念现有 UI/服务结构 |
| 远程隧道 | 默认暴露本地控制台风险高 | 仅作为开发者显式 opt-in 研究 |
| 真机输出验收 | 未单独授权具体物理设备和输出范围 | 后续按四项读回协议执行 |

## 6. 已落地的第一片融合

本轮新增 `backend/services/deviceCapabilityContracts.js`，把
`ycy-controller-public` 的第一方设备能力沉淀为纯 JS 合同，不引入 BLE、
Web Bluetooth、Python server、远程隧道或 `.pyc` runtime。合同包含来源
归属、授权边界、三通道 A/B/C、raw speed 0-40、UI percent 0-100、mode 0-7、
pattern 白名单、声音寸止维度、音频跟随状态、battery 只读语义和全零初始状态。

本轮同时扩展 `backend/services/inMemoryControlPanelClient.js`，让测试环境能创建
GDDZ YCY/Yokonex 虚拟设备并模拟 `ycy.speed`、`ycy.mode`、`ycy.stopAll`、
`ycy.pattern`、`ycy.voiceClimax` 和 `ycy.audioReactive`。所有输出默认全零；
`stop-all`、operation `stop`、声音临界触发和 pattern stop 都会回到全零或停止状态。

本轮新增并扩展 `backend/tests/deviceCapabilityContracts.test.js`，覆盖来源元数据不含
token 形态、重复能力拒绝、非零初始状态拒绝、虚拟设备全零、速度/mode 正常写入、
stop-all 读回、非法 channel、非法 mode、越界速度、raw/percent 冲突、未知 action、
battery 写入、未知 pattern、非法语音维度、越界音频强度、声音寸止强制停止，以及
`outputScheduler` 默认拒绝 YCY 输出、显式开启后经 watchdog 写入 `ycy.speed/ycy.mode`、
按 channel 做 cooldown 和自动停止归零。

后续 GDDZ route 层已把触发态声音寸止从 `plan-only` 安全计划推进到运行时动作：
`/api/gddz/ycy/voice-climax` 与 `/api/tavern/gddz/ycy/voice-climax` 共用同一 helper，
先由 `YcyFeatureMapper` 校验并拒绝密钥/远程隧道/未知字段，再只通过
`runtime.emergencyStop('ycy-voice-climax')` 执行降风险停止。低于阈值的声音样本仍为
observe-only，不会写设备；测试覆盖 native 与 Tavern 两条路径、自动化暂停、stop-all
调用和虚拟 YCY A/B 通道最终归零。

后续 GDDZ route 层也把音频跟随从纯计划推进到确认后调度：
`/api/gddz/ycy/audio-reactive` 与 `/api/tavern/gddz/ycy/audio-reactive`
共用同一 helper。输入仍先由 `YcyFeatureMapper` 做密钥、远程隧道、字段、强度、
通道和写入频率校验；未 `previewConfirmed`、未指定 `deviceId` 或强度为零时保持
plan-only；明确确认后按建议通道逐个调用 `outputScheduler.start` 写入 `ycy.speed`，
继承 watchdog、`ycyEnabled`、速度上限钳制、冷却、duration 和自动停止。route 测试覆盖
native/Tavern 两条路径、密钥字段先拒绝、无确认不写、无设备不写、零强度不写、
安全钳制和虚拟 YCY 通道自动归零。

后续 GDDZ route 层把定时暂停后恢复改造成更安全的暂停 gate：
`/api/gddz/ycy/pause` 与 `/api/tavern/gddz/ycy/pause` 共用同一 helper，
先复用 `YcyFeatureMapper.assertNoSecrets` 拒绝密钥/远程隧道字段，再把
`durationMs` 或旧式 `stopDuration` 归一到最多 60 秒。`outputScheduler.pauseYcy`
设置 YCY 专用暂停状态，停止当前虚拟 YCY speed/mode 输出，暂停期间让所有
`ycy.speed`/`ycy.mode` 新调度以 `YCY_TEMPORARY_PAUSE_ACTIVE` 失败；暂停到期不自动恢复
任何输出，只解除 gate，后续输出仍重新检查 `ycyEnabled`、同意、watchdog、设备和上限。
route 测试覆盖 native/Tavern、密钥字段先拒绝、暂停停止读回归零、DG-Lab 不受 YCY gate
影响、到期后仍不能绕过用户撤销的 YCY 设置；若 YCY 专用 `ycy.stopAll` 失败，则升级到
全局 emergency stop/stop-all，并通过虚拟设备测试证明最终归零。

## 7. 下一步

1. 为 YCY duration 过长、重复命令、并发启动、watchdog 失效和无设备读回
   增加 adversarial tests；在这些测试前仍不得声明真实设备可控。
2. 继续把 `ycy-controller-public` 的人格、pattern、录制回放、反馈、真实音频输入和更多玩法
   映射到小念角色卡、波形与玩法系统；除语音寸止这类降风险 emergency stop 外，所有非零输出仍走统一安全调度器。
3. 基于 `docs/plan/2026-08-08-ycy-yokonex-main-client-driver-contract.md`
   增加生产 HTTP fixture 测试，证明真实主客户端只要按合同暴露接口，小念即可通过
   当前 scheduler mapper 联调。
