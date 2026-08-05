# Quality Decay Ledger

## 2026-08-05 Independent Repository Extraction

Base commit and rollback point: `05584ed`, with annotated migration tag
`xiaonian-client-migration-base-20260805`.

### Baseline Evidence

- Source worktree was clean when cloned.
- Local source history was ahead 3 and behind 16 relative to the old remote;
  no remote history was rewritten.
- The source contains duplicate root and `integrations/sillytavern` plugin
  trees plus an embedded `integrations/control-panel` copy.
- Existing DeepSeek selection clears `baseUrl` and falls through to the OpenAI
  endpoint, so the current chat path cannot validate an official DeepSeek key.

### Adversarial Tests To Add

- Reject a generic HTTP 200 site during control-panel discovery.
- Clear discovery cache on timeout, identity mismatch and connection refusal.
- Reject output before heartbeat and after two refresh failures.
- Prove an old output timer cannot stop a newer output on the same channel.
- Clamp malformed, negative, non-finite and over-limit model tool arguments.
- Prove the plugin source and installed copy match and contain no direct
  control-panel URL.
- Prove Electron waits for bounded stop-all and packaged files contain neither
  the embedded control panel nor credentials.
- Run secret scans with a negative-control fixture that is outside the final
  repository history.

### Quality Dimensions Before Change

| Dimension | State | Evidence |
| --- | --- | --- |
| Functionality | unknown | Existing source works only with its embedded control panel |
| Safety | unknown | Short stops exist, but the new main-client watchdog is not consumed |
| Evidence integrity | improved | Rollback tag and explicit blocked matrix created |
| Installation | unknown | Existing installer bundles the control panel and must be replaced |
| Compatibility | unknown | Old plugin paths are broad and duplicated |
| UX | unknown | Existing XiaoNian UI is a 2600-line mixed-responsibility file |
| Performance | unknown | Independent backend/Electron has not run |
| Maintainability | degraded | Device and product responsibilities are mixed across duplicate trees |
| Observability | unknown | No independent runtime health contract exists |
| Security | unknown | Test key handling and new local process exposure are not yet verified |

### Rollback

Delete the unaccepted new working copy only after its exact path is verified;
the source repository and annotated migration tag remain intact. Do not alter
the old remote while this ledger entry is unfinished.

## 2026-08-05 P1-P7 Implementation Round

Base commit and rollback point: `146b56e` (`docs: establish xiaonian delivery
baseline`). The worktree was clean before this round.

### Latest Commit Risk Review

- The latest commit changes only repository memory. It does not prove that the
  planned backend, adapters, plugin proxy or Electron lifecycle exist.
- The acceptance matrix is intentionally blocked; a green legacy plugin suite
  would still be misleading because it exercises the embedded control panel.
- Old `st-iot-bridge` backend and Vite processes are running on this machine.
  Integration must use explicit isolated ports and may not treat their cached
  state as evidence for this branch.
- The proposed control-panel seam has two real adapters (HTTP and in-memory).
  Tests will cross the shared interface instead of reaching through either
  implementation.

### Adversarial Checks For This Round

- Contract parity, wrong-site discovery, timeout/cache invalidation and
  structured upstream failures.
- Heartbeat-before-output, two-failure lockout, stale timer isolation, bounded
  shutdown and provisioning fail-closed behavior.
- Plugin direct-port scan, unique-source install identity and backend-offline
  failure behavior.
- Electron isolation, single-instance behavior, nonblank responsive renders,
  package-content exclusions and process-only secret handling.
- Isolated virtual-device output, automatic stop, watchdog expiry and normal
  exit stop-all, followed by an explicit final zero-state read.

### Rollback

Return to commit `146b56e` or the migration tag. Do not alter or remove the
source repository until a new hosted remote and rollback release exist.

### P1-P2 Backend Checkpoint Evidence

- Four backend suites, 18 tests passed with HTTP fixtures and the in-memory
  adapter. Evidence level is `mock-tested` because Express was resolved from an
  existing local installation after both npm registries timed out.
- Removing `await this.watchdog.ensureLease()` made the focused ordering test
  fail, then restoring it made the test pass.
- Settings reject provider-key fields, and the DeepSeek test confirms the
  process key is absent from every local-store value.

