# 当前验证矩阵

更新时间：2026-08-04。此矩阵记录当前分支的验证证据和缺口，避免把“已实现骨架”误判为“已完整交付”。

## 平台边界与当前证据层

产品目标覆盖 WebUI、酒馆、浏览器扩展、macOS、Windows、Linux/Unix-like、Android、iOS 可行范围、原生/开源鸿蒙与鸿蒙 NEXT、国产 OS、TV、车机、智能眼镜、树莓派/香橙派和 ESP 网关，并允许按统一能力契约继续扩展。当前 macOS、Windows、Ubuntu 的 GitHub runner 只是最先建立的桌面基础执行层；runner 通过最多证明相应代码在该环境 `mock-tested`，不能证明桌面安装包、原生权限、BLE/MQTT、真机、移动端、鸿蒙或嵌入式已经交付。

每个目标端都必须独立记录安装或部署、官方权限、生命周期、升级与恢复、低资源性能、共享内核兼容、传输能力和适用的真机读回。暂无 runner 或原生运行时的端统一标为 `blocked`，不得从产品范围中删除，也不得拿其它端的绿灯代替。

## 已通过

| 范围 | 证据 | 结论 |
|---|---|---|
| 后端完整单测 | 交付最小环境中 `npm --prefix integrations/control-panel/backend test -- --runInBand` 通过：61 个 suite 通过、1 个跳过；481 个测试通过、1 个跳过、0 失败（482 total） | 旧接口、桥接、安装、传感器、玩法、安全、语音、多设备、波形、主动读回、SSE 背压和失败审计未破坏；新增覆盖 MQTT 旧帧隔离、关联活性挑战、首次人工认领、共享首配运行时串行、BLE 回退失败、异步会话结果隔离和虚拟/实体 ID 冲突 |
| 桌面基础执行矩阵 | 提交 `5f434c2` 的 GitHub run `30244270504` 三项独立通过：macOS `89907782288` 用时 1m04s，Ubuntu `89907782357` 用时 58s，Windows `89907782391` 用时 2m18s；三项均完成安装器、完整后端、BLE/BLUFI Python 编译、前端构建和四套生产依赖审计 | 桌面基础代码为 `mock-tested`，证明 Windows 已越过归档命令、测试夹具与 BLE 平台门槛三类旧失败；不证明 Windows BLE、任何桌面安装包/权限/真机或非桌面端已交付。三个 job 均提示 GitHub Actions 旧代次被强制改用 Node 24，作为非阻断维护缺口保留 |
| 干净源全栈安装 | `node test-install-clean-room.js` 在动态临时目录通过 | 从只含 Git 源文件的副本真实安装酒馆、Electron、后端、前端和全新 BLE 环境；生成未纳管的前端产物，运行时可导入，第二次完整部署保持依赖、配置和构建幂等；未借用本机 `3000` 进程 |
| 空目录酒馆获取与启动 | 用户开启加速器时下载固定 SillyTavern `1.18.0` 官方归档并核对 SHA-256；`/tmp/st-iot-empty-install-16199` 从空目录安装 829 个酒馆依赖、72 个插件依赖并在随机端口同时通过 `/csrf-token` 与插件状态；`node test-install-fresh.js` 再次通过；分块超限下载在源端发送完成前中止且删除半包，删除流式限制的变异会转红 | macOS `fresh-install-tested`：安装器已能从空目录获得、校验、原子部署并识别酒馆，普通网站与缺插件酒馆会被拒绝；资源耗尽防护为 `mock-tested`；这些证据不能外推到无加速器、Windows 或完整离线发行包 |
| 便携 Node 引导 | macOS ARM64 在忽略系统 Node 后下载、校验并运行固定 Node `22.23.0`；npmmirror 实际下载 ARM64 归档 `50,066,935` 字节且 SHA-256 与官方固定值一致；`test-node-bootstrap.js` 锁定 macOS/Windows 四个平台归档、哈希、官方源与镜像回退 | macOS `fresh-install-tested`，Windows 仅 `mock-tested` 静态合约；镜像实测发生在加速器环境，不能外推无加速器；当前仓库也不包含完整平台归档和全部应用依赖 |
| 依赖来源回退 | 全新 npm 项目先对不可达本机 registry 失败，再由 npmmirror 安装并通过依赖树确认 `is-number 7.0.0`；全新 Python venv 先对不可达索引失败，再由清华镜像安装并导入 `bleak 1.1.1`；离线 cache/wheelhouse、非法来源、禁用镜像和假成功均有模拟测试与负向变异 | 依赖级 `fresh-install-tested` + `mock-tested`；来源只作用本次安装，不修改全局 npm/pip。当前加速器、macOS 与小型依赖证据不能替代完整无加速器全栈安装、Electron 跨平台二进制和全部 wheel 验收 |
| 机型档位检测与手动选择 | `implemented/mock-tested`：新增 `scripts/install-targets.js`，档位清单从 `node-runtime-release.json` 的 `artifacts` 读取，四档（`darwin-arm64`/`darwin-x64`/`win32-arm64`/`win32-x64`）带中文标签与如实验收状态；`install-plugin.js` 新增 `--list-targets`/`--target`。`test-install-targets.js` `5/5` 通过，把"未知档位抛错"改成静默回退的变异准确转红；真实调用 `--list-targets` 输出正确、`--target win32-x64` 在 macOS 打印跨机型警告、`--target linux-riscv64` 正确拒绝；六项既有安装器测试无回归 | 只是选档位的提示层，未验证"选定档位后是否真的为该档位抓取并校验对应 Node 归档"，需走一遍 `--target` 配合 `offline:build` 的联动。Windows 两档仍显示 `mock-tested`，本轮只把该事实暴露给用户，未改变口径。Rosetta 下 `process.arch` 报 `x64`，按检测值如实推荐，不做二次猜测。Linux 档位未在 `node-runtime-release.json` 锁定，因此不出现在菜单里 |
| 安装升级恢复与运行身份 | 以 `16668d5` 为回退点；根插件和独立酒馆副本两套安装源测试通过。安装器必须在全局租约和文件锁就绪后，用 `PID + processIdentity + nonce` 通过专属 IPC 就绪并收到父进程 ACK，才可恢复旧事务或触碰目标。持久事务区分 `restore/finalize-pending/recovered`，完整校验备份摘要并原子回滚；状态目录逐层创建和同步。`fsyncPath` 的打开、同步或关闭错误均失败关闭为 `INSTALL_DURABILITY_UNAVAILABLE`。安装路由 `47/47` 通过，持久化和 Windows 句柄负向变异均能杀死回归 | 新增部分最高为 `mock-tested`；真实 Windows 目录 `fsync`、进程树、掉电恢复、控制终端跨组件事务、磁盘不足与权限拒绝仍为 `blocked`；已提交/陈旧事务材料清理后未同步父目录为 P3 残留材料风险，不会丢目标或备份 |
| 红队级交付门禁 | `blocked`：`7107218` 暴露 final 缺后端测试依赖；`0934259` 暴露 Node/安装用例环境污染；`db95b0c` 暴露在线 fresh 误接严格离线变量；`97dfd9a` 捕获安装路由偶发 `404`；`6c89e0f` 暴露基础 Python 缺 `bleak`；`829c45f` 暴露普通 clean-room 继承严格离线输入；`b7f2349` 暴露 strict-offline 负向夹具继承只读权限。每次失败均清理临时状态并发布同 runId `blocked` | 当前污染环境 quick、npm 可信源/私有只读快照双摘要、固定 CJS/ESM 模块外逃守卫、红队 BLE 变异和固定 56 项安装硬化变异通过；新增变异会在移除托管路径符号链接防护时准确转红。仍须在 WebUI 冻结后创建新检查点、重建提交绑定离线包并从头执行 detached full/red-team；该结果不替代其它操作系统通道 |
| 酒馆浏览器令牌 | 安装测试与红队静态检查通过 | 远程控制令牌仅保留在同标签页 `sessionStorage`，不回填秘密输入；旧 `localStorage` 值迁移到当前会话后立即删除 |
| 前端生产构建 | `npm --prefix integrations/control-panel/frontend run build` 通过 | 小念桌宠、HUD、设备接入页和波形工作区可构建 |
| WebUI 酒馆安装入口 | `verify:ui`、Vue 类型检查、生产构建与安装路由 `47/47` 通过；顶部可见入口和隐藏旧卡均只调用统一 `provision`，显式保留 `managed/offline`，并展示由安装输出推进的阶段与百分比 | `mock-tested`；缺离线包、非零退出、假完成日志、并发、超时、重启、迟到响应和可疑租约均失败关闭。当前产物的多视口、缩放、浅深主题和点击流程视觉证据仍为 `blocked` |
| 前端性能合约 | `npm --prefix integrations/control-panel run verify:perf` 通过：首屏 JS `690.68 KiB raw / 232.34 KiB gzip`，首屏 CSS `183.11 KiB raw / 26.14 KiB gzip`，全站 JS `1077.61 KiB raw / 364.46 KiB gzip`，全站 CSS `567.04 KiB raw / 87.83 KiB gzip`；波形工作区约 `10.98 KiB JS / 8.15 KiB CSS raw` | 入口 `index` 保持轻量，小念桌宠、波形工作区、酒馆 HUD、设备接入页和液态玻璃效果保持异步 chunk；酒馆安装双路径与进度状态仍在原性能门禁内 |
| 本地部署入口 | `tests/api.test.js` 7 项及 8 个并发独立进程通过 | 后端同一进程会在前端重新构建后刷新 `index.html`，避免 3000 继续返回旧 asset hash；测试只改写自己的临时 SPA shell，不再污染仓库构建产物或并发验证证据 |
| 当前 3000 运行态 | LaunchAgent `local.cp.backend` 从本分支路径运行，PID `82918` 监听 `127.0.0.1:3000`；`dist/index.html` SHA-256 为 `512f74b5a25bc042f5eb872adbb6ad2773b6ff188d2dbf8a3af6dd6e4b9c6762`，安装页资源为 `SetupAssistantView-DYQ9FIbq.js / SetupAssistantView-DnjUwyk2.css`；`/api/install/sillytavern/progress` 返回 `idle`，状态接口确认 `8001` 为酒馆、`8000` 为其它网站、当前离线包不可用 | 进程、当前前端指纹和安装路由代次均已核对；WebUI 会明确禁用缺失的离线包，不从当前运行态外推 Windows、无加速器或正式离线发行证据 |
| 旧 5278 自动化隔离 | `launchctl print-disabled gui/501` 显示 `com.mrling.st-iot-gateway => disabled`；旧进程不再订阅全部 MQTT 并逐帧写同一日志目录 | 8000 保留原项目、8001 保留酒馆、3000 为当前控制面板；旧自动网关不会再次争抢设备或放大日志 |
| 当前 MQTT 链路 | `blocked`（真机）：Mosquitto 已在局域网 `0.0.0.0:1883` 监听，本机 MQTT client 为 `connected=true`、订阅 `#` 且无错误；独立 8 秒回连检查仍为 `observed=false`，设备记录 `dcda0cfa2734` 的最后上报停在 2026-07-26，当前明确为 `connected=false` | broker 和 bridge client 可用不能冒充 MQTT 真机上线。当前唯一在线真机是 BLE `CUNZHI01`；若要恢复 MQTT，必须通过用户可见的 BLUFI 首配把当前 Wi-Fi 与局域网 Broker 写入设备并产生新上报，再做同链路读回验收，不读取或猜测系统网络密码 |
| 新 API 运行态 | `/api/device-adapters/catalog`、`/api/voice/config`、`/api/waveforms/seeds`、`/api/game-adapters/catalog`、`/api/orchestrator/plan` 均返回 200 | 多品牌、语音、波形、游戏事件、编排器路由已在当前 3000 进程加载 |
| 新增编排器 | `tests/multiDeviceOrchestratorService.test.js` 15 项通过 | 预演、确认词、原生执行、第三方桥执行、本地玩法让位、急停规划可测 |
| 多品牌能力层 | `tests/deviceAdapterRegistry.test.js` 10 项通过 | ST-IoT、YCY/Yokonex、DG-Lab 能被统一归一化，并暴露协议覆盖、第三方桥槽与保存前探活 |
| 第三方桥执行器 | `tests/thirdPartyBridgeService.test.js` 17 项通过 | DG-Lab/YCY 非官方桥可走 mock/HTTP/WebSocket 统一 payload；YCY API-bridge WS 会等待 status/commandResult，不把 connected 推送误判成功；失败 ack 不再假成功，默认拦截远程桥，密钥不回显 |
| DG-Lab APP 伴生桥 | `tests/dglabCompanionBridgeService.test.js` 8 项通过 | 可解析 AstrBot 风格绑定消息；探活会区分“桥在线但 APP 未绑定”；绑定前拒绝输出；强度、停止归零、显式波形帧发送和 100 帧截断可测 |
| 游戏事件适配 | `tests/gameAdapterService.test.js` 8 项通过 | TFT/屏幕/媒体/小说/B站/桌面事件只产出意图，经编排器预演 |
| 波形库与文件导入 | `tests/waveformLibraryService.test.js` 15 项通过 | 特征提取、去重、搜索、种子波形、用户反馈学习、小念候选生成、DungeonLab `.pulse` 解析、非法文件拒绝和无设备可视预览可测 |
| 波形低强度播放链 | `tests/waveformPlaybackService.test.js` 3 项、`tests/multiDeviceOrchestratorService.test.js` 15 项、`tests/dglabCompanionBridgeService.test.js` 8 项通过 | DG-Lab V3 每 100ms 四组频率/强度帧可编译；试放硬限制为 15% / 3 秒；一次性令牌与二次确认后才会走 `clear queue -> 低强度 -> pulse frames -> 硬停止`；模拟、桥接接收和真机读回证据明确分离 |
| 实时传感器与 HUD 状态流 | `tests/boundedSseWriter.test.js`、`tests/sensorRoutes.test.js`、`tests/deviceMonitorStream.test.js` 通过；真实 `dcda0cfa2734` 独立采样 30 帧：到达间隔 P50 `249ms`、P95 `263ms`、最大 `295ms`，0 帧超过 `500ms` | 健康客户端逐帧发送；慢客户端仅保留每设备/传感器最新帧；首帧与后续事件按设备隔离；断开会释放监听器和高速上报引用 |
| 控制端感应显示实时性 | `hardware-tested`（只读显示链）：2026-07-28，BLE `CUNZHI01` 明确读回 `report_delay_ms=100`；后端和 `5174` 代理各取 32 个气压样本，P50 `90ms`、P95 `120ms`、最大 `131ms`，32/32 带独立 `displayValue`。真实 Edge 在 `1100x785` 与 `375x785` 显示两位百分比，连续 DOM 读数 `78.95 -> 79.00 -> 78.96 -> 78.95 -> 78.87%`，电池变换同步；关闭页面后监听数归零，三路输出全零 | 安全、玩法和 AI 仍使用原 `0.1` 决策值；界面用三位显示源、下一帧合并双通道、`40ms` 轨道追随。高精度与逐帧合并两项隔离负向变异均准确转红。旧 Vite 曾返回 `504 Outdated Optimize Dep`，重启强制优化后资源恢复；既有统计上报 CORS 错误仍是独立 P2，不冒充全页零错误 |
| 多页面请求收敛 | HUD 与小念在 `document.visibilityState=hidden` 时停止轮询并关闭实时流；完整 onboarding 外部快照采用 5 秒短缓存、并发合并和过期后台刷新；快速成功 GET 降为 debug 日志 | 已加载新前端的隐藏页面不再继续请求；旧页面也只能共享一份昂贵的酒馆/Wi-Fi 探测；常规轮询不再同步写两份 info 日志 |
| 语音/视觉接口 | `tests/voiceService.test.js`、`tests/voiceRoutes.test.js` 7 项通过 | Groq Key 不回显，STT/TTS/截图识别路由可测 |
| 小念主动回合后端化 | `tests/autoPilotService.test.js`、`tests/autoPilotRoutes.test.js` 13 项通过；前端构建通过 | 小念“随机主动”不再只是页面 `setTimeout`；后端 `/api/autopilot/proactive` 会绑定设备、随机排程、携带当前传感器快照，经同一条 SSE/安全链路输出，并在本地玩法占用时让位；全局小念桌宠已可开关主动回合并承接 SSE 回复 |
| 本地输出/停止双证据 | `tests/deviceSpiritServiceSafety.test.js`、`tests/deviceServiceSensorSync.test.js`、`tests/onboardingService.test.js` 均通过 | 低风险试运行只有收到目标状态读回才记录 `pulse`，自动回停只有收到归零读回才记录 `stop`；onboarding 严格验证同时要求最近输出和停止证据，并返回 `strictAuditEvidence.label/hint/missing` |
| CUNZHI01 主动读回 | 每个目标字段使用唯一 `msg_id` 下发 `get`，只接受同编号且 key 匹配的 `update`；停止先写 `game_mode=0 / shock=0 / voltage=0 / power=0`，等待固件玩法线程稳定后再逐字段读回 | 未编号帧、错误编号、错误 key 和仅 MQTT publish 均不能确认；避免 10 秒全量心跳造成假成功，也避免玩法线程在停止后重新写回 |
| 酒馆插件读回审计 | `npm --prefix integrations/sillytavern test`、安装器重部署和已安装插件 `npm run doctor` 均通过；默认安装器从酒馆停止状态自动启动并确认 `8001`，严格审计只接受 `confirmed=true + verification=device-readback` | 普通 HTTP 200、旧 `command`、旧 `auto-stop` 和仅发送成功不再算真机交付证据；插件试运行要等待输出读回和自动回停读回后才写 `verified-output / verified-stop` |
| 酒馆 NPC 设备事实同步 | `1.1.25` 补修已原位部署且安装副本与审查源码一致；空固定目标会解析唯一在线 BLE `CUNZHI01`，固定或显式离线目标会明确失败而不暗换设备。生成边界动态测试证明叙事提示和 `get_device_snapshot` 均以 SSE 值覆盖陈旧列表值；传感器 `reporting` 的显式/固定/自动选择、无能力时不选传感器、类型能力交集及嵌套 BLE 离线均由两套 smoke 覆盖，四项隔离变异准确转红 | 此项为 `mock-tested` 数据消费与选路契约、`implemented` 部署证据：用户发起生成时，NPC 会收到最新设备事实；离线历史记录仍保留但不算在线可控。它不代表当前模型已成功调用工具，也不代表无人输入时会自行新开回合 |
| 酒馆当前模型工具可用性 | `mock-tested`：当前酒馆明确为 `oai_settings.function_calling=false`，因此会进入文本工具回退。角色实际生成的 `set_device_strength(arguments={strength,duration})` 现会归一化为 `value/durationMs`；震动、电击标准字段、明确别名、字段冲突优先级、显式零、缺失值和非法值由根/集成/安装产物聚焦测试覆盖，删除 `strength` 别名的隔离负向变异会准确转红。修复已部署到现有 `8001`，HTTP 资源与源码摘要一致 | 文本回退软件路径已修复，但仍为 `blocked` 的真实闭环：本轮未获授权发送物理输出，也没有“角色回复 -> 文本工具 -> 真机目标回读 -> 自动停止 -> 最终全零”同轮四证据。不得把 mock、部署摘要或旧手工真机记录升级为本轮 `hardware-tested`；后续仅在用户明确授权最低档真机输出后验收 |
| 酒馆剧情双通道上限 | `1.1.24` 已事务部署到现有 `8001`，安装器父进程退出后继续监听且 `/status` 返回震动 `255/255`、电击 `100V/100V`、兼容公共值 `100`。插件 smoke 覆盖旧 `maxValue` 迁移、新字段独立保存、零上限、非数字原子拒绝、直接命令、能力调用和玩法双通道钳制；控制端代理 24 项通过，三个隔离串线变异均被对应断言杀死。根目录与已安装插件 smoke 前后用户 `.env` 哈希一致，临时设置目录无残留 | 行为最高为 `mock-tested`，运行部署为 `implemented`；本轮没有发送物理输出。旧配置只保守迁移，持续时间、冷却、权限和停止优先级未改变。真实 `8001` HUD 的窄宽、双主题、长值和单位裁切检查因应用内浏览器本机网络策略保持 `blocked` |
| 酒馆 AI 三项权限 | `1.1.19` 已部署并为 `hardware-tested`：关闭震动时在线 BLE 归零，旧 MQTT 记录无回报使接口返回 `502` 且权限保持关闭；摘要为 `confirmed=1 / unconfirmed=1 / offline=1`；恢复总控、震动与电击三项权限返回 `200` 且设备保持全零。安装测试真实执行 HUD 混合结果文案，删除确认片段的隔离变异准确转红 | 人工暂停先失效旧许可，再逐设备等待归零读回；任一未确认不会伪装成功。HUD 代码能区分“在线已停止”与“离线未确认”，但实际 toast、按钮状态和多视口视觉仍须在真实 `8001` 页面检查；插件代次尚未下沉控制端 |
| 酒馆真机闭环 | 2026-07-28，`1.1.25` 路径为 `8001` 酒馆插件 -> `3000` -> BLE `CUNZHI01`；最低震动 `strength=1 / 500ms` 获得 `verification=device-readback`，SSE 序号 `327892` 回报 `power=1`，序号 `327911` 自动回报 `power=0`，最终独立查询为 `game_mode=0 / shock=0 / voltage=0 / power=0` | 当前插件选路、最低震动、自动停止、最终归零和 HUD 同源 SSE 输出回传为 `hardware-tested`；没有测试电击，也没有由真实模型发起这次工具调用，因此 AI 角色闭环仍是上方独立阻断项 |
| 审计失败保真 | `tests/safetyServiceAudit.test.js` 通过，运行进程已重载修复 | `failed` 已加入安全审计状态白名单；设备确认失败不会再被持久化为 `ok` |
| 浏览器 UI 检查 | 本地 `http://127.0.0.1:3000/#/setup` 完整走过欢迎确认 -> 小念 -> 联动 -> 波形工作区；`1280x720` 与 `390x844` 均测得面板横向/纵向溢出为 `0`，SVG path 非空且浏览器无 warning/error | 波形工作区替换联动内容而非向下堆页；曲线、推荐、导入、生成、强度/时长和试放状态同屏可达；无波形设备时按钮正确禁用 |
| 设备安全状态 | 当前在线真机为 MQTT `CUNZHI01 / dcda0cfa2bd4`；2026-08-04 09:42 CST 的新鲜上报为 `game_mode=0 / power=0 / shock=0 / voltage=0 / safe=1 / report_delay_ms=100`。7 月 BLE `dcda0cfa2734` 的最低档四证据保留为历史验收，不再冒充当前连接 | 本轮只做安全状态读回，没有发送物理输出；因此当前全零为只读状态证据，不是本轮 AI 角色输出闭环。历史 BLE 最低强度、自动停止和最终归零证据见“酒馆真机闭环”行 |
| 欢迎页文案/UI 收口 | 前端用户可见“真机”文案已统一为“设备”；首屏副文案不暴露语音/屏幕/传感器链路；右侧已锁定为用户确认的“首次调整前”小号 `XN` 圈章在上、四行状态表在下；`npm --prefix integrations/control-panel run verify:ui` 通过，最后一字约 `7675ms`、阅读门禁约 `7699ms`、拼音节奏 `44-129ms`；当前异步产物为 `SetupAssistantView-DvRpIMTp.js / SetupAssistantView-DWuHCt90.css` | 降低缩放挤字、工程词回潮和免责声明动画退化风险；右侧不再继续实验性改版 |
| 小念全局窗主控收敛 | 前端生产构建通过；小念浮窗保留顶部高优先主控 `STOP / SENSE / AUTO / VIEW`，聊天区移除重复暂停与快捷入口；语音设置、屏幕设置和第三方桥改为明确入口或原位替换，不再向当前页下方堆叠 | 更贴近“全局主控优先、当前任务原位承接、少即是多”的信息职责 |
| 小念浮窗响应式布局 | 浏览器在 `1280x720` 与 `390x844` 逐页检查；手机四项状态固定同排；对话约 `405px`、本地语音配置约 `516px`、屏幕设置约 `518px`、第三方桥约 `543px`；语音、屏幕、联动页均为 `overflow: visible`、`scrollHeight = clientHeight`，隐藏控件与标题/按钮裁切均为 `0` | 保留外层玻璃参数和全部功能；深层设置不再依赖内嵌滚动或裁切，显示子菜单改为不撑高面板的浮层 |
| 主页顶部跟随面板 | 误清理前 `390x844` 实测父模块高 `56px`、子模块高 `56px`、接入/指令各高 `27px`，六项可以同时保持开启；恢复后结构与 CSS 已原样重放，并补齐子容器 `width/max-width: 100%` 对齐、手机安全模块居中和同槽位 UI 合约；设备、接入、输出、感应、安全、指令完整详情仍逐项存在，详情与指令区禁止内嵌滚动 | 外层液态玻璃不变；父模块点击打开同尺寸子模块，子模块再打开完整调整层；接入/指令继续平分动作列；不通过裁切、固定高度或内部滚动删除功能 |
| UI 不变量守门 | 新增 `tools/verify-ui-contracts.js` 和 `npm run verify:ui`；当前通过 | 自动防止欢迎页工程词回潮、8 秒逐字门禁被改坏、小念暂停入口重复、屏幕双授权丢失，以及波形工作区重新堆成大页面或丢失曲线/导入/双确认 |
| MQTT 发现与人工认领 | `implemented/mock-tested`：候选严格按 MQTT 协议事实筛选并保留在线/离线状态；保留、DUP 和应用重放帧在创建设备、合并状态、传感器、游标及广播前丢弃；首次单候选和多候选都要求用户明确选择，随后仍须通过同设备、同 key、同 `msg_id`、同连接代次的只读 MQTT 应答。聚焦 `4 suites / 55 tests`、完整后端 `61 suites / 481 tests`、两项隔离负向变异、独立 P1 复审、UI 合约、Vue 类型检查和生产构建通过 | 选择目标不是连接成功。共享 BLE/Broker/mDNS 首配运行时已全局串行，BLE 回退失败会显示 `unavailable` 而不伪装成功；真实 MQTT 切换仍为 `blocked`，本轮未输入 Wi-Fi 密码、未运行 BLUFI、未发送真机输出，也未观察到同一目标的新 MQTT 上报。匿名 Broker 的主动伪造风险见当前缺口，关闭前不得作为发布验收 |

