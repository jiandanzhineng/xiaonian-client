# GDDZ 公开设备生态调研快照

日期：2026-08-08。

目的：为 GDDZ 分支的 YCY/Yokonex、DG-Lab、游戏视觉、语音和低延迟路线建立公开资料索引。本文只记录公开可见信息、许可证线索和可借鉴的设计思路；不得直接复制第三方源码。私有协作者仓库必须在用户登录授权后另行记录。用户补充的 `https://github.com/MrLing1202/ycy-controller-public` 是 GDDZ 的 P0 必读来源；用户随后声明自己是该仓库作者，已授权本任务为 GDDZ 读取并整合该仓库。

## 1. 检索方式

本轮执行了 GitHub Search API 公开仓库检索，查询词包括：

| Query | 用途 |
| --- | --- |
| `dglab topic:dg-lab` | DG-Lab 主题仓库 |
| `"DG-LAB" "WebSocket"` | 郊狼 WebSocket 生态 |
| `"DG-LAB" "BLE"` | 郊狼 BLE 与本地驱动 |
| `"dglab" "buttplug"` | Buttplug/Intiface 适配 |
| `yokonex` | 役次元/Yokonex 泛查询 |
| `"YCY-YOKONEX"` | 役次元官方与相关生态 |
| `"役次元"` | 中文生态 |
| `"郊狼" "WebSocket"` | 中文郊狼 WebSocket 生态 |
| `git ls-remote https://github.com/MrLing1202/ycy-controller-public.git HEAD` | 用户补充的 YCY 控制器仓库可见性核验 |

2026-08-08 刷新追加了 GitHub API 组织与仓库检索：`orgs/dungeonlab-open/repos`、`orgs/YCY-YOKONEX/repos`、`dglab dg-lab websocket bluetooth coyote`、`yokonex ycy controller websocket bluetooth`、`役次元 Yokonex`、`郊狼 DG-Lab WebSocket BLE`、`buttplug dg-lab`，以及用户点名仓库 `securitylab/claude-tengu-analysis`、`KCDC2038/guijizhixia-KCDC`、`yomo40/dglab_yokonex-charging-panel`、`CiE-XinYuChen/YoKonex-BLE-WS`、`MrLing1202/st-iot-bridge`、`MrLing1202/ycy-controller-public` 和 `MrLing1202/astrbot_plugin_YCY_YoKonex` 的单仓库元数据查询。

同日 UI 回放入口之后再次刷新公开搜索：`gh search repos "yokonex"`、`"YCY-YOKONEX"`、`"dglab"`、`"DG-LAB WebSocket"`、`"郊狼 WebSocket"`、`"dungeonlab-open"`。新增或重新确认的参考候选包括 `tzwgoo/yokonex-device`、`tzwgoo/Yokonex-Gamehub-Adapter`、`tzwgoo/Terraria-YOKONEX`、`tzwgoo/Bililive-YOKONEX`、`Carumbad/HomeAssistant_YokoNex-EnemaMachine`、`lxyddice/DGLabMouseListener`、`ccvrc/DG-LAB-VRCOSC`、`OpenDGLab/OpenDGLab-Desktop`、`OpenDGLab/OpenDGLab-Core`、`OpenDGLab/OpenDGLab-Connect`、`OpenDGLab/OpenDGLab-OpenProtocol`、`bilbillm/DGLab-Craft`、`VoiceLinkVR/VoiceLinkDGLAB`、`berry-coding/DgLab-Websocket-Server` 等。它们未进入源码级采用，只扩展长期参考索引。

