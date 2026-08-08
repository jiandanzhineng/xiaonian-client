# GDDZ 长期行动计划

状态：`GDDZ` 分支长期执行中；本文是从 `main@140f87c` 建立的第一版可执行 action。

本文把用户提出的宏大愿景压成持续可验收的产品路线。`main` 保持已重构软件的稳定基线；`GDDZ` 承担长期优化、技术验证、体验打磨和多设备生态接入。任何阶段都不得为了演示效果绕过仓库边界、安全证据或许可审查。

## 1. 仓库边界

本仓库负责小念桌面陪伴、人物与角色卡、AI 编排、安全策略、输出调度、波形、语音、屏幕理解、Electron、SillyTavern 薄代理、游戏视觉适配插件的客户端侧体验。

独立主客户端负责设备发现、设备注册表、BLE、BLUFI、MQTT、固件、配网、品牌驱动和物理设备直连。`xiaonian-client` 只通过 `backend/services/controlPanelClient.js` 访问主客户端，不新增 BLE/MQTT/固件/设备运行时代码副本。

GDDZ 分支允许新增设备能力合同、虚拟设备规格、测试夹具、UI/UX 原型、角色/剧情/波形/语音模型实验，但真实设备驱动进入独立主客户端；本仓仅消费经过主客户端暴露的能力。

## 2. 当前事实

当前 `main` 已完成的可靠基础包括：独立 XiaoNian backend、共享 watchdog、输出调度、SillyTavern loopback 薄代理、Electron 壳、人物配置、设备快照驱动的主动回合、八类本地玩法、浏览器朗读、录音转写、单帧/持续屏幕理解、波形搜索/草稿/导入/播放，以及多轮虚拟设备安全闭环。

当前明确未完成或未授权的内容包括：真实物理设备回读、YCY/Yokonex 飞机杯接入、DG-Lab 与 YCY 全量虚拟化、真实 Groq 语音/视觉验收、长时屏幕观察 soak、发布远端、配网恢复、网站反馈入口、云端学习闭环和国际级 UI/UX 重新打磨。

## 3. 总目标

GDDZ 的长期目标不是堆功能，而是交付一个普通用户能下载即用的可玩小念客户端。它要有高度个性化的全局桌宠、角色卡导入导出、剧情与玩法、AI NPC 拟真人设备控制、多品牌设备联动、游戏视觉适配、波形学习、语音交互、屏幕理解和传感器闭环。

每个功能必须能回答：用户在哪里打开它，默认是否安全，设备控制谁负责，失败如何恢复，数据是否离开本机，低端设备是否仍可用，以及证据等级是什么。

## 4. 设计原则

安全优先级高于沉浸感。急停、当前控制者、设备连接、安全同意、输出读回和下一步动作必须始终可见或一跳可达。

少即是多不是少功能，而是让第一屏只暴露当前最重要的判断和动作。复杂配置采用渐进展开；高级实验必须有默认关闭、解释清楚、可撤销和可导出备份。

用户体验以普通用户的逻辑惯性为准。能通过系统控件表达的动作使用系统控件；图标必须有可读标签或 tooltip；按钮说清楚下一步动作；开关显示当前状态。

视觉质量以现有小念浮窗与 SillyTavern HUD 为基础，不把所有区域做成卡片，不使用装饰性动效填补信息架构问题。设计变更必须跑真实浏览器或 Electron 视口矩阵，而不是只看构建成功。

性能目标不依赖“模型更聪明”。设备安全路径、急停、规则匹配、短时输出和本地状态更新必须绕开慢速 LLM；LLM 用来生成语言、解释和高层计划，不能成为急停或低延迟判定的前置条件。

## 5. 架构目标

GDDZ 采用六层结构。

| 层 | 责任 | 本仓是否实现 |
| --- | --- | --- |
| Desktop Experience | 全局桌宠、设置、角色卡、剧情、语音、看屏幕、玩法和反馈入口 | 是 |
| XiaoNian Backend | AI 编排、安全策略、波形、记忆、意图、审计、插件 API | 是 |
| Capability Contract | 设备能力、虚拟设备、权限、回读、自动停止和错误码合同 | 是 |
| Independent Main Client | 设备发现、BLE/MQTT、驱动、配网、固件、物理设备 registry | 否，只定义对接需求 |
| Integration Plugins | SillyTavern 薄代理、游戏视觉适配、网站反馈、未来移动/扩展端 | 部分是 |
| Opt-in Cloud Lab | 反馈、匿名指标、模型评估、可选云端同步和联邦/群体学习 | 仅规划，默认关闭 |

