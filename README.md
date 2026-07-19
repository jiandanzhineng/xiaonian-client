# SillyTavern IoT Bridge

Server plugin + UI extension for letting SillyTavern characters control a local IoT gateway with safe defaults, persistent settings, emergency stop, and narrative-aware game tools. The primary commission-compatible path is now the shock control trio: `trigger_shock`, `stop_shock`, and `/shock-off`.

Author: 孤灯独酌

## What it does

- Registers SillyTavern function tools: `trigger_shock`, `stop_shock`, `trigger_device`, `stop_device`, `start_game`, `stop_game`, `check_game_state`, `get_scene_context`, `adjust_game`, `trigger_game_event`.
- Proxies tool calls to a local gateway (`IOT_GATEWAY_URL`, default `http://127.0.0.1:5278`).
- Enforces server-side safety caps on direct commands and game output.
- Persists settings through `/settings` instead of pretending gameplay config is global config.
- Provides protected `/doctor` for install/gateway/device diagnostics.
- Provides `/test-pulse` for a capped onboarding pulse before real use.
- Provides protected `/logs` audit output and a live settings panel with gateway health, current target, device detail, and recent actions.
- Adds a live in-chat device dock on the main SillyTavern page so the real device, recent actions, and emergency stop stay visible directly inside SillyTavern.
- Keeps any standalone debug page as an internal fallback only, not a required user-facing workflow.

## Included control terminal source

The complete control terminal source used for this integration is included in `integrations/control-panel/`. It contains the device backend, frontend, desktop entry point, BLE provisioning flow, MQTT services, shared controller arbitration, tests, and supporting documentation. Runtime credentials, local device data, logs, and build outputs are intentionally excluded.

See `docs/RELEASE_NOTES.md` for the 1.1.0 feature summary and verification record.

## Install

```bash
npm install
SILLYTAVERN_DIR=/path/to/SillyTavern-release npm run install-plugin
```

`install.sh` will create `config.yaml` from `default/config.yaml` if needed and enable `enableServerPlugins: true` automatically. Then restart SillyTavern.

## First-run checklist

1. Start the local IoT gateway and confirm devices are online.
2. Open the plugin settings page in SillyTavern once, then return to the main chat page where the in-chat dock handles day-to-day use.
3. Optionally select a default device. If the gateway exposes exactly one usable online device, or a unique match by type, the bridge can resolve it without a preconfigured ID.
4. Keep `IOT_ENABLED=false` while testing setup.
5. Run a capped Test Pulse.
6. Run diagnostics:

```bash
npm run doctor
```

7. Set `IOT_ENABLED=true` only when the device, stop button, and limits are verified.
8. Add `SYSTEM_PROMPT.md` content to the target character.

## Commission-compatible shock path

The narrow acceptance path from `委托说明.md` is supported directly:

- `trigger_shock(intensity, durationMs, deviceId?)` posts to `/shock`, resolves an online shock-capable target such as `DIANJI` or `CUNZHI01`, clamps intensity and duration, and auto-stops.
- `stop_shock()` stops the configured or uniquely resolved shock-capable device.
- `/shock-off` is a manual emergency stop slash command for the shock device.
- `/stop-all` remains available as a broader emergency stop for every controllable online device.

## Settings

Settings are persisted to the plugin `.env` and reflected at runtime:

| Variable | Default | Purpose |
|---|---:|---|
| `IOT_GATEWAY_URL` | `http://127.0.0.1:5278` | Local gateway URL |
| `IOT_DEVICE_ID` | empty | Optional preferred output device; leave empty when BLE/MQTT discovery will expose a unique usable device at runtime |
| `IOT_MAX_VALUE` | `100` | Hard output cap |
| `IOT_MAX_DURATION_MS` | `5000` | Hard duration cap |
| `IOT_MIN_DURATION_MS` | `200` | Minimum direct command duration |
| `IOT_COOLDOWN_MS` | `3000` | Direct command cooldown |
| `IOT_ENABLED` | `false` | Global side-effect gate |
| `IOT_CONTROL_TOKEN` | empty | Optional remote-control token for non-localhost access; localhost is allowed |

## API contract

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/plugins/st-iot-bridge/status` | Lightweight status |
| GET | `/api/plugins/st-iot-bridge/settings` | Current settings |
| POST | `/api/plugins/st-iot-bridge/settings` | Persist settings |
| GET | `/api/plugins/st-iot-bridge/doctor` | Install/device diagnostics |
| GET | `/api/plugins/st-iot-bridge/logs` | Recent audit log entries |
| POST | `/api/plugins/st-iot-bridge/test-pulse` | Capped onboarding pulse (`confirm=true`) |
| POST | `/api/plugins/st-iot-bridge/shock` | Commission-compatible shock trigger |
| POST | `/api/plugins/st-iot-bridge/command` | Direct device trigger |
| POST | `/api/plugins/st-iot-bridge/stop` | Emergency stop |
| GET | `/api/plugins/st-iot-bridge/devices` | Gateway device list |
| POST | `/api/plugins/st-iot-bridge/game/start` | Start game; requires enabled bridge |
| POST | `/api/plugins/st-iot-bridge/game/adjust` | Adjust active game; requires enabled bridge |
| POST | `/api/plugins/st-iot-bridge/game/trigger` | Trigger active game event; requires enabled bridge |
| POST | `/api/plugins/st-iot-bridge/game/stop` | Stop game; allowed while disabled; requires control access |
| GET | `/api/plugins/st-iot-bridge/game/state` | Raw game state |
| GET | `/api/plugins/st-iot-bridge/game/context` | Narrative-safe state summary |

## Safety model

- Disabled by default.
- `status` and narrative `game/context` stay readable when disabled. Sensitive read/control endpoints require localhost or `X-ST-IOT-Token`.
- Side-effect paths (`command`, `game/start`, `game/adjust`, `game/trigger`) are gated.
- Direct commands and game output are capped by server-side values.
- Test pulse is extra conservative: capped to max 10 and max 500ms.

## Gameplay

Built-in games:

- `edging`: pressure-aware control loop.
- `hold`: posture/weight endurance challenge.
- `obedience`: instruction/strike loop.
- `endurance`: gradual intensity climb.
- `roulette`: random capped output.
- `timer`: deadline/consequence loop.
- `tease`: unpredictable bursts.
- `program`: staged training sequence.

The innovative path is not just random output. Use `get_scene_context` before escalating: the character can read a narrative summary of phase, sensors, safety limits, and suggested dialogue direction.

## End-to-end demo

This is the acceptance path to keep in `integrations/sillytavern/README.md` and verify in a live setup:

1. Start CP or the local gateway on `127.0.0.1:5278`, and make sure the shock device is online through BLE or MQTT.
2. Install the plugin into the real SillyTavern `release` tree and open the ST IoT Bridge settings.
3. Choose the shock device ID or leave it blank if only one online shock-capable device can be auto-resolved.
4. Set `Max Output / Voltage Cap` to `50`, `Max Duration` to `5000`, `Cooldown` to `3000`, then enable the bridge.
5. Let the NPC call `trigger_shock(intensity=40, durationMs=2000)`.
6. Verify the real device activates for about 2 seconds and then auto-stops.
7. Enter `/shock-off` in the SillyTavern chat box and verify the device stops immediately.
8. Trigger `trigger_shock(intensity=99, durationMs=99999)` again and verify clamp, cooldown, and audit logging.

## Requirements and acceptance criteria

See `docs/REQUIREMENTS.md` for the real product contract, user journey, safety requirements, and gameplay acceptance matrix.

## Verification

```bash
npm test
npm run doctor
npm audit --audit-level=high
```