2026-08-09 根据用户要求再次刷新公开检索，执行 `gh search repos "yokonex"`、
`"YCY-YOKONEX"`、`"dglab"`、`"DG-Lab"`、`"郊狼 WebSocket"`、`"dglab websocket"`、
`"DG-Lab-Coyote Game"`、`"buttplug dg-lab"` 和 `"dungeonlab-open"`。`yokonex` 与
`YCY-YOKONEX` 返回了近期活跃的 YCY/Yokonex 候选，`dglab`、`DG-Lab`、`dglab websocket`
和 `DG-Lab-Coyote Game` 返回了 DG-Lab/郊狼协议、桌面、游戏、语音、LLM 与事件触发
候选；`郊狼 WebSocket`、`dungeonlab-open` 等查询在本轮 `gh search repos` 下返回空
结果，因此不能把单一查询写法当成生态不存在的证据。新增或重新确认的候选包括
`CiE-XinYuChen/yokonex-awesone`、`CiE-XinYuChen/YokoNex-OpenCLI`、
`tzwgoo/keybord-link-yokonex`、`tzwgoo/STS2-Link-YOKONEX`、
`tzwgoo/BiliLive-YOKONEX-App`、`undivisible/ycyestim`、
`hyperzlib/DG-Lab-Coyote-Game-Hub`、`LYQBING/DG-Lab-Game-Controller`、
`lyqbice/DG-Lab-For-Unity-And-C-Sharp`、`CaiJi-ikun/DG_LAB`、
`YingXIAmour/DG-Lab-Punishment`、`Ljzd-PRO/nonebot-plugin-dg-lab-play`、
`YuuLuo/DG-Lab-Mod`、`WastingMisaka/DG-Lab-Warden`、`RC-CHN/astrbot_dg_lab_plugin`、
`CaPowo/DGBOT`、`XiaoLan9999/maimai-dghub-link`、`QNV5/Dglab-Websocket-api` 和
`nxibjzC/DglabWebControl`。本轮补充 web 检索还命中
`OpenEStimCtrl/OpenEStimCtrl` 与 `OpenEStimCtrl/OpenEStimCtrl-Android`，覆盖 DG-Lab、
YokoNex、Buttplug 与 Android 等跨端控制方向；其 AGPL-3.0 许可意味着只能进入强许可
隔离参考或行为/测试思路队列，不能把源码直接融合进本仓。这些条目只表示公开检索命中；
源码阅读、许可证兼容性、维护质量、安全边界和是否采纳仍是后续逐仓工作。

2026-08-09 用户进一步澄清：`ycy-controller-public` 是用户本人第一方可融合来源，
但它不是 YCY/Yokonex 品牌全量协议或全量生态功能的替代物。YCY/Yokonex 要像 DG-Lab
一样按品牌设备族处理，持续检索并优先读取官方协议、官方接口和详细文档，再把第三方
公开实现作为许可隔离参考。补充执行 `gh search repos "yokonex"`、
`gh search repos "YCY Yokonex"`、`gh search repos "dglab bluetooth protocol"`，
并单仓库查看 `YCY-YOKONEX/YCY-YOKONEX-OpenSource`、
`YCY-YOKONEX/API-bridge`、`dungeonlab-open/dglab-bluetooth-protocol`。当前公开元数据
显示：`YCY-YOKONEX/YCY-YOKONEX-OpenSource` 描述为“役次元开源”，主题含
`estim/yiciyuan/yokonex/ycy`，2026-08-08 更新，GitHub API 未给出 SPDX 许可证；
`YCY-YOKONEX/API-bridge` 描述为“役次元玩具控制接口 IM 协议转 HTTP & WebSocket”，
主题含 `ycy/yokonex`，2026-07-17 更新，GitHub API 未给出 SPDX 许可证；
`dungeonlab-open/dglab-bluetooth-protocol` 描述为 “The Bluetooth Protocol Of DG-LAB
Devices”，主题含 `bluetooth/coyote3/dg-lab`，2026-08-08 更新，GitHub API 未给出 SPDX
许可证。以上条目优先进入协议事实、接口形状、错误语义、波形/事件能力和测试矩阵的
阅读队列；许可证未明不等于可复制源码。