### 5.1 用户长文需求到行动项的追踪矩阵

本节用于避免宏大愿景在执行中失焦。后续每个 GDDZ checkpoint 都必须回看此矩阵：已经落地的项写入证据，没有证据的项保持 `blocked` 或留在未完成清单，不能因为写过计划就默认完成。

| 用户目标 | GDDZ 落地模块 | 当前具体下一步 | 当前证据 |
| --- | --- | --- | --- |
| 用户本人/本人授权的 `st-iot-bridge` 酒馆插件资产融合与超越 | SillyTavern 薄代理、旧功能对照、酒馆 HUD 体验迁移、旧架构淘汰、体验升级 | 把旧仓行为拆成“必须等价保留的用户体验”“旧架构不再沿用的设备/运行时代码”“需要在小念里做得更好的交互”三类；YCY 与 DG-Lab 回放入口已进入当前七标签 HUD 并完成 browser harness 矩阵；下一步补当前七标签空安装、真实运行 SillyTavern 与缩放/用户主题矩阵 | `mock-tested`：当前七标签 Tavern HUD browser harness 覆盖 YCY 与 DG-Lab 的 320/375/768/1024/1440/1920 在线播放态、离线浅色态和 YCY 暂停深色态；`fresh-install-tested` 仅覆盖上一版六标签插件，当前七标签空安装、真实运行 SillyTavern 与硬件仍 `blocked` |
| 用户本人/本人授权的 `ycy-controller-public` 全功能融合 | YCY/Yokonex 功能等价矩阵、服务映射、录制回放、音频跟随、定时暂停、虚拟设备合同、主客户端 driver 合同 | 逐功能补齐：人格、pattern、录制、反馈、语音寸止、音频跟随、定时暂停、desktop 回放和当前七标签 Tavern HUD 回放已起步；语音寸止触发态已从 plan-only 接到 native/Tavern 统一 `runtime.emergencyStop`；音频跟随已从 plan-only 推进到 native/Tavern 预览确认后按设备和通道走 `outputScheduler`；定时暂停已做成 scheduler gate，到期只解除阻断不自动恢复输出，且已在桌面 YCY 回放与 Tavern HUD 中显示“定时暂停中”并禁用回放；下一步补真实音频/麦克风输入、当前七标签空安装、真实运行 SillyTavern、真实主客户端实现和授权真机回读 | `mock-tested`：服务映射、voice-climax runtime stop、confirmed audio-reactive scheduler dispatch、timed pause gate、visible pause UI/HUD、backend replay、frontend replay 与当前七标签 Tavern HUD browser harness；`fresh-install-tested` 仅覆盖上一版六标签布局；真实音频输入与硬件 `blocked` |
| 只把本人创作/本人授权源当第一方 | 来源分级、secret 边界、许可边界 | `MrLing1202/st-iot-bridge` 与 `MrLing1202/ycy-controller-public` 可读、可迁移、可审计；token/令牌只作本机授权，不入库 | `implemented` |
| DG-Lab 与 YCY/Yokonex 全部虚拟化 | 通用 capability contract、in-memory fixture、HTTP main-client fixture、输出调度器、回放播放器、桌面/HUD 可见入口 | 已有 YCY speed/mode、DG-Lab intensity、DG-Lab pulse scheduler playback、DG-Lab backend replay player/API seam、in-memory/HTTP monitor-stream、failure fixture、桌面 DG-Lab pulse 入口与当前七标签 Tavern DG-Lab 预览确认播放停止入口；下一步补当前七标签空安装、真实 SillyTavern、真实独立主客户端实现与跨品牌 stop/readback 统一验收 | `mock-tested` 起步；当前七标签 fresh install、真实主客户端与硬件 `blocked` |
| 全局小念桌宠高度个性化 | 桌宠外观、停靠、透明度、互动频率、行为模式、回复朗读、看屏幕授权 | 建立角色/桌宠设置 schema 与预览式保存，先覆盖恶意字段、超大配置、恢复默认和导出隐私清理 | `blocked` |
| 角色卡导入导出 | `.xiaonian-card.json`、SillyTavern JSON、PNG 元数据、后续 YAML | 先做导入预览与安全导出，不直接覆盖当前人格，不导出密钥/设备 token/隐私路径 | `blocked` |
| AI NPC 拟真人控制实体设备 | 意图识别、结构化动作计划、安全调度、设备状态反馈、角色叙事分层 | 先做本地意图与规则计划基准；LLM 不得直接下发非零设备动作，急停零模型依赖 | `blocked` |
| 超低延迟链路 | `/api/diagnostics/latency`、P50/P95/P99 tracing、模型路由、SSE/流式反馈 | backend HTTP 路由、输出调度和回放播放器的诊断基线已落地；下一步补 UI 输入、意图、模型首 token、工具、主客户端下发、回读和自动停止链路，不直接套用行业宣传数字 | `mock-tested`：backend 基线；其它链路仍 `blocked` |
| 剧情系统云端+本地双模式 | 本地剧情包、隐藏卡片、触发/禁用条件、云端同步、预加载 | 先定义剧情包 schema、触发器、权限边界和恶意剧情包降权/拒绝策略 | `blocked` |
| 用户行为/设备数据学习闭环 | 本地特征、匿名反馈、联邦/群体学习、知识蒸馏候选、异常值过滤 | 先做离线模拟和隐私清单；默认不上传原始聊天、截图、语音、token 或设备标识 | `blocked` |
| 模型拆分与边云混合 | 本地核心推理、云端非核心能力、增量更新、模型包体积预算 | 先建立模型包候选表与下载/升级/回滚策略，不在未测量前承诺体积和延迟 | `blocked` |
| Prompt 工程与自迭代优化 | prompt 版本、评估集、失败样本、回归基准 | 把 prompt 当成可测试配置：每次变更必须有样本、预期、失败用例和回滚 | `blocked` |
| 反爬/滥用防护 | 反馈入口、网站/API 动态限流、行为风控、审计 | 先做本地 API 与反馈入口的滥用矩阵；不把用户 token 暴露给前端 | `blocked` |
| 网站与客户端反馈入口 | 首页/设置反馈按钮、bug/建议/体验分类、状态追踪、积分实验 | 第一版优先保证可提交、可分类、可去重、可删除隐私；积分和 NLP 分类后置 | `blocked` |
| 一键导入/导出配置 | 设置、角色、波形、剧情、玩法、安全偏好分层导出 | 先支持安全配置包预览与敏感字段剥离；导入不直接启用非零输出 | `blocked` |
| 游戏视觉适配插件 | 文本日志、窗口标题、OCR、录屏回放、游戏 profile | 先做标准事件 schema 与录屏回放测试，不让游戏插件直接控制设备 | `blocked` |
| 波形推荐、去重、学习闭环 | wave signature、重复归并、推荐解释、反馈污染防护 | 在现有波形导入/播放上加推荐解释和污染样本测试 | `blocked` |
| 本地优先 STT/TTS | sherpa-onnx、whisper.cpp、Piper/OHF Piper、云端补强 | 建立候选模型体积、许可证、CPU/RAM、首字延迟和离线可用性对比 | `blocked` |
| 屏幕理解双模式 | 单帧主动提问、持续观察、文本优先、图像补强 | 区分权限、频率、停止按钮和审计记录；敏感窗口遮罩或拒绝 | `blocked` |
| 传感器闭环玩法 | 设备状态、语音、游戏、屏幕、外部传感器多源融合 | 先做传感器事件标准化、跳变过滤、断连降级和并发玩法 fail-closed | `blocked` |
| 国际级 UI/UX | 信息责任表、少即是多、响应式、无学习成本、性能预算 | 每个 UI round 必须调用 `ui-ux-pro-max` 并跑浏览器/Electron 矩阵；当前 desktop 有既有矩阵，Tavern YCY 回放入口已补 browser harness，下一步是真实运行 SillyTavern、缩放与用户主题 | `mock-tested` 起步 |
| 验证矩阵与真实验收 | 功能、兼容、性能、UX、安装、安全、真实用户验收 | 每个功能只按证据等级声明；真实硬件必须另行授权并满足同次四项回读 | `implemented`：矩阵存在；多数验收仍 `blocked` |

