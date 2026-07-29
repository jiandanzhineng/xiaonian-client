# 质量衰减账本

## 2026-07-29 — 机型选择器（检测推荐 + 手动选档）

- 基线提交 / 回滚点：`5913e90`
- 来源：用户要求「根据当前环境检测可首选推荐，下拉菜单手动选择」。

### 三个核实前提（推翻了原始假设）

用户原话是「酒馆源仓库的分机型」，但核实后不成立：

1. 酒馆本体是**单一 zip**（`scripts/sillytavern-release.json`，纯 Node 应用），
   官方不按 CPU 架构发包。没有「酒馆分机型」这个东西。
2. ~~前端 `dist/` 已纳入 git 分发，安装器不在用户机器上跑构建~~
   **这条我判断错了，已更正**：`dist/` 被 `frontend/.gitignore:11` 忽略，
   `git ls-files` 跟踪数为 0。安装器 `scripts/install-plugin.js:2595`
   的 `frontendBuildReady()` 会检查产物新鲜度，不新鲜就 spawn 前端构建
   —— 也就是**确实会在用户机器上构建**。
   因此 `@esbuild/*`、`@rollup/*` 的机型二进制是离线包必需项，不能省。
   （我先前只看到本地存在 `dist/index.html` 就下了结论，没查 git 跟踪状态。）
3. 真正按机型分的是 **Python BLE 依赖**：`.venv-ble` 下 153 个原生 `.so`、
   45MB，因为 `bleak` 在 macOS 拉 `pyobjc/CoreBluetooth`、Windows 拉 `winrt`、
   Linux 拉 `dbus`。但 macOS 的 `.so` 是 universal binary（x86_64 + arm64
   双架构，`file` 已确认），Intel 与 Apple 芯片可共用一套。
   另有 `mosquitto` 是平台相关外部二进制。

结论：给人看的档位 6 项，实际要打的包只有 4 个（Mac 两档合一）。
所以「通用 shell 一个包搞定」做不到——跨操作系统的 BLE 原生依赖互不兼容。
离线包需按档携带：Python wheels + esbuild/rollup 机型二进制 + Node runtime
+ mosquitto，酒馆 zip 与后端纯 JS 依赖各档共用。

### 实现

- 新增 `services/machineProfileService.js`：档位表 + `detectMachineProfile()` +
  `resolveRequestedProfile()` 白名单校验。`machineKey()` 与
  `scripts/offline-assets.js` 的 `platformKey()` 同口径（已断言一致），
  供第二步离线包直接复用。
- `routes/install.js`：新增 `GET /machine-profiles`；`provision` 接受可选
  `profileKey`，缺省回落检测值，非白名单值返回 400。
- `SetupAssistantView.vue`：新增「安装机型」下拉，默认选中检测档并标注
  「✓ 推荐（检测到你的电脑）」；选非本机档时显示说明。

### 过程中被自己证伪的两点

1. **虚构了不存在的 API**：初版调用 `apiGet()`，但该文件只有 `apiPost()`。
   改用与同类加载器一致的原生 `fetch`。
2. **加载时机错**：只挂在 `watch(activeFlowPanel)` 上，但面板初始就可能已是
   `bridge`，watch 不触发，下拉停在空值。浏览器实测
   `performance.getEntriesByType` 确认请求根本没发出，才定位到。
   改为额外在 `onMounted` 取一次（没有用 `immediate: true`，避免让
   `loadSillyTavernInstallStatus` 也在挂载时跑）。

另记一次**我自己的验证方法错误**：先前读 `input.value` 得到空串，误判默认值
没生效；实际 Element Plus 把选中文本渲染在 `.el-select__selected-item`，
功能一直是正常的。教训：读 DOM 值前先确认组件的渲染位置。

### 验证

- `installRoutes.test.js` 54/54；后端全量 523 passed / 0 failed。
- 真机接口：正确检测 `darwin-arm64`；路径穿越 `../../etc/passwd`、
  命令注入 `darwin-arm64; rm -rf /`、未知值均返回 `MACHINE_PROFILE_INVALID`
  且不启动安装器。
- 浏览器实测：默认落在推荐档、6 档可选、改选 Windows 后正确提示；
  375px 窄屏下标签/下拉/提示三处 `scrollWidth <= clientWidth`、无溢出、不越界。

### 遗留

- `--machine-profile` 参数已透传，但安装器用 `process.argv.includes()` 查标志，
  **尚未消费它**。在线安装本按实际环境装依赖，故当前行为与不传一致；
  第二步接入离线包时才会真正生效。代码中已注明，勿误认为已生效。
- Windows / Linux 无实机，档位映射的正确性未证 —— 记为**未知**，不是通过。

---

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