2026-08-09 用户再次强调范围：`YCY 控制`、`YCY/Yokonex 品牌功能`、`DG-Lab/郊狼
品牌功能` 和所有波形工作台是品牌级长期目标，不同于用户本人
`ycy-controller-public` 的第一方功能融合。重新用浏览器打开公开页面核对：
`YCY-YOKONEX/YCY-YOKONEX-OpenSource` README 覆盖蓝牙协议、IM 协议、WebSocket
和 HTTP 协议；`YCY-YOKONEX/API-bridge` README 明确是 IM 协议转 HTTP 与
WebSocket 的桥接服务，并列出状态、发送指令、重连、心跳和接口文档入口；
`dungeonlab-open/dglab-bluetooth-protocol` README 列出 DG-Lab 蓝牙协议 V2/V3、
脉冲波形解释、爪印按钮传感器、灵猫边缘控制传感器和负鼠振动控制器等协议资料。
这些事实必须进入 YCY/Yokonex 与 DG-Lab 的品牌级能力矩阵；非本人源码仍按许可证
隔离，仅抽取协议事实、行为样例、错误语义和测试夹具思路。

限制：未登录 GitHub API 有速率限制；GitHub 搜索排序和可见性会变化；私有仓库、被删除仓库、组织内仓库和搜索未命中仓库不能被称为已覆盖。`securitylab/claude-tengu-analysis`、`KCDC2038/guijizhixia-KCDC` 和 `MrLing1202/st-iot-bridge` 在未登录 GitHub API 下返回 404；前两个按“可能私有或不可见的第三方/协作者来源”记录，`MrLing1202/st-iot-bridge` 根据用户说明和本项目上下文按第一方/用户本人创作资产处理，不能因为 API 404 被误判为不存在或第三方。后续核验确认 `ycy-controller-public` 公开可读，`main` 的 HEAD 为 `d9aadfafcd7cd6aab17be8c25f0d80aa113ae16f`，另有 `test/audio-reactive-controller` 分支。GitHub API 未返回 SPDX 许可证；README 声明严格专有许可，但用户在本任务中声明自己是作者并授权 GDDZ 读取、迁移和整合该仓库。用户同时说明本地存在 token/令牌许可；该许可只能作为本机授权证明或访问凭据使用，严禁写入源码、文档、日志、测试快照、截图、提交信息或发布产物。后续限制转为工程和安全边界：不得泄露密钥，不得未经审计引入二进制/字节码，不得绕过小念安全调度器，不得把本应属于独立主客户端的 BLE/MQTT/固件运行时代码塞回本仓。

## 2. 来源分级

| 分级 | 当前来源 | 权限状态 | GDDZ 处理方式 |
| --- | --- | --- | --- |
| 第一方/用户本人授权 | `https://github.com/MrLing1202/st-iot-bridge`、`https://github.com/MrLing1202/ycy-controller-public` | 用户声明 `st-iot-bridge` 与 `ycy-controller-public` 属于本人创作或本人授权资产；`ycy-controller-public` 另有本地 token/令牌许可但不得入库 | 可进入功能等价、源码/资源审查、迁移设计和测试；仍需 secret/dependency/binary 审计和安全调度证明 |
| 官方/近官方协议与接口事实来源 | `YCY-YOKONEX/YCY-YOKONEX-OpenSource`、`YCY-YOKONEX/API-bridge`、`dungeonlab-open/dglab-bluetooth-protocol`、`dungeonlab-open/dglab-kit*` 等 | 仍需逐仓核验许可证和权利边界；官方协议事实优先于第三方猜测，但源码复制仍受许可证约束 | 优先读取协议、接口、错误码、状态推送、心跳、重连、读回和安全约束，转为独立兼容实现与测试矩阵 |
| 第三方开源/公开参考 | YCY/Yokonex、DG-Lab、Buttplug、游戏适配、语音/模型等非用户本人作者仓库 | 仅按各自许可证、公开协议事实和合理引用边界使用 | 记录许可证、维护状态、可借鉴行为、拒绝理由；未确认兼容前不复制源码或受保护资源 |
| 未确认归属/同生态候选 | `MrLing1202/astrbot_plugin_YCY_YoKonex`、看似相关、同账号、协作者或用户尚未明确归属的仓库 | 不自动继承 `st-iot-bridge` 或 `ycy-controller-public` 的授权 | 先向用户或仓库元信息确认归属，再决定第一方整合或第三方审查路径 |
| 私有/不可见候选 | `securitylab/claude-tengu-analysis`、`KCDC2038/guijizhixia-KCDC` | 未登录 API 返回 404，不能判断不存在、私有或已删除 | 需要用户登录授权或提供可读副本后再审计；当前不作为实现依据 |