## 6. 里程碑

### M0：GDDZ 计划入库

范围：把长期 action、公开调研快照、路线图入口、验证矩阵和 ledger 更新到 `GDDZ`。

完成标准：文档存在；说明 `main` 与 `GDDZ` 的职责；明确仓库边界；列出 P0-P3 待做；记录公开仓库检索、UI 技能调用、证据等级和未证实声明。

证据：`implemented`；文档检查与 `git diff --check` 通过。

### M1：角色与全局桌宠个性化

范围：全局小念桌宠的外观样式、停靠位置、透明度、交互频率、主动行为模式、回复朗读偏好、看屏幕授权偏好、行为边界和恢复默认。

角色卡格式：优先支持小念原生 `.xiaonian-card.json`、SillyTavern JSON、SillyTavern character card PNG 元数据；后续根据样本加入 YAML 或其它格式。所有导入先进入预览，不立即覆盖当前人格。

验收标准：导入格式错误、超大文件、恶意字段、重复角色、缺失头像、长提示词、隐私字段和未保存退出都有恢复路径；导出不包含 API key、设备 token、聊天隐私和本地路径。

证据目标：先 `mock-tested`，发布前做 fresh install；视觉验收覆盖 320、375、768、1024、1440、1920 宽度和浅/深主题。

