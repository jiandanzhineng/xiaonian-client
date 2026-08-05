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