## 3. YCY/Yokonex 相关仓库

| 仓库 | 公开信息 | 许可线索 | GDDZ 用法 |
| --- | --- | --- | --- |
| https://github.com/MrLing1202/st-iot-bridge | 原酒馆插件/桥接库；未登录 API 返回 404，但用户上下文确认其为本人创作或本人授权资产 | 第一方/用户本人授权；若访问需要 token，不得暴露或入库 | 作为旧功能、SillyTavern 接入、UI/玩法迁移和历史行为对照的一等来源；不再把旧架构直接塞进新仓 |
| https://github.com/MrLing1202/ycy-controller-public | 用户补充的 BLE 设备 AI 人格控制引擎；公开目录包含 README、启动脚本、依赖清单、静态/模板目录和若干 `.pyc` 交付文件 | 第一方/用户本人授权；本地 token/令牌许可不得暴露或入库 | P0 必读来源；先做功能等价矩阵、secret/dependency/binary 审计和仓库边界拆分，再把可迁移能力接入 GDDZ |
| https://github.com/YCY-YOKONEX/YCY-YOKONEX-OpenSource | 官方/近官方开源仓，描述为“役次元开源”，主题含 `estim/yiciyuan/yokonex/ycy` | GitHub API 未给出 SPDX | YCY/Yokonex 品牌级 P0 协议事实来源；先读蓝牙、IM、WebSocket、HTTP、波形和设备状态文档，不复制源码 |
| https://github.com/YCY-YOKONEX/API-bridge | IM 协议转 HTTP 与 WebSocket，公开描述覆盖玩具控制接口、协议转换、HTTP/WebSocket | GitHub API 未给出 SPDX | YCY/Yokonex 品牌级 P0 接口事实来源；借鉴桥接边界、状态推送、心跳、错误码和重连测试 |
| https://github.com/CiE-XinYuChen/YoKonex-BLE-WS | 役次元主机兼容 DG-Lab App Socket 控制终端和 Python 库，含本地蓝牙客户端与协议转换层 | BSD-3-Clause | 借鉴跨品牌兼容层和协议转换，不搬 BLE runtime 到本仓 |
| https://github.com/CiE-XinYuChen/yokonex-awesone | YokoNex 资料索引/awesome 仓库 | 无 SPDX | 用作发现入口；每个下游链接仍单独审查 |
| https://github.com/CiE-XinYuChen/YokoNex-OpenCLI | YokoNex Bluetooth Union CLI | 无 SPDX | 主客户端 CLI/蓝牙行为候选；不把低层 runtime 移入本仓 |
| https://github.com/yomo40/dglab_yokonex-charging-panel | C# + Avalonia 跨平台桌面应用，连接 DG-Lab 和 Yokonex；2026-08-06 仍有更新 | GPL-3.0 | 借鉴功能矩阵、游戏事件和跨品牌抽象；源码需许可审查，不复制到本仓 |
| https://github.com/undivisible/ycyestim | SwiftUI 役次元设备控制应用 | MPL-2.0 | 借鉴移动端信息架构、控制边界和格式样本 |
| https://github.com/julezhou/ycy_control | 役次元设备控制 | MIT | 候选参考，需要后续读 README/代码 |
| https://github.com/CharmingQiann/TFT-YOKONEX | 云顶之弈与役次元联动工具 | MIT | 游戏适配候选，需后续读事件来源和输出映射 |
| https://github.com/CharmingQiann/ADOFAI-YOKONEX | 冰与火之舞与役次元节奏/判定联动 | MIT | 节奏型游戏适配候选 |
| https://github.com/tzwgoo/Minecraft-YCY-Link | Minecraft x 役次元设备 | CC0-1.0 | 游戏插件协议和事件映射候选 |
| https://github.com/MrLing1202/astrbot_plugin_YCY_YoKonex | 大模型控制役次元 | 无 SPDX；本轮未确认是否属于用户本人授权范围 | AI 工具边界候选；确认归属前按第三方/未确认来源处理 |
| https://github.com/tzwgoo/yokonex-device | YOKONEX Bluetooth scan、connection、waveform execution、telemetry SDK | MIT | 主客户端 YCY driver 行为参考；不把 Bluetooth runtime 放进本仓 |
| https://github.com/tzwgoo/Yokonex-Gamehub-Adapter | Yokonex GameHub 游戏适配器与 Mod 集合 | 无 SPDX | 游戏适配/事件抽象候选，许可证确认前不复制源码 |
| https://github.com/tzwgoo/Terraria-YOKONEX | Terraria YOKONEX IM 联动模组 | 无 SPDX | 游戏事件映射候选，需读协议与许可证 |
| https://github.com/tzwgoo/Bililive-YOKONEX | Bilibili 直播礼物互动与指令派发控制台 | 无 SPDX | 直播/外部事件接入候选，需隐私与滥用风险审查 |
| https://github.com/tzwgoo/BiliLive-YOKONEX-App | Bilibili 直播联动应用候选 | 无 SPDX | 直播/外部事件 UX 候选，需账号、隐私、限流和许可证审查 |
| https://github.com/Carumbad/HomeAssistant_YokoNex-EnemaMachine | Home Assistant 本地蓝牙控制 YokoNex 设备 | MIT | 家居自动化抽象参考；真实蓝牙仍归主客户端 |
| https://github.com/tzwgoo/keybord-link-yokonex | 键盘事件联动 YokoNex | 无 SPDX | 输入事件到输出计划的安全 gating 候选 |
| https://github.com/tzwgoo/STS2-Link-YOKONEX | Slay the Spire 2 本地联动 Mod 桥接 | 无 SPDX | 游戏事件 profile 候选，需版本/事件源/许可证审查 |