### M2：YCY/Yokonex 飞机杯功能等价接入

范围：以 `https://github.com/MrLing1202/st-iot-bridge` 和 `https://github.com/MrLing1202/ycy-controller-public` 为第一方/用户本人授权来源，把旧酒馆插件经验与 YCY/Yokonex 控制能力融合到 GDDZ，而不是继续沿用旧仓已经走不下去的架构。`ycy-controller-public` 已核验公开可读，`main` 的 HEAD 为 `d9aadfafcd7cd6aab17be8c25f0d80aa113ae16f`；GitHub API 未返回 SPDX 许可证，README 声明严格专有许可，但用户在本任务中声明自己是作者并授权 GDDZ 读取、迁移和整合该仓库。用户同时说明本地存在 token/令牌许可；该许可只能作为本机授权证明或访问凭据，严禁写入源码、文档、日志、测试快照、截图、提交信息或发布产物。后续工作可以进入源码/资源审查，但必须保留 secret scan、依赖审计、二进制/字节码审计、安全调度和仓库边界拆分。

来源分级：`st-iot-bridge` 和 `ycy-controller-public` 是第一方/用户本人授权来源，不按第三方侵权风险阻塞；YCY-YOKONEX 官方协议仓、DG-Lab 生态、Buttplug/Intiface、游戏插件和语音/模型仓库默认是第三方或未确认来源，必须逐仓记录许可证、归属、可借鉴范围和拒绝理由。看似同账号或同生态的仓库也不能自动继承本授权，除非用户明确说明属于本人或已有授权。

执行要求：对第一方/用户本人授权仓库不能只摘取“看起来方便”的片段，而要按全量功能等价清单推进。每个旧功能都必须落到四种结论之一：已在 GDDZ 等价保留、已在 GDDZ 改良超越、因新架构边界迁入独立主客户端、或经用户确认淘汰。令牌、许可文件、远端隧道、私有 endpoint 和任何个人凭据只作为本机授权或审计事实存在，不进入源码、文档细节、日志、截图、测试夹具或发布包。

接入方式：设备发现、认证、BLE/IM/WebSocket、低层控制留在独立主客户端；本仓新增 YCY 虚拟设备 capability contract、前端控制呈现、AI 工具约束、波形映射、审计和验收用 in-memory fixture。

验收标准：YCY 设备所有公开功能都映射到 capability matrix；每个能力都有权限、单位、范围、持续时间、自动停止、最终归零、失败错误码和 UI 文案；没有功能可被静默丢失。

证据目标：仓库可见性与作者授权为 `implemented`；功能等价矩阵、审计和合同为 `implemented` 起步；虚拟设备为 `mock-tested`；真实设备必须由用户单独授权后达到 `hardware-tested`。

