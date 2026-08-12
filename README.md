# 小念客户端

小念客户端是面向桌面端的 AI 互动与创作工作台。

它将小念对话、角色、记忆、剧情、波形编排、预演与多设备协同整合到同一个客户端中，
目标是让普通用户能直觉上手，也让进阶用户保留完整的编排能力。

## 本地运行

要求 Node.js `>=20.19.0`。

```bash
npm ci
npm run dev
```

开发模式默认使用：

- 小念 backend：`http://127.0.0.1:5280`
- Vite frontend：`http://127.0.0.1:5174`

构建后启动桌面客户端：

```bash
npm run build
npm start
```

模型密钥只应放在启动进程的本地环境变量中，不应写入源码、配置文件或提交记录。

```bash
export DEEPSEEK_API_KEY="<runtime-only>"
export GROQ_API_KEY="<runtime-only>"
```

## 常用验证

```bash
npm test
npm run build
npm run verify:waveform-workspace:browser
npm run verify:delivery:full
```

构建通过不等于产品验收；发布前仍需要对应平台、交互和设备能力的独立验证。

## 许可

本项目使用 GNU Affero General Public License v3.0，见 `LICENSE`。
