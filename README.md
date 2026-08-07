# 小念客户端

小念是独立的桌面陪伴、AI、波形、安全策略和 SillyTavern 联动客户端。
设备发现、连接、固件、配网、BLE 和 MQTT 由独立主客户端负责；本仓库不包含
主客户端源码或设备驱动。

当前客户端包含人物配置、设备快照驱动的主动回合、八类本地玩法、浏览器朗读、
录音转写、显式授权的单帧/持续屏幕理解、波形搜索/草稿/导入/播放，以及共用的
输出安全与审计链路。

界面继续沿用原版小念浮窗与 SillyTavern 五页签 HUD 的结构和标签。录音与屏幕
理解复用原控件并要求用户主动授权；配网仍保留为明确不可用，不以新界面或占位
成功替代。

## 架构边界

```text
Electron / Web frontend ─┐
                         ├─> XiaoNian backend :5280
SillyTavern thin proxy ──┘           │
                                     v
                            controlPanelClient
                                     │ HTTP / SSE
                                     v
                              独立主客户端
```

- frontend 只访问同源 `/api/*`。
- 酒馆插件只转发到 `127.0.0.1:5280/api/tavern/*`。
- 只有 `backend/services/controlPanelClient.js` 访问主客户端。
- `integrations/sillytavern/` 是酒馆插件的唯一源码目录。
- 配网本轮不可用，旧入口统一返回 `PROVISION_NOT_AVAILABLE`。

## 本地运行

要求 Node.js `>=20.19.0`，并由用户单独安装、启动主客户端。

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

未设置 `CONTROL_PANEL_URL` 时，小念依次识别主客户端的 `5278` 和 `3000`
端口。设置该变量后，它是唯一候选，不会静默切换到另一套正在运行的服务：

```powershell
$env:CONTROL_PANEL_URL = 'http://127.0.0.1:5278'
npm run dev
```

模型密钥只能放在启动小念 backend/Electron 的进程环境中，不会进入设置文件、
前端工具链或酒馆插件：

```powershell
$env:DEEPSEEK_API_KEY = '<runtime-only>'
$env:GROQ_API_KEY = '<runtime-only>'
```

## 安全行为

- 默认关闭设备控制，需完成本地安全确认后才能输出。
- 第一次非零输出前建立主客户端 watchdog，运行中定期刷新。
- 每次输出都有独立短时自动停止，不依赖 watchdog 到期。
- 自动停止失败会升级为主客户端全停；停止失败期间拒绝新输出。
- 关闭通道、撤销安全确认或降低输出上限时立即全停。
- Electron 正常退出会等待有界的通道停止和主客户端全停。
- 急停不受 AI 模式、通道开关或控制来源限制。

## SillyTavern 插件

可在 Electron 的“设置”中选择 SillyTavern 目录，或使用命令行：

```powershell
node scripts/install-sillytavern-plugin.js --sillytavern-dir 'E:\path\to\SillyTavern'
```

安装器只复制 `integrations/sillytavern/`，不会安装、下载或启动主客户端；当前
兼容目标固定为 SillyTavern `1.18.0`，并把酒馆端口明确设置为 `8001`。

## 验证与打包

```powershell
npm test
npm run audit:prod
npm run verify:delivery:full
```

自动化测试和虚拟设备联调只构成 `mock-tested` 证据。真实设备输出必须由用户
另行明确授权，并在同一次运行中记录目标值回读、自动停止回读和最终全零回读。

当前状态与未完成项见：

- `docs/test/current-verification-matrix.md`
- `docs/plan/managed-delivery-ledger.md`
- `docs/plan/2026-08-04-xiaonian-client-repository-migration.md`
- `docs/plan/2026-08-08-gddz-long-term-action-plan.md`

## 许可

本项目使用 GNU Affero General Public License v3.0，见 `LICENSE`。