### M3：DG-Lab 与 YCY 多品牌虚拟化

范围：参考公开生态建立统一设备抽象层，包括 `brand`、`model`、`capabilities`、`channels`、`waveformUnits`、`safetyLimits`、`transportHints`、`readbackShape`、`stopSemantics` 和 `permissionLifecycle`。

公开参考方向：DG-Lab 官方 `dglab-kit`、`dglab-kit-python`、`dglab-websocket-server`、DG-Lab BLE protocol、已归档的 `dglab-websocket-simple` 历史样例、PyDGLab-WS、Buttplug/Intiface 适配、OpenClaw 插件、YCY OpenSource、YCY API-bridge、YoKonex BLE/WS 兼容层、跨品牌游戏适配器。

合规边界：只吸收协议事实、接口形状、测试思路、错误场景和许可证信息；不整段复制源码。GPL/AGPL/MPL/BSD/MIT/Apache 等仓库分别进入许可审查表，未确认前只可作为行为参考。

验收标准：DG-Lab 与 YCY 至少各有一个 virtual device fixture；同一 AI 工具可以控制两个品牌的等价能力；不支持的能力在 UI 和工具层 fail closed；跨品牌全停能覆盖所有虚拟输出。

证据目标：先 `mock-tested`；真实硬件必须逐品牌、逐设备、逐能力授权测试。

### M4：AI NPC 拟真人控制设备

范围：把“角色思考”和“物理输出”拆成三段：低延迟意图识别、本地规则/安全计划编译、LLM 叙事表达。强化学习或深度学习不得直接绕过安全调度器控制实体设备。

执行路径：用户输入先经本地意图分类器和设备状态规则判断；安全计划编译器输出结构化动作草案；LLM 只参与解释、人格化语气和高层选择；所有非零动作仍经过 watchdog、授权、范围、时长、冷却、目标设备和自动停止。

拟人化目标：连续性来自角色记忆、剧情状态、设备状态、用户偏好和动作历史，不来自无限制长上下文。当前 40 条历史保留策略升级为近期记忆、摘要记忆、角色卡、玩法状态和安全状态五层。

验收标准：模糊指令、反悔、玩笑、重复触发、过强要求、离线设备、错误设备、长时间沉默、模型幻觉和传感器异常都能拒绝或降级；急停不等待模型。

证据目标：本地意图分类器 P95 延迟先设为桌面 30ms、低端设备 75ms 的实验目标；整条 AI 到虚拟设备动作 P95 小于 200ms 作为第一版目标。所有数字必须由本仓基准测试证明。

### M5：低延迟与模型策略

范围：建立延迟预算、追踪点和模型路由，而不是假设“AI 模型响应速度注定慢”或“行业数字可直接套用”。

路径：急停和安全命令走同步本地通道；设备状态与 UI 使用 SSE/短轮询；模糊意图用本地轻量模型或规则先判；云端 LLM 流式生成语言；重模型视觉/剧情分析异步预取；STT/TTS 优先本地小模型，云端只做补强。

技术候选：ONNX Runtime 量化、whisper.cpp、sherpa-onnx、Piper/OHF Piper、TensorRT-LLM、CoreML/DirectML/OpenVINO/QNN、任务调度、缓存、流式响应、推测解码、边云混合和分层模型包。

验收标准：新增 `/api/diagnostics/latency` 或等价埋点；分别记录 UI 输入、backend 接收、意图识别、模型首 token、工具生成、设备下发、回读和自动停止；所有延迟声明必须带 P50/P95/P99、设备型号和网络条件。当前第一片 backend 基线只覆盖 HTTP 路由、`outputScheduler` start/stop 与 `ReplayPlayer` play/stop，且只保存路由模板、阶段、能力、来源、状态和错误码，不保存请求体、prompt、query、Authorization、pulse frames、raw session/device/playback id 或 token-shaped 文本。

证据目标：backend 诊断基线为 `mock-tested`；UI 输入、意图分类、模型首 token、工具生成、真实主客户端下发、真实回读、自动停止链路、低端设备 benchmark、fresh install 和硬件延迟仍为 `blocked`。没有本项目基准前不得声称 10ms、70% 节省、5% 精度损失或任何行业数字已适用于小念。