## 4. DG-Lab 相关仓库

| 仓库 | 公开信息 | 许可线索 | GDDZ 用法 |
| --- | --- | --- | --- |
| https://github.com/dungeonlab-open/dglab-bluetooth-protocol | DG-LAB 设备蓝牙协议 | 无 SPDX | 作为 BLE 协议事实来源；实现仍归主客户端 |
| https://github.com/dungeonlab-open/dglab-kit | DG-LAB TypeScript Toolkit，2026-07 公开更新 | GPL-3.0 | 当前官方 TS SDK 候选；先读协议/类型/测试，不复制 GPL 源码 |
| https://github.com/dungeonlab-open/dglab-kit-python | DG-LAB Python Toolkit，2026-07 公开更新 | GPL-3.0 | 当前官方 Python SDK 候选；作为主客户端 driver 行为参考 |
| https://github.com/dungeonlab-open/dglab-websocket-server | `dglab-kit` Socket SDK 的 WebSocket relay server，2026-07 公开更新 | GPL-3.0 | 当前官方 relay 参考；用于虚拟化 WebSocket 语义和错误场景 |
| https://github.com/dungeonlab-open/dglab-websocket-simple | DG-LAB WebSocket 协议示例，GitHub API 标记 archived | 无 SPDX | 旧示例/历史参考；不作为新实现优先来源 |
| https://github.com/Ljzd-PRO/PyDGLab-WS | 用于创建 DG-Lab App Socket 控制终端和服务端的 Python 库 | BSD-3-Clause | 借鉴服务端/终端职责、协议测试和错误处理 |
| https://github.com/open-toys-controller/open-DGLAB-controller | 郊狼 3.0 API 网络控制器，支持多语言控制 | 无 SPDX | 借鉴开放 API 教程和控制模型 |
| https://github.com/hyperzlib/DG-Lab-Coyote-Game-Hub | 郊狼游戏控制器/战败惩罚 hub | GPL-3.0 | 游戏事件 hub 与通用控制边界候选；不复制 GPL 源码 |
| https://github.com/LYQBING/DG-Lab-Game-Controller | 通用 DG-Lab 游戏控制器 | Apache-2.0 | 游戏事件到控制 API 的职责拆分候选 |
| https://github.com/lyqbice/DG-Lab-For-Unity-And-C-Sharp | Unity/C# 接入 DG-Lab-Coyote-Game-Hub 的示例 | 无 SPDX | Unity 游戏适配候选，许可证确认前仅作行为参考 |
| https://github.com/Ljzd-PRO/buttplug-dg-lab | Buttplug/Intiface 适配 DG-LAB V2/V3 | GPL-3.0 | 借鉴通用设备抽象和生态兼容；源码需许可审查 |
| https://github.com/shilapi/DGLAB-python-driver | 第三方 DG-Lab Python driver | GPL-3.0 | 候选协议行为参考，需许可审查 |
| https://github.com/mebutkinky/dungeonctl | Rust 控制 DG-LAB toys | Apache-2.0 | 借鉴 Rust/低层抽象与错误处理 |
| https://github.com/0xNullAI/DG-MCP | 通过 BLE 控制 DG-Lab Coyote 3.0 的 MCP server | MIT | AI/MCP 工具边界候选 |
| https://github.com/FengYing1314/openclaw-plugin-dg-lab | OpenClaw DG-Lab WebSocket 插件 | MIT | 插件式设备联动候选 |
| https://github.com/awaxiaoyu/dg-lab-coyote-mcp | 通过官方 WebSocket 控制 DG-Lab Coyote V3 的本地 stdio MCP server | MIT | MCP 安全与 loopback 工具候选 |
| https://github.com/maps524/coyote-socket | Rust 桌面应用，使用 T-Code 或 Buttplug 输入控制 DG-Lab Coyote | MIT | 借鉴桌面/Buttplug/T-Code 抽象，不引入低层驱动 |
| https://github.com/Ljzd-PRO/DeppartPrototypeHentaiPlayMod | Buttplug.io 游戏 mod，适配 DG-Lab V3 | BSD-3-Clause | 游戏事件与 Buttplug 边界候选 |
| https://github.com/kamuxiy/StarResonanceCoyoteController | 游戏事件、OCR、血量识别、WebSocket 与波形播放 | 无 SPDX | 游戏视觉适配候选，需许可审查 |
| https://github.com/lxyddice/DGLabMouseListener | 监听鼠标事件并控制 DG-Lab 输出的工具 | Apache-2.0 | 输入事件到设备动作的安全降级参考 |
| https://github.com/ccvrc/DG-LAB-VRCOSC | DG-LAB VRChat OSC control | Other | VRChat/OSC 事件映射候选；许可证不明确前只读行为边界 |
| https://github.com/OpenDGLab/OpenDGLab-Desktop | OpenDGLab 桌面客户端 | AGPL-3.0 | 设备桌面 UX 与协议边界参考；AGPL 污染风险需隔离 |
| https://github.com/OpenDGLab/OpenDGLab-Core | DG-Lab BLE 协议开放计划核心 | AGPL-3.0 | 主客户端协议事实候选；本仓不引入 BLE core |
| https://github.com/OpenDGLab/OpenDGLab-Connect | OpenDGLab 现代网页客户端 | AGPL-3.0 | 配对/连接 UX 候选；源码级采用需拒绝或隔离 |
| https://github.com/OpenDGLab/OpenDGLab-OpenProtocol | OpenDGLab 开放协议 | AGPL-3.0 | 协议事实参考，许可证需单独审查 |
| https://github.com/OpenEStimCtrl/OpenEStimCtrl | OpenEStimCtrl 开源控制器，公开说明支持 DG-Lab 与 YokoNex，并含网页/桌面/多设备控制方向 | AGPL-3.0 | 只作为协议、信息架构、跨品牌抽象和测试思路参考；强许可源码不得直接进入本仓 |
| https://github.com/OpenEStimCtrl/OpenEStimCtrl-Android | OpenEStimCtrl Android 端候选，公开信息显示覆盖手机侧控制体验 | AGPL-3.0 | 移动/Android 权限生命周期和交互参考；源码级采用需隔离或拒绝 |
| https://github.com/bilbillm/DGLab-Craft | Minecraft Forge mod，将游戏事件转成 DG-Lab 反馈 | GPL-3.0 | 游戏事件矩阵参考；不复制 GPL 源码 |
| https://github.com/CaiJi-ikun/DG_LAB | Minecraft Fabric DG-LAB mod | GPL-3.0 | Minecraft 事件映射候选，需隔离 GPL 源码 |
| https://github.com/hitachiMaco/DGLabForHollowKnight-OTC | Hollow Knight 与郊狼 3.0 OTC 控制器联动 | MIT | 单机游戏事件 profile 候选 |
| https://github.com/VoiceLinkVR/VoiceLinkDGLAB | 语音关键词触发 DG-Lab | MIT | 语音事件安全 gating 参考 |
| https://github.com/berry-coding/DgLab-Websocket-Server | DgLab websocket protocol Kotlin implementation | MIT | WebSocket 错误处理/兼容性参考；真实 relay 不进入本仓 |
| https://github.com/Ljzd-PRO/nonebot-plugin-dg-lab-play | nonebot2 群聊互动 DG-Lab 插件 | BSD-3-Clause | 聊天/群体事件滥用防护候选 |
| https://github.com/YingXIAmour/DG-Lab-Punishment | 可扩展郊狼惩罚姬 | Apache-2.0 | 插件扩展结构候选 |
| https://github.com/WastingMisaka/DG-Lab-Warden | JetBrains IDE 侧边栏连接 DG-Lab | 无 SPDX | 桌面侧栏/开发者工具集成候选 |
| https://github.com/RC-CHN/astrbot_dg_lab_plugin | AstrBot DG-Lab 插件 | 无 SPDX | LLM 工具边界候选，许可证确认前不采纳源码 |
| https://github.com/CaPowo/DGBOT | LLM 接入 DG-Lab 候选 | 无 SPDX | AI 设备控制安全边界反例/候选 |
| https://github.com/XiaoLan9999/maimai-dghub-link | maimai DX 判定桥接与 DGHub 插件 | GPL-3.0 | 节奏游戏事件与判定流候选 |
| https://github.com/QNV5/Dglab-Websocket-api | 郊狼演示程序参数结构 | 无 SPDX | WebSocket 参数形状候选，需核验 |
| https://github.com/nxibjzC/DglabWebControl | DGLab WebSocket 远控 Web 应用 | 无 SPDX | WebSocket 控制 UX/安全反例候选 |

