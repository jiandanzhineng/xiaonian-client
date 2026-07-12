# SillyTavern IoT Bridge

Server plugin + UI extension for letting SillyTavern characters control a local IoT gateway with safe defaults, persistent settings, emergency stop, and narrative-aware game tools.

Author: 孤灯独酌

## What it does

- Registers SillyTavern function tools: `trigger_device`, `stop_device`, `start_game`, `stop_game`, `check_game_state`, `get_scene_context`, `adjust_game`, `trigger_game_event`.
- Proxies tool calls to a local gateway (`IOT_GATEWAY_URL`, default `http://127.0.0.1:5278`).
- Enforces server-side safety caps on direct commands and game output.
- Persists settings through `/settings` instead of pretending gameplay config is global config.
- Provides protected `/doctor` for install/gateway/device diagnostics.
- Provides `/test-pulse` for a capped onboarding pulse before real use.

## Install

```bash
npm install
SILLYTAVERN_DIR=/path/to/SillyTavern npm run install-plugin
```

Then in SillyTavern `config.yaml`:

```yaml
enableServerPlugins: true
```

Restart SillyTavern.

## First-run checklist

1. Start the local IoT gateway and confirm devices are online.
2. Open the plugin settings page in SillyTavern.
3. Select the default device.
4. Keep `IOT_ENABLED=false` while testing setup.
5. Run a capped Test Pulse.
6. Run diagnostics:

```bash
npm run doctor
```

7. Set `IOT_ENABLED=true` only when the device, stop button, and limits are verified.
8. Add `SYSTEM_PROMPT.md` content to the target character.

## Settings

Settings are persisted to the plugin `.env` and reflected at runtime:

| Variable | Default | Purpose |
|---|---:|---|
| `IOT_GATEWAY_URL` | `http://127.0.0.1:5278` | Local gateway URL |
| `IOT_DEVICE_ID` | empty | Default output device |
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
| POST | `/api/plugins/st-iot-bridge/test-pulse` | Capped onboarding pulse (`confirm=true`) |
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

## Requirements and acceptance criteria

See `docs/REQUIREMENTS.md` for the real product contract, user journey, safety requirements, and gameplay acceptance matrix.

## Verification

```bash
npm test
npm run doctor
npm audit --audit-level=high
```