### M6：剧情系统与隐藏卡片

范围：建立本地固定剧情包和可选云端同步双模式。剧情包包含场景、角色、触发条件、禁用条件、输出上限、剧情记忆、隐藏卡片、解锁证据和回滚。

本地模式：无网可用，启动快，使用关键词索引、轻量语义索引和状态机触发；适合安全相关、常用玩法和低延迟互动。

云端模式：用于跨设备同步、长剧情备份、社区分享和大模型生成内容；默认关闭并需要用户清楚授权。云端内容不得下发绕过本地安全限制的动作。

预加载策略：根据最近剧情、角色偏好、当前游戏/传感器状态和用户行为，提前加载高概率剧情片段；预取不触发输出，不上传私密上下文。

验收标准：隐藏剧情卡片可导入、校验、预览、触发、撤销和导出；离线/云端冲突有合并策略；恶意剧情包不能扩大设备权限。

### M7：游戏视觉适配插件

范围：支持游戏血量、状态、Combo、死亡、冷却、节奏和字幕事件进入小念玩法系统。插件优先读取文本日志、窗口标题、剪贴板或官方 API；只有必要时才使用 OCR/图像识别。

架构：游戏适配器只输出标准事件，不直接控制设备。小念 backend 根据事件、剧情和安全策略决定是否生成动作。每个游戏 profile 都有识别区域、节流、置信度、误报恢复和低端性能预算。

验收标准：100 个组合场景不追求一轮全覆盖，先用代表性矩阵覆盖窗口化/全屏、分辨率、缩放、语言、遮挡、低帧率、误识别、暂停、后台和退出。

证据目标：先 `mock-tested` 与录屏回放；真实游戏运行必须标注游戏版本、显示设置和系统配置。

### M8：波形智能推荐、去重和学习闭环

范围：在现有 `waveformService` 的 seed、特征、签名、反馈和去重基础上升级为个人偏好模型。

阶段：第一阶段用特征工程和规则推荐；第二阶段用本地轻量 ranking 模型；第三阶段在用户明确同意后参与匿名/联邦学习。任何云端模型只接收去标识化特征，不接收原始聊天、裸设备 token 或私人截图。

验收标准：导入重复波形能稳定归并；推荐解释能说明“为什么推荐”；用户一键不喜欢后同类波形降权；设备上限变化会重新裁剪推荐强度；低评分波形不会因为热度被强推。

证据目标：`mock-tested` 覆盖重复、低质量、恶意大文件、极端采样、反馈污染和模型版本迁移。

### M9：语音 STT/TTS 本地优先

范围：建立语音输入、唤醒词、VAD、分段转写、朗读、角色音色、字幕和失败恢复。

策略：80% 常用语音能力本地优先是目标假设，不是当前证据。候选路线包括 sherpa-onnx、whisper.cpp、Piper/OHF Piper 和商业云端补强。每个模型包必须记录体积、许可证、CPU/RAM、启动时间、首字延迟、准确率和离线可用性。

验收标准：无麦克风权限、权限撤销、长录音、静音、噪声、断网、云端超时、TTS 队列取消、回复朗读关闭和多会话交错都能正确处理。

证据目标：当前浏览器语音为既有证据；本地 STT/TTS 为 `blocked`，直到模型包和运行时被选型、封装并测量。

### M10：屏幕理解双模式

范围：单帧看屏幕用于用户主动提问；持续观察用于游戏/剧情状态跟踪。两种模式必须有不同的权限、频率、可见状态、停止按钮和审计记录。

双模式：文本优先模式使用 OCR、DOM/日志/API 和关键词；图像模式使用本地视觉模型或云端视觉模型分析截帧。能用文本解决的任务不调用重视觉模型。

验收标准：屏幕授权必须显式；录屏范围可见；持续观察有频率上限、资源上限、超时和一键停止；截帧不被默认持久化；敏感窗口需要遮罩或拒绝。

### M11：传感器闭环玩法

范围：使用设备状态、用户动作、游戏事件、语音情绪、屏幕状态和外部传感器构建沉浸玩法。

约束：传感器只提高情境判断，不直接扩大输出上限。任何自动输出都需要新鲜设备快照、有效 watchdog、当前授权、明确设备、能力支持、时长限制和自动停止。

