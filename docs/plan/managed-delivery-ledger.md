# Managed Delivery Ledger

Updated: 2026-08-05.

## Unfinished

| Priority | Item | Required evidence |
| --- | --- | --- |
| P0 | Establish independent backend and two control-panel adapters | Contract and HTTP integration tests |
| P0 | Centralize watchdog, safety, cooldown and output timers | Adversarial timing and failure tests |
| P0 | Move chat, proactive turns, voice and waveforms | Interface tests and real DeepSeek text response |
| P0 | Deliver Electron and Windows packages | Playwright Electron evidence and artifact inspection |
| P0 | Remove embedded control panel and root plugin mirror | Repository path scan |
| P1 | Publish a new remote and retire the old remote | New release plus rollback bundle; remote is not yet supplied |
| P2 | Restore provisioning | Independent control-panel provision interface, not yet available |

## Before Action

- Base commit: `05584ed`.
- Rollback tag: `xiaonian-client-migration-base-20260805`.
- Source branch is ahead 3 and behind 16 relative to its old remote; no merge,
  rebase or force push is allowed during extraction.
- Main risk: copied modules may retain direct device, MQTT, provisioning or old
  data-directory dependencies. Every migrated call is replaced at the
  `controlPanelClient` seam before the embedded control panel is removed.
- Strongest objection: a new backend adds a local process and failure mode.
  It is accepted because it removes duplicated safety policy and credential
  handling from two consumers; readiness, explicit offline state and bounded
  shutdown are required to contain that failure mode.
- One-step rollback: return to the migration tag.
- Ten-step horizon: adapter discovery, heartbeat, output, timer, stop, plugin
  proxy, Electron exit, installer copy, package contents and upgrade state must
  all stay aligned.
- Hundred-step horizon: future desktop/mobile clients use the backend contract;
  device transports and secrets never move into UI or third-party plugins.

## During Action

- Use only virtual devices for output integration.
- Inject the supplied DeepSeek key through the process environment and never
  print, persist, screenshot or commit it.
- Commit each reviewed milestone without amending.
- Current implementation rollback point is `146b56e`; integration uses an
  isolated control-panel port because legacy local processes are still active.
- Keep the control-panel HTTP adapter and in-memory adapter behind the same
  interface; frontend and plugin callers only use the XiaoNian backend.

## Completed

- Created a full-history local repository at `E:\smart\project\xiaonian-client`.
- Preserved the source commit in annotated tag
  `xiaonian-client-migration-base-20260805`.
- Implemented the independent backend seam, HTTP and in-memory control-panel
  adapters, watchdog client, shared output scheduler, local settings/audit,
  DeepSeek chat, proactive event stream, browser voice, waveform library and
  Tavern compatibility routes.
- Backend interface/safety/feature/route suites are `mock-tested`: 18 tests
  passed, and removing the heartbeat-before-output guard made its focused test
  fail as intended.
- Replaced the SillyTavern server plugin with a loopback-only thin proxy to the
  XiaoNian backend, reduced the HUD to tools/status/settings/emergency stops,
  and removed plugin provisioning and direct device-control implementations.
- SillyTavern proxy and canonical installer are `mock-tested`: 11 proxy/HUD
  tests and five installer tests passed, including fixed AI provenance, timeout
  bypass rejection, aborted-response cleanup, strict exit stop, unsafe markup
  escaping, explicit target preservation, junction rejection, idempotent copy
  identity and preservation of port `8001`.
- Hardened backend shutdown as an irreversible, observable lifecycle. Twelve
  lifecycle tests cover heartbeat/stop races, recover races, in-flight and
  pre-write output fences, failed emergency stop, listen cleanup, active SSE
  deadlines, contained periodic failures and surfaced stop-all failure. The
  full backend suite is now 32 `mock-tested` tests; deleting the heartbeat
  generation guard makes three
  focused tests fail, and deleting output generation checks makes two fail.

## Residual

- No new hosted Git remote has been provided. Old remote retirement remains P1
  until a published new repository and rollback release exist.
- Both npm registries timed out during dependency installation. The current
  backend evidence borrowed an existing local Express installation and is not
  fresh-install evidence; regenerate and commit the new lockfile when registry
  access is available.
