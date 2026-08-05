# Current Verification Matrix

Updated: 2026-08-05. Evidence terms follow `AGENTS.md`.

| Scope | Current evidence | Remaining acceptance evidence |
| --- | --- | --- |
| Control-panel watchdog | `mock-tested`: control-panel commit `b220770`; isolated virtual-device run held TD01 at `power=9`, killed XiaoNian, then read `power=0`, `shock=0`, `voltage=0` after the 30-second lease expired | Physical-device evidence is not authorized |
| Production control-panel adapter | `mock-tested`: seven contract/discovery tests plus isolated explicit-URL integration on `127.0.0.1:5300`; explicit targets never fall back, while unset targets try `5278` then `3000` | Physical-device evidence is not authorized |
| Safety/output scheduler | `mock-tested`: 38 backend tests cover ordering, lockout, stale timers, failed auto-stop escalation, settings reductions and lifecycle races; isolated strength and shock outputs reached target values and auto-stopped | Physical-device evidence is not authorized |
| Normal shutdown | `mock-tested`: one-shot backend run read TD01 `power=8`, called `backend.close()`, received a fulfilled shutdown and closed server, then read all output fields at zero | Packaged-app quit on an installed copy remains blocked |
| DeepSeek chat | `mock-tested`: fixed official endpoint/model, process-only key boundary and no-store assertion pass | Real response remains `blocked`; no runtime key was available or exposed |
| Proactive turns | `implemented`; timer containment, SSE lifecycle and Electron ownership are covered indirectly by backend/Electron tests | Sustained browser runtime remains `blocked` |
| Voice | `mock-tested`: browser-only mode and cloud-mode rejection pass | Browser speech runtime remains `blocked` |
| Waveforms | `mock-tested`: seed library, preview gate, playback handle retention and shared scheduler path are covered | Search/import/draft breadth and browser audio/device interaction remain `blocked` |
| Frontend | `mock-tested`: 13 tests cover relative API use, structured errors, fail-closed watchdog states, long text, bounded waveforms and visible responsive commands; wide light/dark and long-text Edge captures had no horizontal overflow | The requested 320/375/768/1024/1440/1920 dual-theme browser matrix remains `blocked` because the attached Edge ignored viewport changes |
| SillyTavern plugin | `mock-tested`: 11 proxy/HUD tests and five transactional installer tests; runtime has no direct main-client URL or device implementation and installed content comes from one canonical source | Fresh SillyTavern install and browser HUD run remain `blocked` |
| Provisioning | `mock-tested, blocked`: native, Tavern and legacy probe entry points return `PROVISION_NOT_AVAILABLE` by design | Restore only after the main-client interface exists |
| Electron | `mock-tested`: 19 tests cover canonical Vite startup, document identity, environment whitelist, single instance, navigation/permission isolation, installer IPC and bounded quit; the unpacked executable launched the real renderer/backend, kept output offline, showed the emergency stop without overflow, and exited without a remaining process or listener | Installed NSIS copy remains `blocked` |
| Windows package | `mock-tested`: `pack:win` and `dist:win` passed; unpacked ASAR/extraResources and the 92-entry NSIS payload contain no control-panel, BLE, MQTT, firmware, credential match or duplicate plugin; installer SHA-256 is recorded below | Clean-machine install/launch/uninstall remains `blocked` |
| Delivery boundary | `mock-tested`: 14 tests reject legacy paths, device runtimes, source/artifact symlinks, large-file and key-container bypasses, corrupt ASAR and duplicate plugins while accepting known negative controls | Dependency vulnerability response remains `blocked` by registry audit endpoints |

Automated total: 100 tests passed: backend 38, frontend 13, SillyTavern 11,
installer 5, Electron 19 and delivery 14. `npm run build`, `pack:win`,
`dist:win`, `node scripts/verify-delivery.js` and `git diff --check` passed.

Windows artifact:

- `release/XiaoNian-0.1.0-x64.exe`
- Size: 94,235,016 bytes
- SHA-256: `F740202DA027FFCD404F4267F44963D9A37CFD0FF80D9E48AE765C1582666A4A`

`npm audit --omit=dev` could not produce a vulnerability result: both public
registry endpoints timed out and the available local registry did not support
the audit endpoint. This is `blocked`, not a clean audit.

No physical-device output was authorized. The identified `xiaonian-e2e-td01`
and `xiaonian-e2e-dianji` simulators were the only integration targets; final
readback was all zero, all isolated processes were stopped, and temporary test
files were removed.