## 当前缺口

| 范围 | 当前状态 | 下一步证据 |
|---|---|---|
| MQTT 设备身份与 Broker 权限 | `release-blocking`：当前局域网 Mosquitto 允许匿名客户端，本机订阅会把 Broker 入站视为设备来源。静态重放已被连接代次、指纹和关联只读挑战阻断，但同网主动客户端仍能监听挑战并伪造匹配应答，也能绕过应用直接向设备命令主题发布 | 固件为每台设备持有独立凭据并签名随机 nonce；安装器生成或导入 Broker 账号，按设备限制 publish/subscribe ACL，控制端校验证书或签名后才标记可信。完成攻击者监听、伪造应答、跨设备发布和凭据撤销测试，再进行真机 MQTT 接管与输出读回；应用层挑战本身不能替代密码学身份 |
| 剧情模型两端同源 | `implemented/mock-tested`：读取可区分已同步、本地待同步、酒馆待同步和酒馆离线本机可用；保存会写控制端与酒馆，并在成功前重新读回。22 项聚焦用例覆盖同 provider 密钥沿用、跨 provider 拒绝、密钥不回显和读回不一致失败关闭；负向变异移除读回门禁后准确转红 | 在当前 `3000/8001` 运行进程中保存用户配置，确认两端返回 `source=synchronized / syncRequired=false`，再分别完成控制端与酒馆真实模型只读工具回合。当前提供方曾返回 `429 insufficient_quota`，连续剧情仍为 `blocked`；本机浏览器视觉也为 `blocked` |
| AI 停止后的在途回合 | `blocked`：自然停词新请求已确定性停机，但模型请求没有 stop epoch/代次作废；急停、关闭自主模式或本地玩法接管期间已在途的模型响应仍可能迟到执行工具 | 延迟模型响应，依次在等待期间执行急停、关闭自主模式和启动本地玩法；三种情况下迟到的 `set_output` 必须被拒绝且最终保持全零，再做隔离负向变异 |
| AI 非法输出失败关闭 | `implemented/mock-tested`：两条兜底路径均已收紧。① 台词解析：旧 `parseDirectorStrengthTarget` 只做正向匹配，实测「我停下，不再加重」`->78%`、「别用力」`->78%`、「不是拉满」`->92%`，现命中否定即返回 `null`。② 工具参数：`runTestPulse` 的 `clampNumber(value,1,255,10)` 对缺失/非数字返回 `10`、对 `0` 和负数抬到 `1`，实测 12 类非法输入全部产生非零输出，现 `source='ai'` 经 `assertAiOutputIntent` 失败关闭并按 `MISSING/INVALID/ZERO/NEGATIVE/OUT_OF_RANGE` 分码写审计。`chatDirectorFallback` `28/28`、`deviceSpiritServiceSafety` `35/35`、完整后端 `511` 项通过；两处守卫各自移除后精确转红 `7` 项与 `15` 项 | `hardware-tested`（2026-07-29 13:18-13:21）：真机 BLE `CUNZHI01` 在线（每 3 秒上报、气压 78.0-78.6 真实波动）下实测——六类残缺意图（`value=0`/缺失/`"abc"`/`-5`/`999`/`true`）全部按对应错误码拒绝，四字段始终全零且上报持续推进，六条 `intent-reject` 全部落入安全审计且 `clampReason` 与错误码一一对应；四条否定台词经修复后的解析器分别得 `pct:0`（「我停下」命中归零词）与三个 `null`（修复前为 78/78/92/78）。随后最低强度 `strength=1 / 500ms` 取得四证据闭环：目标序号 `4910` 回读 `power=1`、自动回停序号 `4936` 四字段归零、独立最终读回连续三次全零 `safe=1`、审计一条 `set|ok`。同轮已审计另两条路径且确认无同类缺陷：路线 A（`playDriverService.applyIntent`）用 `clamp(Number(v)||0,0,255)`，非法输入落到 `0` 空拍，方向偏安全（仅 `true->1`、`999->255` 受 ceiling 二次约束）；`stop_output` 不接受强度参数，语义上无法被导流成非零输出。剩余未覆盖：路线 A 的残缺意图应拒绝而非静默空拍（低优先级）、长距离否定（超 4 字窗口）与双重否定无用例 |
| 酒馆停止与双模式互斥 | `blocked`：酒馆 `/stop` 当前只归零，不终止游戏 runner/许可；本地玩法运行时 AI 工具也缺少服务端冲突裁决，可能下一拍复活或越权下发 | 运行玩法后调用 `/stop` 并推进时钟，证明无后续网关输出；玩法运行时调用 AI `/command` 必须冲突拒绝或只生成玩法适配意图，并对两项做负向变异 |
| AI/酒馆低延迟寸止 | `implemented/mock-tested`：设备输出总入口与确定性本地守卫已经接线，硬阈值、趋势、过期、断线、停止失败锁存及“回落 + 持续恢复 + 归零确认”由 4 个聚焦套件 41 项覆盖；模型生成前会读取可信快照和未消费变化。`blocked`：尚未取得同轮真机传感器越界到停止归零的 P50/P95/P99；云端 AI 自动回合仍有 `1500ms` 防抖、`6000ms` 最小间隔和不可控模型延迟，当前控制端又是 `enabled=false / proactiveEnabled=false` 且未保存模型 | 用最低安全输出取得传感器到达、守卫决策、停止下发、目标归零和独立最终归零的同轮时间戳；再保存用户自有模型配置，分别验收传感器自动回合与随机主动回合。模型不承担 `100ms` 急停循环，也不能用界面实时或接口绿灯替代物理停止证据 |
| 原生设备真实编排执行 | `deviceSpirit` 与酒馆桥接路径已真机通过；编排器 `RUN_NATIVE_OUTPUT` 路径仍只有 mock 执行证据 | 通过编排器确认词执行最低强度短时输出，核对同样的输出读回、自动回停和最终归零 |
| YCY/Yokonex 第三方桥 | 编排器已支持第三方桥执行；HTTP/WebSocket 探活已测；尚未接真实 YCY 桥服务 | 配置本机 YCY 桥后，做 probe -> dry-run -> 低强度真机验证 |
| DG-Lab 第三方桥 | 编排器已支持第三方桥执行；DG-Lab APP 伴生桥协议 mock 已测；尚未接真实 DG-Lab 桥服务或真机 | 配置 AstrBot/非官方 DG-Lab 桥后，做 probe -> dry-run -> 低强度真机验证 |
| 波形真机验收 | 波形产品闭环、DG-Lab V3 帧编译、伴生桥顺序、模拟执行和响应式 UI 均已通过；当前在线 ST-IoT `dcda0cfa2734` 只声明 `strength/shock`，系统正确拒绝为它签发波形令牌 | 连接声明 `waveform` 能力的 DG-Lab 真机，验证 APP 绑定、目标通道读回、低强度波形变化、自动停止读回和最终显式归零；完成前不得写“波形真机已通过” |
| YCY/Yokonex 原生协议 | 已索引官方 Bluetooth/IM 资料；原生执行器待实现 | IM/HTTP/WebSocket 协议映射测试 + 蓝牙协议测试 + 真机低强度验证 |
| DG-Lab 原生协议 | 已索引 Coyote V2/V3、Civet、Opossum、Paw Prints；原生执行器待实现 | V2/V3、波形、按钮/传感器/振动控制器 mock 测试 + 真机低强度验证 |
| 持续屏幕观察 | 前端双模式已实现，后端视觉路由可测；未做真实系统授权长时运行 soak | 手动开启持续观察，验证停止、清空、无后台残留 |
| STT/TTS 与主动回合真实模型 | 路由、UI、后端主动排程已实现；没有用户 Groq Key/模型 Key 时不能做真实云端语音和 LLM 主动回合验证 | 用户填 Key 后验证 STT、浏览器 TTS、可选 Groq TTS；开启后端主动回合，观察 SSE 输出、剧情追加、设备命令和安全钳制 |
| 性能实测 | 已做小念延迟加载、前端包体门禁、真实 SSE 间隔与本机多请求测量；仍未做 Lighthouse、低端设备冷启动、真机弱网秒连数据 | 记录首屏可交互时间、低端设备加载耗时、弱网局域网连接耗时，并逐步收紧性能预算 |
| 恢复后浏览器视觉复测 | Edge 已能访问当前 `5174`，并在 `1100x785`、`375x785` 截图确认主页与顶部感应数字可见；首次捕获并通过重启修复陈旧 Vite 的 `504 Outdated Optimize Dep`。本轮只冻结感应跟手度，不代表六项子菜单、主题、缩放与整页视觉已通过；统计上报 CORS 错误仍存在 | 后续设计冻结时再执行 `320/375/768/1024/1440/1920`、深浅主题、缩放和六项同时打开矩阵，逐项测量标题、标签、数值、单位和按钮，无裁切、换行、内嵌滚动、拖影或控制台产品错误后才能关闭视觉阻断 |
| 酒馆 HUD 响应式视觉 | `blocked`：当前 `8001` 页面在用户提供的 `362x785` 与 `1100x785` 证据中仍出现设备名、电量和顶部状态裁切；紧凑/舒展差异无实际价值。旧的外框 overflow、静态 UI 合约与插件单测结论已撤销为视觉证据 | 删除密度分叉后，在当前部署产物连续覆盖 `320/362/375/768/1100/1440` 与缩放边界；逐项验证标题、设备名、状态、数字、单位和按钮完整可见、单行、不竖排、不遮挡，并保存截图与 DOM 尺寸证据 |
| 酒馆 HUD 感应实时性 | `hardware-tested`（数据链）：真实 BLE `CUNZHI01` 经酒馆 HUD 使用的 `/monitor-stream` 连续 100 帧曾测得 P95 `120ms`、最大 `201ms`；2026-07-28 新鲜只读复核 30 个 update 约 `1288ms`，P95 `112ms`、最大 `120ms`，设备读回 `report_delay_ms=100`，`power/voltage/shock=0`。SSE 只原位更新读数、输出和运行状态，聚焦单测及插件 UI 合约通过 | 数据链为 `hardware-tested`，增量 DOM 行为为 `mock-tested`；多字段同批上报会产生很短帧间隔，不能把 P50 当单传感器独立采样率。当前真实 HUD 响应式视觉仍单独 `blocked`，更不能从数据实时性外推为 AI 已主动实时控制 |
| 冷启动与外部探测长尾 | 运行稳定后顺序首页 P50 `32ms` / P95 `191ms`，并发首页 P95 `235ms`，一次并发 onboarding P95 `524ms`；但重载后首次连续测量仍出现首个摘要 `7.59s`、后续一项 `2.34s`，服务首次可用约 10 秒 | 调整启动顺序，让 HTTP 先监听；为 Wi-Fi、酒馆和网关探测加入明确超时/降级快照；补冷启动 P50/P95，不能把缓存命中数据当成秒开完成证据 |
| CI Actions 运行时 | run `30244270504` 三个平台均通过，但 `actions/checkout@v4`、`actions/setup-node@v4`、`actions/setup-python@v5` 收到 Node 20 已弃用并由 runner 强制使用 Node 24 的警告 | `implemented` 且非本轮阻断；核对各 Action 官方新代次与变更说明，升级后重新运行三平台矩阵，避免未来 runner 取消兼容时突然失效 |
| 无加速器与完整离线发行 | `darwin-arm64 fresh-install-tested`：工作树绑定包包含酒馆源码、Node、五个 npm 依赖面、Electron、便携 Python、BLE wheels、SBOM 和许可证；在用户整机开着加速器时，对被测进程树执行 `sandbox-exec (deny network*)`，独立 HTTPS 探针确认拒网，空 HOME/空目标两轮安装通过，第二轮恢复五处被篡改依赖。它不证明整机断网或无加速器在线下载 | `blocked`：仍需干净提交绑定正式包、签名/公证、Intel Mac、Windows x64/ARM64、真实无加速器在线兜底、磁盘不足、权限拒绝和安装中断恢复 |
| 安装失败恢复与跨平台 | 全端目标见本节；当前 macOS ARM64 已覆盖空目录成功路径、续传、服务端忽略 Range、损坏哈希、路径越界、错误应用/版本、目标保护、符号链接逃逸、受管文件事务恢复和幂等重部署。桌面 GitHub 矩阵只运行基础代码和安装器合约，不是桌面发行验收，更不是全端交付验收 | 先分别在 macOS Intel、Windows x64/ARM64 与 Linux 发行执行器/实机验证安装、启动、升级、卸载、BLE/MQTT、磁盘不足、权限拒绝、中断恢复和进程树终止；再按路线图为浏览器扩展、移动端、鸿蒙系列、国产 OS、TV/车机/眼镜及边缘网关建立独立矩阵。每个通道绑定提交与工件摘要，缺少执行环境即保持 `blocked` |
| Windows npm 子进程入口 | `implemented`（现有安装原位实测）：Windows x64、Node `22.12.0`、npm `10.9.0` 改由当前 `node.exe + npm-cli.js` 启动，不启用 shell；依赖安装/校验、前端构建、Electron 启动、离线构建和发布快照均已统一。2026-08-03 从无依赖/配置/插件的失败半成品目录重试，首次 HTTP `200` / `INSTALL_COMPLETED`，安装酒馆 829 包与插件 72 包；第二次 HTTP `200` 并复用依赖。`config.yaml` 为 `8001` 且启用插件，插件 `1.1.25`、两处 `npm ls`、doctor 九项和安装摘要均通过；设备全程全零。真实入口、缺失入口、来源回退、依赖树、双镜像和回退到 `npm.cmd` 的负向变异通过 | 该目标预先已有 SillyTavern 源码，不是完全空目录 clean-room，故不记为 `fresh-install-tested`。继续做 Windows x64/ARM64 空目录在线/离线、权限拒绝、磁盘不足、中断恢复、升级和卸载；`verify-delivery` 的既有 `safetyConsent`/HUD 双副本漂移、租约用例 `ETIMEDOUT` 与 Windows 安全离线发布仍分别 `blocked` |
| 验证磁盘卫生 | 2026-07-27 清理 154 个历史手工/变异项 `1,129.7 MiB` 及离线构建/下载缓存约 `845 MiB`，共约 `1.93 GiB`。统一守卫已覆盖完整干净安装、插件空环境安装、完整离线安装、安装器变异、离线构建和发布/红队协调器；根与酒馆守卫测试、离线事务、发布证据及门禁移除变异通过。2026-07-28 当前仅约 `8.6 GiB` 可用，已低于 `12 GiB` 保留线；本轮因此不启动 fresh install、离线构建、下载或 detached 红队 | `implemented/mock-tested`；预算按实际文件系统分组，同卷累计临时区、输出与显式缓存；每轮使用唯一身份绑定运行根，默认缓存、子快照和发布子进程临时文件在正常/普通失败时清理，保留量只能提高。信号中断时先等待调用方停止子进程并按目录身份清理；调用方清理成功后才删除受管根并释放租约，失败或超时则保留根与租约并打印位置。进程树可证明退出后的孤儿回收与峰值长期校准仍待实现。不得把预算拒绝称为完整安装或红队通过；释放空间前也不得增加大型验证产物 |