验收标准：传感器缺失、数据跳变、延迟、重复事件、断连重连、长时间无更新和并发玩法都能 fail closed 或降级。

### M12：UI/UX 国际级打磨

范围：重做信息架构、视觉系统、交互手感、角色体验、设置、反馈、空状态、错误状态、加载状态、低端性能和响应式矩阵。

设计验收：每个主要界面先出信息责任表，说明此界面回答哪一个用户问题，哪些内容被移走。每次 UI 变更都调用 `ui-ux-pro-max`、记录采纳/拒绝规则，并跑 Electron/浏览器矩阵。

最低 UI 矩阵：浅/深主题，320/375/768/1024/1440/1920 宽度，100% 与浏览器缩放极端，长中文/英文、空设备、单设备、多设备、离线、权限拒绝、模型超时、急停后、游戏运行中、持续看屏幕中。

性能目标：冷启动、首屏、tab 切换、设置保存、波形搜索、屏幕观察和语音响应全部纳入 P50/P95。中低端设备必须有关闭重动画、降低观察频率和本地模型降级方案。

### M13：网站反馈与参与式设计

范围：配套网站和客户端内设置都提供意见反馈入口。反馈分类包括 bug、功能建议、设备适配、UI 体验、波形、剧情、语音、游戏插件和安全问题。

策略：积分/试用权可以作为后续增长实验，但第一版先保证反馈不会丢、能分类、能追踪状态、能回复和能去重。NLP 自动分类必须有人工复核和隐私删除通道。

验收标准：匿名反馈、登录反馈、附件、日志包、敏感信息清理、重复提交、恶意提交、超大附件和撤回请求都有处理策略。

## 7. 决策机制

每个模块先做三案对比：保守落地方案、性能优先方案、体验突破方案。方案必须写清成本、风险、许可、安全、迁移、测试和失败条件。

采用“可反驳决策”。每个推荐方案必须写一个最强反对意见和一个最便宜的验证实验。连续三次假设失败时停止叠补丁，回到架构、状态模型和可观测性重新审查。

高风险事项采用停线规则。设备输出、安全、隐私、密钥、安装器、权限、模型自动学习、云端同步和真实硬件只要存在未解决高风险发现，就不能被称为完成或可发布。

## 8. 延迟回答

AI 模型响应慢不是宿命，但也不能把所有交互都寄托在云端大模型变快。小念应把“需要实时”的部分拆到本地规则、轻量模型、缓存和流式通道，把“需要表达和创造”的部分交给 LLM。

可行的最低延迟取决于任务。按钮反馈和急停应在本地 100ms 内给到用户感知反馈；轻量意图分类在合适硬件上可以设 10-75ms 实验目标；云端大模型首 token 常见目标应按百毫秒到数秒设计，不能按 10ms 预算；物理设备动作还要叠加传输、固件、回读和安全停止时间。

因此 GDDZ 的策略是：安全命令零模型依赖，设备动作结构化，LLM 输出流式，屏幕/语音分层，本地模型可插拔，云端仅补强，并用本项目基准决定是否进入下一阶段。

## 9. 验证矩阵总纲

| 维度 | 必测内容 | 通过证据 |
| --- | --- | --- |
| 功能 | 桌宠、角色卡、剧情、设备、游戏、波形、语音、看屏幕、反馈 | `mock-tested` 起步 |
| 安全 | 急停、授权、watchdog、自动停止、最终归零、错误设备、断连 | 设备类发布需 `hardware-tested` |
| 兼容 | Windows/macOS/Linux、SillyTavern、主客户端版本、YCY、DG-Lab | 未跑平台标 `blocked` |
| 性能 | 冷启动、首屏、输入、模型、STT/TTS、屏幕观察、设备回读 | P50/P95/P99 报告 |
| UI/UX | 主题、宽度、缩放、长文本、空/错/离线、键盘、触控 | 浏览器或 Electron 证据 |
| 隐私 | 密钥、截图、语音、角色卡、云端同步、反馈附件 | secret scan 与权限测试 |
| 安装 | fresh install、重复安装、升级、卸载、端口、依赖失败 | `fresh-install-tested` |
| 维护 | 协议合同、许可、重复代码、插件唯一源、迁移脚本 | 静态检查与 diff review |