| Dimension | State | Evidence |
| --- | --- | --- |
| Functionality | improved | Independent backend interfaces and product routes now exist |
| Safety | improved | Heartbeat, failure lockout, clamp, cooldown and generation-safe stop tests |
| Evidence integrity | improved | Negative control and explicit non-fresh-install label |
| Installation | unknown | Registry timeout; no valid new lockfile yet |
| Compatibility | improved | Tavern route shapes share the backend implementation |
| UX | unchanged | Independent frontend has not been implemented |
| Performance | unknown | No packaged runtime or sustained SSE test yet |
| Maintainability | improved | Device transport knowledge is localized in one HTTP adapter |
| Observability | improved | Structured health, watchdog status and audit routes |
| Security | improved | Provider secrets are process-only and rejected by settings storage |

### P3 SillyTavern Proxy Checkpoint Evidence

- The server plugin accepts only loopback HTTP XiaoNian backend URLs and has no
  direct `5278`/`3000`, device-spirit, controller-hub, reporting-lease or
  provisioning runtime path.
- Eleven proxy/HUD tests passed, including continuous SSE forwarding, timeout
  bypass rejection, upstream abort/close cleanup, strict exit-stop responses,
  fixed AI provenance, unsafe device-metadata escaping and rejection instead
  of silently switching away from an explicit target. Five transactional
  installer tests passed and verified canonical-source hashes, idempotency,
  junction rejection, cleanup-failure preservation and port `8001`.
- Evidence remains `mock-tested`: dependencies came from an existing local
  installation, and a fresh SillyTavern run is still blocked by registry
  availability.

| Dimension | State | Evidence |
| --- | --- | --- |
| Functionality | improved | Existing Tavern routes, tools, HUD status and stops now proxy to the shared backend |
| Safety | improved | Plugin exit requests stop-all; all nonzero output is handled by the backend scheduler |
| Evidence integrity | improved | Direct-port scan plus SSE close and canonical-copy assertions |
| Installation | improved | Transactional, idempotent copy tests preserve the configured Tavern port |
| Compatibility | improved | Existing `/api/plugins/st-iot-bridge/*` surface remains stable |
| UX | improved | HUD retains device status, settings and emergency controls without provisioning UI |
| Performance | unknown | No sustained Tavern/browser stream run yet |
| Maintainability | improved | One plugin source and one small proxy replace duplicated device logic |
| Observability | unchanged | Backend status and audit are proxied; no new plugin-local state |
| Security | improved | Backend targets are loopback-only; proxy paths, AI provenance, response aborts and installer links fail closed |

## 2026-08-05 Backend Lifecycle Hardening

Base commit and rollback point: `71df904` (`feat: replace SillyTavern bridge
with thin proxy`). The worktree was clean before this round.

### Latest Commit Risk Review

- Backend, proxy and installer suites are `mock-tested`, but Electron has not
  yet exercised the backend lifecycle.
- `backend.close()` bounds runtime shutdown but not HTTP server close, so an
  active SSE response can keep Electron alive indefinitely.
- A heartbeat already in flight can currently reactivate the watchdog after
  stop or shutdown; recover can also re-enable output during shutdown.
- A listen failure creates a runtime but does not close it, and close results
  do not tell Electron whether stop-all or server shutdown timed out.
- A nonzero device request racing shutdown must settle before the final
  stop-all; otherwise an output could land after the safety stop.

### Adversarial Checks For This Round

- Deferred heartbeat completion after stop/shutdown cannot restart refresh or
  change the terminal state.
- Recover after or during shutdown fails closed and cannot restore output.
- Listen failure invokes runtime shutdown exactly once.
- Active SSE cannot exceed the close deadline; the result identifies forced
  connection cleanup instead of silently returning `undefined`.
- A deferred nonzero write completes before channel stop and final stop-all,
  with no write accepted after shutdown begins.

### Rollback

Return to `71df904`. No Electron implementation should depend on the hardened
lifecycle until these tests pass.

### Lifecycle Checkpoint Evidence

- Five backend suites and 32 tests are `mock-tested`; twelve of those tests use
  deferred operations, occupied ports and a live SSE connection to exercise
  lifecycle boundaries.
