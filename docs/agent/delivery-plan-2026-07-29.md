# 交付收口规划（2026-07-29）

分支 `feat/ai-autonomy-on-codex`，基线提交 `221ea1b`。
目标：把用户提出的四项缺口推进到可出交付委托文档的状态。

本文件只记录规划与进度。证据写入
`integrations/control-panel/docs/agent/quality-decay-ledger.md`，
状态写入 `integrations/control-panel/docs/test/current-verification-matrix.md`。

## 阻断项：磁盘空间

`scripts/disk-run-guard.js:9` 要求保留 `12 GiB`，当前根卷可用 `5.6 GiB`。
离线包构建（`npm run offline:build`）、fresh install、红队协调器都会被守卫直接拒绝。

项目自身的 `/tmp` 验证残留只有约 `70 MB`，清理它不解决问题。
实际占用大户是系统级缓存（`~/.cache` 4.3G、Playwright 2.1G、微信 1.8G、
Edge 1.5G、Homebrew 1.1G），属于用户整机环境，不擅自删除，需用户决定。

在空间恢复前，第 5、7 步无法产出真实证据，只能保持 `blocked`。

## 执行顺序与状态

1. **[已完成]** 修导演兜底否定语义反向输出（P0 安全）
   实测确认「我停下，不再加重」旧解析为 78% 并会真实下发。
   已修 + 13 项对抗用例 + 变异对照 7 项转红 + 后端 494 项全绿。
   残余：解析层证据，未在真机跑否定台词。

2. **[待办]** 真机验收导演兜底闭环（用户已选为优先）
   在 BLE `CUNZHI01` 上各跑一轮否定台词与正向台词，
   核对台词 → 解析 → `runTestPulse` → 设备读回 → 自动归零 → 最终全零。
   这条路径不依赖酒馆 `function_calling`，是当前唯一能实证
   「剧情驱动控制设备」的通路。需用户在场同意后执行。

3. **[待办]** 安全项：AI 非法输出其余分支
   损坏工具 JSON、缺失 `value`、显式 `value=0`、超界值；
   长距离否定与双重否定用例。

4. **[待办]** 安全项：在途回合作废与停止/双模式互斥
   模型请求缺 stop epoch；酒馆 `/stop` 只归零不终止 runner。

5. **[阻断]** 离线包实跑构建与断网验收（缺磁盘空间）
   工具链已存在（`offline:build`/`offline:verify`/`test:offline-install`），
   不是从零开发，是要实际跑一次并在断网环境验收。

6. **[待办]** 跨平台架构选择器
   `install-plugin.js` 已在用 `process.arch` 做 Electron 缓存与离线包 key，
   `node-runtime-release.json` 已锁定 4 个平台档位
   （darwin-arm64/darwin-x64/win32-arm64/win32-x64）。
   缺的只是面向用户的「检测当前环境 → 推荐 → 可手动改选」界面层，
   属于暴露已有能力，不是新建能力。

7. **[阻断]** 零基础新手文档（部分依赖第 5 步产出）
   现有 `docs/INSTALL.md` 假设用户已装好 SillyTavern 与 Node.js 20+，
   未解释终端是什么。需补「第一次打开终端」级别的图文步骤，
   以及「酒馆打不开」的分支排查（端口 8001 被占、插件未加载、
   酒馆未重启导致服务端插件未生效）。

8. **[待办]** 出交付委托文档
   必须如实标注上述所有 `blocked` 项，不得把工具链存在写成已验收。

## MQTT 匿名 Broker 身份（长期项）

验证矩阵列为 `release-blocking`：同网主动客户端可监听挑战并伪造应答，
也可绕过应用直接向设备命令主题发布。修复需固件持有独立凭据并签名 nonce，
属于跨固件改动，不在本轮范围，单独排期。
