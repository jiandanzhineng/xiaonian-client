# 多品牌设备兼容层调研快照

更新时间：2026-07-25。此文档只记录公开资料和本项目实现策略，不直接复制或执行远程代码。

## 结论

多品牌接入必须先走统一能力层，再接具体协议。YCY/Yokonex、DG-Lab、现有寸止设备和未来设备都应该被归一化为：连接状态、传输、输出能力、传感器能力、电量/按键等状态、波形能力、安全要求、适配缺口。AI、酒馆、本地玩法、屏幕识别和游戏插件只能提交“输出意图”，不能直接绕过编排器控制真机。

当前已落第一版能力层：`/api/device-adapters/catalog`、`/api/device-adapters/devices`、`/api/device-adapters/normalize`、`/api/device-adapters/protocol-sources`、`/api/device-adapters/coverage`。它不会连接设备，也不会发输出。

多设备编排器当前有两个入口：`/api/orchestrator/plan` 只做安全预演；`/api/orchestrator/execute` 需要显式 `confirm="RUN_NATIVE_OUTPUT"` 才能真实执行。原生 ST-IoT 设备通过现有 `deviceSpiritService` 路径输出。YCY/Yokonex 与 DG-Lab 支持两条落地路径：第一条是原生协议执行器，第二条是第三方桥执行器。未配置第三方桥且原生执行器未完成时，执行层会拒绝真实输出。

第三方桥执行器已经落第一版：`/api/device-adapters/third-party-bridges` 可列出/保存桥接配置，`/api/device-adapters/third-party-bridges/probe` 可在保存前探活。它支持 `mock`、`http`、`websocket` 三种传输，用于接入非官方 DG-Lab/YCY/AstrBot 风格桥服务或用户二开插件。默认只允许 `127.0.0.1`/`localhost`，远程桥必须显式 `allowRemote`，真实执行仍必须经过编排器确认、上限钳制和硬停止。桥协议见 `docs/integration/third-party-bridge-protocol.md`。

## 公开源快照

### YCY/Yokonex

仓库：https://github.com/YCY-YOKONEX/YCY-YOKONEX-OpenSource

GitHub API 快照显示：公开仓库，描述为 YCY/Yokonex 开源资料，主要语言 TypeScript，更新时间 2026-07-22，默认分支 `main`，未声明 license。目录包含 `Bluetooth` 与 `Instant Messaging`。`Bluetooth` 目录包含多份蓝牙协议 PDF；`Instant Messaging` 目录包含 `README.md`、`IM_basic.md`、`IM_backup.md`、`troubleshooting.md` 和 `ycy_im_demo.ts`。

实现策略：先支持协议资料索引、设备能力识别和传输通道占位；后续按官方文档逐个实现蓝牙、IM、WebSocket、HTTP 传输。未声明 license 的内容不直接复制代码，只做协议兼容实现。

### DG-Lab

旧地址 `DG-LAB-OPENSOURCE/DG-LAB-OPENSOURCE` 已被 GitHub 重定向到：https://github.com/dungeonlab-open/dglab-bluetooth-protocol

GitHub API 快照显示：公开仓库，描述为 DG-LAB 设备蓝牙协议，更新时间 2026-07-23，最近 push 为 2026-06-11，未声明 license。目录包含 `coyote`、`paw-prints`、`civet-edging-sensor`、`opossum-vibrate-controller`。README 说明包含 Coyote V2/V3、波形解释、按钮传感器、边缘控制传感器、振动控制器，并在 2026-06 新增/补充多项传感器与振动控制器协议。

实现策略：DG-Lab 适配器不能只接 Coyote 主机；必须把 V2/V3、波形、按钮传感器、边缘控制传感器、振动控制器都纳入能力矩阵。未声明 license 的官方协议资料不直接复制代码。

### TFT-YOKONEX

仓库：https://github.com/CharmingQiann/TFT-YOKONEX

GitHub API 快照显示：公开仓库，描述为国服 TFT 与 Yokonex 联动工具，主要语言 C#，更新时间 2026-07-24，MIT license，目录包含 `src`、解决方案文件、README 和模型许可文件。