- Backend close is idempotent, bounds both runtime and HTTP shutdown, forcibly
  closes lingering connections after the deadline and returns structured
  shutdown/server outcomes to Electron.
- Stop and shutdown invalidate older heartbeat generations. Emergency stop and
  shutdown fence both pre-write and in-flight output, compensate a write that
  completes late, then issue final stop-all.
- In isolated copies, removing the heartbeat generation guard made three
  lifecycle tests fail, and removing output generation checks made two fail.
  Both mutation copies were removed after their runs.
- Periodic heartbeat, proactive-turn, automatic-stop and waveform timer
  failures are now explicitly contained; automatic-stop failure is audited.

| Dimension | State | Evidence |
| --- | --- | --- |
| Functionality | improved | Electron receives one idempotent close result and listen failure cleans its runtime |
| Safety | improved | Old heartbeats and racing output cannot reactivate or land after final stop without compensation |
| Evidence integrity | improved | Deferred-race tests, live SSE deadline and mutation negative control |
| Installation | unchanged | No dependency or package behavior changed |
| Compatibility | improved | Existing backend start interface remains; close now returns additional structured data |
| UX | unchanged | No visible frontend exists yet |
| Performance | unchanged | New tracking is bounded to active writes/connections and only waits during stop |
| Maintainability | improved | Watchdog and output lifecycle states are explicit and idempotent |
| Observability | improved | Timeout, forced close and stop-all failures are returned instead of swallowed |
| Security | improved | Shutdown/recover and emergency-stop races fail closed |

## 2026-08-05 Frontend And Electron Delivery Round

Base commit and rollback point: `1b060f6` (`fix: harden backend shutdown
lifecycle`). The worktree was clean before this round.

### Latest Commit Risk Review

- The backend lifecycle is `mock-tested`, but no renderer or Electron process
  consumes its start/close contract yet. A build-only check could therefore
  miss a blank window, an unbounded quit or a shutdown result that is ignored.
- The frontend must keep device output unavailable while the control panel or
  watchdog is offline. Cached device rows and optimistic controls may otherwise
  present stale state as controllable.
- Browser speech, proactive SSE and waveform previews introduce independent
  lifecycles. Reconnect, navigation and window close must release them without
  creating duplicate listeners or output timers.
- The package configuration currently includes the SillyTavern source in both
  the application archive and `extraResources`; the embedded control-panel and
  legacy root client still exist and would violate the product boundary if a
  release were built now.
- Electron file selection and plugin installation cross a filesystem trust
  boundary. Renderer-controlled paths, navigation, permissions or new windows
  must fail closed.

### Adversarial Checks For This Round

- Render chat, empty history, long text, control-panel offline, watchdog unsafe,
  no-device and API-error states without exposing a nonzero output action.
- Exercise light/dark themes and widths 320, 375, 768, 1024, 1440 and 1920 for
  overflow, overlap, clipped labels, hidden emergency stop and nested scrolling.
- Prove single-instance behavior, fixed loopback backend binding, isolated
  preload, rejected navigation/new windows/permissions and bounded idempotent
  quit even when backend close reports a timeout.
- Prove plugin installation IPC accepts only a main-process directory choice
  and returns cloneable error data without exposing filesystem primitives.
- Build unpacked and NSIS artifacts, then scan them for the embedded control
  panel, device transports, duplicate plugin source and credential-shaped data.
- Run isolated live integration only against explicitly created virtual
  `TD01` and `DIANJI` devices, ending with an explicit all-zero output read.

### Rollback

Return to `1b060f6`. Do not delete the source repository or its embedded
control-panel copy until the new Electron package and rollback materials have
been produced and inspected.

### Post-checkpoint Review At `2b62b21`

- An independent hostile review found that `active` watchdog state was treated
  as safe even when `valid=false`; output permission must distinguish the
  pre-output `idle` state from an expired active lease.
- The development launcher bypassed `frontend/vite.config.mjs`, so Electron
  could receive the wrong document, and its readiness probe accepted 404 or a
  generic service. The launcher must use the canonical config and verify the
  XiaoNian document identity.
- Responsive CSS hid refresh and active-turn labels at narrow widths. These
  controls remain visible instead of removing functionality or accessible
  names at a breakpoint.
