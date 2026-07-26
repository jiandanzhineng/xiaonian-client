# ST IoT Bridge Requirements

## Product goal
Make SillyTavern characters control a local IoT gateway with safe defaults, real emergency stop, persistent settings, and narrative-aware game loops.

## User journey
1. Install server plugin and UI extension into SillyTavern.
2. Enable `enableServerPlugins` in SillyTavern.
3. Start the local device gateway and confirm devices are online.
4. Open plugin settings, optionally set a preferred device, set conservative safety caps, keep bridge disabled by default. A live BLE or MQTT gateway path is sufficient if it exposes a unique usable online device.
5. Run doctor and a low-intensity test pulse.
6. Enable the bridge only after verification.
7. Add the System Prompt snippet to a character.
8. Use function tools during chat; `trigger_shock` / `stop_shock` are the primary acceptance aliases, while `/shock-off` and `/stop-all` remain available at all times.

## Non-negotiable safety requirements
- Default disabled: `IOT_ENABLED=false`.
- Current-version safety consent is required on the server before any side effect; dismissing the UI must disable control.
- Server-side caps apply to every side-effect path, including games.
- Timed output has two independent stop deadlines: the plugin deadline and a control-terminal deadline capped at 5000ms.
- A device can have only one active controller lease; stop remains available to every authorized local controller.
- Stop and raw state remain usable while disabled for authorized/local users. Summary-only `/game/context` remains public-safe.
- All settings changes are persisted and visible through `/settings`.
- Strict delivery audit only accepts successful output and actual stop evidence from the previous 10 minutes.
- No real secrets in code or docs.

## API contract
| Method | Path | Purpose |
|---|---|---|
| GET | `/status` | Lightweight health/config summary |
| GET | `/settings` | Current persisted settings |
| POST | `/settings` | Persist runtime settings to `.env` and process env |
| GET | `/doctor` | Installation/gateway/device diagnostic |
| POST | `/shock` | Commission-compatible DIANJI trigger alias |
| POST | `/command` | Direct capped device trigger |
| POST | `/stop` | Emergency stop all devices or a resolved target by `deviceId` / `deviceType` |
| GET | `/devices` | Gateway device list |
| POST | `/game/start` | Start an interaction game; requires enabled bridge |
| POST | `/game/adjust` | Adjust active game; requires enabled bridge |
| POST | `/game/trigger` | Trigger active game event; requires enabled bridge |
| POST | `/game/stop` | Stop game; allowed while disabled; requires control access |
| GET | `/game/state` | Raw active game state |
| GET | `/game/context` | Narrative-safe state summary for LLM tools |

## Gameplay acceptance matrix
| Game | Inputs | Outputs | Acceptance check |
|---|---|---|---|
| edging | QIYA pressure | TD01/PJ01, DIANJI | pressure threshold changes phase; output is capped |
| hold | DZC01/QTZ/QIYA | DIANJI, ZIDONGSUO | failed posture/weight can punish; success can unlock |
| obedience | QIYA/QTZ/DZC01 | DIANJI, TD01/PJ01 | instruction failure can punish; success can reward |
| endurance | time/sensor stability | TD01/PJ01, DIANJI | intensity ramps over time and stays capped |
| roulette | timer/random | TD01/PJ01, DIANJI | random output converts to real gateway command and is capped |
| timer | time | configured feedback | timeout produces consequence |
| tease | random timing | configured feedback | unpredictable bursts but server caps apply |
| program | staged phases | configured feedback | phase progression is visible in state/context |

## Minimum-surprise rules
- A settings Save button must call `/settings`, not a gameplay endpoint.
- A disabled bridge must block all side-effect starts/adjustments/triggers, but must not block stop/state.
- README claims must map to executable routes or tests.
- Doctor output must be actionable: each failed check says what is missing.
- The real SillyTavern `release` layout uses `public/scripts/extensions/third-party`, not the legacy `public/extensions/third-party` path.

## Control access

Side-effect endpoints allow localhost requests. Non-local requests require `X-ST-IOT-Token` matching `IOT_CONTROL_TOKEN`. Keep SillyTavern behind authentication; never expose the plugin routes directly to the public internet.

Sensitive read endpoints (`/settings`, `/doctor`, `/devices`, `/game/state`) and all side-effect endpoints require localhost or `X-ST-IOT-Token`. Public-safe `/status` and summary-only `/game/context` may remain open for UI health and narrative context.

## Code acceptance currently required

- `/stop` without a device id must attempt to stop every controllable online device, not only the default device.
- `npm run doctor` must check `SILLYTAVERN_DIR/config.yaml` for `enableServerPlugins: true` when `SILLYTAVERN_DIR` is provided.
- The settings-page token is kept only in same-tab `sessionStorage`, is never repopulated into an input, and removes legacy `localStorage.st_iot_control_token` after one-session migration so registered function tools can reuse it without long-term browser persistence.
- All 8 built-in games must pass smoke coverage: start, tick, adjust, trigger fallback, stop, and capped output.
- `trigger_game_event` must have a fallback physical effect for common events (`punish`, `violation`, `reward`, `mercy`) even when a game-specific `forceEvent` is absent.
- `adjust_game` must report `applied` and `ignored` fields instead of pretending every field was applied.
