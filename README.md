# SillyTavern IoT Bridge - 酒馆设备接入插件

让酒馆里的 AI 角色通过 function calling 自主操控本地设备网关上的硬件模块。

## 架构

```
酒馆 AI 角色 → function calling → UI Extension → fetch → Server Plugin
                                                              │
                                                        HTTP POST
                                                              │
                                                              ▼
                                                     CP REST :5278
                                                              │
                                                            MQTT
                                                              │
                                                    物理硬件模块
```

## 前置条件

- Node.js >= 18
- SillyTavern 已安装并运行
- 本地设备网关（CP）已启动，设备已上线（Electron 端口 5278，裸 backend 端口 3000）
- 酒馆 `config.yaml` 中 `enableServerPlugins: true`

## 安装

### 推荐：自动安装

```bash
npm install
SILLYTAVERN_DIR=/path/to/SillyTavern npm run install-plugin
```

### 手动安装 Server Plugin

```bash
cp -r . /path/to/SillyTavern/plugins/st-iot-bridge/
```

### 手动安装 UI Extension

```bash
cp -r ui/ /path/to/SillyTavern/public/extensions/third-party/st-iot-bridge/
```

### 3. 配置

```bash
cp .env.example /path/to/SillyTavern/plugins/st-iot-bridge/.env
# 编辑 .env 填入实际值
```

## 配置项

| 变量 | 默认值 | 说明 |
|------|--------|------|
| `IOT_GATEWAY_URL` | `http://127.0.0.1:5278` | 设备网关地址 |
| `IOT_DEVICE_ID` | (必填) | 要控制的设备 ID |
| `IOT_MAX_VALUE` | `100` | 输出值硬上限 |
| `IOT_MAX_DURATION_MS` | `5000` | 最长持续时间 ms |
| `IOT_MIN_DURATION_MS` | `200` | 最短持续时间 ms |
| `IOT_COOLDOWN_MS` | `3000` | 冷却间隔 ms |
| `IOT_ENABLED` | `false` | 总开关。默认关闭；只有显式设为 `true` 才会触发设备 |

## API 路由

| 方法 | 路径 | 作用 |
|------|------|------|
| POST | `/api/plugins/st-iot-bridge/command` | 主控：触发设备 |
| POST | `/api/plugins/st-iot-bridge/stop` | 急停 |
| GET | `/api/plugins/st-iot-bridge/devices` | 设备列表（代理网关） |
| GET | `/api/plugins/st-iot-bridge/status` | 探活 + 当前配置 |
| POST | `/api/plugins/st-iot-bridge/game/start` | 启动游戏 |
| POST | `/api/plugins/st-iot-bridge/game/stop` | 停止游戏 |
| GET | `/api/plugins/st-iot-bridge/game/state` | 游戏状态 |

## AI Function Tools

| Tool | 参数 | 说明 |
|------|------|------|
| `trigger_device` | deviceType, intensity(0-100), durationMs | 触发硬件 |
| `stop_device` | — | 急停所有设备 |
| `start_game` | type(edging/hold), duration, intensity | 启动交互游戏 |
| `stop_game` | — | 停止游戏 |
| `check_game_state` | — | 查询游戏状态 |
| `/stop-all` | — | 人工急停斜杠命令 |

## 安全设计

1. **硬上限**：maxValue/maxDuration 在 server plugin 强制，LLM 不可绕过
2. **冷却**：cooldownMs 间隔防 LLM 连续触发
3. **总开关**：`IOT_ENABLED` 默认关闭，必须显式 `IOT_ENABLED=true` 才会触发设备
4. **急停**：`/stop-all` 命令 + `stop_device` 工具
5. **Auto-stop**：setTimeout 自动调 stop（REST 无自动停止）
6. **日志**：每次触发记录时间、参数、来源

## 端到端验收 Demo

```
前置：CP 已启动（Electron 或裸 backend），设备已上线；酒馆已装本插件。

1. 配置 .env：
   - IOT_DEVICE_ID=选中已上线设备
   - IOT_MAX_VALUE=50
   - IOT_MAX_DURATION_MS=5000
   - IOT_COOLDOWN_MS=3000
   - IOT_ENABLED=true

2. 在酒馆里和 NPC 对话，剧情发展到 NPC 要触发设备。
   LLM 自动调用 trigger_device(deviceType='pwm-output', intensity=40, durationMs=2000)。

3. 真实设备以 value≈40 运行 2 秒后自动停止。

4. 在酒馆聊天框输入 /stop-all，设备立即停止。

5. 立刻让 LLM 再调一次 trigger_device(intensity=99, durationMs=99999)：
   - value 被 clamp 到 50
   - durationMs 被 clamp 到 5000
   - 若距上次不足 3000ms，返回冷却错误
```

这个 demo 覆盖了：自主触发、自动停止、急停、硬上限钳制、冷却、日志。全过即验收。

## 游戏玩法

### Edging（气压挑战）
设备：QIYA + TD01 + DIANJI
- 平静期：震动缓慢爬升
- 中期：气压越高震动越低（智能反比控制）
- 边缘期：气压达临界值触发电击
- 延迟期：冷却后重新进入循环

### Hold（憋尿挑战）
设备：DZC01 + DIANJI + TD01 + ZIDONGSUO + QIYA + QTZ
- 上锁后开始监测
- 必须保持提肛（气压）+ 踮脚 + 持续重量变化
- 任一不满足 → 电击惩罚
- 重量达标 → 解锁

## 添加新游戏

1. 在 `src/games/` 下创建新文件
2. 导出 `createXxxGame(config)` 函数，返回 `{ sm, update(sensors, dt) }`
3. 在 `src/gameEngine.js` 的 `GAME_TYPES` 注册
4. AI 角色即可通过 `start_game(type='xxx')` 启动
