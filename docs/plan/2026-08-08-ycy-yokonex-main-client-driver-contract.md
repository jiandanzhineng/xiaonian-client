# YCY/Yokonex Main-Client Driver Contract

日期：2026-08-08。

状态：`implemented` 文档合同。本文不是硬件完成声明；它定义独立主客户端必须暴露给
`xiaonian-client` 的生产 driver seam。当前 `xiaonian-client` 只具备
`mock-tested` 的 YCY/Yokonex 虚拟合同和 `outputScheduler` speed/mode mapper。
真实 BLE、Web Bluetooth、IM/WebSocket、设备发现、配网、固件和物理读回仍归独立主客户端。

来源边界：`https://github.com/MrLing1202/ycy-controller-public` 是用户本人第一方授权来源，
可用于功能等价和需求迁移；本地 token/令牌许可不得写入本仓、日志、测试夹具、截图、
提交或发布产物。该仓库不是 YCY/Yokonex 品牌全量协议或全量功能来源；独立主客户端
driver 仍必须优先读取 YCY/Yokonex 官方协议、官方接口、官方/近官方桥接文档和公开 SDK，
并把第三方实现作为许可隔离后的行为参考。非用户本人作者仓库仍按第三方或未确认来源处理。

## 1. 目标

独立主客户端需要把 YCY/Yokonex 设备族虚拟化为标准 control-panel 设备，让小念 backend
只通过既有 HTTP/SSE seam 访问。YCY/Yokonex 的处理标准必须与 DG-Lab/郊狼一致：官方
协议和接口定义能力事实，第一方旧仓补充用户已实现玩法与 AI 行为，第三方仓库补充兼容、
游戏、语音、直播、自动化和错误场景矩阵：

```text
xiaonian-client outputScheduler
  -> backend/services/controlPanelClient.js
  -> GET /api/devices
  -> GET /api/device-types/:type/config
  -> POST /api/devices/:id/capabilities/:capability/actions/:action
  -> GET /api/devices/:id/monitor-data
  -> GET /api/devices/:id/monitor-stream
  -> POST /api/device-watchdog/heartbeat
  -> POST /api/device-watchdog/stop-all
```

小念不得知道 BLE UUID、IM token、Web Bluetooth permission、Python bytecode、固件、
设备 registry、远程隧道或低层连接状态机。主客户端可以在自己的仓库内实现这些 driver，
但输出给小念的形状必须稳定、可测试、可回滚。

## 2. 设备行

`GET /api/devices` 返回的 YCY/Yokonex 设备行必须至少包含：

```json
{
  "id": "ycy-001",
  "type": "YCY_YOKONEX_FJB",
  "brand": "YCY/Yokonex",
  "model": "YCY-FJB",
  "name": "YCY/Yokonex Device",
  "connected": true,
  "capabilities": [
    "ycy.speed",
    "ycy.mode",
    "ycy.stopAll",
    "ycy.battery",
    "ycy.pattern",
    "ycy.voiceClimax",
    "ycy.audioReactive"
  ],
  "data": {
    "speeds": { "A": 0, "B": 0, "C": 0 },
    "speedPercents": { "A": 0, "B": 0, "C": 0 },
    "modes": { "A": 0, "B": 0, "C": 0 },
    "battery": { "level": null, "icon": "unknown" },
    "pattern": { "running": false, "type": null },
    "voice": {
      "score": 0,
      "triggered": false,
      "dimensions": { "volume": 0, "pitch": 0, "density": 0, "urgency": 0, "sustain": 0 }
    },
    "audioReactive": { "active": false, "intensity": 0 },
    "lastReadbackAt": null
  }
}
```

`id` 必须稳定且不包含密钥、蓝牙地址的完整敏感片段或本地 token。允许主客户端另有内部
device identity，但不得把可复用凭据暴露给小念。

## 3. 设备类型配置