## 5. 低延迟、模型和语音候选

| 方向 | 来源 | 可借鉴点 | GDDZ 判断 |
| --- | --- | --- | --- |
| ONNX Runtime 量化 | https://onnxruntime.ai/docs/performance/model-optimizations/quantization.html | 8-bit 量化、动态/静态量化、调试量化误差、移动和边缘 execution provider | 可作为本地轻量意图、OCR、VAD 和小模型推理候选 |
| ONNX Runtime Mobile | https://onnxruntime.ai/docs/tutorials/mobile/ | 移动端部署和精简运行时 | 后续移动/嵌入式小念 companion 候选 |
| TensorRT-LLM | https://nvidia.github.io/TensorRT-LLM/performance/perf-overview.html | 基准方法、TTFT/TPOT、并行、量化、推测解码、调度 | 云端/高端 GPU 路线参考；不能用于普通低端设备承诺 |
| whisper.cpp | https://github.com/ggml-org/whisper.cpp | C/C++、CPU/GPU、CoreML、OpenVINO、量化 | 本地 STT 候选 |
| sherpa-onnx | https://github.com/k2-fsa/sherpa-onnx | 离线 STT/TTS/VAD，支持 Android/iOS/HarmonyOS/Raspberry Pi/RISC-V 等 | 本地语音首选候选之一 |
| Piper / OHF Piper | https://github.com/rhasspy/piper | 本地神经 TTS，原项目已迁移到 OHF fork | 本地 TTS 候选，需确认新 fork 许可和模型许可 |
| Flower | https://github.com/flwrlabs/flower | 跨框架联邦 AI | 用户数据不出端的群体学习实验候选 |
| TensorFlow Federated | https://www.tensorflow.org/federated | 去中心化数据上的机器学习实验框架 | 联邦学习模拟和隐私研究候选 |

