# Current Verification Matrix

Updated: 2026-08-08. Evidence terms follow `AGENTS.md`.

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
| Frontend | `mock-tested`: 51 frontend tests plus real Electron CDP renders at 320/375/768/1024/1440/1920 passed without horizontal overflow; the desktop UI retains the original pet-window structure, dynamic screen/VIEW state, exact `STOP / SENSE / AUTO / VIEW` commands and `对话 / 语音 / 看屏幕 / 联动` tabs, with the pet panel remaining exactly `364px` wide | Re-run the fresh-install gate when publishing a new Windows artifact |
| Legacy desktop surfaces | `mock-tested`: source inventory, focused contracts and real Electron CDP interaction cover the first-run welcome/safety gate, six-region setup cockpit, four-step provisioning handoff, Device Spirit conversation, control HUD, third-party bridge handoff and all three pressure plays. The welcome page was visually compared against the live source UI on `5278` at desktop and `320px`; both themes and the full width matrix have no horizontal overflow or console/page errors | Physical-device output is not authorized; provisioning actions remain blocked on the main-client contract |
| SillyTavern plugin | `fresh-install-tested`: 24 proxy/HUD tests and seven transactional installer tests; fixed-upstream, forwarding-header, secret-header, encoded-path and CSRF behavior is exercised with real HTTP requests; an empty SillyTavern `1.18.0` install retained the original five-tab HUD and returned 200 for plugin status/devices/logs/game-context with no plugin error in the stable window; its CSS content matches the original-source CRLF-normalized SHA-256 `EE4F99F2FC721A78989D2F097D4168EF0D8E235D780074636A53746D53667FDC` | None for the requested plugin runtime |
| Provisioning | `mock-tested, blocked`: native, Tavern and legacy probe entry points return `PROVISION_NOT_AVAILABLE` by design | Restore only after the main-client interface exists |
| Electron | `mock-tested`: 23 lifecycle/security/IPC tests plus the documented development CDP `9224` flow verify the `1180x800` desktop window, `900x640` minimum, isolated preload, fixed local Tavern launcher and restored renderer. Earlier NSIS evidence applies to the pre-restoration artifact, not this worktree | Rebuild and fresh-install the Windows artifact before release; no code-signing trust claim is made |
| Joint Electron/ST runtime | `mock-tested`: Fresh SillyTavern `1.18.0`, the rebuilt unpacked Electron through CDP `9222`, and an isolated virtual main client passed all nine stages. Both consumers saw the same devices; Electron strength reached `12` then auto-stopped; Tavern output reached `shock=1, voltage=5` then auto-stopped; forced Electron exit caused the five-second test lease to expire and stop all devices; restart restored both paths; final explicit stop and graceful exit left every output at zero | Physical-device evidence is not authorized |
| Windows package | `fresh-install-tested` for the pre-restoration artifact: the earlier full gate rebuilt unpacked and NSIS artifacts, scanned ASAR/extraResources, then installed, launched, exited and uninstalled from empty isolated paths. This worktree's restored desktop UI has not been repackaged | Rebuild and fresh-install the Windows artifact before release; hosted release also remains blocked on the new remote |
| Delivery boundary | `mock-tested`: 15 adversarial tests reject legacy/device paths, source/artifact symlinks, large/key containers, corrupt ASAR and duplicate plugins; the official production lockfile audit returned zero vulnerabilities | None for the local artifact boundary |
| GDDZ long-term action plan | `implemented`: `docs/plan/2026-08-08-gddz-long-term-action-plan.md` defines branch scope, milestones M0-M13, safety boundaries, latency policy, UI/UX gates and evidence targets | Feature execution remains untested; each milestone must add its own mock/fresh/hardware evidence before acceptance |
| GDDZ public prior-art inventory | `implemented`: `docs/research/2026-08-08-gddz-public-device-ecosystem-snapshot.md` records the first public GitHub search snapshot for YCY/Yokonex, DG-Lab, game adapters, local speech, quantization and federated learning. User-supplied `https://github.com/MrLing1202/ycy-controller-public` is confirmed publicly reachable at `main@d9aadfafcd7cd6aab17be8c25f0d80aa113ae16f`, and the user stated they are the author, authorize GDDZ integration and have local token/license authorization that must not be persisted | Feature-equivalence, token-secret boundary proof, secret/dependency/binary audit, architecture split and virtual-device proof remain unclaimed. Non-user-authored repositories remain third-party or unconfirmed until individually reviewed |
| GDDZ ycy-controller-public feature matrix | `implemented`: `docs/research/2026-08-08-ycy-controller-public-feature-equivalence.md` maps the first-party authorized source at `main@d9aadfafcd7cd6aab17be8c25f0d80aa113ae16f` into GDDZ feature clusters, command events, config names, contract inputs, secret-scan observations, migration boundaries and the first scheduler-backed virtual-contract slice | Fresh install and physical-device readback remain unclaimed |
| GDDZ device virtualization | `mock-tested`: `backend/services/deviceCapabilityContracts.js`, `backend/services/inMemoryControlPanelClient.js`, `backend/services/outputScheduler.js`, `backend/services/settingsService.js` and `backend/tests/deviceCapabilityContracts.test.js` define a first-party YCY/Yokonex virtual capability contract with all-zero initial state, raw/percent speed validation, mode validation, stop-all readback, voice-climax stop, pattern/audio validation, default-disabled YCY output, explicit `ycyEnabled`, watchdog-gated scheduler writes for `ycy.speed/ycy.mode`, channel-keyed cooldown and auto-stop readback; focused command `node --test backend/tests/deviceCapabilityContracts.test.js` passed 10 tests and `npm run test:backend` passed 113 tests | DG-Lab contract, production main-client YCY driver, fresh install and physical-device readback remain unclaimed; hardware requires explicit authorization |
| GDDZ latency baseline | `blocked`: current code has no end-to-end P50/P95/P99 tracing for UI input, intent classification, model first token, tool generation, device dispatch, readback or auto-stop | Add diagnostics instrumentation and target-hardware benchmark reports before accepting latency claims |
| GDDZ award-level UI/UX | `blocked`: current UI restoration intentionally preserved the legacy surfaces; no new GDDZ information architecture or visual redesign has been accepted | Each UI round must invoke `ui-ux-pro-max`, record selected/rejected rules, and pass Electron/browser viewport, theme, zoom, long-text and state matrices |

Automated total: current GDDZ backend slice passed 113 backend tests. Previous
full-suite baseline passed 223 tests: backend 103, frontend 51, SillyTavern 24,
installer 7, Electron 23 and delivery 15. `npm test`, the production frontend
build, the earlier `npm run verify:delivery:full`, the
official production lockfile dependency audit and `git diff --check` passed.

Earlier pre-restoration Windows artifact (not a package of this worktree):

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
