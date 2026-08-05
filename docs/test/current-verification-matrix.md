# Current Verification Matrix

Updated: 2026-08-05. Evidence terms follow `AGENTS.md`.

| Scope | Current evidence | Acceptance evidence |
| --- | --- | --- |
| Control-panel watchdog | `mock-tested` in control-panel commit `b220770` | Heartbeat, expiry, active stop, retries and Electron shutdown tests |
| Production control-panel adapter | `blocked` | Contract tests plus isolated live control-panel discovery and virtual-device calls |
| In-memory adapter | `blocked` | Same observable contract suite as production adapter |
| Safety/output scheduler | `blocked` | Clamp, cooldown, stale timer, heartbeat failure and stop-all tests |
| DeepSeek chat | `blocked` | Real response with process-only key and secret scan proving no persistence |
| Proactive turns | `blocked` | Timer/SSE tests and Electron runtime interaction |
| Voice | `blocked` | Config masking and request validation tests; browser TTS runtime check |
| Waveforms | `blocked` | Library/search/import/draft/preview tests and UI interaction |
| SillyTavern plugin | `blocked` | Thin-proxy tests proving no direct 5278/3000 access and install-copy identity |
| Provisioning | `blocked by design` | Every legacy entry fails closed as `PROVISION_NOT_AVAILABLE` |
| Electron | `blocked` | Launch, single instance, nonblank screenshots, resize checks and graceful stop-all |
| Windows package | `blocked` | Unpacked and NSIS artifacts inspected for forbidden control-panel/device files and secrets |

No physical-device output is authorized by this matrix. Integration output must
target an explicitly created virtual device. HTTP success is not physical
readback evidence.