## 6. 本轮结论

GDDZ 不应该把 DG-Lab 与 YCY/Yokonex 的低层协议直接塞回小念客户端。正确方向是本仓
定义能力合同、虚拟设备、UI、AI 工具和验收矩阵，主客户端实现真实设备 driver。
`ycy-controller-public` 是用户本人第一方功能融合来源；它必须被完整吸收和超越，但
不能替代 YCY/Yokonex 官方协议、官方接口、官方/近官方桥接文档和第三方生态功能矩阵。
YCY/Yokonex 与 DG-Lab 都要按品牌族持续补全协议、状态、波形、事件、游戏、语音、
直播、自动化、错误和安全恢复场景。

“AI 模型 10ms 延迟”“量化节省 70% 计算且精度损失小于 5%”“意图误差率 15%”“噪声过滤率 90%”这些数字本轮没有作为项目事实接受。行业资料证明存在量化、边缘推理、推测解码、联邦学习和本地语音工具，但每个数字都必须在小念目标硬件、目标模型、目标数据和目标网络条件下重新测。

公开参考仓库的主要价值是协议事实、设备能力矩阵、错误场景、UI 信息架构、游戏事件流和测试夹具。`st-iot-bridge` 和 `ycy-controller-public` 属于第一方用户授权来源，可以进入整合流程；其它未被用户明确声明为本人作者或已授权的仓库仍按第三方来源处理，哪怕同账号或同生态也不自动继承授权。任何源码级借鉴都必须先记录许可证、复制范围、兼容性、是否需要保留声明以及是否污染主仓许可证边界。

