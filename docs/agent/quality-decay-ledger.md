# 质量衰减账本

## 2026-07-29 — 小白无法自行启动酒馆（页面内一键启动）

- 基线提交 / 回滚点：`f975dcc`
- 触发来源：用户以「小白」身份在全新环境操作，只得到两条提示：
  「酒馆桥接插件当前不可达，无法写入推荐设置」「请先启动或重启酒馆」，
  随后无路可走。

### 根因

提示只描述状态，不提供出路。`/sillytavern/open` 在酒馆未运行时仅打开安装目录，
再要求用户「双击 Start 脚本」——对没用过终端的用户等于死胡同。

### 修复

- `routes/install.js`
  - 新增 `readSillyTavernConfiguredPort()` / `sillyTavernPortCandidates()`：
    从酒馆自己的 `config.yaml` 读端口，不再假定 8001。
  - 新增 `launchSillyTavern()`：后台拉起酒馆，等到「确实是酒馆」且
    「桥接插件已加载」才算成功；记录 PID；超时可用
    `ST_IOT_TAVERN_START_TIMEOUT_MS` 收窄。
  - `/sillytavern/open` 改为直接启动，失败按 `need-install` /
    `port-conflict` / `start-failed`(含 `plugin-not-loaded`、`startup-timeout`)
    分开给出下一步。
- `SetupAssistantView.vue`：新增「启动酒馆」按钮；入口不再抛「请先启动」，
  启动成功后 `refreshAll()` 让页面状态跟上。

### 过程中被自己证伪的两次判断（记录以免重犯）

1. **写死端口**：初版把 `8001` 当默认值。这只是本机配置。
   已改为读用户 `config.yaml`，并用 5 种机器配置校验
   （8000 / 自改 9123 / 无 port 键 / 仅 default 配置 / 嵌套同名键不误读）。
2. **端口冲突判定过宽**：初版用 `status.blockedByOtherService` 当全局阻断，
   但它表示「任意候选端口上有别的网站」。本机 8000 跑着别的服务、酒馆配在
   8001（空闲）时，被错误拒绝启动。已改为只判**目标端口**是否被占。
   单测曾因此假通过——补了
   `still starts when another site occupies a different port` 覆盖该场景。

### 验证

- `installRoutes.test.js` 51/51；后端全量 520 passed / 0 failed。
- 真机端到端：酒馆关闭态调用 → `action=started`、3.2s、port 8001；
  独立复核 `csrf-token` 200、`/api/plugins/st-iot-bridge/status` 200。
- 幂等：已运行时再调 → `action=opened`，PID 5789 未变，未重复启动。

### 遗留未解（未在本轮修）

- **后端实例锁误判**：`~/.cache/control-panel/backend-instance.lock` 仅比对 PID
  存活。PID 被系统回收复用后（实测撞上 `sandboxd`），锁会永久挡住启动。
  锁内已存 `cwd`，可用于交叉校验身份。
- **jest 误收集**：`integrations/control-panel/backend/routes/task.js` 是 express
  路由，因文件名匹配测试模式被当成套件，恒报
  「must contain at least one test」。预先存在，与本轮无关。
- **`ble_connected` 陈旧标记**：见 `f975dcc`，断连后该标记曾不归位，
  会造成「看起来在线其实离线」的误判。本轮未复查其修复是否覆盖全部路径。

### 评级

功能改善（小白路径由死胡同变为可自助完成）；安全不变（拒绝把非酒馆站点当酒馆、
拒绝在冲突端口硬启动，均有测试守护）；证据改善（新增真机端到端与幂等验证）。
跨平台仍未证：Windows / Linux 下的启动路径只有代码分支，无实机验证，记为未知。
