# Current Verification Matrix

Updated: 2026-08-05. Evidence terms follow `AGENTS.md`.

| Scope | Current evidence | Acceptance evidence |
| --- | --- | --- |
| Control-panel watchdog | `mock-tested` in control-panel commit `b220770` | Heartbeat, expiry, active stop, retries and Electron shutdown tests |
| Production control-panel adapter | `mock-tested`: wrong-site discovery, valid fallback and cache invalidation pass against isolated HTTP fixtures | Isolated live control-panel discovery and virtual-device calls remain blocked |
| In-memory adapter | `mock-tested`: shared interface and observable device/capability/reporting/stop contract pass | Live adapter parity remains blocked |
| Safety/output scheduler | `mock-tested`: 19 backend tests cover heartbeat ordering, two-failure lockout, malformed input, stale timer, independent short stop, forged Tavern source rejection and unknown-action failure; removing the heartbeat guard turns the focused test red | Isolated live virtual-device output remains blocked |
| DeepSeek chat | `mock-tested`: fixed official endpoint/model, process-only key and no-store assertion pass | Real response with process-only key and secret scan remain blocked |
| Proactive turns | `blocked` | Timer/SSE tests and Electron runtime interaction |
| Voice | `mock-tested`: browser-only mode and cloud-mode rejection pass | Browser TTS runtime check remains blocked |
| Waveforms | `mock-tested`: seed library, preview gate and shared scheduler entry pass | Search/import/draft breadth and UI interaction remain blocked |
| SillyTavern plugin | `mock-tested`: 11 thin-proxy/HUD tests cover fixed AI provenance, timeout bypass, aborted responses, SSE cleanup, strict exit stop, direct-port scans, escaping and no silent target switching; five installer tests cover canonical-copy identity, idempotency, invalid targets, junction rejection and cleanup-failure preservation | A real fresh SillyTavern dependency install and browser HUD run remain blocked |
| Provisioning | `mock-tested, blocked by design`: native, Tavern and legacy probe entry points return `PROVISION_NOT_AVAILABLE` | Restore only after the main-client interface exists |
| Electron | `blocked` | Launch, single instance, nonblank screenshots, resize checks and graceful stop-all |
| Windows package | `blocked` | Unpacked and NSIS artifacts inspected for forbidden control-panel/device files and secrets |

No physical-device output is authorized by this matrix. Integration output must
target an explicitly created virtual device. HTTP success is not physical
readback evidence.

The 19 backend tests in this round borrowed an already installed local Express
4 dependency through `NODE_PATH` because both configured and official npm
registries timed out. This is `mock-tested`, not `fresh-install-tested`; an
independent `npm ci` remains required after a new lockfile can be generated.