`GET /api/device-types/YCY_YOKONEX_FJB/config` 必须返回与本仓
`backend/services/deviceCapabilityContracts.js` 兼容的能力列表。生产类型可命名为
`YCY_YOKONEX_FJB`，但 capability id、channel、range、readback 和 stop 语义必须与虚拟合同兼容。

必须包含的输出能力：

| Capability | Action | Input | Readback |
| --- | --- | --- | --- |
| `ycy.speed` | `set` | `channel=A/B/C`、`speedRaw=0..40`、可选 `speedPercent=0..100`、`durationMs` | `data.speeds[channel]` 与 `data.speedPercents[channel]` |
| `ycy.speed` | `stop` | 可选 `channel=A/B/C`；无 channel 时全停 | 对应 channel 为 0，或全部 speed 为 0 |
| `ycy.mode` | `set` | `channel=A/B/C`、`mode=0..7`、`durationMs` | `data.modes[channel]` |
| `ycy.mode` | `stop` | 可选 `channel=A/B/C`；无 channel 时全停 | 对应 channel 为 0，或全部 mode 为 0 |
| `ycy.stopAll` | `stop` | `reason` | 所有 `speeds/speedPercents/modes` 为 0 |

必须包含的只读或编排能力：

| Capability | 写入策略 | 说明 |
| --- | --- | --- |
| `ycy.battery` | 主客户端只读上报；小念不得 POST 写入 | 用于 UI、AI 解释和低电量降级 |
| `ycy.pattern` | 小念优先拆成原子 `ycy.speed/ycy.mode`；主客户端可选提供硬件 pattern | 任何 pattern 不得绕过小念 scheduler |
| `ycy.voiceClimax` | 小念侧传感器/安全事件；主客户端只需要响应 stop-all | 临界触发只能降级或停止，不能增强输出 |
| `ycy.audioReactive` | 小念侧玩法事件；主客户端只接收原子输出 | 音频跟随不得直接写 BLE |

## 4. HTTP 行为

小念已实现的生产 adapter 会发送：

```http
POST /api/devices/:id/capabilities/ycy.speed/actions/set
Content-Type: application/json

{ "input": { "channel": "A", "speedRaw": 20, "speedPercent": 50, "durationMs": 1000 } }
```

```http
POST /api/devices/:id/capabilities/ycy.mode/actions/set
Content-Type: application/json

{ "input": { "channel": "B", "mode": 3, "durationMs": 1000 } }
```

```http
POST /api/devices/:id/capabilities/ycy.speed/actions/stop
Content-Type: application/json

{ "input": { "channel": "A" } }
```

主客户端必须在验证失败时 fail closed，并返回结构化错误。建议错误码：

| 错误码 | 场景 |
| --- | --- |
| `DEVICE_NOT_FOUND` | 设备 id 不存在 |
| `DEVICE_NOT_AVAILABLE` | 设备离线、连接丢失或未授权 |
| `DEVICE_CAPABILITY_NOT_SUPPORTED` | 设备不支持该 capability |
| `INVALID_YCY_CHANNEL` | channel 不是 A/B/C |
| `INVALID_YCY_SPEED` | raw speed 或 percent 越界 |
| `AMBIGUOUS_YCY_SPEED` | raw 与 percent 同时存在但映射不一致 |
| `INVALID_YCY_MODE` | mode 不是 0..7 整数 |
| `INVALID_YCY_ACTION` | action 不在白名单 |
| `DEVICE_WRITE_UNCONFIRMED` | 已下发但未获得目标读回确认 |
| `DEVICE_STOP_UNCONFIRMED` | 停止命令未确认 |
| `DEVICE_STOP_ALL_UNCONFIRMED` | 全停未确认 |

成功响应不能只表示 HTTP 2xx。它至少需要携带当前 readback：

```json
{
  "success": true,
  "deviceId": "ycy-001",
  "capability": "ycy.speed",
  "action": "set",
  "data": {
    "speeds": { "A": 20, "B": 0, "C": 0 },
    "speedPercents": { "A": 50, "B": 0, "C": 0 },
    "modes": { "A": 0, "B": 0, "C": 0 },
    "lastReadbackAt": "2026-08-08T00:00:00.000Z"
  }
}
```