- Explicit `CONTROL_PANEL_URL` remains the sole candidate by design. Falling
  back from isolated `5300` to existing `5278/3000` services would violate the
  current integration boundary, despite the older migration-plan wording.
- Rollback point for these corrections is `2b62b21`; tests must falsify the
  expired-active lease, wrong Vite document, 404 readiness and hidden-control
  regressions before another checkpoint.

## 2026-08-05 Delivery Closeout After `2b62b21`

### Review And Corrections

- The independent hostile review reported nine findings. Safety, renderer,
  development-launcher, packaging and evidence findings were corrected; the
  explicit-target behavior was retained as a deliberate isolation rule and the
  migration plan now states the same rule.
- Automatic-stop failure now escalates to control-panel all-stop and keeps new
  output locked. Revoking consent, disabling a channel or lowering an active
  limit immediately stops all output.
- The delivery verifier scans actual `build.files` and `extraResources`, fails
  closed on source/artifact symlinks, scans files regardless of size, rejects
  `.pem`/`.key`, and inspects unpacked ASAR and external resources. Fourteen
  adversarial tests include corrupt-ASAR, duplicate-plugin and false-positive
  controls.
- No high-severity review finding remains open in the reviewed working diff.
  Dependency audit availability and runtime acceptance gaps below remain
  release evidence blockers, not hidden passes.

### Final Evidence

- 100 automated tests passed: backend 38, frontend 13, plugin 11, installer 5,
  Electron 19 and delivery 14.
- Vite production build, Windows unpacked package and NSIS package completed.
  The unpacked resources and 92-entry installer listing had no forbidden
  control-panel/device path, credential match or duplicate plugin.
- The unpacked executable launched its real renderer and backend, displayed the
  emergency stop without horizontal overflow while the control panel was
  offline, and closed without leaving a process or `5280` listener.
- Isolated virtual integration used only `xiaonian-e2e-td01` and
  `xiaonian-e2e-dianji`. Strength and shock reached their target readbacks and
  auto-stopped. Killing XiaoNian with TD01 at `power=9` led to watchdog expiry
  and an all-zero readback. A separate normal close started at `power=8`,
  returned a fulfilled close, and also ended all-zero.
- The final installer is 94,235,016 bytes with SHA-256
  `F740202DA027FFCD404F4267F44963D9A37CFD0FF80D9E48AE765C1582666A4A`.
- All isolated listeners were stopped and ignored test artifacts were emptied.

| Dimension | State | Evidence |
| --- | --- | --- |
| Functionality | improved | Independent backend, frontend, Tavern proxy and Electron package pass their focused suites |
| Safety | improved | Short stop, failed-stop escalation, settings reduction, watchdog expiry and normal close end at zero |
| Evidence integrity | improved | Exact test counts, artifact hash and blocked items are recorded without hardware claims |
| Installation | improved, blocked | Unpacked and NSIS artifacts build and inspect cleanly; clean-machine install remains missing |
| Compatibility | improved | Tavern routes remain compatible and explicit/default control-panel discovery rules are tested and documented |
| UX | improved, blocked | Wide light/dark and long-text captures pass; the full requested viewport matrix remains missing |
| Performance | unchanged | Frontend build is small, but no sustained runtime or startup benchmark was run |
| Maintainability | improved | Device implementation and duplicate plugin/install trees are removed; one adapter and one plugin source remain |
| Observability | improved | Watchdog, audit, shutdown outcome and artifact diagnostics expose failures instead of swallowing them |
| Security | improved, blocked | Process-only secret boundary and source/artifact scans pass; registry vulnerability audit returned no result |

### Residual And Rollback

- `npm audit --omit=dev` is blocked: public endpoints timed out and the local
  endpoint did not implement the audit request. Do not interpret this as zero
  vulnerabilities.
- Clean NSIS install/launch/uninstall, the full responsive browser matrix,
  browser speech, a fresh SillyTavern run and a real model response remain
  unverified.
- No physical-device test was authorized. Simulator evidence is `mock-tested`.
- Return to `2b62b21` for this correction round or to the annotated migration
  tag for the whole extraction. Do not retire the old remote before a hosted
  new release and rollback bundle exist.