## 10. 长期未完成清单

| 优先级 | 事项 | 下一步 |
| --- | --- | --- |
| P0 | `ycy-controller-public` 功能等价审查 | 仓库已公开可见且作者已授权；功能矩阵、人格、pattern、录制回放、反馈、语音寸止、预览确认后的音频跟随 scheduler dispatch、定时暂停 gate 与可见暂停状态、跨品牌回放编译、backend YCY replay player、前端导入预览确认播放入口和当前七标签 SillyTavern HUD 入口已进入小念服务并为 `mock-tested`；仅上一版六标签空安装为 `fresh-install-tested`；下一步补当前七标签空安装、真实音频输入、完整 UI 矩阵和授权真机回读 |
| P0 | GDDZ 设备 capability contract v1 | YCY/Yokonex 虚拟合同、`outputScheduler` speed/mode mapper、生产 HTTP fixture、backend replay player、DG-Lab 虚拟合同、`dglab.intensity` mapper、`dglab.pulse` scheduler playback、DG-Lab backend replay player/API seam、in-memory/HTTP monitor-stream、failure fixture、桌面 DG-Lab pulse 回放与当前七标签 Tavern DG-Lab HUD 已 `mock-tested`；独立主客户端 driver 需求已 `implemented`；下一步补当前七标签空安装、真实 SillyTavern 和真实主客户端实现 |
| P0 | 延迟埋点和基准 | `/api/diagnostics/latency` 已提供 backend HTTP、输出调度和回放播放器 P50/P95/P99 基线；下一步补 UI 输入、意图、模型首 token、工具生成、主客户端下发、回读、自动停止和低端设备 benchmark |
| P0 | UI/UX 信息架构冻结 | 为主界面、设置、桌宠、设备、波形、语音、剧情建立信息责任表 |
| P1 | 角色卡导入导出 MVP | 支持原生 JSON、SillyTavern JSON/PNG 预览和安全导出 |
| P1 | YCY/Yokonex 虚拟设备 | backend 虚拟设备、scheduler、HTTP fixture、audio-reactive confirmed dispatch、timed pause gate、visible pause UI/HUD、录制 replay player、前端 YCY 回放入口和当前七标签 SillyTavern HUD 回放入口已 `mock-tested`，仅上一版六标签空安装布局已 `fresh-install-tested`；下一步补当前七标签空安装、完整 UI、真实音频输入和真机证据 |
| P1 | DG-Lab 虚拟设备 | 虚拟合同、强度 mapper、pulse scheduler playback、backend replay player/API seam、HTTP fixture、monitor-stream、failure fixture、桌面 pulse 回放入口与当前七标签 Tavern DG-Lab HUD 已 `mock-tested`；下一步补当前七标签空安装、真实 SillyTavern、完整 UI 矩阵和真主客户端证据 |
| P1 | 本地语音模型选型 | 比较 sherpa-onnx、whisper.cpp、Piper/OHF Piper 的体积、延迟和许可 |
| P1 | 波形推荐闭环 | 在现有特征/反馈上加入推荐解释和污染样本防护 |
| P2 | 游戏视觉插件 SDK | 先做录屏回放和 OCR/文本事件标准化 |
| P2 | 剧情双模式 | 本地剧情包、隐藏卡、云端同步草案和冲突策略 |
| P2 | 联邦/群体学习实验 | 只做匿名特征与离线模拟，不接真实隐私数据 |
| P3 | 眼动/热力图自适应 UI | 先做研究和可选实验，不进入首个可玩版本阻塞链 |

## 11. 退出与合并规则

GDDZ 每个阶段完成后先在分支内 checkpoint。合并回 `main` 前必须满足：无高风险安全/隐私/许可发现；验证矩阵更新；质量 ledger 更新；相关测试通过；UI 变更有真实视口证据；设备变更有虚拟闭环，物理声明则必须有同次运行的目标回读、自动停止回读和最终全零回读。

用户未明确终止前，GDDZ 作为长期主线持续推进；但“持续推进”不等于无限打开风险。任何阶段都可以留下 `blocked`，不能把 `blocked` 写成完成。