## 真机验收轨迹

| 时间 | 结果 | 证据意义 |
|---|---|---|
| 2026-07-25 19:40 | 失败：发送 `power=5` 后两次停止都只观察到 `power=5`，最终 `DEVICE_STATE_ACK_TIMEOUT` | 保留旧实现失败证据，证明“发送成功”不能代表设备归零 |
| 2026-07-25 21:13 | 本机路径通过：`power=5 / 250ms`，输出与停止均使用关联 `msg_id` 主动读回；停止序列 `1388-1391`，四字段归零 | 证明修复后的 CUNZHI01 原子停止和主动读回可用 |
| 2026-07-26 05:52（CST） | 酒馆完整路径通过：输出序列 `1999`、停止序列 `2006-2009`；插件 `/audit` 由 fail 变为 pass | 证明酒馆插件已真实承接设备输出与停止状态，不再只显示本机旁路证据 |
| 2026-07-26 20:50（CST） | BLE `power=1 / 200ms`：目标序列 `20` 回读 `power=1`；自动停止序列 `21` 四字段全零；独立最终序列 `26` 再次四字段全零；接口 930ms 返回 `200` | 证明当前真机和固件的 BLE `strength` 最低档四证据闭环恢复；不外推到其它固件、通道或品牌 |

| 2026-07-29 13:21（CST+0） | AI 意图守卫真机通过：六类残缺意图全拒且设备四字段未动、上报持续推进；随后 `strength=1 / 500ms` 目标序号 `4910` 回读 `power=1`，自动回停序号 `4936` 四字段归零，独立最终三次采样全零 | 证明 AI 残缺意图守卫与导演兜底否定修复在真机上确实零输出，且合法最低意图仍能完整闭环；不外推到电击通道、其它固件或品牌 |

## 真机验证安全口径

真机验证只能在用户明确同意后执行。验证前先读取当前 `power/shock/voltage`，执行低强度短时长，等待自动回停，再读状态确认 `power=0`、`shock=0`、`voltage=0`。如果任何一步异常，立即调用急停并记录结果。
