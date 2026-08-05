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