如果底层协议不能读回精确目标值，主客户端必须返回 `DEVICE_WRITE_UNCONFIRMED` 或
等价失败，不得把“命令已发送”伪装成成功读回。

## 5. 实时监控

`GET /api/devices/:id/monitor-data` 与 SSE `monitor-stream` 必须持续输出同一 `data`
形状。事件建议：

| Event | 触发 |
| --- | --- |
| `update` | speed、mode、电量、连接状态或读回变化 |
| `warning` | 低电量、读回延迟、自动停止重试 |
| `error` | 连接失败、写入失败、停止失败 |
| `stopped` | 全部输出归零 |

SSE 断开、重连或主客户端重启时，不得恢复旧的非零输出。主客户端恢复后必须先读设备状态；
如果无法读回，设备应显示为不可用或未知，而不是沿用旧缓存。

## 6. Watchdog 与 Stop-All

小念会在非零输出前调用 `POST /api/device-watchdog/heartbeat`，`clientId` 固定为
`xiaonian-client`。主客户端必须实现：

1. lease 过期时自动停止所有受管 YCY/Yokonex 输出。
2. `POST /api/device-watchdog/stop-all` 覆盖所有 YCY/Yokonex speed 和 mode channel。
3. 停止失败时返回失败结构，不能假成功。
4. 停止成功后同一响应或后续 readback 必须显示所有 `speeds/speedPercents/modes` 为 0。
5. 正常关闭、驱动崩溃恢复、设备断连重连和进程重启都必须以全零为恢复目标。

物理输出验收必须在同一轮记录四项：命令、目标值读回、自动停止读回、最终全部为零读回。
缺任一项则证据等级保持 `blocked`。

## 7. 不进入本仓的内容

以下内容可以在独立主客户端或单独 driver 包里实现，但不得进入 `xiaonian-client`：

| 内容 | 原因 |
| --- | --- |
| BLE/Web Bluetooth/IM/WebSocket driver | 这是主客户端设备层职责 |
| `.pyc` runtime 或 Python server | 可审计性、平台兼容性和发布边界不适合本仓 |
| 远程隧道默认启动 | 暴露本地控制台风险高，必须显式 opt-in |
| 设备 token、授权令牌、API key | 不能出现在小念设置、日志、截图、测试或提交里 |
| 固件、配网、OTA、设备 registry | 归主客户端，不归伴生客户端 |

## 8. 接入验收矩阵

| 阶段 | 必须证明 | 证据等级 |
| --- | --- | --- |
| 主客户端 mock driver | HTTP routes、capability config、monitor-data、monitor-stream、watchdog、stop-all | `mock-tested` |
| XiaoNian 联调 | 小念通过 `HttpControlPanelClient` 调度 YCY speed/mode，自动停止归零，SSE 更新一致 | `mock-tested` 或 `fresh-install-tested` |
| 安装回归 | 空目录安装小念与插件，不包含主客户端源码，显式主客户端 URL 不回退 | `fresh-install-tested` |
| 物理设备 | 命令、目标读回、自动停止读回、最终全零读回同轮齐备 | `hardware-tested` |

## 9. 下一步

1. 在独立主客户端仓库实现或对齐 `YCY_YOKONEX_FJB` driver，并用本文示例生成 mock contract tests。
2. 在本仓增加一个 HTTP fixture 测试，模拟生产主客户端暴露 YCY 设备，证明 `HttpControlPanelClient`
   能与当前 scheduler mapper 联调。
3. 将 `ycy-controller-public` 的人格、pattern、录制回放、反馈、声音寸止和音频跟随映射到小念服务层；
   这些功能只生成计划或传感器事件，非零输出仍走 scheduler。
4. 待用户单独授权具体物理设备和输出范围后，再执行最小输出硬件验收。
