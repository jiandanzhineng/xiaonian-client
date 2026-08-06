# ST 独有的小念页面与视图清单

调研日期：2026-08-06  
对比基线：`st-iot-bridge@05584ed` 与 `control-panel@b220770`

## 判定口径

1. 只看两个仓库当前提交里的第一方源码，不依据截图、构建产物或运行时猜测。
2. `control-panel` 已有的首页、设备管理、本地游戏、在线游戏、网络设置、账号、日志等页面不计入；基线主仓路由见 `E:\smart\project\control-panel\frontend\src\router\index.ts:17-35`。
3. 只要是 ST 相对主仓新增的用户界面，就按本次约定归入“小念范围”，即使其中有配网、设备状态等以后应回到主客户端的设备层功能。
4. “页面”包括完整路由/HTML、可切换标签、明确的嵌套子视图和覆盖层；同一源码的复制件不重复计数。

## 结论

- ST 相对主仓新增 **1 个 Vue 主路由**：`/#/setup`；`/#/guide` 和 `/#/provision` 只是它的重定向/带参入口，不是新页面。证据：`E:\smart\project\st-iot-bridge\integrations\control-panel\frontend\src\router\index.ts:15-22`。
- ST 还新增 **3 个可被玩法库发现的独立游戏 HTML**、**1 套全局小念浮层**、**1 套控制端酒馆运行 HUD**、**1 套 SillyTavern 聊天页 HUD**，以及 **1 个开发用 Gateway Console**。
- 用户记得的“对话窗口”有两处：`/#/setup` 内的“设备精灵”完整对话区，以及全局小念浮层的“对话”标签。SillyTavern 的普通聊天页属于酒馆本体；插件只在它上面注入 HUD、工具和系统回执，不另造聊天路由。插件处理宿主聊天的证据见 `E:\smart\project\st-iot-bridge\ui\extension.js:4009-4050`。

## 页面与视图总表

