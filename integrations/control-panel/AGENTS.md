如需更新版本号，请参考 \`docs/agent/update.md\`。
Electron 调试参考 \`docs/guides/ELECTRON_DEBUG.md\`。

## 长期任务约束

开始任何产品、设备、玩法、界面或发行工作前，必须先阅读：

- \`docs/plan/xiaonian-long-running-roadmap.md\`：累计需求、产品原则、阶段计划和完成定义的唯一事实源。
- \`docs/test/current-verification-matrix.md\`：已经取得的证据、尚未验证的能力和当前最高风险。
- \`docs/commission/委托说明.md\`：SillyTavern 与真实设备控制的原始委托边界。

不能把“接口返回成功”“MQTT/WS 已发送”“模拟器通过”“页面上显示在线”写成真实设备已通过。真实输出至少要有下发命令、设备回报目标值、自动停止回报和最终显式归零四段证据。

每轮改动都要继续遵守路线图中的双模式控制权、急停最高优先级、少即是多、信息职责不重复、密钥不回显、屏幕与麦克风显式授权等不可回退约束。发现新需求时先补路线图或验证矩阵，再实现和验收；不要依赖对话上下文作为唯一记忆。
