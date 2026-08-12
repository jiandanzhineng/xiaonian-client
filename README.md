# 小念客户端 GDDZ

本仓库是小念客户端的 `GDDZ` 长期开发分支与私有协作镜像。它基于已重构的
`main`，继续建设桌面端小念、全局桌宠、AI 编排、统一波形工作区、安全策略、
语音、屏幕理解、SillyTavern 薄兼容和多设备场景协同。

当前目标不是复刻旧后台终端、插件 HUD、设备接入大页或参数面板，而是把小念做成
一个可下载、可玩、好看、好用、低学习成本的桌面产品。工作区的核心方向是
`专业级体感编排工作台`：波形库提供素材，时间线画布承载起点、时长、循环、叠加、
吸附、预演、撤销和选中对象检查器；设备实例和通道能力在同一场景里映射到
DG-Lab、YCY/Yokonex、CUNZHI01 及后续设备能力。

## 当前边界

`xiaonian-client` 负责小念人物、对话、角色卡、记忆、剧情、AI 编排、安全策略、
输出调度、波形、玩法、语音、屏幕理解、传感器闭环、Electron 桌面客户端、
全局桌宠、SillyTavern 薄代理和客户端体验。

独立主客户端负责设备发现、连接、配网、设备注册表、BLE、BLUFI、MQTT、固件和
品牌驱动。本仓只通过受控 backend adapter 消费主客户端公开的能力与状态，不复制
低层设备运行时来伪装接入。

`MrLing1202/st-iot-bridge` 与 `MrLing1202/ycy-controller-public` 是用户本人
第一方授权来源，可完整审计、融合和重构。其它第三方仓库、公开 SDK、协议实现和
社区项目必须先做作者、许可证和 clean-room 边界审查；可借鉴公开协议、接口行为和
设计思想，不可无授权复制源码。任何 token、密钥、私有 endpoint 或许可凭据都不能
进入源码、文档、日志、截图、fixture、提交或发布包。

## 事实源

接手开发前先阅读：

- `AGENTS.md`
- `docs/plan/2026-08-09-gddz-complete-requirements-charter.md`
- `docs/plan/2026-08-08-gddz-long-term-action-plan.md`
- `docs/plan/managed-delivery-ledger.md`
- `docs/agent/quality-decay-ledger.md`
- `docs/test/current-verification-matrix.md`
- `docs/design/aceternity-labs-integration.md`
- `docs/design/xiaonian-waveform-workbench-design-system.md`
- `design-system/xiaonian-waveform-workbench/MASTER.md`

桌面上的协作交接与通用规则也属于当前事实源：

- `/Users/apple/Desktop/小念GDDZ给VSCode-DeepCode协作交接包.md`
- `/Users/apple/Desktop/小念GDDZ长期愿景与落地总纲.md`
- `/Users/apple/Desktop/通用项目长期优化与高质量交付总则.md`

## 研发规则

每轮产品、UI、集成、安全或发布工作都从可恢复 Git 提交开始，先审计当前分支、
未提交变更、最新提交、风险、兄弟路径和待证伪测试，并更新质量台账。完成后用
明确证据等级汇报：`implemented`、`mock-tested`、`fresh-install-tested`、
`hardware-tested` 或 `blocked`。

UI/UX 工作必须先使用 `ui-ux-pro-max` 建立约束，再把 Aceternity/组件库当参考库
做广度扫描和采用/改写/拒绝记录。组件库不能直接倒进 Vue/Electron 产品；可迁移的是
时间线、bento 层级、状态反馈、focus card、draggable/resizable、素材入口、低成本
光感和任务型 hero 等原则。拒绝空壳营销 hero、无限跑马灯、紫色赛博默认皮肤、
组件陈列、功能缩水、跨页查状态、裸工程数字框和设备/通道表格化。

硬件输出未经本轮明确授权保持 `blocked`。任何真实设备可控声明都需要同次运行中的
命令、目标值设备回读、自动停止回读和最终全通道归零回读。HTTP 成功、命令已发送、
UI 显示在线或虚拟设备通过都不是硬件证据。

## 本地运行

要求 Node.js `>=20.19.0`。

```powershell
npm ci
npm run dev
```

开发模式使用：

- 小念 backend：`http://127.0.0.1:5280`
- Vite frontend：`http://127.0.0.1:5174`

构建后启动桌面客户端：

```powershell
npm run build
npm start
```

模型密钥只能放在启动小念 backend/Electron 的进程环境中，不会进入设置文件、
前端工具链或酒馆插件：

```powershell
$env:DEEPSEEK_API_KEY = '<runtime-only>'
$env:GROQ_API_KEY = '<runtime-only>'
```

## 常用验证

```powershell
npm test
npm run build
npm run verify:waveform-workspace:browser
npm run verify:delivery:full
```

构建通过不等于 UI 验收。UI 需要真实浏览器或 Electron 视口、明暗主题、缩放、
长文本、键盘顺序、无裁剪、无隐藏横向滚动和当前生产表面证据。真实硬件验收需另行授权。

## 许可

本项目使用 GNU Affero General Public License v3.0，见 `LICENSE`。