| 序号 | 载体 / 入口 | 页面或视图 | 用户能看到/操作的内容 | 当前源码状态 | 第一方源码证据 |
|---:|---|---|---|---|---|
| 1 | `/#/setup` | 小念欢迎页 | “小念设备精灵 / XIAONIAN ATELIER”首屏、准备状态、安全声明阅读层、责任确认和“开始使用/配置模型与酒馆”入口。 | 可达；进入 `/setup` 默认先显示。 | `E:\smart\project\st-iot-bridge\integrations\control-panel\frontend\src\views\SetupAssistantView.vue:49-193` |
| 2 | `/#/setup` | 设备接入工作台 | 欢迎页之后的主工作台；顶部状态总览可展开 **设备、接入、输出、感应、安全、指令** 6 个焦点面板。其中“接入”还承载酒馆部署状态和剧情模型配置。 | 可达；同一路由内切换，不是 6 条路由。 | `E:\smart\project\st-iot-bridge\integrations\control-panel\frontend\src\views\SetupAssistantView.vue:195-313`；各面板 `E:\smart\project\st-iot-bridge\integrations\control-panel\frontend\src\views\SetupAssistantView.vue:313-788`；面板枚举 `E:\smart\project\st-iot-bridge\integrations\control-panel\frontend\src\views\SetupAssistantView.vue:2646-2655` |
| 3 | `/#/setup` | 设备精灵对话 | 对话免责声明、玩法与感应快捷操作、消息线程、斜杠急停、输入发送、清空对话和打开酒馆入口。 | 可达；这是一处完整的旧版小念对话窗口。 | `E:\smart\project\st-iot-bridge\integrations\control-panel\frontend\src\views\SetupAssistantView.vue:913-999`、`E:\smart\project\st-iot-bridge\integrations\control-panel\frontend\src\views\SetupAssistantView.vue:1208-1269` |
| 4 | `/#/setup?step=provision`；旧入口 `/#/provision` | 首次配网向导 | 扫描 BLE 设备、填写 Wi-Fi、确认本机 MQTT/mDNS 环境、等待设备 MQTT 上线，共 4 步。 | 可达；作为 `/setup` 的嵌入子视图，`/provision` 只是重定向。 | 挂载：`E:\smart\project\st-iot-bridge\integrations\control-panel\frontend\src\views\SetupAssistantView.vue:903-910`；步骤：`E:\smart\project\st-iot-bridge\integrations\control-panel\frontend\src\views\ProvisionWizardView.vue:129-205`；查询参数联动：`E:\smart\project\st-iot-bridge\integrations\control-panel\frontend\src\views\SetupAssistantView.vue:2845-2858`、`E:\smart\project\st-iot-bridge\integrations\control-panel\frontend\src\views\SetupAssistantView.vue:5312`、`E:\smart\project\st-iot-bridge\integrations\control-panel\frontend\src\views\SetupAssistantView.vue:5382-5384` |
| 5 | 玩法库 / 独立 HTML | 气压锁紧 `pressure-lock` | 显示玩法标题与说明；作为玩法条目进入公共玩法配置/运行载体。 | 可发现、可运行；主仓没有该游戏目录。 | 页面 manifest/正文：`E:\smart\project\st-iot-bridge\integrations\control-panel\backend\games\pressure-lock\index.html:6-23`；玩法注册：`E:\smart\project\st-iot-bridge\integrations\control-panel\backend\services\playRegistryService.js:79-88` |
| 6 | 玩法库 / 独立 HTML | 气压连击 `pressure-pulse` | 显示玩法标题与说明；短促多次节拍玩法。 | 可发现、可运行；主仓没有该游戏目录。 | 页面 manifest/正文：`E:\smart\project\st-iot-bridge\integrations\control-panel\backend\games\pressure-pulse\index.html:6-23`；玩法注册：`E:\smart\project\st-iot-bridge\integrations\control-panel\backend\services\playRegistryService.js:89-98` |
| 7 | 玩法库 / 独立 HTML | 气压三阶段 `pressure-edge-3stage` | 显示玩法标题与说明；平静、中期、边缘三阶段玩法。 | 可发现、可运行；主仓没有该游戏目录。 | 页面 manifest/正文：`E:\smart\project\st-iot-bridge\integrations\control-panel\backend\games\pressure-edge-3stage\index.html:6-23`；玩法注册：`E:\smart\project\st-iot-bridge\integrations\control-panel\backend\services\playRegistryService.js:99-108` |
| 8 | 主客户端所有普通页面右下角 | 全局小念入口 / 运行概览 | 可拖动的小念入口；展开后显示设备、模型、闭环、屏幕状态，暂停、体感闭环、主动回合、看屏幕快捷主控，以及密度/透明度显示设置。 | 可达；`App.vue` 延迟挂载，欢迎遮罩打开时暂时隐藏。 | 挂载：`E:\smart\project\st-iot-bridge\integrations\control-panel\frontend\src\App.vue:100-140`；界面：`E:\smart\project\st-iot-bridge\integrations\control-panel\frontend\src\components\GlobalXiaoNianPet.vue:35-125` |
| 9 | 全局小念 > 对话 | 浮层对话 | 消息线程、生成中状态、单行输入和发送。 | 可达；默认标签。 | `E:\smart\project\st-iot-bridge\integrations\control-panel\frontend\src\components\GlobalXiaoNianPet.vue:121-150` |
| 10 | 全局小念 > 语音 | 语音控制台 | 按下说话/停止识别、朗读开关、识别后自动发送。其内还有 `VOICE SETUP` 子视图，配置识别密钥、STT/TTS 和视觉模型。 | 可达；主标签 + 嵌套配置子视图。 | `E:\smart\project\st-iot-bridge\integrations\control-panel\frontend\src\components\GlobalXiaoNianPet.vue:153-216` |
| 11 | 全局小念 > 看屏幕 | 屏幕上下文 | 单帧截图或持续观察、刷新间隔、对话附带画面、当前摘要；提供观影陪看、小说陪读、游戏陪跑、网页协助 4 个情境入口。 | 可达。 | `E:\smart\project\st-iot-bridge\integrations\control-panel\frontend\src\components\GlobalXiaoNianPet.vue:219-282` |
| 12 | 全局小念 > 联动 | 多设备联动 | 扫描设备能力、适配覆盖、第三方桥数量、玩法适配和输出安全预演。 | 可达。 | `E:\smart\project\st-iot-bridge\integrations\control-panel\frontend\src\components\GlobalXiaoNianPet.vue:285-390` |
| 13 | 全局小念 > 联动 > 第三方设备桥 | 设备桥配置 | DG-Lab/Yokonex、WebSocket/HTTP/Mock、协议、Endpoint、Token、远程开关、探活与保存。 | 可达；联动标签内的嵌套子视图。 | `E:\smart\project\st-iot-bridge\integrations\control-panel\frontend\src\components\GlobalXiaoNianPet.vue:291-347` |
| 14 | 全局小念 > 联动 > 波形工作区 | `WAVE LAB` | 搜索/筛选波形、曲线预览、推荐列表、导入 `.pulse`、生成候选、保存、低强度试用和反馈。 | 可达；联动标签内的全幅子视图。 | 入口：`E:\smart\project\st-iot-bridge\integrations\control-panel\frontend\src\components\GlobalXiaoNianPet.vue:383-389`；完整视图：`E:\smart\project\st-iot-bridge\integrations\control-panel\frontend\src\components\WaveformStudio.vue:1-125` |
| 15 | 控制端 `/#/plays/plugin/:id/run` | 控制端酒馆桥接 HUD | 设备/感应/输出实时状态、全局刷新与全部停止；“调整层”含 **连接、安全、测试、记录** 4 个标签。 | 可达；只在 `plugin_run` 路由挂载，不是 SillyTavern 内的 HUD。 | 挂载条件：`E:\smart\project\st-iot-bridge\integrations\control-panel\frontend\src\App.vue:100`、`E:\smart\project\st-iot-bridge\integrations\control-panel\frontend\src\App.vue:138-140`；视图与标签：`E:\smart\project\st-iot-bridge\integrations\control-panel\frontend\src\components\RealtimeControlHud.vue:1-112`、`E:\smart\project\st-iot-bridge\integrations\control-panel\frontend\src\components\RealtimeControlHud.vue:113-224`、`E:\smart\project\st-iot-bridge\integrations\control-panel\frontend\src\components\RealtimeControlHud.vue:291-308` |
| 16 | SillyTavern 现有聊天页 | 酒馆设备状态 HUD / 运行概览 | 折叠坞站、目标设备、剧情承接、感应输入、真机输出、震动/电击/总控权限、刷新、急停和“管理与调整”入口。 | 可达；插件初始化后动态注入宿主页面。 | 创建与界面：`E:\smart\project\st-iot-bridge\ui\extension.js:2103-2203`；初始化：`E:\smart\project\st-iot-bridge\ui\extension.js:4055-4079` |
| 17 | 酒馆 HUD > Wi-Fi 图标 | BLE 配网面板 | 扫描设备、创建会话、填写 Wi-Fi、写入并连接、等待/检查 MQTT、固件需更新、成功/失败状态。 | 可达；HUD 内嵌子面板。 | 入口：`E:\smart\project\st-iot-bridge\ui\extension.js:2126-2140`；各状态界面：`E:\smart\project\st-iot-bridge\ui\extension.js:1233-1360` |
| 18 | 酒馆 HUD > 管理与调整 | 5 个工具标签 | **安全**：输出上限与预设；**控制**：共享控制、AI 自主、工具通道；**试运行**：低强度手动测试；**显示**：左右停靠与透明度；**记录**：日志与诊断导出。 | 可达；同一 HUD 的 5 个 tabpanel。 | 标签和挂载槽：`E:\smart\project\st-iot-bridge\ui\extension.js:2171-2199`；切换逻辑：`E:\smart\project\st-iot-bridge\ui\extension.js:507-527`；安全/试运行内容：`E:\smart\project\st-iot-bridge\ui\extension.js:1171-1212`、`E:\smart\project\st-iot-bridge\ui\extension.js:1363-1403` |
| 19 | 酒馆 HUD 覆盖层 | 开始前的安全确认 | 真实设备风险说明、5 秒阅读倒计时、暂不使用/确认继续。 | 可达；首次自动弹出，也可从盾牌图标重开。 | `E:\smart\project\st-iot-bridge\ui\extension.js:619-710` |
| 20 | 酒馆 HUD 覆盖层 | 新手引导 | 依次讲解状态面板、BLE 配网、管理入口、安全、控制、试运行、显示和日志。 | 可达；首次自动运行，也可从问号重播。 | `E:\smart\project\st-iot-bridge\ui\extension.js:3545-3624`、`E:\smart\project\st-iot-bridge\ui\extension.js:4075-4078` |
| 21 | 酒馆 HUD 提示层 | 首次权限提示 | 首次连通后解释总控、震动和电击默认权限状态。 | 可达；属于短暂提示气泡，不是独立路由。 | `E:\smart\project\st-iot-bridge\ui\extension.js:728-740` |
| 22 | 直接打开静态文件 | 历史插件设置页 `ui/settings.html` | “真机设备接入”、桥接开关、目标设备、安全限制、网关健康、在线设备、最近操作和设备详情。 | 文件存在且安装器会复制，但当前 `extension.js`/manifest 没有挂载入口；项目自己的台账明确它是历史设置片段，不是日常第二控制面板。 | 页面：`E:\smart\project\st-iot-bridge\ui\settings.html:647-798`；安装清单：`E:\smart\project\st-iot-bridge\scripts\install-plugin.js:48-50`；职责结论：`E:\smart\project\st-iot-bridge\integrations\control-panel\docs\agent\quality-decay-ledger.md:75-81` |
| 23 | 直接打开静态文件 | 传感器面板 `ui/dashboard.html` | 压力、电子秤、测距、设备状态、震动、电击、锁、游戏状态、游戏启停和事件日志。 | 文件存在且安装器会复制，但当前 manifest/`extension.js` 没有内置导航入口；属于静态辅助页。 | 页面标题与内容：`E:\smart\project\st-iot-bridge\ui\dashboard.html:1-6`、`E:\smart\project\st-iot-bridge\ui\dashboard.html:56-139`；安装清单：`E:\smart\project\st-iot-bridge\scripts\install-plugin.js:48-50` |
| 24 | `npm run gateway` 后打开网关根地址 | Gateway Console | 设备卡片、模拟输出、传感器字段编辑、注册设备、重置演示数据和最近操作。 | 可达，但属于开发/演示控制台，不是正式 Electron 客户端页面。 | 启动脚本：`E:\smart\project\st-iot-bridge\package.json:23`；页面与入口：`E:\smart\project\st-iot-bridge\scripts\gateway.js:316-317`、`E:\smart\project\st-iot-bridge\scripts\gateway.js:653-740`、`E:\smart\project\st-iot-bridge\scripts\gateway.js:1052-1164` |

