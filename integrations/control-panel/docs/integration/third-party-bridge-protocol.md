# 第三方桥协议 v1

更新时间：2026-07-25。此协议用于把 DG-Lab、YCY/Yokonex、AstrBot 风格插件或用户二开桥接服务接入 `st-iot-bridge`。桥接服务可以是本机 HTTP、WebSocket 或 mock。默认只允许本机地址；远程桥必须由用户显式开启。

## 设计原则

- 第三方桥不直接接管 UI。小念、酒馆、本地玩法、屏幕/游戏事件都先进入多设备编排器。
- 第三方桥只接收编排器已经钳制后的动作：强度、时长、波形和停止。
- 所有 `set` 动作必须支持 `stop`，并且本项目会登记硬停止，避免外部桥失联后持续输出。
- `probe` 动作只用于探活，必须不触发任何真机输出。
- API Key 或 Token 只本地保存，前端不回显。

## Ack 回执

桥服务必须返回结构化 JSON ack。`ok: true` 或未显式失败的 JSON 对象会被视为成功；`ok: false`、`success: false`、`status: "error"`、`error` 对象或错误字符串都会被视为失败。失败会一路回传到小念、编排器和 UI，不再显示为“已执行”。

成功回执推荐格式：

```json
{
  "ok": true,
  "message": "paired",
  "capabilities": ["waveform", "battery"],
  "state": { "connected": true, "output": 0 },
  "device": { "id": "dg-main", "family": "coyote-v3" }
}
```

失败回执推荐格式：

```json
{
  "ok": false,
  "message": "device offline"
}
```

WebSocket 桥必须返回 JSON ack；纯文本 `ok` 不再算成功，避免“页面成功、真机没动”的假阳性。

## HTTP 桥

HTTP 用于兼容已有非官方库。桥服务提供一个 POST endpoint，例如：

```text
http://127.0.0.1:8920/dglab
```

请求体统一为 JSON。桥服务返回 `{ "ok": true }` 即视为成功；也可以附带 `state`、`device`、`message` 等诊断字段。

## WebSocket 桥

WebSocket 是当前推荐桥接方式。桥服务监听 WebSocket endpoint，例如：

```text
ws://127.0.0.1:8920/yokonex
```

连接建立后，本项目发送一条 JSON 消息。桥服务应回一条 JSON ack；收到 ack 后本项目关闭连接。长连接执行器后续可扩展，但第一版采用短连接，方便排错和低端设备快速释放资源。

## 协议方言

默认方言是 `st-iot-bridge-v1`，也就是本文的统一 payload 和 `{ "ok": true }` ack。它适合用户二开桥、DG-Lab 非官方桥、AstrBot 风格本机桥。

`ycy-api-bridge` 方言用于兼容 YCY/Yokonex API-bridge 的 WebSocket 机制。探活时发送：

```json
{ "type": "getStatus", "requestId": "ycy-api:..." }
```

只有收到 `type="status"` 且 `data.isReady` 不为 `false` 才算探活成功。连接后推送的 `type="connected"` 只表示 WS 已连上，不会被当作真机可控。

真实输出时发送：

```json
{ "type": "sendCommand", "commandId": "game_tick" }
```

只有收到 `type="commandResult"` 且 `success` 不为 `false` 才算执行成功。`commandId` 必须来自编排动作的 `commandId` 或 `waveformId` 映射；没有映射时本项目会拒绝执行，避免把强度值虚构成第三方命令。

## Probe Payload

`probe` 用于保存前探活，外部桥必须保证不输出真机。

```json
{
  "protocol": "st-iot-bridge.third-party.v1",
  "bridgeId": "dg-local",
  "adapterId": "dglab-coyote",
  "brand": "DG-Lab",
  "action": "probe",
  "capability": "healthcheck",
  "source": "control-panel-probe",
  "requestedAt": "2026-07-25T00:00:00.000Z",
  "safety": {
    "orchestrated": true,
    "noDeviceOutput": true,
    "explicitConfirmation": false,
    "finalStopExpected": false
  }
}
```

## Output Payload

`set` 用于真实输出，已经过编排器限强、限时和优先级仲裁。桥服务仍应二次限幅。

```json
{
  "protocol": "st-iot-bridge.third-party.v1",
  "bridgeId": "dg-local",
  "adapterId": "dglab-coyote",
  "brand": "DG-Lab",
  "deviceId": "dg",
  "action": "set",
  "capability": "waveform",
  "intensity": 30,
  "durationMs": 800,
  "waveformId": "wf01",
  "reason": "小念编排输出",
  "source": "ai",
  "requestedAt": "2026-07-25T00:00:00.000Z",
  "safety": {
    "orchestrated": true,
    "explicitConfirmation": true,
    "requiresHardStop": true,
    "finalStopExpected": true
  }
}
```

`stop` 用于停止对应能力，桥服务必须尽快把设备输出归零。

```json
{
  "protocol": "st-iot-bridge.third-party.v1",
  "bridgeId": "dg-local",
  "adapterId": "dglab-coyote",
  "brand": "DG-Lab",
  "deviceId": "dg",
  "action": "stop",
  "capability": "waveform",
  "intensity": 0,
  "durationMs": 0,
  "reason": "第三方桥硬停止",
  "source": "ai",
  "safety": {
    "orchestrated": true,
    "explicitConfirmation": true,
    "requiresHardStop": false,
    "finalStopExpected": true
  }
}
```

## 最小桥实现要求

- HTTP：接受 POST JSON，按 `action` 分发 `probe`、`set`、`stop`。
- WebSocket：收到一条 JSON 后回 ack；如果是 `set`，桥内也必须安排自己的超时停止。
- 错误：返回非 2xx 或 `{ "ok": false, "message": "..." }`，本项目会记录失败并显示给用户。
- 安全：桥服务应拒绝超过自身安全上限的强度和时长，不依赖上游唯一限幅。
