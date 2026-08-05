# Current Verification Matrix

Updated: 2026-08-06. Evidence terms follow `AGENTS.md`.

| Scope | Current evidence | Remaining acceptance evidence |
| --- | --- | --- |
| Control-panel watchdog | `mock-tested`: control-panel commit `b220770`; isolated virtual-device run held TD01 at `power=9`, killed XiaoNian, then read `power=0`, `shock=0`, `voltage=0` after the 30-second lease expired | Physical-device evidence is not authorized |
| Production control-panel adapter | `mock-tested`: 13 contract/discovery/timeout/SSE tests plus isolated explicit-URL integration; explicit targets never fall back, while unset targets try `5278` then `3000` | Physical-device evidence is not authorized |
| Safety/output scheduler | `mock-tested`: backend tests cover heartbeat ordering, lockout, stale timers, failed auto-stop escalation, settings reductions, lifecycle races and signal shutdown; isolated strength and shock outputs reached targets and auto-stopped | Physical-device evidence is not authorized |
| Persona, context and games | `mock-tested`: persisted validated persona prompts, normalized control-panel sensor snapshots, proactive-turn context and eight explicit game flows passed; completion/stop/shutdown clear loops and invoke all-stop | Physical-device evidence is not authorized |
| Normal shutdown | `fresh-install-tested`: virtual-device backend shutdown ended all outputs at zero; the final installed Electron build exited normally with no remaining process or `5280` listener while pinned to an unreachable test control-panel URL | Physical-device evidence is not authorized |
| DeepSeek chat | `mock-tested`: official endpoint/model, process-only key boundary and no-store assertions pass; a live official request returned the requested success text without a device tool call | No physical-device output was requested or authorized |
| Proactive turns | `mock-tested`: each turn captures current device context, degrades to chat when offline, yields to an active game and cleans its interval/SSE lifecycle | Physical-device evidence is not authorized |
| Voice and screen context | `fresh-install-tested`: browser speech and the original voice/screen controls rendered in Edge and the installed Electron build. `mock-tested`: bounded raw-media routes, process-only Groq key boundary, per-recording session isolation, delayed-stop exclusion, single-frame capture, continuous observation and complete track/timer cleanup | A live Groq transcription/vision response and interactive OS capture picker are not claimed because no Groq key was present in final acceptance |
| Waveforms | `mock-tested`: seed/search, bounded deterministic draft, JSON import, preview gate, playback handle retention and shared scheduler path pass; the authoring controls render in the real frontend | Physical-device playback evidence is not authorized |
| Frontend | `fresh-install-tested`: 35 frontend tests plus dual-theme Edge renders at 320/375/768/1024/1440/1920 passed without horizontal overflow, clipping or overlap; the installed desktop UI retains the original pet-window structure, dynamic screen/VIEW state, exact `STOP / SENSE / AUTO / VIEW` commands and `对话 / 语音 / 看屏幕 / 联动` tabs, with `overflowX=0` in compact and roomy states | None for the requested browser matrix |
| SillyTavern plugin | `fresh-install-tested`: 24 proxy/HUD tests and seven transactional installer tests; fixed-upstream, forwarding-header, secret-header, encoded-path and CSRF behavior is exercised with real HTTP requests; an empty SillyTavern `1.18.0` install retained the original five-tab HUD and returned 200 for plugin status/devices/logs/game-context with no plugin error in the stable window; its CSS is byte-identical to the original source with SHA-256 `EE4F99F2FC721A78989D2F097D4168EF0D8E235D780074636A53746D53667FDC` | None for the requested plugin runtime |
| Provisioning | `mock-tested, blocked`: native, Tavern and legacy probe entry points return `PROVISION_NOT_AVAILABLE` by design | Restore only after the main-client interface exists |
| Electron | `fresh-install-tested`: 19 lifecycle/security/IPC tests; following the main-client Electron debug guide, the current-hash NSIS copy was installed into an empty path and inspected through CDP `9222`, rendered the original compact/roomy widths at `364/390px`, had no overflow, clipping, overlap or unexpected page/console/network error, exited normally and uninstalled cleanly | No code-signing trust claim is made |
| Joint Electron/ST runtime | `mock-tested`: Fresh SillyTavern `1.18.0`, the rebuilt unpacked Electron through CDP `9222`, and an isolated virtual main client passed all nine stages. Both consumers saw the same devices; Electron strength reached `12` then auto-stopped; Tavern output reached `shock=1, voltage=5` then auto-stopped; forced Electron exit caused the five-second test lease to expire and stop all devices; restart restored both paths; final explicit stop and graceful exit left every output at zero | Physical-device evidence is not authorized |
| Windows package | `fresh-install-tested`: the full gate rebuilt unpacked and NSIS artifacts, scanned ASAR/extraResources, then installed, launched, exited and uninstalled the final NSIS copy from empty isolated paths | Hosted release remains blocked on the new remote |
| Delivery boundary | `mock-tested`: 15 adversarial tests reject legacy/device paths, source/artifact symlinks, large/key containers, corrupt ASAR and duplicate plugins; the official production lockfile audit returned zero vulnerabilities | None for the local artifact boundary |

Automated total: 202 tests passed: backend 102, frontend 35, SillyTavern 24,
installer 7, Electron 19 and delivery 15. `npm run verify:delivery:full`, the
official production lockfile dependency audit and `git diff --check` passed.

Windows artifact:

- `release/XiaoNian-0.1.0-x64.exe`
- Size: 96,082,826 bytes
- SHA-256: `CFCC0FB91E4F7538ED3EE0E0365074A1DC463339429ACFAC17130FF2208DACB0`

`npm audit --package-lock-only --registry=https://registry.npmjs.org --omit=dev --audit-level=low`
returned `found 0 vulnerabilities` through the process-only
`127.0.0.1:7990` proxy. The initial direct request timed out over IPv6, and the
non-lockfile audit through the proxy returned npm's `Invalid package tree` 400;
neither failure is presented as a vulnerability result.

No physical-device output was authorized. All output used explicitly created
virtual devices, including `combined-e2e-strength` and `combined-e2e-shock`;
final readback was all zero. All isolated XiaoNian/SillyTavern processes, the
fresh SillyTavern tree, the current NSIS install directory and its isolated
APPDATA were removed. Existing listeners on `8001`, `5278` and `3000` were left
running. Successful joint and installed-Electron evidence remains under
`.test-artifacts/`.