## 存在源码但当前不可达的遗留界面

| 序号 | 遗留界面 | 判断 | 第一方源码证据 |
|---:|---|---|---|
| 25 | `SetupChatCard.vue` “调试对话” | 是另一版对话卡源码，但当前 ST 前端没有 import/挂载它；实际可达对话已内联在 `SetupAssistantView.vue`。迁移时不应把它误算成第三个对话页面。 | 组件正文：`E:\smart\project\st-iot-bridge\integrations\control-panel\frontend\src\components\setup\SetupChatCard.vue:1-46`；当前实际对话：`E:\smart\project\st-iot-bridge\integrations\control-panel\frontend\src\views\SetupAssistantView.vue:913-1269` |
| 26 | “安装酒馆插件”卡与 FAQ 卡 | 两个组件仍被模板引用，但被常量 `legacyPagePanelsVisible = false` 永久挡住；相应安装/模型能力已并入“接入”焦点面板。 | 隐藏挂载：`E:\smart\project\st-iot-bridge\integrations\control-panel\frontend\src\views\SetupAssistantView.vue:1338-1346`；常量：`E:\smart\project\st-iot-bridge\integrations\control-panel\frontend\src\views\SetupAssistantView.vue:1694`；组件标题：`E:\smart\project\st-iot-bridge\integrations\control-panel\frontend\src\components\setup\SetupInstallCard.vue:1-41`、`E:\smart\project\st-iot-bridge\integrations\control-panel\frontend\src\components\setup\SetupFaqCard.vue:1-15` |

## 不计入小念新增页

- `/#/guide`：只重定向到 `/#/setup`；`/#/provision`：只重定向到 `/#/setup?step=provision`。
- 主仓已有的 `/home`、`/devices`、`/devices/firmware-batch`、`/test`、`/plays*` 公共载体、`/browser`、`/network`、`/logs` 均排除；只有 3 个主仓不存在的玩法 HTML 单独列为 5-7。
- ST 快照缺少而主仓拥有的 `/account`、`/plays/dev-guide` 是 ST 的缺项，不是小念新增页。
- SillyTavern 自带的角色选择、聊天记录、对话主窗口、设置等宿主页面不归本插件所有；本插件新增的是表中 16-21 的 HUD、覆盖层和提示层。