实现策略：把它作为游戏视觉/本地事件适配参考，但本项目要做成热插拔游戏插件系统，而不是固定单游戏工具。目标是更轻、更快、更少配置，并让所有游戏事件先进入小念解释层或多设备编排器。

### AstrBot DG-Lab 插件

仓库：https://github.com/guiyuanyuanbao/astrbot_plugin_DG-LAB

GitHub API 快照显示：公开仓库，Python，Apache-2.0，更新时间 2026-07-23，最近 push 为 2026-04-08。目录包含 `main.py`、`dg_server.py`、`dg_tools.py`、`dg_waves.py`、配置 schema、README 和 metadata。metadata 显示该插件面向 AstrBot 聊天控制 DG-Lab 设备。

实现策略：可参考功能边界：聊天触发、服务端桥接、工具函数、波形模块、配置 schema。实现仍以本项目 Node 后端为主，避免把 AstrBot 插件结构直接塞进控制面板。

## 能力矩阵

| 品牌/来源 | 传输 | 输出能力 | 输入/状态 | 波形 | 当前状态 |
|---|---|---|---|---|---|
| 现有 ST-IoT | MQTT、BLE shadow | strength、shock | 气压、踮脚、上报 | 待扩展 | 已接入能力层与受控执行 |
| YCY/Yokonex | Bluetooth、IM、WebSocket、HTTP | strength、vibration、waveform | sensor、button、battery | 待协议实现 | 已接入识别占位，执行层拒绝 |
| DG-Lab | Bluetooth、WebSocket/桥接待定 | dualChannelPulse、vibration、waveform | sensor、button、battery | 需覆盖 V2/V3 | 已接入识别占位，执行层拒绝 |
| AstrBot 插件参考 | Python 服务/聊天插件 | DG-Lab 控制工具 | 配置、命令、状态 | `dg_waves.py` 参考 | 仅作设计参考 |

## 当前 API 状态

- `/api/device-adapters/coverage`：返回 YCY/Yokonex、DG-Lab、TFT 参考的协议覆盖矩阵，并明确真实执行仍为 `blocked`。
- `/api/device-adapters/third-party-bridges`：配置第三方非官方桥，允许 DG-Lab/YCY 通过本机 HTTP/WebSocket/mock 执行器落到外部控制服务。
- `/api/device-adapters/third-party-bridges/probe`：保存前探活第三方桥，发送 `action="probe"`，明确 `noDeviceOutput=true`。
- `/api/game-adapters/schema`：返回游戏/网页/视频/小说/B站插件事件契约，插件只能提交事件意图，不能直接输出真机。
- `/api/game-adapters/summary`：返回当前内置插件输入源、推荐场景和事件集合。
- `/api/waveforms/seeds`：返回内置安全种子波形，全部 `previewOnly`。
- `/api/waveforms/search`：按关键词、部位、配件、标签搜索波形，优先用于推荐和预览。
- `/api/waveforms/:id/feedback`：记录用户本地反馈，形成后续推荐排序样本。

## 后续实现顺序

1. 多设备编排器：先接现有 ST-IoT 设备，保证安全、急停、冲突仲裁和审计。
2. 设备发现页：只显示“已识别品牌、能力、是否可安全输出、还缺什么”，不显示协议长文。
3. 第三方桥落地：先接 AstrBot/DG-Lab、YCY/Yokonex 非官方桥的 HTTP/WebSocket 传输，统一 payload、回零、错误回传和审计。
4. YCY/Yokonex 原生协议适配：先 IM/HTTP 或 WebSocket，再蓝牙，逐步补测试。
5. DG-Lab 原生协议适配：先 Coyote V3/V2 波形和强度，再传感器/按钮/振动控制器。
6. 游戏插件系统：先做 manifest + event schema + mock plugin，再接 TFT 视觉/本地事件。
7. 波形库 UI：先搜索/去重/推荐/人工标记，再考虑训练排序模型。

## 验证要求

所有品牌适配必须先通过 mock transport。真机验证只能低强度、短时长、人工确认，并在测试结束后验证输出归零。持续观察屏幕和语音输入必须由用户显式开启，并在 UI 中保持可见状态。