下一步必须持续扩展 `ycy-controller-public` 功能等价矩阵。可见性和作者授权已经确认，首轮功能矩阵、服务映射、虚拟合同、backend replay player 和前端回放入口已经进入 GDDZ；但在 SillyTavern HUD、fresh install、生产主客户端、secret/dependency/binary 审计和任何另行授权的硬件回读完成前，不能声称“具备 ycy-controller-public 的所有功能”。

2026-08-09 后续跨品牌细化见
`docs/research/2026-08-09-cross-brand-device-waveform-audit.md`。该审计把最新
用户纠偏落实为多实例、多代际、多端点波形/场景模型：`scene -> logical slot ->
device-instance binding -> typed capability endpoint -> channel track`。后续实现必须
以该文件和 `xiaonian.scene-project.v2` 契约为准，不能继续沿用一品牌一 profile 一轨道
的旧假设。

同日补充核对本地官方/第一方资料：YCY 玩具/飞机杯协议通过设备信息查询返回产品 ID、
版本和 A/B/C 三路马达的模式数量，实时速率范围为 `0..20`；协议本身没有把 A/B/C
命名为旋转、吮吸或震动，产品语义需等待官方产品映射或用户第一方资料。YCY EMS v2
除 A/B 电刺激外还暴露反馈马达、计步和角度/六轴原始值。CUNZHI01 第一方 APP 与设备
定义证明 `pressure` 是寸止/提肛压力，`pressure1` 是脚后跟/踮脚判定，`game_mode=2`
对应踮脚提肛玩法。这些事实已经进入 `xiaonian.scene-project.v2` 输出无关契约；仍不
授权任何 BLE 写入、物理输出或第三方源码复制。
